import type { AccountCode, AccountInput, AccountSummary, CopyField, VaultStatus } from "../types";
import { call } from "./client";

/** 数据库与日志路径。 */
export function getStatus(): Promise<VaultStatus> {
  return call<VaultStatus>("get_status");
}

/** 账号摘要列表，不含密码和 2FA 密钥。 */
export function listAccounts(): Promise<AccountSummary[]> {
  return call<AccountSummary[]>("list_accounts");
}

/** 读取完整账号用于编辑，只在用户点“编辑”时调用。 */
export function getAccount(id: string): Promise<AccountInput> {
  return call<AccountInput>("get_account", { id });
}

/** 新增（`id` 为 null）或保存账号，返回账号 ID。 */
export function saveAccount(id: string | null, account: AccountInput): Promise<string> {
  return call<string>("save_account", { id, account });
}

export function deleteAccount(id: string): Promise<void> {
  return call("delete_account", { id });
}

export function toggleFavorite(id: string): Promise<void> {
  return call("toggle_favorite", { id });
}

/** 只修改备注（最多 4000 字），其他字段不经过界面。 */
export function updateNotes(id: string, notes: string): Promise<void> {
  return call("update_notes", { id, notes });
}

/** 明文密码，界面显示 15 秒后自动隐藏。 */
export function revealPassword(id: string): Promise<string> {
  return call<string>("reveal_password", { id });
}

/** 当前验证码与剩余秒数，一次最多 100 个。 */
export function getCodes(ids: string[]): Promise<AccountCode[]> {
  return call<AccountCode[]>("get_codes", { ids });
}

/** 在 Rust 内解密并写入系统剪贴板，值不经过界面。 */
export function copyField(id: string, field: CopyField): Promise<void> {
  return call("copy_field", { id, field });
}
