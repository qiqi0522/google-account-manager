/** 导入导出相关类型，与 Rust `importer.rs`、`commands.rs` 的返回结构对应。 */

/** Rust 生成的导入预览快照，只含邮箱和统计，不含密码。 */
export interface ImportPreview {
  previewId: string;
  sourceName?: string | null;
  valid: number;
  /** 有效记录中已识别的可选字段数量，不传回辅助邮箱或密钥原文。 */
  recoveryCount?: number;
  totpCount?: number;
  duplicates: number;
  emails: string[];
  /** 与 emails 一一对应的平台 ID。 */
  providers?: string[];
  errors: { line: number; message: string }[];
}

/** 重复账号处理：跳过保留现有，或更新密码、备用邮箱和 2FA 密钥。 */
export type ImportMode = "skip" | "update";

export interface ImportResult {
  added: number;
  updated: number;
  skipped: number;
}

export type TableFormat = "xlsx" | "csv";
export type ExportFormat = TableFormat | "package";
/** 导出全部账号，或当前筛选结果（含所有分页）。 */
export type ExportScope = "all" | "filtered";

export interface ExportResult {
  path: string;
  count: number;
}
