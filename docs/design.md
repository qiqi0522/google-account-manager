# 概要与详细设计

版本 0.3.1 · 2026-12-28 · 由项目所有者维护

需求与验收标准见 [requirements.md](requirements.md)；数据库结构见 [database.md](database.md)；桌面命令接口见 [api.md](api.md)。

## ADR-001 技术选择

沿用用户现有 Tauri 环境。React + TypeScript + Vite 负责展示；Rust 服务层负责验证、导入、TOTP、自动读取与剪贴板；Repository 使用 rusqlite（捆绑 SQLite）。不用远程服务。Tauri 自定义命令检查本地密钥是否可用，不向 WebView 开放任意 SQL、文件或 shell 接口。单实例避免多个进程并发修改会话。

SQLite 使用版本化迁移。账户内容整体 JSON 经 AES-256-GCM 加密，随机 96 位 nonce，记录 UUID 作为 AAD，防止不同记录间替换密文。随机生成 64 字节密钥，前 32 字节加密，后 32 字节用于 HMAC-SHA256 邮箱索引。密钥用 Windows 当前用户 DPAPI 包装后存放在元数据中；启动时无交互恢复并验证校验串。0.1.3 已删除 Argon2id 和应用密码登录路径。密钥 drop 时清零。使用成熟 RustCrypto 实现；SHA1 仅用于标准 TOTP，不用于主密码。

默认数据库：Tauri `app_local_data_dir()/accounts.db`。字段除 UUID、HMAC 索引和 UTC 秒时间戳外均加密。最多 5000 账号 / 每次导入 2 MiB，启动后查询摘要；详情秘密仅显式显示或编辑时返回。后台静态资源均打包，不加载外部字体和脚本。

0.1.1 根据用户要求关闭主密码创建、日常解锁、手动锁定、自动锁定和 Ctrl+L。启动直接进入工作台。DPAPI 通过 `CRYPTPROTECT_UI_FORBIDDEN` 使用无交互路径，未使用机器范围共享标志。备份绑定当前 Windows 用户和电脑；恢复验证 DPAPI 密钥、应用验证串和全部账号后替换数据。数据库 002 增加 `protected_key` 列；0.1.3 不再处理 v1 主密码文件；读取失败时保留原文件及现有记录。原生 DPAPI 分配由 RAII 清零和 LocalFree 释放。

复制秘密后 30 秒检查剪贴板，仍是本次复制值才清除。密码显式展示 15 秒后隐藏。复制内容带 Windows 剪贴板排除标记，不进入剪贴板历史和云同步（见 GAV-013）；不遵守该标记的剪贴板工具、交换文件和已登录 Windows 用户下的其他程序不在此保护范围内。

本地开发采用 GitHub Flow 功能分支；本次构建本地预览制品，并按用户后续授权上传 GitHub 功能分支，并按用户后续要求将仓库公开、邀请 qingyu6688 协作；共享主干合入和版本对外发布另行按评审流程。规范中的服务端 HTTP、QPS、分布式追踪条款不适用于离线桌面；性能目标为 1000 账号列表/搜索交互 < 1 秒。不采用另建数据库服务器，避免单机安装负担。

## 验证和交付

Rust 测试覆盖导入边界、RFC 6238 测试向量、加密篡改、直接启动、旧版迁移、CRUD、重复策略和备份。TypeScript 静态检查、Biome、Vitest 和 Playwright 覆盖展示/剪贴板预览交互。Cargo clippy、依赖审计与 Windows release 构建作为交付检查。人工启动验证使用虚构测试数据，真实账号不进入源码、日志或测试。尚未完成的检查在测试报告注明。


## ADR-002：关闭保险库交互

日期 2026-12-11。用户明确要求暂不做保险库，关闭该功能。决定移除应用密码与锁定生命周期，保留字段加密以满足敏感账号不明文保存的开发要求。采用 Windows 用户 DPAPI 包装随机密钥；不使用硬编码自动密码。后果：账号在当前 Windows 会话中可直接访问，新版备份主要用于同用户同电脑恢复；跨电脑迁移属于后续功能。Microsoft DPAPI 文档：https://learn.microsoft.com/en-us/windows/win32/api/dpapi/nf-dpapi-cryptprotectdata


## GAV-008 自动识别与确认快照

0.1.2 在 Rust 异步运行时每 500ms 检查 Windows GetClipboardSequenceNumber，仅向主 WebView 发送不含账号数据的 `clipboard-changed` 事件。界面就绪且无其他弹窗或操作时调用 `detect_clipboard`；启动、重新获得焦点、操作完成和每秒重试也会触发检查。Windows 变化计数未变时不读取文本。读取前后序号不一致时丢弃此次读取并重试，防止将不同剪贴板快照混用。

Rust 使用既有解析器校验文本，至少一条有效账号才建立预览。最近一次已提示内容仅保存进程内随机盐的 SHA256 指纹，不保存普通剪贴板原文；普通文本和全部无效输入不打扰用户。手动读取同样标记已提示内容。后台检测不会覆盖正在确认的导入；新剪贴板内容会在关闭弹窗后处理。

每次预览生成 UUID，IPC 确认必须提交对应 `previewId`。取消与延迟回调只操作自己的快照，旧 ID 无法提交或清除新数据。界面在异步检测期间进入编辑操作时暂存预览摘要，操作结束后先验证 ID 是否仍有效。识别阶段无数据库写入，用户确认才进入原有导入事务。软件尝试恢复最小化窗口并显示预览，遵循 Windows 的焦点限制。


## GAV-009 登录资料复制与本地使用模式

0.2.3 将详情底部的快捷栏和菜单合并为一个“复制完整账号”按钮。点击后调用 `copy_field`，传入当前账号 ID 和 `record`，由 Rust 读取四段内容并写入剪贴板。单独复制登录账号、密码、备用邮箱和动态验证码仍使用各字段旁的入口。界面不再提供制表符分隔的账号密码组合，原生接口保留兼容性。

原生 copy_field 写入系统剪贴板后读回比对才返回成功。AutoClipboard 记录应用自身复制内容的带盐指纹以排除自动导入，维护复制代次避免旧定时器清除新复制内容。剪贴板读写与代次检查通过短临界区序列化。缺失的备用邮箱或 2FA 使用禁用操作表达。

0.1.3 删除 LegacyMigration 页面、migrate_legacy 命令、原主密码恢复表单、密码派生与校验、登录状态字段。本地服务生命周期仅包含直接打开本地数据库，Windows 包装密钥在构造时自动读取。现有 schema v2 及目录保持不变，产品显示改为 Account Manager。ADR-002 的一次性密码兼容路径由本决定取代，早期 v1 文件仅安全拒绝，不新增登录路径。

## GAV-010 表格文件交换与 GAV-011 卡片展示

验收：原生对话框选择 Excel .xlsx / CSV .csv，预览邮箱、有效数量、错误行及重复记录，用户确认后才提交。导出支持 Excel / CSV 与全部 / 当前筛选结果（包含所有分页）；输出含完整账号和管理信息。默认卡片，允许切换列表，两种展示共享搜索、分组、收藏与分页。账号操作集中在右侧详情。

采用 Rust calamine 0.40.0 读取 Excel、rust_xlsxwriter 0.105.0 写入 Excel、csv 1.4.0 处理 RFC CSV 引号与多行内容。固定依赖与锁文件。使用本地原生文件选择，不向 WebView 暴露任意文件路径读写接口；文件路径由原生选择，导出凭据只在 Rust 处理。原生对话框之外的解析和输出在 spawn_blocking 执行，SQLite 只在读取快照和预览/提交时短时加锁。

文件上限 32 MiB，记录最多 5000，最多 64 列；Excel 解析前检查 ZIP 总解压量 64 MiB、内部条目最多 256、工作表单元格和 dimension 坐标不超出 5001 行 / 64 列，随后拒绝公式和非文本单元格，避免稀疏坐标密集分配和凭据数字格式损失。读取首个工作表；CSV 可读 UTF-8、BOM UTF-16 和 GB18030。错误消息不含原始密码、密钥或行文本。

中文/英文表头映射到既有 AccountInput 校验；无表头按约定顺序。文件新增记录保留原管理字段，非空统一分组才覆盖文件分组；重复更新保留已有管理信息。复用 ParsedImport + UUID 预览快照与事务提交，不做数据库迁移，schema 仍为 v2。

Excel 以 write_string 写入且格式为文本。CSV 使用 UTF-8 BOM，公式开头或原本单引号开头的值加单引号保护，“格式版本”列为 account-manager-csv-v1，导入仅对这一明确版本解码一个保护前缀，以保留密码原字符。XLSX 使用独立标记，不进行 CSV 解码。用 NamedTempFile 同目录输出、sync_all 后 persist 原子替换，失败不截断目标文件。导出 UI 明示文件含明文密码与 2FA 密钥。CSV/XLSX 不入 Git。

卡片布局仅在 localStorage 存一个布局枚举，不保存任何账号资料。详情复制逻辑、Windows DPAPI、本地无登录、剪贴板自动识别保持原行为。

库 API 依据：[Calamine](https://docs.rs/calamine/latest/calamine/trait.Reader.html)、[rust_xlsxwriter](https://docs.rs/rust_xlsxwriter/latest/rust_xlsxwriter/workbook/struct.Workbook.html)、[csv](https://docs.rs/csv/latest/csv/struct.ReaderBuilder.html)。

## GAV-012 界面视觉改版

用户提供仪表盘风格的参考图，要求按图重做界面并改善字体。只改前端展示层，Rust 命令、IPC 参数、数据库结构均不变。

- 布局：外层是圆角磨砂玻璃框体；顶部为品牌 + 黑色胶囊导航（当前页黑底白字）；最初的左侧栏只放分组首字、看不出用途，按用户要求去掉，后来改为按平台分类重新加回（见 GAV-026），头像不再显示（纯本地使用，无用户身份）；账号详情是独立于滚动区的右侧固定列，避免吸顶时被顶部导航遮挡。
- 概览：问候语两行（黑 / 灰）、账号总数大数字、状态分布条（宽度按数量分配）、两张渐变卡片，卡片右上角箭头分别进入 2FA 验证器和收藏页。
- 工作台采用浅色磨砂背景。黑色用于当前导航、收藏卡和详情面板，绿色用于 2FA、账号选中态和进度指示。品牌图标保留原色，错误和删除操作保留警示色。
- 主题变量集中在 `src/styles-base.css`。外框统一模糊背景，滚动区内的卡片用半透明渐变和细边缘高光，不逐卡应用模糊滤镜。系统要求减少透明效果时，主框和弹窗切换为实色。
- 字体：Tauri CSP 只允许本地字体，因此使用 Windows 自带的 Segoe UI Variable（Text / Display）与微软雅黑 UI；正文 14px、辅助文字最小 12px，数字统一 `tabular-nums`，旧版大量 8–11px 文字全部放大。
- 新增状态筛选：`filterAccounts` 增加可选的 `status` 参数（默认空，不影响原有调用），切换视图或恢复备份时重置。
- 所有按钮的无障碍名称保持不变，原有 Playwright 流程测试无需修改。

## GAV-013 复制内容不进入剪贴板历史

问题：Windows 10/11 的剪贴板历史（Win+V）和云剪贴板会保存、同步本软件复制的密码和验证码，30 秒清理只能清掉当前剪贴板，清不掉历史记录。

决定：`copy_field` 改用 `src-tauri/src/private_clipboard.rs` 写入。它使用 arboard 3.7.0（剪贴板插件已依赖的同一版本，未引入新 crate）的 `exclude_from_monitoring`，写入文本时同时放入 `ExcludeClipboardContentFromMonitorProcessing` 格式。按 [Microsoft 剪贴板格式文档](https://learn.microsoft.com/en-us/windows/win32/dataxchg/clipboard-formats#cloud-clipboard-and-clipboard-history-formats)，带此格式的内容不参与剪贴板历史和云剪贴板处理。所有复制字段统一处理，读回校验、30 秒按需清理和自动导入排除逻辑不变。读取剪贴板（自动识别、手动导入）仍使用剪贴板插件。

限制：标记是约定，不遵守它的第三方剪贴板工具仍可能记录。验证用例 `private_clipboard::tests` 会改写本机剪贴板，默认 `#[ignore]`，需要时执行 `cargo test --manifest-path src-tauri/Cargo.toml -- --ignored private_clipboard`。

## GAV-014 本地诊断日志

问题：`VaultError` 对外只给友好提示，`From<rusqlite::Error>`、`From<io::Error>` 和大量 `map_err(|_| …)` 直接丢弃了底层原因，用户反馈“数据库读写失败”时无法定位。

决定：新增 `src-tauri/src/diagnostics.rs`，不引入日志框架。

- 位置：`app_local_data_dir()/logs/diagnostics.log`，启动时在打开数据库之前初始化，打开数据库或读取 DPAPI 密钥失败也能留下记录。文件超过 1 MiB 时改名为 `.log.1`，最多约 2 MiB。
- 格式：`UTC 时间 级别 类别 源码文件:行号 原因`，类别与 IPC 返回的 `code` 一致。`From` 转换和 `LogErr::log_err` 使用 `#[track_caller]`，行号指向触发错误的 `?` 或调用处。
- 记录范围：数据库、文件、剪贴板、加解密与 DPAPI（附 Windows 错误码）、内部错误、release 下的 panic。`Validation` 与表格导入的格式提示属于正常交互，不记录。
- 隐私：只写底层库给出的错误描述（SQL 约束、系统错误码、库内部错误类型），不写账号字段、剪贴板文本或文件内容；单条原因截断到 300 字符并去掉换行。写日志失败时放弃该条，不影响业务流程。
- 设置页在“本地数据库”卡片下显示日志路径；`get_status` 新增可选字段 `logPath`。

验证：`diagnostics::tests` 覆盖 UTC 时间换算、单行格式与截断、1 MiB 轮转、未初始化时无副作用，以及 `?` 转换后日志行指向调用位置且不含账号内容。

## GAV-015 加密迁移包

问题：本机备份的密钥由 DPAPI 绑定当前 Windows 用户和电脑，换电脑无法恢复；跨电脑只能导出明文 Excel / CSV。

决定：新增 `.gamx` 加密迁移包（`src-tauri/src/package.rs`），命令 `export_package(ids, passphrase)` 与 `preview_package(passphrase)`。

- 格式：48 字节文件头（魔数 `GAMXPK01`、Argon2id 内存 / 迭代 / 并行度、16 字节盐、12 字节 nonce）+ AES-256-GCM 密文。文件头整体作为 AAD，改动参数、盐或密文都会解密失败。明文为 JSON `{format, version, exportedAt, accounts}`，`accounts` 复用 `AccountInput`，含全部管理字段。
- 密钥派生：Argon2id v1.3，导出固定 64 MiB / 3 次 / 并行度 1，输出 32 字节。导入只接受 8–256 MiB、1–10 次、1–4 并行度，防止构造文件耗尽内存或降低强度。选择 Argon2id 是因为口令熵有限，需要内存困难函数抵抗离线猜测；新增 `argon2` 0.5.3（RustCrypto，与现有 aes-gcm / sha2 同源，附带 blake2、password-hash、base64ct）。
- 口令：导出至少 10 个字符、最多 1024 字节，界面要求输入两次；口令只经 IPC 传入 Rust，用 `Zeroizing` 包裹，不落盘、不写日志，导入框提交后立即清空。口令错误与文件损坏返回同一条提示，不泄露区别。
- 导入：解密后逐条执行 `AccountInput::validate`，生成 `ParsedImport`，进入既有的预览快照、重复处理和事务提交流程；错误以“第 N 条”位置提示且不回显内容。文件上限 32 MiB、5000 个账号。
- 写出：同目录临时文件 + `sync_all` + 原子替换，扩展名必须是 `.gamx`。
- 调试构建对 argon2 / blake2 单独启用 `opt-level = 3`，否则未优化的 64 MiB 派生要十几秒。

验证：`package::tests` 覆盖全字段往返且密文不含明文、每次加密随机盐与 nonce、错误口令与篡改盐 / 参数 / 密文统一被拒、外来文件与超限参数在派生前被拒、口令长度与空导出、无效与重复条目按位置报告、默认参数写文件与原子替换和扩展名检查。界面流程测试覆盖口令长度与两次一致校验、错误口令提示后清空输入、正确口令走预览确认提交。

## GAV-016 前端接口层

问题：`invoke("命令名", {...})` 分散在 `App.tsx`、`VaultDialogs.tsx`、`useVault.ts`、`useAutoClipboard.ts` 中，命令名和参数名都是字符串，拼错只能在真实桌面端运行时发现（浏览器界面测试的 IPC 替身不会报错）。

决定：

- `src/api/client.ts` 是唯一导入 `@tauri-apps/api` 的文件，提供 `call` 与 `subscribe`。
- `src/api/accounts.ts`（账号、验证码、复制）、`imports.ts`（剪贴板 / 文本 / 表格 / 迁移包预览、取消、提交、剪贴板变化事件）、`files.ts`（表格与迁移包导出、本机备份恢复）为每个 Rust 命令提供一个带类型的函数，`index.ts` 统一导出。新增类型 `ImportMode`、`TableFormat`、`ExportResult`。
- `biome.json` 启用 `noRestrictedImports`，在 `src/api/` 以外导入 `@tauri-apps/api`、`/core`、`/event` 会报错。
- `tests/api.test.ts` 用模块替身逐个校验命令名与参数名，并读取 `src-tauri/src/lib.rs` 中注册的命令列表，缺少封装的命令会让测试失败。

行为不变：调用顺序、错误处理（`errorMessage`）和界面状态逻辑没有改动，原有 9 条界面流程测试无需修改。

## GAV-017 前端状态拆分

问题：`useVault` 一次返回 60 多个字段（状态、setter、操作混在一起），`App.tsx` 约 380 行，导出、导入提交、保存、删除、恢复等业务处理写在 `VaultDialogs.tsx` 的回调里，改一处要在三个文件里找。

决定（纯重构，界面与交互不变）：

| 模块 | 职责 |
| --- | --- |
| `hooks/useFeedback` | 忙碌、错误、toast（4.5 秒自动消失），`run` 包装每次桌面调用 |
| `hooks/useAccountView` | 视图、搜索、分组、状态筛选、分页、卡片 / 列表偏好及派生列表 |
| `hooks/useTotpCodes` | 按需每秒轮询验证码，账号集合不变时不重建定时器 |
| `hooks/useDialogs` | 当前弹窗与其数据（预览、编辑内容、待删除 ID），函数引用稳定 |
| `hooks/useVaultActions` | 全部用户操作：导入、导出、备份恢复、增删改、收藏、复制、显示密码 |
| `hooks/useVault` | 组装上述 Hook，负责启动加载、选中账号与 15 秒密码隐藏、剪贴板自动识别 |
| `components/AccountsPanel`、`FilterBar` | 账号区标题与操作、筛选栏、卡片 / 列表 / 验证码、分页 |
| `components/Feedback` | 加载页、toast、页面标题 |

`useVault` 返回 `{ status, ready, accounts, feedback, list, codes, selection, dialogs, actions }`，`VaultDialogs` 只做“弹窗类型 → 组件”的映射。分页、分组列表、状态计数、需要轮询验证码的账号提取为 `helpers.ts` 纯函数并补充单元测试。`ExportFormat`、`ExportScope` 移到 `types.ts`，避免 Hook 依赖组件文件。

顺带修正：启动连接失败后“重试连接”原来只重新读取状态，账号列表会保持为空；现在两者一起读取。

## GAV-018 快捷键

`hooks/useShortcuts.ts`：Ctrl+F 聚焦搜索框（设置页不处理），Ctrl+N 添加账号（忙碌时不处理），Esc 先清空有内容的搜索框、否则关闭右侧详情。弹窗打开或输入法组字时一律不处理，弹窗自己负责 Esc。匹配的按键会 `preventDefault`，拦下 WebView2 默认的查找栏与新窗口。按键到动作的映射是纯函数 `shortcutFor`，有单元测试；搜索框显示 `Ctrl F` 提示，按钮 `title` 标注快捷键。

## GAV-019 验证码前端倒计时

原来界面每秒调用一次 `get_codes`，30 秒内 30 次 IPC 和 30 次密钥解密。现在 `useTotpCodes` 取码后记下失效时刻（收到时间 + `remaining` 秒），倒计时每秒在前端计算，只有到点或需要显示的账号集合变化时才再请求；请求失败下一秒重试。复制验证码仍由 Rust 实时生成，不受界面缓存影响。界面流程测试用 Playwright 可控时钟验证：30 秒周期内只请求一次，跨周期后重新请求并换码。

## GAV-020 工程配置

- 版本号唯一来源为 `package.json`：`tauri.conf.json` 的 `version` 指向 `../package.json`，界面通过 Vite `define` 注入的 `__APP_VERSION__` 显示，`build.cmd` 运行时读取；`Cargo.toml` 只能写字面量，由 `scripts/check-version.mjs`（`npm run check` 的一部分）校验与 `package.json`、`Cargo.lock` 一致。
- `rust-toolchain.toml` 锁定 Rust 1.100.1（含 rustfmt、clippy），与 CI 一致。
- `npm ci` 时 `prepare` 脚本执行 `git config core.hooksPath .githooks`；提交信息检查改用 POSIX `grep -E`，不再依赖 ripgrep。
- 公共类型从 `src/types.ts` 拆到 `src/types/`（account、transfer、app），`index.ts` 统一导出，原有 `../types` 导入不变。

## GAV-021 多平台账号与自动识别

问题：`provider` 字段一直保留在加密记录里，但校验只接受 `google`，界面也处处写死 Google。

决定：

- 规则文件 `shared/platforms.json`：每个平台有 `id`、显示名、颜色、别名、域名与域名前缀，另有 `examples` 识别样例。Rust `platform.rs` 用 `include_str!` 编译期嵌入，界面 `src/platforms.ts` 直接导入 JSON；两端单元测试都逐条校验 `examples`，规则改动后只要一端行为不同就会失败。
- 识别算法：取 `@` 之后的域名，先精确匹配 `domains`，再匹配 `domainPrefixes`（覆盖 `hotmail.co.uk`、`yahoo.co.jp` 等），都不命中为 `other`。
- 保存与导入：`AccountInput::validate` 中，`provider` 为空或 `auto` 时按邮箱识别；否则用 ID / 显示名 / 别名（不区分大小写）解析，不认识则报“平台无效”。剪贴板邮箱账号文本一律自动识别；表格“平台”列留空自动识别；迁移包保留原平台。导入预览新增与 `emails` 对应的 `providers`。导入“更新”时保留原有平台。
- 不需要数据库迁移：平台本来就在加密 JSON 里，已有记录都是 `google`。规则文件解析失败时记日志并全部归为“其他”，不崩溃。
- 界面：卡片、列表、详情、验证器、导入预览显示平台标识（平台色首字母）；筛选栏在出现多个平台时显示平台下拉框；搜索匹配平台名；编辑弹窗可选“自动识别”或指定平台，并实时提示将识别为哪个平台。
- 回滚影响：0.1.4 及更早版本读得出非 Google 记录，但编辑保存时会提示“当前版本支持 Google 账号”。

## GAV-022 备注就地编辑与卡片删除

- 备注：新命令 `update_notes(id, notes)`，Rust 端读取完整记录、只替换备注后按原规则校验保存，密码等字段不经过界面。`NotesField` 组件点击进入编辑，Ctrl+Enter 保存、Esc 取消；Esc 在组件内 `stopPropagation`，不会触发全局“关闭详情”快捷键；切换账号时用 `key` 重新挂载以丢弃草稿。
- 卡片显示备注：邮箱和备用邮箱下方一行备注条，CSS 限制两行并省略，`title` 显示完整内容；空备注显示“暂无备注”占位，保持卡片高度一致。数据来自已有的账号摘要，不新增接口。
- 列表视图：新增“备注”列（占约 28% 宽度，单行省略，`title` 显示完整内容）；邮箱下方只显示平台名，不再显示备用邮箱，备用邮箱在详情面板查看。
- 卡片删除：卡片右上角删除按钮（平时半透明，悬停或键盘聚焦时完全显示），复用已有确认弹窗与 `delete_account`。复制操作仍只在详情面板。列表视图保持不变。

## GAV-024 项目更名

- 显示名“账号管家”，窗口标题与 HTML 标题同名；`productName` 为 `Account Manager`；npm 与 Cargo 包名为 `account-manager`，开发构建的可执行文件为 `account-manager.exe`，`build.cmd` 输出的 `release/AccountManager.exe` 名称不变。
- **`identifier` 保留 `com.local.googleaccountvault`**：Tauri 用它决定数据目录，改动会让程序找不到已有数据库和备份。
- 安装包名变为 `Account Manager_版本_x64-setup.exe`，安装目录随产品名变化，与旧的 “Google Account Manager” 并存；数据目录相同，升级前建议先卸载旧版本。
- 默认导出文件名由 `google-accounts.*` 改为 `accounts.*`，Excel 工作表名由“Google账号”改为“账号”；导入仍接受“谷歌邮箱”等旧表头。
- GitHub 仓库名和本地文件夹名未改，属于对外操作，需要时由所有者自行处理。

## GAV-025 排序

问题：列表顺序直接来自数据库查询（`updated_at DESC`），多平台后同一平台的账号分散，不便查找。

决定：

- 排序在界面完成（`helpers.ts` 的 `sortAccounts`），不改 Rust 查询；先筛选、再排序、再分页，所以排序对所有页生效。
- 四种方式：`platform`（默认，平台顺序取 `shared/platforms.json` 的排列，`other` 与未知平台最后，组内按邮箱）、`email`、`updated`（新的在前）、`favorite`（收藏在前，其余同 `platform`）。比较值相同时依次按邮箱、ID 决胜，结果完全确定。
- 邮箱比较用 `Intl.Collator("en", { numeric: true, sensitivity: "base" })`：不区分大小写，数字按数值比较。
- 选择保存在 `localStorage` 的 `account-sort`，与卡片 / 列表偏好用同一个读写函数；值不合法或存储不可用时回到默认。切换排序回到第一页。
- 行为变化：此前默认相当于“最近更新”，现在默认“按平台”；需要旧顺序可在下拉框选“最近更新”。

## GAV-026 左侧分类栏与主题下拉框

左侧分类栏（`components/CategoryRail.tsx`）：

- 按平台分类，第一项“全部”，之后是当前页面里出现过的平台，顺序同平台筛选（数量多的在前）。每项为平台色圆形图标 + 名称 + 数量徽标，选中时用平台色实心；无障碍名称为“平台名，N 个账号”，配合 `aria-pressed`。
- 数量按当前视图统计（`filterAccounts(accounts, view)`），不受搜索、分组、状态影响；已选平台被删到 0 个时仍保留，方便取消。
- 点击设置 `useAccountView` 的平台筛选，再点一次取消；筛选栏原有的平台下拉框随之移除。设置页不显示分类栏。主体布局由 grid 改为 flex（分类栏、工作区、详情面板按需出现）。
- 第一次的左侧栏只显示分组首字，用户反馈“没功能”后移除；这次每项都带文字和数量。

主题下拉框（`components/Select.tsx`）：

- 原生 `<select>` 的弹出列表由系统绘制，无法与主题一致，全部 7 处（筛选栏分组、排序，导出格式、范围，导入重复处理，编辑弹窗平台、状态）改用自定义组件。
- WAI-ARIA “仅选择的组合框”模式：按钮 `role="combobox"`，焦点始终在按钮上，`aria-activedescendant` 指向高亮项；列表 `role="listbox"`，选项 `role="option"` + `aria-selected`。
- 列表用 `popover="manual"` 放入浏览器顶层，按按钮位置用 fixed 定位，下方空间不足时向上展开；不会被窗口框体（`backdrop-filter` 形成的包含块）或弹窗滚动区裁剪。点击外部、滚动或窗口尺寸变化时关闭。
- 键盘：Enter / 空格 / ↑↓ 展开，↑↓ Home End 移动，Enter / 空格确认，Esc 收起并阻止冒泡（不触发弹窗关闭和全局“关闭详情”），Tab 收起。按下选项时阻止失焦。
- 表单里用 `div.form-field` 代替 `<label>` 包裹：选项面板在 DOM 上位于 label 内，点击选项会触发 label 激活按钮而重新展开。
- 方向键移动逻辑为纯函数 `moveIndex`，有单元测试。

卡片与列表都不再显示备用邮箱，备用邮箱只在详情面板显示。

## GAV-028 至 GAV-030 真实图标、网站账号与平台排序

0.2.0 的平台目录有 46 个具名品牌和“其他”分类，通过 `kind` 区分邮箱与网站。邮箱自动识别只读取邮箱规则，网站必须明确选择平台。分类栏按目录顺序列出平台，显示当前视图中的账号数。Vite 从本地文件打包图标，分类栏和 `PlatformMark` 共用 `PlatformIcon`。

保留 `AccountInput.email`、SQLite schema v2、应用标识和旧邮箱索引。网站的 HMAC 输入使用 `website:{provider}\0{login}`，避免同一登录邮箱在不同网站冲突；已有邮箱继续使用规范化邮箱作为 HMAC 输入。用户名保留大小写，邮箱继续小写规范化。保存、文件与迁移包的预览、确认导入采用同一身份规则。重复更新保留原平台和管理字段。

来源、排序依据、使用约定详见 [平台图标说明](平台图标说明.md)。验证同时覆盖前端本地资源加载、窄窗口筛选、表单录入，以及真实 Rust / SQLite 跨平台重复与重启持久化。

## GAV-031 Muse AI 网站账号

0.3.0 在 `shared/platforms.json` 中加入 Muse AI，平台 ID 为 `muse`，类型为 `website`。网站由用户选择或在表格中指定，登录邮箱的域名不影响选择。图标随应用打包，账号管理无需连接 muse.ai。

## GAV-032 多分组与筛选

### ADR-003 在加密账号记录中保存多个分组

旧版的 `group` 可以包含逗号等标点，拆分它会改变已有分组名。单独建立明文关联表又会暴露分组关系。0.3.0 保留 `group`，在同一份加密 JSON 中用可选的 `extraGroups` 数组保存其余名称。每个账号仍使用原有 ID 和唯一索引。回退限制见[数据库设计](database.md)。

- **写入**　添加、编辑和批量导入共用分组规则。Rust 按输入顺序去除名称首尾空白、跳过空名、保留第一次出现的同名分组。单个名称最多 40 字，合计最多 32 组。
- **查找**　前端汇总账号摘要里的所有组名，去重后生成筛选选项。筛选按完整名称匹配，搜索可匹配组名的一部分。账号、收藏和验证器视图在分页前按账号筛选，计数和导出都不会重复。
- **筛选状态**　空字符串表示全部分组，`null` 只选没有分组的账号，其他字符串表示具体组名。这样即便用户新建了名为“未分组”的分组，也能单独选中。最后一个成员移出后，已失效的分组筛选自动清除。
- **交换**　Excel / CSV 保留原有列，在“格式版本”后追加“其他分组”列。加密迁移包复用账号结构。新账号可统一指定分组，重复更新保留原有全部分组。字段格式见[接口说明](api.md)。

## GAV-033 文本导入识别

自动检测先检查体积、邮箱标记和候选分隔符。带标签文本、分隔符文本和手动粘贴共用 Rust 解析器，沿用原有的邮箱、密码和 TOTP 校验。普通文字以及没有有效账号的内容不会触发自动预览。手动读取在后台线程进行，剪贴板暂时被占用时最多再读两次，非文本内容给出明确提示。

标签仅在行首或分隔处匹配，账号标签开始新记录。连续的密码、辅助邮箱和密钥标签归入当前账号。密码中的普通标点按原文保留，只有后面接已知标签的分隔符才分字段。遇到无法识别的行就结束当前记录，避免跨账号拼接。文本解析按逻辑记录数限制为 5000 条，原文最多 2 MiB。错误定位到原文行号，不回显原始内容。

预览仍由 Rust 保管待确认的账号，只增加两个统计值。批量更新时，在有效记录的索引上标记省略的字段。省略时从原账号或本次事务中同一账号的上一条记录取值。未填写的显式空列保持旧有的清空语义。这个标记仅保存在待确认的文本预览中，不影响数据库、表格和迁移包的格式。
