import {
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  ShieldCheck,
  Star,
  Trash2,
} from "lucide-react";
import { displayCode, displayDate } from "../helpers";
import type { CopyField } from "../types";
import { type AccountCode, type AccountSummary, STATUS_LABELS } from "../types";
import { CopyActions } from "./CopyActions";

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
          <UsersGlyph />
        </div>
        <h3>从第一个账号开始</h3>
        <p>复制账号文本，一次导入多条；也可以手动添加。</p>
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
            <th>账号信息</th>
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
                  <span className="account-avatar">{account.email[0]?.toUpperCase()}</span>
                  <span>
                    <strong>{account.email}</strong>
                    <small>
                      Google <span className="tiny-dot">·</span>{" "}
                      {account.recoveryEmail || "未设置备用邮箱"}
                    </small>
                  </span>
                </button>
              </td>
              <td>
                <span className="group-tag">{account.group || "未分组"}</span>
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
                  <ShieldCheck size={16} />
                  {account.hasTotp ? "已设置" : "未设置"}
                </span>
              </td>
              <td className="date-cell">{displayDate(account.updatedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function UsersGlyph() {
  return <KeyRound size={30} strokeWidth={1.4} />;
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
}) {
  if (!account)
    return (
      <aside className="detail-panel panel detail-placeholder">
        <div className="detail-illustration">
          <ShieldCheck size={38} strokeWidth={1.3} />
        </div>
        <h3>账号详情</h3>
        <p>
          点击账号卡片或列表中的账号
          <br />
          查看资料与动态验证码
        </p>
        <span className="pill">
          <span className="dot" /> 隐私，始终被保护
        </span>
      </aside>
    );
  return (
    <aside className="detail-panel panel">
      <div className="section-heading">
        <h3>账号详情</h3>
        <span className="small muted">GOOGLE</span>
      </div>
      <div className="detail-identity">
        <span className="detail-avatar">{account.email[0]?.toUpperCase()}</span>
        <h3>{account.email}</h3>
        <span className={`status-tag ${account.status}`}>
          <span className="dot" />
          {STATUS_LABELS[account.status]}
        </span>
      </div>
      <section className="detail-copy-section" aria-label="登录快捷复制">
        <h4>登录快捷复制</h4>
        <CopyActions account={account} busy={busy} onCopy={onCopy} />
      </section>
      <div className="detail-field">
        <span>账号邮箱</span>
        <div>
          <strong>{account.email}</strong>
          <button
            type="button"
            className="icon-button"
            aria-label="复制邮箱"
            disabled={busy}
            onClick={() => onCopy(account.id, "email")}
          >
            <Copy size={15} />
          </button>
        </div>
      </div>
      <div className="detail-field">
        <span>登录密码</span>
        <div>
          <strong className="password-value">{password || "••••••••••••"}</strong>
          <button
            type="button"
            className="icon-button"
            aria-label={password ? "隐藏密码" : "显示密码"}
            disabled={busy}
            onClick={() => (password ? onHide() : onReveal(account.id))}
          >
            {password ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="复制密码"
            disabled={busy}
            onClick={() => onCopy(account.id, "password")}
          >
            <Copy size={15} />
          </button>
        </div>
      </div>
      <div className="detail-field">
        <span>备用邮箱</span>
        <div>
          <strong>{account.recoveryEmail || "未设置"}</strong>
          <button
            type="button"
            className="icon-button"
            aria-label="复制备用邮箱"
            disabled={busy || !account.recoveryEmail}
            onClick={() => onCopy(account.id, "recovery")}
          >
            <Copy size={15} />
          </button>
        </div>
      </div>
      <div className="detail-totp">
        <div>
          <ShieldCheck size={17} />
          <span>动态验证码</span>
          <span className="small">{account.hasTotp ? `${code?.remaining ?? "—"}s` : "未设置"}</span>
        </div>
        <button
          type="button"
          className="code-copy"
          disabled={busy || !code}
          onClick={() => onCopy(account.id, "totp")}
          aria-label="复制动态验证码"
        >
          <strong>{displayCode(code?.code)}</strong>
          <Copy size={17} />
        </button>
        <div className="code-progress">
          <span style={{ width: `${((code?.remaining ?? 0) / 30) * 100}%` }} />
        </div>
        <p>{account.hasTotp ? "每 30 秒更新 · 点击验证码复制" : "在编辑账号中添加 2FA 密钥"}</p>
      </div>
      <div className="detail-field">
        <span>分组 / 备注</span>
        <strong>{account.group || "未分组"}</strong>
        <p className="notes-text">{account.notes || "还没有添加备注"}</p>
      </div>
      <div className="detail-actions">
        <button
          type="button"
          className="button subtle"
          onClick={() => onEdit(account.id)}
          disabled={busy}
        >
          <Edit3 size={15} /> 编辑账号
        </button>
        <button
          type="button"
          className="icon-button danger"
          onClick={() => onDelete(account.id)}
          aria-label="删除账号"
          disabled={busy}
        >
          <Trash2 size={17} />
        </button>
      </div>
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
          className="icon-button"
          type="button"
          aria-label="上一页"
          disabled={page === 0}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft size={16} />
        </button>
        <span>
          {page + 1} / {pages}
        </span>
        <button
          className="icon-button"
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
