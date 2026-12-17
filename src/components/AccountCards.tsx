import { ArrowUpRight, ShieldCheck, Star, StickyNote, Trash2 } from "lucide-react";
import { displayDate } from "../helpers";
import { platformOf } from "../platforms";
import { type AccountSummary, STATUS_LABELS } from "../types";
import { GroupSummary } from "./GroupSummary";
import { PlatformMark } from "./PlatformMark";

/** 卡片：点击查看详情，右上角收藏与删除（删除会先弹确认）；复制等操作在右侧详情里。 */
export function AccountCards({
  accounts,
  selected,
  busy,
  onSelect,
  onFavorite,
  onDelete,
}: {
  accounts: AccountSummary[];
  selected: string | null;
  busy: boolean;
  onSelect: (id: string) => void;
  onFavorite: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="account-grid" data-testid="account-grid">
      {accounts.map((account) => (
        <article
          key={account.id}
          className={`account-card status-${account.status} ${selected === account.id ? "is-selected" : ""}`}
        >
          <button
            type="button"
            className="card-select"
            aria-label={`查看账号 ${account.email}`}
            aria-pressed={selected === account.id}
            onClick={() => onSelect(account.id)}
          >
            <span className="card-topline">
              <PlatformMark platform={account.provider} size={40} />
              <span className="card-provider">
                {platformOf(account.provider).name} 账号
                <small>
                  <GroupSummary account={account} />
                </small>
              </span>
            </span>
            <strong className="card-email">{account.email}</strong>
            <span
              className={`card-notes ${account.notes ? "" : "is-empty"}`}
              title={account.notes || undefined}
            >
              <StickyNote size={13} />
              <span>{account.notes || "暂无备注"}</span>
            </span>
            <span className="card-bottom">
              <span className={`status-tag ${account.status}`}>
                <span className="dot" />
                {STATUS_LABELS[account.status]}
              </span>
              <span className={`totp-badge ${account.hasTotp ? "enabled" : ""}`}>
                <ShieldCheck size={13} />
                {account.hasTotp ? "2FA" : "无 2FA"}
              </span>
              <span className="card-date num">{displayDate(account.updatedAt)}</span>
              <span className="card-arrow" aria-hidden="true">
                <ArrowUpRight size={15} />
              </span>
            </span>
          </button>
          <span className="card-corner">
            <button
              type="button"
              className="card-round card-delete"
              aria-label={`删除 ${account.email}`}
              title="删除账号"
              disabled={busy}
              onClick={() => onDelete(account.id)}
            >
              <Trash2 size={15} />
            </button>
            <button
              type="button"
              className={`card-round favorite-button ${account.favorite ? "is-favorite" : ""}`}
              aria-label={`${account.favorite ? "取消收藏" : "收藏"} ${account.email}`}
              disabled={busy}
              onClick={() => onFavorite(account.id)}
            >
              <Star size={15} fill={account.favorite ? "currentColor" : "none"} />
            </button>
          </span>
        </article>
      ))}
    </div>
  );
}
