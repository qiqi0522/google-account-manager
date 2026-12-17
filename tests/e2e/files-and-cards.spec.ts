import { expect, type Page, test } from "@playwright/test";
import { installNativeEvents } from "./native-events";
import { choose } from "./select";

async function setup(page: Page) {
  await installNativeEvents(page);
  await page.addInitScript(() => {
    const calls: { command: string; args: Record<string, unknown> }[] = [];
    let cancelled = false;
    let failed = false;
    let pending = false;
    let previewId = "";
    let records = Array.from({ length: 15 }, (_, i) => ({
      id: `demo-${i}`,
      provider: "google",
      email: `user${i}@example.com`,
      recoveryEmail: "",
      group: i < 14 ? "工作" : "个人",
      extraGroups: i < 14 ? ["协作", "内容组"] : ["协作"],
      status: "active",
      notes: "",
      favorite: false,
      hasTotp: false,
      updatedAt: 100,
    }));
    Object.defineProperty(window, "__fileCalls", { value: calls });
    Object.defineProperty(window, "__cancelFile", {
      value: () => {
        cancelled = true;
      },
    });
    Object.defineProperty(window, "__failFile", {
      value: () => {
        failed = true;
      },
    });
    Object.defineProperty(window, "__TAURI_INTERNALS__", {
      value: {
        transformCallback: window.__testNativeEvents.transformCallback,
        invoke: async (command: string, args: Record<string, unknown> = {}) => {
          calls.push({ command, args });
          if (command.startsWith("plugin:event|"))
            return window.__testNativeEvents.command(command, args);
          if (command === "get_status") return { databasePath: "C:\\Demo\\accounts.db" };
          if (command === "list_accounts") return records;
          if (command === "detect_clipboard") return null;
          if (command === "preview_file") {
            pending = false;
            if (cancelled) {
              cancelled = false;
              return null;
            }
            if (failed) {
              failed = false;
              throw { code: "Validation", message: "表头必须包含邮箱和密码两列" };
            }
            pending = true;
            previewId = "file-snapshot";
            return {
              previewId,
              sourceName: "虚构账号.xlsx",
              valid: 1,
              duplicates: 0,
              emails: ["imported@example.com"],
              errors: [],
            };
          }
          if (command === "cancel_import") {
            pending = false;
            return null;
          }
          if (command === "commit_import") {
            if (!pending || args.previewId !== previewId)
              throw { code: "Validation", message: "预览失效" };
            records = [
              ...records,
              { ...records[0], id: "imported", email: "imported@example.com" },
            ];
            pending = false;
            return { added: 1, updated: 0, skipped: 0 };
          }
          if (command === "preview_package") {
            pending = false;
            if (args.passphrase !== "correct horse battery")
              throw { code: "Validation", message: "口令错误，或迁移包已损坏" };
            pending = true;
            previewId = "package-snapshot";
            return {
              previewId,
              sourceName: "迁移.gamx",
              valid: 1,
              duplicates: 0,
              emails: ["imported@example.com"],
              errors: [],
            };
          }
          if (command === "export_package")
            return { path: "C:\\Demo\\google-accounts.gamx", count: records.length };
          if (command === "export_file") {
            if (cancelled) {
              cancelled = false;
              return null;
            }
            return {
              path: `C:\\Demo\\accounts.${args.format}`,
              count: args.ids ? (args.ids as string[]).length : records.length,
            };
          }
          return null;
        },
      },
    });
  });
  await page.goto("/");
  await expect(page.getByTestId("account-grid")).toBeVisible();
}

test("cards are default, list is optional and persistent, and actions stay in the details", async ({
  page,
}) => {
  await setup(page);
  await expect(page.getByTestId("account-grid").locator("article")).toHaveCount(12);
  await expect(page.getByTestId("account-grid").getByRole("button", { name: /复制/ })).toHaveCount(
    0,
  );
  await expect(
    page.getByTestId("account-grid").getByRole("button", { name: /^删除 / }),
  ).toHaveCount(12);
  await page.getByRole("button", { name: "查看账号 user0@example.com", exact: true }).click();
  await expect(page.getByRole("button", { name: "复制备用邮箱" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "复制动态验证码" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "复制完整账号", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "删除账号", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "列表", exact: true }).click();
  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.getByRole("table").getByRole("button", { name: /复制|删除/ })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("table")).toBeVisible();
  await page.getByRole("button", { name: "卡片", exact: true }).click();
  await expect(page.getByTestId("account-grid")).toBeVisible();
  await choose(page, "筛选分组", "个人");
  await expect(page.getByTestId("account-grid").locator("article")).toHaveCount(1);
});

test("file import previews before saving; export scope includes every filtered page", async ({
  page,
}) => {
  await setup(page);
  const calls = () =>
    page.evaluate(
      () =>
        (window as unknown as { __fileCalls: { command: string; args: Record<string, unknown> }[] })
          .__fileCalls,
    );
  await page.getByRole("button", { name: "导入文件", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("虚构账号.xlsx");
  expect((await calls()).filter((call) => call.command === "commit_import")).toHaveLength(0);
  await page.getByRole("button", { name: "确认导入 1 条", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("新增 1");
  expect((await calls()).find((call) => call.command === "commit_import")?.args.previewId).toBe(
    "file-snapshot",
  );
  await page.getByRole("button", { name: "导入文件", exact: true }).click();
  await page.evaluate(() => (window as unknown as { __failFile: () => void }).__failFile());
  await page.getByRole("button", { name: "选择 Excel / CSV", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("表头");
  await expect(page.getByRole("button", { name: "确认导入", exact: true })).toBeDisabled();
  await page.evaluate(() => (window as unknown as { __cancelFile: () => void }).__cancelFile());
  await page.getByRole("button", { name: "选择 Excel / CSV", exact: true }).click();
  await expect(page.getByRole("button", { name: "确认导入", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await choose(page, "筛选分组", "工作");
  await page.getByRole("button", { name: "导出", exact: true }).click();
  await choose(page, "导出范围", /^当前筛选结果/);
  await choose(page, "文件格式", "CSV 表格 (.csv)");
  await expect(page.getByRole("dialog")).toContainText("明文密码和 2FA 密钥");
  await page.screenshot({ path: "docs/screenshots/export.png" });
  await page.getByRole("button", { name: "选择位置并导出 15 个账号", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("已导出 15");
  const exported = (await calls()).find((call) => call.command === "export_file");
  expect(exported?.args.format).toBe("csv");
  expect(exported?.args.ids).toHaveLength(15);
  await page.getByRole("button", { name: "导出", exact: true }).click();
  await page.evaluate(() => (window as unknown as { __cancelFile: () => void }).__cancelFile());
  await page.getByRole("button", { name: "选择位置并导出 16 个账号", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "选择位置并导出 16 个账号", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await calls()).filter((call) => call.command === "export_file").at(-1)?.args).toEqual({
    format: "xlsx",
    ids: null,
  });
});

test("encrypted packages need a confirmed passphrase and import through the same preview", async ({
  page,
}) => {
  await setup(page);
  const calls = () =>
    page.evaluate(
      () =>
        (window as unknown as { __fileCalls: { command: string; args: Record<string, unknown> }[] })
          .__fileCalls,
    );
  await page.getByRole("button", { name: "导出", exact: true }).click();
  await choose(page, "文件格式", "加密迁移包 (.gamx)");
  await expect(page.getByRole("dialog")).toContainText("忘记口令就无法解开迁移包");
  const exportButton = page.getByRole("button", { name: "选择位置并导出 15 个账号", exact: true });
  await expect(exportButton).toBeDisabled();
  await page.getByLabel("迁移包口令").fill("short");
  await page.getByLabel("再次输入口令").fill("short");
  await expect(exportButton).toBeDisabled();
  await page.getByLabel("迁移包口令").fill("correct horse battery");
  await page.getByLabel("再次输入口令").fill("correct horse batterx");
  await expect(page.getByRole("dialog")).toContainText("两次输入的口令不一致");
  await expect(exportButton).toBeDisabled();
  await page.getByLabel("再次输入口令").fill("correct horse battery");
  await exportButton.click();
  await expect(page.getByRole("status")).toContainText("已导出 15");
  const exported = (await calls()).filter((call) => call.command.startsWith("export_"));
  expect(exported).toEqual([
    { command: "export_package", args: { ids: null, passphrase: "correct horse battery" } },
  ]);

  await page.getByRole("button", { name: "剪贴板导入", exact: true }).click();
  await page.getByRole("button", { name: "加密迁移包", exact: true }).click();
  await page.getByLabel("迁移包口令").fill("wrong passphrase");
  await page.getByRole("button", { name: "选择迁移包并解密", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("口令错误");
  await expect(page.getByLabel("迁移包口令")).toHaveValue("");
  await expect(page.getByRole("button", { name: "确认导入", exact: true })).toBeDisabled();
  await page.getByLabel("迁移包口令").fill("correct horse battery");
  await page.getByRole("button", { name: "选择迁移包并解密", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("迁移.gamx");
  expect((await calls()).filter((call) => call.command === "commit_import")).toHaveLength(0);
  await page.getByRole("button", { name: "确认导入 1 条", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("新增 1");
  expect((await calls()).find((call) => call.command === "commit_import")?.args.previewId).toBe(
    "package-snapshot",
  );
});

test("通过附加分组导出全部页，每个账号只导出一次", async ({ page }) => {
  await setup(page);
  await choose(page, "筛选分组", "内容组");
  await page.getByRole("button", { name: "导出", exact: true }).click();
  await choose(page, "导出范围", /^当前筛选结果/);
  await page.getByRole("button", { name: "选择位置并导出 14 个账号", exact: true }).click();
  const ids = await page.evaluate(
    () =>
      (
        window as unknown as {
          __fileCalls: { command: string; args: { ids: string[] } }[];
        }
      ).__fileCalls.find((call) => call.command === "export_file")?.args.ids,
  );
  expect(ids).toHaveLength(14);
  expect(new Set(ids).size).toBe(14);
  expect(ids).not.toContain("demo-14");
});
