import type { WorkspaceAIContext } from './IAIProvider';

export function buildContextSummary(ctx: WorkspaceAIContext): string {
  const openTasks = ctx.tasks
    .filter((t) => t.status !== 'done')
    .slice(0, 35)
    .map((t) => ({
      id: t.id,
      title: t.title,
      priority: `P${t.priority}`,
      dueDate: t.dueDate,
      dueTime: t.dueTime,
      estMin: t.estimatedMinutes,
      energy: t.energyLevel,
      project: ctx.projects.find((p) => p.id === t.projectId)?.name ?? 'Inbox',
      tags: t.tags,
      postponed: t.postponeCount,
    }));

  const projects = ctx.projects.map((p) => ({ id: p.id, name: p.name }));
  const blocks = ctx.timeBlocks
    .filter((b) => b.date >= ctx.todayKey)
    .slice(0, 20)
    .map((b) => ({
      title: b.title,
      date: b.date,
      startMin: b.startMinutes,
      durMin: b.durationMinutes,
    }));

  return JSON.stringify({
    today: ctx.todayKey,
    workHours: `${ctx.preferences.workStartHour}:00-${ctx.preferences.workEndHour}:00`,
    peakEnergy: ctx.preferences.peakEnergyWindow,
    projects,
    openTasks,
    upcomingTimeBlocks: blocks,
    activeGoals: ctx.goals.filter((g) => g.status === 'active').map((g) => g.title),
    habitsCount: ctx.habits.length,
  });
}

export const JSON_INSTRUCTION =
  'Respond ONLY with valid raw JSON matching the requested schema. Do not wrap in markdown code fences or include commentary.';
