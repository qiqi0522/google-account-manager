use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter, Manager};

use crate::{
    crypto,
    importer::{self, MAX_IMPORT_BYTES, ParsedImport},
};

/// Tracks only sequence numbers and salted fingerprints; clipboard plaintext is never retained here.
pub struct AutoClipboard {
    last_sequence: Option<u32>,
    last_prompted: Option<[u8; 32]>,
    owned_copy: Option<[u8; 32]>,
    copy_generation: u64,
    salt: [u8; 32],
}

impl AutoClipboard {
    /// Start a process-local recognition history without any persisted clipboard contents.
    pub fn new() -> Self {
        Self {
            last_sequence: None,
            last_prompted: None,
            owned_copy: None,
            copy_generation: 0,
            salt: crypto::random_bytes::<32>(),
        }
    }

    /// Retry busy clipboard reads without repeatedly parsing unchanged successful reads.
    pub fn should_read(&self, sequence: u32) -> bool {
        sequence != 0 && self.last_sequence != Some(sequence)
    }

    /// Recognize labeled and delimited accounts; ordinary text and malformed-only batches stay silent.
    pub fn inspect(&mut self, sequence: u32, text: &str) -> Option<ParsedImport> {
        if !self.should_read(sequence) {
            return None;
        }
        self.last_sequence = Some(sequence);
        if text.len() > MAX_IMPORT_BYTES
            || !text.contains('@')
            || !(text.contains("----") || text.contains([':', '：', '=', '＝', '\t', '|', '｜']))
        {
            return None;
        }
        let fingerprint = Some(self.fingerprint(text));
        if self.last_prompted == fingerprint || self.owned_copy == fingerprint {
            return None;
        }
        let parsed = importer::parse(text).ok()?;
        if parsed.accounts.is_empty() {
            return None;
        }
        Some(parsed)
    }

    /// Both manual and automatic previews suppress repeated prompts for the same copied content.
    pub fn acknowledge(&mut self, sequence: u32, text: &str) {
        self.last_sequence = Some(sequence);
        self.last_prompted = Some(self.fingerprint(text));
    }

    /// Ignore the app's own copied records and renew its clipboard-cleanup lease on every copy.
    pub fn own_copy(&mut self, text: &str) -> u64 {
        self.owned_copy = Some(self.fingerprint(text));
        self.copy_generation = self.copy_generation.wrapping_add(1);
        self.copy_generation
    }

    /// An older cleanup timer must not erase a more recently copied value.
    pub fn is_latest_copy(&self, generation: u64) -> bool {
        self.copy_generation == generation
    }

    fn fingerprint(&self, text: &str) -> [u8; 32] {
        let mut digest = Sha256::new();
        digest.update(self.salt);
        digest.update(text.as_bytes());
        digest.finalize().into()
    }
}

/// Reading this Win32 counter does not open the clipboard or retrieve its contents.
#[cfg(windows)]
pub fn sequence_number() -> u32 {
    // No pointers or handles are involved; the counter belongs to the current window station.
    unsafe { windows_sys::Win32::System::DataExchange::GetClipboardSequenceNumber() }
}

#[cfg(not(windows))]
pub fn sequence_number() -> u32 {
    0
}

/// Native timing keeps clipboard change notifications running when the window is in the background.
pub fn start_notifications(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let mut last_sequence = 0;
        loop {
            tokio::time::sleep(std::time::Duration::from_millis(500)).await;
            if app.get_webview_window("main").is_none() {
                continue;
            }
            let sequence = sequence_number();
            if sequence == 0 || sequence == last_sequence {
                continue;
            }
            last_sequence = sequence;
            if app.emit_to("main", "clipboard-changed", ()).is_err() {
                break;
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    const RECORD: &str = "alice@example.com----fictional-password--------JBSWY3DPEHPK3PXP";

    #[test]
    fn only_valid_accounts_are_recognized_and_mixed_batches_keep_error_lines() {
        let mut monitor = AutoClipboard::new();
        assert!(monitor.inspect(1, "ordinary copied text").is_none());
        assert!(monitor.inspect(2, "bad----format----only").is_none());
        let parsed = monitor
            .inspect(3, &format!("{RECORD}\ninvalid-line"))
            .unwrap();
        assert_eq!(parsed.accounts.len(), 1);
        assert_eq!(parsed.errors[0].line, 2);
        assert!(monitor.inspect(3, RECORD).is_none());
    }

    #[test]
    fn dismissed_content_stays_suppressed_and_a_different_account_is_detected() {
        let mut monitor = AutoClipboard::new();
        assert!(monitor.inspect(1, RECORD).is_some());
        monitor.acknowledge(1, RECORD);
        assert!(monitor.inspect(2, RECORD).is_none());
        assert!(monitor.inspect(3, "ordinary text").is_none());
        assert!(monitor.inspect(4, RECORD).is_none());
        assert!(
            monitor
                .inspect(5, "bob@example.com----fictional-password--------")
                .is_some()
        );
    }

    #[test]
    fn inaccessible_and_oversized_clipboards_do_not_create_candidates() {
        let mut monitor = AutoClipboard::new();
        assert!(monitor.inspect(0, RECORD).is_none());
        assert!(
            monitor
                .inspect(1, &"x".repeat(MAX_IMPORT_BYTES + 1))
                .is_none()
        );
        assert!(monitor.should_read(2));
    }

    #[test]
    fn copying_an_existing_record_does_not_trigger_import_or_hide_a_different_external_copy() {
        let mut monitor = AutoClipboard::new();
        let first = monitor.own_copy(RECORD);
        assert!(monitor.inspect(1, RECORD).is_none());
        assert!(
            monitor
                .inspect(2, "bob@example.com----fictional-password--------")
                .is_some()
        );
        let second = monitor.own_copy(RECORD);
        assert!(!monitor.is_latest_copy(first));
        assert!(monitor.is_latest_copy(second));
    }

    #[test]
    fn recognizes_labeled_or_short_records_but_ignores_unrelated_text_and_owned_copies() {
        let mut monitor = AutoClipboard::new();
        let text = "账号：alice@example.com\n密码：demo-only\n2fa：JBSWY3DPEHPK3PXP";
        assert!(
            monitor
                .inspect(1, "联系人：alice@example.com，时间：12:00")
                .is_none()
        );
        assert!(
            monitor
                .inspect(2, "账号：alice@example.com，2fa：123456")
                .is_none()
        );
        assert_eq!(monitor.inspect(3, text).unwrap().accounts.len(), 1);
        monitor.acknowledge(3, text);
        assert!(monitor.inspect(4, text).is_none());
        monitor.own_copy("alice@example.com\tdemo-only");
        assert!(monitor.inspect(5, "alice@example.com\tdemo-only").is_none());
        assert!(monitor.inspect(6, "bob@example.com----demo-only").is_some());
    }
}
