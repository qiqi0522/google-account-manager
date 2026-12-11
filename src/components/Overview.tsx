import { ArrowUpRight, ClipboardPaste, FolderClosed, ShieldCheck, Star, Users } from "lucide-react";
import type { AccountSummary } from "../types";

/** Real account counts drive the overview; the initial empty vault contains no seeded accounts. */
export function Overview({
  accounts,
  onImport,
}: {
  accounts: AccountSummary[];
  onImport: () => void;
}) {
  const secured = accounts.filter((account) => account.hasTotp).length;
  const groups = new Set(accounts.map((account) => account.group).filter(Boolean)).size;
  const favorites = accounts.filter((account) => account.favorite).length;
  return (
    <>
      <section className="welcome-panel">
        <div className="welcome-copy">
          <span className="eyebrow">A LITTLE ORDER, A LOT OF PEACE.</span>
          <h1>
            你好，让账号管理轻松一点<span>✦</span>
          </h1>
          <p>常用账号、动态验证码，在一个安心的空间里。</p>
          <button type="button" className="button dark compact" onClick={onImport}>
            <ClipboardPaste size={15} /> 从剪贴板导入
            <ArrowUpRight size={15} />
          </button>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <div className="glass-square square-back" />
          <div className="glass-square square-front">
            <ShieldCheck size={62} strokeWidth={1.1} />
          </div>
          <span className="floating-dot dot-one" />
          <span className="floating-dot dot-two" />
          <span className="art-label">SAFE & ORGANIZED</span>
        </div>
      </section>
      <section className="stats-grid" aria-label="账号概览">
        <div className="stat-card stat-lime">
          <div className="stat-top">
            <span className="stat-symbol">
              <Users size={18} />
            </span>
            <span>全部账号</span>
            <ArrowUpRight size={16} />
          </div>
          <div className="stat-number">
            {accounts.length.toString().padStart(2, "0")}
            <span>个账号</span>
          </div>
          <div className="stat-bottom">
            <span className="dot" /> Google 账号集中管理
          </div>
          <div className="stat-blur" />
        </div>
        <div className="stat-card stat-peach">
          <div className="stat-top">
            <span className="stat-symbol">
              <ShieldCheck size={18} />
            </span>
            <span>2FA 已设置</span>
            <ArrowUpRight size={16} />
          </div>
          <div className="stat-number">
            {secured.toString().padStart(2, "0")}
            <span>个账号</span>
          </div>
          <div className="stat-bottom">
            <span className="dot" /> 本地生成动态验证码
          </div>
          <div className="stat-blur" />
        </div>
        <div className="stat-card stat-plain">
          <div className="stat-top">
            <span className="stat-symbol">
              <FolderClosed size={18} />
            </span>
            <span>账号分组</span>
          </div>
          <div className="stat-number">
            {groups.toString().padStart(2, "0")}
            <span>个分组</span>
          </div>
          <div className="stat-bottom">井然有序，各归其位</div>
        </div>
        <div className="stat-card stat-plain">
          <div className="stat-top">
            <span className="stat-symbol">
              <Star size={18} />
            </span>
            <span>我的收藏</span>
          </div>
          <div className="stat-number">
            {favorites.toString().padStart(2, "0")}
            <span>个账号</span>
          </div>
          <div className="stat-bottom">重要账号，随手可得</div>
        </div>
      </section>
    </>
  );
}
