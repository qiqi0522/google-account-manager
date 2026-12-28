import { useEffect, useMemo, useState } from "react";
import * as api from "../api";
import { codesNeedRefresh, errorMessage, type FetchedCode, remainingSeconds } from "../helpers";
import type { AccountCode } from "../types";

/** 倒计时按秒显示，界面每秒重算一次；只有换码时才调用 Rust。 */
const TICK_MS = 1000;

/**
 * 显示指定账号的验证码与倒计时。
 * 取码后记下失效时刻，倒计时在前端计算，到点才重新请求，
 * 30 秒周期内 IPC 调用从每秒一次降到一次。请求失败时下一秒重试。
 */
export function useTotpCodes(
  ids: string[],
  enabled: boolean,
  onError: (message: string) => void,
): Record<string, AccountCode> {
  const [fetched, setFetched] = useState<Record<string, FetchedCode>>({});
  const [now, setNow] = useState(() => Date.now());
  // 数组每次渲染都是新对象，用拼接后的字符串作为依赖，只有账号集合变化时才重建定时器。
  const key = ids.join(",");

  useEffect(() => {
    if (!enabled || !key) {
      setFetched({});
      return;
    }
    const wanted = key.split(",");
    let cancelled = false;
    let inFlight = false;
    let current: Record<string, FetchedCode> = {};

    async function tick() {
      const at = Date.now();
      setNow(at);
      if (inFlight || !codesNeedRefresh(current, wanted, at)) return;
      inFlight = true;
      try {
        const result = await api.getCodes(wanted);
        if (cancelled) return;
        const receivedAt = Date.now();
        current = Object.fromEntries(
          result.map((code) => [
            code.id,
            { code: code.code, expiresAt: receivedAt + code.remaining * 1000 },
          ]),
        );
        setFetched(current);
        setNow(receivedAt);
      } catch (caught) {
        if (!cancelled) onError(errorMessage(caught));
      } finally {
        inFlight = false;
      }
    }

    void tick();
    const interval = window.setInterval(tick, TICK_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [enabled, key, onError]);

  return useMemo(
    () =>
      Object.fromEntries(
        Object.entries(fetched).map(([id, item]) => [
          id,
          { id, code: item.code, remaining: remainingSeconds(item.expiresAt, now) },
        ]),
      ),
    [fetched, now],
  );
}
