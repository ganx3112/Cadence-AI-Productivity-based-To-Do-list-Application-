import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ListChecks,
  Plus,
  Send,
  Sparkles,
  SquarePen,
} from 'lucide-react';
import {
  isConsiliumConfigured,
  sendConsiliumMessage,
  type ConsiliumAction,
  type ConsiliumMessage,
} from '../../services/ai/ConsiliumService';
import { useAppStore } from '../../store/useAppStore';
import type { Priority, Subtask } from '../../types/domain';
import { createId } from '../../utils/cn';
import { toLocalDateKey } from '../../utils/dates';
import { MarkdownPreview } from '../common/MarkdownPreview';

const QUICK_CHIPS = [
  {
    label: 'Plan my day',
    prompt:
      'Look at my open Inbox tasks, routine, and Google Calendar events today and build a realistic step-by-step focus plan for my day.',
  },
  {
    label: 'Add & polish a task',
    prompt:
      'Create a task for me: finish DBMS lab record tommorow mrng at 9am high priority and break it into 3 quick subtasks.',
  },
  {
    label: 'Help me study / explain a topic',
    prompt:
      'Explain a concept clearly with examples and a quick practice question. Ask me which topic I am studying or start with Big-O time complexity.',
  },
  {
    label: 'Fix my Inbox tasks',
    prompt:
      'Review my open Inbox tasks, polish any unclear or misspelled task titles, and add helpful subtasks or realistic due dates where needed.',
  },
] as const;

function normalizePriority(val: unknown, fallback: Priority = 3): Priority {
  const num = Number(val);
  if (num === 1 || num === 2 || num === 3 || num === 4) return num;
  return fallback;
}

export const ConsiliumView: React.FC = () => {
  const {
    snapshot,
    googleEvents,
    createTask,
    updateTask,
    toggleTaskDone,
    deleteTask,
    setSelectedTaskId,
    pushToast,
  } = useAppStore();

  const [messages, setMessages] = useState<ConsiliumMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const online = isConsiliumConfigured();
  const profile = snapshot.preferences.profile;
  const todayKey = toLocalDateKey();
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const openTaskCount = useMemo(
    () => snapshot.tasks.filter((t) => t.status !== 'done').length,
    [snapshot.tasks]
  );

  const scrollToBottom = () => {
    window.setTimeout(() => {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  };

  const executeConsiliumAction = async (
    action: ConsiliumAction
  ): Promise<ConsiliumAction> => {
    const p = action.payload ?? {};
    try {
      switch (action.type) {
        case 'create_task': {
          const title = String(p.title ?? '').trim() || 'New Task';
          const rawSubtasks = Array.isArray(p.subtasks) ? p.subtasks : [];
          const subtasks: Subtask[] = rawSubtasks
            .map((item, idx) => ({
              id: createId(),
              title: typeof item === 'string' ? item.trim() : String((item as { title?: string })?.title ?? '').trim(),
              completed: false,
              order: idx,
            }))
            .filter((s) => s.title.length > 0);

          await createTask({
            title,
            description: typeof p.description === 'string' ? p.description : '',
            priority: normalizePriority(p.priority, 3),
            dueDate: typeof p.dueDate === 'string' && p.dueDate ? p.dueDate : null,
            dueTime: typeof p.dueTime === 'string' && p.dueTime ? p.dueTime : null,
            estimatedMinutes:
              typeof p.estimatedMinutes === 'number' && p.estimatedMinutes > 0
                ? p.estimatedMinutes
                : 30,
            tags: Array.isArray(p.tags)
              ? p.tags.filter((t): t is string => typeof t === 'string')
              : [],
            projectId: typeof p.projectId === 'string' && p.projectId ? p.projectId : 'inbox',
            subtasks,
          });
          return { ...action, status: 'applied' };
        }

        case 'update_task': {
          const taskId = typeof p.taskId === 'string' ? p.taskId : '';
          if (!taskId) throw new Error('Missing taskId');
          const patch: Record<string, unknown> = {};
          if (typeof p.title === 'string' && p.title.trim()) patch.title = p.title.trim();
          if (typeof p.description === 'string') patch.description = p.description;
          if (p.priority !== undefined) patch.priority = normalizePriority(p.priority, 3);
          if (p.dueDate !== undefined) patch.dueDate = p.dueDate ? String(p.dueDate) : null;
          if (p.dueTime !== undefined) patch.dueTime = p.dueTime ? String(p.dueTime) : null;
          if (typeof p.estimatedMinutes === 'number' && p.estimatedMinutes > 0) {
            patch.estimatedMinutes = p.estimatedMinutes;
          }
          if (Array.isArray(p.tags)) {
            patch.tags = p.tags.filter((t): t is string => typeof t === 'string');
          }
          await updateTask(taskId, patch);
          return { ...action, status: 'applied' };
        }

        case 'reschedule_task': {
          const taskId = typeof p.taskId === 'string' ? p.taskId : '';
          if (!taskId) throw new Error('Missing taskId');
          await updateTask(taskId, {
            dueDate: typeof p.dueDate === 'string' && p.dueDate ? p.dueDate : todayKey,
            dueTime: p.dueTime !== undefined ? (p.dueTime ? String(p.dueTime) : null) : undefined,
          });
          return { ...action, status: 'applied' };
        }

        case 'complete_task': {
          const taskId = typeof p.taskId === 'string' ? p.taskId : '';
          if (!taskId) throw new Error('Missing taskId');
          const existing = snapshot.tasks.find((t) => t.id === taskId);
          if (existing && existing.status !== 'done') {
            await toggleTaskDone(taskId);
          }
          return { ...action, status: 'applied' };
        }

        case 'delete_task': {
          const taskId = typeof p.taskId === 'string' ? p.taskId : '';
          if (!taskId) throw new Error('Missing taskId');
          await deleteTask(taskId);
          return { ...action, status: 'applied' };
        }

        case 'add_subtasks': {
          const taskId = typeof p.taskId === 'string' ? p.taskId : '';
          const existing = snapshot.tasks.find((t) => t.id === taskId);
          if (!existing) throw new Error('Task not found');
          const rawSubs = Array.isArray(p.subtasks) ? p.subtasks : [];
          const newSubs: Subtask[] = rawSubs
            .map((title, idx) => ({
              id: createId(),
              title: String(title).trim(),
              completed: false,
              order: existing.subtasks.length + idx,
            }))
            .filter((s) => s.title.length > 0);
          if (newSubs.length > 0) {
            await updateTask(existing.id, {
              subtasks: [...existing.subtasks, ...newSubs],
            });
          }
          return { ...action, status: 'applied' };
        }
      }
    } catch (err) {
      return {
        ...action,
        status: 'failed',
        error: err instanceof Error ? err.message : 'Action failed',
      };
    }
  };

  const handleSend = async (rawText?: string) => {
    const text = (rawText ?? input).trim();
    if (!text || sending) return;

    const userMsg: ConsiliumMessage = {
      id: createId(),
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!rawText) setInput('');
    setSending(true);
    scrollToBottom();

    try {
      const response = await sendConsiliumMessage(text, messages, {
        tasks: snapshot.tasks,
        projects: snapshot.projects,
        preferences: snapshot.preferences,
        googleEvents,
        todayKey,
      });

      const executedActions: ConsiliumAction[] = [];
      for (const action of response.actions) {
        executedActions.push(await executeConsiliumAction(action));
      }

      const appliedCount = executedActions.filter((a) => a.status === 'applied').length;
      if (appliedCount > 0) {
        pushToast(
          `Consilium updated ${appliedCount} task${appliedCount === 1 ? '' : 's'}`
        );
      }

      const assistantMsg: ConsiliumMessage = {
        id: createId(),
        role: 'assistant',
        content: response.reply,
        createdAt: new Date().toISOString(),
        actions: executedActions,
        grammarCorrections: response.grammarCorrections,
        modelUsed: response.modelUsed,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : 'Unable to reach Consilium right now.';
      setMessages((prev) => [
        ...prev,
        {
          id: createId(),
          role: 'assistant',
          content: `**Connection issue:** ${errMsg}`,
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
      scrollToBottom();
    }
  };

  const handleNewChat = () => {
    setMessages([]);
    setInput('');
    inputRef.current?.focus();
  };

  return (
    <div className="flex h-[calc(100dvh-9.5rem)] md:h-[calc(100dvh-6.25rem)] flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-sm">
      {/* Top Bar */}
      <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-[var(--text-primary)]">
                Consilium
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    online ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                {online ? 'Online' : 'Offline (API Key Missing)'}
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              {openTaskCount} open task{openTaskCount === 1 ? '' : 's'} · Task Agent &amp; General AI
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleNewChat}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
        >
          <SquarePen className="h-3.5 w-3.5" />
          New Chat
        </button>
      </div>

      {/* Chat Thread / Welcome State */}
      <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        {messages.length === 0 ? (
          <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] shadow-sm">
              <Sparkles className="h-7 w-7" />
            </div>
            <h2 className="text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
              {profile.name
                ? `How can I help, ${profile.name}?`
                : 'Welcome to Consilium'}
            </h2>
            <p className="mt-2 max-w-md text-sm text-[var(--text-muted)]">
              Ask anything — from coding, study explanations, and writing to autonomously creating,
              polishing, and scheduling your Cadence tasks.
            </p>

            {!online && (
              <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-700 dark:text-amber-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>
                  Connect Supabase and deploy the <code className="font-mono font-semibold">consilium-chat</code>{' '}
                  Edge Function with <code className="font-mono font-semibold">GEMINI_API_KEY</code> to enable live Consilium responses.
                </span>
              </div>
            )}

            <div className="mt-6 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  disabled={sending}
                  onClick={() => void handleSend(chip.prompt)}
                  className="group flex items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 px-4 py-3 text-left text-sm font-medium text-[var(--text-primary)] transition hover:border-[var(--accent)]/60 hover:bg-[var(--bg-elevated)] disabled:opacity-50"
                >
                  <span>{chip.label}</span>
                  <Plus className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition group-hover:text-[var(--accent)]" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-5">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={
                      isUser
                        ? 'max-w-[85%] rounded-2xl rounded-br-md bg-[var(--accent)] px-4 py-2.5 text-sm text-white shadow-xs'
                        : 'w-full max-w-[95%] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/35 px-4 py-3'
                    }
                  >
                    {isUser ? (
                      <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                    ) : (
                      <MarkdownPreview content={msg.content} />
                    )}

                    {/* Grammar & Spelling Correction Notes */}
                    {!isUser &&
                      msg.grammarCorrections &&
                      msg.grammarCorrections.length > 0 && (
                        <div className="mt-3 space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                            Grammar &amp; Spelling Notes
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {msg.grammarCorrections.map((g, idx) => {
                              const noteText = g.note ?? g.reason;
                              return (
                                <div
                                  key={idx}
                                  title={noteText}
                                  className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-xl border border-indigo-500/25 bg-indigo-500/10 px-2.5 py-1.5 text-xs leading-snug"
                                >
                                  <span className="line-through text-[var(--text-muted)]">
                                    {g.original}
                                  </span>
                                  <span aria-hidden="true" className="text-[var(--text-muted)]">
                                    →
                                  </span>
                                  <span className="font-semibold text-[var(--accent)]">
                                    {g.corrected}
                                  </span>
                                  {noteText && (
                                    <span className="text-[11px] text-[var(--text-secondary)]">
                                      ({noteText})
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                    {/* Executed Task Action Cards */}
                    {!isUser && msg.actions && msg.actions.length > 0 && (
                      <div className="mt-3 space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5">
                        {msg.actions.map((act) => {
                          const targetId =
                            typeof act.payload?.taskId === 'string'
                              ? act.payload.taskId
                              : null;
                          return (
                            <div
                              key={act.id}
                              onClick={() => {
                                if (targetId && act.type !== 'delete_task') {
                                  setSelectedTaskId(targetId);
                                }
                              }}
                              className={`flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs ${
                                targetId && act.type !== 'delete_task'
                                  ? 'cursor-pointer hover:border-[var(--accent)]/50'
                                  : ''
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <ListChecks className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                                <span className="truncate font-medium text-[var(--text-primary)]">
                                  {act.summary}
                                </span>
                              </div>
                              <span
                                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  act.status === 'failed'
                                    ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                                    : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                }`}
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                {act.status === 'failed' ? 'Failed' : 'Applied'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {sending && (
              <div className="flex items-start">
                <div className="inline-flex items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 px-4 py-3">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-[var(--accent)] [animation-delay:-0.3s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-[var(--accent)] [animation-delay:-0.15s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-[var(--accent)]" />
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Bottom Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
        className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-3 sm:px-5"
      >
        <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/55 p-2 focus-within:border-[var(--accent)]">
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder="Message Consilium — ask anything or manage tasks..."
            aria-label="Message Consilium"
            className="max-h-32 min-h-[38px] flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || sending}
            aria-label="Send message to Consilium"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-white transition hover:bg-[var(--accent-hover)] disabled:opacity-45"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </div>
  );
};
