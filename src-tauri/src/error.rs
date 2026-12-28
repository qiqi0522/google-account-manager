use std::panic::Location;

use serde::Serialize;

use crate::diagnostics;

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

impl VaultError {
    /// 与 IPC 返回的 `code` 字段一致，诊断日志也用它做分类。
    pub fn code(&self) -> &'static str {
        match self {
            Self::Validation(_) => "Validation",
            Self::LegacyFormat => "LegacyFormat",
            Self::LocalProtection => "LocalProtection",
            Self::Database => "Database",
            Self::Integrity => "Integrity",
            Self::File => "File",
            Self::Clipboard => "Clipboard",
            Self::Internal => "Internal",
        }
    }
}

// 两个 From 是 `?` 自动转换的入口，track_caller 让日志指向触发错误的那行 `?`。
// rusqlite 与 std::io 的错误描述只含 SQL 约束、系统错误码等信息，不含绑定的账号数据。
impl From<rusqlite::Error> for VaultError {
    #[track_caller]
    fn from(cause: rusqlite::Error) -> Self {
        diagnostics::record("ERROR", "Database", &cause, Location::caller());
        Self::Database
    }
}

impl From<std::io::Error> for VaultError {
    #[track_caller]
    fn from(cause: std::io::Error) -> Self {
        diagnostics::record("ERROR", "File", &cause, Location::caller());
        Self::File
    }
}

pub type Result<T> = std::result::Result<T, VaultError>;
