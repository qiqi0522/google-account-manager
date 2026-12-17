import type { ExportResult, TableFormat } from "../types";
import { call } from "./client";

/**
 * 导出 Excel / CSV。`ids` 为 null 时导出全部账号，否则只导出这些账号（含所有分页）。
 * 用户在保存对话框取消时返回 null。
 */
export function exportTable(
  format: TableFormat,
  ids: string[] | null,
): Promise<ExportResult | null> {
  return call<ExportResult | null>("export_file", { format, ids });
}

/** 导出带口令的 .gamx 加密迁移包，口令至少 10 个字符。 */
export function exportPackage(
  ids: string[] | null,
  passphrase: string,
): Promise<ExportResult | null> {
  return call<ExportResult | null>("export_package", { ids, passphrase });
}

/** 导出本机加密备份，返回保存路径；取消时返回 null。 */
export function backupVault(): Promise<string | null> {
  return call<string | null>("backup_vault");
}

/** 选择备份并恢复，返回恢复前原库副本的路径；取消时返回 null。 */
export function restoreVault(): Promise<string | null> {
  return call<string | null>("restore_vault");
}
