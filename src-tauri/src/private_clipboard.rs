use crate::{
    diagnostics::LogErr,
    error::{Result, VaultError},
};

/// 手动导入要区分非文本与临时占用，直接使用插件底层的类型化错误。
pub fn read_import_text() -> Result<zeroize::Zeroizing<String>> {
    read_with_retry(|| arboard::Clipboard::new()?.get_text())
}

fn read_with_retry(
    mut read: impl FnMut() -> std::result::Result<String, arboard::Error>,
) -> Result<zeroize::Zeroizing<String>> {
    for delay in [0, 45, 100] {
        if delay != 0 {
            std::thread::sleep(std::time::Duration::from_millis(delay));
        }
        match read() {
            Ok(text) => return Ok(zeroize::Zeroizing::new(text)),
            Err(arboard::Error::ContentNotAvailable) => {
                return Err(VaultError::Validation(
                    "剪贴板中没有文字，请复制账号文本或选择“手动粘贴文本”".into(),
                ));
            }
            Err(arboard::Error::ClipboardOccupied) => continue,
            Err(_) => return Err(VaultError::Clipboard),
        }
    }
    Err(VaultError::Clipboard)
}

/// 把复制的账号资料写入系统剪贴板，并在 Windows 上标记为“不参与剪贴板监视”。
///
/// 带 `ExcludeClipboardContentFromMonitorProcessing` 格式的内容不会进入 Win+V 剪贴板历史，
/// 也不会通过云剪贴板同步到其他设备，遵守这一约定的第三方剪贴板管理器同样会跳过它。
/// 粘贴行为不受影响。标记只对本次写入的内容生效，用户自己复制的其他内容不受影响。
pub fn write_text(text: &str) -> Result<()> {
    let mut clipboard = arboard::Clipboard::new().log_err(VaultError::Clipboard)?;
    let set = clipboard.set();
    #[cfg(windows)]
    let set = {
        use arboard::SetExtWindows;
        set.exclude_from_monitoring()
    };
    set.text(text).log_err(VaultError::Clipboard)
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;
    use windows_sys::Win32::System::DataExchange::{
        IsClipboardFormatAvailable, RegisterClipboardFormatW,
    };

    /// 会改写本机系统剪贴板，默认不随 `cargo test` 运行；
    /// 需要验证时执行 `cargo test -- --ignored private_clipboard`。
    #[test]
    #[ignore = "会改写本机系统剪贴板"]
    fn copied_text_carries_the_history_and_cloud_exclusion_format() {
        write_text("fictional-password-only").unwrap();
        let name: Vec<u16> = "ExcludeClipboardContentFromMonitorProcessing"
            .encode_utf16()
            .chain(Some(0))
            .collect();
        // 只传入以 0 结尾的 UTF-16 常量字符串，不涉及剪贴板句柄或内存所有权。
        let format = unsafe { RegisterClipboardFormatW(name.as_ptr()) };
        assert_ne!(format, 0);
        // 查询格式是否存在不需要打开剪贴板，也不会读取内容。
        assert_ne!(unsafe { IsClipboardFormatAvailable(format) }, 0);
        let mut clipboard = arboard::Clipboard::new().unwrap();
        assert_eq!(clipboard.get_text().unwrap(), "fictional-password-only");
        clipboard.clear().unwrap();
    }
}

#[cfg(test)]
mod read_tests {
    use super::*;

    #[test]
    fn manual_import_retries_busy_clipboards_without_using_the_system_clipboard() {
        let mut attempts = 0;
        let result = read_with_retry(|| {
            attempts += 1;
            if attempts < 3 {
                Err(arboard::Error::ClipboardOccupied)
            } else {
                Ok("fixture text".to_string())
            }
        });
        assert_eq!(attempts, 3);
        assert_eq!(&**result.unwrap(), "fixture text");
    }

    #[test]
    fn empty_or_nontext_clipboards_are_distinct_from_a_permanently_busy_clipboard() {
        let nontext = read_with_retry(|| Err(arboard::Error::ContentNotAvailable));
        assert!(
            matches!(nontext, Err(VaultError::Validation(message)) if message.contains("没有文字"))
        );
        let mut attempts = 0;
        let busy = read_with_retry(|| {
            attempts += 1;
            Err(arboard::Error::ClipboardOccupied)
        });
        assert_eq!(attempts, 3);
        assert!(matches!(busy, Err(VaultError::Clipboard)));
    }
}
