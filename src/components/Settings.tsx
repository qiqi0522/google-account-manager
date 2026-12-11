import {
  Database,
  Download,
  Fingerprint,
  HardDrive,
  History,
  ShieldCheck,
  Upload,
} from "lucide-react";

/** Backup commands use native Rust dialogs; the WebView receives no arbitrary file permissions. */
export function Settings({
  databasePath,
  busy,
  onBackup,
  onRestore,
}: {
  databasePath: string;
  busy: boolean;
  onBackup: () => void;
  onRestore: () => void;
}) {
  return (
    <div className="settings-page">
      <div className="settings-heading">
        <span className="eyebrow">MADE FOR YOUR PEACE OF MIND</span>
        <h1>安全感，来自掌控。</h1>
        <p>管理你的本地存储与账号备份。</p>
      </div>
      <section className="settings-card panel">
        <div className="settings-icon">
          <HardDrive size={24} />
        </div>
        <div>
          <h3>本地数据库</h3>
          <p>SQLite 数据库仅保存在当前电脑。所有账号字段均加密存储。</p>
          <code className="database-path">{databasePath}</code>
          <span className="small muted">数据库中的表结构可见，账号内容以密文保存。</span>
        </div>
        <span className="pill lime">
          <span className="dot" /> 本地存储
        </span>
      </section>
      <section className="settings-card panel">
        <div className="settings-icon peach">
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
          <b>Google Edition · v0.1.4</b> 当前版本支持 Google 账号及对应的 2FA
          验证器。后续平台将复用同一个本地数据库。
        </p>
      </div>
    </div>
  );
}
