use data_encoding::BASE32_NOPAD;
use hmac::{Hmac, Mac};
use serde::Serialize;
use sha1::Sha1;
use zeroize::Zeroizing;

use crate::{
    diagnostics::LogErr,
    error::{Result, VaultError},
};

/// Google-compatible TOTP uses SHA1, six digits and a 30-second UTC step.
pub const PERIOD: u64 = 30;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TotpCode {
    pub code: String,
    pub remaining: u64,
}

/// Normalize spacing and case while rejecting malformed or very short Base32 keys.
pub fn normalize_secret(secret: &str) -> Result<String> {
    let normalized: String = secret
        .chars()
        .filter(|c| !c.is_whitespace())
        .flat_map(char::to_uppercase)
        .collect();
    if normalized.is_empty() {
        return Ok(normalized);
    }
    if !(16..=256).contains(&normalized.len()) {
        return Err(VaultError::Validation(
            "2FA 密钥长度应为 16–256 个 Base32 字符".into(),
        ));
    }
    BASE32_NOPAD.decode(normalized.as_bytes()).map_err(|_| {
        VaultError::Validation("2FA 密钥应只包含 A–Z 和 2–7，可包含分组空格".into())
    })?;
    Ok(normalized)
}

/// Calculate TOTP at an explicit timestamp so RFC vectors and boundaries are testable.
pub fn generate(secret: &str, timestamp: u64) -> Result<TotpCode> {
    let key = Zeroizing::new(
        BASE32_NOPAD
            .decode(secret.as_bytes())
            .log_err(VaultError::Integrity)?,
    );
    if key.is_empty() {
        return Err(VaultError::Validation("此账号尚未设置 2FA 密钥".into()));
    }
    let mut mac = <Hmac<Sha1> as Mac>::new_from_slice(&key).log_err(VaultError::Internal)?;
    mac.update(&(timestamp / PERIOD).to_be_bytes());
    let digest = mac.finalize().into_bytes();
    let offset = (digest[19] & 0x0f) as usize;
    let number = u32::from_be_bytes(
        digest[offset..offset + 4]
            .try_into()
            .log_err(VaultError::Internal)?,
    ) & 0x7fff_ffff;
    Ok(TotpCode {
        code: format!("{:06}", number % 1_000_000),
        remaining: PERIOD - timestamp % PERIOD,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn totp_matches_all_rfc6238_sha1_vectors_modulo_six_digits() {
        let secret = BASE32_NOPAD.encode(b"12345678901234567890");
        let vectors = [
            (59, "287082"),
            (1_111_111_109, "081804"),
            (1_111_111_111, "050471"),
            (1_234_567_890, "005924"),
            (2_000_000_000, "279037"),
            (20_000_000_000, "353130"),
        ];
        for (time, expected) in vectors {
            assert_eq!(generate(&secret, time).unwrap().code, expected);
        }
        assert_eq!(generate(&secret, 60).unwrap().remaining, 30);
        assert_eq!(generate(&secret, 59).unwrap().remaining, 1);
    }

    #[test]
    fn secret_accepts_spacing_but_rejects_invalid_base32() {
        assert_eq!(
            normalize_secret("jbsw y3dp ehpk 3pxp").unwrap(),
            "JBSWY3DPEHPK3PXP"
        );
        assert!(normalize_secret("invalid1010101010").is_err());
        assert!(normalize_secret("ABC").is_err());
    }
}
