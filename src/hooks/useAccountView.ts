import { useCallback, useEffect, useMemo, useState } from "react";
import {
  countByStatus,
  filterAccounts,
  groupNames,
  isSortMode,
  paginate,
  platformCatalogue,
  type SortMode,
  sortAccounts,
} from "../helpers";
import type { AccountStatus, AccountSummary, View } from "../types";

export const PAGE_SIZE = 12;
export type Layout = "cards" | "list";
const LAYOUT_KEY = "account-layout";
const SORT_KEY = "account-sort";
/** 默认按平台分组、同一平台内按邮箱字母排序。 */
export const DEFAULT_SORT: SortMode = "platform";

/**
 * 读取界面偏好（卡片 / 列表、排序方式），只存这类枚举，不涉及账号资料。
 * 读不到、值不合法或 localStorage 不可用（如隐私模式）时用默认值。
 */
function readPreference<T extends string>(
  key: string,
  isValid: (value: unknown) => value is T,
  fallback: T,
): T {
  try {
    const value = localStorage.getItem(key);
    return isValid(value) ? value : fallback;
  } catch {
    return fallback;
  }
}
function writePreference(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 偏好写不进去只影响下次启动的默认值，不需要打扰用户。
  }
}
const isLayout = (value: unknown): value is Layout => value === "cards" || value === "list";

/** 当前页面、搜索、分组、状态、分页和卡片 / 列表布局，以及由它们算出的账号列表。 */
export function useAccountView(accounts: AccountSummary[]) {
  const [view, setView] = useState<View>("accounts");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<string | null>("");
  const [statusFilter, setStatusFilter] = useState<AccountStatus | "">("");
  const [platform, setPlatform] = useState("");
  const [page, setPage] = useState(0);
  const [layout, setLayout] = useState<Layout>(() => readPreference(LAYOUT_KEY, isLayout, "cards"));
  const [sort, setSort] = useState<SortMode>(() =>
    readPreference(SORT_KEY, isSortMode, DEFAULT_SORT),
  );

  // 状态标签的数量不受状态标签本身影响，只按“视图 + 搜索 + 分组 + 平台”统计。
  const beforeStatus = useMemo(
    () => filterAccounts(accounts, view, { query, group, platform }),
    [accounts, view, query, group, platform],
  );
  // 先筛选再排序，排序在分页之前，所以对所有页生效。
  const filtered = useMemo(
    () =>
      sortAccounts(
        statusFilter ? beforeStatus.filter((a) => a.status === statusFilter) : beforeStatus,
        sort,
      ),
    [beforeStatus, statusFilter, sort],
  );
  const statusCounts = useMemo(() => countByStatus(beforeStatus), [beforeStatus]);
  const groups = useMemo(() => groupNames(accounts), [accounts]);
  // 分类栏按当前页面统计（收藏页只数收藏），不受搜索、分组、状态影响，数字才稳定。
  const inView = useMemo(() => filterAccounts(accounts, view), [accounts, view]);
  const platforms = useMemo(() => platformCatalogue(inView), [inView]);
  const { safePage, visible } = paginate(filtered, page, PAGE_SIZE);

  /** 任何筛选条件变化都回到第一页。 */
  const search = useCallback((next: string) => {
    setQuery(next);
    setPage(0);
  }, []);
  const pickGroup = useCallback((next: string | null) => {
    setGroup(next);
    setPage(0);
  }, []);
  // 删除或改名后，当前分组可能已经没有任何成员。
  useEffect(() => {
    if (group && !groups.includes(group)) pickGroup("");
  }, [group, groups, pickGroup]);
  const pickStatus = useCallback((next: AccountStatus | "") => {
    setStatusFilter(next);
    setPage(0);
  }, []);
  const pickPlatform = useCallback((next: string) => {
    setPlatform(next);
    setPage(0);
  }, []);
  const reset = useCallback(() => {
    setQuery("");
    setGroup("");
    setStatusFilter("");
    setPlatform("");
    setPage(0);
  }, []);
  const changeView = useCallback(
    (next: View) => {
      setView(next);
      reset();
    },
    [reset],
  );
  const changeLayout = useCallback((next: Layout) => {
    setLayout(next);
    writePreference(LAYOUT_KEY, next);
  }, []);
  /** 换排序方式回到第一页，避免停在一个内容完全不同的页码上。 */
  const changeSort = useCallback((next: SortMode) => {
    setSort(next);
    setPage(0);
    writePreference(SORT_KEY, next);
  }, []);

  return {
    view,
    query,
    group,
    statusFilter,
    platform,
    layout,
    sort,
    page: safePage,
    filtered,
    visible,
    groups,
    platforms,
    viewTotal: inView.length,
    statusCounts,
    setPage,
    search,
    pickGroup,
    pickStatus,
    pickPlatform,
    changeView,
    changeLayout,
    changeSort,
    reset,
  };
}
export type AccountView = ReturnType<typeof useAccountView>;
