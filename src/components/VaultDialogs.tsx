import { invoke } from "@tauri-apps/api/core";
import type { VaultController } from "../hooks/useVault";
import { EMPTY_ACCOUNT, type ImportPreview, type ImportResult } from "../types";
import { AccountEditor } from "./AccountEditor";
import { ExportDialog } from "./ExportDialog";
import { ImportDialog } from "./ImportDialog";
import { Modal } from "./Modal";

/** Dialogs mount only for the selected operation and discard credential fields on close. */
export function VaultDialogs({ controller }: { controller: VaultController }) {
  const {
    accounts,
    modal,
    preview,
    autoDetected,
    editor,
    editingId,
    deleteId,
    busy,
    error,
    ready,
    setSelected,
    setPassword,
    setModal,
    setPreview,
    setEditor,
    setToast,
    clearPrivateState,
    refreshStatus,
    refresh,
    action,
    closeModal,
  } = controller;
  return (
    <>
      {modal === "export" && (
        <ExportDialog
          total={accounts.length}
          filtered={controller.filtered.length}
          busy={busy}
          error={error}
          onClose={closeModal}
          onExport={(format, scope) =>
            void action(async () => {
              const result = await invoke<{ path: string; count: number } | null>("export_file", {
                format,
                ids: scope === "all" ? null : controller.filtered.map((account) => account.id),
              });
              if (result) {
                setModal(null);
                setToast(`已导出 ${result.count} 个账号：${result.path}`);
              }
            })
          }
        />
      )}
      {modal === "import" && ready && (
        <ImportDialog
          preview={preview}
          automatic={autoDetected}
          onFile={controller.importFile}
          busy={busy}
          error={error}
          onClipboard={() => {
            setPreview(null);
            void action(async () => setPreview(await invoke<ImportPreview>("preview_clipboard")));
          }}
          onPreview={(text) => {
            setPreview(null);
            void action(async () =>
              setPreview(await invoke<ImportPreview>("preview_import", { text })),
            );
          }}
          onCommit={(mode, targetGroup) =>
            void action(async () => {
              const result = await invoke<ImportResult>("commit_import", {
                previewId: preview?.previewId,
                mode,
                group: targetGroup,
              });
              setModal(null);
              setPreview(null);
              await refresh();
              setToast(
                `导入完成：新增 ${result.added}，更新 ${result.updated}，跳过 ${result.skipped}`,
              );
            })
          }
          onClose={closeModal}
        />
      )}
      {modal === "editor" && ready && (
        <AccountEditor
          initial={editor}
          editing={editingId !== null}
          busy={busy}
          error={error}
          onSave={(account) =>
            void action(async () => {
              const id = await invoke<string>("save_account", { id: editingId, account });
              setEditor({ ...EMPTY_ACCOUNT });
              setModal(null);
              await refresh();
              setSelected(id);
              setToast("账号已加密保存");
            })
          }
          onClose={closeModal}
        />
      )}
      {modal === "delete" && ready && (
        <Modal title="删除这个账号？" onClose={closeModal}>
          <p>
            将删除 <b>{accounts.find((account) => account.id === deleteId)?.email}</b> 及其密码和
            2FA 密钥。删除后需通过已有备份恢复。
          </p>
          {error && (
            <div className="error-box" role="alert">
              {error}
            </div>
          )}
          <div className="modal-footer">
            <button type="button" className="button subtle" onClick={closeModal} disabled={busy}>
              取消
            </button>
            <button
              type="button"
              className="button danger-button"
              disabled={busy}
              onClick={() =>
                void action(async () => {
                  await invoke("delete_account", { id: deleteId });
                  setSelected(null);
                  setPassword("");
                  setModal(null);
                  await refresh();
                  setToast("账号已删除");
                })
              }
            >
              确认删除
            </button>
          </div>
        </Modal>
      )}
      {modal === "restore" && (
        <Modal title="恢复本地备份" onClose={closeModal}>
          <p>
            恢复将替换当前数据，并自动保存当前数据库的回滚副本。请选择来自本软件的加密 .db
            备份。当前版本的备份无需输入密码。
          </p>
          {error && (
            <div className="error-box" role="alert">
              {error}
            </div>
          )}
          <div className="modal-footer">
            <button className="button subtle" type="button" onClick={closeModal} disabled={busy}>
              取消
            </button>
            <button
              className="button dark"
              type="button"
              disabled={busy}
              onClick={() =>
                void action(async () => {
                  const rollback = await invoke<string | null>("restore_vault");
                  if (rollback) {
                    clearPrivateState();
                    await refreshStatus();
                    await refresh();
                    setToast(`备份已恢复。原库副本：${rollback}`);
                  }
                })
              }
            >
              {busy ? "验证与恢复中…" : "选择备份并恢复"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
