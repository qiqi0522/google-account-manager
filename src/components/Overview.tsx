import { ArrowUpRight, ClipboardPaste, ShieldCheck, Star } from "lucide-react";
import { displayDate } from "../helpers";
import { type AccountStatus, type AccountSummary, STATUS_LABELS, type View } from "../types";

const STATUS_ORDER: AccountStatus[] = ["active", "attention", "disabled"];
/** 状态条里数量为 0 的分段仍保留一点宽度，避免标签被挤没。 */
const EMPTY_SEGMENT_WEIGHT = 0.4;
/** 渐变卡片底部的刻度条数量，纯装饰。 */
const TICK_COUNT = 28;

/** Real account counts drive the overview; the initial empty vault contains no seeded accounts. */
export function Overview({
  accounts,
  onImport,
  onView,
}: {
  accounts: AccountSummary[];
  onImport: () => void;
  onView: (view: View) => void;
}) {
  const total = accounts.length;
  const secured = accounts.filter((account) => account.hasTotp).length;
  const favorites = accounts.filter((account) => account.favorite).length;
  const groups = new Set(accounts.map((account) => account.group).filter(Boolean)).size;
  const platforms = new Set(accounts.map((account) => account.provider)).size;
  const latest = accounts.reduce((max, account) => Math.max(max, account.updatedAt), 0);
  const coverage = total ? Math.round((secured / total) * 100) : 0;
  const favoriteShare = total ? Math.round((favorites / total) * 100) : 0;

  return (
    <section className="overview" aria-label="账号概览">
      <div className="hero">
        <h1>
          你好，欢迎回来
          <span>让账号管理轻松一点。</span>
        </h1>
        <div className="hero-metric">
          <strong className="num">{total}</strong>
          <div>
            <b>
              个账号<em className="num">+{secured} 已开 2FA</em>
            </b>
            <span>
              {latest
                ? `覆盖 ${platforms} 个平台 · 最近更新于 ${displayDate(latest)}`
                : "还没有账号，先导入一批吧"}
            </span>
          </div>
        </div>
        <div className="status-bar">
          {STATUS_ORDER.map((status) => {
            const count = accounts.filter((account) => account.status === status).length;
            return (
              <div
                key={status}
                className={`status-segment ${status}`}
                style={{ flexGrow: count || EMPTY_SEGMENT_WEIGHT }}
              >
                <span className="status-track" data-empty={count === 0} />
                <span className="status-label">
                  {STATUS_LABELS[status]} <b className="num">{count}</b>
                </span>
              </div>
            );
          })}
        </div>
        <button type="button" className="button dark hero-import" onClick={onImport}>
          <ClipboardPaste size={16} />
          从剪贴板导入
        </button>
      </div>

      <article className="glow-card coverage">
        <div className="glow-head">
          <span className="ring-icon">
            <ShieldCheck size={18} />
          </span>
          <h3>
            2FA 覆盖
            <span>动态验证码</span>
          </h3>
          <button
            type="button"
            className="round-button dark"
            aria-label="查看动态验证码"
            onClick={() => onView("authenticator")}
          >
            <ArrowUpRight size={18} />
          </button>
        </div>
        <span className="glow-caption">已开启</span>
        <div className="glow-number">
          <strong className="num">{secured.toLocaleString("zh-CN")}</strong>
          <span className="num">/ {total}</span>
        </div>
        <Ticks ratio={coverage / 100} />
        <div className="glow-foot">
          <span>覆盖率</span>
          <b className="num">{coverage}%</b>
        </div>
      </article>

      <article className="glow-card favorites">
        <div className="glow-head">
          <span className="ring-icon">
            <Star size={18} />
          </span>
          <h3>
            我的收藏
            <span>常用账号</span>
          </h3>
          <button
            type="button"
            className="round-button dark"
            aria-label="查看收藏账号"
            onClick={() => onView("favorites")}
          >
            <ArrowUpRight size={18} />
          </button>
        </div>
        <span className="glow-caption">已收藏</span>
        <div className="glow-number">
          <strong className="num">{favorites.toLocaleString("zh-CN")}</strong>
          <span className="num">{groups} 个分组</span>
        </div>
        <Ticks ratio={favoriteShare / 100} />
        <div className="glow-foot">
          <span>占全部账号</span>
          <b className="num">{favoriteShare}%</b>
        </div>
      </article>
    </section>
  );
}

/** 刻度条按比例点亮，对应参考图卡片底部的细竖线。 */
function Ticks({ ratio }: { ratio: number }) {
  const lit = Math.round(ratio * TICK_COUNT);
  return (
    <div className="ticks" aria-hidden="true">
      {Array.from({ length: TICK_COUNT }, (_, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 刻度是固定数量的装饰元素，顺序不会变化。
        <i key={index} className={index < lit ? "lit" : ""} />
      ))}
    </div>
  );
}
