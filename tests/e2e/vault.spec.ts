import { expect, type Page, test } from "@playwright/test";
import { installNativeEvents } from "./native-events";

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
              provider: "google",
              email: "studio@example.com",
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
              email: "personal@example.com",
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
              provider: "google",
              email: "research@example.com",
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
              if (clipboardFailure) throw { code: "Clipboard" };
              return {
                previewId: "fixture-preview",
                valid: 2,
                duplicates: 0,
                emails: ["alice@example.com", "bob@example.com"],
                errors: [{ line: 3, message: "需要四段格式" }],
              };
            }
            if (command === "commit_import") {
              records = ["alice", "bob"].map((name) => ({
                id: name,
                provider: "google",
                email: `${name}@example.com`,
                recoveryEmail: "backup@example.com",
                group: args.group,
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

test("dashboard and authenticator fit the desktop and use the warm reference palette", async ({
  page,
}) => {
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
