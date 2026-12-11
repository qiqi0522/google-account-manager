import { Layers } from "lucide-react";
import type { CSSProperties } from "react";
import { PlatformIcon } from "./PlatformIcon";

const RAIL_LOGO_SIZE = 30;
const RAIL_ACTION_SIZE = 24;

interface Category {
  id: string;
  name: string;
  color: string;
  count: number;
}

/**
 * 左侧账号分类栏：按平台分类，每项是平台色图标 + 名称 + 数量。
 * 点击只看该平台，再点一次回到全部；数量按当前页面（全部 / 收藏 / 验证器）统计。
 */
export function CategoryRail({
  categories,
  total,
  active,
  onPick,
}: {
  categories: Category[];
  total: number;
  active: string;
  onPick: (platform: string) => void;
}) {
  return (
    <nav className="rail" aria-label="账号分类">
      <RailItem
        label="全部"
        count={total}
        pressed={active === ""}
        onClick={() => onPick("")}
        icon={<Layers size={RAIL_ACTION_SIZE} />}
      />
      {categories.length > 0 && <span className="rail-divider" aria-hidden="true" />}
      {categories.map((category) => (
        <RailItem
          key={category.id}
          label={category.name}
          count={category.count}
          pressed={active === category.id}
          onClick={() => onPick(active === category.id ? "" : category.id)}
          color={category.color}
          icon={<PlatformIcon platform={category.id} size={RAIL_LOGO_SIZE} appearance="rail" />}
        />
      ))}
    </nav>
  );
}

function RailItem({
  label,
  count,
  pressed,
  onClick,
  icon,
  color,
}: {
  label: string;
  count: number;
  pressed: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  color?: string;
}) {
  const style = color ? ({ "--platform-color": color } as CSSProperties) : undefined;
  return (
    <button
      type="button"
      className={`rail-item ${pressed ? "active" : ""}`}
      aria-pressed={pressed}
      aria-label={`${label}，${count} 个账号`}
      title={`${label} · ${count} 个账号`}
      onClick={onClick}
      style={style}
    >
      <span className={`rail-icon ${color ? "is-platform" : ""}`}>
        {icon}
        <span className="rail-count num">{count}</span>
      </span>
      <span className="rail-label">{label}</span>
    </button>
  );
}
