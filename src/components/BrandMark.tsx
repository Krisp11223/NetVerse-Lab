import { cn } from '../utilities';

export interface BrandMarkProps {
  className?: string;
  showWordmark?: boolean;
}

export function BrandMark({ className, showWordmark = true }: BrandMarkProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 whitespace-nowrap shrink-0', className)}>
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1.5"
          y="1.5"
          width="25"
          height="25"
          rx="6"
          className="fill-slate-900 stroke-slate-700 dark:fill-slate-800 dark:stroke-slate-700"
          strokeWidth="1.5"
        />
        <path
          d="M8.5 18.5V9.5L19.5 18.5V9.5"
          stroke="#38BDF8"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="8.5" cy="9.5" r="2" fill="#0EA5E9" />
        <circle cx="19.5" cy="18.5" r="2" fill="#22D3EE" />
      </svg>
      {showWordmark && (
        <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white">
          NetVerse Lab
        </span>
      )}
    </span>
  );
}
