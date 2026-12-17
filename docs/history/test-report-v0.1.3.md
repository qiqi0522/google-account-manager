# 本地验证报告

版本 0.1.3 · 日期 2026-12-11 · 执行者：Codex · 维护者：项目所有者

## 结果

| 检查 | 结果 |
| --- | --- |
| TypeScript strict / Biome | 通过，无诊断 |
| Vitest | 3 项通过 |
| Playwright / Microsoft Edge | 6 条流程通过 |
| Rust 测试 | 26 项通过 |
| cargo fmt / clippy -D warnings | 通过 |

先在旧代码上补充回归测试并复现：账号行没有可直接点击的复制入口，服务端不支持组合与完整记录字段。修改后测试覆盖无需选择账号即可复制、复制账号/密码/备用邮箱/验证码/完整记录、字段成功提示、密码不进入可见页面、复制自身内容不触发导入、最新复制续期清理，以及已有自动识别和管理流程。

保险库登录页面、主密码派生/校验、登录 IPC 与旧版密码输入已删除。现有 Windows 本地模式数据继续直接加载，早期不支持格式被拒绝且不会覆盖现有数据。

## 限制

界面流程使用 IPC 与剪贴板测试替身；Rust 使用真实临时 SQLite 和 Windows DPAPI。未向真实 Google 登录页面提交资料，未对真实账号执行登录。复制写入的原生读回校验已集成，但自动测试未改写用户当前系统剪贴板。未测试完整安装器升级流程，原生程序启动、审计与制品记录在交付部分补充。

上一版报告见 `docs/history/test-report-v0.1.2.md`。


## 交付记录

- Windows release 与 NSIS 安装包构建通过；0.1.3 已以 AccountManager.exe 启动，主窗口“谷歌账号管家”响应正常。
- 更新前后数据库均为 schema v2、1 个账号，现有本地数据保留，无需登录。
- 升级前快照：`%LOCALAPPDATA%\com.local.googleaccountvault\backups\before-upgrade-v0.1.3-20261211T125420Z.db`。旧程序与安装包在 `release/previous/0.1.2/`。
- 原来的 `release/AccountVault.exe` 已替换为新版兼容副本，主要入口改为 `release/AccountManager.exe`。
- npm audit 与 cargo audit 均为 0 项漏洞；全平台依赖的 4 项维护状态提醒保持在审计报告中。密钥模式扫描通过。
- 源码和依赖检查确认不存在 migrate_legacy、LegacyMigration、主密码派生函数、Argon2、lock_vault 或 touch_session 路径。

| 制品 | 字节数 | SHA256 |
| --- | --- | --- |
| release/AccountManager.exe | 5,053,952 | 01B91DB1766BEE5F8B20759B7BE8C53B0918D5CE42566723F503111372DA5F56 |
| release/AccountManager_0.1.3_x64-setup.exe | 2,013,229 | E5008E8A372535DA2353862C80A2675E5D5B62C74156ADAEFBCB7B005FE9C381 |
