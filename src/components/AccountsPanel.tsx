import { ClipboardPaste, Download, FileUp, Plus, Search } from "lucide-react";
import { PAGE_SIZE } from "../hooks/useAccountView";
import type { VaultController } from "../hooks/useVault";
import { AccountCards } from "./AccountCards";
import { AccountTable, Pagination } from "./Accounts";
import { Authenticator } from "./Authenticator";
import { FilterBar } from "./FilterBar";

const TITLES = {
  accounts: ["我的账号", "邮箱和常用网站账号都在这里"],
  favorites: ["收藏账号", "常用的账号放在这里"],
  authenticator: ["动态验证码", "标准 TOTP，兼容 Google / Microsoft Authenticator，每 30 秒刷新"],
} as const;

/** 账号区：标题与操作按钮、筛选栏、卡片 / 列表 / 验证码，以及分页。 */
export function AccountsPanel({ controller }: { controller: VaultController }) {
  const { accounts, list, codes, selection, feedback, actions } = controller;
  const { busy } = feedback;
  const view = list.view === "settings" ? "accounts" : list.view;
  const authenticator = view === "authenticator";
  const [title, subtitle] = TITLES[view];

  return (
    <section className="accounts-panel">
      <div className="section-heading">
        <div>
          <h2>
            {title}
            <span className="count-badge">{list.filtered.length}</span>
          </h2>
          <p>{subtitle}</p>
        </div>
        <div className="table-actions">
          <button
            type="button"
            className="button subtle compact"
            onClick={actions.imports.openFromFile}
            disabled={busy}
          >
            <FileUp size={15} />
            导入文件
          </button>
          <button
            type="button"
            className="button subtle compact"
            onClick={actions.files.requestExport}
            disabled={busy || !accounts.length}
          >
            <Download size={15} />
            导出
          </button>
          <button
            type="button"
            className="button subtle compact"
            onClick={actions.imports.openFromClipboard}
            disabled={busy}
          >
            <ClipboardPaste size={15} />
            剪贴板导入
          </button>
          <button
            type="button"
            className="button dark compact"
            title="添加账号（Ctrl+N）"
            onClick={actions.accounts.add}
            disabled={busy}
          >
            <Plus size={16} />
            添加账号
          </button>
        </div>
      </div>
      <FilterBar list={list} authenticator={authenticator} />
      {authenticator ? (
        <Authenticator
          accounts={list.visible}
          codes={codes}
          busy={busy}
          onCopy={actions.accounts.copy}
          onEdit={actions.accounts.edit}
        />
      ) : list.filtered.length === 0 && accounts.length > 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <Search size={26} />
          </div>
          <h3>没有找到匹配的账号</h3>
          <p>换个关键词、分组或状态试试，也可以直接添加新账号。</p>
        </div>
      ) : list.layout === "cards" && list.visible.length > 0 ? (
        <AccountCards
          accounts={list.visible}
          selected={selection.selected}
          busy={busy}
          onSelect={selection.select}
          onFavorite={actions.accounts.toggleFavorite}
          onDelete={actions.accounts.requestDelete}
        />
      ) : (
        // 列表视图；没有任何账号时它负责显示“从第一个账号开始”的空状态。
        <AccountTable
          accounts={list.visible}
          selected={selection.selected}
          busy={busy}
          onSelect={selection.select}
          onFavorite={actions.accounts.toggleFavorite}
          onImport={actions.imports.openFromClipboard}
          onAdd={actions.accounts.add}
        />
      )}
      <Pagination
        page={list.page}
        total={list.filtered.length}
        size={PAGE_SIZE}
        onPage={list.setPage}
      />
    </section>
  );
}
