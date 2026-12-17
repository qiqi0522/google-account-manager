import { expect, type Page, test } from "@playwright/test";
import { installNativeEvents } from "./native-events";

/** 30 秒周期的起点（Unix 秒能被 30 整除），时钟从这里往前 5 秒开始走。 */
const PERIOD_START = 1_796_961_600_000;

async function setup(page: Page) {
  await installNativeEvents(page);
  await page.addInitScript(() => {
    const calls: string[] = [];
    Object.defineProperty(window, "__codeCalls", { value: calls });
    Object.defineProperty(window, "__TAURI_INTERNALS__", {
      value: {
        transformCallback: window.__testNativeEvents.transformCallback,
        invoke: async (command: string, args: Record<string, unknown> = {}) => {
          if (command.startsWith("plugin:event|"))
            return window.__testNativeEvents.command(command, args);
          if (command === "get_status") return { databasePath: "C:\\Demo\\accounts.db" };
          if (command === "detect_clipboard") return null;
          if (command === "list_accounts")
            return [
              {
                id: "a",
                provider: "google",
                email: "alice@example.com",
                recoveryEmail: "",
                group: "工作",
                status: "active",
                notes: "",
                favorite: false,
                hasTotp: true,
                updatedAt: 100,
              },
            ];
          if (command === "get_codes") {
            calls.push("get_codes");
            // 按页面里的（可控）时间计算，与 Rust 的 30 秒周期规则一致。
            const seconds = Math.floor(Date.now() / 1000);
            const period = Math.floor(seconds / 30);
            return (args.ids as string[]).map((id) => ({
              id,
              code: String(100000 + (period % 900000)),
              remaining: 30 - (seconds % 30),
            }));
          }
          return null;
        },
      },
    });
  });
}

const codeCalls = (page: Page) =>
  page.evaluate(() => (window as unknown as { __codeCalls: string[] }).__codeCalls.length);

test("codes count down locally and are fetched again only when they expire", async ({ page }) => {
  await page.clock.install({ time: PERIOD_START - 5_000 });
  await setup(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "我的账号" })).toBeVisible();
  await page.clock.pauseAt(PERIOD_START + 1_000);
  expect(await codeCalls(page)).toBe(0);

  await page.getByRole("button", { name: "查看账号 alice@example.com", exact: true }).click();
  const ring = page.locator(".totp-ring text");
  await expect(ring).toHaveText("29");
  const firstCode = await page.getByRole("button", { name: "复制动态验证码" }).textContent();
  expect(await codeCalls(page)).toBe(1);

  await page.clock.runFor(25_000);
  await expect(ring).toHaveText("4");
  expect(await codeCalls(page)).toBe(1);

  await page.clock.runFor(5_000);
  await expect(ring).toHaveText("29");
  expect(await codeCalls(page)).toBe(2);
  await expect(page.getByRole("button", { name: "复制动态验证码" })).not.toHaveText(
    firstCode ?? "",
  );
});

test("Ctrl+F, Ctrl+N and Escape drive search, adding and the detail panel", async ({ page }) => {
  await setup(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "我的账号" })).toBeVisible();
  const search = page.getByLabel("搜索账号");

  await page.keyboard.press("Control+f");
  await expect(search).toBeFocused();
  await page.keyboard.type("nobody");
  await expect(page.getByText("没有找到匹配的账号")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue("");

  await page.getByRole("button", { name: "查看账号 alice@example.com", exact: true }).click();
  await expect(page.getByRole("button", { name: "复制完整账号", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("选择一个账号")).toBeVisible();

  await page.keyboard.press("Control+n");
  await expect(page.getByRole("dialog")).toContainText("添加账号");
  // 弹窗打开时 Ctrl+F 不应把焦点抢回后面的搜索框。
  await page.keyboard.press("Control+f");
  await expect(search).not.toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
