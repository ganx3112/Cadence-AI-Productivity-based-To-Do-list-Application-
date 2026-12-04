import React, { useMemo, useState } from 'react';
import { Calendar, Check, Loader2, Sparkles } from 'lucide-react';
import { aiService } from '../../services/ai/AIService';
import { useAppStore } from '../../store/useAppStore';
import type { DailyPlanResult } from '../../types/ai';
import { addDays, formatFriendlyDate, formatMinutes12h, getStartOfWeek, parseLocalDate, toLocalDateKey } from '../../utils/dates';
import { PriorityBadge } from '../common/PriorityBadge';

export const PlannerView: React.FC<{ initialMode?: 'daily' | 'weekly' }> = ({
  initialMode = 'daily',
}) => {
  const { snapshot, aiSettings, applyTimeBlocksBatch, updateTask, setSelectedTaskId, pushToast } =
    useAppStore();
  const [mode, setMode] = useState<'daily' | 'weekly'>(initialMode);
  const [selectedDay, setSelectedDay] = useState(toLocalDateKey());
  const [planLoading, setPlanLoading] = useState(false);
  const [plan, setPlan] = useState<{ result: DailyPlanResult; provider: string } | null>(null);

  const todayKey = toLocalDateKey();
  const weekDays = useMemo(() => {
    const start = getStartOfWeek(selectedDay, 1);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [selectedDay]);

  const unscheduled = useMemo(
    () => snapshot.tasks.filter((t) => t.status !== 'done' && !t.dueDate),
    [snapshot.tasks]
  );

  const handleGenerate = async () => {
    setPlanLoading(true);
    try {
      const res = await aiService.generateDailyPlan(
        snapshot.tasks,
        snapshot.timeBlocks,
        snapshot.preferences,
        selectedDay,
        aiSettings
      );
      setPlan({ result: res.data, provider: res.providerUsed });
    } finally {
      setPlanLoading(false);
    }
  };

  const handleApply = async () => {
    if (!plan) return;
    await applyTimeBlocksBatch(
      plan.result.slots.map((s) => ({
        taskId: s.taskId,
        title: s.taskTitle,
        date: s.date,
        startMinutes: s.startMinutes,
        durationMinutes: s.durationMinutes,
        color: '#4f46e5',
        completed: false,
      }))
    );
    pushToast(`Applied ${plan.result.slots.length} planned block(s) to ${selectedDay}`, true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">
            {mode === 'daily' ? 'Daily Planner' : 'Weekly Planner'}
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Allocate tasks across days and let AI fit them around existing blocks.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl bg-[var(--bg-elevated)] p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setMode('daily')}
              className={`rounded-lg px-3 py-1 ${
                mode === 'daily' ? 'bg-[var(--bg-surface)] shadow-xs' : 'text-[var(--text-muted)]'
              }`}
            >
              Daily
            </button>
            <button
              type="button"
              onClick={() => setMode('weekly')}
              className={`rounded-lg px-3 py-1 ${
                mode === 'weekly' ? 'bg-[var(--bg-surface)] shadow-xs' : 'text-[var(--text-muted)]'
              }`}
            >
              Weekly
            </button>
          </div>
          <button
            type="button"
            onClick={handleGenerate}
            disabled={planLoading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            {planLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            AI Plan {formatFriendlyDate(selectedDay, todayKey)}
          </button>
        </div>
      </div>

      {plan && (
        <div className="rounded-2xl border border-[var(--accent)]/35 bg-[var(--bg-surface)] p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--text-primary)]">{plan.result.summary}</span>
            <span className="rounded bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--accent)]">
              {plan.provider}
            </span>
          </div>
          <div className="space-y-1.5">
            {plan.result.slots.map((s) => (
              <div
                key={s.taskId}
                className="flex items-center justify-between rounded-xl bg-[var(--bg-elevated)]/60 px-3 py-2 text-xs"
              >
                <span>
                  <strong className="text-[var(--accent)]">{formatMinutes12h(s.startMinutes)}</strong> ·{' '}
                  {s.taskTitle} ({s.durationMinutes}m)
                </span>
                <span className="text-[var(--text-muted)]">{s.reason}</span>
              </div>
            ))}
          </div>
          {plan.result.slots.length > 0 && (
            <button
              type="button"
              onClick={handleApply}
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Check className="h-3.5 w-3.5" />
              Commit Slots to Calendar
            </button>
          )}
        </div>
      )}

      {mode === 'daily' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">
                Plan for {formatFriendlyDate(selectedDay, todayKey)}
              </h2>
              <input
                type="date"
                value={selectedDay}
                onChange={(e) => setSelectedDay(e.target.value)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs"
              />
            </div>
            <div className="space-y-2">
              {snapshot.tasks
                .filter((t) => t.status !== 'done' && t.dueDate === selectedDay)
                .map((t) => (
                  <div
                    key={t.id}
                    onClick={() => setSelectedTaskId(t.id)}
                    className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--border-subtle)] p-2.5 text-xs hover:border-[var(--accent)]"
                  >
                    <span className="font-medium">{t.title}</span>
                    <div className="flex items-center gap-2">
                      <PriorityBadge priority={t.priority} compact />
                      <span className="text-[var(--text-muted)]">{t.estimatedMinutes}m</span>
                    </div>
                  </div>
                ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <h2 className="text-sm font-semibold">Unscheduled Backlog ({unscheduled.length})</h2>
            <div className="space-y-2">
              {unscheduled.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-2.5 text-xs"
                >
                  <span className="truncate font-medium">{t.title}</span>
                  <button
                    type="button"
                    onClick={() => void updateTask(t.id, { dueDate: selectedDay })}
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[var(--accent-soft)] px-2 py-1 font-semibold text-[var(--accent)]"
                  >
                    <Calendar className="h-3 w-3" />
                    Assign
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          {weekDays.map((dayKey) => {
            const d = parseLocalDate(dayKey);
            const items = snapshot.tasks.filter((t) => t.status !== 'done' && t.dueDate === dayKey);
            const mins = items.reduce((s, t) => s + (t.estimatedMinutes || 30), 0);
            const isToday = dayKey === todayKey;

            return (
              <div
                key={dayKey}
                className={`rounded-2xl border p-3 text-xs ${
                  isToday
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/25'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                }`}
              >
                <div className="mb-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDay(dayKey);
                      setMode('daily');
                    }}
                    className="font-semibold text-[var(--text-primary)] hover:text-[var(--accent)]"
                  >
                    {d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })}
                  </button>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    {Math.round((mins / 60) * 10) / 10}h
                  </span>
                </div>
                <div className="space-y-1.5">
                  {items.map((t) => (
                    <div
                      key={t.id}
                      onClick={() => setSelectedTaskId(t.id)}
                      className="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2 hover:border-[var(--accent)]"
                    >
                      <div className="font-medium line-clamp-2">{t.title}</div>
                      <div className="mt-1 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                        <span>P{t.priority}</span>
                        <span>{t.estimatedMinutes}m</span>
                      </div>
                    </div>
                  ))}
                  {items.length === 0 && (
                    <p className="py-4 text-center text-[11px] text-[var(--text-muted)]">Open day</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
