# 本地环境说明

检查日期：2026-12-11。项目版本：0.1.4。文档维护：maorongkang@gmail.com。

## 本机环境

以下版本由本次实际执行命令获取，记录的是当前电脑环境。

| 项目 | 实测结果 |
| --- | --- |
| 操作系统 | Windows 11 专业版，10.0.26200，构建 26200 |
| Node.js | 24.9.0 |
| npm | 11.6.0 |
| pnpm | 11.25.0；项目实际使用 npm 与 package-lock.json |
| Java | Oracle Java 21.0.3 LTS；当前项目不使用 Java |
| Python | 3.12.3；图标生成脚本使用 Python |
| pip | 25.2 |
| Git | 2.47.1.windows.1 |
| MySQL 客户端 | 8.0.46；当前项目不使用 MySQL，未检查数据库服务 |
| Rust | 系统默认 stable 为 1.96.0；项目目录内由 `rust-toolchain.toml` 切换到 1.100.1（2026-12-11 已安装，含 rustfmt、clippy） |
| Cargo | 项目目录内 1.100.1 |

Windows CI 使用 Node.js 24.24.0，与本机 24.9.0 不同；Rust 已通过 `rust-toolchain.toml` 与 CI 统一为 1.100.1。本次前端单元测试和构建通过，未验证当前 Rust 工具链能否完成原生编译；未安装或升级工具链。

## 项目技术与数据

- 界面：React 19.3.1、TypeScript 7.0.2、Vite 8.4.2。
- 桌面：Tauri 2、Rust 2024 edition，当前本地密钥保护依赖 Windows DPAPI。
- 数据库：rusqlite 捆绑 SQLite，无需独立数据库服务，当前结构版本为 2。
- 数据目录由 Tauri 获取，数据库相对位置为 `%LOCALAPPDATA%\com.local.googleaccountvault\accounts.db`。
- 前端开发服务：`http://127.0.0.1:1420`，端口固定且占用时直接报错。

## 本地配置

- 未发现项目业务代码读取自定义环境变量；无需配置 `DB_HOST`、`DB_PASSWORD` 等数据库连接参数。
- `.gitignore` 已忽略 `.env*`，同时允许提交 `.env.example`；当前没有示例环境文件。
- `start-dev.cmd` 和 `build.cmd` 仅为各自进程补充 `%USERPROFILE%\.cargo\bin` 到 `PATH`。
- Playwright 使用 `CI` 判断是否允许复用已有开发服务，浏览器配置为 Microsoft Edge。
- 本次未检查 WebView2 Runtime、Visual Studio C++ 构建工具或完整安装器运行状态。

## 运行与验证

在项目根目录 `F:\桌面\google-account-manager` 执行：

```powershell
.\start-dev.cmd
```

脚本会启动 Tauri 开发模式；单独执行 `npm.cmd run dev` 只能启动前端，实际账号操作依赖桌面服务。

本次在同一目录执行的检查：

| 命令 | 结果 |
| --- | --- |
| `npm.cmd test` | 通过，1 个测试文件、4 项测试 |
| `npm.cmd run build` | 通过，TypeScript 编译检查及 Vite 生产构建成功 |
| `npm.cmd run check` | 最终复核通过，Biome 检查 40 个文件，TypeScript 编译检查通过 |

以上结果对应检查时的工作区，包含已有未提交的界面调整；本次未修改业务代码。未运行 Rust 测试、Playwright 完整流程或原生安装包构建，历史验证记录见 [测试报告](test.md)。

## 2026-12-11 后续更新

- 新增 `rust-toolchain.toml`，项目内 Rust 与 CI 一致；`rustup` 提示 `F:\rust\cargo\bin` 下有独立安装的 rustfmt / cargo-fmt，实际调用已解析到 1.100.1 版本，不影响使用。
- `npm ci` 会执行 `git config core.hooksPath .githooks`，本仓库已启用。
- 本地诊断日志位于 `%LOCALAPPDATA%\com.local.googleaccountvault\logs\`。
- 最新检查结果见 [测试报告](test.md)。
