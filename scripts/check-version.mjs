// 校验版本号只有一个来源：package.json。
// - tauri.conf.json 必须引用 ../package.json，而不是另写一个版本
// - Cargo.toml 和 Cargo.lock 里的本项目版本必须与 package.json 相同（Cargo 只接受字面量）
// 作为 npm run check 的一部分执行，发版改了 package.json 却漏改 Cargo.toml 时会直接失败。
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const { version, name } = JSON.parse(read("package.json"));
const problems = [];

const tauriVersion = JSON.parse(read("src-tauri/tauri.conf.json")).version;
if (tauriVersion !== "../package.json") {
  problems.push(`src-tauri/tauri.conf.json 的 version 应为 "../package.json"，当前是 "${tauriVersion}"`);
}

const cargoVersion = read("src-tauri/Cargo.toml").match(/^\[package\][^[]*?^version\s*=\s*"([^"]+)"/m)?.[1];
if (cargoVersion !== version) {
  problems.push(`src-tauri/Cargo.toml 版本 ${cargoVersion} 与 package.json ${version} 不一致`);
}

const lockEntry = read("src-tauri/Cargo.lock").match(
  new RegExp(`name = "${name}"\\r?\\nversion = "([^"]+)"`),
)?.[1];
if (lockEntry !== version) {
  problems.push(
    `src-tauri/Cargo.lock 中 ${name} 版本 ${lockEntry} 与 package.json ${version} 不一致，改完 Cargo.toml 后运行一次 cargo check`,
  );
}

if (problems.length) {
  for (const problem of problems) console.error(`版本号不一致：${problem}`);
  process.exit(1);
}
console.log(`版本号一致：${version}`);
