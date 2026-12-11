import { expect, test } from "@playwright/test";
import type { ImportPreview } from "../../src/types";
import { installNativeEvents } from "./native-events";

test("copying accounts automatically previews and only confirmation saves that snapshot", async ({
  page,
}) => {
  await installNativeEvents(page);
  await page.addInitScript(() => {
    let candidate: {
      previewId: string;
      valid: number;
      duplicates: number;
      emails: string[];
      errors: [];
    } | null = null;
    let pending: ImportPreview | null = null;
    let saved: string[] = [];
    const prompted = new Set<string>();
    Object.defineProperty(window, "__copyAccountFixture", {
      value: (email: string) => {
        if (!prompted.has(email))
          candidate = { previewId: email, valid: 1, duplicates: 0, emails: [email], errors: [] };
        window.__testNativeEvents.emit("clipboard-changed");
      },
    });
    Object.defineProperty(window, "__TAURI_INTERNALS__", {
      value: {
        transformCallback: window.__testNativeEvents.transformCallback,
        invoke: async (command: string, args: Record<string, unknown> = {}) => {
          if (command.startsWith("plugin:event|"))
            return window.__testNativeEvents.command(command, args);
          if (command === "get_status")
            return { needsMigration: false, databasePath: "C:\\Demo\\accounts.db" };
          if (command === "list_accounts")
            return saved.map((email) => ({
              id: email,
              provider: "google",
              email,
              password: "",
              recoveryEmail: "",
              group: "",
              status: "active",
              notes: "",
              favorite: false,
              hasTotp: false,
              updatedAt: 100,
            }));
          if (command === "detect_clipboard") {
            if (pending || !candidate) return null;
            pending = candidate;
            candidate = null;
            prompted.add(pending.emails[0]);
            return pending;
          }
          if (command === "cancel_import") {
            if (!args.previewId || pending?.previewId === args.previewId) pending = null;
            return null;
          }
          if (command === "commit_import") {
            if (!pending || args.previewId !== pending.previewId)
              throw { code: "Validation", message: "预览已失效" };
            saved = [...saved, ...pending.emails];
            pending = null;
            return { added: 1, updated: 0, skipped: 0 };
          }
          return null;
        },
      },
    });
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "我的账号" })).toBeVisible();
  const copy = (email: string) =>
    page.evaluate((value) => {
      (window as unknown as { __copyAccountFixture: (email: string) => void }).__copyAccountFixture(
        value,
      );
    }, email);
  await copy("first@example.com");
  await expect(page.getByRole("dialog")).toContainText("first@example.com");
  await expect(page.getByTestId("account-grid")).toHaveCount(0);
  await copy("second@example.com");
  await expect(page.getByRole("dialog")).not.toContainText("second@example.com");
  await page.getByRole("button", { name: "确认导入 1 条" }).click();
  await expect(page.getByTestId("account-grid")).toContainText("first@example.com");
  await expect(page.getByRole("dialog")).toContainText("second@example.com");
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await copy("second@example.com");
  await page.clock.install();
  await page.clock.fastForward(3000);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByTestId("account-grid")).not.toContainText("second@example.com");
  await page.getByRole("button", { name: "添加账号", exact: true }).click();
  await copy("third@example.com");
  await expect(page.getByRole("dialog")).toContainText("添加 Google 账号");
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("third@example.com");
});
