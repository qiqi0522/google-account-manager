mod fields;
mod record;

use fields::Field;
use record::Record;
use std::collections::{HashMap, HashSet};

use serde::Serialize;

use crate::{
    error::{Result, VaultError},
    model::{AccountInput, MAX_ACCOUNTS},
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
    pub recovery_count: usize,
    pub totp_count: usize,
    pub duplicates: usize,
    pub emails: Vec<String>,
    /// 与 `emails` 一一对应的平台 ID（识别或文件指定的结果）。
    pub providers: Vec<String>,
    pub errors: Vec<ImportIssue>,
}

#[derive(Default)]
pub struct ParsedImport {
    pub source_name: Option<String>,
    pub accounts: Vec<AccountInput>,
    pub errors: Vec<ImportIssue>,
    pub duplicates: usize,
    /// 仅文本简写需要区分省略与显式清空。键是有效记录的序号，不是物理行号。
    pub omitted: HashMap<usize, OmittedFields>,
}

pub struct OmittedFields {
    pub recovery_email: bool,
    pub totp_secret: bool,
}

pub(crate) fn credential_column(normalized: &str) -> Option<usize> {
    fields::named(normalized).map(|field| field as usize)
}

impl ParsedImport {
    fn push_record(&mut self, record: Record<'_>, seen: &mut HashSet<String>) -> Result<()> {
        if self.accounts.len() + self.errors.len() >= MAX_ACCOUNTS {
            return Err(VaultError::Validation("每次最多导入 5000 条记录".into()));
        }
        match record.validate() {
            Ok((input, omitted)) => {
                if !seen.insert(input.email.clone()) {
                    self.duplicates += 1;
                }
                if omitted.recovery_email || omitted.totp_secret {
                    self.omitted.insert(self.accounts.len(), omitted);
                }
                self.accounts.push(input);
            }
            Err(error) => self.errors.push(error),
        }
        Ok(())
    }
}

/// A new account label starts a new record. Never join credentials across a malformed line.
pub fn parse(text: &str) -> Result<ParsedImport> {
    if text.len() > MAX_IMPORT_BYTES {
        return Err(VaultError::Validation("每次导入最多 2 MiB 文本".into()));
    }
    let mut parsed = ParsedImport::default();
    let mut seen = HashSet::new();
    let mut current = None;
    for (index, line) in text.lines().enumerate() {
        let line = line.trim_start_matches('\u{feff}');
        if line.trim().is_empty() {
            continue;
        }
        let number = index + 1;
        if let Some(fields) = fields::labeled(line) {
            for (field, value) in fields {
                if field == Field::Email
                    && let Some(previous) = current.take()
                {
                    parsed.push_record(previous, &mut seen)?;
                }
                current
                    .get_or_insert_with(|| Record::new(number))
                    .set(field, number, value);
            }
        } else {
            if let Some(previous) = current.take() {
                parsed.push_record(previous, &mut seen)?;
            }
            let divider = line.trim();
            if divider.len() >= 3 && divider.chars().all(|c| matches!(c, '-' | '=' | '—')) {
                continue;
            }
            parsed.push_record(Record::positional(number, line), &mut seen)?;
        }
    }
    if let Some(last) = current {
        parsed.push_record(last, &mut seen)?;
    }
    if parsed.accounts.is_empty() && parsed.errors.is_empty() {
        return Err(VaultError::Validation(
            "没有可识别的账号文本，请复制或粘贴邮箱和密码".into(),
        ));
    }
    Ok(parsed)
}

#[cfg(test)]
mod tests;
