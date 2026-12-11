# 本地验证报告

版本 0.1.4 · 日期 2026-12-11 · 执行者：Codex · 维护者：项目所有者

## 已完成检查

| 检查 | 结果 |
| --- | --- |
| TypeScript strict / Biome | 通过，无诊断 |
| Vitest | 3 项通过 |
| Playwright / Microsoft Edge | 8 条流程通过 |
| Rust 测试 | 33 项通过 |
| cargo fmt / clippy -D warnings | 通过 |
| 密钥模式扫描 | 通过 |
| npm audit | 0 项漏洞 |
| cargo audit | 0 项漏洞；4 项上游维护状态提醒 |

## 覆盖范围

- 默认卡片、切换列表及刷新后偏好保留；分页、分组筛选、收藏；卡片和列表无重复复制/删除操作，选择后右侧详情操作可用。
- 文件选择后先预览，不提前调用保存；预览 ID 随确认提交，错误及取消读取清除旧预览，错误状态禁止提交。
- 导出 Excel / CSV、全部 / 当前筛选范围（跨分页）、取消保存、导出成功提示；IPC 参数不包含账号密码或密钥。
- 真实 Rust 文件读写往返：前导零、空格、公式符号、原单引号、逗号/引号、中文、多行备注、分组/状态/收藏/平台，以及 GB18030 与乱序中文表头。
- 文件大小和行数限制、重复字段、错误行号、无效字段不回显秘密；Excel 公式、数值凭据、稀疏坐标、伪造 dimension、过量解压拒绝。
- 文件导入预览只读，确认后事务保存，文件新增管理字段保留，按 ID 导出范围校验；扩展名不符不覆盖已有文件，临时文件原子替换。
- 既有自动剪贴板预览与确认、复制详情资料、2FA、无登录直接启动、真实临时 SQLite / Windows DPAPI / 备份恢复继续通过。

## 验证限制

界面使用 IPC 与原生事件测试替身；实际 CSV/XLSX、SQLite、加密和 Windows DPAPI 由 Rust 测试使用虚构账号与临时文件验证。没有读取、导出或登录真实 Google 账号，没有为测试改写用户系统剪贴板。原生系统文件对话框和完整安装器升级未自动点击验证。兼容 Excel .xlsx 与 CSV，不支持旧版 .xls；Excel 仅第一工作表且账号区域要求文本。以上为本地验证记录；后续 GitHub 上传已触发远端 CI，最终状态见 [PR #1](https://github.com/qiqi0522/google-account-manager/pull/1)。独立评审、主分支合并和 Release 发布尚未执行。

上一版本报告：[0.1.3](history/test-report-v0.1.3.md)。示例界面截图使用 example.com 虚构账号。

审计原始记录在 `docs/audits/npm-audit-v0.1.4.json` 和 `docs/audits/cargo-audit-v0.1.4.json`。维护状态提醒为 chrono、zbus_names、zvariant、zvariant_derive，未新增已知漏洞。

## 本地制品与升级记录

- Windows 优化 release 与 NSIS 安装包构建通过，0.1.4 进程已从 release/AccountManager.exe 启动并响应。
- 通过构建版本及进程状态验证启动；没有使用桌面自动化读取或操作真实账号界面。
- 升级前后 schema v2、账号数量均为 1，SQLite quick_check 为 ok。
- 升级前一致快照：%LOCALAPPDATA%\com.local.googleaccountvault\backups\before-upgrade-v0.1.4-20261211T132622Z.db。
- 0.1.3 主程序、兼容副本及安装包保存在 release/previous/0.1.3/。
- release/AccountVault.exe 与主要入口 AccountManager.exe 为同一新版二进制。

| 制品 | 字节数 | SHA256 |
| --- | --- | --- |
| release\AccountManager.exe | 6,217,216 | C2BA11F1ADCECAADF167023DD433CB79F9DFCE2EF18EE79EC631054658B0429D |
| release\AccountVault.exe | 6,217,216 | C2BA11F1ADCECAADF167023DD433CB79F9DFCE2EF18EE79EC631054658B0429D |
| release\AccountManager_0.1.4_x64-setup.exe | 2,506,000 | 93FF1AF20995B51CD890283B8078A4D31E182CF14F00502E4CE430F545D48E26 |
