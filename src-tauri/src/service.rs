use std::{
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

use serde::Serialize;
use uuid::Uuid;
use zeroize::Zeroizing;

use crate::{
    crypto::{self, VaultKey},
    diagnostics::{self, LogErr},
    error::{Result, VaultError},
    importer::{self, ImportPreview, ParsedImport},
    local_protection,
    model::{AccountInput, AccountSummary, MAX_ACCOUNTS, normalize_groups},
    platform,
    repository::{RecordWrite, Repository},
    totp::{self, TotpCode},
};

const VERIFIER_CONTEXT: &str = "account-vault-header-v1";
const VERIFIER_TEXT: &[u8] = b"account-vault-verified-v1";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultStatus {
    pub database_path: String,
    /// 诊断日志文件位置，方便用户反馈问题时找到它。
    pub log_path: Option<String>,
}

#[derive(Serialize, Default)]
pub struct ImportResult {
    pub added: usize,
    pub updated: usize,
    pub skipped: usize,
}

#[derive(Serialize)]
pub struct AccountCode {
    pub id: String,
    #[serde(flatten)]
    pub totp: TotpCode,
}

pub struct VaultService {
    repository: Repository,
    key: VaultKey,
    pending: Option<ParsedImport>,
    pending_id: Option<String>,
}

impl VaultService {
    /// Open local account data directly using Windows user protection; no application login exists.
    pub fn open(path: PathBuf) -> Result<Self> {
        let mut repository = Repository::open(path)?;
        let key = if repository.header()?.is_none() {
            let key = Zeroizing::new(crypto::random_bytes::<64>());
            let protected = local_protection::protect_key(&key)?;
            let verifier = crypto::encrypt(&key, VERIFIER_TEXT, VERIFIER_CONTEXT)?;
            repository.initialize(&crypto::random_bytes::<16>(), &verifier, &protected, now()?)?;
            key
        } else {
            existing_key(&repository)?
        };
        Ok(Self {
            repository,
            key,
            pending: None,
            pending_id: None,
        })
    }

    /// Return the local database location without authentication or session state.
    pub fn status(&self) -> Result<VaultStatus> {
        Ok(VaultStatus {
            database_path: self.repository.path.to_string_lossy().into_owned(),
            log_path: diagnostics::log_path(),
        })
    }

    /// List display summaries while keeping raw passwords and seeds in Rust.
    pub fn list(&mut self) -> Result<Vec<AccountSummary>> {
        let key = &self.key;
        let rows = self.repository.records()?;
        if rows.len() > MAX_ACCOUNTS {
            return Err(VaultError::Validation("账号数量超过当前版本上限".into()));
        }
        rows.into_iter()
            .map(|row| {
                let text = crypto::decrypt(key, &row.payload, &row.id)?;
                let account: AccountInput =
                    serde_json::from_slice(&text).log_err(VaultError::Integrity)?;
                Ok(AccountSummary::from_input(row.id, &account, row.updated_at))
            })
            .collect()
    }

    /// Read full credentials only when the user explicitly edits or reveals an account.
    pub fn get(&mut self, id: &str) -> Result<AccountInput> {
        let key = &self.key;
        let row = self.repository.get(id)?;
        let plaintext = crypto::decrypt(key, &row.payload, &row.id)?;
        serde_json::from_slice(&plaintext).log_err(VaultError::Integrity)
    }

    /// Validate and save; duplicate edits never silently replace a different account.
    pub fn save(&mut self, id: Option<&str>, account: AccountInput) -> Result<String> {
        let account = account.validate()?;
        let key = &self.key;
        let hash = crypto::email_hash(key, &platform::identity(&account.provider, &account.email))?;
        let existing = self.repository.find_id(&hash)?;
        if existing
            .as_deref()
            .is_some_and(|existing_id| Some(existing_id) != id)
        {
            return Err(VaultError::Validation(
                "此账号已存在，请编辑现有账号".into(),
            ));
        }
        if let Some(id) = id {
            self.repository.get(id)?;
        }
        if id.is_none() && self.repository.count()? >= MAX_ACCOUNTS {
            return Err(VaultError::Validation(
                "当前版本最多保存 5000 个账号".into(),
            ));
        }
        let id = id
            .map(str::to_owned)
            .unwrap_or_else(|| Uuid::new_v4().to_string());
        let plaintext = Zeroizing::new(serde_json::to_vec(&account).log_err(VaultError::Internal)?);
        let payload = crypto::encrypt(key, &plaintext, &id)?;
        self.repository.save(&id, &hash, &payload, now()?)?;
        Ok(id)
    }

    /// Delete after the UI's explicit account confirmation.
    pub fn delete(&mut self, id: &str) -> Result<()> {
        self.repository.delete(id)
    }

    /// 详情面板直接修改备注：只改备注，密码等字段不经过界面。
    pub fn set_notes(&mut self, id: &str, notes: String) -> Result<()> {
        let mut account = self.get(id)?;
        account.notes = notes;
        self.save(Some(id), account)?;
        Ok(())
    }

    /// Toggle favorites without returning secrets over IPC.
    pub fn favorite(&mut self, id: &str) -> Result<()> {
        let mut account = self.get(id)?;
        account.favorite = !account.favorite;
        self.save(Some(id), account)?;
        Ok(())
    }

    /// Store parsed credentials in Rust and return only validation results and mailbox names.
    pub fn preview(&mut self, text: &str) -> Result<ImportPreview> {
        self.cancel_import();
        let parsed = importer::parse(text)?;
        self.preview_parsed(parsed)
    }

    /// Bind a recognized immutable snapshot to a unique preview before the UI requests confirmation.
    pub fn preview_parsed(&mut self, parsed: ParsedImport) -> Result<ImportPreview> {
        let preview_id = Uuid::new_v4().to_string();
        let mut duplicates = parsed.duplicates;
        let existing: std::collections::HashSet<_> = self
            .list()?
            .into_iter()
            .map(|account| platform::identity(&account.provider, &account.email))
            .collect();
        let mut seen = std::collections::HashSet::new();
        for account in &parsed.accounts {
            let identity = platform::identity(&account.provider, &account.email);
            if seen.insert(identity.clone()) && existing.contains(&identity) {
                duplicates += 1;
            }
        }
        let preview = ImportPreview {
            preview_id: preview_id.clone(),
            source_name: parsed.source_name.clone(),
            valid: parsed.accounts.len(),
            duplicates,
            emails: parsed
                .accounts
                .iter()
                .take(100)
                .map(|account| account.email.clone())
                .collect(),
            providers: parsed
                .accounts
                .iter()
                .take(100)
                .map(|account| account.provider.clone())
                .collect(),
            errors: parsed
                .errors
                .iter()
                .map(|issue| importer::ImportIssue {
                    line: issue.line,
                    message: issue.message.clone(),
                })
                .collect(),
        };
        self.pending = Some(parsed);
        self.pending_id = Some(preview_id);
        Ok(preview)
    }

    /// Background recognition must never replace an import already displayed for confirmation.
    pub fn has_pending_import(&self) -> bool {
        self.pending.is_some()
    }

    /// Read one consistent database snapshot for a user-requested local file export.
    pub fn export_accounts(&mut self, ids: Option<&[String]>) -> Result<Vec<AccountInput>> {
        use std::collections::HashSet;
        let wanted = ids.map(|ids| ids.iter().cloned().collect::<HashSet<_>>());
        if wanted
            .as_ref()
            .is_some_and(|ids| ids.is_empty() || ids.len() > MAX_ACCOUNTS)
        {
            return Err(VaultError::Validation("请选择 1 至 5000 个账号导出".into()));
        }
        let rows = self.repository.records()?;
        if rows.len() > MAX_ACCOUNTS {
            return Err(VaultError::Validation("账号数量超过当前版本上限".into()));
        }
        let mut accounts = Vec::new();
        for row in rows {
            if wanted.as_ref().is_some_and(|ids| !ids.contains(&row.id)) {
                continue;
            }
            let plaintext = crypto::decrypt(&self.key, &row.payload, &row.id)?;
            accounts.push(serde_json::from_slice(&plaintext).log_err(VaultError::Integrity)?);
        }
        if wanted
            .as_ref()
            .is_some_and(|ids| ids.len() != accounts.len())
        {
            return Err(VaultError::Validation(
                "导出账号已变化，请刷新后重试".into(),
            ));
        }
        if accounts.is_empty() {
            return Err(VaultError::Validation("没有可导出的账号".into()));
        }
        Ok(accounts)
    }

    /// Stale async callbacks can inspect or cancel their own snapshot without touching a newer one.
    pub fn is_preview_current(&self, id: &str) -> bool {
        self.pending_id.as_deref() == Some(id)
    }

    /// Cancel the selected snapshot only; a late callback cannot discard a newer preview.
    pub fn cancel_preview(&mut self, id: Option<&str>) {
        if id.is_none_or(|id| self.is_preview_current(id)) {
            self.cancel_import();
        }
    }

    /// Only the exact snapshot confirmed by the user can be committed through IPC.
    pub fn commit_preview(
        &mut self,
        id: &str,
        mode: &str,
        group: &str,
        extra_groups: &[String],
    ) -> Result<ImportResult> {
        if !self.is_preview_current(id) {
            return Err(VaultError::Validation(
                "导入预览已失效，请重新预览后确认".into(),
            ));
        }
        self.commit_import(mode, group, extra_groups)
    }

    /// Cancel an import without retaining any credentials.
    pub fn cancel_import(&mut self) {
        self.pending = None;
        self.pending_id = None;
    }

    /// Import all valid rows atomically; updates preserve existing management metadata.
    fn commit_import(
        &mut self,
        mode: &str,
        group: &str,
        extra_groups: &[String],
    ) -> Result<ImportResult> {
        if !["skip", "update"].contains(&mode) {
            return Err(VaultError::Validation("导入选项无效".into()));
        }
        let (group, extra_groups) = normalize_groups(group, extra_groups)?;
        let pending = self
            .pending
            .take()
            .ok_or_else(|| VaultError::Validation("请先预览要导入的账号".into()))?;
        self.pending_id = None;
        self.repository
            .connection
            .execute_batch("BEGIN IMMEDIATE")?;
        let result = self.import_rows(pending.accounts, mode, &group, &extra_groups);
        match result {
            Ok(result) => {
                self.repository.connection.execute_batch("COMMIT")?;
                Ok(result)
            }
            Err(error) => {
                self.repository.connection.execute_batch("ROLLBACK")?;
                Err(error)
            }
        }
    }

    /// Refresh local authentication codes without any session timeout.
    pub fn codes(&mut self, ids: &[String]) -> Result<Vec<AccountCode>> {
        if ids.len() > 100 {
            return Err(VaultError::Validation("一次最多读取 100 个验证码".into()));
        }
        let timestamp = now()?;
        ids.iter()
            .map(|id| {
                Ok(AccountCode {
                    id: id.clone(),
                    totp: totp::generate(&self.get(id)?.totp_secret, timestamp)?,
                })
            })
            .collect()
    }

    /// Resolve a single field for a Rust-owned clipboard operation.
    pub fn field(&mut self, id: &str, field: &str) -> Result<Zeroizing<String>> {
        let account = self.get(id)?;
        let value = match field {
            "email" => account.email.clone(),
            "password" => account.password.clone(),
            "recovery" => account.recovery_email.clone(),
            "totp" => totp::generate(&account.totp_secret, now()?)?.code,
            "credentials" => format!("{}\t{}", account.email, account.password),
            "record" => format!(
                "{}----{}----{}----{}",
                account.email, account.password, account.recovery_email, account.totp_secret
            ),
            _ => return Err(VaultError::Validation("复制字段无效".into())),
        };
        if value.is_empty() {
            return Err(VaultError::Validation("此字段尚未设置".into()));
        }
        Ok(Zeroizing::new(value))
    }

    /// Create a local encrypted snapshot readable by the same Windows user.
    pub fn backup(&mut self, path: &Path) -> Result<()> {
        self.repository.backup(path)
    }

    /// Verify a backup fully, preserve the original snapshot, then atomically restore.
    pub fn restore(&mut self, path: &Path) -> Result<String> {
        if path == self.repository.path {
            return Err(VaultError::Validation("请选择其他备份文件".into()));
        }
        let repository = Repository::open_backup(path)?;
        let key = existing_key(&repository)?;
        let protected = local_protection::protect_key(&key)?;
        let mut candidate = Self {
            repository,
            key,
            pending: None,
            pending_id: None,
        };
        candidate.list()?;
        let folder = self
            .repository
            .path
            .parent()
            .ok_or(VaultError::File)?
            .join("backups");
        std::fs::create_dir_all(&folder)?;
        let rollback = folder.join(format!("before-restore-{}-{}.db", now()?, Uuid::new_v4()));
        self.repository.backup(&rollback)?;
        self.repository.restore_from(&candidate.repository)?;
        self.repository.migrate()?;
        self.repository.set_protected_key(&protected)?;
        self.key = candidate.key;
        self.cancel_import();
        Ok(rollback.to_string_lossy().into_owned())
    }

    fn import_rows(
        &mut self,
        accounts: Vec<AccountInput>,
        mode: &str,
        group: &str,
        extra_groups: &[String],
    ) -> Result<ImportResult> {
        let mut result = ImportResult::default();
        let mut existing: std::collections::HashMap<_, _> = self
            .list()?
            .into_iter()
            .map(|summary| {
                (
                    platform::identity(&summary.provider, &summary.email),
                    summary,
                )
            })
            .collect();
        let key = &self.key;
        let timestamp = now()?;
        let mut writes = Vec::with_capacity(accounts.len());
        for mut account in accounts {
            let identity = platform::identity(&account.provider, &account.email);
            let old = existing.get(&identity);
            if old.is_some() && mode == "skip" {
                result.skipped += 1;
                continue;
            }
            let id = if let Some(old) = old {
                // 重复更新只替换凭据，保留用户已经指定的平台及管理字段。
                account.provider.clone_from(&old.provider);
                account.group.clone_from(&old.group);
                account.extra_groups.clone_from(&old.extra_groups);
                account.notes.clone_from(&old.notes);
                account.status.clone_from(&old.status);
                account.favorite = old.favorite;
                result.updated += 1;
                old.id.clone()
            } else {
                if !group.is_empty() {
                    account.group = group.into();
                    account.extra_groups = extra_groups.to_vec();
                }
                result.added += 1;
                Uuid::new_v4().to_string()
            };
            let plaintext =
                Zeroizing::new(serde_json::to_vec(&account).log_err(VaultError::Internal)?);
            writes.push(RecordWrite {
                id: id.clone(),
                hash: crypto::email_hash(key, &identity)?,
                payload: crypto::encrypt(key, &plaintext, &id)?,
                timestamp,
            });
            existing.insert(
                identity,
                AccountSummary::from_input(id, &account, timestamp),
            );
            if existing.len() > MAX_ACCOUNTS {
                return Err(VaultError::Validation(
                    "当前版本最多保存 5000 个账号".into(),
                ));
            }
        }
        self.repository.save_batch(&writes)?;
        Ok(result)
    }
}

/// Recover the existing local key without a password path, preserving unsupported data on failure.
fn existing_key(repository: &Repository) -> Result<VaultKey> {
    let (_, verifier) = repository.header()?.ok_or(VaultError::Integrity)?;
    let protected = repository.protected_key()?;
    if protected.is_empty() {
        return Err(VaultError::LegacyFormat);
    }
    let key = local_protection::unprotect_key(&protected)?;
    if !crypto::decrypt(&key, &verifier, VERIFIER_CONTEXT)
        .is_ok_and(|plain| *plain == VERIFIER_TEXT)
    {
        return Err(diagnostics::fault(
            VaultError::Integrity,
            "本机密钥校验串不匹配，数据库头可能损坏",
        ));
    }
    Ok(key)
}

/// Store UTC Unix seconds consistently across all records and TOTP calculations.
pub fn now() -> Result<u64> {
    Ok(SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .log_err(VaultError::Internal)?
        .as_secs())
}

#[cfg(test)]
mod direct_start_tests;
#[cfg(test)]
mod performance_tests;
#[cfg(test)]
mod platform_tests;
#[cfg(test)]
mod tests;
