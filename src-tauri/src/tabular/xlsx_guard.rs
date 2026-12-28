use super::{Result, invalid};
use quick_xml::{Reader, events::Event};
use std::io::{Cursor, Read};

/// 导入和导出共用同一解压大小上限。
pub(super) const MAX_EXPANDED_BYTES: u64 = 64 * 1024 * 1024;

/// Bound expanded ZIP contents and cell coordinates before Calamine builds dense ranges.
pub fn check(bytes: &[u8]) -> Result<()> {
    let mut zip = zip::ZipArchive::new(Cursor::new(bytes))
        .map_err(|_| invalid("Excel 文件损坏或格式无效"))?;
    if zip.len() > 256 {
        return Err(invalid("Excel 内部文件数量过多"));
    }
    let mut total = 0u64;
    for index in 0..zip.len() {
        let entry = zip
            .by_index(index)
            .map_err(|_| invalid("无法读取 Excel 内容"))?;
        total = total
            .checked_add(entry.size())
            .ok_or_else(|| invalid("Excel 内容过大"))?;
        if total > MAX_EXPANDED_BYTES {
            return Err(invalid("Excel 解压内容不能超过 64 MiB"));
        }
        let name = entry.name().map_err(|_| invalid("Excel 内部文件名无效"))?;
        if !name.starts_with("xl/worksheets/") || !name.ends_with(".xml") {
            continue;
        }
        let mut xml = zeroize::Zeroizing::new(Vec::new());
        entry.take(MAX_EXPANDED_BYTES + 1).read_to_end(&mut xml)?;
        if xml.len() as u64 > MAX_EXPANDED_BYTES {
            return Err(invalid("Excel 工作表过大"));
        }
        let mut reader = Reader::from_reader(xml.as_slice());
        loop {
            match reader
                .read_event()
                .map_err(|_| invalid("Excel 工作表 XML 无效"))?
            {
                Event::Start(tag) | Event::Empty(tag) if tag.local_name().as_ref() == "c" => {
                    let coordinate = tag.attributes().find_map(|a| {
                        a.ok()
                            .filter(|a| a.key.as_ref() == "r")
                            .map(|a| a.value.into_owned())
                    });
                    let coordinate = coordinate.ok_or_else(|| invalid("Excel 单元格坐标无效"))?;
                    check_coordinate(&coordinate)?;
                }
                Event::Start(tag) | Event::Empty(tag)
                    if tag.local_name().as_ref() == "dimension" =>
                {
                    for attribute in tag.attributes() {
                        let attribute = attribute.map_err(|_| invalid("Excel 区域无效"))?;
                        if attribute.key.as_ref() == "ref" {
                            for coordinate in attribute.value.split(':') {
                                check_coordinate(coordinate)?;
                            }
                        }
                    }
                }
                Event::Eof => break,
                _ => {}
            }
        }
    }
    Ok(())
}

fn check_coordinate(coordinate: &str) -> Result<()> {
    let mut column = 0u32;
    let mut row = 0u32;
    let mut digits = false;
    for byte in coordinate.bytes() {
        if byte.is_ascii_uppercase() && !digits {
            column = column
                .saturating_mul(26)
                .saturating_add((byte - b'A' + 1) as u32);
        } else if byte.is_ascii_digit() {
            digits = true;
            row = row.saturating_mul(10).saturating_add((byte - b'0') as u32);
        } else {
            return Err(invalid("Excel 单元格坐标无效"));
        }
    }
    if row == 0 || row > 5001 || column == 0 || column > 64 {
        return Err(invalid("Excel 账号区域须在前 5001 行、64 列内（含表头）"));
    }
    Ok(())
}
