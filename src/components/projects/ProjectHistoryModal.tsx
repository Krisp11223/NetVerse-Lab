import { History, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useProjectsStore } from '../../store';
import type { NetworkProject, ProjectVersionReason, ProjectVersionSnapshot } from '../../types';

export interface ProjectHistoryModalProps {
  project: NetworkProject;
  onClose: () => void;
  onRestored?: () => void;
}

const REASON_LABELS: Record<ProjectVersionReason, string> = {
  manual: 'Manual Save',
  autosave: 'Auto-Save',
  import: 'JSON Import',
  template: 'Template Init',
  'pre-restore': 'Pre-Restore Backup',
};

export function ProjectHistoryModal({
  project,
  onClose,
  onRestored,
}: ProjectHistoryModalProps) {
  const loadVersionsForProject = useProjectsStore(
    (state) => state.loadVersionsForProject,
  );
  const restoreProjectVersion = useProjectsStore(
    (state) => state.restoreProjectVersion,
  );
  const cachedVersions = useProjectsStore(
    (state) => state.projectVersionsById[project.metadata.id],
  );

  const [loading, setLoading] = useState(true);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void loadVersionsForProject(project.metadata.id).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [project.metadata.id, loadVersionsForProject]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const versions: ProjectVersionSnapshot[] = cachedVersions ?? [];

  const handleRestore = async (snapshot: ProjectVersionSnapshot) => {
    setRestoringId(snapshot.id);
    setStatusMessage(null);
    try {
      const ok = await restoreProjectVersion(project.metadata.id, snapshot.id);
      if (ok) {
        setStatusMessage(
          `Restored snapshot from ${new Date(snapshot.savedAt).toLocaleString()}. A pre-restore backup was saved automatically.`,
        );
        onRestored?.();
      } else {
        setStatusMessage('Unable to restore snapshot.');
      }
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-history-title"
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <History className="h-5 w-5 text-sky-600 dark:text-sky-400" />
            <div>
              <h2
                id="project-history-title"
                className="text-base font-semibold text-slate-900 dark:text-white"
              >
                Version History &amp; Recovery
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {project.metadata.name} · Stored locally in IndexedDB (up to 15 snapshots)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {statusMessage && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{statusMessage}</span>
          </div>
        )}

        <div className="mt-4 max-h-80 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          {loading ? (
            <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Loading local recovery snapshots...
            </p>
          ) : versions.length === 0 ? (
            <div className="p-6 text-center">
              <p className="text-xs font-medium text-slate-900 dark:text-white">
                No recovery snapshots recorded yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Save changes manually or let autosave commit updates to record recovery points.
              </p>
            </div>
          ) : (
            versions.map((snap) => (
              <div
                key={snap.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-white dark:bg-[#111827]"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {REASON_LABELS[snap.reason]}
                    </span>
                    {snap.label && (
                      <>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="text-slate-600 dark:text-slate-300 truncate">
                          {snap.label}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {new Date(snap.savedAt).toLocaleString()} · {snap.deviceCount} devices ·{' '}
                    {snap.connectionCount} links
                  </p>
                </div>

                <button
                  type="button"
                  disabled={restoringId !== null}
                  onClick={() => void handleRestore(snap)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{restoringId === snap.id ? 'Restoring...' : 'Restore'}</span>
                </button>
              </div>
            ))
          )}
        </div>

        <div className="mt-4 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
