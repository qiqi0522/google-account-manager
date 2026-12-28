import { expect, test } from "@playwright/test";
import { installNativeEvents } from "./native-events";

test("starts in the workspace without password or lock controls", async ({ page }) => {
  await installNativeEvents(page);
  await page.addInitScript(() => {
    Object.defineProperty(window, "__TAURI_INTERNALS__", {
      value: {
        transformCallback: window.__testNativeEvents.transformCallback,
        invoke: async (command: string, args: Record<string, unknown> = {}) => {
          if (command.startsWith("plugin:event|"))
            return window.__testNativeEvents.command(command, args);
          if (command === "detect_clipboard") return null;
          if (command === "get_status")
            return {
              initialized: true,
              locked: false,
              needsMigration: false,
              databasePath: "C:\\Users\\Demo\\accounts.db",
            };
          if (command === "list_accounts") return [];
          throw new Error(`Unexpected command: ${command}`);
        },
      },
    });
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "我的账号" })).toBeVisible();
  await page.clock.install();
  await page.clock.fastForward(6 * 60 * 1000);
  await expect(page.getByRole("heading", { name: "我的账号" })).toBeVisible();
  await expect(page.getByLabel("主密码", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /锁定保险库/ })).toHaveCount(0);
  await page.keyboard.press("Control+l");
  await expect(page.getByRole("heading", { name: "我的账号" })).toBeVisible();
  await page.getByRole("button", { name: /设置与备份/ }).click();
  await expect(page.getByRole("button", { name: "立即锁定" })).toHaveCount(0);
  await expect(page.getByText("主密码解锁", { exact: false })).toHaveCount(0);
});
