import { useEffect, useRef } from "react";
import type { View } from "../types";

/** 搜索框的 DOM id，快捷键用它定位输入框。 */
export const SEARCH_INPUT_ID = "account-search";

export type ShortcutAction = "focusSearch" | "addAccount" | "clearSearch" | "closeDetail";

interface KeyInput {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  isComposing?: boolean;
}

interface ShortcutContext {
  /** 弹窗打开时不处理：弹窗自己负责 Esc，Ctrl+F / Ctrl+N 也不该穿透到后面的页面。 */
  modalOpen: boolean;
  busy: boolean;
  view: View;
  /** 焦点在搜索框且有内容：Esc 先清空搜索。 */
  searchHasText: boolean;
  hasSelection: boolean;
}

/**
 * 按键 → 动作。纯函数，便于单元测试。
 * - Ctrl+F：聚焦搜索（设置页没有搜索框时不处理）
 * - Ctrl+N：添加账号
 * - Esc：搜索框有内容时清空，否则关闭右侧详情
 */
export function shortcutFor(event: KeyInput, context: ShortcutContext): ShortcutAction | null {
  // 输入法组字时的按键属于输入过程，不当快捷键。
  if (event.isComposing || context.modalOpen) return null;
  const primary = (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey;
  const key = event.key.toLowerCase();
  if (primary && key === "f") return context.view === "settings" ? null : "focusSearch";
  if (primary && key === "n") return context.busy ? null : "addAccount";
  const plain = !event.ctrlKey && !event.metaKey && !event.altKey;
  if (plain && event.key === "Escape") {
    if (context.searchHasText) return "clearSearch";
    if (context.hasSelection) return "closeDetail";
  }
  return null;
}

interface ShortcutOptions extends Omit<ShortcutContext, "searchHasText"> {
  query: string;
  onAdd: () => void;
  onClearSearch: () => void;
  onCloseDetail: () => void;
}

/** 在窗口上注册快捷键。WebView2 默认的 Ctrl+F 查找栏和 Ctrl+N 新窗口会被拦下。 */
export function useShortcuts(options: ShortcutOptions) {
  const latest = useRef(options);
  latest.current = options;

  useEffect(() => {
    function handle(event: KeyboardEvent) {
      const current = latest.current;
      const search = document.getElementById(SEARCH_INPUT_ID);
      const action = shortcutFor(event, {
        ...current,
        searchHasText: document.activeElement === search && current.query !== "",
      });
      if (!action) return;
      event.preventDefault();
      if (action === "focusSearch" && search instanceof HTMLInputElement) {
        search.focus();
        search.select();
      } else if (action === "addAccount") current.onAdd();
      else if (action === "clearSearch") current.onClearSearch();
      else if (action === "closeDetail") current.onCloseDetail();
    }
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, []);
}
