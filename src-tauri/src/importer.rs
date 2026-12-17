use std::collections::HashSet;

use serde::Serialize;

use crate::{
    error::{Result, VaultError},
    model::{AccountInput, MAX_ACCOUNTS},
    platform,
};

/// Bound untrusted clipboard/manual import text to 2 MiB.
pub const MAX_IMPORT_BYTES: usize = 2 * 1024 * 1024;

#[derive(Serialize)]
pub struct ImportIssue {
    pub line: usize,
    pub message: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportPreview {
    pub preview_id: String,
    pub source_name: Option<String>,
    pub valid: usize,
    pub duplicates: usize,
    pub emails: Vec<String>,
    /// 与 `emails` 一一对应的平台 ID（识别或文件指定的结果）。
    pub providers: Vec<String>,
    pub errors: Vec<ImportIssue>,
}

pub struct ParsedImport {
    pub source_name: Option<String>,
    pub accounts: Vec<AccountInput>,
    pub errors: Vec<ImportIssue>,
    pub duplicates: usize,
}

/// Parse lines without including passwords, seeds or original text in errors.
pub fn parse(text: &str) -> Result<ParsedImport> {
    if text.len() > MAX_IMPORT_BYTES {
        return Err(VaultError::Validation("每次导入最多 2 MiB 文本".into()));
    }
    let mut parsed = ParsedImport {
        source_name: None,
        accounts: vec![],
        errors: vec![],
        duplicates: 0,
    };
    let mut seen = HashSet::new();
    let lines: Vec<_> = text
        .lines()
        .filter(|line| !line.trim().is_empty())
        .collect();
    if lines.len() > MAX_ACCOUNTS {
        return Err(VaultError::Validation("每次最多导入 5000 行".into()));
    }
    for (index, line) in text.lines().enumerate() {
        if line.trim().is_empty() {
            continue;
        }
        match parse_line(line.trim_start_matches('\u{feff}')) {
            Ok(input) => {
                if !seen.insert(input.email.clone()) {
                    parsed.duplicates += 1;
                }
                parsed.accounts.push(input);
            }
            Err(error) => parsed.errors.push(ImportIssue {
                line: index + 1,
                message: error.to_string(),
            }),
        }
    }
    if parsed.accounts.is_empty() && parsed.errors.is_empty() {
        return Err(VaultError::Validation(
            "剪贴板中没有账号，请先复制四段格式的账号文本".into(),
        ));
    }
    Ok(parsed)
}

fn parse_line(line: &str) -> Result<AccountInput> {
    let fields: Vec<_> = line.split("----").collect();
    if fields.len() != 4 {
        return Err(VaultError::Validation(
            "需要四段：邮箱----密码----备用邮箱----2FA密钥".into(),
        ));
    }
    AccountInput {
        provider: platform::AUTO.into(),
        email: fields[0].into(),
        password: fields[1].into(),
        recovery_email: fields[2].into(),
        totp_secret: fields[3].into(),
        group: String::new(),
        extra_groups: Vec::new(),
        status: "active".into(),
        notes: String::new(),
        favorite: false,
    }
    .validate()
}

#[cfg(test)]
mod tests {
    use super::*;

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
}
