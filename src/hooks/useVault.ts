import { useCallback, useEffect, useState } from "react";
import * as api from "../api";
import { errorMessage, idsNeedingCodes } from "../helpers";
import type { AccountSummary, ImportPreview, VaultStatus } from "../types";
import { useAccountView } from "./useAccountView";
import { useAutoClipboard } from "./useAutoClipboard";
import { useDialogs } from "./useDialogs";
import { useFeedback } from "./useFeedback";
import { useTotpCodes } from "./useTotpCodes";
import { useVaultActions } from "./useVaultActions";

/** 显示的明文密码 15 秒后自动隐藏。 */
const PASSWORD_VISIBLE_MS = 15_000;

/**
 * 应用级状态的组装点：启动加载、选中账号与密码显示、剪贴板自动识别，
 * 其余职责交给各个子 Hook。返回值按用途分组，组件按需取用。
 */
export function useVault() {
  const feedback = useFeedback();
  const { setError, busy } = feedback;
  const dialogs = useDialogs();
  const { openImport, close: closeDialogs } = dialogs;
  const [status, setStatus] = useState<VaultStatus | null>(null);
  const [accounts, setAccounts] = useState<AccountSummary[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const list = useAccountView(accounts);
  const { reset: resetFilters } = list;
  const ready = status !== null;

  const refreshStatus = useCallback(async () => {
    const next = await api.getStatus();
    setStatus(next);
    return next;
  }, []);
  const refresh = useCallback(async () => {
    setAccounts(await api.listAccounts());
  }, []);
  useEffect(() => {
    refreshStatus()
      .then(() => refresh())
      .catch((caught) => setError(errorMessage(caught)));
  }, [refreshStatus, refresh, setError]);

  useEffect(() => {
    if (!password) return;
    const timeout = window.setTimeout(() => setPassword(""), PASSWORD_VISIBLE_MS);
    return () => clearTimeout(timeout);
  }, [password]);

  /** 切换选中账号时隐藏上一个账号已显示的密码。 */
  const select = useCallback((id: string | null) => {
    setSelected(id);
    setPassword("");
  }, []);
  // 分组变化后，避免右侧继续显示或复制分组以外的账号。
  const active = list.filtered.find((account) => account.id === selected) ?? null;
  useEffect(() => {
    if (selected && !active) select(null);
  }, [active, selected, select]);
  const codes = useTotpCodes(idsNeedingCodes(list.view, list.visible, active), ready, setError);

  const showDetected = useCallback(
    (preview: ImportPreview) => {
      openImport(true, preview);
      setError("");
    },
    [openImport, setError],
  );
  useAutoClipboard({
    enabled: ready,
    blocked: busy || dialogs.modal !== null,
    onPreview: showDetected,
    onError: setError,
  });

  /** 恢复备份后清掉所有可能来自旧数据库的界面状态。 */
  const clearPrivateState = useCallback(() => {
    setAccounts([]);
    select(null);
    closeDialogs();
    resetFilters();
  }, [select, closeDialogs, resetFilters]);

  const actions = useVaultActions({
    feedback,
    dialogs,
    list,
    refresh,
    refreshStatus,
    select,
    setPassword,
    clearPrivateState,
  });

  return {
    status,
    ready,
    accounts,
    feedback,
    list,
    codes,
    selection: { selected, active, password, select },
    dialogs,
    actions,
  };
}
export type VaultController = ReturnType<typeof useVault>;
