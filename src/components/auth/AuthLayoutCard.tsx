import { AlertTriangle, ArrowLeft, ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandMark, ThemeSwitcher } from '../index';
import { getAuthConfigurationStatus } from '../../services';
import { useAuthStore } from '../../store';

export interface AuthLayoutCardProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
  showGuestOption?: boolean;
}

export function AuthLayoutCard({
  title,
  subtitle,
  children,
  footer,
  showGuestOption = true,
}: AuthLayoutCardProps) {
  const navigate = useNavigate();
  const enterAsGuest = useAuthStore((state) => state.enterAsGuest);
  const authConfig = getAuthConfigurationStatus();

  const handleGuestAccess = () => {
    enterAsGuest();
    navigate('/dashboard');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6 dark:border-slate-800 dark:bg-[#0F172A]">
        <div className="flex items-center gap-4">
          <Link
            to="/"
            className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <BrandMark />
          </Link>
          <Link
            to="/"
            className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Overview</span>
          </Link>
        </div>
        <ThemeSwitcher />
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-7 dark:border-slate-800 dark:bg-[#111827]">
            <div className="space-y-1.5">
              <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
                {title}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>
            </div>

            {!authConfig.configured && (
              <div
                role="status"
                className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div className="space-y-1">
                    <p className="font-semibold">Authentication Provider Not Configured</p>
                    <p className="leading-relaxed">
                      {authConfig.summary} Missing:{' '}
                      <span className="font-mono">{authConfig.missingVariables.join(', ')}</span>.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-5">{children}</div>

            {showGuestOption && (
              <div className="mt-5 border-t border-slate-200 pt-5 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleGuestAccess}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  <span>Continue as Guest</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <p className="mt-2 text-center text-xs text-slate-500 dark:text-slate-400">
                  Guest access enters the workspace locally without an authenticated account.
                </p>
              </div>
            )}

            {footer && (
              <div className="mt-5 border-t border-slate-200 pt-4 text-center text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
                {footer}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
