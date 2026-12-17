import { accountGroups } from "./groups";
import {
  PLATFORMS,
  type PlatformInfo,
  platformMatches,
  platformOf,
  platformRank,
} from "./platforms";
import type { AccountStatus, AccountSummary, View } from "./types";

export interface AccountFilter {
  query?: string;
  /** 空字符串表示全部，null 单独筛选未分组账号。 */
  group?: string | null;
  status?: AccountStatus | "";
  platform?: string;
}

/** 按视图、搜索词、分组、状态和平台筛选；只搜索展示字段，不涉及密码和 2FA 密钥。 */
export function filterAccounts(accounts: AccountSummary[], view: View, filter: AccountFilter = {}) {
  const { query = "", group = "", status = "", platform = "" } = filter;
  const keyword = query.trim().toLowerCase();
  return accounts.filter((account) => {
    if (view === "favorites" && !account.favorite) return false;
    if (view === "authenticator" && !account.hasTotp) return false;
    if (group === null && (account.group || account.extraGroups?.length)) return false;
    if (group && account.group !== group && !account.extraGroups?.includes(group)) return false;
    if (status && account.status !== status) return false;
    if (platform && platformOf(account.provider).id !== platform) return false;
    if (!keyword) return true;
    return (
      [account.email, account.recoveryEmail, account.notes, ...accountGroups(account)].some(
        (field) => field.toLowerCase().includes(keyword),
      ) || platformMatches(account.provider, keyword)
    );
  });
}

export type SortMode = "platform" | "email" | "updated" | "favorite";

export const SORT_LABELS: Record<SortMode, string> = {
  platform: "按平台",
  email: "邮箱 A–Z",
  updated: "最近更新",
  favorite: "收藏优先",
};

// 邮箱按自然顺序比较：忽略大小写，数字按数值比较（user2 排在 user10 前面）。
const emailCollator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

const byEmail = (a: AccountSummary, b: AccountSummary) =>
  emailCollator.compare(a.email, b.email) || a.id.localeCompare(b.id);
const byPlatformThenEmail = (a: AccountSummary, b: AccountSummary) =>
  platformRank(a.provider) - platformRank(b.provider) || byEmail(a, b);

const COMPARATORS: Record<SortMode, (a: AccountSummary, b: AccountSummary) => number> = {
  // 默认：按平台分组（顺序见 shared/platforms.json，“其他”最后），同一平台内按邮箱字母排序。
  platform: byPlatformThenEmail,
  email: byEmail,
  updated: (a, b) => b.updatedAt - a.updatedAt || byEmail(a, b),
  favorite: (a, b) => Number(b.favorite) - Number(a.favorite) || byPlatformThenEmail(a, b),
};

/** 返回排序后的新数组，不修改传入的数组。结果完全确定：比较值相同时按邮箱、再按 ID。 */
export function sortAccounts(accounts: AccountSummary[], mode: SortMode): AccountSummary[] {
  return [...accounts].sort(COMPARATORS[mode]);
}

export function isSortMode(value: unknown): value is SortMode {
  return typeof value === "string" && value in COMPARATORS;
}

/** 账号里出现过的平台及数量，按数量从多到少，用于平台筛选下拉框。 */
export function platformCounts(accounts: AccountSummary[]) {
  const counts = new Map<string, number>();
  for (const account of accounts)
    counts.set(account.provider, (counts.get(account.provider) ?? 0) + 1);
  return [...counts]
    .map(([id, count]) => ({ ...platformOf(id), count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "zh-CN"));
}

/** 分类栏始终展示完整平台目录，按常用程度预设顺序排列，数量仅反映当前视图。 */
export function platformCatalogue(
  accounts: AccountSummary[],
): (PlatformInfo & { count: number })[] {
  const counts = new Map<string, number>();
  for (const account of accounts) {
    const id = platformOf(account.provider).id;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return PLATFORMS.map((platform) => ({ ...platform, count: counts.get(platform.id) ?? 0 }));
}

/** 页码越界（例如删除或筛选后总数变少）时收回到最后一页，并返回这一页的账号。 */
export function paginate<T>(items: T[], page: number, size: number) {
  const lastPage = Math.max(0, Math.ceil(items.length / size) - 1);
  const safePage = Math.min(Math.max(0, page), lastPage);
  return { safePage, visible: items.slice(safePage * size, (safePage + 1) * size) };
}

/** 所有非空分组名，去重后按字典序排列。 */
export function groupNames(accounts: AccountSummary[]) {
  return [...new Set(accounts.flatMap(accountGroups))].sort();
}

/** 状态标签上的数量：空字符串表示“全部”。 */
export function countByStatus(accounts: AccountSummary[]): Record<AccountStatus | "", number> {
  const counts = { "": accounts.length, active: 0, attention: 0, disabled: 0 };
  for (const account of accounts) counts[account.status] += 1;
  return counts;
}

/**
 * 需要轮询验证码的账号：验证器页当前这一页里有 2FA 的账号，加上详情面板里正在看的账号。
 * 其他账号的种子不解密，避免每秒白白读取。
 */
export function idsNeedingCodes(
  view: View,
  visible: AccountSummary[],
  active: AccountSummary | null,
): string[] {
  const ids = view === "authenticator" ? visible.filter((a) => a.hasTotp).map((a) => a.id) : [];
  if (active?.hasTotp) ids.push(active.id);
  return [...new Set(ids)];
}

/** 已取得的验证码及其失效时刻（毫秒时间戳）。 */
export interface FetchedCode {
  code: string;
  expiresAt: number;
}

/** 到失效时刻还剩几秒，向上取整，最少为 0。 */
export function remainingSeconds(expiresAt: number, now: number) {
  return Math.max(0, Math.ceil((expiresAt - now) / 1000));
}

/** 有账号还没取过验证码，或已到换码时刻，才需要向 Rust 请求。 */
export function codesNeedRefresh(fetched: Record<string, FetchedCode>, ids: string[], now: number) {
  return ids.some((id) => !fetched[id] || fetched[id].expiresAt <= now);
}

/** Format controlled IPC errors without exposing internals in the UI. */
export function errorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    if (error.code === "LocalProtection") return "请在创建数据时的电脑和 Windows 用户下打开";
    if ("message" in error && typeof error.message === "string") return error.message;
    const labels: Record<string, string> = {
      LegacyFormat: "不支持此旧版数据格式，请使用本地模式的备份",
      Database: "数据库操作失败，请检查磁盘空间或恢复备份",
      File: "文件操作失败，请检查文件权限和磁盘空间",
      Clipboard: "剪贴板暂时不可用，请稍后重试",
      Integrity: "数据校验失败，请恢复完整备份",
    };
    return labels[String(error.code)] ?? "操作失败，请重试或重启软件";
  }
  return "无法连接桌面服务，请在 Tauri 桌面窗口中使用";
}

/** Group digits for readability without changing copied TOTP contents. */
export function displayCode(code?: string) {
  return code ? `${code.slice(0, 3)} ${code.slice(3)}` : "— — —";
}

/** Display UTC timestamps in the current user's locale. */
export function displayDate(timestamp: number) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(timestamp * 1000));
}
