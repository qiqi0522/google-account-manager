import { expect, test } from "@playwright/test";
import { installNativeEvents } from "./native-events";

test("cards select details, where login copy actions are available without duplicates", async ({
  page,
}) => {
  await installNativeEvents(page);
  await page.addInitScript(() => {
    const account = {
      id: "login-demo",
      provider: "google",
      email: "alice@example.com",
      recoveryEmail: "backup@example.com",
      group: "",
      status: "active",
      notes: "",
      favorite: false,
      hasTotp: true,
      updatedAt: 100,
    };
    const copied: string[] = [];
    Object.defineProperty(window, "__copiedLoginValues", { value: copied });
    Object.defineProperty(window, "__TAURI_INTERNALS__", {
      value: {
        transformCallback: window.__testNativeEvents.transformCallback,
        invoke: async (command: string, args: Record<string, unknown> = {}) => {
          if (command.startsWith("plugin:event|"))
            return window.__testNativeEvents.command(command, args);
          if (command === "get_status")
            return { needsMigration: false, databasePath: "C:\\Demo\\accounts.db" };
          if (command === "list_accounts") return [account];
          if (command === "detect_clipboard") return null;
          if (command === "get_codes") return [{ id: account.id, code: "005924", remaining: 20 }];
          if (command === "copy_field") {
            const values: Record<string, string> = {
              email: account.email,
              password: "fictional-login-password",
              recovery: account.recoveryEmail,
              totp: "005924",
              credentials: "alice@example.com\tfictional-login-password",
              record:
                "alice@example.com----fictional-login-password----backup@example.com----JBSWY3DPEHPK3PXP",
            };
            copied.push(values[String(args.field)]);
            return null;
          }
          return null;
        },
      },
    });
  });
  await page.goto("/");
  const grid = page.getByTestId("account-grid");
  // 复制只在右侧详情里；卡片上只有收藏和删除（删除会先弹确认）。
  await expect(grid.getByRole("button", { name: /复制/ })).toHaveCount(0);
  await page.getByRole("button", { name: "查看账号 alice@example.com", exact: true }).click();
  const row = page.getByRole("region", { name: "登录快捷复制" });
  await row.getByRole("button", { name: "复制账号 alice@example.com", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("账号已复制");
  await row.getByRole("button", { name: "复制密码 alice@example.com", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("密码已复制");
  const readCopies = () =>
    page.evaluate(
      () => (window as unknown as { __copiedLoginValues: string[] }).__copiedLoginValues,
    );
  expect(await readCopies()).toEqual(["alice@example.com", "fictional-login-password"]);
  await expect(page.locator("body")).not.toContainText("fictional-login-password");
  await row.getByRole("button", { name: "更多复制 alice@example.com", exact: true }).click();
  await expect(row.locator(".copy-options")).toBeInViewport({ ratio: 1 });
  await row.getByRole("button", { name: "复制备用邮箱", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("备用邮箱已复制");
  await row.getByRole("button", { name: "更多复制 alice@example.com", exact: true }).click();
  await page.getByRole("button", { name: "复制验证码", exact: true }).click();
  expect((await readCopies()).at(-1)).toBe("005924");
  await row.getByRole("button", { name: "更多复制 alice@example.com", exact: true }).click();
  await page.getByRole("button", { name: "复制完整账号", exact: true }).click();
  expect((await readCopies()).at(-1)).toContain("----fictional-login-password----");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
