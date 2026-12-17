import {
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  MousePointerClick,
  Plus,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { accountGroups } from "../groups";
import { displayCode, displayDate } from "../helpers";
import { platformOf } from "../platforms";
import type { CopyField } from "../types";
import { type AccountCode, type AccountSummary, STATUS_LABELS } from "../types";
import { GroupSummary } from "./GroupSummary";
import { NotesField } from "./NotesField";
import { PlatformMark } from "./PlatformMark";

/** TOTP 固定 30 秒周期，倒计时环和进度条都按它换算。 */
const TOTP_PERIOD = 30;
const RING_RADIUS = 20;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/** Paginated account list uses semantic controls and keeps selection explicit. */
export function AccountTable({
  accounts,
  selected,
  onSelect,
  onFavorite,
  onImport,
  onAdd,
  busy,
}: {
  accounts: AccountSummary[];
  selected: string | null;
  onSelect: (id: string) => void;
  onFavorite: (id: string) => void;
  onImport: () => void;
  onAdd: () => void;
  busy: boolean;
}) {
  if (!accounts.length)
    return (
      <div className="empty-state">
        <div className="empty-icon">
          <KeyRound size={26} strokeWidth={1.6} />
        </div>
        <h3>从第一个账号开始</h3>
        <p>复制账号文本即可一次导入多条，也可以手动添加。</p>
        <div>
          <button type="button" className="button dark" onClick={onImport}>
            <ClipboardPaste size={16} /> 剪贴板导入
          </button>
          <button type="button" className="button subtle" onClick={onAdd}>
            <Plus size={16} /> 手动添加
          </button>
        </div>
      </div>
    );
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th className="favorite-column">
              <Star size={13} />
            </th>
            <th>账号</th>
            <th className="notes-column">备注</th>
            <th>分组</th>
            <th>状态</th>
            <th>2FA</th>
            <th>更新时间</th>
          </tr>
        </thead>
        <tbody>
          {accounts.map((account) => (
            <tr key={account.id} className={selected === account.id ? "selected" : ""}>
              <td>
                <button
                  type="button"
                  className={`icon-button favorite-button ${account.favorite ? "is-favorite" : ""}`}
                  aria-label={`${account.favorite ? "取消收藏" : "收藏"} ${account.email}`}
                  disabled={busy}
                  onClick={() => onFavorite(account.id)}
                >
                  <Star size={16} fill={account.favorite ? "currentColor" : "none"} />
                </button>
              </td>
              <td>
                <button
                  type="button"
                  className="account-select"
                  onClick={() => onSelect(account.id)}
                  aria-pressed={selected === account.id}
                >
                  <PlatformMark platform={account.provider} size={36} />
                  <span>
                    <strong>{account.email}</strong>
                    <small>{platformOf(account.provider).name}</small>
                  </span>
                </button>
              </td>
              <td className="notes-cell" title={account.notes || undefined}>
                {account.notes ? <span>{account.notes}</span> : <span className="is-empty">—</span>}
              </td>
              <td>
                <span className="group-tag">
                  <GroupSummary account={account} />
                </span>
              </td>
              <td>
                <span className={`status-tag ${account.status}`}>
                  <span className="dot" />
                  {STATUS_LABELS[account.status]}
                </span>
              </td>
              <td>
                <span
                  className={`totp-badge ${account.hasTotp ? "enabled" : ""}`}
                  title={account.hasTotp ? "已设置 2FA" : "未设置 2FA"}
                >
                  <ShieldCheck size={15} />
                  {account.hasTotp ? "已设置" : "未设置"}
                </span>
              </td>
              <td className="date-cell num">{displayDate(account.updatedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Sidebar details only request secrets when the user chooses reveal or edit. */
export function AccountDetail({
  account,
  code,
  password,
  busy,
  onCopy,
  onReveal,
  onHide,
  onEdit,
  onDelete,
  onClose,
  onSaveNotes,
}: {
  account: AccountSummary | null;
  code?: AccountCode;
  password: string;
  busy: boolean;
  onCopy: (id: string, field: CopyField) => void;
  onReveal: (id: string) => void;
  onHide: () => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
  onSaveNotes: (id: string, notes: string) => Promise<boolean>;
}) {
  if (!account)
    return (
      <aside className="detail-panel detail-placeholder">
        <span className="ring-icon">
          <MousePointerClick size={20} />
        </span>
        <h3>选择一个账号</h3>
        <p>选择左侧账号后，可以查看登录资料、复制验证码或完整账号。</p>
        <span className="glass-chip">
          <ShieldCheck size={14} /> 密码只在你需要时解密
        </span>
      </aside>
    );
  const groups = accountGroups(account);
  const remaining = code?.remaining ?? 0;
  return (
    <aside className="detail-panel">
      <div className="detail-head">
        <span className="ring-icon">
          <KeyRound size={18} />
        </span>
        <h3>账号详情</h3>
        <button
          type="button"
          className="glass-round"
          onClick={() => onEdit(account.id)}
          aria-label="编辑账号"
          title="编辑账号"
          disabled={busy}
        >
          <Edit3 size={16} />
        </button>
        <button
          type="button"
          className="glass-round danger"
          onClick={() => onDelete(account.id)}
          aria-label="删除账号"
          title="删除账号"
          disabled={busy}
        >
          <Trash2 size={16} />
        </button>
        <button
          type="button"
          className="glass-round solid"
          onClick={onClose}
          aria-label="关闭详情"
          title="关闭详情（Esc）"
        >
          <X size={16} />
        </button>
      </div>

      <div className="detail-identity">
        <span className="detail-caption">
          {platformOf(account.provider).name} 账号{groups.length ? "" : " · 未分组"}
        </span>
        <h3 className="detail-email">{account.email}</h3>
        <div className="detail-groups">
          <span className={`glass-chip status-${account.status}`}>
            <span className="dot" />
            {STATUS_LABELS[account.status]}
          </span>
          {groups.map((name) => (
            <span key={name} className="glass-chip membership" title={name}>
              {name}
            </span>
          ))}
        </div>
      </div>

      <div className={`detail-totp ${account.hasTotp ? "" : "is-empty"}`}>
        <div className="totp-copy">
          <span className="detail-caption">动态验证码</span>
          <button
            type="button"
            className="code-copy"
            disabled={busy || !code}
            onClick={() => onCopy(account.id, "totp")}
            aria-label="复制动态验证码"
          >
            <strong className="num">{displayCode(code?.code)}</strong>
            <Copy size={16} />
          </button>
        </div>
        <svg className="totp-ring" viewBox="0 0 48 48" aria-hidden="true">
          <circle cx="24" cy="24" r={RING_RADIUS} />
          <circle
            className="ring-value"
            cx="24"
            cy="24"
            r={RING_RADIUS}
            strokeDasharray={RING_LENGTH}
            strokeDashoffset={RING_LENGTH * (1 - remaining / TOTP_PERIOD)}
          />
          <text x="24" y="28" textAnchor="middle">
            {account.hasTotp ? `${code?.remaining ?? "—"}` : "—"}
          </text>
        </svg>
        <div className="code-progress">
          <span style={{ width: `${(remaining / TOTP_PERIOD) * 100}%` }} />
        </div>
        <p>{account.hasTotp ? "每 30 秒刷新，点验证码即可复制" : "编辑账号添加 2FA 密钥后显示"}</p>
      </div>

      <div className="detail-fields">
        <div className="detail-field">
          <span>登录账号</span>
          <div>
            <strong>{account.email}</strong>
            <button
              type="button"
              className="field-action"
              aria-label="复制账号"
              disabled={busy}
              onClick={() => onCopy(account.id, "email")}
            >
              <Copy size={14} />
            </button>
          </div>
        </div>
        <div className="detail-field">
          <span>登录密码</span>
          <div>
            <strong className="password-value">{password || "••••••••••"}</strong>
            <button
              type="button"
              className="field-action"
              aria-label={password ? "隐藏密码" : "显示密码"}
              disabled={busy}
              onClick={() => (password ? onHide() : onReveal(account.id))}
            >
              {password ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
            <button
              type="button"
              className="field-action"
              aria-label="复制密码"
              disabled={busy}
              onClick={() => onCopy(account.id, "password")}
            >
              <Copy size={14} />
            </button>
          </div>
        </div>
        <div className="detail-field">
          <span>备用邮箱</span>
          <div>
            <strong>{account.recoveryEmail || "未设置"}</strong>
            <button
              type="button"
              className="field-action"
              aria-label="复制备用邮箱"
              disabled={busy || !account.recoveryEmail}
              onClick={() => onCopy(account.id, "recovery")}
            >
              <Copy size={14} />
            </button>
          </div>
        </div>
        <NotesField
          key={account.id}
          accountId={account.id}
          notes={account.notes}
          busy={busy}
          onSave={onSaveNotes}
        />
      </div>

      <button
        type="button"
        className="button full copy-record"
        title="复制登录账号、密码、备用邮箱和 2FA 密钥"
        disabled={busy}
        onClick={() => onCopy(account.id, "record")}
      >
        <Copy size={16} />
        复制完整账号
      </button>
    </aside>
  );
}

/** Bound table and authenticator pages to keep IPC and rendering costs predictable. */
export function Pagination({
  page,
  total,
  size,
  onPage,
}: {
  page: number;
  total: number;
  size: number;
  onPage: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / size));
  return (
    <div className="pagination">
      <span>
        共 {total} 个账号
        {total > 0 ? ` · 显示 ${page * size + 1}–${Math.min(total, (page + 1) * size)}` : ""}
      </span>
      <div>
        <button
          className="round-button"
          type="button"
          aria-label="上一页"
          disabled={page === 0}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft size={16} />
        </button>
        <span className="num">
          {page + 1} / {pages}
        </span>
        <button
          className="round-button"
          type="button"
          aria-label="下一页"
          disabled={page + 1 >= pages}
          onClick={() => onPage(page + 1)}
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}
