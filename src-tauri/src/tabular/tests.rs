use super::*;

fn account() -> AccountInput {
    AccountInput {
        provider: "google".into(),
        email: "alice@example.com".into(),
        password: "00123,\"literal".into(),
        recovery_email: "backup@example.com".into(),
        totp_secret: "JBSWY3DPEHPK3PXP".into(),
        group: "工作账号".into(),
        extra_groups: vec!["=常用".into(), "设计,研发".into(), "含\"引号\"".into()],
        status: "attention".into(),
        notes: "中文备注\n第二行,引号\"".into(),
        favorite: true,
    }
}

#[test]
fn xlsx_and_csv_round_trip_all_fields_and_literal_credentials() {
    let dir = tempfile::tempdir().unwrap();
    for format in ["xlsx", "csv"] {
        for password in [
            "001234",
            "=1+1",
            "+literal",
            "-literal",
            "@literal",
            "'literal",
            "  =literal",
            "00123,\"literal",
            "  space  ",
        ] {
            let mut input = account();
            input.password = password.into();
            let path = dir.path().join(format!("roundtrip.{format}"));
            write(&path, format, &[input.clone()]).unwrap();
            let parsed = read(&path).unwrap();
            assert!(parsed.errors.is_empty());
            assert_eq!(parsed.accounts.len(), 1);
            // Compare serialized values without Debug-printing sensitive structs.
            assert!(
                serde_json::to_value(&parsed.accounts[0]).unwrap()
                    == serde_json::to_value(&input).unwrap()
            );
        }
    }
}

#[test]
fn extra_groups_use_an_optional_json_array_and_invalid_cells_only_reject_that_row() {
    let rows = [
        ["邮箱", "密码", "extraGroups", "分组", "平台"],
        ["A", "demo", r#"["素材","设计","素材"]"#, "设计", "Muse AI"],
        ["B", "demo", "", "剪辑,特效", "Muse"],
        ["C", "demo", r#"[123,"private"]"#, "", "muse.ai"],
    ];
    let parsed = parse_rows(
        rows.into_iter()
            .enumerate()
            .map(|(index, row)| (index + 1, row.into_iter().map(str::to_owned).collect()))
            .collect(),
    )
    .unwrap();
    assert_eq!(parsed.accounts.len(), 2);
    assert_eq!(parsed.accounts[0].provider, "muse");
    assert_eq!(parsed.accounts[0].extra_groups, ["素材"]);
    assert_eq!(parsed.accounts[1].group, "剪辑,特效");
    assert!(parsed.accounts[1].extra_groups.is_empty());
    assert_eq!(parsed.errors.len(), 1);
    assert_eq!(parsed.errors[0].line, 4);
    assert!(!parsed.errors[0].message.contains("private"));
    let oversized = format!(r#"["{}"]"#, "a".repeat(MAX_GROUPS_JSON_BYTES));
    assert!(parse_extra_groups(&oversized).is_err());
}

#[test]
fn csv_accepts_aliases_reordered_columns_optional_fields_and_gb18030() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("input.csv");
    let csv = "密码,邮箱,分组,收藏\n001234,Alice@EXAMPLE.COM,工作,是\n";
    let (bytes, _, _) = encoding_rs::GB18030.encode(csv);
    std::fs::write(&path, bytes).unwrap();
    let parsed = read(&path).unwrap();
    assert_eq!(parsed.accounts.len(), 1);
    assert_eq!(parsed.accounts[0].email, "alice@example.com");
    assert_eq!(parsed.accounts[0].password, "001234");
    assert_eq!(parsed.accounts[0].group, "工作");
    assert!(parsed.accounts[0].favorite);
}

#[test]
fn csv_reports_safe_row_errors_and_duplicates_without_saving() {
    let parsed = parse_rows(vec![
        (1, vec!["a@example.com".into(), "demo".into()]),
        (2, vec!["A@example.com".into(), "demo2".into()]),
        (
            3,
            vec!["invalid".into(), "secret-that-must-not-appear".into()],
        ),
    ])
    .unwrap();
    assert_eq!(parsed.accounts.len(), 2);
    assert_eq!(parsed.duplicates, 1);
    assert_eq!(parsed.errors[0].line, 3);
    assert!(!parsed.errors[0].message.contains("secret-that"));
    assert!(
        parse_rows(vec![(
            1,
            vec!["邮箱".into(), "email".into(), "密码".into()]
        )])
        .is_err()
    );
}

#[test]
fn xlsx_rejects_formulas_numeric_credentials_and_sparse_ranges() {
    let dir = tempfile::tempdir().unwrap();
    for kind in ["formula", "number", "sparse"] {
        let mut book = Workbook::new();
        let sheet = book.add_worksheet();
        sheet.write_string(0, 0, "邮箱").unwrap();
        sheet.write_string(0, 1, "密码").unwrap();
        sheet.write_string(1, 0, "a@example.com").unwrap();
        match kind {
            "formula" => {
                sheet.write_formula(1, 1, "=1+1").unwrap();
            }
            "number" => {
                sheet.write_number(1, 1, 123.0).unwrap();
            }
            _ => {
                sheet.write_string(100_000, 1, "demo").unwrap();
            }
        }
        let path = dir.path().join("invalid.xlsx");
        book.save(&path).unwrap();
        assert!(read(&path).is_err());
    }
}

#[test]
fn file_limits_extensions_and_atomic_failure_protect_existing_files() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("accounts.db");
    std::fs::write(&path, b"existing").unwrap();
    assert!(write(&path, "csv", &[account()]).is_err());
    assert_eq!(std::fs::read(&path).unwrap(), b"existing");
    let path = dir.path().join("large.csv");
    File::create(&path)
        .unwrap()
        .set_len(MAX_FILE_BYTES + 1)
        .unwrap();
    assert!(read(&path).is_err());
    let rows = (0..MAX_ACCOUNTS + 1)
        .map(|i| (i + 1, vec![format!("a{i}@example.com"), "demo".into()]))
        .collect();
    assert!(parse_rows(rows).is_err());
}

#[test]
fn xlsx_guard_rejects_forged_dimensions_and_oversized_expansion() {
    use zip::{ZipWriter, write::SimpleFileOptions};
    for xml in [
        "<worksheet><dimension ref=\"A1:XFD1048576\"/></worksheet>",
        "<worksheet><c r=\"A0\"/></worksheet>",
    ] {
        let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
        zip.start_file("xl/worksheets/sheet1.xml", SimpleFileOptions::default())
            .unwrap();
        zip.write_all(xml.as_bytes()).unwrap();
        let bytes = zip.finish().unwrap().into_inner();
        assert!(xlsx_guard::check(&bytes).is_err());
    }
    let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
    zip.start_file(
        "xl/sharedStrings.xml",
        SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated),
    )
    .unwrap();
    let block = [b'x'; 1024];
    for _ in 0..(64 * 1024 + 1) {
        zip.write_all(&block).unwrap();
    }
    let oversized = zip.finish().unwrap().into_inner();
    assert!(xlsx_guard::check(&oversized).is_err());
    let mut file = tempfile::tempfile().unwrap();
    file.write_all(&oversized).unwrap();
    assert!(
        matches!(check_export_size(&file, "xlsx"), Err(VaultError::Validation(message)) if message.contains("64 MiB"))
    );
}

#[test]
fn platform_column_accepts_names_and_aliases_and_blank_means_detect() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("platforms.csv");
    std::fs::write(
        &file,
        "邮箱,密码,平台\ncarol@gmail.com,fictional,\nx@corp.cn,fictional,Google\ny@corp.cn,fictional,Outlook\nz@corp.cn,fictional,myspace\n",
    )
    .unwrap();
    let parsed = read(&file).unwrap();
    let providers: Vec<_> = parsed
        .accounts
        .iter()
        .map(|a| a.provider.as_str())
        .collect();
    assert_eq!(providers, ["google", "google", "microsoft"]);
    assert_eq!(parsed.errors.len(), 1);
    assert_eq!(parsed.errors[0].line, 5);
    assert!(parsed.errors[0].message.contains("平台"));
}

#[test]
fn spreadsheet_credentials_share_aliases_with_labeled_text() {
    let parsed = parse_rows(vec![
        (
            1,
            vec![
                "谷歌账号".into(),
                "Pwd".into(),
                "Backup Email".into(),
                "2FA Key".into(),
            ],
        ),
        (
            2,
            vec![
                "alice@example.com".into(),
                "demo".into(),
                "".into(),
                "JBSW Y3DP EHPK 3PXP".into(),
            ],
        ),
    ])
    .unwrap();
    assert!(parsed.errors.is_empty());
    assert_eq!(parsed.accounts.len(), 1);
    assert_eq!(parsed.accounts[0].totp_secret, "JBSWY3DPEHPK3PXP");
    assert!(parsed.accounts[0].recovery_email.is_empty());
}
