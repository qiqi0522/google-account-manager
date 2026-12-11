use serde::{Deserialize, Serialize};
use zeroize::{Zeroize, ZeroizeOnDrop};

use crate::{
    error::{Result, VaultError},
    totp::normalize_secret,
};

/// Account providers are stored explicitly for future platform adapters; v1 accepts Google.
pub const PROVIDER_GOOGLE: &str = "google";
pub const MAX_ACCOUNTS: usize = 5000;

/// Sensitive input is never Debug-printed and is zeroized when dropped.
#[derive(Clone, Serialize, Deserialize, Zeroize, ZeroizeOnDrop)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AccountInput {
    pub provider: String,
    pub email: String,
    pub password: String,
    pub recovery_email: String,
    pub totp_secret: String,
    pub group: String,
    pub status: String,
    pub notes: String,
    pub favorite: bool,
}

impl AccountInput {
    /// Validate every IPC or import field and preserve the password verbatim.
    pub fn validate(mut self) -> Result<Self> {
        if self.provider != PROVIDER_GOOGLE {
            return Err(VaultError::Validation("当前版本支持 Google 账号".into()));
        }
        self.email = normalize_email(&self.email)?;
        if !self.recovery_email.trim().is_empty() {
            self.recovery_email = normalize_email(&self.recovery_email)?;
        } else {
            self.recovery_email.clear();
        }
        if self.password.is_empty() || self.password.len() > 1024 {
            return Err(VaultError::Validation(
                "登录密码不能为空，且不能超过 1024 字节".into(),
            ));
        }
        self.totp_secret = normalize_secret(&self.totp_secret)?;
        self.group = self.group.trim().to_string();
        if self.group.chars().count() > 40 || self.notes.chars().count() > 4000 {
            return Err(VaultError::Validation(
                "分组最多 40 字，备注最多 4000 字".into(),
            ));
        }
        if !["active", "attention", "disabled"].contains(&self.status.as_str()) {
            return Err(VaultError::Validation("账号状态无效".into()));
        }
        if self.password.chars().any(char::is_control) {
            return Err(VaultError::Validation(
                "密码不能包含换行、制表符等控制字符".into(),
            ));
        }
        Ok(self)
    }
}

/// Summaries intentionally omit password and TOTP seed.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountSummary {
    pub id: String,
    pub provider: String,
    pub email: String,
    pub recovery_email: String,
    pub group: String,
    pub status: String,
    pub notes: String,
    pub favorite: bool,
    pub has_totp: bool,
    pub updated_at: u64,
}

impl AccountSummary {
    /// Convert a decrypted record to a display-safe representation.
    pub fn from_input(id: String, input: &AccountInput, updated_at: u64) -> Self {
        Self {
            id,
            provider: input.provider.clone(),
            email: input.email.clone(),
            recovery_email: input.recovery_email.clone(),
            group: input.group.clone(),
            status: input.status.clone(),
            notes: input.notes.clone(),
            favorite: input.favorite,
            has_totp: !input.totp_secret.is_empty(),
            updated_at,
        }
    }
}

/// Normalize ASCII mailbox identity for indexed duplicate detection, including Workspace domains.
pub fn normalize_email(email: &str) -> Result<String> {
    let email = email.trim().to_ascii_lowercase();
    let valid_parts = email.split_once('@').is_some_and(|(local, domain)| {
        !local.is_empty()
            && !domain.starts_with('.')
            && !domain.ends_with('.')
            && domain.contains('.')
            && !domain.contains('@')
    });
    if email.len() > 254
        || !email.is_ascii()
        || email.chars().any(|c| c.is_whitespace() || c.is_control())
        || !valid_parts
    {
        return Err(VaultError::Validation(
            "邮箱格式无效，请填写完整邮箱地址".into(),
        ));
    }
    Ok(email)
}
