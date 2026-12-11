use serde::Serialize;

/// Errors exposed over IPC contain only safe, actionable messages.
#[derive(Debug, thiserror::Error, Serialize)]
#[serde(tag = "code", content = "message")]
pub enum VaultError {
    #[error("{0}")]
    Validation(String),
    #[error("不支持此旧版数据格式，请选择本地模式创建的备份")]
    LegacyFormat,
    #[error("无法解密此数据，请使用创建备份时的 Windows 用户和电脑")]
    LocalProtection,
    #[error("数据库读写失败，请检查磁盘空间或恢复备份")]
    Database,
    #[error("记录校验失败，请使用完整的数据库备份恢复")]
    Integrity,
    #[error("文件操作失败，请检查文件权限和磁盘空间")]
    File,
    #[error("无法访问剪贴板，请关闭占用剪贴板的程序后重试")]
    Clipboard,
    #[error("操作失败，请重新启动程序")]
    Internal,
}

impl From<rusqlite::Error> for VaultError {
    fn from(_: rusqlite::Error) -> Self {
        Self::Database
    }
}

impl From<std::io::Error> for VaultError {
    fn from(_: std::io::Error) -> Self {
        Self::File
    }
}

pub type Result<T> = std::result::Result<T, VaultError>;
