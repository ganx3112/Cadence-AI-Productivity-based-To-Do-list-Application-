import React, { useMemo, useRef, useState } from 'react';
import {
  Bot,
  CalendarClock,
  Check,
  Clock,
  Loader2,
  Send,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { aiService, isGeminiConfigured } from '../../services/ai/AIService';
import { useAppStore } from '../../store/useAppStore';
import type { AIChatMessage, DailyPlanResult, ProposedTaskAction } from '../../types/ai';
import type { Priority, Task } from '../../types/domain';
import { createId } from '../../utils/cn';
import { formatMinutes12h, toLocalDateKey } from '../../utils/dates';
import { MarkdownPreview } from '../common/MarkdownPreview';

interface EnhancedTaskDraft {
  id: string;
  targetTaskId?: string;
  originalTitle: string;
  improvedTitle: string;
  priority: Priority;
  estimatedMinutes: number;
  subtasks: string[];
  recommendedSlot: string;
  applied?: boolean;
}

interface AICoachViewProps {
  onOpenReschedule: () => void;
}

const ROLE_LABELS = {
  school_student: 'School Student',
  college_student: 'College Student',
  ceo_employee: 'CEO / Employee',
} as const;

function cleanRoughTitle(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) return 'Untitled Task';
  const commonFixes: Array<[RegExp, string]> = [
    [/\bassigment\b/gi, 'assignment'],
    [/\bhomwork\b/gi, 'homework'],
    [/\btommorow\b/gi, 'tomorrow'],
    [/\btmrw\b/gi, 'tomorrow'],
    [/\bprep\b/gi, 'prepare'],
    [/\bfinsh\b/gi, 'finish'],
    [/\bstuddy\b/gi, 'study'],
    [/\bproj\b/gi, 'project'],
  ];
  let out = trimmed;
  for (const [pattern, replacement] of commonFixes) {
    out = out.replace(pattern, replacement);
  }
  return out.charAt(0).toUpperCase() + out.slice(1);
}

export const AICoachView: React.FC<AICoachViewProps> = ({ onOpenReschedule }) => {
  const {
    snapshot,
    aiSettings,
    googleEvents,
    createTask,
    updateTask,
    applyProposedAction,
    applyTimeBlocksBatch,
    pushToast,
  } = useAppStore();

  const profile = snapshot.preferences.profile;
  const todayKey = toLocalDateKey();
  const openTasks = useMemo(
    () => snapshot.tasks.filter((t) => t.status !== 'done'),
    [snapshot.tasks]
  );

  const [messages, setMessages] = useState<AIChatMessage[]>([
    {
      id: 'coach-welcome',
      role: 'assistant',
      content: `Hi${profile.name ? ` **${profile.name}**` : ''}! I'm your **Cadence AI Coach**. I track your ${
        profile.role ? ROLE_LABELS[profile.role] : 'daily'
      } routine, Inbox tasks, and calendar events to help you focus at the right time. Tap a quick action below or type any rough task to refine and schedule it.`,
      createdAt: new Date().toISOString(),
      providerUsed: isGeminiConfigured() ? 'gemini' : aiSettings.preferredProvider,
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [planResult, setPlanResult] = useState<DailyPlanResult | null>(null);
  const [enhancements, setEnhancements] = useState<EnhancedTaskDraft[]>([]);
  const [selectedTaskToEnhance, setSelectedTaskToEnhance] = useState<string>('');
  const bottomRef = useRef<HTMLDivElement>(null);

  const effectiveSettings = useMemo(
    () => ({
      ...aiSettings,
      preferredProvider:
        isGeminiConfigured() && aiSettings.preferredProvider === 'heuristic'
          ? ('gemini' as const)
          : aiSettings.preferredProvider,
    }),
    [aiSettings]
  );

  const routineSummary = useMemo(() => {
    const r = profile.routine;
    const primaryLabel =
      profile.role === 'school_student'
        ? 'School'
        : profile.role === 'college_student'
        ? 'College'
        : 'Work';
    const parts = [
      `${primaryLabel}: ${r.primaryStart}–${r.primaryEnd}`,
      `Free: ${r.freeStart}–${r.freeEnd}`,
    ];
    if (r.studyStart && r.studyEnd && profile.role !== 'ceo_employee') {
      parts.push(
        `${profile.role === 'school_student' ? 'Homework' : 'Assignments'}: ${r.studyStart}–${r.studyEnd}`
      );
    }
    return parts.join(' · ');
  }, [profile]);

  const appendAssistantMessage = (content: string, providerUsed?: AIChatMessage['providerUsed'], proposedActions?: ProposedTaskAction[]) => {
    setMessages((prev) => [
      ...prev,
      {
        id: createId(),
        role: 'assistant',
        content,
        createdAt: new Date().toISOString(),
        providerUsed,
        proposedActions,
      },
    ]);
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
  };

  const buildEnhancementForTask = async (
    rawTitle: string,
    targetTask?: Task
  ): Promise<EnhancedTaskDraft> => {
    const [parsedRes, breakdownRes] = await Promise.all([
      aiService.parseNaturalLanguage(rawTitle, snapshot.projects, effectiveSettings),
      aiService.breakDownTask(
        {
          title: rawTitle,
          description: targetTask?.description ?? '',
          estimatedMinutes: targetTask?.estimatedMinutes ?? 30,
        },
        effectiveSettings
      ),
    ]);

    const improvedTitle = cleanRoughTitle(parsedRes.data.title || rawTitle);
    const slot =
      profile.role === 'school_student' && profile.routine.studyStart
        ? `Homework Time (${profile.routine.studyStart}–${profile.routine.studyEnd})`
        : profile.role === 'college_student' && profile.routine.studyStart
        ? `Assignment Time (${profile.routine.studyStart}–${profile.routine.studyEnd})`
        : `Free Window (${profile.routine.freeStart}–${profile.routine.freeEnd})`;

    return {
      id: createId(),
      targetTaskId: targetTask?.id,
      originalTitle: rawTitle,
      improvedTitle,
      priority: targetTask?.priority ?? parsedRes.data.priority ?? 2,
      estimatedMinutes: Math.max(15, parsedRes.data.estimatedMinutes || 30),
      subtasks: breakdownRes.data.slice(0, 5),
      recommendedSlot: slot,
    };
  };

  const handlePlanMyDay = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await aiService.generateDailyPlan(
        snapshot.tasks,
        snapshot.timeBlocks,
        snapshot.preferences,
        todayKey,
        effectiveSettings
      );
      setPlanResult(res.data);
      appendAssistantMessage(
        `**Daily Focus Plan** (${routineSummary}):\n\n${res.data.summary}`,
        res.providerUsed
      );
    } finally {
      setBusy(false);
    }
  };

  const handleAnalyzeAndFixTasks = async () => {
    if (busy) return;
    const candidates = selectedTaskToEnhance
      ? openTasks.filter((t) => t.id === selectedTaskToEnhance)
      : openTasks
          .filter((t) => t.subtasks.length === 0 || t.title.length < 18)
          .slice(0, 3);

    if (candidates.length === 0) {
      appendAssistantMessage(
        'Your open tasks already look clear and structured! Type any rough idea below and I will refine it into a structured task with sub-tasks.'
      );
      return;
    }

    setBusy(true);
    try {
      const drafts = await Promise.all(
        candidates.map((t) => buildEnhancementForTask(t.title, t))
      );
      setEnhancements(drafts);
      appendAssistantMessage(
        `I analyzed **${drafts.length}** task${drafts.length > 1 ? 's' : ''} and prepared structured enhancements with actionable sub-tasks below.`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleBestTimeToFocus = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const now = new Date();
      const nowMin = now.getHours() * 60 + now.getMinutes();
      const [freeH, freeM] = profile.routine.freeStart.split(':').map(Number);
      const freeStartMin = (freeH || 17) * 60 + (freeM || 0);
      const topTask = [...openTasks].sort((a, b) => a.priority - b.priority)[0];
      const busyGoogleCount = googleEvents.filter((ev) => {
        if (!ev.start.dateTime) return false;
        return toLocalDateKey(new Date(ev.start.dateTime)) === todayKey;
      }).length;

      const contextPrompt = `User role: ${profile.role ?? 'general'}. Routine: ${routineSummary}. Current time: ${now.toTimeString().slice(0, 5)}. Google Calendar events today: ${busyGoogleCount}. Top task: "${topTask?.title ?? 'none'}". Give concise advice on when and how to focus right now.`;

      const res = await aiService.chatWithAssistant(
        contextPrompt,
        messages.slice(-3),
        {
          tasks: snapshot.tasks,
          projects: snapshot.projects,
          timeBlocks: snapshot.timeBlocks,
          habits: snapshot.habits,
          goals: snapshot.goals,
          focusSessions: snapshot.focusSessions,
          preferences: snapshot.preferences,
          todayKey,
        },
        effectiveSettings
      );

      const windowHint =
        nowMin < freeStartMin
          ? `Your **Free Time** starts at **${profile.routine.freeStart}**.`
          : `You are inside or past your **Free Time** (${profile.routine.freeStart}–${profile.routine.freeEnd}).`;

      appendAssistantMessage(
        `${windowHint} ${
          busyGoogleCount > 0
            ? `You have **${busyGoogleCount}** Google Calendar event(s) today.`
            : 'Your Google Calendar looks open today.'
        }\n\n${res.data.reply}${
          topTask ? `\n\nRecommended next task: **${topTask.title}**` : ''
        }`,
        res.providerUsed
      );
    } finally {
      setBusy(false);
    }
  };

  const handleApplyEnhancement = async (draft: EnhancedTaskDraft) => {
    const subItems = draft.subtasks.map((title, idx) => ({
      id: createId(),
      title,
      completed: false,
      order: idx,
    }));

    if (draft.targetTaskId) {
      await updateTask(draft.targetTaskId, {
        title: draft.improvedTitle,
        priority: draft.priority,
        estimatedMinutes: draft.estimatedMinutes,
        subtasks: subItems,
      });
      pushToast(`Enhanced "${draft.improvedTitle}"`);
    } else {
      await createTask({
        title: draft.improvedTitle,
        priority: draft.priority,
        estimatedMinutes: draft.estimatedMinutes,
        projectId: 'inbox',
        dueDate: todayKey,
        subtasks: subItems,
      });
      pushToast(`Saved "${draft.improvedTitle}" to Inbox`);
    }

    setEnhancements((prev) =>
      prev.map((e) => (e.id === draft.id ? { ...e, applied: true } : e))
    );
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = input.trim();
    if (!query || busy) return;

    setMessages((prev) => [
      ...prev,
      {
        id: createId(),
        role: 'user',
        content: query,
        createdAt: new Date().toISOString(),
      },
    ]);
    setInput('');
    setBusy(true);

    try {
      const looksLikeTaskInput =
        !/\?$/.test(query) &&
        query.split(/\s+/).length <= 12 &&
        !/^(what|when|how|why|plan|show|list)\b/i.test(query);

      if (looksLikeTaskInput) {
        const draft = await buildEnhancementForTask(query);
        setEnhancements((prev) => [draft, ...prev]);
      }

      const res = await aiService.chatWithAssistant(
        `Routine (${routineSummary}). User message: ${query}`,
        messages.slice(-4),
        {
          tasks: snapshot.tasks,
          projects: snapshot.projects,
          timeBlocks: snapshot.timeBlocks,
          habits: snapshot.habits,
          goals: snapshot.goals,
          focusSessions: snapshot.focusSessions,
          preferences: snapshot.preferences,
          todayKey,
        },
        effectiveSettings
      );

      appendAssistantMessage(res.data.reply, res.providerUsed, res.data.proposedActions);
    } catch (err) {
      appendAssistantMessage(
        `Unable to complete request: ${err instanceof Error ? err.message : 'Error'}`
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col space-y-4 pb-6">
      {/* Header & Routine Context */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-[var(--text-primary)]">
            AI Coach
          </h1>
          <p className="text-sm text-[var(--text-muted)]">{routineSummary}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-semibold text-[var(--accent)]">
          <Bot className="h-3.5 w-3.5" />
          {isGeminiConfigured() ? 'Gemini Coach' : 'Smart Local Coach'}
        </span>
      </div>

      {/* Quick Action Chips */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handlePlanMyDay()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-[13px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4 text-[var(--accent)]" />
          Plan My Day
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleAnalyzeAndFixTasks()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-[13px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-50"
        >
          <Wand2 className="h-4 w-4 text-purple-500" />
          Analyze &amp; Fix My Tasks
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleBestTimeToFocus()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-[13px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-50"
        >
          <Clock className="h-4 w-4 text-emerald-500" />
          Best Time to Focus
        </button>
        <button
          type="button"
          onClick={onOpenReschedule}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-[13px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
        >
          <CalendarClock className="h-4 w-4 text-amber-500" />
          Smart Reschedule
        </button>
      </div>

      {/* Task Picker for Targeted Enhancement */}
      {openTasks.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <select
            value={selectedTaskToEnhance}
            onChange={(e) => setSelectedTaskToEnhance(e.target.value)}
            aria-label="Choose an Inbox task to enhance"
            className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
          >
            <option value="">Auto-pick rough tasks from Inbox</option>
            {openTasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAnalyzeAndFixTasks()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            <Wand2 className="h-3.5 w-3.5" />
            Enhance Selected
          </button>
        </div>
      )}

      {/* 1-Tap Enhance Task Cards */}
      {enhancements.length > 0 && (
        <div className="space-y-2.5">
          {enhancements.map((draft) => (
            <div
              key={draft.id}
              className="rounded-2xl border border-[var(--accent)]/35 bg-[var(--bg-surface)] p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
                    Suggested Enhancement · {draft.recommendedSlot}
                  </div>
                  <div className="mt-1 text-[16px] font-semibold text-[var(--text-primary)]">
                    {draft.improvedTitle}
                  </div>
                  {draft.originalTitle !== draft.improvedTitle && (
                    <div className="text-xs text-[var(--text-muted)] line-through">
                      {draft.originalTitle}
                    </div>
                  )}
                </div>
                <span className="shrink-0 rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)]">
                  P{draft.priority} · {draft.estimatedMinutes}m
                </span>
              </div>

              {draft.subtasks.length > 0 && (
                <ul className="space-y-1 rounded-xl bg-[var(--bg-elevated)]/45 p-3 text-sm text-[var(--text-secondary)]">
                  {draft.subtasks.map((sub, idx) => (
                    <li key={`${draft.id}-${idx}`} className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                      <span>{sub}</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="flex justify-end">
                {draft.applied ? (
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                    <Check className="h-4 w-4" />
                    Saved to Inbox
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleApplyEnhancement(draft)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-hover)]"
                  >
                    <Wand2 className="h-4 w-4" />
                    Enhance Task
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Generated Daily Plan Slots */}
      {planResult && planResult.slots.length > 0 && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Suggested Schedule ({planResult.slots.length} blocks)
            </h2>
            <button
              type="button"
              onClick={async () => {
                await applyTimeBlocksBatch(
                  planResult.slots.map((s) => ({
                    taskId: s.taskId,
                    title: s.taskTitle,
                    date: s.date,
                    startMinutes: s.startMinutes,
                    durationMinutes: s.durationMinutes,
                    color: '#4f46e5',
                    completed: false,
                  }))
                );
                setPlanResult(null);
              }}
              className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Apply to Calendar
            </button>
          </div>
          <div className="space-y-2">
            {planResult.slots.map((slot) => (
              <div
                key={slot.taskId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg-elevated)]/50 px-3 py-2 text-sm"
              >
                <span className="font-medium text-[var(--text-primary)]">{slot.taskTitle}</span>
                <span className="text-xs font-semibold text-[var(--accent)]">
                  {formatMinutes12h(slot.startMinutes)} · {slot.durationMinutes}m
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Chat Conversation */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[90%] rounded-2xl px-4 py-2.5 text-[15px] ${
                  msg.role === 'user'
                    ? 'bg-[var(--accent)] text-white'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/55 text-[var(--text-primary)]'
                }`}
              >
                {msg.role === 'user' ? (
                  <p>{msg.content}</p>
                ) : (
                  <MarkdownPreview content={msg.content} />
                )}
              </div>

              {msg.proposedActions && msg.proposedActions.length > 0 && (
                <div className="mt-2 w-[90%] space-y-1.5">
                  {msg.proposedActions.map((act) => (
                    <div
                      key={act.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                    >
                      <span className="font-medium text-[var(--text-primary)]">{act.summary}</span>
                      {act.applied ? (
                        <span className="font-semibold text-emerald-600">Applied</span>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            await applyProposedAction(act);
                            setMessages((prev) =>
                              prev.map((m) =>
                                m.id !== msg.id
                                  ? m
                                  : {
                                      ...m,
                                      proposedActions: m.proposedActions?.map((a) =>
                                        a.id === act.id ? { ...a, applied: true } : a
                                      ),
                                    }
                              )
                            );
                          }}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-700"
                        >
                          Apply
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}

          {busy && (
            <div className="inline-flex items-center gap-2 rounded-xl bg-[var(--bg-elevated)] px-3.5 py-2 text-sm text-[var(--text-muted)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
              Analyzing your routine and tasks...
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={(e) => void handleSend(e)} className="flex items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type a rough task or ask your AI Coach..."
            aria-label="Message Cadence AI Coach"
            className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3.5 py-2.5 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || busy}
            aria-label="Send message"
            className="rounded-xl bg-[var(--accent)] p-3 text-white hover:bg-[var(--accent-hover)] disabled:opacity-45"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
