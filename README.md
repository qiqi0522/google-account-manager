# 账号管家

使用当前电脑的 Tauri / Node.js / Rust 环境创建的 Windows 桌面项目。集中管理国内外常用邮箱和网站账号，内置 46 个品牌图标及“其他”分类，并提供本地 2FA 验证器。邮箱按域名识别服务商，网站账号可使用邮箱、手机号或用户名。数据以 SQLite 文件保存在电脑上，无需安装数据库服务。

界面参考用户提供的仪表盘设计稿：浅色磨砂玻璃背景、顶部黑色胶囊导航、青柠绿点缀，重点卡片使用橄榄绿与蜜桃色渐变，账号详情为右侧深色玻璃面板。字体只用 Windows 自带的 Segoe UI Variable 与微软雅黑 UI，不加载外部字体。

## Windows 下载

[v0.2.1 预发布版本](https://github.com/qiqi0522/google-account-manager/releases/tag/v0.2.1) 提供 `AccountManager.exe` 主程序、`AccountManager_0.2.1_x64-setup.exe` 安装包及 `SHA256SUMS.txt` 校验文件。安装包和程序不放进源码目录，通过 GitHub Releases 附件分发。

## 使用说明

完整操作步骤（剪贴板导入、复制登录资料、Excel / CSV、加密迁移包、快捷键、备份）见 [用户使用手册](docs/user-manual.md)。

## 已实现

- 自动识别剪贴板账号并弹出预览，确认后批量导入；保留手动读取和粘贴。
- 账号新增、编辑、删除确认、分组、状态、备注、收藏与搜索。
- 独立 2FA 页面，标准 TOTP SHA1 / 6 位 / 30 秒，本地计算并显示倒计时。
- 按状态（正常 / 待检查 / 停用）和分组筛选；快捷键 Ctrl+F 搜索、Ctrl+N 添加、Esc 关闭详情。
- 加密迁移包 (.gamx) 跨电脑迁移；复制内容不进入 Windows 剪贴板历史；本地诊断日志。
- 卡片 / 列表切换，默认卡片；右侧详情集中提供复制、编辑、删除，更多菜单支持备用邮箱、动态验证码、账号与密码、完整四段账号。
- Excel (.xlsx) 和 CSV (.csv) 文件导入、预览确认、导出全部账号或当前筛选结果（含所有页）。
- 直接启动工作台，无主密码页面、手动锁定或自动锁定。
- 密码显式显示 15 秒后隐藏；复制内容 30 秒后检查，剪贴板仍是本次复制值才清除。
- 本机加密数据库备份恢复，无需主密码，恢复前自动保留原库快照。
- 多平台：内置 18 个邮箱服务商、28 个网站及应用平台，包括 Google、Microsoft、微信、QQ、抖音、淘宝、Facebook、ChatGPT 和 GitHub；网站账号按“平台 + 登录账号”区分，同一邮箱可用于多个网站。品牌图标随程序本地打包；来源与完整目录见 [平台图标说明](docs/平台图标说明.md)。
- 左侧分类栏完整显示平台目录，常用大型平台靠前、长尾平台靠后，并显示当前视图中的账号数量；所有下拉框统一主题样式、支持键盘。
- 卡片上可直接删除（先弹确认）；右侧详情里的备注可以直接点击修改，其他字段仍需在编辑弹窗中修改。
- 单实例运行。

## 数据库与安全边界

默认位置：

```text
%LOCALAPPDATA%\com.local.googleaccountvault\accounts.db
```

也可以在“设置与备份”查看实际绝对路径。恢复前的原库快照放在同目录 `backups/`。

出错时的诊断信息写在同目录 `logs\diagnostics.log`（超过 1 MiB 轮转为 `diagnostics.log.1`）。每行记录时间、错误类别、源码位置和系统给出的原因，不包含邮箱、密码、2FA 密钥、备注或剪贴板内容；输入格式错误这类正常提示不写日志。遇到“数据库读写失败”“无法解密此数据”等提示时，把这个文件发给维护者即可定位原因。

这是 **SQLite + 应用层字段加密**。账号的邮箱、密码、备用邮箱、2FA 密钥、备注、分组、状态与收藏整体以 AES-256-GCM 密文保存。SQLite 表结构、随机 UUID、HMAC 邮箱索引、UTC 时间戳可见；并非把整个 SQLite 文件头也加密的 SQLCipher。随机加密密钥由当前 Windows 用户的 DPAPI 自动保护和读取，无应用主密码；记录 ID 参与认证，密文篡改会被拒绝。实现详见 [设计文档](docs/design.md) 与 [数据库设计](docs/database.md)。

系统时间需要准确，才可生成正确验证码。从本软件复制的内容已排除在 Windows 剪贴板历史和云同步之外；不遵守排除标记的第三方剪贴板工具、进程转储、交换文件及已解锁电脑上的恶意程序不在本应用的加密保护范围内。程序关闭后不会继续执行剪贴板清理定时器。本机备份绑定创建它的 Windows 用户和电脑，跨电脑请用加密迁移包（见用户手册）。正式使用前建议先用虚构账号熟悉备份和恢复。

本软件管理你录入的资料，不自动登录任何平台、不注册账号、不检测账号是否能成功登录、不修改平台端的 2FA 设置。

## 开发环境与运行

需要 Windows x64、Node.js 24（CI 使用 24.24.0）、Rust（由 `rust-toolchain.toml` 锁定为 1.100.1，rustup 首次构建时自动下载）、Visual Studio 2022 C++ 生成工具和 WebView2 Runtime。依赖版本由 `package-lock.json` 与 `src-tauri/Cargo.lock` 锁定。本机实测环境见 [环境说明](docs/environment.md)。

在项目根目录执行（`npm ci` 会顺带启用仓库内的 Git Hook）：

```powershell
npm.cmd ci
```
```powershell
npm.cmd run tauri -- dev
```

也可以双击根目录的 `start-dev.cmd`。开发模式 Vite 只监听 `127.0.0.1:1420`。`npm run dev` 单独启动的只是前端页面，需要 Tauri 桌面服务才能实际操作本地账号。

## 构建与验证

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run test:e2e
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets --locked -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml --locked
npm.cmd run scan:secrets
npm.cmd audit
cargo audit --file src-tauri/Cargo.lock
npm.cmd run tauri -- build
```

Playwright 使用本机 Microsoft Edge。界面测试通过浏览器 IPC 测试替身验证交互，真实 SQLite、加密和 TOTP 由 Rust 集成测试覆盖。`build.cmd` 执行检查、测试并生成本地制品；构建不等于对外发布。安装包没有购买代码签名证书，首次分发可能显示发布者未验证。

`npm ci` 会把 Git Hook 指向 `.githooks`：提交前运行检查与测试，提交信息须为 `<类型>: <描述>`（如 `feat: 新增快捷键`）。版本号只改 `package.json` 和 `src-tauri/Cargo.toml` 两处，`npm run check` 会校验二者一致。使用 GitHub Flow，当前功能分支 `feature/gav-001-desktop`。所有代码合入共享主干前仍需独立评审与 CI；源码已上传至公开 GitHub 仓库，当前实现通过功能分支提交；合入主干仍需独立评审和 CI。版本化迁移见 `src-tauri/migrations/`，回滚和交付操作见 [部署说明](docs/deploy.md)。

## 项目结构

```text
src/                     React / TypeScript 界面
  api/                   桌面命令封装（唯一调用 Tauri IPC 的地方）
  components/            页面、列表和弹窗
  hooks/                 界面状态：列表筛选、验证码、弹窗、操作反馈，useVaultActions 集中全部用户操作
src-tauri/src/           Rust IPC、业务、加密和仓储
shared/platforms.json    平台识别规则，Rust 与界面共用
src-tauri/migrations/    SQLite 版本化迁移
tests/                  前端单元测试与界面流程测试
scripts/                图标、密钥扫描、版本校验、Git Hook 配置
docs/                   项目文档，见下方“文档”
.github/workflows/      Windows CI
release/                本机构建制品（不入 Git）
```

维护者：当前项目所有者；联系方式沿用本项目的协作渠道。文档版本 0.2.1，更新日期 2026-12-12。

## 文档

| 文档 | 内容 |
| --- | --- |
| [requirements.md](docs/requirements.md) | 需求与验收标准 |
| [design.md](docs/design.md) | 技术选型、概要与详细设计（ADR / GAV 编号） |
| [database.md](docs/database.md) | 表结构、加密字段、迁移 |
| [api.md](docs/api.md) | 前端调用的全部桌面命令 |
| [test.md](docs/test.md) | 测试与验证报告 |
| [deploy.md](docs/deploy.md) | 运行、备份恢复与回滚 |
| [user-manual.md](docs/user-manual.md) | 用户使用手册 |
| [environment.md](docs/environment.md) | 本机环境实测记录 |
| [changelog.md](docs/changelog.md) | 更新日志 |

## 本地数据兼容

0.1.1、0.1.2 与 0.1.3 的 Windows 本地模式数据库及备份可直接使用。0.1.3 已彻底移除应用主密码和旧版密码转换入口，不再直接打开 0.1.0 早期主密码格式的文件；遇到该格式会拒绝操作，不覆盖现有数据。已有本地数据库的路径和 schema v2 不变。旧程序及升级快照保留在交付说明列出的位置。

## 后续扩展

多平台账号适配、独立的非账号 2FA 条目、`otpauth://` / 二维码导入与更多分类能力属于后续迭代。已有 `provider` 字段、独立 TOTP 模块和版本化数据库迁移可支持这些迭代。新平台接入需补充导入协议、输入校验、兼容迁移和测试。

## GitHub 协作

仓库：https://github.com/qiqi0522/google-account-manager （公开）。完整实现位于 `feature/gav-001-desktop`；`main` 先建立说明和忽略规则作为评审基线。首次完整桌面应用按初始化需求整体提交，后续迭代使用小范围功能 PR。

已邀请 `qingyu6688` 以写入权限参与开发，对方接受邀请后可推送功能分支。`main` 启用 PR、CI 和独立评审保护；首次实现见 [PR #1](https://github.com/qiqi0522/google-account-manager/pull/1)。

源码、测试、锁文件、迁移、CI 和文档随仓库上传。账号数据库、Excel / CSV 账号文件、`.gamx` 迁移包、本地备份、构建目录与安装包不进入 Git；需要构建时运行 `build.cmd`。本机 `release/` 制品继续保留。
