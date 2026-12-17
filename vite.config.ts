import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// 版本号唯一来源是 package.json，构建时注入界面；Cargo.toml 由 scripts/check-version.mjs 校验一致。
const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  define: { __APP_VERSION__: JSON.stringify(version) },
  server: {
    port: 1420,
    strictPort: true,
    watch: { ignored: ["**/src-tauri/**", "**/release/**", "**/docs/**"] },
  },
  build: { target: "es2022" },
});
