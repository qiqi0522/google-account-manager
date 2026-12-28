use super::*;
use tempfile::TempDir;

const TEST_PASSWORD: &str = "fictional-master-passphrase";
const TEST_RECORD: &str =
    "alice@example.com----fictional-only-password----backup@example.com----JBSWY3DPEHPK3PXP";

fn new_vault() -> (TempDir, VaultService) {
    let folder = TempDir::new().unwrap();
    let service = VaultService::open(folder.path().join("vault.db")).unwrap();
    (folder, service)
}

#[test]
fn spreadsheet_preview_is_read_only_then_preserves_metadata_and_exports_selected_ids() {
    let (folder, mut vault) = new_vault();
    vault.preview(TEST_RECORD).unwrap();
    vault.commit_import("skip", "工作", &[]).unwrap();
    let id = vault.list().unwrap()[0].id.clone();
    let mut input = vault.get(&id).unwrap();
    input.group = "文件分组".into();
    input.extra_groups = vec!["甲组".into(), "乙组".into()];
    input.notes = "多行备注\n第二行".into();
    input.favorite = true;
    input.status = "attention".into();
    let file = folder.path().join("accounts.xlsx");
    crate::tabular::write(&file, "xlsx", &[input]).unwrap();
    let preview = vault
        .preview_parsed(crate::tabular::read(&file).unwrap())
        .unwrap();
    assert_eq!(vault.list().unwrap().len(), 1);
    assert_eq!(preview.duplicates, 1);
    vault.delete(&id).unwrap();
    vault
        .commit_preview(&preview.preview_id, "skip", "", &[])
        .unwrap();
    let list = vault.list().unwrap();
    assert_eq!(list[0].group, "文件分组");
    assert_eq!(list[0].extra_groups, ["甲组", "乙组"]);
    assert_eq!(list[0].notes, "多行备注\n第二行");
    assert!(list[0].favorite);
    assert_eq!(list[0].status, "attention");
    let ids = vec![list[0].id.clone()];
    assert_eq!(vault.export_accounts(Some(&ids)).unwrap().len(), 1);
    assert_eq!(vault.export_accounts(None).unwrap().len(), 1);
    assert!(vault.export_accounts(Some(&["missing".into()])).is_err());
    assert!(vault.export_accounts(Some(&[])).is_err());
    let csv = folder.path().join("selected.csv");
    crate::tabular::write(&csv, "csv", &vault.export_accounts(Some(&ids)).unwrap()).unwrap();
    assert_eq!(crate::tabular::read(&csv).unwrap().accounts.len(), 1);
    let preview = vault
        .preview_parsed(crate::tabular::read(&csv).unwrap())
        .unwrap();
    vault.delete(&ids[0]).unwrap();
    vault
        .commit_preview(
            &preview.preview_id,
            "skip",
            "覆盖分组",
            &["额外分组".into()],
        )
        .unwrap();
    let list = vault.list().unwrap();
    assert_eq!(list[0].group, "覆盖分组");
    assert_eq!(list[0].extra_groups, ["额外分组"]);
}

#[test]
fn invalid_group_selection_keeps_the_preview_available_for_correction() {
    let (_folder, mut vault) = new_vault();
    let preview = vault.preview(TEST_RECORD).unwrap();
    let id = &preview.preview_id;
    let groups: Vec<_> = (1..=32).map(|i| format!("组{i}")).collect();
    assert!(vault.commit_preview(id, "skip", "首组", &groups).is_err());
    assert!(
        vault
            .commit_preview(id, "skip", "首组", &["字".repeat(41)])
            .is_err()
    );
    assert!(vault.is_preview_current(id));
    assert!(vault.list().unwrap().is_empty());
    vault
        .commit_preview(id, "skip", &"字".repeat(40), &groups[..31])
        .unwrap();
    let list = vault.list().unwrap();
    assert_eq!(list[0].extra_groups, groups[..31]);
    let mut account = vault.get(&list[0].id).unwrap();
    account.extra_groups.push("第33组".into());
    assert!(vault.save(Some(&list[0].id), account).is_err());
    assert_eq!(vault.list().unwrap()[0].extra_groups.len(), 31);
}

#[test]
fn import_duplicate_policy_preserves_metadata_and_password_characters() {
    let (_folder, mut vault) = new_vault();
    vault.preview(TEST_RECORD).unwrap();
    assert_eq!(vault.commit_import("skip", "工作", &[]).unwrap().added, 1);
    let id = vault.list().unwrap()[0].id.clone();
    let mut account = vault.get(&id).unwrap();
    account.notes = "fictional note".into();
    account.extra_groups = vec!["保留".into()];
    account.favorite = true;
    vault.save(Some(&id), account).unwrap();
    assert_eq!(vault.preview(TEST_RECORD).unwrap().duplicates, 1);
    assert_eq!(vault.commit_import("skip", "其他", &[]).unwrap().skipped, 1);
    vault
        .preview("ALICE@example.com----  next\\*password  --------")
        .unwrap();
    assert_eq!(
        vault.commit_import("update", "其他", &[]).unwrap().updated,
        1
    );
    let updated = vault.get(&id).unwrap();
    assert_eq!(updated.password, "  next\\*password  ");
    assert_eq!(updated.group, "工作");
    assert_eq!(updated.extra_groups, ["保留"]);
    assert_eq!(updated.notes, "fictional note");
    assert!(updated.favorite);
    assert!(updated.totp_secret.is_empty());
}

#[test]
fn database_contains_no_plaintext_and_detects_row_tampering() {
    let (folder, mut vault) = new_vault();
    vault.preview(TEST_RECORD).unwrap();
    vault
        .commit_import("skip", "private-group", &["private-extra".into()])
        .unwrap();
    let bytes = std::fs::read(folder.path().join("vault.db")).unwrap();
    let text = String::from_utf8_lossy(&bytes);
    for forbidden in [
        "alice@example.com",
        "fictional-only-password",
        "backup@example.com",
        "JBSWY3DPEHPK3PXP",
        "private-group",
        "private-extra",
        TEST_PASSWORD,
    ] {
        assert!(!text.contains(forbidden));
    }
    let id = vault.list().unwrap()[0].id.clone();
    vault
        .repository
        .connection
        .execute(
            "UPDATE accounts SET payload=?1 WHERE id=?2",
            rusqlite::params![vec![0u8; 50], id],
        )
        .unwrap();
    assert!(matches!(vault.list(), Err(VaultError::Integrity)));
}

#[test]
fn account_crud_rejects_duplicates_and_missing_ids() {
    let (_folder, mut vault) = new_vault();
    vault.preview(TEST_RECORD).unwrap();
    vault.commit_import("skip", "个人", &[]).unwrap();
    let id = vault.list().unwrap()[0].id.clone();
    let input = vault.get(&id).unwrap();
    assert!(vault.save(None, input).is_err());
    vault.favorite(&id).unwrap();
    assert!(vault.list().unwrap()[0].favorite);
    assert_eq!(&*vault.field(&id, "email").unwrap(), "alice@example.com");
    assert_eq!(
        vault.codes(std::slice::from_ref(&id)).unwrap()[0]
            .totp
            .code
            .len(),
        6
    );
    assert!(vault.field(&id, "arbitrary-path").is_err());
    vault.delete(&id).unwrap();
    assert!(vault.list().unwrap().is_empty());
    assert!(vault.delete(&id).is_err());
}

#[test]
fn failed_import_rolls_back_all_rows_and_clears_pending() {
    let (_folder, mut vault) = new_vault();
    vault.repository.connection.execute_batch("CREATE TRIGGER test_failure BEFORE INSERT ON accounts WHEN (SELECT COUNT(id) FROM accounts) >= 1 BEGIN SELECT RAISE(ABORT,'test-only failure'); END;").unwrap();
    vault
        .preview(&format!(
            "{TEST_RECORD}\nbob@example.com----test-password--------"
        ))
        .unwrap();
    assert!(vault.commit_import("skip", "", &[]).is_err());
    assert_eq!(vault.repository.count().unwrap(), 0);
    assert!(vault.pending.is_none());
    assert!(vault.repository.connection.is_autocommit());
}

#[test]
fn backup_restore_needs_no_password_and_keeps_rollback_snapshot() {
    let (folder, mut vault) = new_vault();
    vault.preview(TEST_RECORD).unwrap();
    vault
        .commit_import("skip", "工作", &["常用".into()])
        .unwrap();
    let backup = folder.path().join("backup.db");
    vault.backup(&backup).unwrap();
    assert!(vault.backup(&folder.path().join("vault.db")).is_err());
    let id = vault.list().unwrap()[0].id.clone();
    vault.delete(&id).unwrap();
    assert!(vault.list().unwrap().is_empty());
    let rollback = vault.restore(&backup).unwrap();
    assert!(Path::new(&rollback).exists());
    let restored = vault.list().unwrap();
    assert_eq!(restored[0].email, "alice@example.com");
    assert_eq!(restored[0].extra_groups, ["常用"]);
    let mut previous = VaultService::open(rollback.into()).unwrap();
    assert!(previous.list().unwrap().is_empty());
}

#[test]
fn schema_rejects_future_versions_and_invalid_backups() {
    let (folder, mut vault) = new_vault();
    let file = folder.path().join("invalid.db");
    std::fs::write(&file, b"not-a-database").unwrap();
    assert!(vault.restore(&file).is_err());
    vault
        .repository
        .connection
        .execute_batch("PRAGMA user_version=99")
        .unwrap();
    drop(vault);
    assert!(VaultService::open(folder.path().join("vault.db")).is_err());
}

#[test]
fn summaries_and_import_preview_do_not_serialize_credentials() {
    let (_folder, mut vault) = new_vault();
    let preview = vault.preview(TEST_RECORD).unwrap();
    let json = serde_json::to_string(&preview).unwrap();
    assert!(!json.contains("fictional-only-password"));
    assert!(!json.contains("JBSWY3DPEHPK3PXP"));
    vault
        .commit_import("skip", "工作", &["常用".into()])
        .unwrap();
    let json = serde_json::to_string(&vault.list().unwrap()).unwrap();
    assert!(json.contains(r#""extraGroups":["常用"]"#));
    assert!(!json.contains("password"));
    assert!(!json.contains("totpSecret"));
    assert!(vault.codes(&[]).unwrap().is_empty());
}

#[test]
fn failed_repreview_discards_the_previous_pending_credentials() {
    let (_folder, mut vault) = new_vault();
    vault.preview(TEST_RECORD).unwrap();
    assert!(vault.preview("").is_err());
    assert!(vault.pending.is_none());
    assert!(vault.commit_import("skip", "", &[]).is_err());
    assert!(vault.list().unwrap().is_empty());
}

#[test]
fn only_the_current_confirmed_snapshot_can_be_saved_or_cancelled() {
    let (_folder, mut service) = new_vault();
    let first = service.preview(TEST_RECORD).unwrap();
    assert!(service.has_pending_import());
    assert_eq!(service.repository.count().unwrap(), 0);
    let second = service
        .preview("bob@example.com----fictional-password--------")
        .unwrap();
    assert_ne!(first.preview_id, second.preview_id);
    service.cancel_preview(Some(&first.preview_id));
    assert!(service.is_preview_current(&second.preview_id));
    assert!(
        service
            .commit_preview(&first.preview_id, "skip", "", &[])
            .is_err()
    );
    assert_eq!(service.repository.count().unwrap(), 0);
    service
        .commit_preview(&second.preview_id, "skip", "", &[])
        .unwrap();
    assert_eq!(service.list().unwrap()[0].email, "bob@example.com");
    assert!(!service.has_pending_import());
}

#[test]
fn login_copy_fields_return_original_password_and_the_complete_four_part_record() {
    let (_folder, mut service) = new_vault();
    service.preview(TEST_RECORD).unwrap();
    service.commit_import("skip", "", &[]).unwrap();
    let id = service.list().unwrap()[0].id.clone();
    assert_eq!(
        &*service.field(&id, "password").unwrap(),
        "fictional-only-password"
    );
    assert_eq!(
        &*service.field(&id, "recovery").unwrap(),
        "backup@example.com"
    );
    assert_eq!(
        &*service.field(&id, "credentials").unwrap(),
        "alice@example.com\tfictional-only-password"
    );
    assert_eq!(&*service.field(&id, "record").unwrap(), TEST_RECORD);
}

#[test]
fn platforms_are_detected_from_email_unless_chosen_and_notes_change_alone() {
    let (_folder, mut vault) = new_vault();
    let preview = vault
        .preview(
            "carol@outlook.com----fictional-pass--------\ndan@company.cn----fictional-pass--------",
        )
        .unwrap();
    assert_eq!(preview.providers, ["microsoft", "other"]);
    vault.commit_import("skip", "", &[]).unwrap();
    let list = vault.list().unwrap();
    let find = |email: &str| list.iter().find(|a| a.email == email).unwrap();
    assert_eq!(find("carol@outlook.com").provider, "microsoft");
    assert_eq!(find("dan@company.cn").provider, "other");

    // 企业域名的 Google Workspace 等识别不出的情况，手动选择优先于自动识别。
    let dan = find("dan@company.cn").id.clone();
    let mut input = vault.get(&dan).unwrap();
    input.provider = "Google".into();
    vault.save(Some(&dan), input.clone()).unwrap();
    assert_eq!(vault.get(&dan).unwrap().provider, "google");
    input.provider = "auto".into();
    vault.save(Some(&dan), input.clone()).unwrap();
    assert_eq!(vault.get(&dan).unwrap().provider, "other");
    input.provider = "myspace".into();
    assert!(matches!(
        vault.save(Some(&dan), input),
        Err(VaultError::Validation(_))
    ));

    // 只改备注，密码等其他字段保持原样。
    vault.set_notes(&dan, "新的备注\n第二行".into()).unwrap();
    let after = vault.get(&dan).unwrap();
    assert_eq!(after.notes, "新的备注\n第二行");
    assert_eq!(after.password, "fictional-pass");
    assert!(matches!(
        vault.set_notes(&dan, "长".repeat(4001)),
        Err(VaultError::Validation(_))
    ));
    assert!(vault.set_notes("missing", String::new()).is_err());
}

#[test]
fn labeled_preview_is_private_and_omitted_credentials_survive_partial_updates() {
    let (_folder, mut vault) = new_vault();
    let preview = vault.preview("账号：alice@example.com\n密码：demo-only\n辅助邮箱：backup@example.com\n2FA：JBSWY3DPEHPK3PXP").unwrap();
    assert_eq!(preview.valid, 1);
    assert!(vault.list().unwrap().is_empty());
    let public = serde_json::to_string(&preview).unwrap();
    assert!(public.contains(r#""recoveryCount":1"#));
    assert!(public.contains(r#""totpCount":1"#));
    for private in ["demo-only", "backup@example.com", "JBSWY3DPEHPK3PXP"] {
        assert!(!public.contains(private));
    }
    vault
        .commit_preview(&preview.preview_id, "skip", "工作", &[])
        .unwrap();
    let id = vault.list().unwrap()[0].id.clone();
    vault.preview("alice@example.com----replaced").unwrap();
    vault.commit_import("update", "", &[]).unwrap();
    let updated = vault.get(&id).unwrap();
    assert_eq!(updated.password, "replaced");
    assert_eq!(updated.recovery_email, "backup@example.com");
    assert_eq!(updated.totp_secret, "JBSWY3DPEHPK3PXP");
    vault
        .preview("邮箱：alice@example.com，密码：demo，2FA：无")
        .unwrap();
    vault.commit_import("update", "", &[]).unwrap();
    let cleared = vault.get(&id).unwrap();
    assert_eq!(cleared.recovery_email, "backup@example.com");
    assert!(cleared.totp_secret.is_empty());
    assert_eq!(cleared.group, "工作");
}

#[test]
fn partial_updates_within_one_batch_use_the_preceding_record() {
    let (_folder, mut vault) = new_vault();
    vault
        .preview(&format!(
            "{TEST_RECORD}\n账号：alice@example.com 密码：new-demo-only\n"
        ))
        .unwrap();
    let result = vault.commit_import("update", "", &[]).unwrap();
    assert_eq!((result.added, result.updated), (1, 1));
    let id = vault.list().unwrap()[0].id.clone();
    let account = vault.get(&id).unwrap();
    assert_eq!(account.password, "new-demo-only");
    assert_eq!(account.totp_secret, "JBSWY3DPEHPK3PXP");
    assert_eq!(account.recovery_email, "backup@example.com");
}
