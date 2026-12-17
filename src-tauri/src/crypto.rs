use aes_gcm::{
    Aes256Gcm, KeyInit, Nonce,
    aead::{Aead, Payload},
};
use hmac::{Hmac, Mac};
use rand::{RngCore, rngs::OsRng};
use sha2::Sha256;
use zeroize::Zeroizing;

use crate::{
    diagnostics::LogErr,
    error::{Result, VaultError},
};

/// AES-GCM uses a fresh 96-bit nonce; account keys contain separate encryption and lookup halves.
const NONCE_BYTES: usize = 12;
pub type VaultKey = Zeroizing<[u8; 64]>;

/// Generate random bytes using the operating system's cryptographic RNG.
pub fn random_bytes<const N: usize>() -> [u8; N] {
    let mut output = [0; N];
    OsRng.fill_bytes(&mut output);
    output
}

/// Encrypt a payload with a fresh nonce and authenticate its owning record ID.
pub fn encrypt(key: &VaultKey, plaintext: &[u8], context: &str) -> Result<Vec<u8>> {
    let cipher = Aes256Gcm::new_from_slice(&key[..32]).log_err(VaultError::Internal)?;
    let nonce = random_bytes::<NONCE_BYTES>();
    let mut output = nonce.to_vec();
    let encrypted = cipher
        .encrypt(
            &Nonce::from(nonce),
            Payload {
                msg: plaintext,
                aad: context.as_bytes(),
            },
        )
        .log_err(VaultError::Internal)?;
    output.extend_from_slice(&encrypted);
    Ok(output)
}

/// Reject truncated, modified or cross-record ciphertext; plaintext is zeroized on drop.
pub fn decrypt(key: &VaultKey, ciphertext: &[u8], context: &str) -> Result<Zeroizing<Vec<u8>>> {
    if ciphertext.len() < NONCE_BYTES + 16 {
        return Err(VaultError::Integrity);
    }
    let cipher = Aes256Gcm::new_from_slice(&key[..32]).log_err(VaultError::Internal)?;
    let nonce: [u8; NONCE_BYTES] = ciphertext[..NONCE_BYTES]
        .try_into()
        .log_err(VaultError::Integrity)?;
    cipher
        .decrypt(
            &Nonce::from(nonce),
            Payload {
                msg: &ciphertext[NONCE_BYTES..],
                aad: context.as_bytes(),
            },
        )
        .map(Zeroizing::new)
        .log_err(VaultError::Integrity)
}

/// Produce a keyed, non-reversible normalized email index for deduplication.
pub fn email_hash(key: &VaultKey, email: &str) -> Result<Vec<u8>> {
    let mut mac =
        <Hmac<Sha256> as Mac>::new_from_slice(&key[32..]).log_err(VaultError::Internal)?;
    mac.update(email.as_bytes());
    Ok(mac.finalize().into_bytes().to_vec())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encryption_rejects_tampering_and_record_swaps() {
        let key = Zeroizing::new([7; 64]);
        let mut encrypted = encrypt(&key, b"fictional private record", "record-1").unwrap();
        assert_eq!(
            &**decrypt(&key, &encrypted, "record-1").unwrap(),
            b"fictional private record"
        );
        assert!(decrypt(&key, &encrypted, "record-2").is_err());
        encrypted[15] ^= 1;
        assert!(decrypt(&key, &encrypted, "record-1").is_err());
        assert!(decrypt(&key, &[0; 10], "record-1").is_err());
    }

    #[test]
    fn encryption_uses_unique_nonces() {
        let key = Zeroizing::new([7; 64]);
        assert_ne!(
            encrypt(&key, b"same", "id").unwrap(),
            encrypt(&key, b"same", "id").unwrap()
        );
    }
}
