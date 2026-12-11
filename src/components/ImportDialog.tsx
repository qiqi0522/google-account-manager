import { AlertCircle, Check, ClipboardPaste, FileText, FileUp } from "lucide-react";
import { useState } from "react";
import type { ImportPreview } from "../types";
import { Modal } from "./Modal";

/** Clipboard imports are previewed from Rust; raw clipboard credentials never enter this component. */
export function ImportDialog({
  preview,
  automatic,
  busy,
  error,
  onClipboard,
  onFile,
  onPreview,
  onCommit,
  onClose,
}: {
  preview: ImportPreview | null;
  automatic: boolean;
  busy: boolean;
  error: string;
  onClipboard: () => void;
  onFile: () => void;
  onPreview: (text: string) => void;
  onCommit: (mode: string, group: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [manual, setManual] = useState(false);
  const [mode, setMode] = useState("skip");
  const [group, setGroup] = useState("");
  return (
    <Modal title="批量导入账号" onClose={busy ? () => {} : onClose} wide>
      {automatic && (
        <div className="auto-import-note">
          <Check size={17} />
          已自动识别剪贴板中的账号，点击确认后才会保存。
        </div>
      )}
      <p className="muted">
        支持 Excel (.xlsx)、CSV
        文件，或每行一条的四段账号文本。文件表头可使用中文或英文，至少包含邮箱、密码。
      </p>
      <div className="format-example">
        邮箱<span>----</span>登录密码<span>----</span>备用邮箱<span>----</span>2FA 密钥
      </div>
      <div className="import-actions">
        <button type="button" className="button subtle" onClick={onFile} disabled={busy}>
          <FileUp size={17} />
          选择 Excel / CSV
        </button>
        <button type="button" className="button dark" onClick={onClipboard} disabled={busy}>
          <ClipboardPaste size={17} /> {automatic ? "重新读取剪贴板" : "从剪贴板读取"}
        </button>
        <button
          type="button"
          className="button subtle"
          onClick={() => setManual(!manual)}
          disabled={busy}
        >
          <FileText size={17} /> {manual ? "收起粘贴区" : "手动粘贴文本"}
        </button>
      </div>
      {manual && (
        <div className="manual-import">
          <label>
            账号文本
            <textarea
              rows={5}
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={2 * 1024 * 1024}
              spellCheck={false}
              placeholder="alice@example.com----演示密码----backup@example.com----JBSW Y3DP EHPK 3PXP"
            />
          </label>
          <button
            type="button"
            className="button subtle"
            disabled={busy || !text.trim()}
            onClick={() => {
              onPreview(text);
              setText("");
            }}
          >
            检查并预览
          </button>
        </div>
      )}
      {preview && (
        <>
          {preview.sourceName && (
            <p className="import-source">文件：{preview.sourceName} · Excel 读取第一个工作表</p>
          )}
          <div className="import-summary">
            <div>
              <Check size={18} />
              <strong>{preview.valid}</strong>
              <span>有效记录</span>
            </div>
            <div>
              <ClipboardPaste size={18} />
              <strong>{preview.duplicates}</strong>
              <span>重复记录</span>
            </div>
            <div>
              <AlertCircle size={18} />
              <strong>{preview.errors.length}</strong>
              <span>格式错误</span>
            </div>
          </div>
          <div className="preview-list">
            {preview.emails.length ? (
              [...new Set(preview.emails)].map((email) => (
                <div key={email}>
                  <span className="google-mark">G</span>
                  <span>{email}</span>
                  <span className="muted small">Google</span>
                </div>
              ))
            ) : (
              <p className="muted">没有可导入的记录，请检查格式。</p>
            )}
          </div>
          {preview.valid > 100 && (
            <p className="small muted">仅展示前 100 行，提交将处理全部有效记录。</p>
          )}
          {preview.errors.length > 0 && (
            <div className="error-list">
              {preview.errors.map((issue) => (
                <p key={issue.line}>
                  第 {issue.line} 行 · {issue.message}
                </p>
              ))}
              <p>错误行会跳过，有效记录仍可导入。</p>
            </div>
          )}
          <div className="form-grid">
            <label>
              重复账号处理
              <select value={mode} onChange={(event) => setMode(event.target.value)}>
                <option value="skip">跳过，保留现有账号</option>
                <option value="update">更新密码、备用邮箱和 2FA 密钥</option>
              </select>
            </label>
            <label>
              新账号分组
              <input
                value={group}
                onChange={(event) => setGroup(event.target.value)}
                maxLength={40}
                placeholder="留空保留文件分组，或统一指定分组"
              />
            </label>
          </div>
          {mode === "update" && (
            <p className="small muted">
              更新会保留原有分组、备注、收藏和状态；空的备用邮箱或密钥将清空对应字段。
            </p>
          )}
        </>
      )}
      {error && (
        <div className="error-box" role="alert">
          {error}
        </div>
      )}
      <div className="modal-footer">
        <span className="small muted">仅保存在本地加密数据库</span>
        <button type="button" className="button subtle" onClick={onClose} disabled={busy}>
          取消
        </button>
        <button
          type="button"
          className="button dark"
          disabled={busy || !preview?.valid}
          onClick={() => onCommit(mode, group)}
        >
          {busy ? "正在处理…" : `确认导入${preview ? ` ${preview.valid} 条` : ""}`}
        </button>
      </div>
    </Modal>
  );
}
