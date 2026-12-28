import {
  Database,
  Download,
  Fingerprint,
  HardDrive,
  History,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { APP_VERSION } from "../version";
import { PageHeading } from "./Feedback";

/** Backup commands use native Rust dialogs; the WebView receives no arbitrary file permissions. */
export function Settings({
  databasePath,
  logPath,
  busy,
  onBackup,
  onRestore,
}: {
  databasePath: string;
  logPath?: string | null;
  busy: boolean;
  onBackup: () => void;
  onRestore: () => void;
}) {
  return (
    <div className="settings-page">
      <PageHeading title="设置与备份" subtitle="本地存储、加密备份都在这里管理。" />
      <section className="settings-card panel">
        <div className="settings-icon">
          <HardDrive size={24} />
        </div>
        <div>
          <h3>本地数据库</h3>
          <p>SQLite 数据库仅保存在当前电脑。所有账号字段均加密存储。</p>
          <code className="database-path">{databasePath}</code>
          <span className="small muted">数据库中的表结构可见，账号内容以密文保存。</span>
          <h4 className="settings-subtitle">诊断日志</h4>
          <code className="database-path">{logPath || "日志目录不可用"}</code>
          <span className="small muted">
            只记录出错的类别、位置和系统原因，不包含账号、密码或验证码；遇到问题时可以把它发给维护者。
          </span>
        </div>
        <span className="pill positive">
          <span className="dot" /> 本地存储
        </span>
      </section>
      <section className="settings-card panel">
        <div className="settings-icon backup">
          <History size={24} />
        </div>
        <div>
          <h3>备份与恢复</h3>
          <p>备份包含全部账号与密钥，可在当前电脑、当前 Windows 用户下直接恢复。</p>
          <div className="settings-actions">
            <button type="button" className="button dark" onClick={onBackup} disabled={busy}>
              <Download size={16} /> 导出加密备份
            </button>
            <button type="button" className="button subtle" onClick={onRestore} disabled={busy}>
              <Upload size={16} /> 从备份恢复
            </button>
          </div>
          <p className="small muted">恢复将替换当前数据；软件会先自动保留当前数据库的回滚副本。</p>
        </div>
      </section>
      <section className="settings-card panel">
        <div className="settings-icon">
          <Fingerprint size={24} />
        </div>
        <div>
          <h3>本地数据保存</h3>
          <p>启动后直接进入本地账号工作台。复制账号后会自动弹出导入预览，确认后保存。</p>
          <div className="security-pills">
            <span>
              <ShieldCheck size={14} /> AES-256-GCM
            </span>
            <span>
              <Fingerprint size={14} /> Windows 用户保护
            </span>
            <span>
              <Database size={14} /> 离线可用
            </span>
          </div>
          <p className="small muted">
            系统时间会影响验证码；Windows 剪贴板历史和云同步需由你在系统设置中管理。
          </p>
        </div>
      </section>
      <div className="roadmap-note">
        <span className="dot" />
        <p>
          <b>账号管家 · v{APP_VERSION}</b> 支持 Google、Microsoft、Apple、QQ、网易等邮箱账号及对应的
          2FA，按邮箱域名自动识别平台，企业自有域名可在编辑时手动指定。
        </p>
      </div>
    </div>
  );
}
