import type { CSSProperties } from "react";
import { platformOf } from "../platforms";
import { PlatformIcon } from "./PlatformIcon";

const LOGO_SIZE_RATIO = 0.68;

/** 统一展示本地品牌图标，白色底面保证选中状态下仍保留品牌原色。 */
export function PlatformMark({ platform, size = 28 }: { platform: string; size?: number }) {
  const info = platformOf(platform);
  const style = { "--platform-color": info.color, width: size, height: size } as CSSProperties;
  return (
    <span className="platform-mark" style={style} title={info.name}>
      <PlatformIcon platform={info.id} size={Math.round(size * LOGO_SIZE_RATIO)} />
    </span>
  );
}

/** 文字形式的平台标签，用在卡片和详情里。 */
export function PlatformTag({ platform }: { platform: string }) {
  const info = platformOf(platform);
  const style = { "--platform-color": info.color } as CSSProperties;
  return (
    <span className="platform-tag" style={style}>
      <span className="platform-dot" />
      {info.name}
    </span>
  );
}
