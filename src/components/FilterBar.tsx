import { ArrowDownUp, LayoutGrid, List, Search, X } from "lucide-react";
import { useMemo } from "react";
import { SORT_LABELS, type SortMode } from "../helpers";
import type { AccountView } from "../hooks/useAccountView";
import { SEARCH_INPUT_ID } from "../hooks/useShortcuts";
import { type AccountStatus, STATUS_LABELS } from "../types";
import { Select } from "./Select";

const STATUS_TABS: (AccountStatus | "")[] = ["", "active", "attention", "disabled"];
const SORT_OPTIONS = (Object.keys(SORT_LABELS) as SortMode[]).map((mode) => ({
  value: mode,
  label: SORT_LABELS[mode],
}));

/** 账号列表上方的状态标签、搜索、分组筛选、排序、卡片 / 列表切换。按平台分类在左侧分类栏。 */
export function FilterBar({ list, authenticator }: { list: AccountView; authenticator: boolean }) {
  // 编码选项值，避免用户已有的“未分组”等名称与内置选项冲突。
  const groupOptions = useMemo(
    () => [
      { value: "", label: "全部分组" },
      { value: "none", label: "未分组" },
      ...list.groups.map((name) => ({
        value: `g:${name}`,
        label: name === "全部分组" || name === "未分组" ? `“${name}”` : name,
      })),
    ],
    [list.groups],
  );
  return (
    <div className="filter-row">
      {authenticator ? (
        <div className="status-tabs">
          <span className="status-tab active">
            全部验证码<small className="num">{list.filtered.length}</small>
          </span>
        </div>
      ) : (
        <fieldset className="status-tabs" aria-label="按状态筛选">
          {STATUS_TABS.map((value) => (
            <button
              key={value || "all"}
              type="button"
              className={`status-tab ${list.statusFilter === value ? "active" : ""}`}
              aria-pressed={list.statusFilter === value}
              onClick={() => list.pickStatus(value)}
            >
              {value ? STATUS_LABELS[value] : "全部"}
              <small className="num">{list.statusCounts[value]}</small>
            </button>
          ))}
        </fieldset>
      )}
      <div className="filter-controls">
        <label className="search-input">
          <Search size={16} />
          <input
            id={SEARCH_INPUT_ID}
            aria-label="搜索账号"
            placeholder="搜索账号、分组或备注"
            value={list.query}
            onChange={(event) => list.search(event.target.value)}
          />
          {list.query ? (
            <button
              className="icon-button"
              type="button"
              aria-label="清除搜索"
              onClick={() => list.search("")}
            >
              <X size={14} />
            </button>
          ) : (
            <kbd className="kbd">Ctrl F</kbd>
          )}
        </label>
        <Select
          variant="pill"
          label="筛选分组"
          value={list.group === null ? "none" : list.group ? `g:${list.group}` : ""}
          onChange={(value) => list.pickGroup(value === "none" ? null : value.slice(2))}
          options={groupOptions}
        />
        <Select
          variant="pill"
          label="排序方式"
          icon={<ArrowDownUp size={14} />}
          value={list.sort}
          onChange={list.changeSort}
          options={SORT_OPTIONS}
        />
        {!authenticator && (
          <fieldset className="layout-toggle" aria-label="账号显示方式">
            <button
              type="button"
              aria-pressed={list.layout === "cards"}
              onClick={() => list.changeLayout("cards")}
            >
              <LayoutGrid size={14} />
              卡片
            </button>
            <button
              type="button"
              aria-pressed={list.layout === "list"}
              onClick={() => list.changeLayout("list")}
            >
              <List size={14} />
              列表
            </button>
          </fieldset>
        )}
      </div>
    </div>
  );
}
