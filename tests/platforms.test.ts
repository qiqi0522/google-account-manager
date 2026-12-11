import { describe, expect, it } from "vitest";
import { filterAccounts, platformCatalogue } from "../src/helpers";
import { platformLogo } from "../src/platform-icons";
import { detectPlatform, isWebsitePlatform, PLATFORMS, platformIdentity } from "../src/platforms";
import type { AccountSummary } from "../src/types";

function account(id: string, provider: string): AccountSummary {
  return {
    id,
    provider,
    email: "demo@example.com",
    recoveryEmail: "",
    group: "",
    status: "active",
    notes: "",
    favorite: false,
    hasTotp: false,
    updatedAt: 0,
  };
}

describe("常用平台目录", () => {
  it("国内外大型平台靠前，分类顺序不随本地账号数量改变", () => {
    const empty = platformCatalogue([]);
    const populated = platformCatalogue([account("a", "gmx"), account("b", "gmx")]);
    expect(empty.map((p) => p.id)).toEqual(populated.map((p) => p.id));
    expect(empty.slice(0, 3).map((p) => p.id)).toEqual(["google", "microsoft", "wechat"]);
    expect(empty.findIndex((p) => p.id === "facebook")).toBeLessThan(
      empty.findIndex((p) => p.id === "aol"),
    );
    expect(populated.find((p) => p.id === "gmx")?.count).toBe(2);
    expect(empty.at(-1)?.id).toBe("other");
  });

  it("所有具名品牌都有本地资源，其他及未知平台使用通用图标", () => {
    for (const platform of PLATFORMS.filter((p) => p.id !== "other")) {
      const logo = platformLogo(platform.id);
      expect(logo, platform.name).toBeTruthy();
      expect(logo).not.toMatch(/^https?:/);
    }
    expect(platformLogo("other")).toBeUndefined();
    expect(platformLogo("__proto__")).toBeUndefined();
  });

  it("网站平台明确选择，邮箱域名继续只识别邮箱服务商", () => {
    expect(isWebsitePlatform("chatgpt")).toBe(true);
    expect(isWebsitePlatform("github")).toBe(true);
    expect(isWebsitePlatform("wechat")).toBe(true);
    expect(isWebsitePlatform("qq")).toBe(false);
    expect(detectPlatform("member@gmail.com")).toBe("google");
    expect(detectPlatform("member@github.com")).toBe("other");
  });

  it("同一邮箱用于不同网站时身份不同，邮箱平台保留旧身份", () => {
    const login = "demo@example.com";
    expect(platformIdentity("github", login)).not.toBe(platformIdentity("chatgpt", login));
    expect(platformIdentity("github", login)).not.toBe(platformIdentity("google", login));
    expect(platformIdentity("google", login)).toBe(login);
  });

  it("未知平台合并进其他分类后仍能筛选", () => {
    const accounts = [account("a", "future-platform")];
    expect(platformCatalogue(accounts).at(-1)?.count).toBe(1);
    expect(filterAccounts(accounts, "accounts", { platform: "other" })).toHaveLength(1);
  });
});
