/** Provider is explicit so later releases can add account platform adapters. */
export type Provider = "google";
export type AccountStatus = "active" | "attention" | "disabled";
export type View = "accounts" | "favorites" | "authenticator" | "settings";
export type CopyField = "email" | "password" | "recovery" | "totp" | "credentials" | "record";
export const COPY_LABELS: Record<CopyField, string> = {
  email: "账号",
  password: "密码",
  recovery: "备用邮箱",
  totp: "验证码",
  credentials: "账号与密码",
  record: "完整账号",
};
export interface VaultStatus {
  databasePath: string;
}
export interface AccountInput {
  provider: Provider;
  email: string;
  password: string;
  recoveryEmail: string;
  totpSecret: string;
  group: string;
  status: AccountStatus;
  notes: string;
  favorite: boolean;
}
export interface AccountSummary extends Omit<AccountInput, "password" | "totpSecret"> {
  id: string;
  hasTotp: boolean;
  updatedAt: number;
}
export interface ImportPreview {
  previewId: string;
  sourceName?: string | null;
  valid: number;
  duplicates: number;
  emails: string[];
  errors: { line: number; message: string }[];
}
export interface ImportResult {
  added: number;
  updated: number;
  skipped: number;
}
export interface AccountCode {
  id: string;
  code: string;
  remaining: number;
}

export const EMPTY_ACCOUNT: AccountInput = {
  provider: "google",
  email: "",
  password: "",
  recoveryEmail: "",
  totpSecret: "",
  group: "",
  status: "active",
  notes: "",
  favorite: false,
};
export const STATUS_LABELS: Record<AccountStatus, string> = {
  active: "正常",
  attention: "待检查",
  disabled: "停用",
};
