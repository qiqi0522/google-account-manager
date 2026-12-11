// npm ci / npm install 后自动执行（package.json 的 prepare 脚本）：
// 让 Git 使用仓库内的 .githooks，提交前自动跑检查。
// 不在 Git 仓库里（例如 CI 下载的源码包）时直接跳过，不影响安装。
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

if (!existsSync(".git")) {
  console.log("未检测到 .git，跳过 Git Hook 配置");
  process.exit(0);
}
try {
  execFileSync("git", ["config", "core.hooksPath", ".githooks"], { stdio: "inherit" });
  console.log("已启用 .githooks（提交信息格式检查与提交前检查）");
} catch (error) {
  // 没装 Git 时安装依赖仍应成功，只提示手动配置。
  console.warn("Git Hook 配置失败，可手动执行：git config core.hooksPath .githooks");
  console.warn(error instanceof Error ? error.message : String(error));
}
