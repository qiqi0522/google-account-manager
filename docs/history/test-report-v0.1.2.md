# 本地验证报告

版本 0.1.2 · 日期 2026-12-11 · 执行者：Codex · 维护者：项目所有者

## 变更与验收

复制符合四段格式的账号后自动弹出导入预览，用户确认后才保存。识别阶段不写数据库。普通文本不触发导入；同一已提示内容不反复弹窗；编辑和其他弹窗期间延后识别。剪贴板变化不会覆盖当前预览，确认必须匹配快照 ID。此前关闭的主密码与锁定功能保持关闭。

## 验证结果

| 检查 | 结果 |
| --- | --- |
| TypeScript strict / Biome | 通过，无诊断 |
| Vitest | 3 项通过 |
| Playwright / Microsoft Edge | 5 条流程通过 |
| Rust 测试 | 25 项通过 |
| cargo fmt / clippy -D warnings | 通过 |

新界面回归测试先在旧实现上复现：复制后没有自动出现预览。修改后验证自动弹出、未确认不保存、当前预览保持第一份账号、确认后再提示第二份、取消后不反复弹出、编辑时暂缓并在结束后识别。

Rust 测试覆盖序号去重、普通与无效文本忽略、混合输入错误行号、不可用/过大输入忽略、取消后的内容去重、过期快照不能保存或取消新预览，以及既有加密、CRUD、TOTP、迁移和备份恢复。

## 限制

Playwright 使用测试 IPC 与原生事件桥替身，Rust 解析和 SQLite 测试使用临时数据。自动识别测试未改写用户当前真实剪贴板，未对真实账号执行确认导入，未自动操作 Windows 系统权限。Windows 可能限制后台应用获取焦点；软件仍会准备导入预览，回到窗口可见。程序关闭后不监控剪贴板。

## 交付记录

- Windows x64 release 与 NSIS 安装包构建通过。新版 0.1.2 已重新打开，主窗口“谷歌账号管家”响应正常。
- npm audit 与 cargo audit 均为 0 项漏洞，全平台锁文件仍有此前已记录的 4 项非 Windows 编译依赖维护提醒；原文见 `docs/audits/*v0.1.2*`。
- 密钥模式扫描通过。原生启动前后账号数量均为 1，数据库仍为 schema v2；本次升级未自动保存任何剪贴板账号，现有账号保留。
- 升级前数据库快照：`%LOCALAPPDATA%\com.local.googleaccountvault\backups\before-upgrade-v0.1.2-20261211T103747Z.db`。旧程序与安装包在 `release/previous/0.1.1/`。

| 制品 | 字节数 | SHA256 |
| --- | --- | --- |
| release/AccountVault.exe | 5,086,208 | A05433AC99A5848508DDC4B7AF015802F471FD144AE695FAEE1A66FD962CD942 |
| release/AccountVault_0.1.2_x64-setup.exe | 2,022,265 | F8A4912C94BDAC48D24EA0C848EA7A671C69732570EA80EB5040B8E5B8BBDB01 |

上一版报告保存在 `docs/history/test-report-v0.1.1.md`。
