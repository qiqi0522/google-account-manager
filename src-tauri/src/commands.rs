use std::sync::{Arc, Mutex};

use tauri::{AppHandle, Manager, State};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_dialog::DialogExt;
use zeroize::Zeroizing;

use crate::{
    auto_clipboard::{self, AutoClipboard},
    diagnostics::{self, LogErr},
    error::{Result, VaultError},
    importer::ImportPreview,
    model::{AccountInput, AccountSummary},
    package, private_clipboard,
    service::{AccountCode, ImportResult, VaultService, VaultStatus},
};

type SharedVault = Arc<Mutex<VaultService>>;

#[derive(serde::Serialize)]
pub struct ExportResult {
    path: String,
    count: usize,
}

#[tauri::command]
pub async fn preview_file(
    app: AppHandle,
    state: State<'_, SharedVault>,
) -> Result<Option<ImportPreview>> {
    access(&state, |vault| {
        vault.cancel_import();
        Ok(())
    })?;
    let chosen = app
        .dialog()
        .file()
        .add_filter("Excel / CSV 账号文件", &["xlsx", "csv", "cvs"])
        .blocking_pick_file();
    let Some(chosen) = chosen else {
        return Ok(None);
    };
    let path = chosen.into_path().log_err(VaultError::File)?;
    let shared = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let parsed = crate::tabular::read(&path)?;
        access(&shared, |vault| vault.preview_parsed(parsed)).map(Some)
    })
    .await
    .log_err(VaultError::Internal)?
}

#[tauri::command]
pub async fn export_file(
    app: AppHandle,
    state: State<'_, SharedVault>,
    format: String,
    ids: Option<Vec<String>>,
) -> Result<Option<ExportResult>> {
    let (label, extension) = match format.as_str() {
        "xlsx" => ("Excel 工作簿", "xlsx"),
        "csv" => ("CSV 表格", "csv"),
        _ => return Err(VaultError::Validation("导出格式无效".into())),
    };
    let chosen = app
        .dialog()
        .file()
        .add_filter(label, &[extension])
        .set_file_name(format!("accounts.{extension}"))
        .blocking_save_file();
    let Some(chosen) = chosen else {
        return Ok(None);
    };
    let path = chosen.into_path().log_err(VaultError::File)?;
    let shared = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let accounts = access(&shared, |vault| vault.export_accounts(ids.as_deref()))?;
        crate::tabular::write(&path, &format, &accounts)?;
        Ok(Some(ExportResult {
            path: path.to_string_lossy().into_owned(),
            count: accounts.len(),
        }))
    })
    .await
    .log_err(VaultError::Internal)?
}

/// 导出带口令的加密迁移包。口令只在 Rust 内用于派生密钥，不落盘、不写日志。
#[tauri::command]
pub async fn export_package(
    app: AppHandle,
    state: State<'_, SharedVault>,
    ids: Option<Vec<String>>,
    passphrase: String,
) -> Result<Option<ExportResult>> {
    let passphrase = Zeroizing::new(passphrase);
    // 先校验口令，避免用户选完保存位置才被告知口令太短。
    package::check_new_passphrase(&passphrase)?;
    let chosen = app
        .dialog()
        .file()
        .add_filter("加密迁移包", &[package::EXTENSION])
        .set_file_name(format!("accounts.{}", package::EXTENSION))
        .blocking_save_file();
    let Some(chosen) = chosen else {
        return Ok(None);
    };
    let path = chosen.into_path().log_err(VaultError::File)?;
    let shared = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let accounts = access(&shared, |vault| vault.export_accounts(ids.as_deref()))?;
        package::write_file(&path, &accounts, &passphrase, crate::service::now()?)?;
        Ok(Some(ExportResult {
            path: path.to_string_lossy().into_owned(),
            count: accounts.len(),
        }))
    })
    .await
    .log_err(VaultError::Internal)?
}

/// 选择迁移包并用口令解密，结果进入和 Excel / CSV 相同的预览确认流程。
#[tauri::command]
pub async fn preview_package(
    app: AppHandle,
    state: State<'_, SharedVault>,
    passphrase: String,
) -> Result<Option<ImportPreview>> {
    let passphrase = Zeroizing::new(passphrase);
    if passphrase.is_empty() {
        return Err(VaultError::Validation(
            "请输入导出时设置的迁移包口令".into(),
        ));
    }
    access(&state, |vault| {
        vault.cancel_import();
        Ok(())
    })?;
    let chosen = app
        .dialog()
        .file()
        .add_filter("加密迁移包", &[package::EXTENSION])
        .blocking_pick_file();
    let Some(chosen) = chosen else {
        return Ok(None);
    };
    let path = chosen.into_path().log_err(VaultError::File)?;
    let shared = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let parsed = package::read_file(&path, &passphrase)?;
        access(&shared, |vault| vault.preview_parsed(parsed)).map(Some)
    })
    .await
    .log_err(VaultError::Internal)?
}

fn access<T>(
    state: &SharedVault,
    action: impl FnOnce(&mut VaultService) -> Result<T>,
) -> Result<T> {
    let mut vault = state.lock().log_err(VaultError::Internal)?;
    action(&mut vault)
}

#[tauri::command]
pub async fn get_status(state: State<'_, SharedVault>) -> Result<VaultStatus> {
    access(&state, |vault| vault.status())
}

#[tauri::command]
pub async fn list_accounts(state: State<'_, SharedVault>) -> Result<Vec<AccountSummary>> {
    access(&state, |vault| vault.list())
}

#[tauri::command]
pub async fn get_account(state: State<'_, SharedVault>, id: String) -> Result<AccountInput> {
    access(&state, |vault| vault.get(&id))
}

#[tauri::command]
pub async fn save_account(
    state: State<'_, SharedVault>,
    id: Option<String>,
    account: AccountInput,
) -> Result<String> {
    access(&state, |vault| vault.save(id.as_deref(), account))
}

#[tauri::command]
pub async fn delete_account(state: State<'_, SharedVault>, id: String) -> Result<()> {
    access(&state, |vault| vault.delete(&id))
}

#[tauri::command]
pub async fn toggle_favorite(state: State<'_, SharedVault>, id: String) -> Result<()> {
    access(&state, |vault| vault.favorite(&id))
}

/// 详情面板里直接改备注；长度等规则与保存账号相同（最多 4000 字）。
#[tauri::command]
pub async fn update_notes(state: State<'_, SharedVault>, id: String, notes: String) -> Result<()> {
    access(&state, |vault| vault.set_notes(&id, notes))
}

#[tauri::command]
pub async fn preview_clipboard(
    state: State<'_, SharedVault>,
    monitor: State<'_, Mutex<AutoClipboard>>,
) -> Result<ImportPreview> {
    access(&state, |vault| {
        vault.cancel_import();
        Ok(())
    })?;
    let sequence = auto_clipboard::sequence_number();
    let text = tauri::async_runtime::spawn_blocking(private_clipboard::read_import_text)
        .await
        .log_err(VaultError::Internal)??;
    let preview = access(&state, |vault| vault.preview(&text))?;
    if sequence == auto_clipboard::sequence_number() {
        monitor
            .lock()
            .log_err(VaultError::Internal)?
            .acknowledge(sequence, &text);
    }
    Ok(preview)
}

#[tauri::command]
pub async fn detect_clipboard(
    app: AppHandle,
    state: State<'_, SharedVault>,
    monitor: State<'_, Mutex<AutoClipboard>>,
) -> Result<Option<ImportPreview>> {
    let sequence = auto_clipboard::sequence_number();
    if !monitor
        .lock()
        .log_err(VaultError::Internal)?
        .should_read(sequence)
    {
        return Ok(None);
    }
    if access(&state, |vault| Ok(vault.has_pending_import()))? {
        return Ok(None);
    }
    let Ok(text) = app.clipboard().read_text() else {
        return Ok(None);
    };
    let text = Zeroizing::new(text);
    if sequence != auto_clipboard::sequence_number() {
        return Ok(None);
    }
    let preview = access(&state, |vault| {
        if vault.has_pending_import() {
            return Ok(None);
        }
        let mut monitor = monitor.lock().log_err(VaultError::Internal)?;
        let Some(parsed) = monitor.inspect(sequence, &text) else {
            return Ok(None);
        };
        let preview = vault.preview_parsed(parsed)?;
        monitor.acknowledge(sequence, &text);
        Ok(Some(preview))
    })?;
    if preview.is_some()
        && let Some(window) = app.get_webview_window("main")
    {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
    Ok(preview)
}

#[tauri::command]
pub async fn is_preview_current(state: State<'_, SharedVault>, preview_id: String) -> Result<bool> {
    access(&state, |vault| Ok(vault.is_preview_current(&preview_id)))
}

#[tauri::command]
pub async fn preview_import(state: State<'_, SharedVault>, text: String) -> Result<ImportPreview> {
    let text = Zeroizing::new(text);
    access(&state, |vault| vault.preview(&text))
}

#[tauri::command]
pub async fn cancel_import(
    state: State<'_, SharedVault>,
    preview_id: Option<String>,
) -> Result<()> {
    access(&state, |vault| {
        vault.cancel_preview(preview_id.as_deref());
        Ok(())
    })
}

/// 确认当前预览。未指定分组时保留文件里的分组，重复项更新只替换凭据。
#[tauri::command]
pub async fn commit_import(
    state: State<'_, SharedVault>,
    preview_id: String,
    mode: String,
    group: String,
    extra_groups: Option<Vec<String>>,
) -> Result<ImportResult> {
    access(&state, |vault| {
        vault.commit_preview(
            &preview_id,
            &mode,
            &group,
            extra_groups.as_deref().unwrap_or_default(),
        )
    })
}

#[tauri::command]
pub async fn get_codes(
    state: State<'_, SharedVault>,
    ids: Vec<String>,
) -> Result<Vec<AccountCode>> {
    access(&state, |vault| vault.codes(&ids))
}

#[tauri::command]
pub async fn copy_field(
    app: AppHandle,
    state: State<'_, SharedVault>,
    monitor: State<'_, Mutex<AutoClipboard>>,
    id: String,
    field: String,
) -> Result<()> {
    let text = access(&state, |vault| vault.field(&id, &field))?;
    let generation = {
        let mut monitor = monitor.lock().log_err(VaultError::Internal)?;
        let generation = monitor.own_copy(&text);
        private_clipboard::write_text(text.as_str())?;
        let actual = Zeroizing::new(app.clipboard().read_text().log_err(VaultError::Clipboard)?);
        if *actual != *text {
            return Err(diagnostics::fault(
                VaultError::Clipboard,
                "写入后读回的剪贴板内容不一致，可能被其他程序改写",
            ));
        }
        generation
    };
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_secs(30)).await;
        let monitor_state = app.state::<Mutex<AutoClipboard>>();
        let Ok(monitor) = monitor_state.lock() else {
            return;
        };
        if monitor.is_latest_copy(generation)
            && app
                .clipboard()
                .read_text()
                .is_ok_and(|current| current == *text)
        {
            let _ = app.clipboard().clear();
        }
    });
    Ok(())
}

#[tauri::command]
pub async fn reveal_password(state: State<'_, SharedVault>, id: String) -> Result<String> {
    access(&state, |vault| {
        Ok(vault.field(&id, "password")?.to_string())
    })
}

#[tauri::command]
pub async fn backup_vault(app: AppHandle, state: State<'_, SharedVault>) -> Result<Option<String>> {
    let chosen = app
        .dialog()
        .file()
        .add_filter("加密账号备份", &["db"])
        .set_file_name("account-vault-backup.db")
        .blocking_save_file();
    let Some(chosen) = chosen else {
        return Ok(None);
    };
    let path = chosen.into_path().log_err(VaultError::File)?;
    access(&state, |vault| vault.backup(&path))?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

#[tauri::command]
pub async fn restore_vault(
    app: AppHandle,
    state: State<'_, SharedVault>,
) -> Result<Option<String>> {
    let chosen = app
        .dialog()
        .file()
        .add_filter("加密账号备份", &["db"])
        .blocking_pick_file();
    let Some(chosen) = chosen else {
        return Ok(None);
    };
    let path = chosen.into_path().log_err(VaultError::File)?;
    let shared = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        access(&shared, |vault| vault.restore(&path)).map(Some)
    })
    .await
    .log_err(VaultError::Internal)?
}
