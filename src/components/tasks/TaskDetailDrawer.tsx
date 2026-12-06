import React, { useEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  Download,
  Loader2,
  Paperclip,
  Plus,
  Repeat,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ATTACHMENT_LIMITS } from '../../repositories/IDataRepository';
import { aiService } from '../../services/ai/AIService';
import { useBackButtonDismiss, useOutsideDismiss } from '../../hooks/useOutsideDismiss';
import { useAppStore } from '../../store/useAppStore';
import type {
  EnergyLevel,
  Priority,
  RecurrenceFrequency,
  RecurrenceRule,
  TaskStatus,
} from '../../types/domain';
import { createId } from '../../utils/cn';
import { describeRecurrence } from '../../utils/recurrence';
import { MarkdownPreview } from '../common/MarkdownPreview';

export const TaskDetailDrawer: React.FC = () => {
  const {
    snapshot,
    aiSettings,
    repo,
    selectedTaskId,
    setSelectedTaskId,
    updateTask,
    deleteTask,
    pushToast,
  } = useAppStore();

  const task = snapshot.tasks.find((t) => t.id === selectedTaskId) ?? null;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [notesTab, setNotesTab] = useState<'edit' | 'preview'>('edit');
  const [newSubtask, setNewSubtask] = useState('');
  const [newTag, setNewTag] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [recOpen, setRecOpen] = useState(false);
  const drawerRef = useRef<HTMLElement>(null);

  const closeDrawer = () => setSelectedTaskId(null);
  useBackButtonDismiss(Boolean(task), closeDrawer);
  useOutsideDismiss(drawerRef, Boolean(task), closeDrawer);

  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description);
    }
  }, [task?.id, task?.title, task?.description]);

  useEffect(() => {
    if (!task) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedTaskId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [task, setSelectedTaskId]);

  if (!task) return null;

  const projectSections = snapshot.sections.filter((s) => s.projectId === task.projectId);
  const completedSubs = task.subtasks.filter((s) => s.completed).length;

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubtask.trim()) return;
    const next = [
      ...task.subtasks,
      {
        id: createId(),
        title: newSubtask.trim(),
        completed: false,
        order: task.subtasks.length,
      },
    ];
    setNewSubtask('');
    await updateTask(task.id, { subtasks: next });
  };

  const handleToggleSubtask = async (subId: string) => {
    const next = task.subtasks.map((s) =>
      s.id === subId ? { ...s, completed: !s.completed } : s
    );
    await updateTask(task.id, { subtasks: next });
  };

  const handleDeleteSubtask = async (subId: string) => {
    const next = task.subtasks.filter((s) => s.id !== subId);
    await updateTask(task.id, { subtasks: next });
  };

  const handleAIBreakdown = async () => {
    setAiBusy(true);
    try {
      const res = await aiService.breakDownTask(task, aiSettings);
      const added = res.data.map((st, idx) => ({
        id: createId(),
        title: st,
        completed: false,
        order: task.subtasks.length + idx,
      }));
      await updateTask(task.id, { subtasks: [...task.subtasks, ...added] });
      pushToast(`Generated ${added.length} subtasks (${res.providerUsed})`, true);
    } finally {
      setAiBusy(false);
    }
  };

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTag.trim().toLowerCase().replace(/^#/, '');
    if (!clean || task.tags.includes(clean)) {
      setNewTag('');
      return;
    }
    setNewTag('');
    await updateTask(task.id, { tags: [...task.tags, clean] });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !repo) return;

    if (file.size > ATTACHMENT_LIMITS.MAX_FILE_BYTES) {
      pushToast('File exceeds 5 MB per-file local limit.');
      return;
    }
    const existingTaskBytes = task.attachments.reduce((s, a) => s + a.size, 0);
    if (existingTaskBytes + file.size > ATTACHMENT_LIMITS.MAX_TASK_BYTES) {
      pushToast('Task attachments exceed 25 MB limit.');
      return;
    }

    const meta = await repo.saveAttachment({
      id: createId(),
      taskId: task.id,
      name: file.name,
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
      blob: file,
      createdAt: new Date().toISOString(),
    });
    await updateTask(task.id, { attachments: [...task.attachments, meta] });
    pushToast(`Attached "${file.name}" locally`);
  };

  const handleDownloadAttachment = async (attId: string) => {
    if (!repo) return;
    const rec = await repo.getAttachment(attId);
    if (!rec) {
      pushToast('Attachment blob not found in local IndexedDB.');
      return;
    }
    const url = URL.createObjectURL(rec.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = rec.name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteAttachment = async (attId: string) => {
    if (repo) await repo.deleteAttachment(attId);
    await updateTask(task.id, {
      attachments: task.attachments.filter((a) => a.id !== attId),
    });
  };

  const updateRecurrence = (rule: RecurrenceRule | null) => {
    void updateTask(task.id, { recurrence: rule });
  };

  return (
    <>
      <div
        aria-hidden="true"
        data-testid="task-detail-backdrop"
        onClick={(e) => {
          e.stopPropagation();
          closeDrawer();
        }}
        className="fixed inset-0 z-[35] bg-slate-950/25 backdrop-blur-[1px]"
      />
      <aside
        ref={drawerRef}
        aria-label="Task details"
        className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-float)]"
      >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Task Inspector
          </span>
          {task.postponeCount > 0 && (
            <span className="rounded-full bg-amber-500/12 px-2 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
              Postponed {task.postponeCount}x
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void deleteTask(task.id)}
            aria-label="Delete task"
            className="rounded-lg p-1.5 text-red-500 hover:bg-red-500/10"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedTaskId(null)}
            aria-label="Close task details"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        {/* Title */}
        <div>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => {
              if (title.trim() && title !== task.title) {
                void updateTask(task.id, { title: title.trim() });
              }
            }}
            aria-label="Task title"
            className="w-full rounded-lg border border-transparent bg-transparent px-1 py-1 text-base font-semibold text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:bg-[var(--bg-elevated)] focus:outline-none"
          />
        </div>

        {/* Core Metadata Grid */}
        <div className="grid grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-medium text-[var(--text-muted)]">Status</span>
            <select
              value={task.status}
              onChange={(e) =>
                void updateTask(task.id, {
                  status: e.target.value as TaskStatus,
                  completedAt: e.target.value === 'done' ? new Date().toISOString() : null,
                })
              }
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[var(--text-primary)]"
            >
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="done">Done</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-medium text-[var(--text-muted)]">Priority</span>
            <select
              value={task.priority}
              onChange={(e) =>
                void updateTask(task.id, { priority: Number(e.target.value) as Priority })
              }
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[var(--text-primary)]"
            >
              <option value="1">P1 — Urgent</option>
              <option value="2">P2 — High</option>
              <option value="3">P3 — Medium</option>
              <option value="4">P4 — Low</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-medium text-[var(--text-muted)]">Project</span>
            <select
              value={task.projectId}
              onChange={(e) =>
                void updateTask(task.id, { projectId: e.target.value, sectionId: null })
              }
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[var(--text-primary)]"
            >
              <option value="inbox">Inbox</option>
              {snapshot.projects
                .filter((p) => !p.isFolder)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-medium text-[var(--text-muted)]">Section</span>
            <select
              value={task.sectionId ?? ''}
              disabled={projectSections.length === 0}
              onChange={(e) =>
                void updateTask(task.id, { sectionId: e.target.value || null })
              }
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[var(--text-primary)] disabled:opacity-50"
            >
              <option value="">None</option>
              {projectSections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-medium text-[var(--text-muted)]">Due Date</span>
            <input
              type="date"
              value={task.dueDate ?? ''}
              onChange={(e) => void updateTask(task.id, { dueDate: e.target.value || null })}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[var(--text-primary)]"
            />
          </label>

          <label className="space-y-1">
            <span className="font-medium text-[var(--text-muted)]">Due Time</span>
            <input
              type="time"
              value={task.dueTime ?? ''}
              onChange={(e) => void updateTask(task.id, { dueTime: e.target.value || null })}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[var(--text-primary)]"
            />
          </label>

          <label className="space-y-1">
            <span className="font-medium text-[var(--text-muted)]">Start Date</span>
            <input
              type="date"
              value={task.startDate ?? ''}
              onChange={(e) => void updateTask(task.id, { startDate: e.target.value || null })}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[var(--text-primary)]"
            />
          </label>

          <label className="space-y-1">
            <span className="font-medium text-[var(--text-muted)]">Hard Deadline</span>
            <input
              type="date"
              value={task.deadline ?? ''}
              onChange={(e) => void updateTask(task.id, { deadline: e.target.value || null })}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[var(--text-primary)]"
            />
          </label>

          <label className="space-y-1">
            <span className="font-medium text-[var(--text-muted)]">Estimate (mins)</span>
            <input
              type="number"
              min={5}
              max={480}
              step={5}
              value={task.estimatedMinutes}
              onChange={(e) =>
                void updateTask(task.id, { estimatedMinutes: Math.max(5, Number(e.target.value) || 30) })
              }
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[var(--text-primary)]"
            />
          </label>

          <label className="space-y-1">
            <span className="font-medium text-[var(--text-muted)]">Energy Level</span>
            <select
              value={task.energyLevel}
              onChange={(e) =>
                void updateTask(task.id, { energyLevel: e.target.value as EnergyLevel })
              }
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[var(--text-primary)]"
            >
              <option value="high">High (Deep Focus)</option>
              <option value="medium">Medium</option>
              <option value="low">Low (Admin / Quick)</option>
            </select>
          </label>
        </div>

        {/* Recurrence */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <Repeat className="h-3.5 w-3.5 text-purple-500" />
              {task.recurrence ? describeRecurrence(task.recurrence) : 'Does not repeat'}
            </span>
            <button
              type="button"
              onClick={() => setRecOpen((v) => !v)}
              className="font-medium text-[var(--accent)] hover:underline"
            >
              {recOpen ? 'Hide' : 'Configure'}
            </button>
          </div>

          {recOpen && (
            <div className="mt-3 space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Recurrence frequency"
                  value={task.recurrence?.frequency ?? 'none'}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'none') {
                      updateRecurrence(null);
                    } else {
                      updateRecurrence({
                        frequency: val as RecurrenceFrequency,
                        interval: task.recurrence?.interval ?? 1,
                        nthWeek: val === 'nthWeekday' ? 2 : undefined,
                        nthWeekday: val === 'nthWeekday' ? 2 : undefined,
                      });
                    }
                  }}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5"
                >
                  <option value="none">No repeat</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                  <option value="nthWeekday">Every Nth Weekday</option>
                </select>

                {task.recurrence && (
                  <label className="flex items-center gap-1.5">
                    <span>Every</span>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={task.recurrence.interval}
                      onChange={(e) =>
                        updateRecurrence({
                          ...task.recurrence!,
                          interval: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      className="w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1"
                    />
                  </label>
                )}
              </div>

              {task.recurrence?.frequency === 'nthWeekday' && (
                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Nth week of month"
                    value={task.recurrence.nthWeek ?? 2}
                    onChange={(e) =>
                      updateRecurrence({ ...task.recurrence!, nthWeek: Number(e.target.value) })
                    }
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1"
                  >
                    <option value={1}>1st</option>
                    <option value={2}>2nd</option>
                    <option value={3}>3rd</option>
                    <option value={4}>4th</option>
                    <option value={-1}>Last</option>
                  </select>
                  <select
                    aria-label="Weekday"
                    value={task.recurrence.nthWeekday ?? 2}
                    onChange={(e) =>
                      updateRecurrence({ ...task.recurrence!, nthWeekday: Number(e.target.value) })
                    }
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1"
                  >
                    {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map(
                      (day, idx) => (
                        <option key={day} value={idx}>
                          {day}
                        </option>
                      )
                    )}
                  </select>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Notes (Markdown) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--text-primary)]">Notes (Markdown)</span>
            <div className="flex rounded-lg bg-[var(--bg-elevated)] p-0.5">
              <button
                type="button"
                onClick={() => setNotesTab('edit')}
                className={`rounded-md px-2 py-0.5 font-medium ${
                  notesTab === 'edit' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs' : 'text-[var(--text-muted)]'
                }`}
              >
                Write
              </button>
              <button
                type="button"
                onClick={() => setNotesTab('preview')}
                className={`rounded-md px-2 py-0.5 font-medium ${
                  notesTab === 'preview' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs' : 'text-[var(--text-muted)]'
                }`}
              >
                Preview
              </button>
            </div>
          </div>

          {notesTab === 'edit' ? (
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onBlur={() => {
                if (description !== task.description) {
                  void updateTask(task.id, { description });
                }
              }}
              placeholder="Add markdown notes, links, or checklist context..."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          ) : (
            <div className="min-h-[84px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3">
              <MarkdownPreview content={description} />
            </div>
          )}
        </div>

        {/* Subtasks */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <CheckSquare className="h-3.5 w-3.5 text-[var(--accent)]" />
              Subtasks ({completedSubs}/{task.subtasks.length})
            </span>
            <button
              type="button"
              onClick={handleAIBreakdown}
              disabled={aiBusy}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent)] hover:opacity-90 disabled:opacity-50"
            >
              {aiBusy ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Sparkles className="h-3 w-3" />
              )}
              AI Break Down
            </button>
          </div>

          {task.subtasks.length > 0 && (
            <div className="space-y-1.5">
              {task.subtasks.map((sub) => (
                <div
                  key={sub.id}
                  className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={sub.completed}
                    onChange={() => void handleToggleSubtask(sub.id)}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                  <input
                    type="text"
                    value={sub.title}
                    onChange={(e) => {
                      const val = e.target.value;
                      void updateTask(task.id, {
                        subtasks: task.subtasks.map((s) =>
                          s.id === sub.id ? { ...s, title: val } : s
                        ),
                      });
                    }}
                    aria-label={`Edit subtask ${sub.title}`}
                    className={`flex-1 bg-transparent text-sm focus:outline-none ${
                      sub.completed ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => void handleDeleteSubtask(sub.id)}
                    aria-label="Remove subtask"
                    className="text-[var(--text-muted)] hover:text-red-500"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleAddSubtask} className="flex gap-1.5">
            <input
              type="text"
              value={newSubtask}
              onChange={(e) => setNewSubtask(e.target.value)}
              placeholder="Add a step..."
              className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-2.5 py-1.5 text-xs focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-hover)]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>
        </div>

        {/* Tags */}
        <div className="space-y-2">
          <span className="text-xs font-semibold text-[var(--text-primary)]">Tags</span>
          <div className="flex flex-wrap gap-1.5">
            {task.tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-medium text-[var(--accent)]"
              >
                #{tag}
                <button
                  type="button"
                  onClick={() =>
                    void updateTask(task.id, { tags: task.tags.filter((t) => t !== tag) })
                  }
                  aria-label={`Remove tag ${tag}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
          <form onSubmit={handleAddTag} className="flex gap-1.5">
            <input
              type="text"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              placeholder="Add tag (e.g. college)"
              className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-2.5 py-1.5 text-xs focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-hover)]"
            >
              Add
            </button>
          </form>
        </div>

        {/* Local Attachments */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <Paperclip className="h-3.5 w-3.5" />
              Attachments (max 5 MB/file)
            </span>
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]">
              <Upload className="h-3 w-3" />
              Attach
              <input type="file" className="hidden" onChange={handleFileUpload} />
            </label>
          </div>
          {task.attachments.length > 0 && (
            <div className="space-y-1.5">
              {task.attachments.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs"
                >
                  <span className="truncate font-medium">
                    {att.name} ({Math.round(att.size / 1024)} KB)
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleDownloadAttachment(att.id)}
                      aria-label={`Download ${att.name}`}
                      className="rounded p-1 text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteAttachment(att.id)}
                      aria-label={`Delete ${att.name}`}
                      className="rounded p-1 text-red-500 hover:bg-red-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
    </>
  );
};
