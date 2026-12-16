import { Copy, MoreHorizontal } from "lucide-react";
import { type CSSProperties, useId, useRef, useState } from "react";
import type { AccountSummary, CopyField } from "../types";

/** Visible login shortcuts keep credentials in Rust and place secondary fields in a native popover. */
export function CopyActions({
  account,
  busy,
  onCopy,
}: {
  account: AccountSummary;
  busy: boolean;
  onCopy: (id: string, field: CopyField) => void;
}) {
  const id = useId();
  const popover = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<CSSProperties>();
  function copy(field: CopyField) {
    popover.current?.hidePopover();
    onCopy(account.id, field);
  }
  return (
    <div className="login-copy-actions">
      <button
        type="button"
        className="copy-shortcut"
        disabled={busy}
        aria-label={`复制账号 ${account.email}`}
        onClick={() => onCopy(account.id, "email")}
      >
        <Copy size={14} />
        复制账号
      </button>
      <button
        type="button"
        className="copy-shortcut"
        disabled={busy}
        aria-label={`复制密码 ${account.email}`}
        onClick={() => onCopy(account.id, "password")}
      >
        <Copy size={14} />
        复制密码
      </button>
      <button
        type="button"
        className="copy-shortcut"
        disabled={busy}
        aria-label={`更多复制 ${account.email}`}
        popoverTarget={id}
        onClick={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          // 让浏览器按实际内容排版，朝剩余空间较大的一侧展开。
          const below = window.innerHeight - bounds.bottom;
          const gap = 8;
          setPosition({
            right: window.innerWidth - bounds.right,
            ...(bounds.top > below
              ? { bottom: window.innerHeight - bounds.top + gap }
              : { top: bounds.bottom + gap }),
            maxHeight: Math.max(bounds.top, below) - gap - 12,
          });
        }}
      >
        <MoreHorizontal size={15} />
        更多
      </button>
      <div id={id} ref={popover} popover="auto" className="copy-options" style={position}>
        <span className="copy-options-label">选择要复制的信息</span>
        <button
          type="button"
          disabled={busy || !account.recoveryEmail}
          onClick={() => copy("recovery")}
        >
          <Copy size={14} />
          复制备用邮箱
        </button>
        <button type="button" disabled={busy || !account.hasTotp} onClick={() => copy("totp")}>
          <Copy size={14} />
          复制验证码
        </button>
        <button type="button" disabled={busy} onClick={() => copy("credentials")}>
          <Copy size={14} />
          复制账号与密码
        </button>
        <button
          type="button"
          disabled={busy}
          aria-label="复制完整账号"
          onClick={() => copy("record")}
        >
          <Copy size={14} />
          <span>
            复制完整账号<small>四段格式，包含密码和 2FA 密钥</small>
          </span>
        </button>
      </div>
    </div>
  );
}
