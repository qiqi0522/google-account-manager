use zeroize::Zeroizing;

use crate::{
    crypto::VaultKey,
    diagnostics,
    error::{Result, VaultError},
};

/// Protect a random account key using the current Windows user's DPAPI credentials.
pub fn protect_key(key: &VaultKey) -> Result<Vec<u8>> {
    Ok(transform(&key[..], false)?.to_vec())
}

/// Recover the account key without displaying authentication or permission dialogs.
pub fn unprotect_key(protected: &[u8]) -> Result<VaultKey> {
    let bytes = transform(protected, true)?;
    let mut key = Zeroizing::new([0; 64]);
    if bytes.len() != key.len() {
        return Err(VaultError::LocalProtection);
    }
    key.copy_from_slice(&bytes);
    Ok(key)
}

#[cfg(windows)]
fn transform(input: &[u8], decrypt: bool) -> Result<Zeroizing<Vec<u8>>> {
    use std::ptr::{null, null_mut};
    use windows_sys::Win32::Security::Cryptography::{
        CRYPT_INTEGER_BLOB, CRYPTPROTECT_UI_FORBIDDEN, CryptProtectData, CryptUnprotectData,
    };
    if input.is_empty() || input.len() > 4096 {
        return Err(VaultError::LocalProtection);
    }
    let input = CRYPT_INTEGER_BLOB {
        cbData: input.len() as u32,
        pbData: input.as_ptr().cast_mut(),
    };
    let mut output = LocalBlob(CRYPT_INTEGER_BLOB {
        cbData: 0,
        pbData: null_mut(),
    });
    // Input blobs remain valid for the call; Windows owns the output until LocalBlob drops it.
    let success = unsafe {
        if decrypt {
            CryptUnprotectData(
                &input,
                null_mut(),
                null(),
                null(),
                null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output.0,
            )
        } else {
            CryptProtectData(
                &input,
                null(),
                null(),
                null(),
                null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output.0,
            )
        }
    };
    if success == 0 || output.0.pbData.is_null() || output.0.cbData == 0 {
        // 必须紧跟在 DPAPI 调用之后读取，Windows 错误码能区分“换了用户/电脑”和“数据损坏”。
        let cause = std::io::Error::last_os_error();
        diagnostics::record(
            "ERROR",
            VaultError::LocalProtection.code(),
            &format_args!(
                "DPAPI {} 失败：{cause}",
                if decrypt { "解密" } else { "加密" }
            ),
            std::panic::Location::caller(),
        );
        return Err(VaultError::LocalProtection);
    }
    // DPAPI returns a readable allocation of cbData bytes, owned by the guard below.
    let bytes = unsafe { std::slice::from_raw_parts(output.0.pbData, output.0.cbData as usize) };
    Ok(Zeroizing::new(bytes.to_vec()))
}

#[cfg(windows)]
struct LocalBlob(windows_sys::Win32::Security::Cryptography::CRYPT_INTEGER_BLOB);

#[cfg(windows)]
impl Drop for LocalBlob {
    fn drop(&mut self) {
        use zeroize::Zeroize;
        if !self.0.pbData.is_null() {
            // This allocation is exclusively owned by this guard and must be released with LocalFree.
            unsafe {
                std::slice::from_raw_parts_mut(self.0.pbData, self.0.cbData as usize).zeroize();
                windows_sys::Win32::Foundation::LocalFree(self.0.pbData.cast());
            }
        }
    }
}

#[cfg(not(windows))]
fn transform(_: &[u8], _: bool) -> Result<Zeroizing<Vec<u8>>> {
    Err(VaultError::LocalProtection)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn current_windows_user_roundtrips_a_random_key_without_a_password() {
        let key = Zeroizing::new(crate::crypto::random_bytes::<64>());
        let protected = protect_key(&key).unwrap();
        assert!(!protected.windows(64).any(|window| window == &key[..]));
        assert_eq!(&*unprotect_key(&protected).unwrap(), &*key);
        let mut damaged = protected;
        damaged[0] ^= 0xff;
        assert!(unprotect_key(&damaged).is_err());
    }
}
