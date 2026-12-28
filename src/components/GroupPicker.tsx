import { Check, Plus, X } from "lucide-react";
import { type ReactNode, useId, useRef, useState } from "react";
import { groupError, MAX_GROUPS, mergeGroupDraft } from "../groups";

const SUGGESTION_LIMIT = 48;

/** 未按回车就点保存时，也提交当前输入。选中和移除已有标签不会重新拆解名称。 */
export function useGroupPicker(options: string[], initial: string[] = []) {
  const [selected, setSelected] = useState(initial);
  const [draft, setDraft] = useState("");
  const groups = mergeGroupDraft(selected, draft, options);
  const error = groupError(groups);

  function add() {
    if (error) return;
    setSelected(groups);
    setDraft("");
  }

  function toggle(name: string) {
    setSelected((current) =>
      current.includes(name) ? current.filter((item) => item !== name) : [...current, name],
    );
    if (!selected.includes(name) || draft.trim() === name) setDraft("");
  }

  return { selected, options, draft, setDraft, groups, error, add, toggle };
}

export function GroupPicker({
  picker,
  label,
  disabled,
  children,
  placeholder = "查找分组，回车新建",
}: {
  picker: ReturnType<typeof useGroupPicker>;
  label: string;
  disabled: boolean;
  children: ReactNode;
  placeholder?: string;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const { selected, options, draft, setDraft, error, add, toggle } = picker;
  const keyword = draft.trim().toLowerCase();
  const available: string[] = [];
  for (const name of options) {
    if (!selected.includes(name) && (!keyword || name.toLowerCase().includes(keyword))) {
      available.push(name);
      if (available.length === SUGGESTION_LIMIT) break;
    }
  }
  return (
    <div className="form-grid group-picker">
      <div className="form-field">
        <div className="group-heading">
          <label htmlFor={id}>{label}</label>
          <span>{selected.length ? `已选 ${selected.length} 个` : "可多选"}</span>
        </div>
        <div className="input-action">
          <input
            id={id}
            ref={input}
            value={draft}
            placeholder={placeholder}
            maxLength={4096}
            disabled={disabled}
            aria-invalid={!!error}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
              event.preventDefault();
              add();
            }}
          />
          <button
            type="button"
            aria-label="添加分组"
            disabled={disabled || !draft.trim() || !!error}
            onClick={() => {
              add();
              input.current?.focus();
            }}
          >
            <Plus size={17} />
          </button>
        </div>
      </div>
      {children}
      {error && (
        <span className="group-error" role="alert">
          {error}
        </span>
      )}
      {(selected.length > 0 || available.length > 0) && (
        <div className="group-options">
          {[...selected, ...available].map((name) => {
            const active = selected.includes(name);
            return (
              <button
                type="button"
                key={name}
                title={name}
                aria-pressed={active}
                aria-label={`${active ? "移除" : "加入"}分组 ${name}`}
                disabled={disabled || (!active && selected.length >= MAX_GROUPS)}
                onClick={() => toggle(name)}
              >
                {active ? <Check size={13} /> : <Plus size={13} />}
                <span>{name}</span>
                {active && <X size={12} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
