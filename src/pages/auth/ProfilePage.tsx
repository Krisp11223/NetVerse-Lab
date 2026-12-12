import { KeyRound, LogOut, ShieldCheck, User, UserCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PROJECT_PERSISTENCE_STATUS, getAuthConfigurationStatus } from '../../services';
import { useAuthStore } from '../../store';

export function ProfilePage() {
  const mode = useAuthStore((state) => state.mode);
  const user = useAuthStore((state) => state.user);
  const guestStartedAt = useAuthStore((state) => state.guestStartedAt);
  const enterAsGuest = useAuthStore((state) => state.enterAsGuest);
  const exitGuestSession = useAuthStore((state) => state.exitGuestSession);
  const signOut = useAuthStore((state) => state.signOut);

  const authConfig = getAuthConfigurationStatus();

  return (
    <section className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-medium text-sky-600 dark:text-sky-400">
              <User className="h-4 w-4" />
              <span>Session &amp; Profile</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Account Profile
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Inspect your active session status, guest access state, and backend configuration.
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Current Session State
            </h2>
            {mode === 'authenticated' ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
                <span>Authenticated Session</span>
              </span>
            ) : mode === 'guest' ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                <UserCheck className="h-4 w-4" />
                <span>Guest Access (Unauthenticated)</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <KeyRound className="h-4 w-4" />
                <span>Not Signed In</span>
              </span>
            )}
          </div>

          {mode === 'authenticated' && user ? (
            <div className="space-y-3 text-sm">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Name</p>
                <p className="font-medium text-slate-900 dark:text-white">{user.fullName}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Email</p>
                <p className="font-mono text-xs text-slate-700 dark:text-slate-200">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={signOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : mode === 'guest' ? (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                You are using NetVerse Lab in <strong>Guest Access</strong> mode. Guest sessions are local to your browser and are distinct from an authenticated account.
              </p>
              {guestStartedAt && (
                <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Guest session started: {new Date(guestStartedAt).toLocaleString()}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  to="/login"
                  className="inline-flex items-center rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                >
                  Open Sign In
                </Link>
                <button
                  type="button"
                  onClick={exitGuestSession}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Exit Guest Mode</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                No active user session. You can continue immediately using Guest Access or open the Sign In screen.
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={enterAsGuest}
                  className="inline-flex items-center rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                >
                  Start Guest Session
                </button>
                <Link
                  to="/login"
                  className="inline-flex items-center rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Sign In
                </Link>
                <Link
                  to="/signup"
                  className="inline-flex items-center rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Create Account
                </Link>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
          <h2 className="border-b border-slate-200 pb-3 text-sm font-semibold text-slate-900 dark:border-slate-800 dark:text-white">
            Authentication &amp; Storage Configuration
          </h2>

          <div className="space-y-3 text-xs">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-[#0B1120]">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Authentication Provider
                </span>
                <span
                  className={
                    authConfig.configured
                      ? 'font-medium text-emerald-600 dark:text-emerald-400'
                      : 'font-medium text-amber-600 dark:text-amber-400'
                  }
                >
                  {authConfig.configured ? 'Configured' : 'Not Configured'}
                </span>
              </div>
              <p className="mt-1.5 leading-relaxed text-slate-600 dark:text-slate-400">
                {authConfig.summary}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-[#0B1120]">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Project Storage
                </span>
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  Session Memory (Cloud Disconnected)
                </span>
              </div>
              <p className="mt-1.5 leading-relaxed text-slate-600 dark:text-slate-400">
                {PROJECT_PERSISTENCE_STATUS.notice}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
