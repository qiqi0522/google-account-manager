use crate::{
    diagnostics::LogErr,
    error::{Result, VaultError},
};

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
