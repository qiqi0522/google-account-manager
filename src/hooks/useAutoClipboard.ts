import { useEffect, useRef } from "react";
import * as api from "../api";
import { errorMessage } from "../helpers";
import type { ImportPreview } from "../types";

interface AutoClipboardOptions {
  enabled: boolean;
  blocked: boolean;
  onPreview: (preview: ImportPreview) => void;
  onError: (message: string) => void;
}

/** Native notifications and a retry tick detect copies without replacing another open dialog. */
export function useAutoClipboard(options: AutoClipboardOptions) {
  const { enabled, blocked, onPreview, onError } = options;
  const latest = useRef(options);
  const checkRef = useRef<(() => void) | null>(null);
  const deferred = useRef<ImportPreview | null>(null);
  useEffect(() => {
    latest.current = { enabled, blocked, onPreview, onError };
    if (enabled && !blocked) checkRef.current?.();
  }, [enabled, blocked, onPreview, onError]);

  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let inFlight = false;
    let unlisten: (() => void) | undefined;
    async function check() {
      if (disposed || inFlight || latest.current.blocked) return;
      inFlight = true;
      try {
        let preview = deferred.current;
        if (preview && !(await api.isPreviewCurrent(preview.previewId))) {
          preview = null;
        }
        deferred.current = null;
        preview ??= await api.detectClipboard();
        if (disposed && preview) {
          await api.cancelImport(preview.previewId);
        } else if (preview && latest.current.blocked) {
          deferred.current = preview;
        } else if (preview) {
          latest.current.onPreview(preview);
        }
      } catch (error) {
        if (!disposed) latest.current.onError(errorMessage(error));
      } finally {
        inFlight = false;
      }
    }
    checkRef.current = () => {
      void check();
    };
    void api
      .onClipboardChanged(checkRef.current)
      .then((stop) => {
        if (disposed) stop();
        else unlisten = stop;
        void check();
      })
      .catch((error) => {
        if (!disposed) latest.current.onError(errorMessage(error));
      });
    const interval = window.setInterval(check, 1000);
    window.addEventListener("focus", check);
    return () => {
      disposed = true;
      checkRef.current = null;
      unlisten?.();
      clearInterval(interval);
      window.removeEventListener("focus", check);
    };
  }, [enabled]);
}
