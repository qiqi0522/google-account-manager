@echo off
setlocal
cd /d "%~dp0"
set "PATH=%USERPROFILE%\.cargo\bin;%PATH%"
call npm.cmd ci
if errorlevel 1 exit /b 1
call npm.cmd run check
if errorlevel 1 exit /b 1
call npm.cmd test
if errorlevel 1 exit /b 1
cargo test --manifest-path src-tauri/Cargo.toml --locked
if errorlevel 1 exit /b 1
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets --locked -- -D warnings
if errorlevel 1 exit /b 1
call npm.cmd run scan:secrets
if errorlevel 1 exit /b 1
call npm.cmd run tauri -- build
if errorlevel 1 exit /b 1
if not exist release mkdir release
copy /y src-tauri\target\release\google-account-manager.exe release\AccountManager.exe >nul
copy /y src-tauri\target\release\google-account-manager.exe release\AccountVault.exe >nul
copy /y "src-tauri\target\release\bundle\nsis\Google Account Manager_0.1.4_x64-setup.exe" "release\AccountManager_0.1.4_x64-setup.exe" >nul
