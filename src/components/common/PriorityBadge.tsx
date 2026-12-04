import React from 'react';
import { Flag } from 'lucide-react';
import type { Priority } from '../../types/domain';

const PRIORITY_STYLES: Record<Priority, { label: string; color: string; bg: string }> = {
  1: { label: 'P1 Urgent', color: 'text-red-700 dark:text-red-300', bg: 'bg-red-500/10 border-red-500/25' },
  2: { label: 'P2 High', color: 'text-orange-700 dark:text-orange-300', bg: 'bg-orange-500/10 border-orange-500/25' },
  3: { label: 'P3 Medium', color: 'text-blue-700 dark:text-blue-300', bg: 'bg-blue-500/10 border-blue-500/25' },
  4: { label: 'P4 Low', color: 'text-slate-700 dark:text-slate-300', bg: 'bg-slate-500/10 border-slate-500/20' },
};

export const PriorityBadge: React.FC<{ priority: Priority; compact?: boolean }> = ({
  priority,
  compact = false,
}) => {
  const s = PRIORITY_STYLES[priority];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${s.color} ${s.bg}`}
    >
      <Flag className="h-2.5 w-2.5 fill-current" />
      {compact ? `P${priority}` : s.label}
    </span>
  );
};
