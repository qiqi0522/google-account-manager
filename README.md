<p align="center">
  <img src="src-tauri/icons/icon.png" alt="" width="76" height="76">
</p>

<h1 align="center">账号管家</h1>

<p align="center">在 Windows 本地管理账号与动态验证码</p>

<p align="center">
  <a href="#下载与安装">下载 v0.2.1 预发布版</a> ·
  <a href="#从源码构建">构建 v0.3.0</a><br>
  <a href="#快速上手">快速上手</a> ·
  <a href="#界面展示">界面展示</a> ·
  <a href="#数据与备份">备份与迁移</a> ·
  <a href="docs/changelog.md">更新记录</a>
</p>

![账号管家 v0.3.0 工作台，右侧详情底部可一键复制完整账号](docs/screenshots/dashboard.png)

账号管家支持 18 个邮箱服务商和 29 个网站及应用。打开后直接进入工作台，左侧按平台筛选，右侧查看登录资料、复制密码或获取验证码。账号数据加密保存在本机，无需单独安装数据库服务。

**v0.3.0** 新增 **Muse AI（muse.ai）**。一个账号可以同时加入多个分组，例如把同一个 Muse AI 账号放进“内容创作”和“设计团队”。选任一分组都能找到它，账号总数只计一次。

> 上图为 v0.3.0 的黑绿磨砂界面。所有截图均使用虚构账号和测试验证码。

## 下载与安装

GitHub 当前提供 **v0.2.1 预发布版** 的 Windows x64 程序。要使用 Muse AI 和多分组筛选，可[从源码构建 v0.3.0](#从源码构建)。

| 文件 | 适用场景 |
| --- | --- |
| [下载安装包](https://github.com/qiqi0522/google-account-manager/releases/download/v0.2.1/AccountManager_0.2.1_x64-setup.exe) | 按向导安装到当前电脑 |
| [下载直接运行版](https://github.com/qiqi0522/google-account-manager/releases/download/v0.2.1/AccountManager.exe) | 双击 `AccountManager.exe` 启动 |
| [下载 SHA-256 校验文件](https://github.com/qiqi0522/google-account-manager/releases/download/v0.2.1/SHA256SUMS.txt) | 对照 `Get-FileHash` 的结果核对下载文件 |

运行需要 WebView2 Runtime。程序和安装包尚未进行代码签名。切换安装版与直接运行版前，请先退出已打开的账号管家，以免唤起原窗口。[查看所有发布版本](https://github.com/qiqi0522/google-account-manager/releases)

## 快速上手

### 添加账号

- **邮箱账号** — 点击 **添加账号**，填入邮箱和密码。软件按域名识别服务商，也可以手动选择。备用邮箱、2FA 密钥、分组和备注可选。
- **网站账号** — 先在左侧选择 Muse AI、GitHub、微信等平台，再点 **添加账号**。登录名可用邮箱、手机号或用户名。同一个邮箱可以分别用于不同网站。

### 管理 Muse AI 和多个分组

1. 在左侧选择 **Muse AI**，点 **添加账号**。也可以在编辑窗口顶部手动选平台。
2. 点已有分组标签，或输入新名称按回车。可以一次输入多个名称，用逗号或顿号隔开。再次点绿色标签即可移出该组。
3. 保存后在 **全部分组** 下拉框选一个分组。搜索、平台和状态条件可同时生效。选 **未分组** 可以找出还没归类的账号。

每个账号最多加入 32 个分组，每个名称最多 40 个字。卡片显示前两个分组和其余数量，右侧详情展示全部分组。所有分组共用同一条账号记录。

![编辑 Muse AI 账号，同时选择内容创作和设计团队两个分组](docs/screenshots/groups.png)

### 从剪贴板批量导入

保持账号管家运行，复制一行或多行符合格式的邮箱账号，导入预览会自动弹出。核对平台、重复记录和错误行，选择分组后点击 **确认导入** 才会保存。也可以点 **剪贴板导入 → 手动粘贴文本**。

每行按 `邮箱----密码----备用邮箱----2FA 密钥` 排列。可复制以下两行试用。示例邮箱会归入“其他”，公开的示例密钥仅供测试。

```text
alice@example.com----Demo-Only!----backup@example.com----JBSW Y3DP EHPK 3PXP
bob@example.com----Demo-Only!--------
```

分隔符是四个半角短横线 `----`。第二行的备用邮箱和密钥都为空，所以密码后保留八个短横线。密码本身含 `----` 时，请手动添加或改用表格。

> **更新重复账号前请核对空字段。** 默认跳过重复记录。如果选择更新，导入的密码、备用邮箱和 2FA 密钥会覆盖原值，空备用邮箱或空密钥也会清除原值。原平台、分组、状态、收藏和备注保持不变。

### 用 Excel 或 CSV 导入

点击 **导入文件**，选择 `.xlsx` 或 `.csv`。表头至少包含“邮箱”和“密码”。Excel 只读取第一个工作表，账号区域请使用文本格式，避免手机号或密码丢失前导零。

四段文本没有平台字段。批量导入网站账号时，在表格中增加“平台”列，把登录名填在“邮箱”列。下面的示例会把同一邮箱保存为两个独立的网站账号。

| 邮箱 | 密码 | 平台 | 分组 | 其他分组 |
| --- | --- | --- | --- | --- |
| studio@example.com | Demo-Only-A! | GitHub | 开发 | |
| studio@example.com | Demo-Only-B! | muse.ai | 内容创作 | `["设计团队","工作"]` |

“分组”列保留原名称。可选的“其他分组”列填写 JSON 字符串数组。导入预览中留空“新账号分组”会沿用文件里的全部分组，手动选择时只覆盖新增账号的分组。跨设备迁移也可使用保留分组的加密迁移包。

单个数据库最多保存 5,000 个账号。完整表头、文件限制与重复处理规则见[用户手册](docs/user-manual.md)。

### 复制登录资料

在卡片或列表中选中账号，然后在右侧详情里操作。

| 需要的内容 | 操作 |
| --- | --- |
| 登录账号、密码或备用邮箱 | 点击对应字段旁的复制图标。复制密码前无需显示密码 |
| 当前六位验证码 | 点击详情里的动态验证码，或进入 **2FA 验证器** 点击对应数字 |
| 完整四段账号 | v0.3.0 点击底部 **复制完整账号**，v0.2.1 点击 **更多 → 复制完整账号** |

**完整账号包含密码和已设置的 2FA 密钥。** 登录页面只要求六位验证码时，请单独复制验证码。四段内容不含平台、分组和备注。从软件内复制完整账号不会立即触发导入预览。软件不会代你登录、注册或修改平台的两步验证设置。

## 整理与查找账号

- **查找** — 在卡片与列表之间切换，按平台、分组和状态筛选。搜索框可匹配登录账号、备用邮箱、平台、分组和备注。
- **整理** — 按平台、邮箱或更新时间排序，也可以选择收藏优先。点击星标收藏常用账号，点击详情中的备注直接修改。

| 快捷键 | 操作 |
| --- | --- |
| `Ctrl + F` | 定位搜索框 |
| `Ctrl + N` | 添加账号 |
| `Ctrl + Enter` | 保存正在编辑的详情备注 |
| `Esc` | 关闭弹窗或下拉框，清空搜索框内容或关闭账号详情 |

## 数据与备份

| 要做什么 | 选择哪种方式 | 使用前须知 |
| --- | --- | --- |
| 在本机备份或恢复 | **设置与备份 → 导出加密备份**，生成 `.db` 文件 | 仅限原电脑、原 Windows 用户恢复。恢复会替换当前数据，软件会先保留回滚副本 |
| 换电脑或重装系统 | **导出 → 加密迁移包 (.gamx)** | 设置至少 10 个字符的口令并另行保管。软件不保存口令，遗忘后无法解密 |
| 用表格整理资料 | **导出 → Excel / CSV** | 可导出全部账号或当前筛选结果。文件含明文密码和 2FA 密钥，请妥善保管 |

在新电脑上，打开 **剪贴板导入 → 加密迁移包**，输入原口令，点击 **选择迁移包并解密**。核对预览后确认导入。迁移包保留平台、分组、状态、备注和收藏。

### 本地数据保护

软件没有单独的登录密码或自动锁定。能使用当前 Windows 会话的人也能打开软件、查看和复制资料。桌面上的指纹图标是应用标志，不提供指纹验证。

- SQLite 中的账号字段使用 AES-256-GCM 加密，密钥由当前 Windows 用户的 DPAPI 保护。表结构、随机 ID、HMAC 索引和时间戳仍可见。
- 显示的密码会在 15 秒后隐藏。软件复制的内容带有排除 Windows 剪贴板历史和云同步的标记。第三方剪贴板工具可能不遵守该标记。
- 复制 30 秒后，如果软件仍在运行且剪贴板仍是本次复制的内容，软件会尝试清除它。后续复制的其他内容会保留。

<details>
<summary>查看数据目录、日志和旧版兼容性</summary>

可在 **设置与备份** 查看实际路径。默认目录如下。

```text
%LOCALAPPDATA%\com.local.googleaccountvault\
  accounts.db             本地账号数据库
  backups\                恢复前保留的数据库快照
  logs\diagnostics.log    本地诊断日志
```

诊断日志只记录错误类别、位置和系统原因，超过 1 MiB 自动轮转。升级时原有单分组会完整保留。请先备份数据库，回退到 v0.2.3 或更早版本时需使用升级前的备份。0.1.0 的早期主密码格式无法直接打开。详见[数据库设计](docs/database.md)和[部署说明](docs/deploy.md)。

</details>

## 界面展示

<details>
<summary><strong>按分组筛选</strong> · 查看来自不同平台的同组账号</summary>

![筛选设计团队后同时显示 Google 和 Muse AI 账号](docs/screenshots/filtered.png)

</details>

<details open>
<summary><strong>2FA 验证器</strong> · 集中查看验证码与倒计时</summary>

录入密钥后，软件在本地生成标准 TOTP 验证码，使用 SHA-1、六位数字和 30 秒周期。如果验证码连续失效，请先检查 Windows 系统时间是否准确。

![多平台动态验证码和剩余时间](docs/screenshots/authenticator.png)

</details>

<details>
<summary><strong>批量导入</strong> · 核对有效、重复和错误记录</summary>

![导入预览中的平台、错误行和重复处理选项](docs/screenshots/import.png)

</details>

<details>
<summary><strong>加密迁移</strong> · 选择导出范围并设置口令</summary>

![加密迁移包导出窗口](docs/screenshots/export.png)

</details>

<details>
<summary><strong>平台目录</strong> · 18 个邮箱服务商和 29 个网站及应用</summary>

内置 Google、Microsoft、QQ 邮箱、网易邮箱、微信、抖音、GitHub、ChatGPT、Muse AI 等 47 个平台图标，离线可用。无法按域名识别的邮箱归入“其他”。完整目录和资源来源见[平台图标说明](docs/平台图标说明.md)。

![内置平台图标目录](docs/screenshots/platform-icons.png)

</details>

## 从源码构建

在 Windows x64 上构建 **v0.3.0** 需要 Node.js 24、rustup、Visual Studio 2022 C++ 生成工具和 WebView2 Runtime。项目通过 `rust-toolchain.toml` 固定 Rust 1.100.1，CI 使用 Node.js 24.24.0。详见[环境说明](docs/environment.md)。

下载并解压[当前分支源码](https://github.com/qiqi0522/google-account-manager/archive/refs/heads/feature/gav-001-desktop.zip)，在含有 `build.cmd` 的目录打开 PowerShell，运行以下命令完成依赖安装、检查、测试和打包。

```powershell
.\build.cmd
```

构建成功后，直接运行 `release\AccountManager.exe`，或用 `release\AccountManager_0.3.0_x64-setup.exe` 安装。构建目录和本地制品不提交到 Git。

## 本地开发

项目使用 Tauri 2、React 19、TypeScript、Vite、Rust 和 SQLite。在项目根目录运行以下命令，或双击 `start-dev.cmd`。

```powershell
npm.cmd ci
npm.cmd run tauri -- dev
```

`npm.cmd run dev` 只启动 `127.0.0.1:1420` 上的前端服务。实际读写账号需要 Tauri 桌面进程。修改指纹图标后可运行 `npm.cmd run icon` 重新生成 PNG 和 ICO 资源。

<details>
<summary><strong>检查与构建</strong></summary>

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run test:e2e
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets --locked -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml --locked
npm.cmd run scan:secrets
npm.cmd audit --audit-level=high
cargo audit --file src-tauri/Cargo.lock
npm.cmd run tauri -- build
```

Playwright 使用 Microsoft Edge 和模拟的桌面接口运行测试，会重写 `docs/screenshots/` 中的演示截图。Rust 测试覆盖 SQLite、加密和 TOTP。`cargo audit` 需要另行安装 `cargo-audit`。验证记录见[测试报告](docs/test.md)。

</details>

<details>
<summary><strong>项目结构</strong></summary>

```text
src/                     React / TypeScript 界面
  api/                   Tauri 桌面命令封装
  components/            页面、账号卡片、详情与弹窗
  hooks/                 筛选、验证码、操作与界面状态
  types/                 公共数据类型
src-tauri/src/           Rust IPC、业务、加密与仓储
src-tauri/migrations/    SQLite 版本化迁移
shared/platforms.json    前后端共用的平台识别规则
tests/                   前端单元测试与界面流程测试
scripts/                 图标生成、版本检查、敏感信息扫描与 Git Hook 配置
docs/                    设计、使用、部署文档与展示截图
.github/workflows/       Windows CI
release/                 本机构建制品
```

</details>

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

欢迎通过 [Issues](https://github.com/qiqi0522/google-account-manager/issues) 反馈问题。请使用虚构账号复现，避免在截图、日志、附件或提交中放入真实登录资料、数据库或备份文件。

`npm ci` 会启用 `.githooks`。提交信息采用 Conventional Commits，`npm run check` 会核对前端和 Rust 的项目版本号。当前实现位于 `feature/gav-001-desktop`，合入 `main` 需通过 PR、CI 与独立评审，见 [PR #1](https://github.com/qiqi0522/google-account-manager/pull/1)。

后续计划包括独立的 2FA 条目、`otpauth://` 与二维码导入，以及更多分类方式。

文档维护：maorongkang@gmail.com。适用于 0.3.0，更新于 2026-12-17。
