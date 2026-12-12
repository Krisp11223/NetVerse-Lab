import { Lock } from 'lucide-react';
import type { DeviceModel, DeviceVisualState } from '../../types';
import { cn } from '../../utilities';
import { EndpointIotSvg } from './svg/EndpointIotSvg';
import { IspServerSvg } from './svg/IspServerSvg';
import { NetworkHardwareSvg } from './svg/NetworkHardwareSvg';
import { VISUAL_STATE_CONFIG } from './svg/stateStyles';

export type DeviceIllustrationSize = 'sm' | 'md' | 'lg' | 'xl';

export interface DeviceIllustrationProps {
  model: Pick<DeviceModel, 'name' | 'modelName' | 'illustrationId'>;
  state?: DeviceVisualState;
  size?: DeviceIllustrationSize;
  showLabels?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<DeviceIllustrationSize, string> = {
  sm: 'h-16 w-24',
  md: 'h-24 w-full',
  lg: 'h-32 w-full',
  xl: 'h-40 w-full',
};

export function DeviceIllustration({
  model,
  state = 'default',
  size = 'md',
  showLabels = false,
  className,
}: DeviceIllustrationProps) {
  const theme = VISUAL_STATE_CONFIG[state];

  return (
    <div
      className={cn(
        'relative flex flex-col items-center justify-center rounded-lg border p-2 transition-all duration-150 select-none',
        theme.frameClass,
        theme.opacityClass,
        className,
      )}
    >
      {state === 'selected' && (
        <>
          <span aria-hidden="true" className="absolute -top-1 -left-1 h-2 w-2 rounded-xs bg-sky-500" />
          <span aria-hidden="true" className="absolute -top-1 -right-1 h-2 w-2 rounded-xs bg-sky-500" />
          <span aria-hidden="true" className="absolute -bottom-1 -left-1 h-2 w-2 rounded-xs bg-sky-500" />
          <span aria-hidden="true" className="absolute -bottom-1 -right-1 h-2 w-2 rounded-xs bg-sky-500" />
        </>
      )}

      {state === 'locked' && (
        <span
          title="Locked"
          className="absolute top-1.5 right-1.5 inline-flex h-5 w-5 items-center justify-center rounded bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
        >
          <Lock className="h-3 w-3" />
        </span>
      )}

      <svg
        viewBox="0 0 160 96"
        className={cn(SIZE_CLASSES[size], 'max-w-full')}
        role="img"
        aria-label={`${model.name} (${model.modelName}) hardware illustration`}
      >
        <NetworkHardwareSvg
          illustrationId={model.illustrationId}
          ledFill={theme.ledFill}
          accentStroke={theme.accentStroke}
        />
        <EndpointIotSvg illustrationId={model.illustrationId} ledFill={theme.ledFill} />
        <IspServerSvg
          illustrationId={model.illustrationId}
          modelName={model.modelName}
          ledFill={theme.ledFill}
        />
      </svg>

      {showLabels && (
        <div className="mt-1.5 w-full text-center">
          <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
            {model.name}
          </p>
          <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {model.modelName}
          </p>
        </div>
      )}
    </div>
  );
}
