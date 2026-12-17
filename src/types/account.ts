/** 账号本身的数据结构，与 Rust `model.rs` 的 AccountInput / AccountSummary 对应。 */

/** 平台 ID，取值见 shared/platforms.json；邮箱可自动识别，网站账号由用户选择平台。 */
export type Provider = string;
export type AccountStatus = "active" | "attention" | "disabled";

/** 新增、编辑时提交给 Rust 的完整账号，含密码和 2FA 密钥。 */
export interface AccountInput {
  provider: Provider;
  /** 兼容既有 IPC 字段名：邮箱平台填写邮箱，网站平台可填写邮箱、手机号或用户名。 */
  email: string;
  password: string;
  recoveryEmail: string;
  totpSecret: string;
  /** 保持旧版的单个分组名，后续名称按加入顺序存放在 extraGroups。 */
  group: string;
  extraGroups?: string[];
  status: AccountStatus;
  notes: string;
  favorite: boolean;
}

/** 列表展示用的摘要，不含密码和 2FA 密钥。 */
export interface AccountSummary extends Omit<AccountInput, "password" | "totpSecret"> {
  id: string;
  hasTotp: boolean;
  updatedAt: number;
}

/** 某个账号当前的验证码与剩余秒数。 */
export interface AccountCode {
  id: string;
  code: string;
  remaining: number;
}

export type CopyField = "email" | "password" | "recovery" | "totp" | "credentials" | "record";

export const COPY_LABELS: Record<CopyField, string> = {
  email: "账号",
  password: "密码",
  recovery: "备用邮箱",
  totp: "验证码",
  credentials: "账号与密码",
  record: "完整账号",
};

export const STATUS_LABELS: Record<AccountStatus, string> = {
  active: "正常",
  attention: "待检查",
  disabled: "停用",
};

export const EMPTY_ACCOUNT: AccountInput = {
  provider: "auto",
  email: "",
  password: "",
  recoveryEmail: "",
  totpSecret: "",
  group: "",
  status: "active",
  notes: "",
  favorite: false,
};
