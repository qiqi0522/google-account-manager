import { describe, expect, it } from "vitest";
import { moveIndex } from "../src/components/Select";
import {
  codesNeedRefresh,
  countByStatus,
  displayCode,
  errorMessage,
  filterAccounts,
  groupNames,
  idsNeedingCodes,
  paginate,
  platformCounts,
  remainingSeconds,
  sortAccounts,
} from "../src/helpers";
import { shortcutFor } from "../src/hooks/useShortcuts";
import { detectPlatform, PLATFORM_EXAMPLES, platformOf } from "../src/platforms";
import type { AccountSummary } from "../src/types";

const accounts: AccountSummary[] = [
  {
    id: "a",
    provider: "google",
    email: "alice@example.com",
    recoveryEmail: "backup@example.com",
    group: "工作",
    status: "active",
    notes: "team",
    favorite: true,
    hasTotp: true,
    updatedAt: 100,
  },
  {
    id: "b",
    provider: "google",
    email: "bob@example.com",
    recoveryEmail: "",
    group: "个人",
    status: "attention",
    notes: "",
    favorite: false,
    hasTotp: false,
    updatedAt: 200,
  },
];

describe("account filtering", () => {
  it("combines view, case-insensitive search and group constraints", () => {
    expect(
      filterAccounts(accounts, "favorites", { query: " ALICE ", group: "工作" }).map(
        (item) => item.id,
      ),
    ).toEqual(["a"]);
    expect(filterAccounts(accounts, "authenticator").map((item) => item.id)).toEqual(["a"]);
    expect(filterAccounts(accounts, "accounts", { query: "backup" }).length).toBe(1);
    expect(filterAccounts(accounts, "accounts", { query: "alice", group: "个人" })).toEqual([]);
    expect(filterAccounts(accounts, "accounts").length).toBe(2);
  });
  it("按任意所属分组精确筛选，搜索附加分组，区分未分组和同名分组", () => {
    const multi = { ...accounts[0], extraGroups: ["个人", "Project A", "未分组"] };
    const none = { ...accounts[1], group: "" };
    const items = [multi, none];
    expect(groupNames(items)).toEqual(["Project A", "个人", "工作", "未分组"]);
    for (const group of ["工作", "个人", "Project A", "未分组"]) {
      expect(
        filterAccounts(items, "favorites", {
          group,
          query: "project",
          platform: "google",
          status: "active",
        }),
      ).toEqual([multi]);
    }
    expect(filterAccounts(items, "accounts", { group: "Project" })).toEqual([]);
    expect(filterAccounts(items, "accounts", { group: null })).toEqual([none]);
    expect(filterAccounts(items, "accounts", { group: "" })).toEqual(items);
  });
  it("narrows by account status when a status tab is selected", () => {
    expect(
      filterAccounts(accounts, "accounts", { status: "attention" }).map((item) => item.id),
    ).toEqual(["b"]);
    expect(filterAccounts(accounts, "accounts", { status: "disabled" })).toEqual([]);
    expect(filterAccounts(accounts, "accounts", { status: "" }).length).toBe(2);
  });
});

describe("display and error boundaries", () => {
  it("retains leading zeroes in authentication codes", () => {
    expect(displayCode("005924")).toBe("005 924");
    expect(displayCode()).toBe("— — —");
  });
  it("shows safe IPC errors and suppresses arbitrary system strings", () => {
    expect(errorMessage({ code: "LocalProtection" })).toContain("Windows");
    expect(errorMessage({ code: "Validation", message: "格式错误" })).toBe("格式错误");
    expect(errorMessage("private internal stack trace")).not.toContain("private");
  });
});

describe("list derivations", () => {
  it("clamps an out-of-range page back to the last page", () => {
    const items = Array.from({ length: 25 }, (_, index) => index);
    expect(paginate(items, 0, 12).visible).toHaveLength(12);
    expect(paginate(items, 2, 12)).toEqual({ safePage: 2, visible: [24] });
    expect(paginate(items, 9, 12).safePage).toBe(2);
    expect(paginate([], 3, 12)).toEqual({ safePage: 0, visible: [] });
    expect(paginate(items, -1, 12).safePage).toBe(0);
  });

  it("lists distinct non-empty groups in order", () => {
    expect(groupNames([...accounts, { ...accounts[0], id: "c", group: "" }])).toEqual([
      "个人",
      "工作",
    ]);
  });

  it("counts every status plus the total", () => {
    expect(countByStatus(accounts)).toEqual({ "": 2, active: 1, attention: 1, disabled: 0 });
  });

  it("only polls codes for visible authenticator accounts and the open detail", () => {
    const [withCode, withoutCode] = accounts;
    expect(idsNeedingCodes("accounts", accounts, null)).toEqual([]);
    expect(idsNeedingCodes("accounts", accounts, withCode)).toEqual(["a"]);
    expect(idsNeedingCodes("accounts", accounts, withoutCode)).toEqual([]);
    expect(idsNeedingCodes("authenticator", accounts, withCode)).toEqual(["a"]);
  });
});

describe("local TOTP countdown", () => {
  it("rounds the remaining time up and never goes negative", () => {
    expect(remainingSeconds(30_000, 0)).toBe(30);
    expect(remainingSeconds(30_000, 29_001)).toBe(1);
    expect(remainingSeconds(30_000, 30_000)).toBe(0);
    expect(remainingSeconds(30_000, 45_000)).toBe(0);
  });

  it("only asks Rust again for missing or expired codes", () => {
    const fetched = { a: { code: "123456", expiresAt: 30_000 } };
    expect(codesNeedRefresh(fetched, ["a"], 10_000)).toBe(false);
    expect(codesNeedRefresh(fetched, ["a"], 30_000)).toBe(true);
    expect(codesNeedRefresh(fetched, ["a", "b"], 10_000)).toBe(true);
    expect(codesNeedRefresh({}, [], 10_000)).toBe(false);
  });
});

describe("keyboard shortcuts", () => {
  const key = (value: string, ctrl = false) => ({
    key: value,
    ctrlKey: ctrl,
    metaKey: false,
    shiftKey: false,
    altKey: false,
  });
  const context = {
    modalOpen: false,
    busy: false,
    view: "accounts" as const,
    searchHasText: false,
    hasSelection: true,
  };

  it("maps Ctrl+F, Ctrl+N and Escape to their actions", () => {
    expect(shortcutFor(key("f", true), context)).toBe("focusSearch");
    expect(shortcutFor(key("F", true), context)).toBe("focusSearch");
    expect(shortcutFor(key("n", true), context)).toBe("addAccount");
    expect(shortcutFor(key("Escape"), context)).toBe("closeDetail");
    expect(shortcutFor(key("Escape"), { ...context, searchHasText: true })).toBe("clearSearch");
    expect(shortcutFor(key("f"), context)).toBeNull();
  });

  it("stays out of the way of dialogs, IME input and unsupported pages", () => {
    expect(shortcutFor(key("n", true), { ...context, modalOpen: true })).toBeNull();
    expect(shortcutFor({ ...key("f", true), isComposing: true }, context)).toBeNull();
    expect(shortcutFor(key("f", true), { ...context, view: "settings" })).toBeNull();
    expect(shortcutFor(key("n", true), { ...context, busy: true })).toBeNull();
    expect(shortcutFor(key("Escape"), { ...context, hasSelection: false })).toBeNull();
  });
});

describe("platforms", () => {
  it("detects the same platforms as the Rust rules for every shared example", () => {
    expect(PLATFORM_EXAMPLES.length).toBeGreaterThan(0);
    for (const example of PLATFORM_EXAMPLES) {
      expect(detectPlatform(example.email), example.email).toBe(example.platform);
    }
  });

  it("filters and searches by platform and counts what is present", () => {
    const mixed = [
      { ...accounts[0], provider: "google" },
      { ...accounts[1], provider: "microsoft" },
      { ...accounts[1], id: "c", provider: "microsoft" },
    ];
    expect(filterAccounts(mixed, "accounts", { platform: "microsoft" }).map((a) => a.id)).toEqual([
      "b",
      "c",
    ]);
    expect(filterAccounts(mixed, "accounts", { query: "microsoft" })).toHaveLength(2);
    expect(platformCounts(mixed).map((p) => [p.id, p.count])).toEqual([
      ["microsoft", 2],
      ["google", 1],
    ]);
  });

  it("shows unknown platform ids as other instead of failing", () => {
    expect(platformOf("from-a-newer-version").id).toBe("other");
    expect(platformOf("google").name).toBe("Google");
  });
});

describe("sorting", () => {
  const make = (
    id: string,
    email: string,
    provider: string,
    updatedAt = 0,
    favorite = false,
  ): AccountSummary => ({ ...accounts[0], id, email, provider, updatedAt, favorite });
  const list = [
    make("1", "zoe@corp.cn", "other", 50),
    make("2", "Bob@outlook.com", "microsoft", 10, true),
    make("3", "user10@gmail.com", "google", 40),
    make("4", "amy@outlook.com", "microsoft", 30),
    make("5", "user2@gmail.com", "google", 20, true),
    make("6", "alice@gmail.com", "google", 60),
  ];
  const emails = (mode: Parameters<typeof sortAccounts>[1]) =>
    sortAccounts(list, mode).map((a) => a.email);

  it("groups by platform in rule-file order, other last, and sorts emails naturally inside", () => {
    expect(emails("platform")).toEqual([
      "alice@gmail.com",
      "user2@gmail.com",
      "user10@gmail.com",
      "amy@outlook.com",
      "Bob@outlook.com",
      "zoe@corp.cn",
    ]);
  });

  it("offers plain A–Z, newest first and favorites first", () => {
    expect(emails("email")).toEqual([
      "alice@gmail.com",
      "amy@outlook.com",
      "Bob@outlook.com",
      "user2@gmail.com",
      "user10@gmail.com",
      "zoe@corp.cn",
    ]);
    expect(emails("updated")[0]).toBe("alice@gmail.com");
    expect(emails("updated").at(-1)).toBe("Bob@outlook.com");
    expect(emails("favorite").slice(0, 2)).toEqual(["user2@gmail.com", "Bob@outlook.com"]);
  });

  it("does not mutate the input", () => {
    const before = list.map((a) => a.id);
    sortAccounts(list, "email");
    expect(list.map((a) => a.id)).toEqual(before);
  });
});

describe("dropdown keyboard navigation", () => {
  it("moves within bounds and ignores other keys", () => {
    expect(moveIndex(0, "ArrowDown", 4)).toBe(1);
    expect(moveIndex(3, "ArrowDown", 4)).toBe(3);
    expect(moveIndex(0, "ArrowUp", 4)).toBe(0);
    expect(moveIndex(2, "Home", 4)).toBe(0);
    expect(moveIndex(1, "End", 4)).toBe(3);
    expect(moveIndex(1, "a", 4)).toBeNull();
    expect(moveIndex(0, "ArrowDown", 0)).toBeNull();
  });
});
