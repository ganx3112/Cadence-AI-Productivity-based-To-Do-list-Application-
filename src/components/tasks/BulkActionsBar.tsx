import React from 'react';
import { Calendar, CheckCircle2, FolderInput, Trash2, X } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { Priority } from '../../types/domain';
import { addDays, toLocalDateKey } from '../../utils/dates';

export const BulkActionsBar: React.FC = () => {
  const {
    selectedTaskIds,
    snapshot,
    bulkUpdateTasks,
    bulkDeleteTasks,
    clearTaskSelection,
  } = useAppStore();

  if (selectedTaskIds.length === 0) return null;

  const today = toLocalDateKey();

  return (
    <div
      className="fixed bottom-16 left-1/2 z-40 flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 shadow-[var(--shadow-float)] md:bottom-6"
      role="region"
      aria-label="Bulk task actions"
    >
      <span className="text-xs font-semibold text-[var(--accent)]">
        {selectedTaskIds.length} selected
      </span>

      <div className="h-4 w-px bg-[var(--border-subtle)]" />

      <button
        type="button"
        onClick={() => {
          void bulkUpdateTasks(selectedTaskIds, { status: 'done' });
          clearTaskSelection();
        }}
        className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/12 px-2.5 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20"
      >
        <CheckCircle2 className="h-3.5 w-3.5" />
        Complete
      </button>

      <button
        type="button"
        onClick={() => {
          void bulkUpdateTasks(selectedTaskIds, { dueDate: today });
          clearTaskSelection();
        }}
        className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        <Calendar className="h-3.5 w-3.5" />
        Today
      </button>

      <button
        type="button"
        onClick={() => {
          void bulkUpdateTasks(selectedTaskIds, { dueDate: addDays(today, 1) });
          clearTaskSelection();
        }}
        className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        Tomorrow
      </button>

      <select
        aria-label="Bulk set priority"
        defaultValue=""
        onChange={(e) => {
          const val = Number(e.target.value) as Priority;
          if ([1, 2, 3, 4].includes(val)) {
            void bulkUpdateTasks(selectedTaskIds, { priority: val });
            clearTaskSelection();
          }
        }}
        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs text-[var(--text-secondary)]"
      >
        <option value="" disabled>
          Priority...
        </option>
        <option value="1">P1 Urgent</option>
        <option value="2">P2 High</option>
        <option value="3">P3 Medium</option>
        <option value="4">P4 Low</option>
      </select>

      <div className="inline-flex items-center gap-1">
        <FolderInput className="h-3.5 w-3.5 text-[var(--text-muted)]" />
        <select
          aria-label="Bulk move to project"
          defaultValue=""
          onChange={(e) => {
            if (e.target.value) {
              void bulkUpdateTasks(selectedTaskIds, { projectId: e.target.value });
              clearTaskSelection();
            }
          }}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs text-[var(--text-secondary)]"
        >
          <option value="" disabled>
            Move to...
          </option>
          <option value="inbox">Inbox</option>
          {snapshot.projects
            .filter((p) => !p.isFolder)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </select>
      </div>

      <button
        type="button"
        onClick={() => void bulkDeleteTasks(selectedTaskIds)}
        className="inline-flex items-center gap-1 rounded-lg bg-red-500/12 px-2.5 py-1 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/20"
      >
        <Trash2 className="h-3.5 w-3.5" />
        Delete
      </button>

      <button
        type="button"
        onClick={clearTaskSelection}
        aria-label="Clear selection"
        className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
