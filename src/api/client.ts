import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

/**
 * 全项目唯一直接接触 Tauri IPC 的地方。
 * 命令名、参数名都要和 `src-tauri/src/commands.rs` 一致：Rust 的 snake_case 参数
 * 在 JS 侧写成 camelCase（如 `preview_id` → `previewId`），由 Tauri 自动转换。
 * 失败时抛出 Rust `VaultError` 序列化后的 `{ code, message }`，交给 `errorMessage` 转成提示。
 */
export function call<T = void>(command: string, args?: Record<string, unknown>): Promise<T> {
  return invoke<T>(command, args);
}

/** 订阅 Rust 发往主窗口的不带数据的事件，返回取消订阅函数。 */
export function subscribe(event: string, handler: () => void): Promise<UnlistenFn> {
  return listen(event, handler);
}
