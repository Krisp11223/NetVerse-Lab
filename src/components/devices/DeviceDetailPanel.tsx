import { Star, X } from 'lucide-react';
import { getDeviceTotalInterfaces } from '../../features/devices';
import type { DeviceModel, DeviceVisualState } from '../../types';
import { cn } from '../../utilities';
import { DeviceIllustration } from './DeviceIllustration';

export interface DeviceDetailPanelProps {
  model: DeviceModel;
  previewState: DeviceVisualState;
  onPreviewStateChange: (state: DeviceVisualState) => void;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onClose?: () => void;
}

const VISUAL_STATES: Array<{ value: DeviceVisualState; label: string }> = [
  { value: 'default', label: 'Default' },
  { value: 'hover', label: 'Hover' },
  { value: 'selected', label: 'Selected' },
  { value: 'online', label: 'Online' },
  { value: 'offline', label: 'Offline' },
  { value: 'warning', label: 'Warning' },
  { value: 'error', label: 'Error' },
  { value: 'dragging', label: 'Dragging' },
  { value: 'locked', label: 'Locked' },
];

function formatSpeed(speedMbps: number): string {
  if (speedMbps >= 1000) {
    return `${speedMbps / 1000} Gbps`;
  }
  return `${speedMbps} Mbps`;
}

export function DeviceDetailPanel({
  model,
  previewState,
  onPreviewStateChange,
  isFavorite,
  onToggleFavorite,
  onClose,
}: DeviceDetailPanelProps) {
  const totalInterfaces = getDeviceTotalInterfaces(model);

  return (
    <aside
      aria-label="Device model specifications"
      className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] space-y-5"
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div className="min-w-0">
          <p className="font-mono text-xs font-medium text-sky-600 dark:text-sky-400">
            {model.modelName}
          </p>
          <h2 className="mt-0.5 text-lg font-semibold text-slate-900 dark:text-white truncate">
            {model.name}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {model.vendor} · {model.deviceType}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-label={isFavorite ? 'Remove from favorite devices' : 'Add to favorite devices'}
            aria-pressed={isFavorite}
            className={cn(
              'inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors',
              isFavorite
                ? 'border-amber-400 bg-amber-50 text-amber-600 dark:border-amber-500/60 dark:bg-amber-950/40 dark:text-amber-400'
                : 'border-slate-200 text-slate-400 hover:bg-slate-50 hover:text-slate-700 dark:border-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200',
            )}
          >
            <Star className={cn('h-4 w-4', isFavorite && 'fill-current')} />
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close device details"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 xl:hidden dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Large Illustration & Interactive Visual State Selector */}
      <div className="space-y-2.5">
        <DeviceIllustration model={model} state={previewState} size="xl" showLabels />

        <div>
          <p className="mb-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Illustration State Preview
          </p>
          <div className="flex flex-wrap gap-1">
            {VISUAL_STATES.map(({ value, label }) => {
              const active = previewState === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => onPreviewStateChange(value)}
                  className={cn(
                    'rounded-md px-2 py-1 text-[11px] font-medium transition-colors',
                    active
                      ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700',
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
        {model.description}
      </p>

      {/* Metadata Summary */}
      <dl className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-[#0B1120]">
        <div>
          <dt className="text-slate-500 dark:text-slate-400">Model ID</dt>
          <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">{model.id}</dd>
        </div>
        <div>
          <dt className="text-slate-500 dark:text-slate-400">Total Interfaces</dt>
          <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {totalInterfaces}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500 dark:text-slate-400">Platform / OS</dt>
          <dd className="mt-0.5 text-slate-900 dark:text-slate-100">
            {model.osFamily ?? 'Hardware / Passive'}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500 dark:text-slate-400">SVG Asset ID</dt>
          <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
            {model.illustrationId}
          </dd>
        </div>
      </dl>

      {/* Interfaces Breakdown */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
          Interface Definitions
        </h3>
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-400">
              <tr>
                <th className="px-2.5 py-2 font-medium">Prefix</th>
                <th className="px-2.5 py-2 font-medium text-right">Qty</th>
                <th className="px-2.5 py-2 font-medium">Medium</th>
                <th className="px-2.5 py-2 font-medium text-right">Speed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {model.interfaceTemplates.map((tpl) => (
                <tr key={`${tpl.namePrefix}-${tpl.medium}`}>
                  <td className="px-2.5 py-2 font-mono text-slate-900 dark:text-slate-100">
                    {tpl.namePrefix}
                  </td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {tpl.count}
                  </td>
                  <td className="px-2.5 py-2 capitalize text-slate-600 dark:text-slate-400">
                    {tpl.medium}
                  </td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {formatSpeed(tpl.speedMbps)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Capabilities */}
      <div className="space-y-1.5">
        <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
          Supported Capabilities
        </h3>
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {model.capabilities.join(' · ')}
        </p>
      </div>

      {/* Default Configuration */}
      {model.defaultConfig && (
        <div className="space-y-1.5">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
            Default Configuration
          </h3>
          <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-200">
            {JSON.stringify(model.defaultConfig, null, 2)}
          </pre>
        </div>
      )}
    </aside>
  );
}
