//! Local spreadsheet exchange. Credentials stay in Rust and are never returned over IPC.
use crate::{
    error::{Result, VaultError},
    importer::{ImportIssue, ParsedImport},
    model::{AccountInput, MAX_ACCOUNTS},
};
use calamine::{Data, Reader, Xlsx};
use rust_xlsxwriter::{Format, Workbook};
use std::{
    collections::HashSet,
    fs::File,
    io::{Cursor, Read, Write},
    path::Path,
};
use zeroize::Zeroizing;

#[cfg(test)]
mod tests;
mod xlsx_guard;

const MAX_FILE_BYTES: u64 = 32 * 1024 * 1024;
const HEADERS: [&str; 10] = [
    "邮箱",
    "密码",
    "备用邮箱",
    "2FA密钥",
    "分组",
    "状态",
    "备注",
    "收藏",
    "平台",
    "格式版本",
];
const CSV_VERSION: &str = "account-manager-csv-v1";
const XLSX_VERSION: &str = "account-manager-xlsx-v1";

fn invalid(message: &str) -> VaultError {
    VaultError::Validation(message.into())
}

/// Bounded input is read once so the confirmed snapshot is independent of later file edits.
pub fn read(path: &Path) -> Result<ParsedImport> {
    let extension = path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if !["csv", "cvs", "xlsx"].contains(&extension.as_str()) {
        return Err(invalid("请选择 Excel (.xlsx) 或 CSV (.csv) 文件"));
    }
    let file = File::open(path)?;
    if file.metadata()?.len() > MAX_FILE_BYTES {
        return Err(invalid("导入文件不能超过 32 MiB"));
    }
    let mut bytes = Zeroizing::new(Vec::new());
    file.take(MAX_FILE_BYTES + 1).read_to_end(&mut bytes)?;
    if bytes.len() as u64 > MAX_FILE_BYTES {
        return Err(invalid("导入文件不能超过 32 MiB"));
    }
    let rows = if extension == "xlsx" {
        read_xlsx(&bytes)?
    } else {
        read_csv(&bytes)?
    };
    let mut parsed = parse_rows(rows)?;
    parsed.source_name = path
        .file_name()
        .map(|name| name.to_string_lossy().into_owned());
    Ok(parsed)
}

type Rows = Vec<(usize, Vec<String>)>;

fn read_csv(bytes: &[u8]) -> Result<Rows> {
    let text = if bytes.starts_with(&[0xff, 0xfe]) {
        encoding_rs::UTF_16LE.decode_with_bom_removal(&bytes[2..])
    } else if bytes.starts_with(&[0xfe, 0xff]) {
        encoding_rs::UTF_16BE.decode_with_bom_removal(&bytes[2..])
    } else if let Ok(text) = std::str::from_utf8(bytes) {
        (
            std::borrow::Cow::Borrowed(text.trim_start_matches('\u{feff}')),
            false,
        )
    } else {
        encoding_rs::GB18030.decode_without_bom_handling(bytes)
    };
    if text.1 {
        return Err(invalid("CSV 编码无效，请另存为 UTF-8 CSV 后重试"));
    }
    let text = Zeroizing::new(text.0.into_owned());
    let mut reader = csv::ReaderBuilder::new()
        .has_headers(false)
        .flexible(true)
        .from_reader(text.as_bytes());
    let mut rows = Vec::new();
    for record in reader.records() {
        let record = record.map_err(|_| invalid("CSV 格式错误，请检查引号、逗号和换行"))?;
        if record.len() > 64 {
            return Err(invalid("文件最多支持 64 列"));
        }
        rows.push((
            record
                .position()
                .map_or(rows.len() + 1, |p| p.line() as usize),
            record.iter().map(str::to_owned).collect(),
        ));
        if rows.len() > MAX_ACCOUNTS + 1 {
            return Err(invalid("每次最多导入 5000 条记录"));
        }
    }
    Ok(rows)
}

fn read_xlsx(bytes: &[u8]) -> Result<Rows> {
    xlsx_guard::check(bytes)?;
    let mut workbook = Xlsx::new(Cursor::new(bytes))
        .map_err(|_| invalid("无法读取 Excel，请检查文件是否完整且未加密"))?;
    let name = workbook
        .sheet_names()
        .first()
        .cloned()
        .ok_or_else(|| invalid("Excel 中没有工作表"))?;
    let formulas = workbook
        .worksheet_formula(&name)
        .map_err(|_| invalid("无法读取 Excel 公式信息"))?;
    if formulas.cells().any(|(_, _, value)| !value.is_empty()) {
        return Err(invalid("Excel 包含公式，请将账号区域转换为纯文本后导入"));
    }
    let range = workbook
        .worksheet_range(&name)
        .map_err(|_| invalid("无法读取 Excel 工作表"))?;
    let start = range.start().map_or(0, |(row, _)| row as usize);
    let column_start = range.start().map_or(0, |(_, col)| col as usize);
    let mut rows = Vec::new();
    for (index, row) in range.rows().enumerate() {
        let mut cells = vec![String::new(); column_start];
        for cell in row {
            cells.push(match cell {
                Data::String(value) => value.clone(),
                Data::Empty => String::new(),
                // Numeric credentials may already have lost leading zeroes in Excel.
                _ => {
                    return Err(invalid(
                        "Excel 单元格须为文本；请将数字或日期改为文本并核对原始账号信息",
                    ));
                }
            });
        }
        rows.push((start + index + 1, cells));
    }
    Ok(rows)
}

fn column(name: &str) -> Option<usize> {
    let name = name
        .trim()
        .to_lowercase()
        .replace([' ', '_', '-', '\u{feff}'], "");
    Some(match name.as_str() {
        "邮箱" | "账号" | "谷歌邮箱" | "账号邮箱" | "email" | "account" => 0,
        "密码" | "登录密码" | "password" => 1,
        "备用邮箱" | "辅助邮箱" | "recoveryemail" | "recovery" => 2,
        "2fa密钥" | "二步验证密钥" | "totpsecret" | "secret" | "2fa" => 3,
        "分组" | "group" => 4,
        "状态" | "status" => 5,
        "备注" | "notes" | "note" => 6,
        "收藏" | "favorite" => 7,
        "平台" | "provider" => 8,
        "格式版本" | "formatversion" => 9,
        _ => return None,
    })
}

fn parse_rows(rows: Rows) -> Result<ParsedImport> {
    let mut rows = rows
        .into_iter()
        .filter(|(_, row)| row.iter().any(|cell| !cell.trim().is_empty()));
    let first = rows.next().ok_or_else(|| invalid("文件中没有账号记录"))?;
    let has_header = first.1.iter().any(|cell| matches!(column(cell), Some(0)));
    let mut mapping = [None; 10];
    if has_header {
        for (index, cell) in first.1.iter().enumerate() {
            if let Some(col) = column(cell)
                && mapping[col].replace(index).is_some()
            {
                return Err(invalid("表头包含重复字段"));
            }
        }
        if mapping[0].is_none() || mapping[1].is_none() {
            return Err(invalid("表头必须包含邮箱和密码两列"));
        }
    } else {
        for (index, value) in mapping.iter_mut().enumerate().take(9) {
            *value = Some(index);
        }
    }
    let records: Vec<_> = if has_header {
        rows.collect()
    } else {
        std::iter::once(first).chain(rows).collect()
    };
    if records.len() > MAX_ACCOUNTS {
        return Err(invalid("每次最多导入 5000 条记录"));
    }
    let mut parsed = ParsedImport {
        source_name: None,
        accounts: vec![],
        errors: vec![],
        duplicates: 0,
    };
    let mut seen = HashSet::new();
    for (line, row) in records {
        let get = |col: usize| {
            mapping[col]
                .and_then(|index| row.get(index))
                .map(String::as_str)
                .unwrap_or("")
        };
        let encoded = get(9) == CSV_VERSION;
        let value = |col| {
            if encoded {
                unescape_csv(get(col))
            } else {
                get(col).to_owned()
            }
        };
        let status = match value(5).trim() {
            "" | "正常" | "active" => "active",
            "待检查" | "attention" => "attention",
            "停用" | "disabled" => "disabled",
            _ => "invalid",
        };
        let favorite = value(7).trim().to_ascii_lowercase();
        let provider = value(8).trim().to_ascii_lowercase();
        let result = if !["", "是", "否", "true", "false", "1", "0"].contains(&favorite.as_str())
        {
            Err(invalid("收藏只能填写是/否、true/false 或 1/0"))
        } else {
            AccountInput {
                provider: if provider.is_empty() {
                    "google".into()
                } else {
                    provider
                },
                email: value(0),
                password: value(1),
                recovery_email: value(2),
                totp_secret: value(3),
                group: value(4),
                status: status.into(),
                notes: value(6),
                favorite: ["是", "true", "1"].contains(&favorite.as_str()),
            }
            .validate()
        };
        match result {
            Ok(account) => {
                if !seen.insert(account.email.clone()) {
                    parsed.duplicates += 1;
                }
                parsed.accounts.push(account);
            }
            Err(error) => parsed.errors.push(ImportIssue {
                line,
                message: error.to_string(),
            }),
        }
    }
    Ok(parsed)
}

// Prefix dangerous cells and literal apostrophes; the format marker makes decoding unambiguous.
fn escape_csv(value: &str) -> String {
    if value.starts_with('\'')
        || value
            .trim_start_matches(char::is_whitespace)
            .starts_with(['=', '+', '-', '@'])
    {
        format!("'{value}")
    } else {
        value.into()
    }
}
fn unescape_csv(value: &str) -> String {
    value
        .strip_prefix('\'')
        .filter(|rest| escape_csv(rest) == value)
        .unwrap_or(value)
        .into()
}

fn fields(account: &AccountInput) -> [&str; 9] {
    [
        &account.email,
        &account.password,
        &account.recovery_email,
        &account.totp_secret,
        &account.group,
        &account.status,
        &account.notes,
        if account.favorite { "是" } else { "否" },
        &account.provider,
    ]
}

/// Atomic replacement prevents a failed export from truncating an existing user file.
pub fn write(path: &Path, format: &str, accounts: &[AccountInput]) -> Result<()> {
    if !["csv", "xlsx"].contains(&format)
        || path
            .extension()
            .and_then(|v| v.to_str())
            .is_none_or(|v| !v.eq_ignore_ascii_case(format))
    {
        return Err(invalid("文件扩展名必须与选定格式一致（.xlsx 或 .csv）"));
    }
    let parent = path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .ok_or(VaultError::File)?;
    let mut temporary = tempfile::NamedTempFile::new_in(parent)?;
    if format == "csv" {
        temporary.write_all(&[0xef, 0xbb, 0xbf])?;
        let mut writer = csv::Writer::from_writer(&mut temporary);
        writer.write_record(HEADERS).map_err(|_| VaultError::File)?;
        for account in accounts {
            let values = Zeroizing::new(fields(account).map(escape_csv).to_vec());
            writer
                .write_record(
                    values
                        .iter()
                        .map(String::as_str)
                        .chain(std::iter::once(CSV_VERSION)),
                )
                .map_err(|_| VaultError::File)?;
        }
        writer.flush()?;
    } else {
        let mut book = Workbook::new();
        let sheet = book.add_worksheet();
        let text = Format::new().set_num_format("@");
        let header = Format::new().set_bold().set_background_color("#EAF0D9");
        sheet.set_name("Google账号").map_err(|_| VaultError::File)?;
        sheet.set_freeze_panes(1, 0).map_err(|_| VaultError::File)?;
        sheet
            .set_column_width(0, 30)
            .map_err(|_| VaultError::File)?;
        sheet
            .set_column_range_width(1, 9, 24)
            .map_err(|_| VaultError::File)?;
        for (col, name) in HEADERS.iter().enumerate() {
            sheet
                .write_string_with_format(0, col as u16, *name, &header)
                .map_err(|_| VaultError::File)?;
        }
        for (index, account) in accounts.iter().enumerate() {
            for (col, value) in fields(account)
                .iter()
                .chain(std::iter::once(&XLSX_VERSION))
                .enumerate()
            {
                sheet
                    .write_string_with_format(index as u32 + 1, col as u16, *value, &text)
                    .map_err(|_| VaultError::File)?;
            }
        }
        book.save_to_writer(temporary.as_file_mut())
            .map_err(|_| VaultError::File)?;
    }
    temporary.as_file_mut().sync_all()?;
    temporary.persist(path).map_err(|_| VaultError::File)?;
    Ok(())
}
