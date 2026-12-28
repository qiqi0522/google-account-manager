import { Fingerprint, ShieldCheck, X } from "lucide-react";

/** 启动时连接桌面服务；失败时显示原因和重试按钮。 */
export function LoadingScreen({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <main className="loading-page">
      <span className="loading-mark">
        <Fingerprint size={32} />
      </span>
      <h2>正在读取本地账号</h2>
      <p>{error || "连接桌面服务…"}</p>
      {error && (
        <button type="button" className="button dark" onClick={onRetry}>
          重试连接
        </button>
      )}
    </main>
  );
}

/** 底部的操作成功提示，几秒后自动消失。 */
export function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  if (!message) return null;
  return (
    <div className="toast" role="status">
      <ShieldCheck size={18} />
      <span>{message}</span>
      <button type="button" className="icon-button" aria-label="关闭通知" onClick={onClose}>
        <X size={16} />
      </button>
    </div>
  );
}

/** 页面大标题：第一行黑色主标题，第二行浅灰说明。 */
export function PageHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="page-heading">
      <h1>
        {title}
        <span>{subtitle}</span>
      </h1>
    </div>
  );
}
