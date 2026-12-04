import React, { useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Calendar,
  Check,
  Clock,
  GripVertical,
  Loader2,
  Paperclip,
  Pin,
  Repeat,
  Sparkles,
  Star,
  Zap,
} from 'lucide-react';
import { aiService } from '../../services/ai/AIService';
import { useAppStore } from '../../store/useAppStore';
import type { Task } from '../../types/domain';
import { cn, createId } from '../../utils/cn';
import { formatFriendlyDate, toLocalDateKey } from '../../utils/dates';
import { describeRecurrence } from '../../utils/recurrence';
import { PriorityBadge } from '../common/PriorityBadge';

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
  showProject = true,
}) => {
  const {
    snapshot,
    aiSettings,
    selectedTaskId,
    selectedTaskIds,
    setSelectedTaskId,
    toggleTaskSelection,
    toggleTaskDone,
    updateTask,
    pushToast,
  } = useAppStore();

  const [breakingDown, setBreakingDown] = useState(false);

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
  const project = snapshot.projects.find((p) => p.id === task.projectId);

  const completedSubs = task.subtasks.filter((s) => s.completed).length;
  const totalSubs = task.subtasks.length;
  const subPct = totalSubs > 0 ? Math.round((completedSubs / totalSubs) * 100) : 0;

  const handleQuickBreakdown = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (breakingDown) return;
    setBreakingDown(true);
    try {
      const res = await aiService.breakDownTask(task, aiSettings);
      const newSubs = res.data.map((title, idx) => ({
        id: createId(),
        title,
        completed: false,
        order: task.subtasks.length + idx,
      }));
      await updateTask(task.id, { subtasks: [...task.subtasks, ...newSubs] });
      pushToast(`AI added ${newSubs.length} subtasks (${res.providerUsed})`, true);
    } finally {
      setBreakingDown(false);
    }
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={() => setSelectedTaskId(task.id)}
      role="article"
      aria-label={task.title}
      className={cn(
        'group relative flex items-start gap-2.5 rounded-xl border bg-[var(--bg-surface)] px-3 py-[var(--row-py)] transition cursor-pointer',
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
          className="mt-0.5 cursor-grab touch-none rounded p-0.5 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-[var(--bg-elevated)]"
        >
          <GripVertical className="h-4 w-4" />
        </button>
      )}

      {/* Bulk Select Checkbox */}
      <input
        type="checkbox"
        checked={isBulkChecked}
        onChange={() => toggleTaskSelection(task.id)}
        onClick={(e) => e.stopPropagation()}
        aria-label={`Select ${task.title} for bulk actions`}
        className={cn(
          'mt-1 h-3.5 w-3.5 rounded border-[var(--border-strong)] accent-[var(--accent)] transition',
          selectedTaskIds.length > 0 || isBulkChecked
            ? 'opacity-100'
            : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
        )}
      />

      {/* Complete Toggle Button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          void toggleTaskDone(task.id);
        }}
        aria-label={task.status === 'done' ? `Mark "${task.title}" incomplete` : `Complete "${task.title}"`}
        className={cn(
          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition',
          task.status === 'done'
            ? 'border-emerald-500 bg-emerald-500 text-white'
            : PRIORITY_RING[task.priority]
        )}
      >
        {task.status === 'done' && <Check className="h-3 w-3 stroke-[3]" />}
      </button>

      {/* Main Content */}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <span
            className={cn(
              'text-sm font-medium leading-snug text-[var(--text-primary)]',
              task.status === 'done' && 'line-through text-[var(--text-muted)]'
            )}
          >
            {task.title}
          </span>

          <div className="flex shrink-0 items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition">
            {task.status !== 'done' && task.subtasks.length === 0 && (
              <button
                type="button"
                onClick={handleQuickBreakdown}
                disabled={breakingDown}
                title="AI Break into Subtasks"
                aria-label={`Break down ${task.title} into subtasks`}
                className="rounded-md p-1 text-[var(--accent)] hover:bg-[var(--accent-soft)] transition"
              >
                {breakingDown ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void updateTask(task.id, { isPinned: !task.isPinned });
              }}
              aria-label={task.isPinned ? 'Unpin task' : 'Pin task'}
              className={cn(
                'rounded-md p-1 transition',
                task.isPinned
                  ? 'text-amber-500 opacity-100'
                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]'
              )}
            >
              <Pin className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void updateTask(task.id, { isFavorite: !task.isFavorite });
              }}
              aria-label={task.isFavorite ? 'Remove favorite' : 'Favorite task'}
              className={cn(
                'rounded-md p-1 transition',
                task.isFavorite
                  ? 'text-yellow-500 opacity-100'
                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]'
              )}
            >
              <Star className={cn('h-3.5 w-3.5', task.isFavorite && 'fill-current')} />
            </button>
          </div>
        </div>

        {/* Metadata Chips */}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
          <PriorityBadge priority={task.priority} compact />

          {task.dueDate && (
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium',
                isOverdue
                  ? 'bg-red-500/10 text-red-700 dark:text-red-300'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
              )}
            >
              <Calendar className="h-3 w-3" />
              {formatFriendlyDate(task.dueDate, todayKey)}
              {task.dueTime ? ` · ${task.dueTime}` : ''}
            </span>
          )}

          {task.deadline && task.deadline !== task.dueDate && (
            <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/10 px-1.5 py-0.5 text-rose-700 dark:text-rose-300">
              Deadline: {formatFriendlyDate(task.deadline, todayKey)}
            </span>
          )}

          {task.estimatedMinutes > 0 && (
            <span className="inline-flex items-center gap-0.5 text-[var(--text-muted)]">
              <Clock className="h-3 w-3" />
              {task.estimatedMinutes}m
            </span>
          )}

          {task.energyLevel === 'high' && (
            <span className="inline-flex items-center gap-0.5 text-amber-800 dark:text-amber-300">
              <Zap className="h-3 w-3" />
              Deep
            </span>
          )}

          {task.recurrence && (
            <span
              className="inline-flex items-center gap-1 text-purple-700 dark:text-purple-300"
              title={describeRecurrence(task.recurrence)}
            >
              <Repeat className="h-3 w-3" />
              <span className="hidden sm:inline">{describeRecurrence(task.recurrence)}</span>
            </span>
          )}

          {showProject && (
            <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[var(--text-secondary)]">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: project?.color ?? '#64748b' }}
              />
              {project?.name ?? 'Inbox'}
            </span>
          )}

          {task.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 font-medium text-[var(--accent)]"
            >
              #{tag}
            </span>
          ))}

          {task.attachments.length > 0 && (
            <span className="inline-flex items-center gap-0.5 text-[var(--text-muted)]">
              <Paperclip className="h-3 w-3" />
              {task.attachments.length}
            </span>
          )}
        </div>

        {/* Subtask Progress Bar */}
        {totalSubs > 0 && (
          <div className="mt-2 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all"
                style={{ width: `${subPct}%` }}
              />
            </div>
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
              {completedSubs}/{totalSubs}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
