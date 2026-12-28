use super::{ImportResult, VaultService, now};
use crate::{
    crypto,
    diagnostics::LogErr,
    error::{Result, VaultError},
    importer::{OmittedFields, ParsedImport},
    model::{AccountInput, AccountSummary, MAX_ACCOUNTS},
    platform,
    repository::RecordWrite,
};
use std::collections::HashMap;
use uuid::Uuid;
use zeroize::Zeroizing;

struct Existing {
    summary: AccountSummary,
    /// 同批已处理的记录尚未写库。下一次更新要从这一条取值。
    batch_index: Option<usize>,
}

impl VaultService {
    pub(super) fn import_rows(
        &mut self,
        mut pending: ParsedImport,
        mode: &str,
        group: &str,
        extra_groups: &[String],
    ) -> Result<ImportResult> {
        let mut result = ImportResult::default();
        let mut existing: HashMap<_, _> = self
            .list()?
            .into_iter()
            .map(|summary| {
                let key = platform::identity(&summary.provider, &summary.email);
                (
                    key,
                    Existing {
                        summary,
                        batch_index: None,
                    },
                )
            })
            .collect();
        let timestamp = now()?;
        let mut writes = Vec::with_capacity(pending.accounts.len());
        for index in 0..pending.accounts.len() {
            let (earlier, rest) = pending.accounts.split_at_mut(index);
            let account = &mut rest[0];
            let identity = platform::identity(&account.provider, &account.email);
            let id = match existing.get(&identity) {
                Some(_) if mode == "skip" => {
                    result.skipped += 1;
                    continue;
                }
                Some(old) => {
                    self.keep_existing_fields(account, old, earlier, pending.omitted.get(&index))?;
                    result.updated += 1;
                    old.summary.id.clone()
                }
                None => {
                    if existing.len() >= MAX_ACCOUNTS {
                        return Err(VaultError::Validation(
                            "当前版本最多保存 5000 个账号".into(),
                        ));
                    }
                    if !group.is_empty() {
                        account.group = group.into();
                        account.extra_groups = extra_groups.to_vec();
                    }
                    result.added += 1;
                    Uuid::new_v4().to_string()
                }
            };
            let plaintext =
                Zeroizing::new(serde_json::to_vec(account).log_err(VaultError::Internal)?);
            writes.push(RecordWrite {
                id: id.clone(),
                hash: crypto::email_hash(&self.key, &identity)?,
                payload: crypto::encrypt(&self.key, &plaintext, &id)?,
                timestamp,
            });
            let summary = AccountSummary::from_input(id, account, timestamp);
            existing.insert(
                identity,
                Existing {
                    summary,
                    batch_index: Some(index),
                },
            );
        }
        self.repository.save_batch(&writes)?;
        Ok(result)
    }

    fn keep_existing_fields(
        &mut self,
        account: &mut AccountInput,
        existing: &Existing,
        earlier: &[AccountInput],
        omitted: Option<&OmittedFields>,
    ) -> Result<()> {
        let old = &existing.summary;
        account.provider.clone_from(&old.provider);
        account.group.clone_from(&old.group);
        account.extra_groups.clone_from(&old.extra_groups);
        account.notes.clone_from(&old.notes);
        account.status.clone_from(&old.status);
        account.favorite = old.favorite;
        let Some(missing) = omitted else {
            return Ok(());
        };
        if missing.recovery_email {
            account.recovery_email.clone_from(&old.recovery_email);
        }
        if missing.totp_secret && old.has_totp {
            if let Some(index) = existing.batch_index {
                account.totp_secret.clone_from(&earlier[index].totp_secret);
            } else {
                account
                    .totp_secret
                    .clone_from(&self.get(&old.id)?.totp_secret);
            }
        }
        Ok(())
    }
}
