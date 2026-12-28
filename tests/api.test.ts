import { beforeEach, describe, expect, it, vi } from "vitest";

// 用模块替身拦截 IPC，校验每个封装函数发出的命令名和参数名。
// 参数名必须与 src-tauri/src/commands.rs 的函数参数一致（snake_case 由 Tauri 转为 camelCase），
// 写错时真实桌面端会直接报“缺少参数”，而浏览器里的界面测试替身发现不了。
const { invoke, listen } = vi.hoisted(() => ({
  invoke: vi.fn(async () => null),
  listen: vi.fn(async () => () => {}),
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/api/event", () => ({ listen }));

const api = await import("../src/api");
const account = {
  provider: "google" as const,
  email: "alice@example.com",
  password: "fictional-password",
  recoveryEmail: "",
  totpSecret: "",
  group: "",
  status: "active" as const,
  notes: "",
  favorite: false,
};

beforeEach(() => {
  invoke.mockClear();
  listen.mockClear();
});

describe("IPC 封装与 Rust 命令签名一致", () => {
  const cases: [string, () => Promise<unknown>, string, Record<string, unknown> | undefined][] = [
    ["getStatus", () => api.getStatus(), "get_status", undefined],
    ["listAccounts", () => api.listAccounts(), "list_accounts", undefined],
    ["getAccount", () => api.getAccount("a"), "get_account", { id: "a" }],
    [
      "saveAccount 新增",
      () => api.saveAccount(null, account),
      "save_account",
      { id: null, account },
    ],
    ["deleteAccount", () => api.deleteAccount("a"), "delete_account", { id: "a" }],
    ["toggleFavorite", () => api.toggleFavorite("a"), "toggle_favorite", { id: "a" }],
    [
      "updateNotes",
      () => api.updateNotes("a", "新备注"),
      "update_notes",
      { id: "a", notes: "新备注" },
    ],
    ["revealPassword", () => api.revealPassword("a"), "reveal_password", { id: "a" }],
    ["getCodes", () => api.getCodes(["a", "b"]), "get_codes", { ids: ["a", "b"] }],
    [
      "copyField",
      () => api.copyField("a", "credentials"),
      "copy_field",
      { id: "a", field: "credentials" },
    ],
    ["previewClipboard", () => api.previewClipboard(), "preview_clipboard", undefined],
    ["detectClipboard", () => api.detectClipboard(), "detect_clipboard", undefined],
    ["isPreviewCurrent", () => api.isPreviewCurrent("p"), "is_preview_current", { previewId: "p" }],
    ["previewText", () => api.previewText("x"), "preview_import", { text: "x" }],
    ["previewFile", () => api.previewFile(), "preview_file", undefined],
    [
      "previewPackage",
      () => api.previewPackage("口令口令口令口令口令"),
      "preview_package",
      { passphrase: "口令口令口令口令口令" },
    ],
    ["cancelImport 全部", () => api.cancelImport(null), "cancel_import", { previewId: null }],
    [
      "commitImport",
      () => api.commitImport("p", "update", ["工作", "项目"]),
      "commit_import",
      { previewId: "p", mode: "update", group: "工作", extraGroups: ["项目"] },
    ],
    [
      "exportTable",
      () => api.exportTable("csv", ["a"]),
      "export_file",
      { format: "csv", ids: ["a"] },
    ],
    [
      "exportPackage",
      () => api.exportPackage(null, "correct horse battery"),
      "export_package",
      { ids: null, passphrase: "correct horse battery" },
    ],
    ["backupVault", () => api.backupVault(), "backup_vault", undefined],
    ["restoreVault", () => api.restoreVault(), "restore_vault", undefined],
  ];

  it.each(cases)("%s", async (_name, run, command, args) => {
    await run();
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith(command, args);
  });

  it("剪贴板变化事件订阅 clipboard-changed", async () => {
    const handler = () => {};
    await api.onClipboardChanged(handler);
    expect(listen).toHaveBeenCalledWith("clipboard-changed", handler);
  });

  it("覆盖了 Rust 端注册的全部命令", async () => {
    const { readFile } = await import("node:fs/promises");
    const lib = await readFile(new URL("../src-tauri/src/lib.rs", import.meta.url), "utf8");
    const registered = [...lib.matchAll(/commands::(\w+),/g)].map((match) => match[1]).sort();
    const covered = [...new Set(cases.map((entry) => entry[2]))].sort();
    expect(covered).toEqual(registered);
  });
});
