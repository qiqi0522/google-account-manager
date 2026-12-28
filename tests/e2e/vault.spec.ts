import { expect, type Page, test } from "@playwright/test";
import { installNativeEvents } from "./native-events";
import { choose } from "./select";

/** Browser-only IPC fixture; Rust tests independently exercise the real SQLite and crypto services. */
async function installBridge(page: Page, seeded = false) {
  await installNativeEvents(page);
  await page.addInitScript(
    ({ seeded }) => {
      let clipboardFailure = false;
      let records: Record<string, unknown>[] = seeded
        ? [
            {
              id: "demo-1",
              provider: "google",
              email: "alice@example.com",
              recoveryEmail: "backup@example.com",
              group: "工作账号",
              status: "active",
              notes: "产品与协作工具",
              favorite: true,
              hasTotp: true,
              updatedAt: 1796961600,
            },
            {
              id: "demo-2",
              provider: "microsoft",
              email: "studio@outlook.com",
              recoveryEmail: "recovery@example.com",
              group: "工作账号",
              status: "active",
              notes: "设计工作室",
              favorite: false,
              hasTotp: true,
              updatedAt: 1796958000,
            },
            {
              id: "demo-3",
              provider: "google",
              email: "personal@gmail.com",
              recoveryEmail: "backup@example.com",
              group: "个人账号",
              status: "active",
              notes: "个人资料",
              favorite: true,
              hasTotp: true,
              updatedAt: 1796954400,
            },
            {
              id: "demo-4",
              provider: "google",
              email: "archive@example.com",
              recoveryEmail: "",
              group: "归档账号",
              status: "attention",
              notes: "待检查",
              favorite: false,
              hasTotp: false,
              updatedAt: 1796950800,
            },
            {
              id: "demo-5",
              provider: "qq",
              email: "research@qq.com",
              recoveryEmail: "recovery@example.com",
              group: "工作账号",
              status: "active",
              notes: "研究与资料",
              favorite: false,
              hasTotp: true,
              updatedAt: 1796947200,
            },
          ]
        : [];
      const calls: string[] = [];
      Object.defineProperty(window, "__testCalls", { value: calls });
      Object.defineProperty(window, "__testFailClipboard", {
        value: () => {
          clipboardFailure = true;
        },
      });
      Object.defineProperty(window, "__TAURI_INTERNALS__", {
        value: {
          transformCallback: window.__testNativeEvents.transformCallback,
          invoke: async (command: string, args: Record<string, unknown> = {}) => {
            calls.push(command);
            if (command.startsWith("plugin:event|"))
              return window.__testNativeEvents.command(command, args);
            if (command === "detect_clipboard") return null;
            if (command === "get_status")
              return {
                needsMigration: false,
                databasePath:
                  "C:\\Users\\Demo\\AppData\\Local\\com.local.googleaccountvault\\accounts.db",
              };
            if (command === "restore_vault") return null;
            if (command === "list_accounts") return records;
            if (command === "preview_clipboard" || command === "preview_import") {
              if (clipboardFailure && command === "preview_clipboard") throw { code: "Clipboard" };
              return {
                previewId: "fixture-preview",
                valid: 2,
                duplicates: 0,
                emails: ["alice@example.com", "bob@example.com"],
                recoveryCount: 0,
                totpCount: 1,
                errors: [{ line: 3, message: "缺少登录密码" }],
              };
            }
            if (command === "commit_import") {
              records = ["alice", "bob"].map((name) => ({
                id: name,
                provider: "google",
                email: `${name}@example.com`,
                recoveryEmail: "backup@example.com",
                group: args.group,
                extraGroups: args.extraGroups,
                status: "active",
                notes: "",
                favorite: false,
                hasTotp: true,
                updatedAt: 1796961600,
              }));
              return { added: 2, updated: 0, skipped: 0 };
            }
            if (command === "toggle_favorite") {
              records = records.map((record) =>
                record.id === args.id ? { ...record, favorite: !record.favorite } : record,
              );
              return null;
            }
            if (command === "get_codes")
              return (args.ids as string[]).map((id) => ({ id, code: "005924", remaining: 21 }));
            if (command === "get_account")
              return {
                ...records.find((record) => record.id === args.id),
                password: "fictional-password-only",
                totpSecret: "JBSWY3DPEHPK3PXP",
              };
            if (command === "save_account") {
              const value = args.account as Record<string, unknown>;
              records = records.map((record) =>
                record.id === args.id ? { ...record, ...value } : record,
              );
              return args.id;
            }
            if (command === "update_notes") {
              records = records.map((record) =>
                record.id === args.id ? { ...record, notes: args.notes } : record,
              );
              return null;
            }
            if (command === "delete_account") {
              records = records.filter((record) => record.id !== args.id);
              return null;
            }
            if (command === "reveal_password") return "fictional-password-only";
            return null;
          },
        },
      });
    },
    { seeded },
  );
}

async function waitForWorkspace(page: Page) {
  await expect(page.getByRole("heading", { name: "我的账号" })).toBeVisible();
}

test("clipboard preview, import, search, favorite, codes and edit without authentication", async ({
  page,
}) => {
  await installBridge(page);
  await page.goto("/");
  await waitForWorkspace(page);
  await page.getByRole("button", { name: "从剪贴板导入", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("alice@example.com");
  await expect(page.getByRole("dialog")).toContainText("第 3 行");
  await page.getByLabel("新账号分组").fill("工作");
  await page.getByRole("button", { name: "确认导入 2 条" }).click();
  await expect(page.getByRole("status")).toContainText("新增 2");
  await page.getByRole("button", { name: "查看账号 alice@example.com", exact: true }).click();
  await expect(page.getByRole("button", { name: "复制动态验证码", exact: true })).toContainText(
    "005 924",
  );
  await page.getByRole("button", { name: "复制密码", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("已复制");
  await expect(page.locator("body")).not.toContainText("fictional-password-only");
  await page.getByRole("button", { name: "收藏 alice@example.com", exact: true }).click();
  await page.getByLabel("搜索账号").fill("bob");
  await expect(page.getByTestId("account-grid")).not.toContainText("alice@example.com");
  await page.getByRole("button", { name: /2FA 验证器/ }).click();
  await expect(page.getByRole("button", { name: "复制 alice@example.com 验证码" })).toContainText(
    "005 924",
  );
  await page.getByRole("button", { name: "编辑 alice@example.com", exact: true }).click();
  await page.getByLabel("备注").fill("已更新的虚构备注");
  await page.getByRole("button", { name: "保存账号", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /锁定保险库/ })).toHaveCount(0);
});

test("dashboard and authenticator fit the desktop with the glass theme", async ({ page }) => {
  await installBridge(page, true);
  await page.goto("/");
  await waitForWorkspace(page);
  await page.getByRole("button", { name: "查看账号 alice@example.com", exact: true }).click();
  await expect(page.getByRole("button", { name: "复制动态验证码", exact: true })).toContainText(
    "005 924",
  );
  await page.screenshot({ path: "docs/screenshots/dashboard.png", fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.getByRole("button", { name: /2FA 验证器/ }).click();
  await expect(page.getByRole("button", { name: "复制 alice@example.com 验证码" })).toBeVisible();
  await page.screenshot({ path: "docs/screenshots/authenticator.png", fullPage: true });
  await page.getByRole("button", { name: /账号工作台/ }).click();
  await page.getByRole("button", { name: "从剪贴板导入", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("alice@example.com");
  await page.screenshot({ path: "docs/screenshots/import.png" });
});

test("窄窗口的概览卡与弹窗响应系统的减少透明效果设置", async ({ page }) => {
  await page.setViewportSize({ width: 1080, height: 720 });
  await installBridge(page);
  await page.goto("/");
  await waitForWorkspace(page);
  await expect(page.locator('.status-track[data-empty="true"]')).toHaveCount(3);
  const widthsFit = await page
    .locator(".top-nav, .glow-head, .glow-number, .glow-foot")
    .evaluateAll((elements) => elements.every((el) => el.scrollWidth <= el.clientWidth));
  expect(widthsFit).toBe(true);

  const session = await page.context().newCDPSession(page);
  const frame = page.locator(".app-frame");
  const modal = page.getByRole("dialog");
  await page.getByRole("button", { name: "从剪贴板导入", exact: true }).click();
  for (const value of ["no-preference", "reduce"]) {
    await session.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-transparency", value }],
    });
    for (const layer of [frame, modal]) {
      await expect(layer).toHaveCSS("backdrop-filter", value === "reduce" ? "none" : /blur\(/);
      if (value === "reduce") await expect(layer).toHaveCSS("background-color", /^rgb\(/);
    }
  }
});

test("clipboard failures remain visible and do not import data", async ({ page }) => {
  await installBridge(page, true);
  await page.goto("/");
  await waitForWorkspace(page);
  await page.getByRole("button", { name: "从剪贴板导入", exact: true }).click();
  await expect(page.getByRole("button", { name: "确认导入 2 条" })).toBeEnabled();
  await page.evaluate(() => {
    (window as unknown as { __testFailClipboard: () => void }).__testFailClipboard();
  });
  await page.getByRole("button", { name: "从剪贴板读取", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("剪贴板");
  await expect(page.getByRole("button", { name: "确认导入", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "关闭弹窗" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("cards delete after confirmation, notes are edited in place, platforms can be filtered", async ({
  page,
}) => {
  await installBridge(page, true);
  await page.goto("/");
  await waitForWorkspace(page);
  const grid = page.getByTestId("account-grid");
  const calls = () =>
    page.evaluate(() => (window as unknown as { __testCalls: string[] }).__testCalls);

  // 平台：卡片显示识别出的平台；左侧分类栏按平台筛选并显示数量，再点一次回到全部。
  await expect(grid.locator("article").filter({ hasText: "studio@outlook.com" })).toContainText(
    "Microsoft 账号",
  );
  const rail = page.getByRole("navigation", { name: "账号分类" });
  await expect(rail.getByRole("button", { name: "全部，5 个账号" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(rail.getByRole("button", { name: "Google，3 个账号" })).toBeVisible();
  const qq = rail.getByRole("button", { name: "QQ 邮箱，1 个账号" });
  await qq.click();
  await expect(qq).toHaveAttribute("aria-pressed", "true");
  await expect(grid.locator("article")).toHaveCount(1);
  await expect(grid).toContainText("research@qq.com");
  await qq.click();
  await expect(grid.locator("article")).toHaveCount(5);

  // 卡片上的删除按钮先弹确认，取消不删除，确认后才删除。
  await grid.getByRole("button", { name: "删除 archive@example.com", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("archive@example.com");
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(grid.locator("article")).toHaveCount(5);
  await grid.getByRole("button", { name: "删除 archive@example.com", exact: true }).click();
  await page.getByRole("button", { name: "确认删除", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("账号已删除");
  await expect(grid.locator("article")).toHaveCount(4);

  // 卡片上直接显示备注。
  const aliceCard = grid.locator("article").filter({ hasText: "alice@example.com" });
  await expect(aliceCard.locator(".card-notes")).toHaveText("产品与协作工具");

  // 备注就地编辑：Esc 只取消编辑，不关闭详情；Ctrl+Enter 保存且只调用 update_notes。
  await page.getByRole("button", { name: "查看账号 alice@example.com", exact: true }).click();
  const notesButton = page.getByRole("button", { name: "编辑备注", exact: true });
  await notesButton.click();
  const box = page.getByLabel("备注内容");
  await expect(box).toBeFocused();
  await expect(box).toHaveValue("产品与协作工具");
  await box.fill("临时内容");
  await box.press("Escape");
  await expect(page.getByRole("button", { name: "复制完整账号", exact: true })).toBeVisible();
  await expect(notesButton).toContainText("产品与协作工具");
  await notesButton.click();
  await box.fill("新备注\n第二行");
  await box.press("Control+Enter");
  await expect(page.getByRole("status")).toContainText("备注已保存");
  await expect(notesButton).toContainText("第二行");
  await expect(aliceCard.locator(".card-notes")).toContainText("新备注");
  const commands = await calls();
  expect(commands).toContain("update_notes");
  expect(commands).not.toContain("get_account");
  expect(commands).not.toContain("save_account");
});

test("default order groups platforms and sorts emails A–Z; the chosen order is remembered", async ({
  page,
}) => {
  await installBridge(page, true);
  await page.goto("/");
  await waitForWorkspace(page);
  const emails = () => page.getByTestId("account-grid").locator(".card-email").allTextContents();

  // 默认：Google 组内按字母，然后 Microsoft、QQ 邮箱（规则文件中的平台顺序）。
  const sort = page.getByRole("combobox", { name: "排序方式" });
  await expect(sort).toHaveText("按平台");
  expect(await emails()).toEqual([
    "alice@example.com",
    "archive@example.com",
    "personal@gmail.com",
    "studio@outlook.com",
    "research@qq.com",
  ]);

  await choose(page, "排序方式", "邮箱 A–Z");
  expect(await emails()).toEqual([
    "alice@example.com",
    "archive@example.com",
    "personal@gmail.com",
    "research@qq.com",
    "studio@outlook.com",
  ]);

  await choose(page, "排序方式", "最近更新");
  await expect(page.getByTestId("account-grid").locator(".card-email").nth(1)).toHaveText(
    "studio@outlook.com",
  );
  await page.reload();
  await waitForWorkspace(page);
  await expect(sort).toHaveText("最近更新");
  expect((await emails())[1]).toBe("studio@outlook.com");
});

test("list view shows notes and hides the recovery email", async ({ page }) => {
  await installBridge(page, true);
  await page.goto("/");
  await waitForWorkspace(page);
  await page.getByRole("button", { name: "列表", exact: true }).click();
  const table = page.getByRole("table");
  await expect(table.getByRole("columnheader", { name: "备注" })).toBeVisible();
  const alice = table.getByRole("row").filter({ hasText: "alice@example.com" });
  await expect(alice).toContainText("产品与协作工具");
  await expect(alice).toContainText("Google");
  await expect(table).not.toContainText("backup@example.com");
  await expect(table).not.toContainText("未设置备用邮箱");
});

test("cards do not show the recovery email either", async ({ page }) => {
  await installBridge(page, true);
  await page.goto("/");
  await waitForWorkspace(page);
  const grid = page.getByTestId("account-grid");
  await expect(grid).not.toContainText("backup@example.com");
  await expect(grid).not.toContainText("未设置备用邮箱");
  // 备用邮箱仍在右侧详情里。
  await page.getByRole("button", { name: "查看账号 alice@example.com", exact: true }).click();
  await expect(page.locator(".detail-panel")).toContainText("backup@example.com");
});

test("themed dropdowns work from the keyboard and Escape only closes the list", async ({
  page,
}) => {
  await installBridge(page, true);
  await page.goto("/");
  await waitForWorkspace(page);
  await page.getByRole("button", { name: "查看账号 alice@example.com", exact: true }).click();
  const sort = page.getByRole("combobox", { name: "排序方式" });
  await sort.focus();
  await page.keyboard.press("ArrowDown");
  await expect(sort).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("option", { name: "按平台" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(sort).toHaveText("邮箱 A–Z");
  await expect(page.getByRole("listbox")).toHaveCount(0);

  // Esc 只关闭下拉列表，右侧详情保持打开。
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "复制完整账号", exact: true })).toBeVisible();

  // 点外面关闭，不改值。
  await sort.click();
  await page.getByRole("heading", { name: "我的账号" }).click();
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(sort).toHaveText("邮箱 A–Z");
});

test("在编辑器中多选分组、筛选、移除并保留唯一账号", async ({ page }) => {
  await installBridge(page, true);
  await page.goto("/");
  const grid = page.getByTestId("account-grid");
  const detail = page.locator(".detail-panel");
  const editor = page.getByRole("dialog");
  const selectGroup = (group: string) => choose(page, "筛选分组", group);
  const account = page.getByRole("button", { name: "查看账号 alice@example.com" });
  await account.click();
  await detail.getByRole("button", { name: "编辑账号" }).click();
  await editor.getByLabel("分组", { exact: true }).fill("个人");
  await editor.getByRole("button", { name: "加入分组 个人账号" }).click();
  await expect(editor.getByLabel("分组", { exact: true })).toHaveValue("");
  const draft = editor.getByLabel("分组", { exact: true });
  await draft.fill("项目组");
  await draft.press("Enter");
  await expect(editor).toBeVisible();
  await draft.fill("项目组， 设计");
  await editor.getByRole("button", { name: "保存账号" }).click();
  await expect(detail.locator(".membership")).toHaveText([
    "工作账号",
    "个人账号",
    "项目组",
    "设计",
  ]);
  await expect(grid.locator("article")).toHaveCount(5);
  for (const name of ["工作账号", "个人账号", "设计"]) {
    await selectGroup(name);
    await expect(account).toHaveCount(1);
  }
  await expect(grid.locator("article")).toHaveCount(1);
  await page.getByRole("button", { name: "列表", exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.locator("tbody .group-summary")).toHaveAttribute(
    "title",
    "工作账号 · 个人账号 · 项目组 · 设计",
  );
  await detail.getByRole("button", { name: "编辑账号" }).click();
  for (const name of ["工作账号", "个人账号", "项目组", "设计"]) {
    await editor.getByRole("button", { name: `移除分组 ${name}` }).click();
  }
  await editor.getByRole("button", { name: "保存账号" }).click();
  await expect(page.getByRole("combobox", { name: "筛选分组" })).toHaveText("全部分组");
  await selectGroup("未分组");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.locator("tbody")).toContainText("alice@example.com");
});

test("新导入的同一条账号在附加分组和验证码视图中可见", async ({ page }) => {
  await installBridge(page);
  await page.goto("/");
  await page.getByRole("button", { name: "从剪贴板导入", exact: true }).click();
  const input = page.getByLabel("新账号分组");
  await input.fill("项目一");
  await page.getByRole("button", { name: "添加分组", exact: true }).click();
  await input.fill("团队");
  await page.getByRole("button", { name: "确认导入 2 条" }).click();
  await expect(page.getByTestId("account-grid").locator("article")).toHaveCount(2);
  await page.getByRole("button", { name: /2FA 验证器/ }).click();
  await choose(page, "筛选分组", "团队");
  await expect(page.locator(".auth-card")).toHaveCount(2);
  await expect(page.locator(".auth-card").first()).toContainText("项目一 · 团队");
});

test("分组筛选仅显示组内详情，新账号预选当前分组，超长名称阻止保存", async ({ page }) => {
  await installBridge(page, true);
  await page.goto("/");
  await page.getByRole("button", { name: "查看账号 alice@example.com" }).click();
  await choose(page, "筛选分组", "个人账号");
  await expect(page.locator(".detail-panel")).not.toContainText("alice@example.com");
  await page.getByRole("button", { name: "添加账号", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "移除分组 个人账号" })).toBeVisible();
  await dialog.getByLabel("分组", { exact: true }).fill("甲".repeat(41));
  await expect(dialog.getByRole("alert")).toContainText("40");
  await expect(dialog.getByRole("button", { name: "保存账号" })).toBeDisabled();
});

test("导入支持标签提示，剪贴板失败后可手动预览，未确认不保存", async ({ page }) => {
  await installBridge(page);
  await page.goto("/");
  await waitForWorkspace(page);
  await page.evaluate(() => {
    (window as unknown as { __testFailClipboard: () => void }).__testFailClipboard();
  });
  await page.getByRole("button", { name: "从剪贴板导入", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("alert")).toContainText("剪贴板");
  await expect(dialog).toContainText("辅助邮箱和 2FA 密钥可省略");
  await expect(dialog).toContainText("账号：");
  await dialog.getByRole("button", { name: "手动粘贴文本" }).click();
  const area = dialog.getByRole("textbox", { name: "账号文本" });
  await area.fill(
    "账号：alice@example.com\n密码：demo-only\n2fa：JBSWY3DPEHPK3PXP\n账号：bob@example.com，密码：demo-2",
  );
  await dialog.getByRole("button", { name: "检查并预览" }).click();
  await expect(dialog).toContainText("辅助邮箱 0 条");
  await expect(dialog).toContainText("2FA 密钥 1 条");
  await expect(dialog).not.toContainText("demo-only");
  await expect(dialog).not.toContainText("JBSWY3DPEHPK3PXP");
  await expect(dialog.getByRole("alert")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "确认导入 2 条" })).toBeEnabled();
  await dialog.getByRole("button", { name: "取消", exact: true }).click();
  const calls = await page.evaluate(
    () => (window as unknown as { __testCalls: string[] }).__testCalls,
  );
  expect(calls).toContain("preview_import");
  expect(calls).not.toContain("commit_import");
});
