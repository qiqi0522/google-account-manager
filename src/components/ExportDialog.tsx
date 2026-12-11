import { Download } from "lucide-react";
import { useState } from "react";
import { Modal } from "./Modal";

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
  onExport: (format: "xlsx" | "csv", scope: "all" | "filtered") => void;
  onClose: () => void;
}) {
  const [format, setFormat] = useState<"xlsx" | "csv">("xlsx");
  const [scope, setScope] = useState<"all" | "filtered">("all");
  const count = scope === "all" ? total : filtered;
  return (
    <Modal title="导出账号" onClose={busy ? () => {} : onClose}>
      <p className="muted">
        保存到你选择的位置，包含邮箱、密码、备用邮箱、2FA 密钥、分组、状态、备注和收藏。
      </p>
      <div className="export-options">
        <label>
          文件格式
          <select
            value={format}
            disabled={busy}
            onChange={(event) => setFormat(event.target.value as "xlsx" | "csv")}
          >
            <option value="xlsx">Excel 工作簿 (.xlsx)</option>
            <option value="csv">CSV 表格 (.csv)</option>
          </select>
        </label>
        <label>
          导出范围
          <select
            value={scope}
            disabled={busy}
            onChange={(event) => setScope(event.target.value as "all" | "filtered")}
          >
            <option value="all">全部账号（{total} 个）</option>
            <option value="filtered">当前筛选结果（{filtered} 个，含所有页）</option>
          </select>
        </label>
      </div>
      <div className="export-notice">
        导出文件包含明文密码和 2FA 密钥，请保存在你信任的位置。
        {format === "csv" && "CSV 中以公式符号开头的内容会加文本保护，重新导入本软件时会还原。"}
      </div>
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
          disabled={busy || count === 0}
          onClick={() => onExport(format, scope)}
        >
          <Download size={16} />
          {busy ? "正在导出…" : `选择位置并导出 ${count} 个账号`}
        </button>
      </div>
    </Modal>
  );
}
