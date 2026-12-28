import measuredMetrics from "./platform-icon-metrics.json";

/** 图标随构建打包，不向外部网站发送运行时请求；来源记录在 assets/platforms/sources.json。 */
const assets = import.meta.glob<string>("./assets/platforms/*.{ico,png,svg,webp,gif}", {
  eager: true,
  import: "default",
  query: "?url",
});

const logos: Record<string, string> = Object.fromEntries(
  Object.entries(assets).map(([path, url]) => [
    path.replace(/^.*\//, "").replace(/\.[^.]+$/, ""),
    url,
  ]),
);

export function platformLogo(id: string): string | undefined {
  return Object.hasOwn(logos, id) ? logos[id] : undefined;
}

export interface PlatformIconMetrics {
  scale: number;
  x: number;
  y: number;
}

const opticalMetrics: Record<string, PlatformIconMetrics> = measuredMetrics;
const DEFAULT_METRICS: PlatformIconMetrics = { scale: 0.9333, x: 0, y: 0 };

/** 按图案的有效区域校准侧边栏图标，偏移量以展示区域的宽高为单位。 */
export function platformIconMetrics(id: string): PlatformIconMetrics {
  return Object.hasOwn(opticalMetrics, id) ? opticalMetrics[id] : DEFAULT_METRICS;
}
