import rules from "../shared/platforms.json";

/**
 * 平台信息与识别规则。规则文件和 Rust（src-tauri/src/platform.rs）共用，
 * 保存和导入时以 Rust 的识别结果为准；界面这边只用于展示和编辑时的“将识别为”提示。
 */
export interface PlatformInfo {
  id: string;
  name: string;
  color: string;
  kind: "email" | "website";
}

interface PlatformRule extends Omit<PlatformInfo, "kind"> {
  kind?: string;
  aliases?: string[];
  domains?: string[];
  domainPrefixes?: string[];
}

/** 保存时让 Rust 按邮箱域名识别。 */
export const AUTO_PLATFORM = "auto";
export const OTHER_PLATFORM = "other";

const RULES: PlatformRule[] = rules.platforms;
const MAIL_RULES = RULES.filter((platform) => platform.kind !== "website");
const PLATFORM_SEARCH_TERMS = new Map(
  RULES.map(({ id, name, aliases = [] }) => [
    id,
    [id, name, ...aliases].map((term) => term.toLowerCase()),
  ]),
);
export const PLATFORMS: PlatformInfo[] = RULES.map(({ id, name, color, kind }) => ({
  id,
  name,
  color,
  kind: kind === "website" ? "website" : "email",
}));
const FALLBACK = PLATFORMS.find((p) => p.id === OTHER_PLATFORM) ?? {
  id: OTHER_PLATFORM,
  name: "其他",
  color: "#8b9099",
  kind: "email",
};

/** 平台 ID → 展示信息；未知 ID（例如更新版本写入的数据）按“其他”展示。 */
export function platformOf(id: string): PlatformInfo {
  return PLATFORMS.find((p) => p.id === id) ?? FALLBACK;
}

/** 搜索与表格导入共用平台名称和别名，包括 muse.ai 这类域名别名。 */
export function platformMatches(id: string, keyword: string): boolean {
  const terms = PLATFORM_SEARCH_TERMS.get(id) ?? PLATFORM_SEARCH_TERMS.get(OTHER_PLATFORM);
  const search = keyword.trim().toLowerCase();
  return terms?.some((term) => term.includes(search)) ?? false;
}

/** 网站账号允许邮箱、手机号或用户名，平台由用户明确选择。 */
export function isWebsitePlatform(id: string): boolean {
  return platformOf(id).kind === "website";
}

/** 网站账号按平台区分；邮箱账号保留既有身份规则，与 Rust 的索引保持一致。 */
export function platformIdentity(provider: string, login: string): string {
  return isWebsitePlatform(provider) ? `website:${provider}\u0000${login}` : login;
}

/** 与 Rust `platform::detect` 相同的规则：先精确匹配域名，再按前缀匹配，都不命中为“其他”。 */
export function detectPlatform(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 0) return OTHER_PLATFORM;
  const domain = email
    .slice(at + 1)
    .trim()
    .toLowerCase();
  const exact = MAIL_RULES.find((p) => p.domains?.includes(domain));
  if (exact) return exact.id;
  const prefixed = MAIL_RULES.find((p) =>
    p.domainPrefixes?.some((prefix) => domain.startsWith(prefix)),
  );
  return prefixed?.id ?? OTHER_PLATFORM;
}

/**
 * 平台的排序位置：按 shared/platforms.json 中的顺序，“其他”和未知平台排在最后。
 * 想调整平台在列表里的先后，改规则文件里的顺序即可。
 */
export function platformRank(id: string): number {
  const index = PLATFORMS.findIndex((p) => p.id === id);
  return index < 0 || id === OTHER_PLATFORM ? PLATFORMS.length : index;
}

/** 两端共用的识别样例，供单元测试使用。 */
export const PLATFORM_EXAMPLES: { email: string; platform: string }[] = rules.examples;
