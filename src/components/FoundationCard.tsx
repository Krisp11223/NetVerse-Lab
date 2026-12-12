import type { ReactNode } from 'react';
import { cn } from '../utilities';

export interface FoundationCardProps {
  title: string;
  description: string;
  icon?: ReactNode;
  className?: string;
}

export function FoundationCard({ title, description, icon, className }: FoundationCardProps) {
  return (
    <div
      className={cn(
        'rounded-lg border border-slate-800 bg-slate-900/60 p-4 text-slate-200',
        className,
      )}
    >
      <div className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-100">
        {icon}
        <span>{title}</span>
      </div>
      <p className="text-xs leading-relaxed text-slate-400">{description}</p>
    </div>
  );
}
