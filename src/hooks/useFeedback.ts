import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "../helpers";

/** 成功提示停留时长，够读完一行路径。 */
const TOAST_MS = 4500;

/** 操作反馈：忙碌状态、错误提示和底部 toast，所有调用桌面命令的操作都包在 `run` 里。 */
export function useFeedback() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), TOAST_MS);
    return () => clearTimeout(timeout);
  }, [toast]);

  /** 执行一次操作：期间禁用按钮，失败时把错误转成友好提示，成功返回 `{ value }`。 */
  const run = useCallback(async <T>(task: () => Promise<T>): Promise<{ value: T } | null> => {
    setBusy(true);
    setError("");
    try {
      return { value: await task() };
    } catch (caught) {
      setError(errorMessage(caught));
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  return { busy, error, setError, toast, setToast, run };
}
export type Feedback = ReturnType<typeof useFeedback>;
