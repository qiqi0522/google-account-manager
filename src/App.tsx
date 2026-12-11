import { invoke } from "@tauri-apps/api/core";
import {
  ChevronRight,
  ClipboardPaste,
  Download,
  FileUp,
  Fingerprint,
  LayoutGrid,
  List,
  Plus,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { AccountCards } from "./components/AccountCards";
import { AccountDetail, AccountTable, Pagination } from "./components/Accounts";
import { Authenticator } from "./components/Authenticator";
import { Overview } from "./components/Overview";
import { Settings } from "./components/Settings";
import { Sidebar } from "./components/Sidebar";
import { VaultDialogs } from "./components/VaultDialogs";
import { PAGE_SIZE, useVault } from "./hooks/useVault";
import type { View } from "./types";

const VIEW_LABELS: Record<View, string> = {
  accounts: "账号工作台",
  favorites: "我的收藏",
  authenticator: "2FA 验证器",
  settings: "设置与备份",
};

/** Compose the desktop workspace using state and operations from the vault controller. */
export default function App() {
  const controller = useVault();
  const {
    status,
    accounts,
    view,
    query,
    group,
    selected,
    codes,
    password,
    modal,
    busy,
    error,
    toast,
    setQuery,
    setGroup,
    setPage,
    setSelected,
    setPassword,
    setModal,
    setDeleteId,
    setError,
    setToast,
    refreshStatus,
    refresh,
    action,
    openImport,
    edit,
    add,
    copy,
    changeView,
    groups,
    filtered,
    safePage,
    visible,
    active,
    layout,
    changeLayout,
    importFile,
  } = controller;

  if (!status)
    return (
      <main className="loading-page">
        <Fingerprint size={44} />
        <h2>正在读取本地账号</h2>
        <p>{error || "连接桌面服务…"}</p>
        {error && (
          <button type="button" className="button dark" onClick={() => void action(refreshStatus)}>
            重试连接
          </button>
        )}
      </main>
    );
  return (
    <>
      <div className="app-shell">
        <Sidebar
          view={view}
          total={accounts.length}
          favorites={accounts.filter((account) => account.favorite).length}
          codes={accounts.filter((account) => account.hasTotp).length}
          onView={changeView}
        />
        <div className="main-shell">
          <header className="topbar">
            <div className="breadcrumb">
              <span>我的空间</span>
              <ChevronRight size={13} />
              <b>{VIEW_LABELS[view]}</b>
            </div>
            <div className="topbar-right">
              <span className="private-label">
                <ClipboardPaste size={14} /> 剪贴板自动识别已开启
              </span>
              <span className="private-label">
                <ShieldCheck size={14} /> 本地加密保护中
              </span>
              <span className="topbar-divider" />
              <span className="workspace-label">
                <span className="mini-avatar">A</span>本地工作空间
              </span>
            </div>
          </header>
          <main className="workspace">
            {view === "settings" ? (
              <Settings
                databasePath={status.databasePath}
                busy={busy}
                onBackup={() =>
                  void action(async () => {
                    const path = await invoke<string | null>("backup_vault");
                    if (path) setToast(`加密备份已保存：${path}`);
                  })
                }
                onRestore={() => {
                  setError("");
                  setModal("restore");
                }}
              />
            ) : (
              <>
                {view === "accounts" ? (
                  <Overview accounts={accounts} onImport={() => openImport()} />
                ) : (
                  <div className="page-heading">
                    <span className="eyebrow">
                      {view === "authenticator"
                        ? "YOUR CODES, ALWAYS WITH YOU"
                        : "A PLACE FOR YOUR FAVORITES"}
                    </span>
                    <h1>
                      {VIEW_LABELS[view]}
                      <span className="heading-dot">✦</span>
                    </h1>
                    <p>
                      {view === "authenticator"
                        ? "在本地安全生成验证码，点击即可复制。"
                        : "重要的账号，留在触手可及的地方。"}
                    </p>
                  </div>
                )}
                <div className={`content-grid ${view === "authenticator" ? "single-column" : ""}`}>
                  <section className="accounts-panel panel">
                    <div className="section-heading">
                      <div>
                        <h2>
                          {view === "authenticator"
                            ? "动态验证码"
                            : view === "favorites"
                              ? "收藏账号"
                              : "我的账号"}
                          <span className="count-badge">{filtered.length}</span>
                        </h2>
                        <p>
                          {view === "authenticator"
                            ? "Google Authenticator 兼容 · 每 30 秒更新"
                            : "一个空间，安放你的所有 Google 账号"}
                        </p>
                      </div>
                      <div className="table-actions">
                        <button
                          type="button"
                          className="button subtle compact"
                          onClick={importFile}
                          disabled={busy}
                        >
                          <FileUp size={15} />
                          导入文件
                        </button>
                        <button
                          type="button"
                          className="button subtle compact"
                          onClick={() => {
                            setError("");
                            setModal("export");
                          }}
                          disabled={busy || !accounts.length}
                        >
                          <Download size={15} />
                          导出
                        </button>
                        <button
                          type="button"
                          className="button subtle compact"
                          onClick={() => openImport()}
                          disabled={busy}
                        >
                          <ClipboardPaste size={15} />
                          剪贴板导入
                        </button>
                        <button
                          type="button"
                          className="button dark compact"
                          onClick={add}
                          disabled={busy}
                        >
                          <Plus size={16} />
                          添加账号
                        </button>
                      </div>
                    </div>
                    <div className="filter-row">
                      <div className="filter-tabs">
                        <span className="filter-tab active">
                          {view === "authenticator" ? "全部验证码" : "全部 Google 账号"}
                        </span>
                        <span className="small muted">{filtered.length} 个</span>
                      </div>
                      <div className="filter-controls">
                        {view !== "authenticator" && (
                          <fieldset className="layout-toggle" aria-label="账号显示方式">
                            <button
                              type="button"
                              aria-pressed={layout === "cards"}
                              onClick={() => changeLayout("cards")}
                            >
                              <LayoutGrid size={14} />
                              卡片
                            </button>
                            <button
                              type="button"
                              aria-pressed={layout === "list"}
                              onClick={() => changeLayout("list")}
                            >
                              <List size={14} />
                              列表
                            </button>
                          </fieldset>
                        )}
                        <select
                          aria-label="筛选分组"
                          value={group}
                          onChange={(event) => {
                            setGroup(event.target.value);
                            setPage(0);
                          }}
                        >
                          <option value="">全部分组</option>
                          {groups.map((name) => (
                            <option key={name} value={name}>
                              {name}
                            </option>
                          ))}
                        </select>
                        <label className="search-input">
                          <Search size={15} />
                          <input
                            aria-label="搜索账号"
                            placeholder="搜索账号、分组或备注"
                            value={query}
                            onChange={(event) => {
                              setQuery(event.target.value);
                              setPage(0);
                            }}
                          />
                          {query && (
                            <button
                              className="icon-button"
                              type="button"
                              aria-label="清除搜索"
                              onClick={() => setQuery("")}
                            >
                              <X size={13} />
                            </button>
                          )}
                        </label>
                      </div>
                    </div>
                    {view === "authenticator" ? (
                      <Authenticator
                        accounts={visible}
                        codes={codes}
                        busy={busy}
                        onCopy={copy}
                        onEdit={edit}
                      />
                    ) : filtered.length === 0 && accounts.length > 0 ? (
                      <div className="empty-state">
                        <Search size={28} />
                        <h3>没有找到匹配的账号</h3>
                        <p>试试其他关键词、分组，或添加新的账号。</p>
                      </div>
                    ) : (
                      <AccountCollection
                        layout={layout}
                        accounts={visible}
                        selected={selected}
                        onSelect={(id) => {
                          setSelected(id);
                          setPassword("");
                        }}
                        onFavorite={(id) =>
                          void action(async () => {
                            await invoke("toggle_favorite", { id });
                            await refresh();
                          })
                        }
                        onImport={() => openImport()}
                        onAdd={add}
                        busy={busy}
                      />
                    )}
                    <Pagination
                      page={safePage}
                      total={filtered.length}
                      size={PAGE_SIZE}
                      onPage={setPage}
                    />
                  </section>
                  {view !== "authenticator" && (
                    <AccountDetail
                      account={active}
                      code={active ? codes[active.id] : undefined}
                      password={password}
                      busy={busy}
                      onCopy={copy}
                      onReveal={(id) =>
                        void action(async () =>
                          setPassword(await invoke<string>("reveal_password", { id })),
                        )
                      }
                      onHide={() => setPassword("")}
                      onEdit={edit}
                      onDelete={(id) => {
                        setDeleteId(id);
                        setError("");
                        setModal("delete");
                      }}
                    />
                  )}
                </div>
              </>
            )}
            {error && !modal && (
              <div className="error-box workspace-error" role="alert">
                {error}
              </div>
            )}
            <footer className="workspace-footer">
              <span>
                <span className="dot" /> 你的数据，安全地留在本地。
              </span>
              <span>
                ACCOUNT MANAGER <span className="tiny-dot">·</span> Google Edition 0.1.4
              </span>
            </footer>
          </main>
        </div>
      </div>
      <VaultDialogs controller={controller} />
      {toast && (
        <div className="toast" role="status">
          <ShieldCheck size={18} />
          <span>{toast}</span>
          <button
            type="button"
            className="icon-button"
            aria-label="关闭通知"
            onClick={() => setToast("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </>
  );
}

function AccountCollection(
  props: React.ComponentProps<typeof AccountTable> & { layout: "cards" | "list" },
) {
  if (props.layout === "cards" && props.accounts.length) return <AccountCards {...props} />;
  return <AccountTable {...props} />;
}
