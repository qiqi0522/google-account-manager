use super::*;

/// 测试用最低可接受参数，避免每个用例都做 64 MiB 派生。
const FAST: KdfParams = KdfParams {
    memory_kib: 8 * 1024,
    iterations: 1,
    lanes: 1,
};
const PASSPHRASE: &str = "correct horse battery";

#[test]
fn website_entries_with_one_email_are_distinct_between_platforms() {
    let mut github = account("demo@gmail.com", "fictional-github");
    github.provider = "github".into();
    let mut chatgpt = account("demo@gmail.com", "fictional-chatgpt");
    chatgpt.provider = "chatgpt".into();
    let parsed = validate_accounts(vec![github.clone(), chatgpt, github]);
    assert_eq!(parsed.accounts.len(), 3);
    assert_eq!(parsed.duplicates, 1);
}

fn account(email: &str, password: &str) -> AccountInput {
    AccountInput {
        provider: "google".into(),
        email: email.into(),
        password: password.into(),
        recovery_email: "backup@example.com".into(),
        totp_secret: "JBSWY3DPEHPK3PXP".into(),
        group: "工作账号".into(),
        extra_groups: Vec::new(),
        status: "attention".into(),
        notes: "第一行\n第二行".into(),
        favorite: true,
    }
}

fn error_message(result: Result<ParsedImport>) -> String {
    match result {
        Err(VaultError::Validation(message)) => message,
        Err(other) => panic!("unexpected error {other}"),
        Ok(_) => panic!("expected an error"),
    }
}

#[test]
fn a_package_roundtrips_every_field_and_hides_credentials() {
    let password = "  fictional\\*pass----word  ";
    let mut input = account("alice@example.com", password);
    input.extra_groups = vec!["常用".into(), "private-group".into()];
    let sealed = seal(&[input], PASSPHRASE, FAST, 1).unwrap();
    for needle in [
        password.as_bytes(),
        b"alice@example.com".as_slice(),
        b"private-group".as_slice(),
        b"JBSWY3DPEHPK3PXP".as_slice(),
    ] {
        assert!(!sealed.windows(needle.len()).any(|window| window == needle));
    }
    let parsed = open(&sealed, PASSPHRASE).unwrap();
    assert!(parsed.errors.is_empty());
    let restored = &parsed.accounts[0];
    assert_eq!(restored.email, "alice@example.com");
    assert_eq!(restored.password, password);
    assert_eq!(restored.totp_secret, "JBSWY3DPEHPK3PXP");
    assert_eq!(restored.group, "工作账号");
    assert_eq!(restored.extra_groups, ["常用", "private-group"]);
    assert_eq!(restored.status, "attention");
    assert_eq!(restored.notes, "第一行\n第二行");
    assert!(restored.favorite);
}

#[test]
fn the_same_input_never_produces_the_same_file() {
    let accounts = [account("alice@example.com", "fictional-password")];
    let first = seal(&accounts, PASSPHRASE, FAST, 1).unwrap();
    let second = seal(&accounts, PASSPHRASE, FAST, 1).unwrap();
    assert_ne!(first[20..48], second[20..48], "盐和 nonce 必须每次随机");
    assert_ne!(first, second);
}

#[test]
fn wrong_passphrases_and_any_tampering_are_rejected_with_one_message() {
    let sealed = seal(&[account("alice@example.com", "pw")], PASSPHRASE, FAST, 1).unwrap();
    assert!(error_message(open(&sealed, "wrong horse battery")).contains("口令错误"));

    let mut changed_salt = sealed.clone();
    changed_salt[25] ^= 1;
    assert!(error_message(open(&changed_salt, PASSPHRASE)).contains("口令错误"));

    let mut changed_params = sealed.clone();
    changed_params[12] = 2; // 迭代次数 1 → 2，仍在允许范围内，但文件头参与了认证
    assert!(error_message(open(&changed_params, PASSPHRASE)).contains("口令错误"));

    let mut changed_body = sealed;
    let last = changed_body.len() - 1;
    changed_body[last] ^= 1;
    assert!(error_message(open(&changed_body, PASSPHRASE)).contains("口令错误"));
}

#[test]
fn foreign_files_and_hostile_parameters_fail_before_key_derivation() {
    assert!(
        error_message(open(b"not a package at all, just some text", PASSPHRASE)).contains("不是")
    );
    let mut huge = seal(&[account("alice@example.com", "pw")], PASSPHRASE, FAST, 1).unwrap();
    huge[8..12].copy_from_slice(&u32::MAX.to_le_bytes());
    assert!(error_message(open(&huge, PASSPHRASE)).contains("参数"));
    assert!(error_message(open(&huge, "")).contains("口令"));
}

#[test]
fn export_requires_a_long_enough_passphrase_and_some_accounts() {
    let accounts = [account("alice@example.com", "pw")];
    assert!(matches!(
        seal(&accounts, "short", FAST, 1),
        Err(VaultError::Validation(_))
    ));
    assert!(matches!(
        seal(&[], PASSPHRASE, FAST, 1),
        Err(VaultError::Validation(_))
    ));
    assert!(check_new_passphrase("十个汉字也算十个字符啊").is_ok());
}

#[test]
fn invalid_and_duplicate_entries_are_reported_by_position_without_secrets() {
    let sealed = seal(
        &[
            account("alice@example.com", "fictional-one"),
            account("not-an-email", "fictional-secret-two"),
            account("ALICE@example.com", "fictional-three"),
        ],
        PASSPHRASE,
        FAST,
        1,
    )
    .unwrap();
    let parsed = open(&sealed, PASSPHRASE).unwrap();
    assert_eq!(parsed.accounts.len(), 2);
    assert_eq!(parsed.duplicates, 1);
    assert_eq!(parsed.errors[0].line, 2);
    assert!(!parsed.errors[0].message.contains("fictional-secret-two"));
}

#[test]
fn oversized_grouped_exports_reject_the_batch_without_replacing_existing_files() {
    let dir = tempfile::tempdir().unwrap();
    let mut input = account("demo@example.com", "fictional");
    input.group = "组".repeat(40);
    input.extra_groups = (1..32)
        .map(|i| format!("{}{:02}", "组".repeat(38), i))
        .collect();
    input.notes = "字".repeat(1000);
    let accounts: Vec<_> = (0..MAX_ACCOUNTS)
        .map(|i| {
            let mut row = input.clone();
            row.email = format!("demo{i}@example.com");
            row
        })
        .collect();
    for extension in ["csv", EXTENSION] {
        let path = dir.path().join(format!("existing.{extension}"));
        std::fs::write(&path, b"original").unwrap();
        let result = if extension == EXTENSION {
            write_file(&path, &accounts, PASSPHRASE, 1)
        } else {
            crate::tabular::write(&path, extension, &accounts)
        };
        assert!(
            matches!(result, Err(VaultError::Validation(message)) if message.contains("分批导出")),
            "{extension}"
        );
        assert_eq!(std::fs::read(path).unwrap(), b"original");
    }
}

#[test]
fn files_use_the_default_parameters_and_are_replaced_atomically() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("migration.gamx");
    std::fs::write(&path, b"old content").unwrap();
    let accounts = [account("alice@example.com", "fictional-password")];
    write_file(&path, &accounts, PASSPHRASE, 1).unwrap();
    let bytes = std::fs::read(&path).unwrap();
    assert_eq!(&bytes[8..12], &KdfParams::DEFAULT.memory_kib.to_le_bytes());
    let parsed = read_file(&path, PASSPHRASE).unwrap();
    assert_eq!(parsed.source_name.as_deref(), Some("migration.gamx"));
    assert_eq!(parsed.accounts[0].email, "alice@example.com");

    let wrong_extension = dir.path().join("migration.csv");
    assert!(write_file(&wrong_extension, &accounts, PASSPHRASE, 1).is_err());
    assert!(!wrong_extension.exists());
    assert!(read_file(&wrong_extension, PASSPHRASE).is_err());
}
