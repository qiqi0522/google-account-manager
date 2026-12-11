import {
  ChevronRight,
  Database,
  Fingerprint,
  Grid2X2,
  Settings2,
  ShieldCheck,
  Star,
} from "lucide-react";
import type { View } from "../types";

/** Navigation keeps Google account management and the authenticator in distinct views. */
export function Sidebar({
  view,
  total,
  favorites,
  codes,
  onView,
}: {
  view: View;
  total: number;
  favorites: number;
  codes: number;
  onView: (view: View) => void;
}) {
  const navigation = [
    { id: "accounts" as const, icon: Grid2X2, label: "账号工作台", count: total },
    { id: "authenticator" as const, icon: ShieldCheck, label: "2FA 验证器", count: codes },
    { id: "favorites" as const, icon: Star, label: "我的收藏", count: favorites },
  ];
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-icon">
          <Fingerprint size={25} />
        </div>
        <div>
          <b>账号管家</b>
          <span>ACCOUNT MANAGER</span>
        </div>
      </div>
      <span className="nav-caption">我的工作空间</span>
      <nav aria-label="主导航">
        {navigation.map(({ id, icon: Icon, label, count }) => (
          <button
            key={id}
            type="button"
            className={`nav-item ${view === id ? "active" : ""}`}
            onClick={() => onView(id)}
          >
            <Icon size={18} />
            <span>{label}</span>
            <small>{count}</small>
          </button>
        ))}
      </nav>
      <span className="nav-caption platform-caption">账号平台</span>
      <div className="platform-item">
        <span className="google-mark">G</span>
        <span>Google</span>
        <span className="dot" />
      </div>
      <p className="platform-note">
        更多平台将陆续接入
        <ChevronRight size={12} />
      </p>
      <div className="sidebar-bottom">
        <div className="local-card">
          <div className="local-orb">
            <Database size={24} />
          </div>
          <b>数据，只在此处。</b>
          <p>
            本地 SQLite · 加密存储
            <br />
            给每一个账号安心的归属
          </p>
          <span className="local-tag">
            <span className="dot" /> 本地账号管理
          </span>
        </div>
        <button
          className={`nav-item ${view === "settings" ? "active" : ""}`}
          type="button"
          onClick={() => onView("settings")}
        >
          <Settings2 size={18} />
          <span>设置与备份</span>
        </button>
        <div className="sidebar-version">
          <span className="mini-avatar">A</span>
          <div>
            <b>本地工作空间</b>
            <span>Google Edition · v0.1.4</span>
          </div>
          <span className="dot" />
        </div>
      </div>
    </aside>
  );
}
