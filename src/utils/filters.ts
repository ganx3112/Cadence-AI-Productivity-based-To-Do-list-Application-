import type { FilterRule, Task } from '../types/domain';
import { addDays, toLocalDateKey } from './dates';

export function matchesFilterRule(
  task: Task,
  rule: FilterRule,
  todayKey: string = toLocalDateKey()
): boolean {
  if (rule.priorities?.length && !rule.priorities.includes(task.priority)) {
    return false;
  }
  if (rule.projectIds?.length && !rule.projectIds.includes(task.projectId)) {
    return false;
  }
  if (rule.tags?.length && !rule.tags.some((tag) => task.tags.includes(tag))) {
    return false;
  }
  if (rule.onlyPinned && !task.isPinned) {
    return false;
  }
  if (rule.dueRange && rule.dueRange !== 'all') {
    if (rule.dueRange === 'today' && task.dueDate !== todayKey) return false;
    if (rule.dueRange === 'overdue' && (!task.dueDate || task.dueDate >= todayKey || task.status === 'done')) {
      return false;
    }
    if (rule.dueRange === 'upcoming7') {
      const end = addDays(todayKey, 7);
      if (!task.dueDate || task.dueDate < todayKey || task.dueDate > end) return false;
    }
    if (rule.dueRange === 'nodate' && task.dueDate !== null) return false;
  }
  if (rule.searchText?.trim()) {
    const q = rule.searchText.toLowerCase();
    const hay = `${task.title} ${task.description} ${task.tags.join(' ')}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

export function searchTasks(tasks: Task[], query: string): Task[] {
  const q = query.trim().toLowerCase();
  if (!q) return tasks;
  return tasks.filter((t) => {
    const hay = `${t.title} ${t.description} ${t.tags.join(' ')} ${t.subtasks
      .map((s) => s.title)
      .join(' ')}`.toLowerCase();
    return hay.includes(q);
  });
}
