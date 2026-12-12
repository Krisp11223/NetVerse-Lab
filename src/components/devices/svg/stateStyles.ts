import type { DeviceVisualState } from '../../../types';

export interface VisualStateTheme {
  ledFill: string;
  accentStroke: string;
  frameClass: string;
  opacityClass: string;
  stateLabel: string | null;
}

export const VISUAL_STATE_CONFIG: Record<DeviceVisualState, VisualStateTheme> = {
  default: {
    ledFill: '#64748B',
    accentStroke: '#475569',
    frameClass: 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-[#0B1120]',
    opacityClass: 'opacity-100',
    stateLabel: null,
  },
  hover: {
    ledFill: '#38BDF8',
    accentStroke: '#0EA5E9',
    frameClass: 'border-sky-400 bg-sky-50/40 dark:border-sky-500/80 dark:bg-sky-950/25',
    opacityClass: 'opacity-100',
    stateLabel: 'Hover',
  },
  selected: {
    ledFill: '#0EA5E9',
    accentStroke: '#0284C7',
    frameClass:
      'border-sky-500 bg-sky-50/60 ring-2 ring-sky-500/25 dark:border-sky-400 dark:bg-sky-950/35 dark:ring-sky-400/25',
    opacityClass: 'opacity-100',
    stateLabel: 'Selected',
  },
  online: {
    ledFill: '#22C55E',
    accentStroke: '#16A34A',
    frameClass: 'border-emerald-400/80 bg-emerald-50/30 dark:border-emerald-500/60 dark:bg-emerald-950/20',
    opacityClass: 'opacity-100',
    stateLabel: 'Online',
  },
  offline: {
    ledFill: '#475569',
    accentStroke: '#334155',
    frameClass: 'border-slate-200 bg-slate-100/70 dark:border-slate-800 dark:bg-slate-950/80',
    opacityClass: 'opacity-55 grayscale-[40%]',
    stateLabel: 'Offline',
  },
  warning: {
    ledFill: '#F59E0B',
    accentStroke: '#D97706',
    frameClass: 'border-amber-400 bg-amber-50/40 dark:border-amber-500/70 dark:bg-amber-950/25',
    opacityClass: 'opacity-100',
    stateLabel: 'Warning',
  },
  error: {
    ledFill: '#EF4444',
    accentStroke: '#DC2626',
    frameClass: 'border-red-500 bg-red-50/40 dark:border-red-500/80 dark:bg-red-950/25',
    opacityClass: 'opacity-100',
    stateLabel: 'Error',
  },
  dragging: {
    ledFill: '#38BDF8',
    accentStroke: '#0EA5E9',
    frameClass:
      'border-dashed border-sky-500 bg-sky-50/50 shadow-md dark:border-sky-400 dark:bg-sky-950/30',
    opacityClass: 'opacity-80 scale-[0.98]',
    stateLabel: 'Dragging',
  },
  locked: {
    ledFill: '#94A3B8',
    accentStroke: '#64748B',
    frameClass: 'border-slate-300 bg-slate-100/80 dark:border-slate-700 dark:bg-slate-900/70',
    opacityClass: 'opacity-90',
    stateLabel: 'Locked',
  },
};
