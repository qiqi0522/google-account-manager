import { AlertCircle, Check, ClipboardPaste, FileText, FileUp, LockKeyhole } from "lucide-react";
import { useState } from "react";
import { detectPlatform, platformIdentity, platformOf } from "../platforms";
import type { ImportMode, ImportPreview } from "../types";
import { Modal } from "./Modal";
import { PlatformMark } from "./PlatformMark";
import { Select } from "./Select";

/** Clipboard imports are previewed from Rust; raw clipboard credentials never enter this component. */
export function ImportDialog({
  preview,
  automatic,
  busy,
  error,
  onClipboard,
  onFile,
  onPackage,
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
  onPackage: (passphrase: string) => void;
  onPreview: (text: string) => void;
  onCommit: (mode: ImportMode, group: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [manual, setManual] = useState(false);
  const [packageOpen, setPackageOpen] = useState(false);
  const [passphrase, setPassphrase] = useState("");
  const [mode, setMode] = useState<ImportMode>("skip");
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
        支持 Excel (.xlsx)、CSV 文件、本软件导出的加密迁移包
        (.gamx)，或每行一条的四段账号文本。表格表头可使用中文或英文，至少包含邮箱、密码。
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
          onClick={() => {
            setManual(!manual);
            setPackageOpen(false);
          }}
          disabled={busy}
        >
          <FileText size={17} /> {manual ? "收起粘贴区" : "手动粘贴文本"}
        </button>
        <button
          type="button"
          className="button subtle"
          onClick={() => {
            setPackageOpen(!packageOpen);
            setManual(false);
          }}
          disabled={busy}
        >
          <LockKeyhole size={17} /> {packageOpen ? "收起迁移包" : "加密迁移包"}
        </button>
      </div>
      {packageOpen && (
        <form
          className="manual-import"
          onSubmit={(event) => {
            event.preventDefault();
            onPackage(passphrase);
            // 口令交给 Rust 后立即清空，不在界面状态里停留。
            setPassphrase("");
          }}
        >
          <label>
            迁移包口令
            <input
              type="password"
              autoComplete="off"
              maxLength={1024}
              value={passphrase}
              onChange={(event) => setPassphrase(event.target.value)}
              placeholder="导出迁移包时设置的口令"
            />
          </label>
          <button type="submit" className="button subtle" disabled={busy || !passphrase}>
            选择迁移包并解密
          </button>
        </form>
      )}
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
              previewRows(preview).map(({ email, platform }) => (
                <div key={platformIdentity(platform, email)}>
                  <PlatformMark platform={platform} />
                  <span>{email}</span>
                  <span className="muted small">{platformOf(platform).name}</span>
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
            <div className="form-field">
              <span className="form-label">重复账号处理</span>
              <Select<ImportMode>
                label="重复账号处理"
                value={mode}
                onChange={setMode}
                options={[
                  { value: "skip", label: "跳过，保留现有账号" },
                  { value: "update", label: "更新密码、备用邮箱和 2FA 密钥" },
                ]}
              />
            </div>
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

/** 预览里的邮箱去重（重复数已单独统计），并带上平台；旧版预览没有 providers 时按同一套规则识别。 */
function previewRows(preview: ImportPreview) {
  const rows = new Map<string, { email: string; platform: string }>();
  preview.emails.forEach((email, index) => {
    const platform = preview.providers?.[index] ?? detectPlatform(email);
    const key = platformIdentity(platform, email);
    if (!rows.has(key)) rows.set(key, { email, platform });
  });
  return [...rows.values()];
}
