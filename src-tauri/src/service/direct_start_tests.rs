use super::*;
use tempfile::TempDir;

#[test]
fn new_database_opens_and_reopens_without_a_master_password() {
    let folder = TempDir::new().unwrap();
    let path = folder.path().join("direct-start.db");
    let mut service = VaultService::open(path.clone()).unwrap();
    service
        .preview("alice@example.com----fictional-password--------JBSWY3DPEHPK3PXP")
        .unwrap();
    service.commit_import("skip", "工作", &[]).unwrap();
    drop(service);
    let mut reopened = VaultService::open(path).unwrap();
    assert_eq!(reopened.list().unwrap()[0].email, "alice@example.com");
}

fn create_legacy_database(path: &Path) {
    let connection = rusqlite::Connection::open(path).unwrap();
    connection
        .execute_batch(include_str!("../../migrations/001_initial.sql"))
        .unwrap();
    let salt = crypto::random_bytes::<16>();
    let key = Zeroizing::new(crypto::random_bytes::<64>());
    let verifier = crypto::encrypt(&key, VERIFIER_TEXT, VERIFIER_CONTEXT).unwrap();
    connection
        .execute(
            "INSERT INTO vault_meta (id,salt,verifier,created_at,updated_at) VALUES (1,?1,?2,1,1)",
            rusqlite::params![salt.to_vec(), verifier],
        )
        .unwrap();
    let mut parsed =
        importer::parse("legacy@example.com----fictional-password--------JBSWY3DPEHPK3PXP")
            .unwrap();
    let record = parsed.accounts.pop().unwrap();
    let payload =
        crypto::encrypt(&key, &serde_json::to_vec(&record).unwrap(), "legacy-id").unwrap();
    connection.execute("INSERT INTO accounts (id,email_hash,payload,created_at,updated_at) VALUES ('legacy-id',?1,?2,1,1)", rusqlite::params![crypto::email_hash(&key,&record.email).unwrap(),payload]).unwrap();
}

#[test]
fn unsupported_legacy_backups_are_rejected_without_login_or_replacing_local_accounts() {
    let folder = TempDir::new().unwrap();
    let backup = folder.path().join("old-format.db");
    create_legacy_database(&backup);
    let mut service = VaultService::open(folder.path().join("local.db")).unwrap();
    assert!(matches!(
        service.restore(&backup),
        Err(VaultError::LegacyFormat)
    ));
    assert!(service.list().unwrap().is_empty());
    let original = rusqlite::Connection::open(backup).unwrap();
    assert_eq!(
        original
            .query_row("SELECT COUNT(id) FROM accounts", [], |row| row
                .get::<_, i64>(0))
            .unwrap(),
        1
    );
    let status = serde_json::to_string(&service.status().unwrap()).unwrap();
    assert!(!status.contains("Migration"));
    assert!(!status.contains("locked"));
}

#[test]
fn an_invalid_windows_wrapped_key_is_rejected_without_resetting_account_data() {
    let folder = TempDir::new().unwrap();
    let path = folder.path().join("damaged-key.db");
    let mut service = VaultService::open(path.clone()).unwrap();
    service
        .preview("alice@example.com----fictional-password--------")
        .unwrap();
    service.commit_import("skip", "", &[]).unwrap();
    service.repository.set_protected_key(&[0; 64]).unwrap();
    drop(service);
    assert!(matches!(
        VaultService::open(path.clone()),
        Err(VaultError::LocalProtection)
    ));
    let connection = rusqlite::Connection::open(path).unwrap();
    assert_eq!(
        connection
            .query_row("SELECT COUNT(id) FROM accounts", [], |row| row
                .get::<_, i64>(0))
            .unwrap(),
        1
    );
}
