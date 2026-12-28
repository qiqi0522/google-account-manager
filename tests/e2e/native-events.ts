import type { Page } from "@playwright/test";

declare global {
  interface Window {
    __testNativeEvents: {
      transformCallback: (callback: (event: unknown) => void) => number;
      command: (command: string, args: Record<string, unknown>) => number | null;
      emit: (name: string) => void;
    };
  }
}

/** Model the native Tauri event bridge without reading the user's real clipboard. */
export async function installNativeEvents(page: Page) {
  await page.addInitScript(() => {
    let next = 0;
    const callbacks = new Map<number, (event: unknown) => void>();
    const listeners = new Map<number, { event: string; handler: number }>();
    window.__testNativeEvents = {
      transformCallback: (callback) => {
        const id = ++next;
        callbacks.set(id, callback);
        return id;
      },
      command: (command, args) => {
        if (command === "plugin:event|listen") {
          const id = ++next;
          listeners.set(id, { event: String(args.event), handler: Number(args.handler) });
          return id;
        }
        if (command === "plugin:event|unlisten") listeners.delete(Number(args.eventId));
        return null;
      },
      emit: (name) => {
        for (const [id, listener] of listeners) {
          if (listener.event === name)
            callbacks.get(listener.handler)?.({ event: name, id, payload: null });
        }
      },
    };
    Object.defineProperty(window, "__TAURI_EVENT_PLUGIN_INTERNALS__", {
      value: {
        unregisterListener: (_name: string, id: number) => {
          listeners.delete(id);
        },
      },
    });
  });
}
