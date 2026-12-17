use serde::{Deserialize, Serialize};
use zeroize::{Zeroize, ZeroizeOnDrop};

use crate::{
    error::{Result, VaultError},
    platform,
    totp::normalize_secret,
};

pub const MAX_ACCOUNTS: usize = 5000;
const MAX_LOGIN_BYTES: usize = 254;
/// 每个账号的分组数量及单个分组的字符上限。
const MAX_GROUPS: usize = 32;
const MAX_GROUP_CHARS: usize = 40;

/// 旧版分组名允许逗号等标点，因此始终按完整名称去重并保留首次出现的顺序。
pub fn normalize_groups(group: &str, extra_groups: &[String]) -> Result<(String, Vec<String>)> {
    let mut names: Vec<&str> = Vec::new();
    for name in std::iter::once(group).chain(extra_groups.iter().map(String::as_str)) {
        let name = name.trim();
        if name.is_empty() || names.contains(&name) {
            continue;
        }
        if name.chars().count() > MAX_GROUP_CHARS {
            return Err(VaultError::Validation(format!(
                "每个分组名最多 {MAX_GROUP_CHARS} 字"
            )));
        }
        if names.len() >= MAX_GROUPS {
            return Err(VaultError::Validation(format!(
                "每个账号最多加入 {MAX_GROUPS} 个分组"
            )));
        }
        names.push(name);
    }
    let mut names = names.into_iter().map(str::to_owned);
    Ok((names.next().unwrap_or_default(), names.collect()))
}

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
    /// 空数组不写入，单分组记录保持旧版密文内的 JSON 结构。
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub extra_groups: Vec<String>,
    pub status: String,
    pub notes: String,
    pub favorite: bool,
}

impl AccountInput {
    /// Validate every IPC or import field and preserve the password verbatim.
    pub fn validate(mut self) -> Result<Self> {
        // 平台留空或 auto 时按邮箱域名识别；填写了则必须是已知平台（ID、名称或别名均可）。
        let provider = self.provider.trim();
        self.provider = if provider.is_empty() || provider.eq_ignore_ascii_case(platform::AUTO) {
            self.email = normalize_email(&self.email)?;
            platform::detect(&self.email).to_owned()
        } else {
            platform::resolve(provider)
                .ok_or_else(|| {
                    VaultError::Validation("平台无效，请留空自动识别或选择已支持的平台".into())
                })?
                .to_owned()
        };
        self.email = if platform::is_website(&self.provider) {
            normalize_website_login(&self.email)?
        } else {
            normalize_email(&self.email)?
        };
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
        (self.group, self.extra_groups) = normalize_groups(&self.group, &self.extra_groups)?;
        if self.notes.chars().count() > 4000 {
            return Err(VaultError::Validation("备注最多 4000 字".into()));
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

/// 网站支持邮箱、手机号和用户名；邮箱仍使用既有规范，用户名保留原字符和大小写。
fn normalize_website_login(login: &str) -> Result<String> {
    let login = login.trim();
    if login.is_empty()
        || login.len() > MAX_LOGIN_BYTES
        || login.chars().any(|c| c.is_whitespace() || c.is_control())
    {
        return Err(VaultError::Validation(
            "登录账号不能为空，不能包含空白或控制字符，且不能超过 254 字节".into(),
        ));
    }
    if let Ok(email) = normalize_email(login) {
        return Ok(email);
    }
    Ok(login.to_owned())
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
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub extra_groups: Vec<String>,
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
            extra_groups: input.extra_groups.clone(),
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
    if email.len() > MAX_LOGIN_BYTES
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
