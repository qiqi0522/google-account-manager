import { useCallback, useState } from "react";
import { type AccountInput, EMPTY_ACCOUNT, type ImportPreview } from "../types";

export type ModalKind = "import" | "export" | "editor" | "delete" | "restore";

/**
 * 弹窗状态：同一时间最多一个弹窗。这里只管“开哪个、带什么数据”，
 * 调用桌面命令的逻辑在 useVaultActions 里。所有函数都是稳定引用，
 * 剪贴板自动识别的 effect 依赖它们，不能每次渲染都变。
 */
export function useDialogs() {
  const [modal, setModal] = useState<ModalKind | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [autoDetected, setAutoDetected] = useState(false);
  const [editor, setEditor] = useState<AccountInput>({ ...EMPTY_ACCOUNT });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  /** 打开导入弹窗；`automatic` 表示由剪贴板自动识别触发。 */
  const openImport = useCallback((automatic: boolean, initial: ImportPreview | null = null) => {
    setAutoDetected(automatic);
    setPreview(initial);
    setModal("import");
  }, []);
  /** `id` 为 null 表示新增账号。 */
  const openEditor = useCallback((input: AccountInput, id: string | null) => {
    setEditor(input);
    setEditingId(id);
    setModal("editor");
  }, []);
  const openDelete = useCallback((id: string) => {
    setDeleteId(id);
    setModal("delete");
  }, []);
  const open = useCallback((kind: "export" | "restore") => setModal(kind), []);
  /** 关闭弹窗并丢弃其中的预览和编辑内容（可能含密码）。 */
  const close = useCallback(() => {
    setModal(null);
    setPreview(null);
    setEditor({ ...EMPTY_ACCOUNT });
    setEditingId(null);
  }, []);

  return {
    modal,
    preview,
    autoDetected,
    editor,
    editingId,
    deleteId,
    setPreview,
    openImport,
    openEditor,
    openDelete,
    open,
    close,
  };
}
export type Dialogs = ReturnType<typeof useDialogs>;
