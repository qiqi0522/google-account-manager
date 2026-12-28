# 本地验证报告

版本 0.1.1 · 日期 2026-12-11 · 执行者：Codex · 维护者：项目所有者

## 变更

按用户要求关闭保险库交互，移除主密码创建与日常解锁、手动锁定、5 分钟自动锁定以及 Ctrl+L。程序直接进入本地账号工作台，改用 Windows 当前用户 DPAPI 包装随机加密密钥。账号字段继续密文保存，剪贴板导入、管理和 2FA 保留。

## 已完成检查

| 检查 | 结果 |
| --- | --- |
| TypeScript strict / Biome | 通过，无诊断 |
| Vitest | 3 项通过 |
| Playwright / Microsoft Edge | 4 条流程通过 |
| Rust 测试 | 21 项通过 |
| cargo fmt | 通过 |
| cargo clippy --all-targets -- -D warnings | 通过 |

新回归测试先在旧代码上失败：后端未输入主密码无法导入，前端仍显示锁定按钮。完成修改后通过。界面测试覆盖直接启动、无需密码、无锁定入口、Ctrl+L 不锁定、模拟空闲 6 分钟后继续使用、剪贴板导入、编辑与 2FA。Rust 真实 Windows DPAPI 测试覆盖密钥包装/恢复与篡改拒绝，集成测试覆盖直接打开、重启数据保留、原 v1 数据转换、旧版备份恢复、错误转换密码不覆盖数据，以及账号加密与事务回滚。

## 验证限制

Playwright 使用 IPC 测试替身；Rust 集成测试使用真实临时 SQLite 与当前 Windows 用户的 DPAPI。未切换 Windows 用户或重装系统验证，未运行安装器完整安装流程，未操作真实账号或验证 Google 网络登录。0.1.1 备份绑定创建时的 Windows 用户和电脑，当前不支持跨电脑迁移。

## 交付验证

- Tauri Windows x64 release 和 NSIS 安装包构建通过；原生程序已经重新打开，版本号 0.1.1，进程响应正常。
- 实际本机数据库已从版本 1 增量迁移到 2，Windows 包装密钥已自动创建，账号数量仍为 0；本机无需输入主密码。
- 升级前数据库快照：`%LOCALAPPDATA%\com.local.googleaccountvault\backups\before-upgrade-v0.1.1-20261211T093752Z.db`。
- 旧程序和安装包保存在 `release/previous/0.1.0/`。
- npm audit 和 cargo audit 均为 0 项漏洞；全平台锁文件仍有之前记录的 4 项非 Windows 编译依赖维护提醒。新审计原文见 `docs/audits/*v0.1.1*`。
- 密钥模式扫描通过，未将聊天中的真实凭据写入代码或数据库。

| 制品 | 字节数 | SHA256 |
| --- | --- | --- |
| release/AccountVault.exe | 5,065,728 | F2EE741EC680E886B9143109D985BDC481D2206CA1958C4A1CDDD7430172DD98 |
| release/AccountVault_0.1.1_x64-setup.exe | 2,016,188 | C895235D38E464C209B1239FDCF14A32E4062F1BF8833BA6661208F86A986D0F |

上一版报告保存在 `docs/history/test-report-v0.1.0.md`。
