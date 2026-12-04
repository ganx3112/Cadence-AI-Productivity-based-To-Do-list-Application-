import React, { useMemo, useState } from 'react';
import { Check, Flame, Plus, Trash2 } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { computeHabitStreak } from '../../utils/analytics';
import { addDays, toLocalDateKey } from '../../utils/dates';
import { EmptyState } from '../common/EmptyState';

export const HabitsView: React.FC = () => {
  const { snapshot, createHabit, toggleHabitDate, deleteHabit } = useAppStore();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [frequency, setFrequency] = useState<'daily' | 'weekly'>('daily');
  const [color, setColor] = useState('#10b981');

  const todayKey = toLocalDateKey();
  const last7Days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(todayKey, i - 6)),
    [todayKey]
  );

  // 12 weeks (84 days) heatmap
  const heatmapDays = useMemo(
    () => Array.from({ length: 84 }, (_, i) => addDays(todayKey, i - 83)),
    [todayKey]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await createHabit({
      name: name.trim(),
      description: description.trim(),
      frequency,
      targetPerWeek: frequency === 'daily' ? 7 : 3,
      color,
      icon: 'flame',
    });
    setName('');
    setDescription('');
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[var(--text-primary)]">Habits & Streaks</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Build daily and weekly momentum with streak counters and a 12-week consistency heatmap.
        </p>
      </div>

      {/* Add Habit Form */}
      <form
        onSubmit={handleCreate}
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
      >
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New habit (e.g. Read 20 pages, Morning run)"
          aria-label="New habit name"
          className="min-w-[200px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-1.5 text-sm focus:border-[var(--accent)] focus:outline-none"
        />
        <select
          value={frequency}
          onChange={(e) => setFrequency(e.target.value as 'daily' | 'weekly')}
          aria-label="Habit frequency"
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs"
        >
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
        </select>
        <input
          type="color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          aria-label="Habit color"
          className="h-8 w-8 cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-transparent p-0.5"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1 rounded-xl bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Habit
        </button>
      </form>

      {snapshot.habits.length === 0 ? (
        <EmptyState
          icon={Flame}
          title="No habits tracked yet"
          description="Add a daily or weekly habit above to start building streaks."
        />
      ) : (
        <div className="space-y-4">
          {snapshot.habits.map((habit) => {
            const streak = computeHabitStreak(habit, todayKey);
            return (
              <div
                key={habit.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: habit.color }}
                    />
                    <div>
                      <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                        {habit.name}
                      </h2>
                      {habit.description && (
                        <p className="text-xs text-[var(--text-muted)]">{habit.description}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/12 px-2.5 py-0.5 text-xs font-semibold text-orange-600 dark:text-orange-400">
                      <Flame className="h-3.5 w-3.5" />
                      {streak} day streak
                    </span>
                    <button
                      type="button"
                      onClick={() => void deleteHabit(habit.id)}
                      aria-label={`Delete habit ${habit.name}`}
                      className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Last 7 Days Quick Check-In */}
                <div className="flex flex-wrap items-center gap-2">
                  {last7Days.map((dayKey) => {
                    const checked = Boolean(habit.completions[dayKey]);
                    const label = dayKey === todayKey ? 'Today' : dayKey.slice(5);
                    return (
                      <button
                        key={dayKey}
                        type="button"
                        onClick={() => void toggleHabitDate(habit.id, dayKey)}
                        className={`flex flex-col items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] transition ${
                          checked
                            ? 'border-emerald-500/40 bg-emerald-500/15 font-semibold text-emerald-700 dark:text-emerald-300'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-[var(--text-muted)] hover:border-[var(--accent)]'
                        }`}
                      >
                        <span>{label}</span>
                        <span
                          className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                            checked ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-current'
                          }`}
                        >
                          {checked && <Check className="h-2.5 w-2.5" />}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* 12-Week Heatmap */}
                <div>
                  <p className="mb-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                    12-Week Consistency Heatmap
                  </p>
                  <div className="grid grid-flow-col grid-rows-7 gap-1 w-fit">
                    {heatmapDays.map((dayKey) => {
                      const done = Boolean(habit.completions[dayKey]);
                      return (
                        <button
                          key={dayKey}
                          type="button"
                          onClick={() => void toggleHabitDate(habit.id, dayKey)}
                          title={`${dayKey}: ${done ? 'Completed' : 'Missed'}`}
                          aria-label={`${habit.name} on ${dayKey}: ${done ? 'Completed' : 'Not completed'}`}
                          style={{
                            backgroundColor: done ? habit.color : 'var(--bg-elevated)',
                            opacity: done ? 1 : 0.7,
                          }}
                          className="h-3 w-3 rounded-[3px] transition hover:scale-125"
                        />
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
