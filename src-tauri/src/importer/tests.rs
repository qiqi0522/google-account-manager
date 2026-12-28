use super::*;

const SEED: &str = "JBSWY3DPEHPK3PXP";

#[test]
fn labeled_single_line_recognizes_optional_fields_and_password_punctuation() {
    let parsed = parse(
        "账号：Alice@example.com，密码：de:mo,\\*!----@a=b|c；辅助邮箱：Back@example.com，2fa：jbsw y3dp ehpk 3pxp",
    ).unwrap();
    assert!(parsed.errors.is_empty());
    assert_eq!(parsed.accounts.len(), 1);
    let account = &parsed.accounts[0];
    assert_eq!(account.email, "alice@example.com");
    assert_eq!(account.password, "de:mo,\\*!----@a=b|c");
    assert_eq!(account.recovery_email, "back@example.com");
    assert_eq!(account.totp_secret, SEED);
}

#[test]
fn labeled_blocks_can_omit_recovery_or_both_and_mix_with_legacy_records() {
    let parsed = parse(concat!(
        "\u{feff}账号：a@example.com\r\n密码：demo-one\r\n2FA：JBSW Y3DP EHPK 3PXP\r\n",
        "帐号: b@example.com\n登录密码: demo two\n",
        "\nEmail: c@example.com, Password: demo:three, Recovery Email: none, TOTP Secret: JBSWY3DPEHPK3PXP\n",
        "d@example.com----d!----backup@example.com----\n",
        "账户=e@example.com 密码=demo5 辅助邮箱=无 2FA=无",
    )).unwrap();
    assert!(parsed.errors.is_empty());
    assert_eq!(parsed.accounts.len(), 5);
    assert_eq!(parsed.accounts[0].totp_secret, SEED);
    assert_eq!(parsed.accounts[1].password, "demo two");
    assert!(parsed.accounts[1].totp_secret.is_empty());
    assert_eq!(parsed.accounts[2].totp_secret, SEED);
    assert_eq!(parsed.accounts[3].recovery_email, "backup@example.com");
    assert!(parsed.accounts[4].recovery_email.is_empty());
}

#[test]
fn short_records_keep_literal_passwords_and_disambiguate_the_third_field() {
    let parsed = parse(concat!(
        "a@example.com----  Demo\\* !  \n",
        "b@example.com----b----recovery@example.com\n",
        "c@example.com----c----jbsw y3dp ehpk 3pxp\n",
        "d@example.com\tdemo\t\tJBSWY3DPEHPK3PXP\n",
        "e@example.com|demo|backup@example.com|JBSWY3DPEHPK3PXP\n",
        "f@example.com----f----无----JBSWY3DPEHPK3PXP",
    ))
    .unwrap();
    assert!(parsed.errors.is_empty());
    assert_eq!(parsed.accounts.len(), 6);
    assert_eq!(parsed.accounts[0].password, "  Demo\\* !  ");
    assert_eq!(parsed.accounts[1].recovery_email, "recovery@example.com");
    assert!(parsed.accounts[2].recovery_email.is_empty());
    for row in &parsed.accounts[2..] {
        assert_eq!(row.totp_secret, SEED);
    }
}

#[test]
fn invalid_or_repeated_fields_do_not_leak_or_cross_record_boundaries() {
    let parsed = parse(concat!(
        "账号：a@example.com\n",
        "账号：b@example.com\n密码：demo\n2fa：123456\n",
        "账号：c@example.com，密码：secret-value，密码：another\n",
        "账号：d@example.com\n密码：demo4\n辅助邮箱：invalid-address\n",
        "账号：good@example.com\n密码：demo-good\n",
        "GOOD@example.com----demo-2\n",
        "other@example.com----demo----bad-key",
    ))
    .unwrap();
    assert_eq!(parsed.accounts.len(), 2);
    assert_eq!(parsed.duplicates, 1);
    assert_eq!(parsed.accounts[0].email, "good@example.com");
    assert_eq!(
        parsed
            .errors
            .iter()
            .map(|issue| issue.line)
            .collect::<Vec<_>>(),
        [1, 4, 5, 8, 12]
    );
    let errors = serde_json::to_string(&parsed.errors).unwrap();
    for private in [
        "secret-value",
        "123456",
        "another",
        "invalid-address",
        "bad-key",
        "@example.com",
    ] {
        assert!(!errors.contains(private));
    }
}

#[test]
fn mixed_labels_handle_multiple_records_in_one_line_and_empty_optionals() {
    let parsed = parse(concat!(
        "邮箱: a@example.com；密码: demo1；辅助邮箱: ；2fa: JBSWY3DPEHPK3PXP；",
        "Account: b@example.com | PWD: demo2 | Backup Email: backup@example.com\n",
        "谷歌账号：c@example.com，二步验证密钥：JBSW Y3DP EHPK 3PXP，登录密码：demo3",
    ))
    .unwrap();
    assert!(parsed.errors.is_empty());
    assert_eq!(parsed.accounts.len(), 3);
    assert!(parsed.accounts[0].recovery_email.is_empty());
    assert_eq!(parsed.accounts[1].recovery_email, "backup@example.com");
    assert_eq!(parsed.accounts[2].totp_secret, SEED);
}

#[test]
fn sparse_and_ambiguous_text_does_not_become_a_credential() {
    for line in [
        "会议通知 a@example.com 10:00",
        "https://example.com?account=person@example.com&password=demo",
        "邮箱：someone@example.com",
        "账号：user@example.com，密码：  ，2fa：JBSWY3DPEHPK3PXP",
        "me@example.com----demo----wrong----secret----extra",
        "账号：user@example.com\n密码：\n账号：other@example.com",
        "密码：demo\n账号：new@example.com",
    ] {
        assert!(parse(line).unwrap().accounts.is_empty());
    }
}

#[test]
fn logical_record_limit_applies_to_multiline_and_single_line_batches() {
    let record = "账号：a@example.com\n密码：demo\n";
    assert_eq!(
        parse(&record.repeat(MAX_ACCOUNTS)).unwrap().accounts.len(),
        MAX_ACCOUNTS
    );
    assert!(parse(&record.repeat(MAX_ACCOUNTS + 1)).is_err());
    assert!(parse(&"账号：a@example.com，密码：demo，".repeat(MAX_ACCOUNTS + 1)).is_err());
}

#[test]
fn import_preserves_literal_password_and_reports_original_line_numbers() {
    let parsed = parse("\n Alice@EXAMPLE.COM----  demo\\*password  ----backup@example.com----jbsw y3dp ehpk 3pxp\r\n\nbad-secret-line").unwrap();
    assert_eq!(parsed.accounts[0].email, "alice@example.com");
    assert_eq!(parsed.accounts[0].password, "  demo\\*password  ");
    assert_eq!(parsed.accounts[0].totp_secret, "JBSWY3DPEHPK3PXP");
    assert_eq!(parsed.errors[0].line, 4);
    assert!(!parsed.errors[0].message.contains("bad-secret-line"));
}

#[test]
fn import_detects_case_duplicates_and_allows_empty_optional_fields() {
    let parsed = parse("a@example.com----demo--------\nA@example.com----demo--------").unwrap();
    assert_eq!(parsed.accounts.len(), 2);
    assert_eq!(parsed.duplicates, 1);
}

#[test]
fn import_limits_and_invalid_keys_fail_without_echoing_secrets() {
    assert!(parse("").is_err());
    assert!(parse(&"x".repeat(MAX_IMPORT_BYTES + 1)).is_err());
    let parsed = parse("a@example.com----private-demo--------invalid1010101010").unwrap();
    assert_eq!(parsed.errors.len(), 1);
    assert!(!parsed.errors[0].message.contains("private-demo"));
}

#[test]
fn mixed_separators_do_not_truncate_passwords_or_join_unrelated_blocks() {
    let parsed = parse(concat!(
        "账号：alice@example.com----密码：demo----part----2FA：JBSW Y3DP EHPK 3PXP\n",
        "----------------\n",
        "bob@example.com|part----word|backup@example.com\n",
        "c@example.com\tdemo|word----tail\tJBSWY3DPEHPK3PXP\n",
        "【邮箱】：d@example.com，密码：demo|end，辅助邮箱：，2FA：\n",
        "e@example.com----demo,|:!--------",
    ))
    .unwrap();
    assert!(parsed.errors.is_empty());
    assert_eq!(parsed.accounts.len(), 5);
    assert_eq!(parsed.accounts[0].password, "demo----part");
    assert_eq!(parsed.accounts[0].totp_secret, SEED);
    assert_eq!(parsed.accounts[1].password, "part----word");
    assert_eq!(parsed.accounts[2].password, "demo|word----tail");
    assert_eq!(parsed.accounts[3].password, "demo|end");
    assert_eq!(parsed.accounts[4].password, "demo,|:!");
}

#[test]
fn labeled_duplicate_fields_after_an_error_do_not_overwrite_the_current_record() {
    let parsed = parse("账号：bad@example.com\n密码：demo\n备用邮箱：a@example.com\n辅助邮箱：b@example.com\n账号：good@example.com\n密码：demo-2").unwrap();
    assert_eq!(parsed.errors.len(), 1);
    assert_eq!(parsed.errors[0].line, 4);
    assert_eq!(parsed.accounts.len(), 1);
    assert_eq!(parsed.accounts[0].email, "good@example.com");
    assert!(parsed.accounts[0].recovery_email.is_empty());
}
