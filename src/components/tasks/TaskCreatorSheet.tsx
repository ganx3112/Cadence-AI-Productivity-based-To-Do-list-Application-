import React, { useEffect, useState } from 'react';
import { Calendar, CheckSquare, Clock, Flag, Plus, Trash2, X } from 'lucide-react';
import { useBackButtonDismiss } from '../../hooks/useOutsideDismiss';
import { useAppStore } from '../../store/useAppStore';
import type { Priority, Subtask } from '../../types/domain';
import { createId } from '../../utils/cn';
import { addDays, toLocalDateKey } from '../../utils/dates';
import { parseNaturalLanguageTask } from '../../utils/nlParser';

interface TaskCreatorSheetProps {
  open: boolean;
  onClose: () => void;
  defaultProjectId?: string;
}

type DatePreset = 'none' | 'today' | 'tomorrow' | 'custom';

export const TaskCreatorSheet: React.FC<TaskCreatorSheetProps> = ({
  open,
  onClose,
  defaultProjectId = 'inbox',
}) => {
  const { snapshot, createTask, pushToast } = useAppStore();
  const quickPrefs = snapshot.preferences.quickAdd;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [datePreset, setDatePreset] = useState<DatePreset>(quickPrefs.defaultDueDate);
  const [dueDate, setDueDate] = useState<string>('');
  const [dueTime, setDueTime] = useState<string>('');
  const [priority, setPriority] = useState<Priority>(quickPrefs.defaultPriority);
  const [subtaskDraft, setSubtaskDraft] = useState('');
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useBackButtonDismiss(open, onClose);

  const todayKey = toLocalDateKey();
  const tomorrowKey = addDays(todayKey, 1);

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setDescription('');
    setPriority(quickPrefs.defaultPriority);
    setDatePreset(quickPrefs.defaultDueDate);
    setDueDate(
      quickPrefs.defaultDueDate === 'today'
        ? todayKey
        : quickPrefs.defaultDueDate === 'tomorrow'
        ? tomorrowKey
        : ''
    );
    setDueTime('');
    setSubtaskDraft('');
    setSubtasks([]);
  }, [open, quickPrefs.defaultDueDate, quickPrefs.defaultPriority, todayKey, tomorrowKey]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  if (!open) return null;

  const handlePreset = (preset: DatePreset) => {
    setDatePreset(preset);
    if (preset === 'none') {
      setDueDate('');
      setDueTime('');
    } else if (preset === 'today') {
      setDueDate(todayKey);
    } else if (preset === 'tomorrow') {
      setDueDate(tomorrowKey);
    }
  };

  const handleAddSubtask = () => {
    const trimmed = subtaskDraft.trim();
    if (!trimmed) return;
    setSubtasks((prev) => [
      ...prev,
      { id: createId(), title: trimmed, completed: false, order: prev.length },
    ]);
    setSubtaskDraft('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle || submitting) return;

    setSubmitting(true);
    try {
      let finalTitle = trimmedTitle;
      let finalDueDate = dueDate || null;
      let finalDueTime = dueTime || null;
      let finalPriority = priority;

      if (quickPrefs.autoDetectDates && !finalDueDate) {
        const parsed = parseNaturalLanguageTask(trimmedTitle);
        if (parsed.dueDate) {
          finalTitle = parsed.title || trimmedTitle;
          finalDueDate = parsed.dueDate;
          finalDueTime = finalDueTime ?? parsed.dueTime;
        }
      }

      const finalSubtasks = subtaskDraft.trim()
        ? [
            ...subtasks,
            {
              id: createId(),
              title: subtaskDraft.trim(),
              completed: false,
              order: subtasks.length,
            },
          ]
        : subtasks;

      await createTask({
        title: finalTitle,
        description: description.trim(),
        dueDate: finalDueDate,
        dueTime: finalDueTime,
        priority: finalPriority,
        projectId: defaultProjectId,
        subtasks: finalSubtasks,
      });

      pushToast(`Added "${finalTitle}"`);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="New Task"
    >
      <div
        className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
        onClick={onClose}
      />

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="relative z-10 w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 pb-7 sm:pb-6 shadow-[var(--shadow-float)] max-h-[90vh] overflow-y-auto space-y-4"
      >
        <div className="mx-auto mb-1 h-1 w-10 rounded-full bg-[var(--border-strong)] sm:hidden" />

        <div className="flex items-center justify-between">
          <h2 className="text-[20px] font-bold text-[var(--text-primary)]">New Task</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close task creator"
            className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Title & Description */}
        <div className="space-y-2.5">
          <input
            autoFocus
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What needs to be done?"
            required
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3.5 py-2.5 text-[16px] font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description or notes (optional)"
            className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 px-3.5 py-2 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        {/* Due Date Presets & Time */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--text-secondary)]">
            <Calendar className="h-4 w-4 text-[var(--accent)]" />
            <span>Due Date &amp; Time</span>
          </div>

          <div className="flex flex-wrap gap-2">
            {([
              { id: 'none', label: 'No Date' },
              { id: 'today', label: 'Today' },
              { id: 'tomorrow', label: 'Tomorrow' },
              { id: 'custom', label: 'Custom' },
            ] as const).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handlePreset(p.id)}
                className={`rounded-xl border px-3 py-1.5 text-[13px] font-medium transition ${
                  datePreset === p.id
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-[var(--text-secondary)]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {datePreset !== 'none' && (
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-xs font-medium text-[var(--text-muted)]">Date</span>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => {
                    setDueDate(e.target.value);
                    setDatePreset('custom');
                  }}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-[14px] text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1">
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)]">
                  <Clock className="h-3.5 w-3.5" />
                  Time (optional)
                </span>
                <input
                  type="time"
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-[14px] text-[var(--text-primary)]"
                />
              </label>
            </div>
          )}
        </div>

        {/* Priority Selector */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--text-secondary)]">
            <Flag className="h-4 w-4 text-[var(--accent)]" />
            <span>Priority</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {([1, 2, 3, 4] as Priority[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriority(p)}
                className={`rounded-xl border py-2 text-[13px] font-semibold transition ${
                  priority === p
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-[var(--text-secondary)]'
                }`}
              >
                P{p}
              </button>
            ))}
          </div>
        </div>

        {/* Inline Sub-tasks Builder */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--text-secondary)]">
            <CheckSquare className="h-4 w-4 text-[var(--accent)]" />
            <span>Sub-tasks ({subtasks.length})</span>
          </div>

          {subtasks.length > 0 && (
            <div className="space-y-1.5">
              {subtasks.map((sub, idx) => (
                <div
                  key={sub.id}
                  className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/35 px-3 py-1.5"
                >
                  <span className="text-xs font-semibold text-[var(--text-muted)]">{idx + 1}.</span>
                  <input
                    type="text"
                    value={sub.title}
                    onChange={(e) =>
                      setSubtasks((prev) =>
                        prev.map((item) =>
                          item.id === sub.id ? { ...item, title: e.target.value } : item
                        )
                      )
                    }
                    className="flex-1 bg-transparent text-[14px] text-[var(--text-primary)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setSubtasks((prev) => prev.filter((item) => item.id !== sub.id))
                    }
                    aria-label="Remove sub-task"
                    className="rounded p-1 text-[var(--text-muted)] hover:text-red-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex gap-2">
            <input
              type="text"
              value={subtaskDraft}
              onChange={(e) => setSubtaskDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddSubtask();
                }
              }}
              placeholder="Add a sub-task step..."
              className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddSubtask}
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-[13px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={!title.trim() || submitting}
          className="w-full rounded-xl bg-[var(--accent)] py-3 text-[15px] font-semibold text-white shadow-sm transition hover:bg-[var(--accent-hover)] disabled:opacity-50"
        >
          {submitting ? 'Saving...' : 'Create Task'}
        </button>
      </form>
    </div>
  );
};
