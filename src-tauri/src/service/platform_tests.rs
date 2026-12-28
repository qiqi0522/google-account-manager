use super::*;
use tempfile::TempDir;

fn input(provider: &str, login: &str) -> AccountInput {
    AccountInput {
        provider: provider.into(),
        email: login.into(),
        password: "fictional-password".into(),
        recovery_email: String::new(),
        totp_secret: String::new(),
        group: String::new(),
        extra_groups: Vec::new(),
        status: "active".into(),
        notes: String::new(),
        favorite: false,
    }
}

#[test]
fn muse_keeps_one_record_across_group_edits_and_reopen() {
    let dir = TempDir::new().unwrap();
    let path = dir.path().join("accounts.db");
    let mut vault = VaultService::open(path.clone()).unwrap();
    let mut account = input("muse.ai", "Artist");
    account.group = " 设计,开发 ".into();
    account.extra_groups = vec![
        " 常用 ".into(),
        "设计,开发".into(),
        "".into(),
        "收藏".into(),
    ];
    let id = vault.save(None, account).unwrap();
    assert!(vault.save(None, input("Muse AI", "Artist")).is_err());
    drop(vault);

    let mut reopened = VaultService::open(path).unwrap();
    let list = reopened.list().unwrap();
    assert_eq!(list.len(), 1);
    assert_eq!(list[0].provider, "muse");
    assert_eq!(list[0].group, "设计,开发");
    assert_eq!(list[0].extra_groups, ["常用", "收藏"]);

    let mut account = reopened.get(&id).unwrap();
    account.group.clear();
    reopened.save(Some(&id), account).unwrap();
    let updated = reopened.get(&id).unwrap();
    assert_eq!(updated.group, "常用");
    assert_eq!(updated.extra_groups, ["收藏"]);
}

#[test]
fn legacy_group_names_retain_punctuation_and_empty_extras_are_omitted() {
    let mut account = input("google", "alice@example.com");
    account.group = "开发,设计、推广；一组".into();
    let legacy = serde_json::to_value(&account).unwrap();
    assert!(legacy.get("extraGroups").is_none());
    let decoded: AccountInput = serde_json::from_value(legacy).unwrap();
    let validated = decoded.validate().unwrap();
    assert_eq!(validated.group, "开发,设计、推广；一组");
    assert!(validated.extra_groups.is_empty());
}

#[test]
fn websites_with_the_same_login_coexist_and_reopen_without_changing_mail_indexes() {
    let dir = TempDir::new().unwrap();
    let path = dir.path().join("accounts.db");
    let mut vault = VaultService::open(path.clone()).unwrap();
    let mail = vault.save(None, input("google", "demo@gmail.com")).unwrap();
    let github = vault.save(None, input("github", "demo@gmail.com")).unwrap();
    let chatgpt = vault
        .save(None, input("chatgpt", "demo@gmail.com"))
        .unwrap();
    assert_ne!(mail, github);
    assert_ne!(github, chatgpt);
    assert!(vault.save(None, input("github", "demo@gmail.com")).is_err());
    assert!(
        vault
            .save(Some(&github), input("chatgpt", "demo@gmail.com"))
            .is_err()
    );
    assert_eq!(vault.list().unwrap().len(), 3);
    drop(vault);
    let mut reopened = VaultService::open(path).unwrap();
    assert_eq!(reopened.list().unwrap().len(), 3);
    assert!(
        reopened
            .save(None, input("google", "DEMO@gmail.com"))
            .is_err()
    );
    assert_eq!(
        platform::identity("google", "demo@gmail.com"),
        "demo@gmail.com"
    );
}

#[test]
fn websites_accept_usernames_and_phones_but_mail_validation_stays_strict() {
    let dir = TempDir::new().unwrap();
    let mut vault = VaultService::open(dir.path().join("accounts.db")).unwrap();
    let wechat = vault.save(None, input("微信", "  Demo_User  ")).unwrap();
    assert_eq!(vault.get(&wechat).unwrap().email, "Demo_User");
    assert!(vault.save(None, input("douyin", "+8613800000000")).is_ok());
    assert!(vault.save(None, input("qq-account", "123456789")).is_ok());
    for login in ["", " \t", "demo\nuser", "demo user"] {
        assert!(vault.save(None, input("github", login)).is_err());
    }
    assert!(vault.save(None, input("google", "Demo_User")).is_err());
    assert!(vault.save(None, input("auto", "Demo_User")).is_err());
    assert_eq!(platform::resolve("qq"), Some("qq"));
    assert_eq!(platform::resolve("QQ账号"), Some("qq-account"));
}

#[test]
fn file_preview_and_duplicate_updates_distinguish_website_platforms() {
    let dir = TempDir::new().unwrap();
    let path = dir.path().join("accounts.csv");
    let mut vault = VaultService::open(dir.path().join("accounts.db")).unwrap();
    vault.save(None, input("google", "demo@gmail.com")).unwrap();
    std::fs::write(&path, "邮箱,密码,平台\ndemo@gmail.com,fictional,Google\ndemo@gmail.com,fictional,GitHub\ndemo@gmail.com,fictional,ChatGPT\nDemo_User,fictional,微信\n").unwrap();
    let parsed = crate::tabular::read(&path).unwrap();
    assert_eq!(parsed.accounts.len(), 4);
    assert_eq!(parsed.duplicates, 0);
    let preview = vault.preview_parsed(parsed).unwrap();
    assert_eq!(preview.duplicates, 1);
    let result = vault
        .commit_preview(&preview.preview_id, "skip", "", &[])
        .unwrap();
    assert_eq!((result.added, result.skipped), (3, 1));
    let preview = vault
        .preview_parsed(crate::tabular::read(&path).unwrap())
        .unwrap();
    assert_eq!(preview.duplicates, 4);
    let result = vault
        .commit_preview(&preview.preview_id, "update", "", &[])
        .unwrap();
    assert_eq!(result.updated, 4);
    assert_eq!(vault.list().unwrap().len(), 4);
}

#[test]
fn a_credential_update_preserves_the_existing_mail_platform() {
    let dir = TempDir::new().unwrap();
    let mut vault = VaultService::open(dir.path().join("accounts.db")).unwrap();
    let id = vault
        .save(None, input("microsoft", "member@company.cn"))
        .unwrap();
    let preview = vault
        .preview("member@company.cn----new-fictional-password--------")
        .unwrap();
    vault
        .commit_preview(&preview.preview_id, "update", "", &[])
        .unwrap();
    assert_eq!(vault.get(&id).unwrap().provider, "microsoft");
    assert_eq!(vault.get(&id).unwrap().password, "new-fictional-password");
}
