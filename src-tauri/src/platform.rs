//! 账号平台识别。规则来自仓库根目录的 `shared/platforms.json`，界面 `src/platforms.ts` 读同一份文件，
//! 两端用文件里的 `examples` 做同样的测试，保证识别结果一致。

use std::{panic::Location, sync::LazyLock};

use serde::Deserialize;

use crate::diagnostics;

/// 保存或导入时平台留空或填 `auto`，表示按邮箱域名自动识别。
pub const AUTO: &str = "auto";
/// 识别不出时的归类，例如企业自有域名。
pub const OTHER: &str = "other";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Platform {
    id: String,
    name: String,
    #[serde(default)]
    kind: String,
    #[serde(default)]
    aliases: Vec<String>,
    #[serde(default)]
    domains: Vec<String>,
    #[serde(default)]
    domain_prefixes: Vec<String>,
}

#[derive(Deserialize)]
struct Rules {
    platforms: Vec<Platform>,
}

const RULES_JSON: &str = include_str!("../../shared/platforms.json");

/// 规则在编译时嵌入。万一文件格式有误（单元测试会拦住），记录日志并退化为全部归为“其他”，而不是让程序崩溃。
static PLATFORMS: LazyLock<Vec<Platform>> = LazyLock::new(|| {
    serde_json::from_str::<Rules>(RULES_JSON)
        .map(|rules| rules.platforms)
        .unwrap_or_else(|error| {
            diagnostics::record("ERROR", "Internal", &error, Location::caller());
            Vec::new()
        })
});

/// 按邮箱域名识别平台，返回平台 ID。邮箱应已规范化为小写。
pub fn detect(email: &str) -> &'static str {
    let Some((_, domain)) = email.rsplit_once('@') else {
        return OTHER;
    };
    let domain = domain.trim().to_ascii_lowercase();
    let platforms = &*PLATFORMS;
    platforms
        .iter()
        .filter(|p| p.kind != "website")
        .find(|p| p.domains.contains(&domain))
        .or_else(|| {
            platforms.iter().filter(|p| p.kind != "website").find(|p| {
                p.domain_prefixes
                    .iter()
                    .any(|prefix| domain.starts_with(prefix.as_str()))
            })
        })
        .map_or(OTHER, |p| p.id.as_str())
}

/// 把用户或表格填写的平台（ID、显示名或别名，不区分大小写）换成平台 ID；不认识时返回 None。
pub fn resolve(input: &str) -> Option<&'static str> {
    let wanted = input.trim().to_lowercase();
    if wanted.is_empty() {
        return None;
    }
    // 先匹配稳定 ID，避免新增网站的别名覆盖既有邮箱 ID（例如 qq）。
    if let Some(platform) = PLATFORMS.iter().find(|p| p.id == wanted) {
        return Some(platform.id.as_str());
    }
    PLATFORMS
        .iter()
        .find(|p| {
            p.id == wanted
                || p.name.to_lowercase() == wanted
                || p.aliases.iter().any(|alias| alias.to_lowercase() == wanted)
        })
        .map(|p| p.id.as_str())
}

/// 网站账号由用户选择平台，不根据登录邮箱猜测网站来源。
pub fn is_website(provider: &str) -> bool {
    PLATFORMS
        .iter()
        .any(|p| p.id == provider && p.kind == "website")
}

/// 网站账号按“平台 + 登录名”去重；邮箱身份保持原值，兼容现有数据库的 HMAC 索引。
pub fn identity(provider: &str, login: &str) -> String {
    if is_website(provider) {
        format!("website:{provider}\0{login}")
    } else {
        login.to_owned()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(Deserialize)]
    struct Example {
        email: String,
        platform: String,
    }

    #[derive(Deserialize)]
    struct WithExamples {
        examples: Vec<Example>,
    }

    #[test]
    fn the_rules_file_parses_and_includes_the_fallback_platform() {
        let rules: Rules = serde_json::from_str(RULES_JSON).unwrap();
        assert!(rules.platforms.iter().any(|p| p.id == OTHER));
        assert!(rules.platforms.iter().any(|p| p.id == "google"));
        let mut ids: Vec<_> = rules.platforms.iter().map(|p| p.id.as_str()).collect();
        ids.sort_unstable();
        ids.dedup();
        assert_eq!(ids.len(), rules.platforms.len(), "平台 ID 不能重复");
        assert!(!ids.contains(&AUTO), "auto 是保留值");
    }

    #[test]
    fn shared_examples_are_detected_as_documented() {
        let examples: WithExamples = serde_json::from_str(RULES_JSON).unwrap();
        assert!(!examples.examples.is_empty());
        for example in examples.examples {
            assert_eq!(
                detect(&example.email),
                example.platform,
                "{}",
                example.email
            );
        }
    }

    #[test]
    fn names_ids_and_aliases_resolve_case_insensitively() {
        assert_eq!(resolve("Google"), Some("google"));
        assert_eq!(resolve(" gmail "), Some("google"));
        assert_eq!(resolve("OUTLOOK"), Some("microsoft"));
        for name in ["Muse", "muse.ai", "Muse AI"] {
            assert_eq!(resolve(name), Some("muse"));
        }
        assert!(is_website("muse"));
        assert_eq!(resolve("网易邮箱"), Some("netease"));
        assert_eq!(resolve("其他"), Some(OTHER));
        assert_eq!(resolve("myspace"), None);
        assert_eq!(resolve(""), None);
        assert_eq!(detect("no-at-sign"), OTHER);
    }
}
