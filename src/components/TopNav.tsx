import {
  ClipboardPaste,
  Fingerprint,
  LayoutGrid,
  Settings2,
  ShieldCheck,
  Star,
} from "lucide-react";
import type { View } from "../types";

/** 顶部胶囊导航：当前页为黑色胶囊，其余为白色描边胶囊。 */
export function TopNav({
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
    { id: "accounts" as const, icon: LayoutGrid, label: "账号工作台", count: total },
    { id: "authenticator" as const, icon: ShieldCheck, label: "2FA 验证器", count: codes },
    { id: "favorites" as const, icon: Star, label: "我的收藏", count: favorites },
    { id: "settings" as const, icon: Settings2, label: "设置与备份", count: null },
  ];
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-icon">
          <Fingerprint size={20} />
        </span>
        <b>账号管家</b>
      </div>
      <nav className="top-nav" aria-label="主导航">
        {navigation.map(({ id, icon: Icon, label, count }) => (
          <button
            key={id}
            type="button"
            className={`nav-pill ${view === id ? "active" : ""}`}
            aria-current={view === id ? "page" : undefined}
            onClick={() => onView(id)}
          >
            <Icon size={16} />
            <span>{label}</span>
            {count !== null && <small className="num">{count}</small>}
          </button>
        ))}
      </nav>
      <div className="topbar-right">
        <span className="status-chip">
          <ClipboardPaste size={14} />
          自动识别剪贴板
        </span>
        <span className="status-chip">
          <ShieldCheck size={14} />
          本地加密
        </span>
      </div>
    </header>
  );
}
