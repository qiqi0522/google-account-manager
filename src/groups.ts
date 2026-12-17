import type { AccountInput } from "./types";

type GroupFields = Pick<AccountInput, "group" | "extraGroups">;

export const MAX_GROUPS = 32;
export const MAX_GROUP_LENGTH = 40;

/** 旧记录中的标点是名称的一部分。只有手动输入新分组时才识别分隔符。 */
export function accountGroups({ group, extraGroups = [] }: GroupFields): string[] {
  return [group, ...extraGroups].filter(Boolean);
}

export function groupFields([group = "", ...extraGroups]: string[]): GroupFields {
  return { group, extraGroups };
}

export function mergeGroupDraft(selected: string[], draft: string, existing: string[]) {
  const input = draft.trim();
  if (!input) return selected;
  const added = existing.includes(input) ? [input] : input.split(/[,，、;；]/u);
  return [...new Set([...selected, ...added.map((name) => name.trim()).filter(Boolean)])];
}

export function groupError(names: string[]) {
  if (names.length > MAX_GROUPS) return `每个账号最多可加入 ${MAX_GROUPS} 个分组`;
  if (names.some((name) => Array.from(name).length > MAX_GROUP_LENGTH))
    return `每个分组名称最多 ${MAX_GROUP_LENGTH} 个字`;
  return "";
}
