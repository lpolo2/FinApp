import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { CurrencyProvider, CurrencyNotice } from './common/CurrencyContext';
import { ArchetypeGraph } from './workspace/graphs';
import { WorkspaceSupport } from './common/WorkspaceSupport';
import { useSidebarFit } from './common/useSidebarFit';
import { useWorkspaceNavigation } from './settings/useWorkspaceNavigation';
import type { View } from './common/finance';
import { demoProfile } from './common/finance';
import { useTheme } from './common/useTheme';
import {
  parseOverviewLayout,
  readSavedOverviewLayout,
  saveOverviewLayoutLocally,
  type OverviewLayout,
} from './common/overview-layout';
import type { UserProfile } from './views/SettingsTab';
import { WorkspaceSearch } from './search/WorkspaceSearch';
import type { WorkspaceSearchHandle } from './search/WorkspaceSearch';
import { SearchNavigation } from './search/SearchNavigation';
import type { SearchDestination, SearchTarget } from './search/search-model';

// Deferred the independent news desk and forecast library until their tabs were opened.
const HistoryTab = lazy(() => import('./history/HistoryTab'));
// Deferred the SVG insight carousel without adding chart-library weight to the sidebar.

const DEMO_PROFILES: Record<number, UserProfile> = {
  1: { username: 'alex_grad', displayName: 'Alex Rivera (Recent Grad)', profilePicture: null },
  2: { username: 'the_millers', displayName: 'The Miller Family', profilePicture: null },
  3: {
    username: 'jordan_fire',
    displayName: 'Jordan Vance (FIRE Strategist)',
    profilePicture: null,
  },
};

// Kept workspace navigation separate from account settings.
const views: {
  id: View;
  label: string;
  icon: string;
}[] = [
  { id: 'overview', label: 'Overview', icon: '◫' },
  { id: 'graph', label: 'Node Graph', icon: '⌘' },
  { id: 'cashflow', label: 'Cash flow', icon: '⇄' },
  { id: 'budgeting', label: 'Budgeting', icon: '▤' },
  { id: 'investing', label: 'Investments', icon: '↗' },
  { id: 'ai', label: 'Scenario guide', icon: '✦' },
  { id: 'history', label: 'Simulation History', icon: '◷' },
];
export default function App() {
  const { theme, selectTheme } = useTheme();
  const params = new URLSearchParams(location.search);
  const demo = true;
  const initialDemoProfile = demoProfile(params.get('profile'));
  const [profile, setProfile] = useState(initialDemoProfile);
  const layoutScope = 'demo:' + profile;
  const [overviewLayoutState, setOverviewLayoutState] = useState<{
    scope: string;
    layout: OverviewLayout;
  }>(() => ({
    scope: 'demo:' + initialDemoProfile,
    layout: readSavedOverviewLayout('demo:' + initialDemoProfile),
  }));
  const overviewLayout =
    overviewLayoutState.scope === layoutScope
      ? overviewLayoutState.layout
      : readSavedOverviewLayout(layoutScope);
  const navigation = useWorkspaceNavigation(views, `${demo ? 'demo' : 'user'}:${profile}`);
  const { view, search } = navigation;
  const [searchTarget, setSearchTarget] = useState<SearchTarget | null>(null);
  const searchRequest = useRef(0);
  const searchLauncher = useRef<WorkspaceSearchHandle>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  useSidebarFit(sidebarOpen);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountMenu = useRef<HTMLDivElement>(null);
  const accountButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!accountOpen) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !accountMenu.current?.contains(event.target)) {
        setAccountOpen(false);
      }
    }
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [accountOpen]);
  const [userProfile, setUserProfile] = useState<UserProfile>(DEMO_PROFILES[initialDemoProfile]);
  useEffect(() => setUserProfile(DEMO_PROFILES[profile] || DEMO_PROFILES[2]), [profile]);
  function selectOverviewLayout(choice: OverviewLayout) {
    const layout = parseOverviewLayout(choice);
    saveOverviewLayoutLocally(layoutScope, layout);
    setOverviewLayoutState({ scope: layoutScope, layout });
  }
  function openView(next: View) {
    setAccountOpen(false);
    const request = ++searchRequest.current;
    void navigation.navigate(next).then((allowed) => {
      if (allowed && request === searchRequest.current) setSearchTarget(null);
    });
  }
  async function openSearchResult(destination: SearchDestination) {
    setAccountOpen(false);
    const request = ++searchRequest.current;
    // Applied a destination only after existing settings draft protection allowed navigation.
    const allowed = await navigation.navigate(destination.view);
    if (allowed && request === searchRequest.current) setSearchTarget({ ...destination, request });
    return allowed && request === searchRequest.current;
  }

  return (
    <CurrencyProvider scope={layoutScope}>
      <SearchNavigation.Provider value={searchTarget}>
        {/* Scoped the material finish to the workspace without changing its layout or navigation. */}
        <div className="workspace-shell flex min-h-dvh max-[760px]:block">
          <aside
            id="workspace-sidebar"
            // Widened desktop navigation for Pulse and single-line labels; retained mobile sizing and automatic overflow.
            className={`w-66 shrink-0 border-r border-border p-[30px_18px] flex-col bg-raised sticky top-0 h-dvh max-[760px]:static max-[760px]:h-auto max-[760px]:w-full max-[760px]:px-4 max-[760px]:pt-3.75 max-[760px]:pb-2.25 max-[760px]:border-r-0 max-[760px]:border-b max-[760px]:border-border ${sidebarOpen ? 'flex' : 'hidden'}`}
          >
            <a
              className="text-[25px] font-bold flex items-center gap-2.25 px-3 tracking-[-1px] text-text max-[760px]:text-[22px] max-[760px]:p-0"
              href="/"
            >
              <span
                className="block shrink-0 w-8 h-8 rounded-full bg-brand max-[760px]:w-7 max-[760px]:h-7"
                aria-hidden="true"
              />
              FinApp
            </a>
            <div className="workspace-section-label text-[9px] tracking-[1.6px] text-subtle m-[51px_14px_14px] max-[760px]:hidden">
              YOUR WORKSPACE
            </div>
            <nav
              aria-label="Main navigation"
              className="max-[760px]:flex max-[760px]:gap-1.25 max-[760px]:mt-3.5 max-[760px]:overflow-auto"
            >
              {views.map((item) => (
                <button
                  key={item.id}
                  // Kept active and inactive colors exclusive so generated CSS order could not hide selection.
                  className={`border flex items-center text-left gap-3 rounded-lg p-3 w-full my-0.75 text-[13px] cursor-pointer transition-colors duration-150 max-[760px]:w-auto max-[760px]:whitespace-nowrap max-[760px]:text-[11px] max-[760px]:px-2.75 max-[760px]:py-2.25 max-[760px]:gap-1.75 ${view === item.id ? 'active bg-active-bg text-active-text border-active-border' : 'border-transparent bg-transparent text-(--ui-text-98a6bc) hover:bg-hover-bg hover:text-(--ui-text-edf2fa)'}`}
                  aria-current={view === item.id ? 'page' : undefined}
                  onClick={() => openView(item.id)}
                >
                  <span
                    className="text-[19px] w-5 text-center max-[760px]:text-[15px] max-[760px]:w-3.5"
                    aria-hidden="true"
                  >
                    {item.icon}
                  </span>
                  {item.label}
                </button>
              ))}
            </nav>
            <WorkspaceSupport />
          </aside>
          <main className="flex-1 min-w-0">
            <header className="workspace-header h-18.5 flex gap-5 items-center px-8 border-b border-border bg-header max-[760px]:h-15 max-[760px]:px-4 max-[760px]:gap-2.5">
              <button
                type="button"
                className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border text-muted transition-colors hover:bg-hover-bg hover:text-text"
                aria-controls="workspace-sidebar"
                aria-expanded={sidebarOpen}
                aria-label={sidebarOpen ? 'Hide workspace navigation' : 'Show workspace navigation'}
                title={sidebarOpen ? 'Hide workspace navigation' : 'Show workspace navigation'}
                onClick={() => setSidebarOpen((open) => !open)}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  className="size-5"
                  aria-hidden="true"
                >
                  <rect x="3" y="4" width="18" height="16" rx="3" />
                  <path d="M9 4v16" />
                </svg>
              </button>
              <div className="workspace-breadcrumb text-[13px] text-(--ui-text-7f8ea5) flex-1 max-[760px]:hidden">
                Workspace <span className="mx-2.5 text-(--ui-text-4b5971)">/</span>{' '}
                <strong className="text-(--ui-text-bac5d7) font-medium">
                  {view === 'settings' ? 'Settings' : views.find((v) => v.id === view)?.label}
                </strong>
              </div>
              <WorkspaceSearch
                key={`search-${demo}-${profile}`}
                ref={searchLauncher}
                userId={profile}
                demo={demo}
                onNavigate={openSearchResult}
              />
              <div
                ref={accountMenu}
                className="relative shrink-0 max-[760px]:ml-auto"
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setAccountOpen(false);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && accountOpen) {
                    event.stopPropagation();
                    setAccountOpen(false);
                    accountButton.current?.focus();
                  }
                }}
              >
                <button
                  type="button"
                  ref={accountButton}
                  className={`inline-flex min-h-8.5 items-center gap-2 rounded-lg px-2.5 text-sm font-medium cursor-pointer transition-colors ${
                    accountOpen || view === 'settings'
                      ? 'bg-active-bg text-active-text'
                      : 'text-muted hover:bg-hover-bg hover:text-text'
                  }`}
                  aria-label="User profile and settings"
                  title="User profile and settings"
                  aria-expanded={accountOpen}
                  aria-controls={accountOpen ? 'workspace-account-options' : undefined}
                  onClick={() => setAccountOpen((open) => !open)}
                >
                  {userProfile.profilePicture ? (
                    <img
                      src={userProfile.profilePicture}
                      alt=""
                      className="size-6 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      className="size-5 shrink-0"
                      aria-hidden="true"
                    >
                      <circle cx="12" cy="8" r="3.25" />
                      <path d="M5 20v-1a7 7 0 0 1 14 0v1" />
                    </svg>
                  )}
                  <span className="max-w-36 truncate max-[500px]:max-w-24">
                    {userProfile.displayName || userProfile.username || 'Profile'}
                  </span>
                  <svg
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="size-3 shrink-0"
                    aria-hidden="true"
                  >
                    <path d="m4 6 4 4 4-4" />
                  </svg>
                </button>
                {accountOpen && (
                  <div
                    id="workspace-account-options"
                    className="absolute right-0 top-full z-30 mt-2 w-52 space-y-1 rounded-xl border border-border bg-surface p-1.5 shadow-lg"
                  >
                    <button
                      type="button"
                      className="block w-full cursor-pointer rounded-lg px-3 py-2 text-left text-sm text-text hover:bg-hover-bg"
                      onClick={() => {
                        setAccountOpen(false);
                        searchLauncher.current?.open();
                      }}
                    >
                      Workspace shortcuts
                    </button>
                    <button
                      type="button"
                      className="block w-full cursor-pointer rounded-lg px-3 py-2 text-left text-sm text-text hover:bg-hover-bg"
                      onClick={() => void openSearchResult({ view: 'history', kind: 'page' })}
                    >
                      Saved demo simulations
                    </button>
                    <button
                      type="button"
                      className="block w-full cursor-pointer rounded-lg px-3 py-2 text-left text-sm text-text hover:bg-hover-bg"
                      onClick={() =>
                        void openSearchResult({
                          view: 'budgeting',
                          kind: 'section',
                          section: 'assets',
                        })
                      }
                    >
                      Sample assets
                    </button>
                    <button
                      type="button"
                      className="block w-full cursor-pointer rounded-lg px-3 py-2 text-left text-sm text-text hover:bg-hover-bg"
                      aria-current={view === 'settings' ? 'page' : undefined}
                      onClick={() => {
                        openView('settings');
                        accountButton.current?.focus();
                      }}
                    >
                      Demo settings
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                className="inline-flex shrink-0 items-center justify-center gap-1.75 whitespace-nowrap rounded-[7px] px-3.25 py-2.25 text-[11px] font-medium min-h-8.5 cursor-pointer bg-transparent border border-transparent text-(--ui-text-a4b2c9) hover:bg-(--ui-surface-hover-232f43) hover:text-text"
                onClick={() => location.assign('/')}
              >
                Exit demo ↗
              </button>
            </header>
            <CurrencyNotice />
            <div
              className="mx-4 mt-4 rounded-lg border border-border bg-surface p-3 text-xs text-muted"
              role="note"
            >
              Portfolio demo · Fictional finances and illustrative market prices. Changes stay in
              this browser. Please use sample values only. Forecasts are educational, not financial
              advice.
              <button
                className="ml-3 cursor-pointer underline"
                onClick={() => {
                  for (const key of Object.keys(localStorage))
                    if (key.startsWith('finapp')) localStorage.removeItem(key);
                  location.assign('/dashboard/');
                }}
              >
                Reset demo
              </button>
            </div>
            {demo && (
              <div className="p-[29px_32px_24px] flex justify-between items-center gap-5 max-[760px]:items-start max-[760px]:p-[23px_16px_18px] max-[760px]:flex-col max-[760px]:gap-4">
                {demo && (
                  <div className="ms-auto flex gap-2.5 items-center shrink-0 max-[760px]:w-full">
                    <span className="text-[9px] tracking-[1px] border border-(--ui-border-705822) text-(--ui-text-e8c67a) rounded px-1.75 py-1.25">
                      DEMO
                    </span>
                    <label className="sr-only" htmlFor="profile">
                      Demo profile
                    </label>
                    <select
                      id="profile"
                      className="text-xs min-w-45 bg-(--ui-surface-171e2b) border border-border rounded-lg text-(--ui-text-edf2fa) px-2.75 py-2.5 cursor-pointer max-[760px]:flex-1"
                      value={profile}
                      onChange={(e) => {
                        const next = demoProfile(e.target.value);
                        searchRequest.current++;
                        setSearchTarget(null);
                        setAccountOpen(false);
                        setProfile(next);
                        const url = new URL(location.href);
                        url.searchParams.set('profile', String(next));
                        history.replaceState(history.state, '', url);
                      }}
                    >
                      <option value={1}>Recent Grad</option>
                      <option value={2}>Mid-Career Family</option>
                      <option value={3}>FIRE Strategist</option>
                    </select>
                  </div>
                )}
              </div>
            )}
            <Suspense
              fallback={
                <p className="p-8 text-sm text-muted" role="status">
                  Opening your workspace…
                </p>
              }
            >
              {view === 'history' ? (
                <HistoryTab
                  key={`history-${demo}-${profile}`}
                  userId={profile}
                  demo={demo}
                  onOpenGraph={() => openView('graph')}
                />
              ) : (
                <ArchetypeGraph
                  key={`${demo}-${profile}`}
                  userId={profile}
                  demo={demo}
                  view={view}
                  search={search}
                  userProfile={userProfile}
                  profileStatus="ready"
                  onRetryProfile={() => {}}
                  onUpdateProfile={setUserProfile}
                  activeTheme={theme}
                  onSelectTheme={selectTheme}
                  overviewLayout={overviewLayout}
                  onSelectOverviewLayout={selectOverviewLayout}
                  onNavigate={openView}
                  settingsReturnLabel={navigation.returnLabel}
                  onCloseSettings={() => {
                    setAccountOpen(false);
                    void navigation.closeSettings();
                  }}
                  registerSettingsGuard={navigation.registerGuard}
                />
              )}
            </Suspense>
          </main>
        </div>
      </SearchNavigation.Provider>
    </CurrencyProvider>
  );
}
