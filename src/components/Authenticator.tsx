import { Copy, Edit3, ShieldCheck } from "lucide-react";
import { displayCode } from "../helpers";
import { platformOf } from "../platforms";
import type { AccountCode, AccountSummary, CopyField } from "../types";
import { GroupSummary } from "./GroupSummary";
import { PlatformMark } from "./PlatformMark";

/** Dedicated authenticator reuses encrypted account seeds; seeds never enter this view. */
export function Authenticator({
  accounts,
  codes,
  onCopy,
  onEdit,
  busy,
}: {
  accounts: AccountSummary[];
  codes: Record<string, AccountCode>;
  busy: boolean;
  onCopy: (id: string, field: CopyField) => void;
  onEdit: (id: string) => void;
}) {
  if (!accounts.length)
    return (
      <div className="empty-state">
        <div className="empty-icon">
          <ShieldCheck size={30} />
        </div>
        <h3>你的本地 2FA 验证器</h3>
        <p>
          导入带密钥的账号，或在编辑账号中添加 2FA 密钥。
          <br />
          验证码会在此处自动生成和刷新。
        </p>
      </div>
    );
  return (
    <div className="auth-grid">
      {accounts.map((account) => {
        const code = codes[account.id];
        return (
          <article className="auth-card" key={account.id}>
            <div className="auth-card-top">
              <PlatformMark platform={account.provider} />
              <div>
                <b>{account.email}</b>
                <span>
                  <GroupSummary account={account} fallback={platformOf(account.provider).name} />
                </span>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label={`编辑 ${account.email}`}
                onClick={() => onEdit(account.id)}
                disabled={busy}
              >
                <Edit3 size={15} />
              </button>
            </div>
            <button
              type="button"
              className="auth-code"
              aria-label={`复制 ${account.email} 验证码`}
              onClick={() => onCopy(account.id, "totp")}
              disabled={!code || busy}
            >
              <strong className="num">{displayCode(code?.code)}</strong>
              <Copy size={19} />
            </button>
            <div className="auth-card-bottom">
              <span>
                <span className="dot" /> 6 位 · 30 秒
              </span>
              <b className="num">{code?.remaining ?? "—"}s</b>
            </div>
            <div className="code-progress">
              <span style={{ width: `${((code?.remaining ?? 0) / 30) * 100}%` }} />
            </div>
          </article>
        );
      })}
    </div>
  );
}
