import {
  Bell,
  Check,
  ChevronDown,
  FolderKanban,
  Home,
  LogIn,
  LogOut,
  Settings,
  User,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../store';
import { cn } from '../utilities';

interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  read: boolean;
}

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-shell',
    title: 'NetVerse Lab Shell Ready',
    detail: 'Dashboard, My Projects, and session management views are active.',
    read: false,
  },
  {
    id: 'notif-theme',
    title: 'Theme Preference Synced',
    detail: 'Dark and light appearance settings persist across browser sessions.',
    read: false,
  },
];

export function NotificationsMenu() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const containerRef = useRef<HTMLDivElement>(null);

  const unreadCount = items.filter((item) => !item.read).length;

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const markAllRead = () => {
    setItems((prev) => prev.map((item) => ({ ...item, read: true })));
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="sr-only">{unreadCount} unread notifications</span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-800 dark:bg-[#111827] z-50"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-800">
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Notifications{unreadCount > 0 ? ` (${unreadCount})` : ''}
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300"
              >
                <Check className="h-3 w-3" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800/80">
            {items.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No notifications at this time.
              </p>
            ) : (
              items.map((item) => (
                <div key={item.id} className="py-2.5 first:pt-1 last:pb-1">
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={cn(
                        'text-xs font-medium',
                        item.read
                          ? 'text-slate-600 dark:text-slate-400'
                          : 'text-slate-900 dark:text-slate-100',
                      )}
                    >
                      {item.title}
                    </p>
                    {!item.read && (
                      <span className="text-[11px] font-medium text-sky-600 dark:text-sky-400">
                        New
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {item.detail}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function UserProfileMenu() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const mode = useAuthStore((state) => state.mode);
  const user = useAuthStore((state) => state.user);
  const enterAsGuest = useAuthStore((state) => state.enterAsGuest);
  const exitGuestSession = useAuthStore((state) => state.exitGuestSession);
  const signOut = useAuthStore((state) => state.signOut);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const triggerLabel =
    mode === 'authenticated' && user
      ? user.fullName
      : mode === 'guest'
        ? 'Guest'
        : 'Account';

  const statusText =
    mode === 'authenticated'
      ? 'Authenticated Session'
      : mode === 'guest'
        ? 'Guest Mode (Not Signed In)'
        : 'Not Signed In';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="User profile menu"
        className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        <span
          className={cn(
            'flex h-5 w-5 items-center justify-center rounded-md text-[11px] font-semibold text-white',
            mode === 'authenticated'
              ? 'bg-emerald-600'
              : mode === 'guest'
                ? 'bg-amber-600'
                : 'bg-slate-600',
          )}
        >
          <User className="h-3.5 w-3.5" />
        </span>
        <span className="hidden md:inline">{triggerLabel}</span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-800 dark:bg-[#111827] z-50"
        >
          <div className="border-b border-slate-100 px-2.5 py-2 dark:border-slate-800">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {mode === 'authenticated' && user ? user.fullName : triggerLabel}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{statusText}</p>
          </div>

          <div className="py-1">
            <Link
              to="/profile"
              onClick={() => setOpen(false)}
              role="menuitem"
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <User className="h-3.5 w-3.5 text-slate-400" />
              <span>Profile &amp; Session</span>
            </Link>
            <Link
              to="/projects"
              onClick={() => setOpen(false)}
              role="menuitem"
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <FolderKanban className="h-3.5 w-3.5 text-slate-400" />
              <span>My Projects</span>
            </Link>
            <Link
              to="/settings"
              onClick={() => setOpen(false)}
              role="menuitem"
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Settings className="h-3.5 w-3.5 text-slate-400" />
              <span>Settings</span>
            </Link>
            <Link
              to="/"
              onClick={() => setOpen(false)}
              role="menuitem"
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Home className="h-3.5 w-3.5 text-slate-400" />
              <span>Public Overview</span>
            </Link>
          </div>

          <div className="border-t border-slate-100 py-1 dark:border-slate-800">
            {mode !== 'authenticated' && (
              <>
                <Link
                  to="/login"
                  onClick={() => setOpen(false)}
                  role="menuitem"
                  className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <LogIn className="h-3.5 w-3.5 text-slate-400" />
                  <span>Sign In</span>
                </Link>
                <Link
                  to="/signup"
                  onClick={() => setOpen(false)}
                  role="menuitem"
                  className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <UserPlus className="h-3.5 w-3.5 text-slate-400" />
                  <span>Create Account</span>
                </Link>
              </>
            )}

            {mode === 'unauthenticated' && (
              <button
                type="button"
                onClick={() => {
                  enterAsGuest();
                  setOpen(false);
                }}
                role="menuitem"
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/40"
              >
                <UserCheck className="h-3.5 w-3.5" />
                <span>Enter Guest Mode</span>
              </button>
            )}

            {mode === 'guest' && (
              <button
                type="button"
                onClick={() => {
                  exitGuestSession();
                  setOpen(false);
                }}
                role="menuitem"
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <LogOut className="h-3.5 w-3.5 text-slate-400" />
                <span>Exit Guest Session</span>
              </button>
            )}

            {mode === 'authenticated' && (
              <button
                type="button"
                onClick={() => {
                  signOut();
                  setOpen(false);
                }}
                role="menuitem"
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
