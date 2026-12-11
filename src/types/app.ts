/** 应用外壳与本地环境相关类型。 */

export type View = "accounts" | "favorites" | "authenticator" | "settings";

export interface VaultStatus {
  databasePath: string;
  /** 诊断日志文件位置；日志目录无法创建时为空。 */
  logPath?: string | null;
}
