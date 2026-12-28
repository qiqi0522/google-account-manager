import { AlertCircle, Check, ClipboardPaste, FileText, FileUp, LockKeyhole } from "lucide-react";
import { useState } from "react";
import { detectPlatform, platformIdentity, platformOf } from "../platforms";
import type { ImportMode, ImportPreview } from "../types";
import { GroupPicker, useGroupPicker } from "./GroupPicker";
import { Modal } from "./Modal";
import { PlatformMark } from "./PlatformMark";
import { Select } from "./Select";

interface ImportDialogProps {
  preview: ImportPreview | null;
  groups: string[];
  automatic: boolean;
  busy: boolean;
  error: string;
  onClipboard: () => void;
  onFile: () => void;
  onPackage: (passphrase: string) => void;
  onPreview: (text: string) => void;
  onCommit: (mode: ImportMode, groups: string[]) => void;
  onClose: () => void;
}

type Source = "manual" | "package" | null;

/** 手动粘贴时暂时隐藏上一份预览，只有当前可见的预览才允许提交。 */
export function ImportDialog(props: ImportDialogProps) {
  const { automatic, groups, busy, error, onClose, onCommit, onPreview, onPackage } = props;
  const [source, setSource] = useState<Source>(null);
  const [mode, setMode] = useState<ImportMode>("skip");
  const picker = useGroupPicker(groups);
  const preview = source === "manual" ? null : props.preview;
  return (
    <Modal title="批量导入账号" onClose={busy ? () => {} : onClose} wide>
      {automatic && preview && !preview.sourceName && (
        <div className="auto-import-note">
          <Check size={17} />
          已自动识别剪贴板中的账号，点击确认后才会保存。
        </div>
      )}
      {!preview?.valid && source !== "package" && <FormatHelp />}
      <ImportSources {...props} source={source} setSource={setSource} />
      {source === "package" && <PackageForm busy={busy} onPackage={onPackage} />}
      {source === "manual" && (
        <TextForm
          busy={busy}
          onPreview={(text) => {
            setSource(null);
            onPreview(text);
          }}
        />
      )}
      {preview && (
        <>
          <PreviewSummary preview={preview} />
          <GroupPicker
            label="新账号分组"
            picker={picker}
            disabled={busy}
            placeholder="留空沿用文件分组，可多选"
          >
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
          </GroupPicker>
          {mode === "update" && (
            <p className="small muted">
              更新会保留原有分组、备注、收藏和状态。文本中省略的辅助邮箱或 2FA
              密钥会保留原值，明确留空会清除原值。
            </p>
          )}
        </>
      )}
      {error && source !== "manual" && (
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
          disabled={busy || !preview?.valid || !!picker.error}
          onClick={() => onCommit(mode, picker.groups)}
        >
          {busy ? "正在处理…" : `确认导入${preview ? ` ${preview.valid} 条` : ""}`}
        </button>
      </div>
    </Modal>
  );
}

function FormatHelp() {
  return (
    <>
      <p className="muted">
        只需邮箱和密码，辅助邮箱和 2FA 密钥可省略。中英文标签可写在同一行，也可分行粘贴。
      </p>
      <div className="format-example">
        <span>带标签</span>
        <div>账号：demo@example.com，密码：Demo!123，辅助邮箱：back@example.com</div>
        <span>分隔符</span>
        <div>邮箱 ---- 密码 ---- 辅助邮箱 ---- 2FA 密钥</div>
      </div>
      <p className="small muted import-hint">
        也可用竖线或制表符分隔。文件支持 Excel（.xlsx）、CSV 和加密迁移包（.gamx）。
      </p>
    </>
  );
}

function ImportSources({
  busy,
  automatic,
  onFile,
  onClipboard,
  source,
  setSource,
}: Pick<ImportDialogProps, "busy" | "automatic" | "onFile" | "onClipboard"> & {
  source: Source;
  setSource: (next: Source) => void;
}) {
  return (
    <div className="import-actions">
      <button
        type="button"
        className="button subtle"
        onClick={() => {
          setSource(null);
          onFile();
        }}
        disabled={busy}
      >
        <FileUp size={17} />
        选择 Excel / CSV
      </button>
      <button
        type="button"
        className="button dark"
        onClick={() => {
          setSource(null);
          onClipboard();
        }}
        disabled={busy}
      >
        <ClipboardPaste size={17} /> {automatic ? "重新读取剪贴板" : "从剪贴板读取"}
      </button>
      <button
        type="button"
        className="button subtle"
        onClick={() => {
          setSource(source === "manual" ? null : "manual");
        }}
        disabled={busy}
      >
        <FileText size={17} /> {source === "manual" ? "收起粘贴区" : "手动粘贴文本"}
      </button>
      <button
        type="button"
        className="button subtle"
        onClick={() => {
          setSource(source === "package" ? null : "package");
        }}
        disabled={busy}
      >
        <LockKeyhole size={17} /> {source === "package" ? "收起迁移包" : "加密迁移包"}
      </button>
    </div>
  );
}

function PackageForm({ busy, onPackage }: Pick<ImportDialogProps, "busy" | "onPackage">) {
  const [passphrase, setPassphrase] = useState("");
  return (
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
  );
}

function TextForm({ busy, onPreview }: Pick<ImportDialogProps, "busy" | "onPreview">) {
  const [text, setText] = useState("");
  return (
    <div className="manual-import">
      <label>
        账号文本
        <textarea
          rows={5}
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={2 * 1024 * 1024}
          spellCheck={false}
          autoComplete="off"
          placeholder={"账号：demo@example.com\n密码：Demo!123\n2FA：JBSW Y3DP EHPK 3PXP"}
        />
      </label>
      <button
        type="button"
        className="button subtle"
        disabled={busy || !text.trim()}
        onClick={() => {
          onPreview(text);
        }}
      >
        检查并预览
      </button>
    </div>
  );
}

function PreviewSummary({ preview }: { preview: ImportPreview }) {
  return (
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
      {preview.valid > 0 && preview.recoveryCount != null && preview.totpCount != null && (
        <p className="small muted import-counts">
          已识别辅助邮箱 {preview.recoveryCount} 条 · 2FA 密钥 {preview.totpCount} 条
        </p>
      )}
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
          {issueRows(preview).map(([line, messages]) => (
            <p key={line}>
              第 {line} 行 · {[...messages].join("、")}
            </p>
          ))}
          <p>有错误的记录会跳过，有效记录仍可导入。</p>
        </div>
      )}
    </>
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

/** 同一行可以粘贴多条带标签的记录，同一行号下合并相同提示。 */
function issueRows(preview: ImportPreview) {
  const rows = new Map<number, Set<string>>();
  for (const { line, message } of preview.errors) {
    const messages = rows.get(line) ?? new Set<string>();
    messages.add(message);
    rows.set(line, messages);
  }
  return [...rows];
}
