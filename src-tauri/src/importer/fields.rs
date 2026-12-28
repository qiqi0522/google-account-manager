//! 标签只在行首或字段边界识别，密码内的逗号、冒号、等号等按字面保留。
#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum Field {
    Email,
    Password,
    Recovery,
    Secret,
}

/// 与表格的前四列共享别名。调用方已统一大小写并移除字段名中的间隔。
pub(super) fn named(key: &str) -> Option<Field> {
    Some(match key {
        "账号" | "帐号" | "账户" | "帐户" | "邮箱" | "邮箱地址" | "电子邮箱" | "登录账号"
        | "登录邮箱" | "登录名" | "用户名" | "谷歌账号" | "谷歌邮箱" | "账号邮箱" | "邮箱账号"
        | "email" | "emailaddress" | "account" | "username" | "login" | "gmail" | "mail" => {
            Field::Email
        }
        "密码" | "登录密码" | "登陆密码" | "邮箱密码" | "账号密码" | "口令" | "password"
        | "loginpassword" | "pass" | "passwd" | "pwd" => Field::Password,
        "备用邮箱" | "辅助邮箱" | "辅助邮件" | "辅助" | "辅邮" | "备份邮箱" | "恢复邮箱"
        | "安全邮箱" | "密保邮箱" | "recoveryemail" | "recovery" | "backupemail" | "backup"
        | "secondaryemail" | "alternateemail" => Field::Recovery,
        "2fa密钥" | "2fa秘钥" | "2fa" | "二步验证密钥" | "两步验证密钥" | "二次验证密钥"
        | "二步验证" | "两步验证" | "二次验证" | "验证器密钥" | "谷歌验证器" | "密钥" | "秘钥"
        | "totp" | "totp密钥" | "totpsecret" | "secret" | "2fasecret" | "2fakey" | "otpsecret" => {
            Field::Secret
        }
        _ => return None,
    })
}

fn label_at_start(text: &str) -> Option<(Field, &str)> {
    // 限制每次向前探测的长度，避免对大段普通剪贴板文本反复扫描。
    let (at, mark) = text
        .char_indices()
        .take(32)
        .find(|(_, c)| matches!(c, ':' | '：' | '=' | '＝'))?;
    let key = text[..at]
        .trim()
        .trim_matches(['[', ']', '【', '】'])
        .replace([' ', '\t', '\u{3000}', '_', '-'], "")
        .to_ascii_lowercase();
    Some((named(&key)?, &text[at + mark.len_utf8()..]))
}

fn next_label(value: &str) -> Option<(usize, Field, &str)> {
    let mut boundary = None;
    for (index, c) in value.char_indices() {
        if c == '-'
            && let Some(rest) = value[index..].strip_prefix("----")
            && let Some((field, tail)) = label_at_start(rest.trim_start())
        {
            return Some((index, field, tail));
        }
        if matches!(c, ',' | '，' | '、' | ';' | '；' | '|' | '｜') {
            boundary = Some(index);
        } else if c.is_whitespace() {
            boundary.get_or_insert(index);
        } else if let Some(start) = boundary.take()
            && let Some((field, tail)) = label_at_start(&value[index..])
        {
            return Some((start, field, tail));
        }
    }
    None
}

pub(super) fn labeled(line: &str) -> Option<impl Iterator<Item = (Field, &str)>> {
    let mut current = Some(label_at_start(line.trim_start())?);
    Some(std::iter::from_fn(move || {
        let (field, value) = current.take()?;
        if let Some((end, next, tail)) = next_label(value) {
            current = Some((next, tail));
            Some((field, value[..end].trim()))
        } else {
            Some((field, value.trim()))
        }
    }))
}
