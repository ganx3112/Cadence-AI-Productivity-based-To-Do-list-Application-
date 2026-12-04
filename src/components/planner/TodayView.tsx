import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  Check,
  Eye,
  EyeOff,
  Flame,
  LayoutGrid,
  Loader2,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { aiService } from '../../services/ai/AIService';
import { useAppStore } from '../../store/useAppStore';
import type { DailyPlanResult } from '../../types/ai';
import { computeProductivityStreak, getOverdueAndNeglectedTasks } from '../../utils/analytics';
import { addDays, formatFriendlyDate, formatMinutes12h, toLocalDateKey } from '../../utils/dates';
import { NudgesBanner } from '../ai/NudgesBanner';
import { QuickAddBar } from '../tasks/QuickAddBar';
import { TaskList } from '../tasks/TaskList';

interface TodayViewProps {
  onOpenBrainDump: () => void;
  onOpenReschedule: () => void;
  quickAddRef: React.RefObject<HTMLInputElement | null>;
}

export const TodayView: React.FC<TodayViewProps> = ({
  onOpenBrainDump,
  onOpenReschedule,
  quickAddRef,
}) => {
  const {
    snapshot,
    aiSettings,
    updatePreferences,
    toggleHabitDate,
    applyTimeBlocksBatch,
    setSelectedTaskId,
    pushToast,
  } = useAppStore();

  const [customizing, setCustomizing] = useState(false);
  const [aiPlan, setAiPlan] = useState<{
    result: DailyPlanResult;
    provider: string;
  } | null>(null);
  const [planLoading, setPlanLoading] = useState(false);

  const todayKey = toLocalDateKey();

  const todayTasks = useMemo(
    () =>
      snapshot.tasks.filter(
        (t) =>
          (t.dueDate && t.dueDate <= todayKey && t.status !== 'done') ||
          (t.dueDate === todayKey && t.status === 'done')
      ),
    [snapshot.tasks, todayKey]
  );

  const upcomingTasks = useMemo(() => {
    const horizon = addDays(todayKey, 5);
    return snapshot.tasks
      .filter((t) => t.status !== 'done' && t.dueDate && t.dueDate > todayKey && t.dueDate <= horizon)
      .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));
  }, [snapshot.tasks, todayKey]);

  const streak = useMemo(() => computeProductivityStreak(snapshot.tasks, todayKey), [snapshot.tasks, todayKey]);
  const completedToday = useMemo(
    () =>
      snapshot.tasks.filter(
        (t) => t.status === 'done' && t.completedAt && toLocalDateKey(new Date(t.completedAt)) === todayKey
      ).length,
    [snapshot.tasks, todayKey]
  );
  const { overdue } = useMemo(
    () => getOverdueAndNeglectedTasks(snapshot.tasks, todayKey),
    [snapshot.tasks, todayKey]
  );

  const widgets = useMemo(
    () => [...snapshot.preferences.dashboardWidgets].sort((a, b) => a.order - b.order),
    [snapshot.preferences.dashboardWidgets]
  );

  const toggleWidget = (id: string) => {
    const next = widgets.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w));
    void updatePreferences({ dashboardWidgets: next });
  };

  const moveWidget = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= widgets.length) return;
    const copy = [...widgets];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    void updatePreferences({
      dashboardWidgets: copy.map((w, idx) => ({ ...w, order: idx })),
    });
  };

  const handleGeneratePlan = async () => {
    setPlanLoading(true);
    try {
      const res = await aiService.generateDailyPlan(
        snapshot.tasks,
        snapshot.timeBlocks,
        snapshot.preferences,
        todayKey,
        aiSettings
      );
      setAiPlan({ result: res.data, provider: res.providerUsed });
    } finally {
      setPlanLoading(false);
    }
  };

  const handleApplyPlanToCalendar = async () => {
    if (!aiPlan) return;
    await applyTimeBlocksBatch(
      aiPlan.result.slots.map((s) => ({
        taskId: s.taskId,
        title: s.taskTitle,
        date: s.date,
        startMinutes: s.startMinutes,
        durationMinutes: s.durationMinutes,
        color: '#4f46e5',
        completed: false,
      }))
    );
    pushToast('AI plan added to your Calendar time blocks!', true);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
            Today's Focus
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            {new Date().toLocaleDateString(undefined, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
            {' · '}
            {todayTasks.filter((t) => t.status !== 'done').length} open · {completedToday} done
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenReschedule}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
          >
            <CalendarClock className="h-3.5 w-3.5 text-[var(--accent)]" />
            Smart Reschedule
          </button>
          <button
            type="button"
            onClick={() => setCustomizing((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              customizing
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Customize Widgets
          </button>
        </div>
      </div>

      {/* Widget Customizer Panel */}
      {customizing && (
        <div className="rounded-2xl border border-[var(--accent)]/40 bg-[var(--bg-surface)] p-4">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
            <LayoutGrid className="h-4 w-4 text-[var(--accent)]" />
            Personalize Your Dashboard Layout (Show/Hide & Reorder)
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {widgets.map((w, idx) => (
              <div
                key={w.id}
                className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2 text-xs"
              >
                <span className="font-medium">{w.label}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveWidget(idx, -1)}
                    disabled={idx === 0}
                    aria-label={`Move ${w.label} up`}
                    className="rounded p-1 hover:bg-[var(--bg-surface)] disabled:opacity-35"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveWidget(idx, 1)}
                    disabled={idx === widgets.length - 1}
                    aria-label={`Move ${w.label} down`}
                    className="rounded p-1 hover:bg-[var(--bg-surface)] disabled:opacity-35"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleWidget(w.id)}
                    aria-label={w.visible ? `Hide ${w.label}` : `Show ${w.label}`}
                    className="rounded p-1 text-[var(--accent)] hover:bg-[var(--bg-surface)]"
                  >
                    {w.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Natural-Language Quick Add */}
      <QuickAddBar
        defaultDueDate={todayKey}
        onOpenBrainDump={onOpenBrainDump}
        inputRef={quickAddRef}
      />

      {/* Configurable Widgets */}
      <div className="space-y-4">
        {widgets
          .filter((w) => w.visible)
          .map((w) => {
            if (w.id === 'nudges') {
              return <NudgesBanner key={w.id} onOpenReschedule={onOpenReschedule} />;
            }
            if (w.id === 'today_focus') {
              return (
                <section key={w.id} className="space-y-2.5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Due Today & Overdue ({todayTasks.filter((t) => t.status !== 'done').length})
                  </h2>
                  <TaskList
                    tasks={todayTasks}
                    emptyTitle="Nothing urgent left today"
                    emptyDescription="Enjoy your free time or pull a task from Upcoming."
                  />
                </section>
              );
            }
            if (w.id === 'ai_plan') {
              return (
                <section
                  key={w.id}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                        <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                        AI Daily Schedule & Best-Time Suggestions
                      </h2>
                      <p className="text-xs text-[var(--text-muted)]">
                        Matches open tasks to your {snapshot.preferences.workStartHour}:00–
                        {snapshot.preferences.workEndHour}:00 hours & {snapshot.preferences.peakEnergyWindow} energy peak.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleGeneratePlan}
                      disabled={planLoading}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
                    >
                      {planLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      Generate Plan
                    </button>
                  </div>

                  {aiPlan && (
                    <div className="mt-3 space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[var(--text-secondary)]">
                          {aiPlan.result.summary}
                        </span>
                        <span className="rounded bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--accent)]">
                          {aiPlan.provider}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        {aiPlan.result.slots.map((slot) => (
                          <div
                            key={slot.taskId}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg-elevated)]/60 px-3 py-2 text-xs"
                          >
                            <div>
                              <span className="font-semibold text-[var(--accent)]">
                                {formatMinutes12h(slot.startMinutes)}
                              </span>{' '}
                              <span className="font-medium text-[var(--text-primary)]">
                                {slot.taskTitle}
                              </span>{' '}
                              <span className="text-[var(--text-muted)]">({slot.durationMinutes}m)</span>
                            </div>
                            <span className="text-[11px] text-[var(--text-muted)]">{slot.reason}</span>
                          </div>
                        ))}
                      </div>

                      {aiPlan.result.slots.length > 0 && (
                        <button
                          type="button"
                          onClick={handleApplyPlanToCalendar}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Apply Plan to Calendar Time Blocks
                        </button>
                      )}
                    </div>
                  )}
                </section>
              );
            }
            if (w.id === 'habits') {
              return (
                <section
                  key={w.id}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
                >
                  <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Today's Habits
                  </h2>
                  {snapshot.habits.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">No habits configured yet.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {snapshot.habits.map((h) => {
                        const done = Boolean(h.completions[todayKey]);
                        return (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => void toggleHabitDate(h.id, todayKey)}
                            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                              done
                                ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 text-[var(--text-primary)]'
                            }`}
                          >
                            <span
                              className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                                done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-current'
                              }`}
                            >
                              {done && <Check className="h-2.5 w-2.5" />}
                            </span>
                            {h.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            }
            if (w.id === 'stats') {
              return (
                <section
                  key={w.id}
                  className="grid grid-cols-3 gap-3"
                >
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
                    <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                      <Flame className="h-3.5 w-3.5 text-orange-500" />
                      Streak
                    </div>
                    <div className="mt-1 text-xl font-bold">{streak}d</div>
                  </div>
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
                    <div className="text-xs text-[var(--text-muted)]">Done Today</div>
                    <div className="mt-1 text-xl font-bold text-emerald-600">{completedToday}</div>
                  </div>
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
                    <div className="text-xs text-[var(--text-muted)]">Overdue</div>
                    <div className="mt-1 text-xl font-bold text-rose-500">{overdue.length}</div>
                  </div>
                </section>
              );
            }
            if (w.id === 'upcoming') {
              return (
                <section
                  key={w.id}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
                >
                  <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Upcoming Deadlines (Next 5 Days)
                  </h2>
                  {upcomingTasks.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">No upcoming tasks in the next 5 days.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {upcomingTasks.slice(0, 5).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setSelectedTaskId(t.id)}
                          className="flex w-full items-center justify-between rounded-xl bg-[var(--bg-elevated)]/50 px-3 py-2 text-left text-xs hover:bg-[var(--bg-elevated)]"
                        >
                          <span className="font-medium text-[var(--text-primary)]">{t.title}</span>
                          <span className="text-[var(--text-muted)]">{formatFriendlyDate(t.dueDate, todayKey)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              );
            }
            return null;
          })}
      </div>
    </div>
  );
};
