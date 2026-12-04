import type { FocusSession, Goal, Habit, Task } from '../types/domain';
import { addDays, toLocalDateKey } from './dates';

export function computeHabitStreak(habit: Habit, todayKey: string = toLocalDateKey()): number {
  let streak = 0;
  let cursor = habit.completions[todayKey] ? todayKey : addDays(todayKey, -1);
  while (habit.completions[cursor]) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function computeProductivityStreak(tasks: Task[], todayKey: string = toLocalDateKey()): number {
  const completedDates = new Set(
    tasks
      .filter((t) => t.status === 'done' && t.completedAt)
      .map((t) => toLocalDateKey(new Date(t.completedAt!)))
  );
  let streak = 0;
  let cursor = completedDates.has(todayKey) ? todayKey : addDays(todayKey, -1);
  while (completedDates.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function computeGoalProgress(goal: Goal, tasks: Task[]): number {
  if (!goal.useAutoProgress) return goal.manualProgress;
  const linked = tasks.filter((t) => {
    if (goal.linkedTaskIds.includes(t.id)) return true;
    if (goal.linkedProjectId && t.projectId === goal.linkedProjectId) return true;
    return false;
  });
  if (linked.length === 0) return goal.manualProgress;
  const doneCount = linked.filter((t) => t.status === 'done').length;
  return Math.round((doneCount / linked.length) * 100);
}

export interface DailyMetricPoint {
  date: string;
  label: string;
  completed: number;
  created: number;
  focusMinutes: number;
}

export function buildTimeSeriesMetrics(
  tasks: Task[],
  focusSessions: FocusSession[],
  days: number,
  todayKey: string = toLocalDateKey()
): DailyMetricPoint[] {
  const result: DailyMetricPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const dateKey = addDays(todayKey, -i);
    const completed = tasks.filter(
      (t) => t.status === 'done' && t.completedAt && toLocalDateKey(new Date(t.completedAt)) === dateKey
    ).length;
    const created = tasks.filter(
      (t) => toLocalDateKey(new Date(t.createdAt)) === dateKey
    ).length;
    const focusMinutes = focusSessions
      .filter((s) => s.mode === 'work' && toLocalDateKey(new Date(s.completedAt)) === dateKey)
      .reduce((sum, s) => sum + s.durationMinutes, 0);

    result.push({
      date: dateKey,
      label: dateKey.slice(5),
      completed,
      created,
      focusMinutes,
    });
  }
  return result;
}

export function getOverdueAndNeglectedTasks(tasks: Task[], todayKey: string = toLocalDateKey()) {
  const open = tasks.filter((t) => t.status !== 'done');
  const overdue = open.filter((t) => t.dueDate && t.dueDate < todayKey);
  const neglected = open.filter((t) => t.postponeCount >= 2);
  const totalOpenMinutesToday = open
    .filter((t) => t.dueDate === todayKey)
    .reduce((sum, t) => sum + (t.estimatedMinutes || 30), 0);

  return { overdue, neglected, totalOpenMinutesToday };
}
