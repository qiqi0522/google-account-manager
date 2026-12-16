# 账号管家

把邮箱、网站账号和动态验证码放在同一个本地工作台。

面向 Windows 的桌面账号管理工具，集中保存登录资料、备用邮箱、2FA 密钥与备注。支持国内外常用平台，内置 46 个品牌图标；账号数据加密保存在当前电脑，打开即可使用，无需安装数据库服务。

[下载 Windows 版](https://github.com/qiqi0522/google-account-manager/releases/tag/v0.2.1) · [快速上手](#快速上手) · [界面展示](#界面展示) · [用户手册](docs/user-manual.md) · [更新记录](docs/changelog.md)

![账号工作台：平台分类、账号概览、卡片与登录详情](docs/screenshots/dashboard.png)

> 展示图片使用虚构账号和测试验证码，不包含真实登录资料。

## 下载与安装

当前源码为 **v0.2.3**，截图展示新版黑绿磨砂界面和指纹标志。下方的 Windows x64 下载链接对应 **v0.2.1 预发布版**。

| 文件 | 用途 |
| --- | --- |
| [下载安装包](https://github.com/qiqi0522/google-account-manager/releases/download/v0.2.1/AccountManager_0.2.1_x64-setup.exe) | 运行安装向导，安装到电脑后使用 |
| [下载直接运行版](https://github.com/qiqi0522/google-account-manager/releases/download/v0.2.1/AccountManager.exe) | 下载 `AccountManager.exe` 后直接启动 |
| [SHA256 校验文件](https://github.com/qiqi0522/google-account-manager/releases/download/v0.2.1/SHA256SUMS.txt) | 核对下载文件是否完整 |

运行需要 WebView2 Runtime。安装包与主程序尚未进行代码签名。所有版本和附件见 [GitHub Releases](https://github.com/qiqi0522/google-account-manager/releases)。

## 能做什么

| 功能 | 说明 |
| --- | --- |
| 多平台账号 | 18 个邮箱服务商、28 个网站及应用平台，另有“其他”分类；邮箱按域名识别，网站支持邮箱、手机号或用户名 |
| 账号工作台 | 卡片与列表切换，按平台、分组和状态筛选，支持搜索、收藏、备注及多种排序 |
| 本地 2FA | 标准 TOTP，SHA1 / 6 位 / 30 秒；验证码在本地生成，显示倒计时，点击即可复制 |
| 批量导入 | 支持剪贴板、手动粘贴、Excel 和 CSV；先预览有效、重复及错误记录，确认后才保存 |
| 快捷复制 | 在详情底部一键复制四段完整账号，也可分别复制登录账号、密码、备用邮箱和动态验证码 |
| 导出与迁移 | 导出全部账号或当前筛选结果，支持 Excel、CSV 与带口令的加密迁移包 `.gamx` |
| 本机备份 | 加密数据库备份与恢复，恢复前自动保留当前数据库快照；提供本地诊断日志 |

同一个邮箱可以分别保存为 ChatGPT、GitHub 等不同网站的登录账号，按“平台 + 登录账号”区分。软件启动后直接进入工作台，不设置应用主密码；系统保护范围见下方[数据与备份](#数据与备份)。

## 界面展示

### 本地 2FA 验证器

集中查看已录入密钥的账号，一眼看到验证码和剩余时间。系统时间需要准确，才可生成正确验证码。

![2FA 验证器：多平台动态验证码与倒计时](docs/screenshots/authenticator.png)

### 批量导入与预览

导入前核对平台、账号及格式错误，可选择跳过重复记录，或更新已有账号的登录资料；支持统一设置新账号分组。

![批量导入：有效记录、重复记录、格式错误与平台预览](docs/screenshots/import.png)

### 加密导出与跨电脑迁移

换电脑时导出带口令的 `.gamx` 迁移包，再到新电脑导入。也可选择 Excel 或 CSV，用于整理全部账号或当前筛选结果。

![加密迁移包导出：文件格式、导出范围与口令确认](docs/screenshots/export.png)

### 国内外常用平台

Google、Microsoft、QQ 邮箱、网易邮箱、Proton 等邮箱服务商，以及微信、QQ、抖音、淘宝、Facebook、YouTube、WhatsApp、Instagram、ChatGPT、GitHub 等网站及应用均已收录。侧边栏按常用大型平台优先排列，显示当前视图中的账号数量；品牌图标随程序打包，离线可用。

![平台图标目录：国内外邮箱服务商、网站及应用平台](docs/screenshots/platform-icons.png)

完整目录、分类规则与品牌资源来源见 [平台图标说明](docs/平台图标说明.md)。平台顺序为预设的常用顺序，不是实时用户量排行榜。

## 快速上手

1. 启动软件，点击“添加账号”。邮箱可自动识别服务商；网站账号先选择对应平台，再填写邮箱、手机号或用户名。
2. 填写密码、备用邮箱、分组及备注；已有 2FA 密钥时一并录入，即可在“2FA 验证器”查看动态验证码。
3. 需要批量添加时，点击“导入文件”选择 Excel / CSV，或复制四段格式的账号文本。核对预览后点击“确认导入”。
4. 点击账号卡片，在右侧查看和复制登录资料；常用账号可收藏，也可切换列表批量查看。
5. 在“设置与备份”保留本机备份；需要换电脑时，从“导出”选择“加密迁移包”，设置并妥善保存口令。

| 快捷键 | 操作 |
| --- | --- |
| `Ctrl + F` | 定位搜索框 |
| `Ctrl + N` | 添加账号 |
| `Esc` | 关闭弹窗、清空搜索或关闭详情，按当前界面状态处理 |
| `Ctrl + Enter` | 保存正在编辑的详情备注 |

表格模板、四段文本格式、复制选项与完整操作步骤见 [用户使用手册](docs/user-manual.md)。软件管理录入的资料，不自动登录或注册平台账号，也不检查账号是否可用、修改平台端的 2FA 设置。

## 数据与备份

账号数据存放在当前 Windows 用户的本地目录，可在“设置与备份”查看实际路径：

```text
%LOCALAPPDATA%\com.local.googleaccountvault\
  accounts.db             本地账号数据库
  backups\                恢复前保留的数据库快照
  logs\diagnostics.log    本地诊断日志
```

- **字段加密**：SQLite 保存账号数据，登录账号、密码、备用邮箱、2FA 密钥、备注、分组、状态与收藏以 AES-256-GCM 密文保存。随机加密密钥由当前 Windows 用户的 DPAPI 保护，无应用主密码；记录 ID 参与认证，密文篡改会被拒绝。
- **数据库边界**：表结构、随机 UUID、HMAC 索引和 UTC 时间戳仍可见，属于应用层字段加密，并非 SQLCipher 整库加密。已解锁电脑上的恶意程序、进程转储和交换文件不在此加密保护范围内。
- **显示与复制**：密码显示 15 秒后隐藏；复制内容排除在 Windows 剪贴板历史与云同步之外，30 秒后仅在剪贴板仍为本次复制值时清除。第三方剪贴板工具可能不遵守排除标记，程序退出后不再执行清理定时器。
- **备份与迁移**：本机备份绑定创建它的 Windows 用户和电脑；跨电脑使用带口令的 `.gamx` 迁移包。Excel / CSV 导出包含明文密码与 2FA 密钥，请保存在可信位置。
- **本地诊断**：日志只记录错误类别、位置与系统原因，不包含账号、密码、密钥、备注或剪贴板内容；超过 1 MiB 自动轮转。

0.1.1、0.1.2、0.1.3 的 Windows 本地模式数据库及备份可继续使用，现有数据目录和 schema v2 保持兼容。0.1.0 的早期主密码格式不直接支持，遇到时会拒绝操作并保留现有数据。详细实现与恢复步骤见 [数据库设计](docs/database.md)、[设计文档](docs/design.md) 和 [部署说明](docs/deploy.md)。

## 本地开发

技术栈：**Tauri 2 + React 19 + TypeScript + Vite + Rust + SQLite**。

需要 Windows x64、Node.js 24、Rust、Visual Studio 2022 C++ 生成工具和 WebView2 Runtime。项目通过 `rust-toolchain.toml` 锁定 Rust 1.100.1，依赖版本由 `package-lock.json` 与 `src-tauri/Cargo.lock` 锁定。CI 使用 Node.js 24.24.0，本机环境记录见 [环境说明](docs/environment.md)。

在项目根目录执行：

```powershell
npm.cmd ci
npm.cmd run tauri -- dev
```

也可双击根目录的 `start-dev.cmd`。开发服务监听 `127.0.0.1:1420`；单独执行 `npm run dev` 只启动前端，实际账号读写依赖 Tauri 桌面服务。

### 检查与构建

在项目根目录执行：

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run test:e2e
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets --locked -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml --locked
npm.cmd run scan:secrets
npm.cmd audit --registry=https://registry.npmjs.org --audit-level=high
cargo audit --file src-tauri/Cargo.lock
npm.cmd run tauri -- build
```

也可运行 `build.cmd` 完成检查、测试和本地打包。Windows 制品由 GitHub Releases 分发，`release/` 与构建目录不进入源码仓库。

Playwright 使用 Microsoft Edge，通过浏览器 IPC 测试替身验证交互；SQLite、加密与 TOTP 由 Rust 测试覆盖。验证记录见 [测试报告](docs/test.md)。

### 项目结构

```text
src/                     React / TypeScript 界面
  api/                   Tauri 桌面命令封装
  components/            页面、账号卡片、详情与弹窗
  hooks/                 筛选、验证码、操作与界面状态
  types/                 公共数据类型
src-tauri/src/           Rust IPC、业务、加密与仓储
src-tauri/migrations/    SQLite 版本化迁移
shared/platforms.json    前后端共用的平台识别规则
tests/                  前端单元测试与界面流程测试
scripts/                版本检查、敏感信息扫描与 Git Hook 配置
docs/                   设计、使用、部署文档与展示截图
.github/workflows/      Windows CI
release/                本机构建制品，不入 Git
```

## 文档与协作

| 文档 | 内容 |
| --- | --- |
| [用户使用手册](docs/user-manual.md) | 导入、复制、验证码、导出、备份与快捷键 |
| [平台图标说明](docs/平台图标说明.md) | 平台目录、分类与品牌资源来源 |
| [需求说明](docs/requirements.md) | 功能范围与验收标准 |
| [设计文档](docs/design.md) | 架构、技术选型与设计决策 |
| [数据库设计](docs/database.md) | 表结构、加密字段与迁移 |
| [接口说明](docs/api.md) | 前端调用的桌面命令 |
| [测试报告](docs/test.md) | 测试范围与验证记录 |
| [部署说明](docs/deploy.md) | 构建、交付、备份恢复与回滚 |
| [环境说明](docs/environment.md) | 本机环境实测记录 |
| [更新记录](docs/changelog.md) | 版本变化 |

通过 [Issues](https://github.com/qiqi0522/google-account-manager/issues) 反馈问题或建议；请勿在截图、日志附件或示例文件中放入真实登录资料。

`npm ci` 会启用 `.githooks`，提交前运行检查与测试；提交信息使用 `<类型>: <中文描述>`。版本号在 `package.json` 与 `src-tauri/Cargo.toml` 中同步更新，`npm run check` 校验一致性。当前实现位于 `feature/gav-001-desktop`，合入 `main` 需通过 PR、CI 与独立评审，见 [PR #1](https://github.com/qiqi0522/google-account-manager/pull/1)。

账号数据库、Excel / CSV 账号文件、`.gamx` 迁移包、本地备份和构建制品均不提交到 Git。后续计划包括独立的非账号 2FA 条目、`otpauth://` / 二维码导入，以及更多分类能力。

文档维护：maorongkang@gmail.com。适用于 0.2.3，更新于 2026-12-17。
