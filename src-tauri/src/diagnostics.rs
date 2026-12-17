//! 本地诊断日志。
//!
//! 界面上的错误提示是刻意模糊的（不暴露内部细节），排查问题时需要知道真正的原因，
//! 所以在错误产生的位置把“错误类别 + 源码位置 + 底层错误描述”写到本机日志文件。
//! 日志只记录系统、文件、数据库、剪贴板和加密层的故障描述，从不写入邮箱、密码、
//! 2FA 密钥、备注或剪贴板内容；用户输入校验失败属于正常提示，不写日志。

use std::{
    fmt::Display,
    fs::{self, OpenOptions},
    io::{self, Write},
    panic::Location,
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock},
    time::{SystemTime, UNIX_EPOCH},
};

use crate::error::{Result, VaultError};

/// 单个日志文件上限，超过后轮转为 `.1`，最多占用约 2 MiB 磁盘。
pub const MAX_LOG_BYTES: u64 = 1024 * 1024;
/// 单条底层错误描述的最大字符数，防止异常长的消息撑大日志。
const MAX_DETAIL_CHARS: usize = 300;
const LOG_FILE_NAME: &str = "diagnostics.log";
const SECONDS_PER_DAY: u64 = 86_400;

static LOG: OnceLock<DiagnosticLog> = OnceLock::new();

/// 追加写入并按大小轮转的日志文件。
pub struct DiagnosticLog {
    path: PathBuf,
    write_lock: Mutex<()>,
}

impl DiagnosticLog {
    /// 在指定目录下使用 `diagnostics.log`，目录不存在时自动创建。
    pub fn create(dir: &Path) -> io::Result<Self> {
        fs::create_dir_all(dir)?;
        Ok(Self {
            path: dir.join(LOG_FILE_NAME),
            write_lock: Mutex::new(()),
        })
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    /// 追加一行；当前文件超过上限时先改名为 `.1`（覆盖更早的轮转文件）。
    pub fn append(&self, line: &str) -> io::Result<()> {
        let _guard = self
            .write_lock
            .lock()
            .map_err(|_| io::Error::other("日志写入锁已失效"))?;
        if fs::metadata(&self.path).is_ok_and(|meta| meta.len() >= MAX_LOG_BYTES) {
            fs::rename(&self.path, self.path.with_extension("log.1"))?;
        }
        let mut file = OpenOptions::new()
            .create(true)
            .append(true)
            .open(&self.path)?;
        writeln!(file, "{line}")
    }
}

/// 启动时调用一次；之后 `record` 才会真正落盘。重复调用会被忽略。
pub fn init(dir: &Path) -> io::Result<()> {
    let log = DiagnosticLog::create(dir)?;
    let _ = LOG.set(log);
    Ok(())
}

/// 设置页展示用的日志绝对路径；未初始化（如单元测试）时为空。
pub fn log_path() -> Option<String> {
    LOG.get()
        .map(|log| log.path().to_string_lossy().into_owned())
}

/// 记录一条日志。写日志本身失败时无处可报，只能放弃这一条，不能影响原本的业务流程。
pub fn record(level: &str, category: &str, detail: &dyn Display, location: &Location<'_>) {
    if let Some(log) = LOG.get() {
        let _ = log.append(&format_line(
            unix_seconds(),
            level,
            category,
            detail,
            location,
        ));
    }
}

/// 记录故障并原样返回错误，用于没有底层错误对象、但需要留下原因的分支。
#[track_caller]
pub fn fault(error: VaultError, detail: &str) -> VaultError {
    record("ERROR", error.code(), &detail, Location::caller());
    error
}

/// 为 `Result` 增加“记录底层原因后转换成对用户友好的错误”的能力，
/// 用来替代直接丢弃原因的 `map_err(|_| VaultError::X)`。
pub trait LogErr<T> {
    fn log_err(self, error: VaultError) -> Result<T>;
}

impl<T, E: Display> LogErr<T> for std::result::Result<T, E> {
    #[track_caller]
    fn log_err(self, error: VaultError) -> Result<T> {
        // 闭包里拿不到调用者位置，需要先取出来。
        let location = Location::caller();
        self.map_err(|cause| {
            record("ERROR", error.code(), &cause, location);
            error
        })
    }
}

/// `2026-12-11T13:52:01Z ERROR Database src\repository.rs:120 具体原因`
pub fn format_line(
    timestamp: u64,
    level: &str,
    category: &str,
    detail: &dyn Display,
    location: &Location<'_>,
) -> String {
    format!(
        "{} {level} {category} {}:{} {}",
        utc_timestamp(timestamp),
        location.file(),
        location.line(),
        single_line(&detail.to_string()),
    )
}

/// 合并换行、去掉控制字符并截断，保证一条错误只占一行。
fn single_line(text: &str) -> String {
    let mut line: String = text
        .chars()
        .map(|c| if c.is_control() { ' ' } else { c })
        .take(MAX_DETAIL_CHARS)
        .collect();
    if text.chars().count() > MAX_DETAIL_CHARS {
        line.push('…');
    }
    line
}

fn unix_seconds() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_secs())
}

/// 不引入日期库，按公历规则把 Unix 秒换算成 UTC 时间（Howard Hinnant 的 civil_from_days 算法）。
fn utc_timestamp(seconds: u64) -> String {
    let days = (seconds / SECONDS_PER_DAY) as i64;
    let secs = seconds % SECONDS_PER_DAY;
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + i64::from(month <= 2);
    format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}Z",
        secs / 3_600,
        secs % 3_600 / 60,
        secs % 60
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn timestamps_are_formatted_as_utc_calendar_time() {
        assert_eq!(utc_timestamp(0), "1970-01-01T00:00:00Z");
        assert_eq!(utc_timestamp(951_782_400), "2000-02-29T00:00:00Z");
        assert_eq!(utc_timestamp(1_796_961_600), "2026-12-11T04:00:00Z");
    }

    #[test]
    fn a_line_carries_category_location_and_a_single_line_cause() {
        let location = Location::caller();
        let line = format_line(0, "ERROR", "Database", &"磁盘已满\r\n请清理", location);
        assert!(line.starts_with("1970-01-01T00:00:00Z ERROR Database "));
        assert!(line.contains(&format!("{}:{}", location.file(), location.line())));
        assert!(line.ends_with("磁盘已满  请清理"));
        assert!(!line.contains('\n'));
        let long = format_line(0, "ERROR", "File", &"x".repeat(1_000), location);
        assert!(long.ends_with('…'));
        assert!(long.len() < 500);
    }

    #[test]
    fn the_log_rotates_once_it_reaches_the_size_limit() {
        let dir = tempfile::tempdir().unwrap();
        let log = DiagnosticLog::create(&dir.path().join("logs")).unwrap();
        log.append("first").unwrap();
        // 测试里直接把文件撑到上限；Windows 上改文件长度需要写权限，追加模式不够。
        fs::OpenOptions::new()
            .write(true)
            .open(log.path())
            .unwrap()
            .set_len(MAX_LOG_BYTES)
            .unwrap();
        log.append("second").unwrap();
        let rotated = log.path().with_extension("log.1");
        assert!(fs::read_to_string(&rotated).unwrap().starts_with("first"));
        assert_eq!(fs::read_to_string(log.path()).unwrap(), "second\n");
    }

    /// 全局日志只能初始化一次，所以只有这一个用例调用 init。
    #[test]
    fn a_question_mark_conversion_logs_the_cause_at_the_call_site() {
        let dir = std::env::temp_dir().join(format!("gam-log-{}", uuid::Uuid::new_v4()));
        init(&dir).unwrap();
        fn open_missing(path: &Path) -> Result<fs::File> {
            Ok(fs::File::open(path)?)
        }
        let secret = "fictional-password-only";
        let missing = dir.join("missing.db");
        assert!(matches!(open_missing(&missing), Err(VaultError::File)));
        let content = fs::read_to_string(dir.join(LOG_FILE_NAME)).unwrap();
        let line = content.lines().last().unwrap();
        assert!(line.contains(" ERROR File "), "{line}");
        assert!(line.contains("diagnostics.rs:"), "{line}");
        assert!(!line.contains(secret));
        assert_eq!(
            log_path().unwrap(),
            dir.join(LOG_FILE_NAME).to_string_lossy()
        );
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn converting_errors_without_an_initialized_log_is_harmless() {
        let failure: std::result::Result<(), &str> = Err("拒绝访问");
        assert!(matches!(
            failure.log_err(VaultError::File),
            Err(VaultError::File)
        ));
        assert!(matches!(
            fault(VaultError::Integrity, "校验失败"),
            VaultError::Integrity
        ));
    }
}
