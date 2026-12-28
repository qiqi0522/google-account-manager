# 桌面命令接口

版本 0.3.1 · 2026-12-28 · 由项目所有者维护

本项目没有 HTTP 接口。界面通过 Tauri IPC 调用 Rust 命令，命令定义在 `src-tauri/src/commands.rs`，在 `src-tauri/src/lib.rs` 注册。前端只能通过 `src/api/` 中的函数调用（Biome 规则禁止在其他位置导入 `@tauri-apps/api`），`tests/api.test.ts` 校验每个函数的命令名、参数名，以及是否覆盖了全部已注册命令。

## 约定

- 参数名：Rust 的 snake_case 在前端写成 camelCase（`preview_id` → `previewId`），由 Tauri 转换。
- 失败返回 `{ code, message }`，前端 `errorMessage` 转成提示：

| code | 含义 | 用户提示 |
| --- | --- | --- |
| `Validation` | 输入不合法或操作前提不满足 | 使用 `message` 原文，不含密码等内容 |
| `LegacyFormat` | 0.1.0 主密码格式的旧数据 | 不支持此旧版数据格式 |
| `LocalProtection` | DPAPI 无法解开密钥（换了用户或电脑） | 请在创建数据时的电脑和 Windows 用户下打开 |
| `Database` | SQLite 读写失败 | 数据库操作失败，请检查磁盘空间或恢复备份 |
| `Integrity` | 密文或库头校验失败 | 数据校验失败，请恢复完整备份 |
| `File` | 文件读写失败 | 文件操作失败，请检查文件权限和磁盘空间 |
| `Clipboard` | 剪贴板被占用或读回不一致 | 剪贴板暂时不可用，请稍后重试 |
| `Internal` | 其他内部错误 | 操作失败，请重试或重启软件 |

除 `Validation` 外的错误会把底层原因写入诊断日志（见 [design.md](design.md#gav-014-本地诊断日志)）。

- 密码与 2FA 密钥只在 `get_account`、`reveal_password` 中返回给界面；列表、预览、验证码接口都不含这些内容。复制操作在 Rust 内完成，值不经过界面。

## 账号（`src/api/accounts.ts`）

| 前端函数 | 命令 | 参数 | 返回 |
| --- | --- | --- | --- |
| `getStatus()` | `get_status` | — | `{ databasePath, logPath }` |
| `listAccounts()` | `list_accounts` | — | `AccountSummary[]`（不含密码、密钥） |
| `getAccount(id)` | `get_account` | `id` | `AccountInput`（含密码、密钥，仅用于编辑） |
| `saveAccount(id, account)` | `save_account` | `id`（新增为 null）、`account`（`provider` 为 `auto` 或空时按邮箱识别平台） | 账号 ID |
| `deleteAccount(id)` | `delete_account` | `id` | — |
| `toggleFavorite(id)` | `toggle_favorite` | `id` | — |
| `updateNotes(id, notes)` | `update_notes` | `id`、`notes`（最多 4000 字） | —（只改备注，其他字段不经过界面） |
| `revealPassword(id)` | `reveal_password` | `id` | 明文密码（界面 15 秒后隐藏） |
| `getCodes(ids)` | `get_codes` | `ids`（最多 100 个） | `{ id, code, remaining }[]` |
| `copyField(id, field)` | `copy_field` | `id`、`field`：`email` / `password` / `recovery` / `totp` / `credentials` / `record` | —（写入剪贴板并读回校验，不进入剪贴板历史，30 秒后按需清除） |

## 导入（`src/api/imports.ts`）

所有预览只返回登录账号列表及对应平台（`providers`）、数量和错误行，不含密码；确认前不写数据库。每份预览有唯一 `previewId`，只有当前那一份能被提交或取消。

| 前端函数 | 命令 | 参数 | 返回 |
| --- | --- | --- | --- |
| `previewClipboard()` | `preview_clipboard` | — | `ImportPreview`；无文字时报 `Validation`，临时占用重试后仍失败时报 `Clipboard` |
| `detectClipboard()` | `detect_clipboard` | — | `ImportPreview \| null`（后台自动识别，无变化或非账号时为 null） |
| `isPreviewCurrent(previewId)` | `is_preview_current` | `previewId` | `boolean` |
| `previewText(text)` | `preview_import` | `text`（带标签或两至四段的邮箱账号，最多 2 MiB / 5000 条） | `ImportPreview` |
| `previewFile()` | `preview_file` | —（弹出系统对话框选 .xlsx / .csv） | `ImportPreview \| null`（取消为 null） |
| `previewPackage(passphrase)` | `preview_package` | `passphrase` | `ImportPreview \| null`；口令错误报 `Validation` |
| `cancelImport(previewId)` | `cancel_import` | `previewId`（null 表示当前任何预览） | — |
| `commitImport(previewId, mode, groups)` | `commit_import` | `previewId`、`mode`（`skip` / `update`）、`group`、可选的 `extraGroups` | `{ added, updated, skipped }` |
| `onClipboardChanged(handler)` | 事件 `clipboard-changed` | — | 取消订阅函数；事件不带剪贴板内容 |

## 文件（`src/api/files.ts`）

| 前端函数 | 命令 | 参数 | 返回 |
| --- | --- | --- | --- |
| `exportTable(format, ids)` | `export_file` | `format`：`xlsx` / `csv`；`ids`（null 为全部） | `{ path, count } \| null` |
| `exportPackage(ids, passphrase)` | `export_package` | `ids`、`passphrase`（至少 10 个字符） | `{ path, count } \| null` |
| `backupVault()` | `backup_vault` | — | 备份路径 \| null |
| `restoreVault()` | `restore_vault` | — | 原库副本路径 \| null |

所有带文件的命令都由 Rust 弹出系统对话框选择路径，界面拿不到任意文件读写能力；用户取消时返回 null。

## 网站账号

自 0.2.0 起，网站账号通过 `AccountInput.email` 提交登录邮箱、手机号或用户名。指定网站时，登录邮箱的域名不覆盖 `provider`。唯一性校验、重复预览、CSV / Excel 与迁移包均按网站平台和登录账号识别同一条记录。

0.3.0 新增 Muse AI。保存时传入 `provider` 值 `muse`，表格“平台”列也可填 `Muse AI`、`muse.ai` 或 `museai`。完整目录见[平台图标说明](平台图标说明.md)。

## 0.3.0 多分组

`AccountInput`、`AccountSummary` 和 `commit_import` 采用相同的分组字段。

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `group` | `string` | 第一个完整名称，未分组时传空字符串 |
| `extraGroups` | `string[]` | 其余名称，省略时按空数组处理，返回值中空数组省略 |

前端 `commitImport` 接收 `groups` 数组，调用 IPC 时拆成上述两个字段。例如 `["工作","常用"]` 对应 `{"group":"工作","extraGroups":["常用"]}`。
Rust 去掉每个名称的首尾空白和空名，按首次出现的顺序精确去重，区分大小写。每个账号最多 32 个分组，每个名称最多 40 个 Unicode 字符。保存或确认导入时超限返回 `Validation`。

- `save_account` 按提交的完整分组集合保存。清空两个字段即可移除所有分组。
- `commit_import` 仅为新增账号统一指定分组，未指定时保留文件分组。`update` 保留重复账号原有的全部分组。
- Excel / CSV 导出第 5 列“分组”保留单个名称，第 10 列“格式版本”不变，第 11 列新增“其他分组”（英文表头 `extraGroups`）。无表头导入沿用原有 9 列顺序。
- “其他分组”可留空或填写 JSON 字符串数组，如 `["常用","项目 A"]`。单元格内容超过 16 KiB 或格式错误时，预览按行报告错误，该行不参与导入。
- 加密迁移包复用 `AccountInput`。剪贴板账号文本不包含平台或分组。

## 0.3.1 账号文本导入

- `detect_clipboard`、`preview_clipboard` 和 `preview_import` 共用[文本解析规则](user-manual.md#粘贴带标签的账号)。`ImportPreview` 增加 `recoveryCount` 和 `totpCount`，分别统计本次输入的有效记录中包含辅助邮箱、包含 2FA 密钥的条数，均不返回凭据原文。
- `errors[].line` 是从 1 开始的原文行号。多行账号缺少密码时指向账号起始行。错误记录跳过，确认仍必须匹配当前的 `previewId`。
- `commit_import` 的 `update` 模式保留简写文本中省略的辅助邮箱和密钥。显式空列、空标签和“无”会清除相应字段。表格与加密迁移包的更新规则不变。
