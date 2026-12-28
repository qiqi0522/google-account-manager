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
copy /y src-tauri\target\release\account-manager.exe release\AccountManager.exe >nul
copy /y src-tauri\target\release\account-manager.exe release\AccountVault.exe >nul
rem 安装包文件名带版本号，版本号统一从 package.json 读取
for /f "usebackq delims=" %%v in (`node -p "require('./package.json').version"`) do set "APP_VERSION=%%v"
copy /y "src-tauri\target\release\bundle\nsis\Account Manager_%APP_VERSION%_x64-setup.exe" "release\AccountManager_%APP_VERSION%_x64-setup.exe" >nul
if errorlevel 1 exit /b 1
