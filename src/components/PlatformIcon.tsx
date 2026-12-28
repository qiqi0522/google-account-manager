import { Mail } from "lucide-react";
import type { CSSProperties } from "react";
import { platformIconMetrics, platformLogo } from "../platform-icons";

// 这些官网图标自带方形底色，圆形裁切后与侧边栏的圆形底面保持一致。
const ROUND_TILE_PLATFORMS = new Set([
  "yahoo",
  "aol",
  "gmx",
  "douyin",
  "tiktok",
  "alipay",
  "taobao",
  "jd",
  "xiaohongshu",
  "instagram",
  "x",
  "amazon",
  "linkedin",
  "189",
]);

/** 使用原始品牌图片；“其他”和未知平台使用通用邮箱符号。 */
export function PlatformIcon({
  platform,
  size = 24,
  appearance = "default",
}: {
  platform: string;
  size?: number;
  appearance?: "default" | "rail";
}): React.JSX.Element {
  const source = platformLogo(platform);
  const icon = source ? (
    <img
      className={`platform-logo${ROUND_TILE_PLATFORMS.has(platform) ? " is-round-tile" : ""}`}
      src={source}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      draggable={false}
      data-platform={platform}
    />
  ) : (
    <Mail className="platform-fallback" size={size} aria-hidden="true" />
  );
  if (appearance !== "rail") return icon;
  const metrics = platformIconMetrics(platform);
  const style = {
    width: size,
    height: size,
    "--logo-image-size": `${size * metrics.scale}px`,
    "--logo-offset-x": `${size * metrics.x}px`,
    "--logo-offset-y": `${size * metrics.y}px`,
  } as CSSProperties;
  return (
    <span className="platform-icon-optical" style={style}>
      {icon}
    </span>
  );
}
