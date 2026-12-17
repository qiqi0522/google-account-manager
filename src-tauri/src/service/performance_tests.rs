use super::*;
use std::time::{Duration, Instant};
use tempfile::TempDir;

#[test]
fn list_one_thousand_encrypted_accounts_within_interactive_budget() {
    let folder = TempDir::new().unwrap();
    let mut vault = VaultService::open(folder.path().join("performance.db")).unwrap();
    let input = (0..1000)
        .map(|index| {
            format!("demo{index}@example.com----fictional-password--------JBSWY3DPEHPK3PXP")
        })
        .collect::<Vec<_>>()
        .join("\n");
    vault.preview(&input).unwrap();
    assert_eq!(
        vault.commit_import("skip", "测试分组", &[]).unwrap().added,
        1000
    );
    let started = Instant::now();
    assert_eq!(vault.list().unwrap().len(), 1000);
    let elapsed = started.elapsed();
    assert!(
        elapsed < Duration::from_secs(1),
        "1000-account list took {elapsed:?}"
    );
    eprintln!("1000-account encrypted list: {elapsed:?}");
}
