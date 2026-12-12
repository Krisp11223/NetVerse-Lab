import { Cloud, Database, GraduationCap, RotateCcw, Settings, UploadCloud } from 'lucide-react';
import { useState } from 'react';
import { ThemeSwitcher } from '../components';
import { cloudSyncService, SUPABASE_RLS_SCHEMA_SQL } from '../services';
import { useLearningStore, usePreferencesStore, useProjectsStore } from '../store';

export function SettingsPage() {
  const preferences = usePreferencesStore((state) => state.preferences);
  const updatePreferences = usePreferencesStore((state) => state.updatePreferences);
  const resetPreferences = usePreferencesStore((state) => state.resetPreferences);

  const activeProject = useProjectsStore((state) => state.activeProject);
  const importProjectFromJson = useProjectsStore((state) => state.importProjectFromJson);

  const learningProgress = useLearningStore((state) => state.progress);
  const resetProgress = useLearningStore((state) => state.resetLearningProgress);

  // Kept strictly in React memory (never persisted to localStorage/sessionStorage)
  const [supabaseAccessToken, setSupabaseAccessToken] = useState('');
  const [cloudMessage, setCloudMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);

  const cloudStatus = cloudSyncService.getStatus(supabaseAccessToken);

  const handleCloudPush = async () => {
    if (!activeProject) {
      setCloudMessage({ ok: false, text: 'Open or create a topology project before pushing.' });
      return;
    }
    setSyncBusy(true);
    const result = await cloudSyncService.pushProject(activeProject, {
      accessToken: supabaseAccessToken,
    });
    setSyncBusy(false);
    setCloudMessage({
      ok: result.ok,
      text: result.ok
        ? `Synced "${activeProject.metadata.name}" to Supabase RLS storage.`
        : (result.error ?? 'Cloud sync failed.'),
    });
  };

  const handleCloudPull = async () => {
    setSyncBusy(true);
    const result = await cloudSyncService.pullProjects({
      accessToken: supabaseAccessToken,
    });
    if (!result.ok || !result.data) {
      setSyncBusy(false);
      setCloudMessage({ ok: false, text: result.error ?? 'Cloud pull failed.' });
      return;
    }
    let importedCount = 0;
    for (const proj of result.data) {
      const outcome = await importProjectFromJson(proj);
      if (outcome.ok) importedCount += 1;
    }
    setSyncBusy(false);
    setCloudMessage({
      ok: true,
      text: `Pulled ${result.data.length} project(s) from Supabase (${importedCount} imported/updated locally).`,
    });
  };

  return (
    <section className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex items-center gap-2 text-xs font-medium text-sky-600 dark:text-sky-400">
          <Settings className="h-4 w-4" />
          <span>System Preferences &amp; Storage</span>
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Configure appearance, IndexedDB autosave, learning progress, and optional Supabase Row-Level Security synchronization.
        </p>
      </div>

      {/* Workspace Preferences */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Application Theme
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Choose Dark, Light, or follow your operating system theme.
            </p>
          </div>
          <ThemeSwitcher variant="segmented" />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Canvas Grid Overlay
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Display alignment guides in the network topology workspace.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={preferences.showGrid}
            onClick={() => updatePreferences({ showGrid: !preferences.showGrid })}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
              preferences.showGrid ? 'bg-sky-600 dark:bg-sky-500' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                preferences.showGrid ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Interface Labels
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Show port identifiers on topology links by default.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={preferences.showInterfaceLabels}
            onClick={() =>
              updatePreferences({ showInterfaceLabels: !preferences.showInterfaceLabels })
            }
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
              preferences.showInterfaceLabels
                ? 'bg-sky-600 dark:bg-sky-500'
                : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                preferences.showInterfaceLabels ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Debounced Auto-Save (IndexedDB)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Automatically save workspace topology changes locally after brief editing pauses.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={preferences.autoSave}
            onClick={() => updatePreferences({ autoSave: !preferences.autoSave })}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
              preferences.autoSave
                ? 'bg-sky-600 dark:bg-sky-500'
                : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                preferences.autoSave ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="border-t border-slate-200 pt-5 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={resetPreferences}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Preferences</span>
          </button>
        </div>
      </div>

      {/* Learning Progress Persistence */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <GraduationCap className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <span>Academy &amp; Guided Labs Progress (IndexedDB + Local Cache)</span>
            </h2>
            <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {learningProgress.completedLessonIds.length} lessons completed ·{' '}
              {learningProgress.completedLabIds.length} labs verified ·{' '}
              {Object.keys(learningProgress.quizScoresByLessonId ?? {}).length} quizzes scored
            </p>
          </div>
          <button
            type="button"
            onClick={() => void resetProgress()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Learning Progress</span>
          </button>
        </div>
      </div>

      {/* Optional Supabase Cloud Sync (RLS) */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Cloud className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              <span>Optional Cloud Synchronization (Supabase RLS)</span>
            </h2>
            <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
              {cloudStatus.label}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl">
              {cloudStatus.notice}
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
            <Database className="h-3.5 w-3.5 text-emerald-600" />
            <span>IndexedDB Primary</span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-6 space-y-1">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Session User JWT Bearer Token (In-Memory Only)
            </label>
            <input
              type="password"
              value={supabaseAccessToken}
              onChange={(e) => setSupabaseAccessToken(e.target.value)}
              placeholder="Paste authenticated user JWT from Supabase Auth (optional)"
              className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs dark:border-slate-700 dark:bg-[#0B1120]"
            />
          </div>
          <div className="sm:col-span-6 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={syncBusy}
              onClick={handleCloudPush}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950 whitespace-nowrap"
            >
              <UploadCloud className="h-3.5 w-3.5" />
              <span>Push Active Project</span>
            </button>
            <button
              type="button"
              disabled={syncBusy}
              onClick={handleCloudPull}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Cloud className="h-3.5 w-3.5" />
              <span>Pull Projects</span>
            </button>
          </div>
        </div>

        {cloudMessage && (
          <p
            role="status"
            className={`rounded-lg border px-3 py-2 text-xs ${
              cloudMessage.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200'
                : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200'
            }`}
          >
            {cloudMessage.text}
          </p>
        )}

        <details className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#0B1120]">
          <summary className="cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200">
            View Supabase PostgreSQL Table &amp; RLS Policy SQL
          </summary>
          <pre className="mt-2 overflow-x-auto font-mono text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
            {SUPABASE_RLS_SCHEMA_SQL}
          </pre>
        </details>
      </div>
    </section>
  );
}
