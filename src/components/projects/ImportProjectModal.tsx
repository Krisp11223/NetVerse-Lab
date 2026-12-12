import { AlertCircle, CheckCircle2, FileUp, Upload, X } from 'lucide-react';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import type { ProjectImportResult } from '../../features/projects';
import { useProjectsStore } from '../../store';

export interface ImportProjectModalProps {
  onClose: () => void;
  onImported: (projectId: string) => void;
}

export function ImportProjectModal({ onClose, onImported }: ImportProjectModalProps) {
  const importProjectFromJson = useProjectsStore(
    (state) => state.importProjectFromJson,
  );
  const [rawJson, setRawJson] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [errorResult, setErrorResult] = useState<Extract<
    ProjectImportResult,
    { ok: false }
  > | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setErrorResult(null);
    try {
      const text = await file.text();
      setRawJson(text);
    } catch {
      setErrorResult({
        ok: false,
        error: 'Could not read the selected file.',
        details: ['Verify the file is readable UTF-8 JSON text.'],
      });
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorResult(null);
    setIsImporting(true);
    try {
      const result = await importProjectFromJson(rawJson);
      if (!result.ok) {
        setErrorResult(result);
        return;
      }
      onImported(result.project.metadata.id);
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-project-title"
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <FileUp className="h-5 w-5 text-sky-600 dark:text-sky-400" />
            <div>
              <h2
                id="import-project-title"
                className="text-base font-semibold text-slate-900 dark:text-white"
              >
                Import Topology JSON
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                All device models, IDs, ports, IP configs, and cables are strictly validated before loading.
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

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-[#0B1120]">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                {fileName ? `Loaded file: ${fileName}` : 'Select a .json NetVerse export file'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Supports NetVerse project JSON exports or paste raw JSON below.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0">
              <Upload className="h-3.5 w-3.5" />
              <span>Choose JSON</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleFileSelected}
                className="sr-only"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="import-json-textarea"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Project JSON Payload
            </label>
            <textarea
              id="import-json-textarea"
              rows={7}
              value={rawJson}
              onChange={(e) => {
                setRawJson(e.target.value);
                if (errorResult) setErrorResult(null);
              }}
              placeholder='{ "schema": "netverse-project", "schemaVersion": 1, "project": { ... } }'
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-[#0B1120] dark:text-slate-100"
            />
          </div>

          {errorResult && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200"
            >
              <div className="flex items-start gap-2 font-semibold">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                <span>{errorResult.error}</span>
              </div>
              {errorResult.details.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-6 font-mono text-[11px]">
                  {errorResult.details.map((detail, idx) => (
                    <li key={idx}>{detail}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {!errorResult && rawJson.trim().length > 0 && (
            <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <CheckCircle2 className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
              <span>Ready to validate schema, devices, interfaces, and cable endpoints.</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isImporting || !rawJson.trim()}
              className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
            >
              {isImporting ? 'Validating...' : 'Validate & Import'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
