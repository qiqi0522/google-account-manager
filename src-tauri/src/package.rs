//! 带口令的加密迁移包（`.gamx`），用于换电脑、重装系统时转移账号。
//!
//! 本机加密备份的密钥由 Windows DPAPI 保护，离开当前用户和电脑就无法解开；
//! Excel / CSV 导出又是明文。迁移包用用户设置的口令派生密钥，在任何电脑上都能导入。
//!
//! 文件结构（所有整数为小端）：
//!
//! | 偏移 | 长度 | 内容 |
//! | --- | --- | --- |
//! | 0 | 8 | 魔数与格式版本 `GAMXPK01` |
//! | 8 | 4 | Argon2id 内存（KiB） |
//! | 12 | 4 | Argon2id 迭代次数 |
//! | 16 | 4 | Argon2id 并行度 |
//! | 20 | 16 | 随机盐 |
//! | 36 | 12 | AES-GCM 随机 nonce |
//! | 48 | … | AES-256-GCM 密文（含 16 字节认证标签） |
//!
//! 整个 48 字节文件头作为 AES-GCM 的附加认证数据，篡改参数或盐都会导致解密失败。

use std::{collections::HashSet, fs::File, io::Read, io::Write, path::Path};

use aes_gcm::{
    Aes256Gcm, KeyInit, Nonce,
    aead::{Aead, Payload},
};
use argon2::{Algorithm, Argon2, Params, Version};
use serde::{Deserialize, Serialize};
use zeroize::Zeroizing;

use crate::{
    crypto,
    diagnostics::LogErr,
    error::{Result, VaultError},
    importer::{ImportIssue, ParsedImport},
    model::{AccountInput, MAX_ACCOUNTS},
    platform,
};

pub const EXTENSION: &str = "gamx";
pub const MIN_PASSPHRASE_CHARS: usize = 10;
const MAX_PASSPHRASE_BYTES: usize = 1024;
const MAX_PACKAGE_BYTES: u64 = 32 * 1024 * 1024;

const MAGIC: &[u8; 8] = b"GAMXPK01";
const SALT_BYTES: usize = 16;
const NONCE_BYTES: usize = 12;
const TAG_BYTES: usize = 16;
const HEADER_BYTES: usize = MAGIC.len() + 12 + SALT_BYTES + NONCE_BYTES;
const KEY_BYTES: usize = 32;
const PAYLOAD_FORMAT: &str = "account-manager-package";
const PAYLOAD_VERSION: u32 = 1;

/// Argon2id 参数。导出固定用 `DEFAULT`，导入时只接受上下限之内的值，
/// 防止被构造的文件用超大参数耗尽内存，或用过小参数削弱口令保护。
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct KdfParams {
    pub memory_kib: u32,
    pub iterations: u32,
    pub lanes: u32,
}

impl KdfParams {
    /// 64 MiB、3 次迭代：桌面电脑上约 0.3–0.6 秒，显著拖慢离线猜口令。
    pub const DEFAULT: Self = Self {
        memory_kib: 64 * 1024,
        iterations: 3,
        lanes: 1,
    };
    const MIN_MEMORY_KIB: u32 = 8 * 1024;
    const MAX_MEMORY_KIB: u32 = 256 * 1024;
    const MAX_ITERATIONS: u32 = 10;
    const MAX_LANES: u32 = 4;

    fn is_acceptable(self) -> bool {
        (Self::MIN_MEMORY_KIB..=Self::MAX_MEMORY_KIB).contains(&self.memory_kib)
            && (1..=Self::MAX_ITERATIONS).contains(&self.iterations)
            && (1..=Self::MAX_LANES).contains(&self.lanes)
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct PayloadOut<'a> {
    format: &'a str,
    version: u32,
    exported_at: u64,
    accounts: &'a [AccountInput],
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PayloadIn {
    format: String,
    version: u32,
    accounts: Vec<AccountInput>,
}

fn invalid(message: &str) -> VaultError {
    VaultError::Validation(message.into())
}

/// 导出前检查口令强度；导入时只要求非空，具体对错由解密结果决定。
pub fn check_new_passphrase(passphrase: &str) -> Result<()> {
    if passphrase.chars().count() < MIN_PASSPHRASE_CHARS {
        return Err(invalid("迁移包口令至少 10 个字符"));
    }
    if passphrase.len() > MAX_PASSPHRASE_BYTES {
        return Err(invalid("迁移包口令不能超过 1024 字节"));
    }
    Ok(())
}

/// 把账号加密成迁移包字节。
pub fn seal(
    accounts: &[AccountInput],
    passphrase: &str,
    params: KdfParams,
    exported_at: u64,
) -> Result<Vec<u8>> {
    check_new_passphrase(passphrase)?;
    if accounts.is_empty() || accounts.len() > MAX_ACCOUNTS {
        return Err(invalid("请选择 1 至 5000 个账号导出"));
    }
    let salt = crypto::random_bytes::<SALT_BYTES>();
    let nonce = crypto::random_bytes::<NONCE_BYTES>();
    let mut output = Vec::with_capacity(HEADER_BYTES + TAG_BYTES);
    output.extend_from_slice(MAGIC);
    output.extend_from_slice(&params.memory_kib.to_le_bytes());
    output.extend_from_slice(&params.iterations.to_le_bytes());
    output.extend_from_slice(&params.lanes.to_le_bytes());
    output.extend_from_slice(&salt);
    output.extend_from_slice(&nonce);

    let plaintext = Zeroizing::new(
        serde_json::to_vec(&PayloadOut {
            format: PAYLOAD_FORMAT,
            version: PAYLOAD_VERSION,
            exported_at,
            accounts,
        })
        .log_err(VaultError::Internal)?,
    );
    // GCM 密文长度等于明文长度加认证标签，超限时在口令派生和写盘前返回。
    if plaintext.len() as u64 > MAX_PACKAGE_BYTES - (HEADER_BYTES + TAG_BYTES) as u64 {
        return Err(invalid("迁移包超过 32 MiB，请缩小筛选范围后分批导出"));
    }
    let key = derive_key(passphrase, &salt, params)?;
    let cipher = Aes256Gcm::new_from_slice(&key[..]).log_err(VaultError::Internal)?;
    let ciphertext = cipher
        .encrypt(
            Nonce::from_slice(&nonce),
            Payload {
                msg: &plaintext,
                aad: &output,
            },
        )
        .log_err(VaultError::Internal)?;
    output.extend_from_slice(&ciphertext);
    Ok(output)
}

/// 解密迁移包并逐条校验，得到与 Excel / CSV 导入相同的预览快照。
pub fn open(bytes: &[u8], passphrase: &str) -> Result<ParsedImport> {
    if passphrase.is_empty() || passphrase.len() > MAX_PASSPHRASE_BYTES {
        return Err(invalid("请输入导出时设置的迁移包口令"));
    }
    if bytes.len() < HEADER_BYTES + TAG_BYTES || &bytes[..MAGIC.len()] != MAGIC {
        return Err(invalid("这不是本软件导出的加密迁移包"));
    }
    let (header, ciphertext) = bytes.split_at(HEADER_BYTES);
    let read_u32 = |offset: usize| {
        let mut value = [0; 4];
        value.copy_from_slice(&header[offset..offset + 4]);
        u32::from_le_bytes(value)
    };
    let params = KdfParams {
        memory_kib: read_u32(8),
        iterations: read_u32(12),
        lanes: read_u32(16),
    };
    if !params.is_acceptable() {
        return Err(invalid("迁移包参数不受支持，文件可能已损坏"));
    }
    let salt = &header[20..20 + SALT_BYTES];
    let nonce = &header[20 + SALT_BYTES..];
    let key = derive_key(passphrase, salt, params)?;
    let cipher = Aes256Gcm::new_from_slice(&key[..]).log_err(VaultError::Internal)?;
    // 口令错误和文件被改动在 AES-GCM 下无法区分，也不应区分，统一提示。
    let plaintext = Zeroizing::new(
        cipher
            .decrypt(
                Nonce::from_slice(nonce),
                Payload {
                    msg: ciphertext,
                    aad: header,
                },
            )
            .map_err(|_| invalid("口令错误，或迁移包已损坏"))?,
    );
    let payload: PayloadIn =
        serde_json::from_slice(&plaintext).map_err(|_| invalid("迁移包内容无法识别"))?;
    if payload.format != PAYLOAD_FORMAT || payload.version != PAYLOAD_VERSION {
        return Err(invalid("迁移包版本不受支持，请升级软件后再导入"));
    }
    if payload.accounts.len() > MAX_ACCOUNTS {
        return Err(invalid("每次最多导入 5000 个账号"));
    }
    Ok(validate_accounts(payload.accounts))
}

/// 迁移包来自本软件，但仍按手工输入的标准逐条校验；序号从 1 开始，对应导出时的顺序。
fn validate_accounts(accounts: Vec<AccountInput>) -> ParsedImport {
    let mut parsed = ParsedImport {
        source_name: None,
        accounts: Vec::with_capacity(accounts.len()),
        errors: vec![],
        duplicates: 0,
    };
    let mut seen = HashSet::new();
    for (index, account) in accounts.into_iter().enumerate() {
        match account.validate() {
            Ok(account) => {
                if !seen.insert(platform::identity(&account.provider, &account.email)) {
                    parsed.duplicates += 1;
                }
                parsed.accounts.push(account);
            }
            Err(error) => parsed.errors.push(ImportIssue {
                line: index + 1,
                message: error.to_string(),
            }),
        }
    }
    parsed
}

fn derive_key(
    passphrase: &str,
    salt: &[u8],
    params: KdfParams,
) -> Result<Zeroizing<[u8; KEY_BYTES]>> {
    let params = Params::new(
        params.memory_kib,
        params.iterations,
        params.lanes,
        Some(KEY_BYTES),
    )
    .log_err(VaultError::Internal)?;
    let mut key = Zeroizing::new([0; KEY_BYTES]);
    Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
        .hash_password_into(passphrase.as_bytes(), salt, &mut key[..])
        .log_err(VaultError::Internal)?;
    Ok(key)
}

/// 读取用户选择的迁移包文件。
pub fn read_file(path: &Path, passphrase: &str) -> Result<ParsedImport> {
    if !path
        .extension()
        .and_then(|ext| ext.to_str())
        .is_some_and(|ext| ext.eq_ignore_ascii_case(EXTENSION))
    {
        return Err(invalid("请选择 .gamx 加密迁移包"));
    }
    let file = File::open(path)?;
    if file.metadata()?.len() > MAX_PACKAGE_BYTES {
        return Err(invalid("迁移包不能超过 32 MiB"));
    }
    let mut bytes = Vec::new();
    file.take(MAX_PACKAGE_BYTES + 1).read_to_end(&mut bytes)?;
    let mut parsed = open(&bytes, passphrase)?;
    parsed.source_name = path
        .file_name()
        .map(|name| name.to_string_lossy().into_owned());
    Ok(parsed)
}

/// 先写同目录临时文件再原子替换，失败时不会截断已有的目标文件。
pub fn write_file(
    path: &Path,
    accounts: &[AccountInput],
    passphrase: &str,
    exported_at: u64,
) -> Result<()> {
    if !path
        .extension()
        .and_then(|ext| ext.to_str())
        .is_some_and(|ext| ext.eq_ignore_ascii_case(EXTENSION))
    {
        return Err(invalid("迁移包文件扩展名必须是 .gamx"));
    }
    let sealed = seal(accounts, passphrase, KdfParams::DEFAULT, exported_at)?;
    let parent = path
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
        .ok_or(VaultError::File)?;
    let mut temporary = tempfile::NamedTempFile::new_in(parent)?;
    temporary.write_all(&sealed)?;
    temporary.as_file_mut().sync_all()?;
    temporary.persist(path).log_err(VaultError::File)?;
    Ok(())
}

#[cfg(test)]
mod tests;
