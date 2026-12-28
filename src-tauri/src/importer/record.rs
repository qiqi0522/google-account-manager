use super::{ImportIssue, OmittedFields, fields::Field};
use crate::{
    model::{AccountInput, normalize_email},
    platform, totp,
};

/// 借用原文直到整条记录通过校验。缺省与显式留空有不同的更新语义。
#[derive(Default)]
pub(super) struct Record<'a> {
    line: usize,
    fields: [Option<(usize, &'a str)>; 4],
    issue: Option<ImportIssue>,
}

fn issue(line: usize, message: impl ToString) -> ImportIssue {
    ImportIssue {
        line,
        message: message.to_string(),
    }
}

fn optional(value: &str) -> &str {
    let value = value.trim();
    if matches!(value, "-" | "无" | "空" | "没有" | "未设置" | "无辅助邮箱")
        || ["none", "null", "n/a"]
            .iter()
            .any(|s| value.eq_ignore_ascii_case(s))
    {
        ""
    } else {
        value
    }
}

impl<'a> Record<'a> {
    pub(super) fn new(line: usize) -> Self {
        Self {
            line,
            ..Self::default()
        }
    }

    pub(super) fn set(&mut self, field: Field, line: usize, value: &'a str) {
        let slot = &mut self.fields[field as usize];
        if slot.is_some() && self.issue.is_none() {
            self.issue = Some(issue(line, "同一账号包含重复字段，请检查对应标签"));
        } else {
            *slot = Some((line, value));
        }
    }

    pub(super) fn positional(line: usize, text: &'a str) -> Self {
        let mut record = Self::new(line);
        // 以邮箱后的首个分隔符为准，其他分隔符可能只是密码的一部分。
        let after_at = text.split_once('@').map_or(text, |(_, domain)| domain);
        let separator = ["----", "\t", "|", "｜"]
            .into_iter()
            .filter_map(|mark| after_at.find(mark).map(|offset| (offset, mark)))
            .min_by_key(|(offset, _)| *offset)
            .map_or("----", |(_, mark)| mark);
        let mut parts = text.split(separator);
        // 只读取前五段即可拒绝多余列，避免超长输入生成大量临时片段。
        let [Some(email), Some(password), third, fourth, None] =
            std::array::from_fn(|_| parts.next())
        else {
            record.issue = Some(issue(
                line,
                "请用“账号”和“密码”标签，或用 ---- 分隔两至四段",
            ));
            return record;
        };
        record.set(Field::Email, line, email);
        record.set(Field::Password, line, password);
        if let Some(value) = third {
            let field = if fourth.is_some() || value.contains('@') || optional(value).is_empty() {
                Field::Recovery
            } else {
                Field::Secret
            };
            record.set(field, line, value);
        }
        if let Some(secret) = fourth {
            record.set(Field::Secret, line, secret);
        }
        record
    }

    pub(super) fn validate(self) -> Result<(AccountInput, OmittedFields), ImportIssue> {
        if let Some(error) = self.issue {
            return Err(error);
        }
        let [email, password, recovery, secret] = self.fields;
        let (line, email) = email.ok_or_else(|| issue(self.line, "请先填写账号邮箱"))?;
        let (password_line, password) = password.ok_or_else(|| issue(line, "缺少登录密码"))?;
        let input = AccountInput {
            provider: platform::AUTO.into(),
            email: email.into(),
            password: password.into(),
            recovery_email: optional(recovery.map_or("", |(_, value)| value)).into(),
            totp_secret: optional(secret.map_or("", |(_, value)| value)).into(),
            group: String::new(),
            extra_groups: Vec::new(),
            status: "active".into(),
            notes: String::new(),
            favorite: false,
        };
        let account = input.validate().map_err(|error| {
            // 仅失败时定位具体字段，错误中不回显原文。
            if normalize_email(email).is_err() {
                return issue(line, "账号邮箱格式无效，请填写完整邮箱地址");
            }
            if let Some((line, value)) = recovery
                && !optional(value).is_empty()
                && normalize_email(value).is_err()
            {
                return issue(line, "辅助邮箱格式无效，没有辅助邮箱时可以省略");
            }
            if let Some((line, value)) = secret
                && let Err(reason) = totp::normalize_secret(optional(value))
            {
                return issue(line, reason);
            }
            issue(password_line, error)
        })?;
        Ok((
            account,
            OmittedFields {
                recovery_email: recovery.is_none(),
                totp_secret: secret.is_none(),
            },
        ))
    }
}
