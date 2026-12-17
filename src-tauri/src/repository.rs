use std::{
    path::{Path, PathBuf},
    time::Duration,
};

use rusqlite::{Connection, MAIN_DB, OpenFlags, OptionalExtension, params};

use crate::error::{Result, VaultError};

/// A row contains opaque identifiers, authenticated ciphertext and UTC timestamps.
pub struct EncryptedRecord {
    pub id: String,
    pub payload: Vec<u8>,
    pub updated_at: u64,
}

/// Prepared encrypted write data used for a single transaction batch.
pub struct RecordWrite {
    pub id: String,
    pub hash: Vec<u8>,
    pub payload: Vec<u8>,
    pub timestamp: u64,
}

pub struct Repository {
    pub connection: Connection,
    pub path: PathBuf,
}

impl Repository {
    /// Open a local vault and apply only known, versioned migrations transactionally.
    pub fn open(path: PathBuf) -> Result<Self> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let connection = Connection::open(&path)?;
        connection.busy_timeout(Duration::from_secs(5))?;
        connection.execute_batch(
            "PRAGMA secure_delete=ON; PRAGMA journal_mode=DELETE; PRAGMA trusted_schema=OFF;",
        )?;
        let mut repository = Self { connection, path };
        repository.migrate()?;
        Ok(repository)
    }

    /// Apply additive migrations; a newer schema is never downgraded implicitly.
    pub fn migrate(&mut self) -> Result<()> {
        let version: u32 = self
            .connection
            .query_row("PRAGMA user_version", [], |row| row.get(0))?;
        if version > 2 {
            return Err(VaultError::Validation(
                "数据库来自更新版本，请升级软件".into(),
            ));
        }
        let transaction = self.connection.transaction()?;
        if version == 0 {
            transaction.execute_batch(include_str!("../migrations/001_initial.sql"))?;
        }
        if version < 2 {
            transaction.execute_batch(include_str!("../migrations/002_local_protection.sql"))?;
        }
        transaction.commit()?;
        Ok(())
    }

    /// Read existing backup data without creating or migrating the supplied file.
    pub fn open_backup(path: &Path) -> Result<Self> {
        if !path.is_file() {
            return Err(VaultError::File);
        }
        if std::fs::metadata(path)?.len() > 64 * 1024 * 1024 {
            return Err(VaultError::Validation("备份文件超过 64 MiB 限制".into()));
        }
        let connection = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        let version: u32 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
        if ![1, 2].contains(&version) {
            return Err(VaultError::Validation("不是受支持的账号管家备份".into()));
        }
        Ok(Self {
            connection,
            path: path.to_path_buf(),
        })
    }

    /// Return the authenticated header for either Windows-local or legacy key protection.
    pub fn header(&self) -> Result<Option<(Vec<u8>, Vec<u8>)>> {
        Ok(self
            .connection
            .query_row(
                "SELECT salt, verifier FROM vault_meta WHERE id=1",
                [],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()?)
    }

    /// Initialize vault metadata only once; do not allow an IPC request to reset an existing vault.
    pub fn initialize(
        &mut self,
        salt: &[u8],
        verifier: &[u8],
        protected_key: &[u8],
        timestamp: u64,
    ) -> Result<()> {
        self.connection.execute(
            "INSERT INTO vault_meta (id,salt,verifier,protected_key,created_at,updated_at) VALUES (1,?1,?2,?3,?4,?4)",
            params![salt, verifier, protected_key, timestamp as i64],
        )?;
        Ok(())
    }

    /// Legacy v1 backups have no wrapped key and require one-time password conversion.
    pub fn protected_key(&self) -> Result<Vec<u8>> {
        let version: u32 = self
            .connection
            .query_row("PRAGMA user_version", [], |row| row.get(0))?;
        if version < 2 {
            return Ok(Vec::new());
        }
        Ok(self.connection.query_row(
            "SELECT protected_key FROM vault_meta WHERE id=1",
            [],
            |row| row.get(0),
        )?)
    }

    /// Attach Windows user protection to a verified existing key without re-encrypting account rows.
    pub fn set_protected_key(&self, protected: &[u8]) -> Result<()> {
        self.connection.execute(
            "UPDATE vault_meta SET protected_key=?1 WHERE id=1",
            [protected],
        )?;
        Ok(())
    }

    /// Fetch bounded ciphertext; decryption and business validation remain in the service.
    pub fn records(&self) -> Result<Vec<EncryptedRecord>> {
        let mut statement = self.connection.prepare(
            "SELECT id,payload,updated_at FROM accounts ORDER BY updated_at DESC,id LIMIT 5001",
        )?;
        let rows = statement.query_map([], |row| {
            Ok(EncryptedRecord {
                id: row.get(0)?,
                payload: row.get(1)?,
                updated_at: row.get::<_, i64>(2)? as u64,
            })
        })?;
        Ok(rows.collect::<std::result::Result<Vec<_>, _>>()?)
    }

    /// Look up a specific encrypted row by a parameterized opaque ID.
    pub fn get(&self, id: &str) -> Result<EncryptedRecord> {
        self.connection
            .query_row(
                "SELECT id,payload,updated_at FROM accounts WHERE id=?1",
                [id],
                |row| {
                    Ok(EncryptedRecord {
                        id: row.get(0)?,
                        payload: row.get(1)?,
                        updated_at: row.get::<_, i64>(2)? as u64,
                    })
                },
            )
            .optional()?
            .ok_or_else(|| VaultError::Validation("账号不存在，请刷新列表".into()))
    }

    /// Persist one authenticated row; the unique index enforces mailbox identity.
    pub fn save(&self, id: &str, hash: &[u8], payload: &[u8], timestamp: u64) -> Result<()> {
        self.connection.execute(
            "INSERT INTO accounts (id,email_hash,payload,created_at,updated_at) VALUES (?1,?2,?3,?4,?4) ON CONFLICT(id) DO UPDATE SET email_hash=excluded.email_hash,payload=excluded.payload,updated_at=excluded.updated_at",
            params![id,hash,payload,timestamp as i64],
        )?;
        Ok(())
    }

    /// Return the existing opaque account ID for the keyed email hash.
    pub fn find_id(&self, hash: &[u8]) -> Result<Option<String>> {
        Ok(self
            .connection
            .query_row(
                "SELECT id FROM accounts WHERE email_hash=?1",
                [hash],
                |row| row.get(0),
            )
            .optional()?)
    }

    /// Reuse one prepared statement for all writes within the service's transaction.
    pub fn save_batch(&self, rows: &[RecordWrite]) -> Result<()> {
        let mut statement = self.connection.prepare_cached(
            "INSERT INTO accounts (id,email_hash,payload,created_at,updated_at) VALUES (?1,?2,?3,?4,?4) ON CONFLICT(id) DO UPDATE SET email_hash=excluded.email_hash,payload=excluded.payload,updated_at=excluded.updated_at",
        )?;
        for row in rows {
            statement.execute(params![row.id, row.hash, row.payload, row.timestamp as i64])?;
        }
        Ok(())
    }

    /// Count records without decrypting data.
    pub fn count(&self) -> Result<usize> {
        Ok(self
            .connection
            .query_row("SELECT COUNT(id) FROM accounts", [], |row| {
                row.get::<_, i64>(0)
            })? as usize)
    }

    /// Delete only the explicitly selected account.
    pub fn delete(&self, id: &str) -> Result<()> {
        if self
            .connection
            .execute("DELETE FROM accounts WHERE id=?1", [id])?
            == 0
        {
            return Err(VaultError::Validation("账号不存在".into()));
        }
        Ok(())
    }

    /// Create a consistent SQLite snapshot instead of copying a potentially active journal.
    pub fn backup(&self, path: &Path) -> Result<()> {
        if path == self.path
            || (path.exists() && path.canonicalize()? == self.path.canonicalize()?)
        {
            return Err(VaultError::Validation(
                "备份不能覆盖正在使用的数据库".into(),
            ));
        }
        self.connection
            .backup(MAIN_DB, path, rusqlite::backup::NO_PROGRESS)?;
        Ok(())
    }

    /// Replace the current database in an atomic SQLite backup transaction.
    pub fn restore_from(&mut self, source: &Repository) -> Result<()> {
        let backup = rusqlite::backup::Backup::new(&source.connection, &mut self.connection)?;
        backup.run_to_completion(100, Duration::from_millis(5), None)?;
        Ok(())
    }
}
