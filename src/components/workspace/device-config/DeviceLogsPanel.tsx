import { Activity } from 'lucide-react';
import { useState } from 'react';
import type { Device, DeviceLogSource } from '../../../types';
import { cn } from '../../../utilities';

interface DeviceLogsPanelProps {
  device: Device;
}

const SOURCE_OPTIONS: Array<{ value: 'all' | DeviceLogSource; label: string }> = [
  { value: 'all', label: 'All Sources' },
  { value: 'system', label: 'System' },
  { value: 'config', label: 'Config' },
  { value: 'interface', label: 'Interface' },
  { value: 'cli', label: 'CLI' },
  { value: 'routing', label: 'Routing' },
  { value: 'service', label: 'Service' },
];

export function DeviceLogsPanel({ device }: DeviceLogsPanelProps) {
  const [sourceFilter, setSourceFilter] = useState<'all' | DeviceLogSource>('all');
  const logs = device.logs ?? [];
  const filtered =
    sourceFilter === 'all'
      ? logs
      : logs.filter((entry) => entry.source === sourceFilter);

  return (
    <div className="space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
          <Activity className="h-3.5 w-3.5 text-sky-500" />
          <span className="font-semibold">Device Event History</span>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            ({filtered.length})
          </span>
        </div>

        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as 'all' | DeviceLogSource)}
          className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-slate-200"
        >
          {SOURCE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 px-3 py-6 text-center text-[11px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
          No recorded events match this filter yet.
        </div>
      ) : (
        <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          {filtered.map((entry) => (
            <div key={entry.id} className="space-y-1 px-3 py-2">
              <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                <span
                  className={cn(
                    'uppercase font-semibold',
                    entry.severity === 'error'
                      ? 'text-red-600 dark:text-red-400'
                      : entry.severity === 'warning'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-sky-600 dark:text-sky-400',
                  )}
                >
                  {entry.source} · {entry.severity}
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  {new Date(entry.timestamp).toLocaleTimeString()}
                </span>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-800 dark:text-slate-200">
                {entry.message}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
