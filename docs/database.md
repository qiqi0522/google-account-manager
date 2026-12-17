# 数据库设计

版本 0.3.0 · 2026-12-17 · schema `user_version = 2` · 由项目所有者维护

本项目使用 rusqlite 捆绑的 SQLite，不需要数据库服务。没有采用 MySQL：数据只在单台电脑上由单个进程访问，嵌入式数据库免安装，且整库可以用 SQLite 在线备份 API 做一致快照。

## 文件位置

| 文件 | 路径 |
| --- | --- |
| 数据库 | `%LOCALAPPDATA%\com.local.googleaccountvault\accounts.db` |
| 恢复前的原库副本 | 同目录 `backups\before-restore-时间-UUID.db` |
| 诊断日志 | 同目录 `logs\diagnostics.log` |

连接打开时设置 `PRAGMA secure_delete=ON; journal_mode=DELETE; trusted_schema=OFF`：删除的页被覆写，不保留 WAL 文件，不信任库内的触发器与视图。

## 表结构

### `vault_meta`（单行，库头）

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | INTEGER PK | 固定为 1（`CHECK (id = 1)`） |
| `salt` | BLOB | 16 字节随机值。0.1.0 用于主密码派生，现仅保留以兼容表结构 |
| `verifier` | BLOB | 用账号密钥加密的固定校验串，启动时解密比对，确认密钥正确且库头未被替换 |
| `protected_key` | BLOB | 经 Windows DPAPI（当前用户、无界面）包装的 64 字节账号密钥；002 迁移新增 |
| `created_at` / `updated_at` | INTEGER | UTC Unix 秒 |

### `accounts`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | TEXT PK | 随机 UUID v4 |
| `email_hash` | BLOB | 账号身份的 HMAC-SHA256（密钥后 32 字节），唯一索引 `uk_accounts_email_hash`；邮箱沿用小写邮箱，网站使用 `website:{provider}\0{login}`，不暴露登录账号 |
| `payload` | BLOB | 账号全部字段的加密 JSON，格式见下 |
| `created_at` / `updated_at` | INTEGER | UTC Unix 秒 |

## 加密方式

- 账号密钥：64 字节随机数，前 32 字节用于 AES-256-GCM 加密，后 32 字节用于 HMAC 邮箱索引；内存中用 `Zeroizing` 包裹，释放时清零。
- `payload` = 12 字节随机 nonce ‖ AES-256-GCM 密文（含 16 字节标签）。附加认证数据（AAD）是记录的 `id`，把一条记录的密文挪到另一条记录会解密失败。
- 解密后的 JSON 对应 Rust `model::AccountInput`，包含 `provider`、`email`、`password`、`recoveryEmail`、`totpSecret`、`group`、可选的 `extraGroups`、`status`、`notes` 和 `favorite`。平台 ID 见 `shared/platforms.json`。
- 可见的只有：UUID、邮箱 HMAC、时间戳、表结构。这不是 SQLCipher 整库加密。

## 迁移

| 文件 | 版本 | 内容 |
| --- | --- | --- |
| `src-tauri/migrations/001_initial.sql` | 1 | 建 `vault_meta`、`accounts` 和邮箱唯一索引 |
| `src-tauri/migrations/002_local_protection.sql` | 2 | `vault_meta` 增加 `protected_key`，改为 DPAPI 保护密钥、无主密码 |

规则：迁移在一个事务内按 `user_version` 依次执行；已发布的迁移文件不修改，只新增；不提供自动降级 SQL，回滚程序版本的步骤见 [deploy.md](deploy.md)。

### 0.3.0 加密记录的兼容性

Muse AI 沿用网站账号的身份规则，平台 ID 为 `muse`。分组不参与身份索引，同一账号加入多个分组仍只占一行。表结构、索引和事务边界保持不变，升级无需执行新 SQL 或重写已有账号。

`group` 保留第一个完整名称，未分组时为空字符串。`extraGroups` 按加入顺序保存其余名称，数组为空时省略。旧记录缺少该字段时按空数组读取，分组名中的标点原样保留。所有分组名和其他账号字段一起加密。

**回退前先保留新版数据。** 0.2.3 及更早版本无法读取含 `extraGroups` 的账号，也不支持 Muse AI。回退应使用升级前的数据库快照，快照不包含升级后的修改。操作步骤见[备份与回滚](deploy.md)。

## 限制与约束

- 单库最多 5000 个账号；每次导入最多 5000 条。
- 邮箱平台继续按规范化邮箱去重，保持已有索引兼容；网站账号按平台和登录名联合去重，同一登录名可用于不同网站。导入时使用同一身份规则跳过或更新；重复更新保留原平台及管理信息。
- 备份恢复会校验格式版本、DPAPI 密钥、校验串和全部账号能否解密，任何一项失败都不覆盖当前数据。
