import type { LucideIcon } from 'lucide-react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export interface ModuleShellPageProps {
  title: string;
  sectionLabel: string;
  description: string;
  plannedCapabilities: string[];
  icon: LucideIcon;
  relatedLinks?: Array<{ to: string; label: string }>;
}

export function ModuleShellPage({
  title,
  sectionLabel,
  description,
  plannedCapabilities,
  icon: Icon,
  relatedLinks = [],
}: ModuleShellPageProps) {
  return (
    <section className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-medium text-sky-600 dark:text-sky-400">
              <Icon className="h-4 w-4" />
              <span>{sectionLabel}</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {title}
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {description}
            </p>
          </div>

          <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
            Module Shell · Upcoming Implementation
          </span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Planned Module Scope
          </h2>
          <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {plannedCapabilities.map((item, idx) => (
              <li
                key={item}
                className="flex items-start gap-3 py-3 first:pt-0 last:pb-0 text-sm text-slate-600 dark:text-slate-300"
              >
                <span className="font-mono text-xs text-slate-400 dark:text-slate-500 pt-0.5 tabular-nums">
                  0{idx + 1}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Related Navigation
          </h2>
          <div className="space-y-2">
            {relatedLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800/60"
              >
                <span>{link.label}</span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </Link>
            ))}
            <Link
              to="/"
              className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800/60"
            >
              <span>Public Landing Page</span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
