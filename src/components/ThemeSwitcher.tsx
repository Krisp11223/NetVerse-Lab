import { Monitor, Moon, Sun } from 'lucide-react';
import { usePreferencesStore } from '../store';
import type { ApplicationTheme } from '../types';
import { cn } from '../utilities';

export interface ThemeSwitcherProps {
  variant?: 'segmented' | 'compact';
  className?: string;
}

const THEME_OPTIONS: Array<{
  value: ApplicationTheme;
  label: string;
  icon: typeof Sun;
}> = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

export function ThemeSwitcher({ variant = 'compact', className }: ThemeSwitcherProps) {
  const theme = usePreferencesStore((state) => state.preferences.theme);
  const setTheme = usePreferencesStore((state) => state.setTheme);

  if (variant === 'segmented') {
    return (
      <div
        role="group"
        aria-label="Color theme"
        className={cn(
          'inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900',
          className,
        )}
      >
        {THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
          const active = theme === value;
          return (
            <button
              key={value}
              type="button"
              onClick={() => setTheme(value)}
              aria-pressed={active}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500',
                active
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200',
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  const nextTheme: ApplicationTheme =
    theme === 'dark' ? 'light' : theme === 'light' ? 'system' : 'dark';
  const ActiveIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;
  const themeLabel = theme === 'dark' ? 'Dark' : theme === 'light' ? 'Light' : 'System';

  return (
    <button
      type="button"
      onClick={() => setTheme(nextTheme)}
      aria-label={`Theme: ${themeLabel}. Click to switch to ${nextTheme}.`}
      title={`Theme: ${themeLabel} (click to switch)`}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800',
        className,
      )}
    >
      <ActiveIcon className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
      <span className="hidden sm:inline">{themeLabel}</span>
    </button>
  );
}
