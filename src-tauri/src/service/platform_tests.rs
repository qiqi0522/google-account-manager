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
        status: "active".into(),
        notes: String::new(),
        favorite: false,
    }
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
        .commit_preview(&preview.preview_id, "skip", "")
        .unwrap();
    assert_eq!((result.added, result.skipped), (3, 1));
    let preview = vault
        .preview_parsed(crate::tabular::read(&path).unwrap())
        .unwrap();
    assert_eq!(preview.duplicates, 4);
    let result = vault
        .commit_preview(&preview.preview_id, "update", "")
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
        .commit_preview(&preview.preview_id, "update", "")
        .unwrap();
    assert_eq!(vault.get(&id).unwrap().provider, "microsoft");
    assert_eq!(vault.get(&id).unwrap().password, "new-fictional-password");
}
