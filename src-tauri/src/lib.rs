mod auto_clipboard;
mod commands;
mod crypto;
mod diagnostics;
mod error;
mod importer;
mod local_protection;
mod model;
mod package;
mod platform;
mod private_clipboard;
mod repository;
mod service;
mod tabular;
mod totp;

use std::sync::{Arc, Mutex};
use tauri::Manager;

/// Launch the single-instance Windows account vault with least-privilege IPC.
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let data_dir = app.path().app_local_data_dir()?;
            // 日志要先于数据库初始化，打开数据库或读取本机密钥失败时才能留下原因。
            diagnostics::init(&data_dir.join("logs"))?;
            install_panic_logging();
            let path = data_dir.join("accounts.db");
            let service = service::VaultService::open(path)?;
            app.manage(Arc::new(Mutex::new(service)));
            app.manage(Mutex::new(auto_clipboard::AutoClipboard::new()));
            auto_clipboard::start_notifications(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_status,
            commands::list_accounts,
            commands::get_account,
            commands::save_account,
            commands::delete_account,
            commands::toggle_favorite,
            commands::update_notes,
            commands::preview_clipboard,
            commands::detect_clipboard,
            commands::is_preview_current,
            commands::preview_import,
            commands::cancel_import,
            commands::commit_import,
            commands::get_codes,
            commands::copy_field,
            commands::reveal_password,
            commands::backup_vault,
            commands::restore_vault,
            commands::preview_file,
            commands::export_file,
            commands::export_package,
            commands::preview_package,
        ])
        .run(tauri::generate_context!())
        .expect("Unable to start the local account vault");
}

/// release 构建是 panic = "abort"，进程会直接退出且没有控制台，崩溃原因只能靠日志保留。
fn install_panic_logging() {
    let default_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let message = info
            .payload()
            .downcast_ref::<&str>()
            .map(|text| (*text).to_owned())
            .or_else(|| info.payload().downcast_ref::<String>().cloned())
            .unwrap_or_else(|| "未知 panic".to_owned());
        if let Some(location) = info.location() {
            diagnostics::record("PANIC", "Internal", &message, location);
        }
        default_hook(info);
    }));
}
