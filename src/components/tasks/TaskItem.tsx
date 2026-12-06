import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Calendar, Check, CheckSquare, GripVertical } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { Task } from '../../types/domain';
import { cn } from '../../utils/cn';
import { formatFriendlyDate, toLocalDateKey } from '../../utils/dates';

interface TaskItemProps {
  task: Task;
  draggable?: boolean;
  showProject?: boolean;
}

const PRIORITY_RING: Record<number, string> = {
  1: 'border-red-500 hover:bg-red-500/15',
  2: 'border-orange-500 hover:bg-orange-500/15',
  3: 'border-blue-500 hover:bg-blue-500/15',
  4: 'border-slate-400 hover:bg-slate-400/15',
};

export const TaskItem: React.FC<TaskItemProps> = ({
  task,
  draggable = false,
}) => {
  const {
    snapshot,
    selectedTaskId,
    selectedTaskIds,
    setSelectedTaskId,
    toggleTaskSelection,
    toggleTaskDone,
  } = useAppStore();

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id, disabled: !draggable });

  const style = draggable
    ? {
        transform: CSS.Transform.toString(transform),
        transition,
      }
    : undefined;

  const todayKey = toLocalDateKey();
  const isOverdue = Boolean(task.dueDate && task.dueDate < todayKey && task.status !== 'done');
  const isSelected = selectedTaskId === task.id;
  const isBulkChecked = selectedTaskIds.includes(task.id);

  const completedSubs = task.subtasks.filter((s) => s.completed).length;
  const totalSubs = task.subtasks.length;
  const subPct = totalSubs > 0 ? Math.round((completedSubs / totalSubs) * 100) : 0;

  const formatTime = (timeStr: string) => {
    if (snapshot.preferences.timeFormat === '24h') return timeStr;
    const [hh, mm] = timeStr.split(':').map(Number);
    if (Number.isNaN(hh) || Number.isNaN(mm)) return timeStr;
    const suffix = hh >= 12 ? 'PM' : 'AM';
    const h12 = hh % 12 || 12;
    return `${h12}:${String(mm).padStart(2, '0')} ${suffix}`;
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={() => setSelectedTaskId(task.id)}
      role="article"
      aria-label={task.title}
      className={cn(
        'group relative flex items-start gap-3 rounded-2xl border bg-[var(--bg-surface)] px-3.5 py-3 transition cursor-pointer',
        isSelected
          ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]'
          : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
        isDragging && 'opacity-55 shadow-lg z-20',
        task.status === 'done' && 'opacity-65'
      )}
    >
      {/* Drag Handle */}
      {draggable && (
        <button
          type="button"
          {...attributes}
          {...listeners}
          onClick={(e) => e.stopPropagation()}
          aria-label="Drag to reorder task"
          className="mt-1 cursor-grab touch-none rounded p-0.5 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-[var(--bg-elevated)]"
        >
          <GripVertical className="h-4 w-4" />
        </button>
      )}

      {/* Bulk Select Checkbox (shown only during active selection or desktop hover) */}
      {(selectedTaskIds.length > 0 || isBulkChecked) && (
        <input
          type="checkbox"
          checked={isBulkChecked}
          onChange={() => toggleTaskSelection(task.id)}
          onClick={(e) => e.stopPropagation()}
          aria-label={`Select ${task.title} for bulk actions`}
          className="mt-1.5 h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent)]"
        />
      )}

      {/* Completion Circle */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          void toggleTaskDone(task.id);
        }}
        aria-label={task.status === 'done' ? `Mark "${task.title}" incomplete` : `Complete "${task.title}"`}
        className={cn(
          'mt-0.5 flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-full border-2 transition',
          task.status === 'done'
            ? 'border-emerald-500 bg-emerald-500 text-white'
            : PRIORITY_RING[task.priority]
        )}
      >
        {task.status === 'done' && <Check className="h-3 w-3 stroke-[3]" />}
      </button>

      {/* Main Content: Title, Due Date/Time, and Subtle Sub-task Progress */}
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            'text-[16px] font-medium leading-snug text-[var(--text-primary)]',
            task.status === 'done' && 'line-through text-[var(--text-muted)]'
          )}
        >
          {task.title}
        </div>

        {(task.dueDate || totalSubs > 0) && (
          <div className="mt-2 flex flex-wrap items-center gap-2.5 text-xs">
            {task.dueDate && (
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-medium',
                  isOverdue
                    ? 'bg-red-500/10 text-red-700 dark:text-red-300'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                )}
              >
                <Calendar className="h-3.5 w-3.5" />
                {formatFriendlyDate(task.dueDate, todayKey)}
                {task.dueTime ? ` · ${formatTime(task.dueTime)}` : ''}
              </span>
            )}

            {totalSubs > 0 && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
                <CheckSquare className="h-3.5 w-3.5" />
                <span>
                  {completedSubs}/{totalSubs}
                </span>
                <span className="h-1.5 w-12 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                  <span
                    className="block h-full rounded-full bg-[var(--accent)] transition-all"
                    style={{ width: `${subPct}%` }}
                  />
                </span>
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
