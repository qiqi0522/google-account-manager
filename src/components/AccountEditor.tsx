import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import { type FormEvent, useState } from "react";
import type { AccountInput, AccountStatus } from "../types";
import { Modal } from "./Modal";

/** Editor stays mounted only while the user is editing a specific account. */
export function AccountEditor({
  initial,
  editing,
  busy,
  error,
  onSave,
  onClose,
}: {
  initial: AccountInput;
  editing: boolean;
  busy: boolean;
  error: string;
  onSave: (input: AccountInput) => void;
  onClose: () => void;
}) {
  const [input, setInput] = useState(initial);
  const [visible, setVisible] = useState(false);
  function field<K extends keyof AccountInput>(key: K, value: AccountInput[K]) {
    setInput((old) => ({ ...old, [key]: value }));
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    onSave(input);
  }
  return (
    <Modal
      title={editing ? "编辑账号" : "添加 Google 账号"}
      onClose={busy ? () => {} : onClose}
      wide
    >
      <form onSubmit={submit} autoComplete="off">
        <div className="provider-banner">
          <span className="google-mark">G</span>
          <div>
            <b>Google</b>
            <span className="small muted"> Gmail 与 Google Workspace 账号</span>
          </div>
          <ShieldCheck size={20} />
        </div>
        <div className="form-grid">
          <label>
            Google 邮箱
            <input
              type="email"
              required
              maxLength={254}
              value={input.email}
              onChange={(event) => field("email", event.target.value)}
              placeholder="name@gmail.com"
            />
          </label>
          <label>
            登录密码
            <div className="input-action">
              <input
                type={visible ? "text" : "password"}
                required
                maxLength={1024}
                autoComplete="new-password"
                value={input.password}
                onChange={(event) => field("password", event.target.value)}
              />
              <button
                type="button"
                aria-label={visible ? "隐藏密码" : "显示密码"}
                onClick={() => setVisible(!visible)}
              >
                {visible ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </label>
          <label>
            备用邮箱
            <input
              type="email"
              maxLength={254}
              value={input.recoveryEmail}
              onChange={(event) => field("recoveryEmail", event.target.value)}
              placeholder="选填"
            />
          </label>
          <label>
            2FA 密钥
            <input
              type="password"
              autoComplete="new-password"
              maxLength={512}
              value={input.totpSecret}
              onChange={(event) => field("totpSecret", event.target.value)}
              placeholder="Base32 密钥，可包含空格"
            />
          </label>
          <label>
            分组
            <input
              maxLength={40}
              value={input.group}
              onChange={(event) => field("group", event.target.value)}
              placeholder="例如：个人、工作"
            />
          </label>
          <label>
            账号状态
            <select
              value={input.status}
              onChange={(event) => field("status", event.target.value as AccountStatus)}
            >
              <option value="active">正常</option>
              <option value="attention">待检查</option>
              <option value="disabled">停用</option>
            </select>
          </label>
        </div>
        <label>
          备注
          <textarea
            rows={3}
            maxLength={4000}
            value={input.notes}
            onChange={(event) => field("notes", event.target.value)}
            placeholder="用途、使用说明或其他备注"
          />
        </label>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={input.favorite}
            onChange={(event) => field("favorite", event.target.checked)}
          />{" "}
          添加到收藏
        </label>
        {error && (
          <div className="error-box" role="alert">
            {error}
          </div>
        )}
        <div className="modal-footer">
          <span className="small muted">密码与密钥将加密保存</span>
          <button type="button" className="button subtle" onClick={onClose} disabled={busy}>
            取消
          </button>
          <button className="button dark" type="submit" disabled={busy}>
            {busy ? "保存中…" : "保存账号"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
