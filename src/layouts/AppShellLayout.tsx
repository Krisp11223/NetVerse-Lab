import { Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { BrandMark, NotificationsMenu, ThemeSwitcher, UserProfileMenu } from '../components';
import { usePreferencesStore, useProjectsStore, useWorkspaceStore } from '../store';
import { cn } from '../utilities';
import { SIDEBAR_GROUPS, TOP_NAV_LINKS } from './navigation';

export function AppShellLayout() {
  const sidebarCollapsed = useWorkspaceStore((state) => state.sidebarCollapsed);
  const toggleSidebar = useWorkspaceStore((state) => state.toggleSidebar);
  const hydrateFromStorage = useProjectsStore((state) => state.hydrateFromStorage);
  const storageHydrated = useProjectsStore((state) => state.storageHydrated);
  const activeProject = useProjectsStore((state) => state.activeProject);
  const isDirty = useProjectsStore((state) => state.isDirty);
  const saveActiveProjectNow = useProjectsStore((state) => state.saveActiveProjectNow);
  const autoSave = usePreferencesStore((state) => state.preferences.autoSave);
  const autoSaveDelayMs = usePreferencesStore(
    (state) => state.preferences.autoSaveDelayMs,
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const isWorkspaceRoute = location.pathname.startsWith('/workspace');

  useEffect(() => {
    void hydrateFromStorage();
  }, [hydrateFromStorage]);

  useEffect(() => {
    if (!storageHydrated || !activeProject || !isDirty || !autoSave) return;
    const delay = Math.max(400, autoSaveDelayMs || 1200);
    const timer = window.setTimeout(() => {
      void saveActiveProjectNow('autosave');
    }, delay);
    return () => window.clearTimeout(timer);
  }, [
    storageHydrated,
    activeProject,
    isDirty,
    autoSave,
    autoSaveDelayMs,
    saveActiveProjectNow,
  ]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        const state = useProjectsStore.getState();
        if (state.storageHydrated && state.activeProject && state.isDirty) {
          void state.saveActiveProjectNow('autosave');
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  return (
    <div
      className={cn(
        'flex flex-col bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100',
        isWorkspaceRoute ? 'h-screen h-dvh overflow-hidden' : 'min-h-screen',
      )}
    >
      <header className="sticky top-0 z-40 h-14 shrink-0 border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-[#0F172A]/95">
        <div className="flex h-full items-center justify-between gap-4 px-4 lg:px-6">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 lg:hidden dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>

            <Link
              to="/"
              aria-label="NetVerse Lab home"
              className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              <BrandMark />
            </Link>
          </div>

          <nav
            aria-label="Primary navigation"
            className="hidden xl:flex items-center gap-1 overflow-x-auto"
          >
            {TOP_NAV_LINKS.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  cn(
                    'rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500',
                    isActive
                      ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white',
                  )
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <NotificationsMenu />
            <ThemeSwitcher />
            <UserProfileMenu />
          </div>
        </div>
      </header>

      <div className={cn('flex flex-1 min-h-0', isWorkspaceRoute && 'overflow-hidden')}>
        {mobileMenuOpen && (
          <div
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 top-14 z-30 bg-slate-950/50 lg:hidden"
          />
        )}

        <aside
          aria-label="Workspace sidebar"
          className={cn(
            'fixed inset-y-0 top-14 left-0 z-30 flex min-h-0 flex-col border-r border-slate-200 bg-white transition-all duration-200 lg:static lg:top-0 dark:border-slate-800 dark:bg-[#0F172A]',
            isWorkspaceRoute && 'lg:h-full overflow-hidden',
            mobileMenuOpen ? 'translate-x-0 w-64' : '-translate-x-full lg:translate-x-0',
            sidebarCollapsed ? 'lg:w-16' : 'lg:w-64',
          )}
        >
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2.5 py-4 space-y-5">
            {SIDEBAR_GROUPS.map((group) => (
              <div key={group.id} className="space-y-1">
                {!sidebarCollapsed && (
                  <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wide text-slate-500 dark:text-slate-400">
                    {group.label}
                  </p>
                )}
                <ul className="space-y-0.5">
                  {group.items.map(({ to, label, icon: Icon }) => (
                    <li key={to}>
                      <NavLink
                        to={to}
                        title={sidebarCollapsed ? label : undefined}
                        className={({ isActive }) =>
                          cn(
                            'group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500',
                            sidebarCollapsed && 'lg:justify-center lg:px-0',
                            isActive
                              ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white',
                          )
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span
                          className={cn(
                            'truncate',
                            sidebarCollapsed && 'lg:hidden',
                          )}
                        >
                          {label}
                        </span>
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="hidden lg:flex items-center border-t border-slate-200 p-2.5 dark:border-slate-800">
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!sidebarCollapsed}
              className={cn(
                'flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200',
                sidebarCollapsed && 'justify-center px-0',
              )}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4 shrink-0" />
              ) : (
                <>
                  <PanelLeftClose className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">Collapse Sidebar</span>
                </>
              )}
            </button>
          </div>
        </aside>

        <main
          className={cn(
            'flex-1 min-w-0',
            location.pathname.startsWith('/workspace')
              ? 'flex flex-col min-h-0'
              : 'p-5 sm:p-6 lg:p-8',
          )}
        >
          {location.pathname.startsWith('/workspace') ? (
            <Outlet />
          ) : (
            <div className="mx-auto max-w-6xl">
              <Outlet />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
