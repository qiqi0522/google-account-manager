import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { run } from "@tauri-apps/cli";
import { Fingerprint } from "lucide-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// 与顶部导航共用指纹图案。保留圆角外的透明区域，让桌面和任务栏都能显示边缘。
const fingerprint = renderToStaticMarkup(
  createElement(Fingerprint, { size: 330, strokeWidth: 2.25, color: "url(#mint)" }),
);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="glass" x2=".4" y2="1">
      <stop stop-color="#34453e"/>
      <stop offset=".52" stop-color="#111915"/>
      <stop offset="1" stop-color="#060a08"/>
    </linearGradient>
    <linearGradient id="edge" x2=".4" y2="1">
      <stop stop-color="#9ebdad"/>
      <stop offset=".54" stop-color="#38483e"/>
      <stop offset="1" stop-color="#16241c"/>
    </linearGradient>
    <linearGradient id="mint" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="16" y2="24">
      <stop stop-color="#c0ffdf"/>
      <stop offset=".5" stop-color="#78f6ac"/>
      <stop offset="1" stop-color="#32dc82"/>
    </linearGradient>
  </defs>
  <rect x="14" y="14" width="484" height="484" rx="146" fill="url(#glass)" stroke="url(#edge)" stroke-width="6"/>
  <g transform="translate(91 91)">${fingerprint}</g>
</svg>`;

// Tauri 同时生成多平台资源，仅把本项目使用的 PNG 和多尺寸 ICO 放入源码目录。
const tauri = resolve(import.meta.dirname, "../src-tauri");
const staging = join(tauri, "target", "app-icons");
const input = join(staging, "fingerprint.svg");
await mkdir(staging, { recursive: true });
await writeFile(input, svg);
await run(["icon", input, "--output", staging]);
for (const file of ["icon.ico", "icon.png"]) {
  await copyFile(join(staging, file), join(tauri, "icons", file));
}
