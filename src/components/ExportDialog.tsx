import { Download, LockKeyhole } from "lucide-react";
import { useState } from "react";
import type { ExportFormat, ExportScope } from "../types";
import { Modal } from "./Modal";
import { Select } from "./Select";

/** 与 Rust 端 `package::MIN_PASSPHRASE_CHARS` 保持一致。 */
export const MIN_PASSPHRASE_CHARS = 10;

export function ExportDialog({
  total,
  filtered,
  busy,
  error,
  onExport,
  onClose,
}: {
  total: number;
  filtered: number;
  busy: boolean;
  error: string;
  onExport: (format: ExportFormat, scope: ExportScope, passphrase: string) => void;
  onClose: () => void;
}) {
  const [format, setFormat] = useState<ExportFormat>("xlsx");
  const [scope, setScope] = useState<ExportScope>("all");
  const [passphrase, setPassphrase] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const count = scope === "all" ? total : filtered;
  const isPackage = format === "package";
  const tooShort = Array.from(passphrase).length < MIN_PASSPHRASE_CHARS;
  const mismatch = confirmation !== "" && confirmation !== passphrase;
  const passphraseReady = !isPackage || (!tooShort && confirmation === passphrase);

  return (
    <Modal title="导出账号" onClose={busy ? () => {} : onClose}>
      <p className="muted">
        保存到你选择的位置，包含登录账号、密码、备用邮箱、2FA 密钥、分组、状态、备注和收藏。
      </p>
      <div className="export-options">
        <div className="form-field">
          <span className="form-label">文件格式</span>
          <Select
            label="文件格式"
            value={format}
            disabled={busy}
            onChange={setFormat}
            options={[
              { value: "xlsx", label: "Excel 工作簿 (.xlsx)" },
              { value: "csv", label: "CSV 表格 (.csv)" },
              { value: "package", label: "加密迁移包 (.gamx)" },
            ]}
          />
        </div>
        <div className="form-field">
          <span className="form-label">导出范围</span>
          <Select
            label="导出范围"
            value={scope}
            disabled={busy}
            onChange={setScope}
            options={[
              { value: "all", label: `全部账号（${total} 个）` },
              { value: "filtered", label: `当前筛选结果（${filtered} 个，含所有页）` },
            ]}
          />
        </div>
      </div>
      {isPackage ? (
        <>
          <div className="export-options">
            <label>
              迁移包口令
              <input
                type="password"
                autoComplete="new-password"
                maxLength={1024}
                value={passphrase}
                disabled={busy}
                onChange={(event) => setPassphrase(event.target.value)}
                placeholder={`至少 ${MIN_PASSPHRASE_CHARS} 个字符`}
              />
            </label>
            <label>
              再次输入口令
              <input
                type="password"
                autoComplete="new-password"
                maxLength={1024}
                value={confirmation}
                disabled={busy}
                aria-invalid={mismatch}
                onChange={(event) => setConfirmation(event.target.value)}
              />
            </label>
          </div>
          {mismatch && <p className="field-hint danger">两次输入的口令不一致</p>}
          <div className="package-notice">
            <LockKeyhole size={16} />
            <span>
              用口令加密，可以在其他电脑上用本软件导入。软件不保存这个口令，
              <b>忘记口令就无法解开迁移包</b>，请记在安全的地方。
            </span>
          </div>
        </>
      ) : (
        <div className="export-notice">
          导出文件包含明文密码和 2FA
          密钥，请保存在你信任的位置。需要换电脑时，建议改用“加密迁移包”。
          {format === "csv" && "CSV 中以公式符号开头的内容会加文本保护，重新导入本软件时会还原。"}
        </div>
      )}
      {error && (
        <div className="error-box" role="alert">
          {error}
        </div>
      )}
      <div className="modal-footer">
        <button type="button" className="button subtle" disabled={busy} onClick={onClose}>
          取消
        </button>
        <button
          type="button"
          className="button dark"
          disabled={busy || count === 0 || !passphraseReady}
          onClick={() => onExport(format, scope, isPackage ? passphrase : "")}
        >
          <Download size={16} />
          {busy ? (isPackage ? "正在加密…" : "正在导出…") : `选择位置并导出 ${count} 个账号`}
        </button>
      </div>
    </Modal>
  );
}
