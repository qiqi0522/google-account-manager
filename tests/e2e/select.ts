import type { Page } from "@playwright/test";

/** 操作主题下拉框：点开按钮，再点选项。字符串按完整文字匹配，正则用于“以…开头”这类匹配。 */
export async function choose(page: Page, label: string, option: string | RegExp) {
  await page.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: option, exact: typeof option === "string" }).click();
}
