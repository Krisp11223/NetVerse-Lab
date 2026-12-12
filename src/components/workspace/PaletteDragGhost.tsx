import { CheckCircle2, Move } from 'lucide-react';
import { getDeviceModelById } from '../../features/devices';
import type { CanvasPoint } from '../../features/workspace';
import { useWorkspaceStore } from '../../store';
import { cn } from '../../utilities';
import { DeviceIllustration } from '../devices';

export interface PaletteDragGhostProps {
  isOverCanvas: boolean;
  dropWorldPoint: CanvasPoint | null;
}

export function PaletteDragGhost({
  isOverCanvas,
  dropWorldPoint,
}: PaletteDragGhostProps) {
  const paletteDrag = useWorkspaceStore((state) => state.paletteDrag);
  if (!paletteDrag) return null;

  const model = getDeviceModelById(paletteDrag.modelId);
  if (!model) return null;

  return (
    <div
      aria-hidden="true"
      data-testid="palette-drag-ghost"
      style={{
        left: 0,
        top: 0,
        transform: `translate3d(${paletteDrag.clientX}px, ${paletteDrag.clientY}px, 0) translate(-50%, -50%)`,
      }}
      className={cn(
        'pointer-events-none fixed z-50 w-44 rounded-xl border p-2 shadow-lg backdrop-blur-xs transition-opacity duration-75',
        isOverCanvas
          ? 'border-sky-500 bg-white/90 opacity-85 dark:border-sky-400 dark:bg-[#0F172A]/90'
          : 'border-amber-400/80 bg-white/80 opacity-70 dark:border-amber-500/70 dark:bg-[#0F172A]/80',
      )}
    >
      <DeviceIllustration model={model} state="dragging" size="sm" className="w-full" />

      <div className="mt-1.5 space-y-0.5 text-center">
        <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
          {model.name}
        </p>
        <div
          className={cn(
            'inline-flex items-center justify-center gap-1 font-mono text-[10px] tabular-nums',
            isOverCanvas
              ? 'text-sky-700 dark:text-sky-300'
              : 'text-amber-700 dark:text-amber-300',
          )}
        >
          {isOverCanvas && dropWorldPoint ? (
            <>
              <CheckCircle2 className="h-3 w-3 shrink-0" />
              <span>
                Drop ({dropWorldPoint.x}, {dropWorldPoint.y})
              </span>
            </>
          ) : (
            <>
              <Move className="h-3 w-3 shrink-0" />
              <span>Move onto canvas</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
