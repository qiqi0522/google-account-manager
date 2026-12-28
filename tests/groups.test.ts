import { describe, expect, it } from "vitest";
import { accountGroups, groupError, groupFields, mergeGroupDraft } from "../src/groups";

describe("多分组", () => {
  it("旧分组保留标点，输入同名旧分组不拆分", () => {
    const old = { group: "图文,视频、设计" };
    expect(accountGroups(old)).toEqual([old.group]);
    expect(mergeGroupDraft([], old.group, [old.group])).toEqual([old.group]);
    expect(mergeGroupDraft([old.group], " 个人, 工作；设计，工作、  ", [])).toEqual([
      old.group,
      "个人",
      "工作",
      "设计",
    ]);
  });
  it("分组字段可以无损往返，并能清空原来的所有分组", () => {
    const groups = ["工作", "个人", "A, B"];
    expect(accountGroups(groupFields(groups))).toEqual(groups);
    expect(groupFields([])).toEqual({ group: "", extraGroups: [] });
  });
  it("按 Unicode 字符长度校验上限，重复分组不占用配额", () => {
    expect(groupError(["🌱".repeat(40)])).toBe("");
    expect(groupError(["a".repeat(41)])).toContain("40");
    const names = Array.from({ length: 32 }, (_, index) => String(index));
    expect(groupError(mergeGroupDraft(names, " 1 ", names))).toBe("");
    expect(groupError(mergeGroupDraft(names, "32", names))).toContain("32");
  });
});
