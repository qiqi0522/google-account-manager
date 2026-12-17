import * as api from "../api";
import {
  type AccountInput,
  COPY_LABELS,
  type CopyField,
  EMPTY_ACCOUNT,
  type ExportFormat,
  type ExportScope,
  type ImportMode,
  type View,
} from "../types";
import type { AccountView } from "./useAccountView";
import type { Dialogs } from "./useDialogs";
import type { Feedback } from "./useFeedback";

interface ActionDeps {
  feedback: Feedback;
  dialogs: Dialogs;
  list: AccountView;
  refresh: () => Promise<void>;
  refreshStatus: () => Promise<unknown>;
  select: (id: string | null) => void;
  setPassword: (password: string) => void;
  clearPrivateState: () => void;
}

/**
 * 所有会调用桌面命令的用户操作。组件只负责把按钮接到这些函数上，
 * 这样“点了之后发生什么”集中在一个地方，弹窗组件里不再夹带业务逻辑。
 */
export function useVaultActions(deps: ActionDeps) {
  const { feedback, dialogs, list, refresh, refreshStatus, select, setPassword } = deps;
  const { run, setError, setToast } = feedback;

  /** 弹窗里重新读取 / 选择数据前先清掉旧预览，防止误提交上一份内容。 */
  function replacePreview(load: () => Promise<Parameters<Dialogs["setPreview"]>[0]>) {
    dialogs.setPreview(null);
    void run(async () => dialogs.setPreview(await load()));
  }

  const imports = {
    openFromClipboard() {
      dialogs.openImport(false);
      setError("");
      void run(async () => dialogs.setPreview(await api.previewClipboard()));
    },
    openFromFile() {
      dialogs.openImport(false);
      void run(async () => dialogs.setPreview(await api.previewFile()));
    },
    rereadClipboard: () => replacePreview(api.previewClipboard),
    previewText: (text: string) => replacePreview(() => api.previewText(text)),
    previewPackage: (passphrase: string) => replacePreview(() => api.previewPackage(passphrase)),
    commit(mode: ImportMode, groups: string[]) {
      const preview = dialogs.preview;
      void run(async () => {
        // 确认按钮在没有预览时是禁用的，这里再兜底一次，避免提交空快照。
        if (!preview) return;
        const result = await api.commitImport(preview.previewId, mode, groups);
        dialogs.close();
        await refresh();
        setToast(`导入完成：新增 ${result.added}，更新 ${result.updated}，跳过 ${result.skipped}`);
      });
    },
  };

  const files = {
    requestExport() {
      setError("");
      dialogs.open("export");
    },
    exportAccounts(format: ExportFormat, scope: ExportScope, passphrase: string) {
      const ids = scope === "all" ? null : list.filtered.map((account) => account.id);
      void run(async () => {
        const result =
          format === "package"
            ? await api.exportPackage(ids, passphrase)
            : await api.exportTable(format, ids);
        if (result) {
          dialogs.close();
          setToast(`已导出 ${result.count} 个账号：${result.path}`);
        }
      });
    },
    backup() {
      void run(async () => {
        const path = await api.backupVault();
        if (path) setToast(`加密备份已保存：${path}`);
      });
    },
    requestRestore() {
      setError("");
      dialogs.open("restore");
    },
    restore() {
      void run(async () => {
        const rollback = await api.restoreVault();
        if (!rollback) return;
        deps.clearPrivateState();
        await refreshStatus();
        await refresh();
        setToast(`备份已恢复。原库副本：${rollback}`);
      });
    },
  };

  const accounts = {
    add() {
      setError("");
      dialogs.openEditor(
        {
          ...EMPTY_ACCOUNT,
          group: list.group ?? "",
          provider: list.platform || EMPTY_ACCOUNT.provider,
        },
        null,
      );
    },
    edit(id: string) {
      void run(async () => dialogs.openEditor(await api.getAccount(id), id));
    },
    save(account: AccountInput) {
      const editingId = dialogs.editingId;
      void run(async () => {
        const id = await api.saveAccount(editingId, account);
        dialogs.close();
        await refresh();
        select(id);
        setToast("账号已加密保存");
      });
    },
    requestDelete(id: string) {
      setError("");
      dialogs.openDelete(id);
    },
    remove() {
      const id = dialogs.deleteId;
      void run(async () => {
        if (id) await api.deleteAccount(id);
        select(null);
        dialogs.close();
        await refresh();
        setToast("账号已删除");
      });
    },
    /** 详情面板里直接改备注；成功返回 true，界面据此退出编辑状态。 */
    async saveNotes(id: string, notes: string) {
      const done = await run(async () => {
        await api.updateNotes(id, notes);
        await refresh();
        setToast("备注已保存");
      });
      return done !== null;
    },
    toggleFavorite(id: string) {
      void run(async () => {
        await api.toggleFavorite(id);
        await refresh();
      });
    },
    revealPassword(id: string) {
      void run(async () => setPassword(await api.revealPassword(id)));
    },
    hidePassword: () => setPassword(""),
    copy(id: string, field: CopyField) {
      void run(async () => {
        await api.copyField(id, field);
        setToast(`${COPY_LABELS[field]}已复制，可粘贴使用；30 秒后按需清除剪贴板`);
      });
    },
  };

  return {
    imports,
    files,
    accounts,
    /** 关闭弹窗；导入弹窗关闭时通知 Rust 丢弃待确认的快照。 */
    closeModal() {
      if (feedback.busy) return;
      const { modal, preview } = dialogs;
      dialogs.close();
      setError("");
      if (modal === "import") void run(() => api.cancelImport(preview?.previewId ?? null));
    },
    changeView(next: View) {
      list.changeView(next);
      setError("");
    },
    /** 启动时连接失败后的重试，状态和账号列表一起重新读取。 */
    retryConnection() {
      void run(async () => {
        await refreshStatus();
        await refresh();
      });
    },
  };
}
export type VaultActions = ReturnType<typeof useVaultActions>;
