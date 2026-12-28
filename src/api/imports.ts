import { groupFields } from "../groups";
import type { ImportMode, ImportPreview, ImportResult } from "../types";
import { call, subscribe } from "./client";

/** 读取当前剪贴板并生成预览；剪贴板里没有账号时抛出提示错误。 */
export function previewClipboard(): Promise<ImportPreview> {
  return call<ImportPreview>("preview_clipboard");
}

/** 后台自动识别：剪贴板没变化、不是账号或已有待确认预览时返回 null。 */
export function detectClipboard(): Promise<ImportPreview | null> {
  return call<ImportPreview | null>("detect_clipboard");
}

/** 判断暂存的预览是否仍是 Rust 端当前那一份。 */
export function isPreviewCurrent(previewId: string): Promise<boolean> {
  return call<boolean>("is_preview_current", { previewId });
}

/** 预览手动粘贴的标签或分隔符文本。 */
export function previewText(text: string): Promise<ImportPreview> {
  return call<ImportPreview>("preview_import", { text });
}

/** 弹出系统对话框选择 Excel / CSV，用户取消时返回 null。 */
export function previewFile(): Promise<ImportPreview | null> {
  return call<ImportPreview | null>("preview_file");
}

/** 弹出系统对话框选择 .gamx 迁移包并用口令解密，用户取消时返回 null。 */
export function previewPackage(passphrase: string): Promise<ImportPreview | null> {
  return call<ImportPreview | null>("preview_package", { passphrase });
}

/** 取消指定预览；传 null 取消当前任何预览。旧 ID 不会影响更新的预览。 */
export function cancelImport(previewId: string | null): Promise<void> {
  return call("cancel_import", { previewId });
}

/** 只有用户确认的那份快照才会写入数据库。 */
export function commitImport(
  previewId: string,
  mode: ImportMode,
  groups: string[],
): Promise<ImportResult> {
  return call<ImportResult>("commit_import", { previewId, mode, ...groupFields(groups) });
}

/** Rust 检测到剪贴板序号变化时触发，事件本身不带任何剪贴板内容。 */
export function onClipboardChanged(handler: () => void): Promise<() => void> {
  return subscribe("clipboard-changed", handler);
}
