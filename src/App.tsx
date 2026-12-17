import { AccountDetail } from "./components/Accounts";
import { AccountsPanel } from "./components/AccountsPanel";
import { CategoryRail } from "./components/CategoryRail";
import { LoadingScreen, PageHeading, Toast } from "./components/Feedback";
import { Overview } from "./components/Overview";
import { Settings } from "./components/Settings";
import { TopNav } from "./components/TopNav";
import { VaultDialogs } from "./components/VaultDialogs";
import { useShortcuts } from "./hooks/useShortcuts";
import { useVault } from "./hooks/useVault";
import { APP_VERSION } from "./version";

const PAGE_HEADINGS = {
  authenticator: ["2FA 验证器", "验证码在本地生成，点一下就能复制。"],
  favorites: ["我的收藏", "常用的账号，放在手边。"],
} as const;

/** 外壳：顶部导航、可滚动的工作区、右侧详情面板，以及弹窗和提示。 */
export default function App() {
  const controller = useVault();
  const { status, accounts, feedback, list, codes, selection, dialogs, actions } = controller;
  const { view } = list;
  useShortcuts({
    modalOpen: dialogs.modal !== null,
    busy: feedback.busy,
    view,
    hasSelection: selection.selected !== null,
    query: list.query,
    onAdd: actions.accounts.add,
    onClearSearch: () => list.search(""),
    onCloseDetail: () => selection.select(null),
  });

  if (!status) return <LoadingScreen error={feedback.error} onRetry={actions.retryConnection} />;

  const hasDetail = view === "accounts" || view === "favorites";
  const hasRail = view !== "settings";
  return (
    <>
      <div className="app-backdrop" aria-hidden="true" />
      <div className="app-frame">
        <TopNav
          view={view}
          total={accounts.length}
          favorites={accounts.filter((account) => account.favorite).length}
          codes={accounts.filter((account) => account.hasTotp).length}
          onView={actions.changeView}
        />
        <div className={`frame-body ${hasRail ? "with-rail" : ""}`}>
          {hasRail && (
            <CategoryRail
              categories={list.platforms}
              total={list.viewTotal}
              active={list.platform}
              onPick={list.pickPlatform}
            />
          )}
          <main className="workspace">
            {view === "settings" ? (
              <Settings
                databasePath={status.databasePath}
                logPath={status.logPath}
                busy={feedback.busy}
                onBackup={actions.files.backup}
                onRestore={actions.files.requestRestore}
              />
            ) : (
              <div className="workspace-main">
                {view === "accounts" ? (
                  <Overview
                    groupCount={list.groups.length}
                    accounts={accounts}
                    onImport={actions.imports.openFromClipboard}
                    onView={actions.changeView}
                  />
                ) : (
                  <PageHeading title={PAGE_HEADINGS[view][0]} subtitle={PAGE_HEADINGS[view][1]} />
                )}
                <AccountsPanel controller={controller} />
              </div>
            )}
            {feedback.error && !dialogs.modal && (
              <div className="error-box workspace-error" role="alert">
                {feedback.error}
              </div>
            )}
            <footer className="workspace-footer">
              <span>
                <span className="dot" /> 数据只保存在这台电脑上
              </span>
              <span>账号管家 · v{APP_VERSION}</span>
            </footer>
          </main>
          {/* 详情面板独立于滚动区，像参考图一样固定浮在右侧 */}
          {hasDetail && (
            <AccountDetail
              account={selection.active}
              code={selection.active ? codes[selection.active.id] : undefined}
              password={selection.password}
              busy={feedback.busy}
              onCopy={actions.accounts.copy}
              onReveal={actions.accounts.revealPassword}
              onHide={actions.accounts.hidePassword}
              onEdit={actions.accounts.edit}
              onDelete={actions.accounts.requestDelete}
              onClose={() => selection.select(null)}
              onSaveNotes={actions.accounts.saveNotes}
            />
          )}
        </div>
      </div>
      <VaultDialogs controller={controller} />
      <Toast message={feedback.toast} onClose={() => feedback.setToast("")} />
    </>
  );
}
