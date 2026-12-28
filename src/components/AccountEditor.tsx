import { Eye, EyeOff } from "lucide-react";
import { type FormEvent, useState } from "react";
import { accountGroups, groupFields } from "../groups";
import {
  AUTO_PLATFORM,
  detectPlatform,
  isWebsitePlatform,
  PLATFORMS,
  platformOf,
} from "../platforms";
import { type AccountInput, type AccountStatus, STATUS_LABELS } from "../types";
import { GroupPicker, useGroupPicker } from "./GroupPicker";
import { Modal } from "./Modal";
import { PlatformMark } from "./PlatformMark";
import { Select } from "./Select";

const PLATFORM_OPTIONS = [
  { value: AUTO_PLATFORM, label: "自动识别" },
  ...PLATFORMS.map((platform) => ({ value: platform.id, label: platform.name })),
];
const STATUS_OPTIONS = (Object.keys(STATUS_LABELS) as AccountStatus[]).map((status) => ({
  value: status,
  label: STATUS_LABELS[status],
}));

/** Editor stays mounted only while the user is editing a specific account. */
export function AccountEditor({
  initial,
  groups,
  editing,
  busy,
  error,
  onSave,
  onClose,
}: {
  initial: AccountInput;
  groups: string[];
  editing: boolean;
  busy: boolean;
  error: string;
  onSave: (input: AccountInput) => void;
  onClose: () => void;
}) {
  const picker = useGroupPicker(groups, accountGroups(initial));
  const [input, setInput] = useState(initial);
  const [visible, setVisible] = useState(false);
  function field<K extends keyof AccountInput>(key: K, value: AccountInput[K]) {
    setInput((old) => ({ ...old, [key]: value }));
  }
  // 平台选“自动识别”时显示按当前邮箱识别出的平台；Rust 保存时会用同一套规则再识别一次。
  const autoPlatform = input.provider === AUTO_PLATFORM || input.provider === "";
  const shownPlatform = autoPlatform ? detectPlatform(input.email) : input.provider;
  const website = isWebsitePlatform(input.provider);
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!picker.error) onSave({ ...input, ...groupFields(picker.groups) });
  }
  return (
    <Modal title={editing ? "编辑账号" : "添加账号"} onClose={busy ? () => {} : onClose} wide>
      <form onSubmit={submit} autoComplete="off">
        <div className="provider-banner">
          <PlatformMark platform={shownPlatform} size={32} />
          <div>
            <b>{platformOf(shownPlatform).name}</b>
            <span className="small muted">
              {autoPlatform
                ? input.email.includes("@")
                  ? " 按邮箱域名自动识别，保存后生效"
                  : " 输入邮箱后自动识别平台"
                : " 已手动指定平台"}
            </span>
          </div>
          <Select
            variant="pill"
            label="账号平台"
            value={autoPlatform ? AUTO_PLATFORM : input.provider}
            onChange={(value) => field("provider", value)}
            options={PLATFORM_OPTIONS}
          />
        </div>
        <div className="form-grid">
          <label>
            {website ? "登录账号" : "邮箱账号"}
            <input
              type={website ? "text" : "email"}
              required
              maxLength={254}
              value={input.email}
              onChange={(event) => field("email", event.target.value)}
              placeholder={website ? "邮箱、手机号或用户名" : "name@example.com"}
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
        </div>
        <GroupPicker label="分组" picker={picker} disabled={busy}>
          <div className="form-field">
            <span className="form-label">账号状态</span>
            <Select<AccountStatus>
              label="账号状态"
              value={input.status}
              onChange={(value) => field("status", value)}
              options={STATUS_OPTIONS}
            />
          </div>
        </GroupPicker>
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
          <button className="button dark" type="submit" disabled={busy || !!picker.error}>
            {busy ? "保存中…" : "保存账号"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
