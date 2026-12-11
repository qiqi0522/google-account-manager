import { invoke } from "@tauri-apps/api/core";
import { useCallback, useEffect, useMemo, useState } from "react";
import { errorMessage, filterAccounts } from "../helpers";
import {
  type AccountCode,
  type AccountInput,
  type AccountSummary,
  COPY_LABELS,
  type CopyField,
  EMPTY_ACCOUNT,
  type ImportPreview,
  type VaultStatus,
  type View,
} from "../types";
import { useAutoClipboard } from "./useAutoClipboard";
export const PAGE_SIZE = 12;
type ModalKind = "import" | "export" | "editor" | "delete" | "restore" | null;

/** Orchestrate local startup, account commands and short-lived UI state without a lock session. */
export function useVault() {
  const [status, setStatus] = useState<VaultStatus | null>(null);
  const [accounts, setAccounts] = useState<AccountSummary[]>([]);
  const [view, setView] = useState<View>("accounts");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [page, setPage] = useState(0);
  const [layout, setLayout] = useState<"cards" | "list">(() => {
    try {
      return localStorage.getItem("account-layout") === "list" ? "list" : "cards";
    } catch {
      return "cards";
    }
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [codes, setCodes] = useState<Record<string, AccountCode>>({});
  const [password, setPassword] = useState("");
  const [modal, setModal] = useState<ModalKind>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [autoDetected, setAutoDetected] = useState(false);
  const [editor, setEditor] = useState<AccountInput>({ ...EMPTY_ACCOUNT });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const ready = status !== null;
  const showClipboardPreview = useCallback((detected: ImportPreview) => {
    setPreview(detected);
    setAutoDetected(true);
    setError("");
    setModal("import");
  }, []);
  useAutoClipboard({
    enabled: ready,
    blocked: busy || modal !== null,
    onPreview: showClipboardPreview,
    onError: setError,
  });

  const clearPrivateState = useCallback(() => {
    setAccounts([]);
    setCodes({});
    setPassword("");
    setPreview(null);
    setModal(null);
    setEditor({ ...EMPTY_ACCOUNT });
    setEditingId(null);
    setSelected(null);
    setQuery("");
    setGroup("");
    setPage(0);
  }, []);
  const refreshStatus = useCallback(async () => {
    const next = await invoke<VaultStatus>("get_status");
    setStatus(next);
    return next;
  }, []);
  const refresh = useCallback(async () => {
    const list = await invoke<AccountSummary[]>("list_accounts");
    setAccounts(list);
  }, []);

  async function action<T>(task: () => Promise<T>): Promise<{ value: T } | null> {
    setBusy(true);
    setError("");
    try {
      return { value: await task() };
    } catch (caught) {
      setError(errorMessage(caught));
      return null;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    refreshStatus()
      .then(() => refresh())
      .catch((caught) => setError(errorMessage(caught)));
  }, [refreshStatus, refresh]);
  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(timeout);
  }, [toast]);
  useEffect(() => {
    if (!password) return;
    const timeout = window.setTimeout(() => setPassword(""), 15_000);
    return () => clearTimeout(timeout);
  }, [password]);

  const filtered = useMemo(
    () => filterAccounts(accounts, view, query, group),
    [accounts, view, query, group],
  );
  const safePage = Math.min(page, Math.max(0, Math.ceil(filtered.length / PAGE_SIZE) - 1));
  const visible = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
  const active = accounts.find((account) => account.id === selected) ?? null;
  const ids = [
    ...new Set([
      ...(view === "authenticator"
        ? visible.filter((account) => account.hasTotp).map((account) => account.id)
        : []),
      ...(active?.hasTotp ? [active.id] : []),
    ]),
  ].join(",");
  useEffect(() => {
    if (!ready || !ids) {
      setCodes({});
      return;
    }
    let cancelled = false;
    async function updateCodes() {
      try {
        const result = await invoke<AccountCode[]>("get_codes", { ids: ids.split(",") });
        if (!cancelled) setCodes(Object.fromEntries(result.map((code) => [code.id, code])));
      } catch (caught) {
        if (!cancelled) setError(errorMessage(caught));
      }
    }
    void updateCodes();
    const interval = window.setInterval(updateCodes, 1000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [ready, ids]);

  function openImport(readClipboard = true) {
    setAutoDetected(false);
    setModal("import");
    setPreview(null);
    setError("");
    if (readClipboard)
      void action(async () => setPreview(await invoke<ImportPreview>("preview_clipboard")));
  }
  function importFile() {
    setAutoDetected(false);
    setModal("import");
    setPreview(null);
    void action(async () => {
      const result = await invoke<ImportPreview | null>("preview_file");
      setPreview(result);
    });
  }
  function changeLayout(next: "cards" | "list") {
    setLayout(next);
    try {
      localStorage.setItem("account-layout", next);
    } catch {
      /* UI preference is optional. */
    }
  }
  function closeModal() {
    if (busy) return;
    setModal(null);
    setPreview(null);
    setEditor({ ...EMPTY_ACCOUNT });
    setError("");
    if (modal === "import")
      void action(() => invoke("cancel_import", { previewId: preview?.previewId ?? null }));
  }
  function edit(id: string) {
    void action(async () => {
      const input = await invoke<AccountInput>("get_account", { id });
      setEditor(input);
      setEditingId(id);
      setModal("editor");
    });
  }
  function add() {
    setEditor({ ...EMPTY_ACCOUNT });
    setEditingId(null);
    setError("");
    setModal("editor");
  }
  function copy(id: string, field: CopyField) {
    void action(async () => {
      await invoke("copy_field", { id, field });
      setToast(`${COPY_LABELS[field]}已复制，可粘贴使用；30 秒后按需清除剪贴板`);
    });
  }
  function changeView(next: View) {
    setView(next);
    setQuery("");
    setGroup("");
    setPage(0);
    setError("");
  }
  const groups = [...new Set(accounts.map((account) => account.group).filter(Boolean))].sort();

  return {
    status,
    accounts,
    layout,
    changeLayout,
    importFile,
    view,
    query,
    group,
    selected,
    codes,
    password,
    modal,
    preview,
    autoDetected,
    editor,
    editingId,
    deleteId,
    busy,
    error,
    toast,
    ready,
    setStatus,
    setAccounts,
    setView,
    setQuery,
    setGroup,
    setPage,
    setSelected,
    setCodes,
    setPassword,
    setModal,
    setPreview,
    setEditor,
    setEditingId,
    setDeleteId,
    setBusy,
    setError,
    setToast,
    clearPrivateState,
    refreshStatus,
    refresh,
    action,
    openImport,
    closeModal,
    edit,
    add,
    copy,
    changeView,
    groups,
    filtered,
    safePage,
    visible,
    active,
  };
}
export type VaultController = ReturnType<typeof useVault>;
