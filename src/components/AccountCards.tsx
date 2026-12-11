import { ArrowUpRight, ShieldCheck, Star } from "lucide-react";
import { displayDate } from "../helpers";
import { type AccountSummary, STATUS_LABELS } from "../types";

/** Cards expose selection and favorites; credential and destructive actions live in details. */
export function AccountCards({
  accounts,
  selected,
  busy,
  onSelect,
  onFavorite,
}: {
  accounts: AccountSummary[];
  selected: string | null;
  busy: boolean;
  onSelect: (id: string) => void;
  onFavorite: (id: string) => void;
}) {
  return (
    <div className="account-grid" data-testid="account-grid">
      {accounts.map((account) => (
        <article
          key={account.id}
          className={`account-card ${selected === account.id ? "is-selected" : ""}`}
        >
          <button
            type="button"
            className="card-select"
            aria-label={`查看账号 ${account.email}`}
            aria-pressed={selected === account.id}
            onClick={() => onSelect(account.id)}
          >
            <span className="card-topline">
              <span className="account-avatar">{account.email[0]?.toUpperCase()}</span>
              <span className="card-provider">Google 账号</span>
            </span>
            <strong className="card-email">{account.email}</strong>
            <span className="card-recovery">{account.recoveryEmail || "未设置备用邮箱"}</span>
            <span className="card-tags">
              <span className="group-tag">{account.group || "未分组"}</span>
              <span className={`status-tag ${account.status}`}>
                <span className="dot" />
                {STATUS_LABELS[account.status]}
              </span>
            </span>
            <span className="card-bottom">
              <span className={`totp-badge ${account.hasTotp ? "enabled" : ""}`}>
                <ShieldCheck size={14} />
                {account.hasTotp ? "2FA 已设置" : "未设置 2FA"}
              </span>
              <span>{displayDate(account.updatedAt)}</span>
            </span>
            <span className="card-detail-link">
              {selected === account.id ? "正在查看详情" : "查看详情"}
              <ArrowUpRight size={13} />
            </span>
          </button>
          <button
            type="button"
            className={`icon-button card-favorite favorite-button ${account.favorite ? "is-favorite" : ""}`}
            aria-label={`${account.favorite ? "取消收藏" : "收藏"} ${account.email}`}
            disabled={busy}
            onClick={() => onFavorite(account.id)}
          >
            <Star size={16} fill={account.favorite ? "currentColor" : "none"} />
          </button>
        </article>
      ))}
    </div>
  );
}
