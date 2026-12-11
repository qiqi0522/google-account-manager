import type { AccountSummary, View } from "./types";

/** Search only display fields, never password or authentication seeds. */
export function filterAccounts(
  accounts: AccountSummary[],
  view: View,
  query: string,
  group: string,
) {
  const keyword = query.trim().toLowerCase();
  return accounts.filter((account) => {
    if (view === "favorites" && !account.favorite) return false;
    if (view === "authenticator" && !account.hasTotp) return false;
    if (group && account.group !== group) return false;
    return [account.email, account.recoveryEmail, account.group, account.notes].some((field) =>
      field.toLowerCase().includes(keyword),
    );
  });
}

/** Format controlled IPC errors without exposing internals in the UI. */
export function errorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    if (error.code === "LocalProtection") return "请在创建数据时的电脑和 Windows 用户下打开";
    if ("message" in error && typeof error.message === "string") return error.message;
    const labels: Record<string, string> = {
      LegacyFormat: "不支持此旧版数据格式，请使用本地模式的备份",
      Database: "数据库操作失败，请检查磁盘空间或恢复备份",
      File: "文件操作失败，请检查文件权限和磁盘空间",
      Clipboard: "剪贴板暂时不可用，请稍后重试",
      Integrity: "数据校验失败，请恢复完整备份",
    };
    return labels[String(error.code)] ?? "操作失败，请重试或重启软件";
  }
  return "无法连接桌面服务，请在 Tauri 桌面窗口中使用";
}

/** Group digits for readability without changing copied TOTP contents. */
export function displayCode(code?: string) {
  return code ? `${code.slice(0, 3)} ${code.slice(3)}` : "— — —";
}

/** Display UTC timestamps in the current user's locale. */
export function displayDate(timestamp: number) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(timestamp * 1000));
}
