# 本地验证报告

当前版本 0.3.1 · 2026-12-28 · [查看本次验证](#v031)

## 0.1.4 历史验证

日期 2026-12-11 · 执行者 Codex · 维护者 项目所有者

## 已完成检查

| 检查 | 结果 |
| --- | --- |
| TypeScript strict / Biome | 通过，无诊断 |
| Vitest | 4 项通过（新增状态筛选用例） |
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

## 界面改版验证（未发版，2026-12-11）

- `npm run check`、`npm test`、`npm run test:e2e`（8 条流程）、`npm run scan:secrets`、`npm run build` 均通过；本次未改 Rust 代码，未重跑 cargo 检查。
- 用 Playwright 在 1360×880 和 1080×720（最小窗口）下截图检查卡片、列表、详情面板、设置页和弹窗，无横向滚动；`docs/screenshots/` 已按新界面重新生成。
- 按用户要求去掉左侧栏和头像后重新截图，1360 / 1080 宽度下布局正常。
- 剪贴板排除标记：`cargo fmt --check`、`cargo clippy --all-targets -D warnings`、`cargo test --locked`（33 项通过，1 项改写系统剪贴板的验证用例默认忽略）通过；Cargo.lock 仅新增 arboard 作为直接依赖，无新 crate。
- 诊断日志：`cargo test --locked` 38 项通过（新增 5 项日志用例），clippy `-D warnings`、前端检查、Vitest、Playwright 8 条流程、密钥扫描通过；开发模式启动后已在本机数据目录创建 `logs/`。
- 加密迁移包：`cargo test --locked` 45 项通过（新增 7 项），Playwright 9 条流程通过（新增迁移包导出与导入流程），clippy、前端检查、密钥扫描通过。尚未在真实窗口里用原生文件对话框完整导出再导入一次。
- 前端接口层：Vitest 27 项通过（新增 23 项命令签名契约测试，覆盖 lib.rs 注册的全部 21 个命令和剪贴板事件），Biome 受限导入规则已验证能拦截违规导入，Playwright 9 条流程、类型检查、密钥扫描和前端构建通过。
- 前端状态拆分：Vitest 31 项通过（新增分页、分组、状态计数、验证码账号选择 4 项），Playwright 9 条流程未改动即全部通过，类型检查、Biome、密钥扫描、前端构建通过；重新生成的截图与拆分前一致。
- 第 6–11 项（版本号、工具链、Git Hook、快捷键、验证码轮询、文档）：在 Rust 1.100.1（`rust-toolchain.toml`）下 fmt、clippy `-D warnings`、`cargo test --locked` 45 项通过；Biome、TypeScript、版本号校验通过；Vitest 35 项通过（新增倒计时与快捷键 4 项）；Playwright 11 条流程通过（新增：可控时钟下 30 秒周期只取码一次、Ctrl+F / Ctrl+N / Esc），新增两条重复运行 3 次均通过；密钥扫描、前端构建通过；README 与 docs 内相对链接全部有效。提交信息 Hook 用合法 / 非法消息各验证一次。
- 多平台、备注就地编辑、卡片删除、更名：Rust 50 项通过（新增平台规则 3 项、平台识别与备注服务 1 项、表格平台列 1 项），Vitest 39 项通过（含与 Rust 共用的识别样例），Playwright 12 条通过（新增：平台显示与筛选、卡片删除需确认、备注 Esc 取消不关详情且 Ctrl+Enter 保存只调用 update_notes），检查、构建、密钥扫描通过。安装包未重新构建，旧安装与新安装并存的升级路径未实际验证。
- 排序：Vitest 42 项通过（新增平台分组 + 自然字母序、其余三种方式、不修改原数组 3 项），Playwright 13 条通过（新增默认顺序、切换排序、刷新后保留选择），检查、构建、密钥扫描通过。
- 卡片备注：Playwright 13 条通过（备注流程中新增断言：卡片显示原备注，详情里保存后卡片立即更新），检查、单元测试、构建通过。
- 列表备注：Playwright 14 条通过（新增：列表有“备注”列并显示内容、不显示备用邮箱），检查、单元测试、构建通过。
- 分类栏、主题下拉框、卡片隐藏备用邮箱：Vitest 43 项通过（新增下拉框方向键 1 项），Playwright 16 条通过（改为通过分类栏筛选平台并校验数量与选中状态；所有原生下拉框操作改为点击展开再选；新增下拉框键盘操作与 Esc 只收起列表、点外部关闭；卡片不显示备用邮箱），检查、构建、密钥扫描通过；1360 / 1080 宽度及弹窗内下拉框截图核对。
- 尚未人工验证：在真实窗口复制密码后按 Win+V，确认历史中没有该条目。安装包未重新构建。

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

## 0.2.0 真实图标与网站平台验证

- Biome、TypeScript、版本一致性检查通过；前端单元测试 48 项通过。
- Rust 单元与集成测试 55 项通过，1 项改写系统剪贴板的手动验证按原配置忽略；fmt 与 clippy `-D warnings` 通过。
- Playwright 19 条流程通过：包含全部 46 个品牌图片成功加载、无外部图标请求、固定平台顺序、1080×720 窄窗口分类筛选、网站分类预选、用户名录入及同邮箱跨平台保存、预览中保留同邮箱的不同网站。
- 使用真实临时 SQLite 验证同邮箱在 Google / GitHub / ChatGPT 中分别保存、同平台重复拒绝、改成已有身份时拒绝、重启持久化、网站手机号与用户名校验、邮箱旧索引兼容、CSV 与迁移包一致去重。
- `npm run build` 和密钥模式扫描通过。图标来源、哈希和使用方式见 [平台图标说明](平台图标说明.md)。截图使用虚构账号，未为测试录入真实凭据。
- 此轮未执行安装包构建或对外发布。

圆形图标补充验证：带方形底色的图标圆形裁切、微软图形保持原样的浏览器断言通过；平台相关 3 条界面流程复测通过。完整品牌图标预览保存在 `docs/screenshots/platform-icons.png`。

## 0.2.1 侧边栏图标视觉校准（2026-12-12）

- 平台相关 4 条 Playwright 流程通过：本地资源加载、分类筛选、网站录入、导入预览，以及新增的可见图案测量。
- 以浏览器实际渲染的图片做像素测量，Apple、ChatGPT、PayPal、Zoho、搜狐和百度的最长可见边为 26–29.5px，中心偏差不超过 1.25px；46 个品牌使用统一 30px 内框，外圈为 42px。
- 已检查校准预览，角标独立于缩放，1080×720 窄窗口分类操作正常。前端单元测试 48 项通过。
- 本轮未修改 Rust 业务逻辑、数据库或接口；版本号同步为 0.2.1。

## 0.2.1 Windows 打包与 GitHub 交付（2026-12-12）

- 本地完整验证通过：48 项前端单测、55 项 Rust 测试、20 条 Playwright 流程，Biome / TypeScript、fmt / clippy、密钥扫描与发布构建均通过。
- Windows x64 GUI 主程序与 NSIS 安装包生成成功，文件版本为 0.2.1。
- npm 官方审计为 0 项漏洞；Rust 审计未发现已知漏洞，有 4 项既有上游维护状态提醒。
- `release/AccountManager.exe` 为主程序，`release/AccountVault.exe` 为兼容副本；NSIS 安装包与主程序的 SHA256 见 `release/SHA256SUMS.txt`。所有打包文件均由 Git 忽略。
- 账号数据库、表格交换文件、`.gamx` 迁移包、环境变量与构建缓存不进入源码提交。

| 文件 | 字节数 | SHA256 |
| --- | --- | --- |
| AccountManager.exe | 7673344 | 1ed068185e91dbbe2c7be1d6efb0214f8d4d1becd16ed986c14295657e16a019 |
| AccountManager_0.2.1_x64-setup.exe | 3694290 | 3d34a175e08e147b72afe73a9758808fcc586e1586100c2237da5a7d1b404cad |

下载入口：[v0.2.1 预发布版本](https://github.com/qiqi0522/google-account-manager/releases/tag/v0.2.1)。预发布不表示 PR 已合并；安装包未进行代码签名。

## 0.2.1 README 展示与文档检查（2026-12-12）

- 使用隔离的浏览器 IPC 演示数据补拍 5 张图片，覆盖账号工作台、2FA、导入预览、加密迁移导出与 46 个品牌平台目录；8 个账号全部虚构，未读取本机账号数据库或系统剪贴板。
- 展示截图来自当前 0.2.1 界面，页面未捕获到脚本错误；检查品牌图片均已加载，导入预览和迁移包导出按钮状态正常。
- 使用 GitHub Markdown API 渲染 README，核对 5 张展示图、24 个本地文档及图片链接、3 个页内链接；1280px 桌面和 390px 手机预览均无页面横向溢出。
- `npm run check`、`npm run build`、`npm run scan:secrets` 和 `git diff --check` 通过。本轮仅更新文档与展示图片，应用版本维持 0.2.1。

## 0.2.2 黑绿磨砂界面与桌面图标（2026-12-17）

- 使用虚构账号检查 1440×960、1360×880 和 1080×720 窗口。覆盖工作台、空状态、卡片和列表、验证器、收藏、设置、导入和导出。窄窗口测试切换系统透明效果偏好，验证主框和弹窗随之切换磨砂与实色。
- 补充“更多复制”菜单可见区域断言。修复前仅 98.29% 的面板落在视口内，改为按剩余空间选择展开方向后通过。
- Biome、TypeScript、版本一致性、敏感信息扫描、Rust 格式和 Clippy 检查通过。Vitest 48 项、Playwright 21 项、Rust 55 项通过。会改写系统剪贴板的 1 项按默认设置跳过。
- npm 依赖审计未发现漏洞。Cargo 审计通过，保留 chrono、zbus_names、zvariant、zvariant_derive 四项上游停止维护警告。
- Windows x64 程序和 NSIS 安装包构建通过。检查了 ICO 的 16、24、32、48、64、256 像素资源，并从程序中提取图标核实黑底绿色指纹。

## 0.2.3 一键复制完整账号（2026-12-17）

- 先用原界面复现详情页无法直接点击“复制完整账号”的情况。调整后，模拟桌面接口验证一次点击只复制当前账号的一条四段记录，成功时显示“完整账号已复制”，无需打开菜单。保留各字段的单独复制测试。
- 未填写备用邮箱和 2FA 密钥时，对应单项复制不可用，完整复制按钮仍可用。Rust 服务测试使用虚构账号比对四段原文。
- Biome、TypeScript、版本检查、敏感信息扫描、Rust 格式和 Clippy 检查通过。Vitest 48 项、Playwright 21 项、Rust 55 项通过。按项目设置跳过 1 项会覆盖本机剪贴板的测试。

<a id="v030"></a>
## 0.3.0 Muse AI 与多分组（2026-12-17）

- GAV-031 验证 Muse AI 添加、登录名与其他平台共用邮箱、平台别名查找、表格导入、离线图标及重启持久化。对照官网首页指定的 SVG 资源验证图标来源、文件大小和 SHA-256。
- GAV-032 验证多选、新建、移出分组和清空，旧名称标点保留，超限提示与分组去重。覆盖卡片、列表、收藏、2FA、批量预览、重复更新和筛选后跨页导出。每个命中的账号仅导出一次。
- 使用独立 SQLite 测试库验证旧版单分组、加密备份恢复、Excel / CSV 和 GAMX 多分组读写。用 5000 个虚构账号复现 CSV 和 GAMX 导出超过导入上限时覆盖原文件的问题。修复后超限会报错并保留目标文件，也验证了 Excel 解压大小限制。
- Biome、TypeScript、版本一致性、敏感信息扫描、Rust 格式和 Clippy 检查通过。Vitest 58 项、Rust 60 项、Playwright 26 项通过。按项目默认设置跳过 1 项会改写系统剪贴板的测试。
- Edge 使用模拟桌面接口，在 1440×960、1360×880 和 1080×720 尺寸下检查界面。截图使用虚构账号和测试验证码。
- npm 依赖审计未发现漏洞。Cargo 审计通过，仍有 chrono、zbus_names、zvariant 和 zvariant_derive 四项上游停止维护警告。
- Windows x64 主程序和 NSIS 安装包构建成功。安装与回退步骤见[部署说明](deploy.md)。

<a id="v031"></a>
## 0.3.1 文本导入与依赖审计修复（2026-12-28）

- 在 v0.3.0 标签和本机复现 [Rust 依赖审计失败](https://github.com/qiqi0522/google-account-manager/actions/runs/52309873362/job/161777497431)。[RUSTSEC-2026-0724](https://github.com/RustSec/advisory-db/blob/main/crates/zbus/RUSTSEC-2026-0724.md) 命中 `zbus 5.19.0`，另有 `field-offset 0.3.6` 已撤回的警告。
- 更新至 `zbus 5.19.1`、`zbus_macros 5.19.1` 和 `field-offset 0.3.8` 后，原有 `cargo audit --file src-tauri/Cargo.lock` 命令通过。仍有 chrono、zbus_names、zvariant 和 zvariant_derive 四项上游停止维护警告。npm 审计未发现漏洞。
- 对比 v0.3.0 和本版的 `cargo tree --locked --target x86_64-pc-windows-msvc`，Windows 目标未引入上述三项变更。跨平台依赖树中已解析到新版本。
- Biome、TypeScript、版本一致性、密钥扫描、Rust 格式和 Clippy 检查通过。Vitest 58 项、Rust 75 项、Playwright 27 项通过。按项目设置跳过 1 项会改写本机剪贴板的测试。
- Windows x64 主程序和 NSIS 安装包构建成功，文件版本均为 0.3.1。使用 Edge 和模拟桌面接口对构建后的前端再运行 27 项 Playwright 测试，全部通过。核对安装包的步骤见[部署说明](deploy.md)。

### GAV-033 剪贴板与手动导入

- 修复前以虚构邮箱复现 9 个失败用例，覆盖无辅助邮箱、标签混排、分行粘贴、重复更新与自动识别等情况。另一个混合分隔符用例复现了密码中含四个短横线导致竖线分列错误。修复后均通过。
- Rust 单测覆盖两至四段、中文和英文标签、错误定位、5000 条上限、重复字段、缺少必填项、无效密钥、自动去重及应用自身的复制。临时数据库测试核对确认前零写入、预览不返回密码和密钥、同批重复更新保留省略的字段。
- 模拟剪贴板被占用、重试后恢复、持续占用和无文字的情况。Edge 使用模拟接口验证读失败后能手动粘贴预览，取消不会保存。在 1080×720 窗口检查手动粘贴弹窗，在 1360×880 窗口核对导入统计。未动用本机真实账号或系统剪贴板。
