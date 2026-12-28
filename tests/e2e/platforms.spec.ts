import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import type { AccountInput, AccountSummary } from "../../src/types";
import { installNativeEvents } from "./native-events";

const { platforms }: { platforms: { id: string }[] } = JSON.parse(
  readFileSync(new URL("../../shared/platforms.json", import.meta.url), "utf8"),
);

async function setupPlatforms(page: Page): Promise<void> {
  await installNativeEvents(page);
  await page.addInitScript(() => {
    const summary = (input: AccountInput, id: string): AccountSummary => ({
      id,
      provider: input.provider,
      email: input.email,
      recoveryEmail: input.recoveryEmail,
      group: input.group,
      extraGroups: input.extraGroups,
      status: input.status,
      notes: input.notes,
      favorite: input.favorite,
      hasTotp: Boolean(input.totpSecret),
      updatedAt: 100,
    });
    const base: AccountInput = {
      provider: "google",
      email: "shared@gmail.com",
      password: "fictional-password",
      recoveryEmail: "",
      totpSecret: "",
      group: "",
      status: "active",
      notes: "",
      favorite: false,
    };
    const records = [summary(base, "mail"), summary({ ...base, provider: "github" }, "github")];
    Object.defineProperty(window, "__TAURI_INTERNALS__", {
      value: {
        transformCallback: window.__testNativeEvents.transformCallback,
        invoke: async (command: string, args: Record<string, unknown> = {}) => {
          if (command.startsWith("plugin:event|"))
            return window.__testNativeEvents.command(command, args);
          if (command === "get_status") return { databasePath: "C:\\Demo\\accounts.db" };
          if (command === "list_accounts") return records.map((record) => ({ ...record }));
          if (command === "detect_clipboard") return null;
          if (command === "save_account") {
            const id = `new-${records.length}`;
            records.push(summary(args.account as AccountInput, id));
            return id;
          }
          if (command === "preview_file")
            return {
              previewId: "websites",
              sourceName: "demo.csv",
              valid: 2,
              duplicates: 0,
              emails: ["shared@gmail.com", "shared@gmail.com"],
              providers: ["github", "chatgpt"],
              errors: [],
            };
          return null;
        },
      },
    });
  });
  await page.goto("/");
  await expect(page.getByTestId("account-grid")).toBeVisible();
}

test("平台图标全部本地加载，常用平台顺序固定，窄窗口仍可筛选", async ({ page }, info) => {
  const external: string[] = [];
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") {
      external.push(url.href);
      return route.abort();
    }
    return route.continue();
  });
  await setupPlatforms(page);
  const rail = page.getByRole("navigation", { name: "账号分类" });
  await expect(rail.getByRole("button")).toHaveCount(platforms.length + 1);
  await expect(rail.locator("img.platform-logo")).toHaveCount(platforms.length - 1);
  await expect
    .poll(() =>
      rail
        .locator("img")
        .evaluateAll((images) =>
          images.every(
            (image) =>
              image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0,
          ),
        ),
    )
    .toBe(true);
  const labels = await rail
    .getByRole("button")
    .evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label")));
  expect(labels.slice(1, 4)).toEqual(["Google，1 个账号", "Microsoft，0 个账号", "微信，0 个账号"]);
  expect(external).toEqual([]);
  for (const platform of ["douyin", "tiktok", "instagram", "alipay", "taobao"]) {
    await expect(rail.locator(`img[data-platform="${platform}"]`)).toHaveCSS(
      "border-radius",
      "50%",
    );
  }
  await expect(rail.locator('img[data-platform="microsoft"]')).toHaveCSS("border-radius", "0px");
  await page.setViewportSize({ width: 1080, height: 720 });
  await rail.getByRole("button", { name: "GitHub，1 个账号", exact: true }).click();
  await expect(page.getByTestId("account-grid").locator("article")).toHaveCount(1);
  await expect(page.getByTestId("account-grid")).toContainText("GitHub");
  await rail.getByRole("button", { name: "全部，2 个账号", exact: true }).click();
  await page.setViewportSize({ width: 1360, height: 880 });
  await page.screenshot({ path: info.outputPath("平台品牌图标.png"), fullPage: true });
});

test("从网站分类添加时预选平台，允许用户名和跨平台相同邮箱", async ({ page }) => {
  await setupPlatforms(page);
  const rail = page.getByRole("navigation", { name: "账号分类" });
  await rail.getByRole("button", { name: "微信，0 个账号", exact: true }).click();
  await page.getByRole("button", { name: "添加账号", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "账号平台" })).toHaveText("微信");
  await page.getByLabel("登录账号", { exact: true }).fill("Demo_User");
  await page.getByLabel("登录密码", { exact: true }).fill("fictional-password");
  await page.getByRole("button", { name: "保存账号", exact: true }).click();
  await expect(page.getByTestId("account-grid")).toContainText("Demo_User");
  await expect(rail.getByRole("button", { name: "微信，1 个账号", exact: true })).toBeVisible();
  await rail.getByRole("button", { name: "ChatGPT，0 个账号", exact: true }).click();
  await page.getByRole("button", { name: "添加账号", exact: true }).click();
  await page.getByLabel("登录账号", { exact: true }).fill("shared@gmail.com");
  await page.getByLabel("登录密码", { exact: true }).fill("fictional-password");
  await page.getByRole("button", { name: "保存账号", exact: true }).click();
  await expect(rail.getByRole("button", { name: "ChatGPT，1 个账号", exact: true })).toBeVisible();
  await rail.getByRole("button", { name: "全部，4 个账号", exact: true }).click();
  await expect(page.getByTestId("account-grid").locator("article")).toHaveCount(4);
});

test("从 Muse AI 添加同邮箱账号后，可通过网站别名精确找到这条记录", async ({ page }) => {
  await setupPlatforms(page);
  const rail = page.getByRole("navigation", { name: "账号分类" });
  await rail.getByRole("button", { name: "Muse AI，0 个账号", exact: true }).click();
  await page.getByRole("button", { name: "添加账号", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "账号平台" })).toHaveText("Muse AI");
  await page.getByLabel("登录账号", { exact: true }).fill("shared@gmail.com");
  await page.getByLabel("登录密码", { exact: true }).fill("fictional-password");
  await page.getByLabel("分组", { exact: true }).fill("创作，团队");
  await page.getByRole("button", { name: "保存账号", exact: true }).click();

  await expect(rail.getByRole("button", { name: "Muse AI，1 个账号", exact: true })).toBeVisible();
  await rail.getByRole("button", { name: "全部，3 个账号", exact: true }).click();
  const cards = page.getByTestId("account-grid").locator("article");
  await expect(cards).toHaveCount(3);
  await page.getByLabel("搜索账号", { exact: true }).fill("muse.ai");
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("Muse AI");
  await expect(cards).toContainText("创作 · 团队");
  await expect(cards.locator('img[data-platform="muse"]')).toBeVisible();
});

test("导入预览保留不同网站使用的同一登录邮箱及品牌图标", async ({ page }) => {
  await setupPlatforms(page);
  await page.getByRole("button", { name: "导入文件", exact: true }).click();
  const rows = page.locator(".preview-list > div");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("GitHub");
  await expect(rows.nth(1)).toContainText("ChatGPT");
  await expect(page.getByRole("dialog").locator("img.platform-logo")).toHaveCount(2);
});

test("侧边栏按可见图案统一尺寸和中心，数量角标保持可用", async ({ page }, info) => {
  await setupPlatforms(page);
  const rail = page.getByRole("navigation", { name: "账号分类" });
  const measurements = await rail.evaluate(async (navigation) => {
    const ids = ["apple", "chatgpt", "muse", "paypal", "zoho", "sohu", "baidu"];
    return Promise.all(
      ids.map(async (id) => {
        const image = navigation.querySelector<HTMLImageElement>(`img[data-platform="${id}"]`);
        if (!image?.parentElement) throw new Error(`没有找到平台图标：${id}`);
        await image.decode();
        const frame = image.parentElement.getBoundingClientRect();
        const rect = image.getBoundingClientRect();
        const density = 4;
        const canvas = document.createElement("canvas");
        canvas.width = frame.width * density;
        canvas.height = frame.height * density;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("无法测量图标的可见区域");
        context.fillStyle = "white";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(
          image,
          (rect.left - frame.left) * density,
          (rect.top - frame.top) * density,
          rect.width * density,
          rect.height * density,
        );
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
        let left = canvas.width,
          top = canvas.height,
          right = 0,
          bottom = 0;
        for (let y = 0; y < canvas.height; y++)
          for (let x = 0; x < canvas.width; x++) {
            const offset = (y * canvas.width + x) * 4;
            if (Math.min(pixels[offset], pixels[offset + 1], pixels[offset + 2]) >= 192) continue;
            left = Math.min(left, x);
            top = Math.min(top, y);
            right = Math.max(right, x + 1);
            bottom = Math.max(bottom, y + 1);
          }
        return {
          id,
          frame: frame.width,
          extent: Math.max(right - left, bottom - top) / density,
          centerX: (left + right) / density / 2,
          centerY: (top + bottom) / density / 2,
        };
      }),
    );
  });
  for (const measurement of measurements) {
    expect(measurement.frame, measurement.id).toBe(30);
    expect(measurement.extent, measurement.id).toBeGreaterThanOrEqual(26);
    expect(measurement.extent, measurement.id).toBeLessThanOrEqual(29.5);
    expect(Math.abs(measurement.centerX - 15), measurement.id).toBeLessThanOrEqual(1.25);
    expect(Math.abs(measurement.centerY - 15), measurement.id).toBeLessThanOrEqual(1.25);
  }
  await expect(rail.locator(".rail-count")).toHaveCount(platforms.length + 1);
  await page.evaluate(() => {
    const navigation = document.querySelector(".rail");
    if (!navigation) return;
    const panel = document.createElement("section");
    panel.setAttribute("aria-label", "侧边栏图标校准预览");
    panel.style.cssText =
      "position:fixed;inset:0;z-index:9999;overflow:auto;background:#f3f5f9;padding:28px 36px";
    panel.innerHTML =
      '<h1 style="font-size:24px;margin:0 0 10px">侧边栏图标 · 视觉大小与留白校准</h1><p style="margin:0 0 22px;color:#787e88">统一 42px 外圈与 30px 内框，按品牌图案校正缩放和中心</p>';
    const grid = document.createElement("div");
    grid.style.cssText = "display:grid;grid-template-columns:repeat(8,1fr);gap:12px";
    for (const item of navigation.querySelectorAll(".rail-item")) {
      const cell = document.createElement("div");
      cell.style.cssText =
        "display:grid;place-items:center;background:white;border:1px solid #e5e8ef;border-radius:16px;padding:12px 0";
      cell.append(item.cloneNode(true));
      grid.append(cell);
    }
    panel.append(grid);
    document.body.append(panel);
  });
  await page.screenshot({ path: info.outputPath("侧边栏图标视觉校准.png"), fullPage: true });
});
