import type { VaultController } from "../hooks/useVault";
import { AccountEditor } from "./AccountEditor";
import { ExportDialog } from "./ExportDialog";
import { ImportDialog } from "./ImportDialog";
import { Modal } from "./Modal";

/**
 * 根据当前弹窗类型渲染对应弹窗。这里只做“状态 → 组件”的映射，
 * 点击后的业务处理都在 useVaultActions 里；弹窗关闭时其中的账号数据随组件一起卸载。
 */
export function VaultDialogs({ controller }: { controller: VaultController }) {
  const { accounts, ready, list, dialogs, feedback, actions } = controller;
  const { busy, error } = feedback;
  const close = actions.closeModal;

  switch (dialogs.modal) {
    case "export":
      return (
        <ExportDialog
          total={accounts.length}
          filtered={list.filtered.length}
          busy={busy}
          error={error}
          onClose={close}
          onExport={actions.files.exportAccounts}
        />
      );
    case "import":
      return ready ? (
        <ImportDialog
          groups={list.groups}
          preview={dialogs.preview}
          automatic={dialogs.autoDetected}
          busy={busy}
          error={error}
          onFile={actions.imports.openFromFile}
          onPackage={actions.imports.previewPackage}
          onClipboard={actions.imports.rereadClipboard}
          onPreview={actions.imports.previewText}
          onCommit={actions.imports.commit}
          onClose={close}
        />
      ) : null;
    case "editor":
      return ready ? (
        <AccountEditor
          groups={list.groups}
          initial={dialogs.editor}
          editing={dialogs.editingId !== null}
          busy={busy}
          error={error}
          onSave={actions.accounts.save}
          onClose={close}
        />
      ) : null;
    case "delete":
      return ready ? (
        <Modal title="删除这个账号？" onClose={close}>
          <p>
            将删除 <b>{accounts.find((account) => account.id === dialogs.deleteId)?.email}</b>{" "}
            及其密码和 2FA 密钥。删除后需通过已有备份恢复。
          </p>
          <ErrorBox message={error} />
          <div className="modal-footer">
            <button type="button" className="button subtle" onClick={close} disabled={busy}>
              取消
            </button>
            <button
              type="button"
              className="button danger-button"
              disabled={busy}
              onClick={actions.accounts.remove}
            >
              确认删除
            </button>
          </div>
        </Modal>
      ) : null;
    case "restore":
      return (
        <Modal title="恢复本地备份" onClose={close}>
          <p>
            恢复将替换当前数据，并自动保存当前数据库的回滚副本。请选择来自本软件的加密 .db
            备份。当前版本的备份无需输入密码。
          </p>
          <ErrorBox message={error} />
          <div className="modal-footer">
            <button className="button subtle" type="button" onClick={close} disabled={busy}>
              取消
            </button>
            <button
              className="button dark"
              type="button"
              disabled={busy}
              onClick={actions.files.restore}
            >
              {busy ? "验证与恢复中…" : "选择备份并恢复"}
            </button>
          </div>
        </Modal>
      );
    default:
      return null;
  }
}

function ErrorBox({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div className="error-box" role="alert">
      {message}
    </div>
  );
}
