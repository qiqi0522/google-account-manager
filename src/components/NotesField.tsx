import { Check, PencilLine, X } from "lucide-react";
import { type KeyboardEvent, useEffect, useState } from "react";

/** 与 Rust 端 AccountInput::validate 的备注上限一致。 */
const MAX_NOTES = 4000;

/**
 * 详情面板里的备注：点一下就地编辑，不用打开编辑弹窗。
 * 只改备注本身，保存走单独的 update_notes 命令，密码等字段不经过界面。
 */
export function NotesField({
  accountId,
  notes,
  busy,
  onSave,
}: {
  accountId: string;
  notes: string;
  busy: boolean;
  onSave: (id: string, notes: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(notes);

  // 备注在别处被改过（例如编辑弹窗保存）时，放弃未保存的草稿。
  // 切换账号由父组件用 key 重新挂载本组件来处理。
  useEffect(() => {
    setEditing(false);
    setDraft(notes);
  }, [notes]);

  async function save() {
    if (draft === notes) {
      setEditing(false);
      return;
    }
    if (await onSave(accountId, draft)) setEditing(false);
  }
  function cancel() {
    setDraft(notes);
    setEditing(false);
  }
  function handleKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Escape") {
      // 只取消编辑，不让 Esc 继续冒泡去关闭整个详情面板。
      event.preventDefault();
      event.stopPropagation();
      cancel();
    } else if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void save();
    }
  }

  if (!editing)
    return (
      <div className="detail-field">
        <span>备注</span>
        <button
          type="button"
          className="notes-display"
          aria-label="编辑备注"
          title="点击修改备注"
          disabled={busy}
          onClick={() => setEditing(true)}
        >
          <span className={`notes-text ${notes ? "" : "is-empty"}`}>{notes || "点击添加备注"}</span>
          <PencilLine size={14} />
        </button>
      </div>
    );

  return (
    <div className="detail-field notes-editing">
      <span>备注</span>
      <textarea
        aria-label="备注内容"
        // 点进编辑状态后直接可以输入，这是用户主动触发的，不会打断其他操作。
        // biome-ignore lint/a11y/noAutofocus: 用户点击“编辑备注”后才出现的输入框
        autoFocus
        rows={4}
        maxLength={MAX_NOTES}
        value={draft}
        disabled={busy}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={handleKey}
        placeholder="用途、使用说明或其他备注"
      />
      <div className="notes-actions">
        <span className="notes-hint">Ctrl+Enter 保存 · Esc 取消</span>
        <button type="button" className="field-action" aria-label="取消编辑备注" onClick={cancel}>
          <X size={14} />
        </button>
        <button
          type="button"
          className="field-action confirm"
          aria-label="保存备注"
          disabled={busy}
          onClick={() => void save()}
        >
          <Check size={14} />
        </button>
      </div>
    </div>
  );
}
