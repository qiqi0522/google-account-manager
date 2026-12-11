import { describe, expect, it } from "vitest";
import { displayCode, errorMessage, filterAccounts } from "../src/helpers";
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
    expect(filterAccounts(accounts, "favorites", " ALICE ", "工作").map((item) => item.id)).toEqual(
      ["a"],
    );
    expect(filterAccounts(accounts, "authenticator", "", "").map((item) => item.id)).toEqual(["a"]);
    expect(filterAccounts(accounts, "accounts", "backup", "").length).toBe(1);
    expect(filterAccounts(accounts, "accounts", "alice", "个人")).toEqual([]);
    expect(filterAccounts(accounts, "accounts", "", "").length).toBe(2);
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
