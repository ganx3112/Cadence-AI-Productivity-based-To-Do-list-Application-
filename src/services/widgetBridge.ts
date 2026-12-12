import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { ColorThemeId } from '../types/domain';
import type { WorkspaceSnapshot } from '../types/storage';
import { addDays, toLocalDateKey } from '../utils/dates';

export interface WidgetTaskPayload {
  id: string;
  title: string;
  dueDate: string;
  dueTime: string;
  priority: number;
  projectId: string;
  projectName: string;
  completed: boolean;
}

export interface WidgetNotePayload {
  id: string;
  title: string;
  body: string;
  color: string;
  isPinned: boolean;
  updatedAt: string;
}

export interface PendingWidgetAction {
  type: 'toggle_task';
  taskId: string;
  completed: boolean;
  timestamp: number;
}

export interface PendingWidgetAdd {
  id: string;
  kind: 'task' | 'note';
  text: string;
  target: 'today' | 'inbox';
  timestamp: number;
}

export interface PendingWidgetQueues {
  actions: PendingWidgetAction[];
  adds: PendingWidgetAdd[];
}

export interface WidgetStatePayload {
  tasksJson: string;
  notesJson: string;
  completedToday: number;
  totalToday: number;
  dailyGoal: number;
  weeklyDone: number;
  weeklyGoal: number;
  streakScore: number;
  accentColor: string;
}

interface CadenceWidgetBridgePlugin {
  updateWidgetState(options: WidgetStatePayload): Promise<{ updated: boolean }>;
  consumePendingWidgetQueues(): Promise<{ actionsJson?: string; addsJson?: string }>;
  consumePendingWidgetLaunch(): Promise<{ route?: string }>;
  addListener(
    eventName: 'widgetLaunch',
    listenerFunc: (data: { route?: string }) => void
  ): Promise<PluginListenerHandle>;
}

const CadenceWidgetBridge = registerPlugin<CadenceWidgetBridgePlugin>('CadenceWidgetBridge');

const THEME_ACCENT_HEX: Record<ColorThemeId, string> = {
  indigo: '#6366f1',
  sage: '#10b981',
  terracotta: '#ea580c',
  ocean: '#0ea5e9',
  rose: '#f43f5e',
  amber: '#f59e0b',
  custom: '#6366f1',
};

function resolveAccentColor(snapshot: WorkspaceSnapshot): string {
  const { colorTheme, customAccent } = snapshot.preferences;
  if (colorTheme === 'custom' && customAccent?.trim()) {
    return customAccent.trim();
  }
  return THEME_ACCENT_HEX[colorTheme] ?? '#6366f1';
}

function getCompletionDateKey(completedAt: string | null): string | null {
  if (!completedAt) return null;
  const d = new Date(completedAt);
  if (Number.isNaN(d.getTime())) return null;
  return toLocalDateKey(d);
}

/**
 * Serializes the active WorkspaceSnapshot into compact data for native Android home screen widgets.
 */
export function serializeWidgetState(snapshot: WorkspaceSnapshot): WidgetStatePayload {
  const todayKey = toLocalDateKey();
  const weekStartKey = addDays(todayKey, -6);
  const projectNameById = new Map(snapshot.projects.map((p) => [p.id, p.name]));

  const completedDates = new Set<string>();
  let completedToday = 0;
  let weeklyDone = 0;

  for (const task of snapshot.tasks) {
    if (task.status !== 'done') continue;
    const compKey = getCompletionDateKey(task.completedAt) ?? getCompletionDateKey(task.updatedAt);
    if (!compKey) continue;
    completedDates.add(compKey);
    if (compKey === todayKey) completedToday += 1;
    if (compKey >= weekStartKey && compKey <= todayKey) weeklyDone += 1;
  }

  for (const habit of snapshot.habits) {
    for (const [dateKey, done] of Object.entries(habit.completions)) {
      if (done) completedDates.add(dateKey);
    }
  }

  let streakScore = 0;
  for (let offset = 0; offset < 365; offset += 1) {
    const key = addDays(todayKey, -offset);
    if (completedDates.has(key)) {
      streakScore += 1;
    } else if (offset === 0) {
      // Allow active streak from yesterday if user hasn't completed anything yet today
      continue;
    } else {
      break;
    }
  }

  const openTasks = snapshot.tasks.filter((t) => t.status !== 'done');
  const openTodayCount = openTasks.filter((t) => t.dueDate && t.dueDate <= todayKey).length;
  const totalToday = openTodayCount + completedToday;

  const sortedOpenTasks = [...openTasks].sort((a, b) => {
    const aDue = a.dueDate ?? '9999-12-31';
    const bDue = b.dueDate ?? '9999-12-31';
    const aIsTodayOrOverdue = aDue <= todayKey ? 0 : 1;
    const bIsTodayOrOverdue = bDue <= todayKey ? 0 : 1;
    if (aIsTodayOrOverdue !== bIsTodayOrOverdue) return aIsTodayOrOverdue - bIsTodayOrOverdue;
    if (aDue !== bDue) return aDue.localeCompare(bDue);
    if (a.priority !== b.priority) return a.priority - b.priority;
    return a.order - b.order;
  });

  const widgetTasks: WidgetTaskPayload[] = sortedOpenTasks.slice(0, 25).map((task) => ({
    id: task.id,
    title: task.title,
    dueDate: task.dueDate ?? '',
    dueTime: task.dueTime ?? '',
    priority: task.priority,
    projectId: task.projectId,
    projectName:
      task.projectId === 'inbox'
        ? 'Inbox'
        : projectNameById.get(task.projectId) ?? 'Inbox',
    completed: task.status === 'done',
  }));

  const dailyGoal = Math.max(1, snapshot.preferences.dailyTaskGoal || 5);
  const weeklyGoal = dailyGoal * 7;

  const notes = Array.isArray(snapshot.notes) ? snapshot.notes : [];
  const widgetNotes: WidgetNotePayload[] = [...notes]
    .sort((a, b) => {
      if (Boolean(a.isPinned) !== Boolean(b.isPinned)) {
        return a.isPinned ? -1 : 1;
      }
      return (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
    })
    .slice(0, 15)
    .map((n) => ({
      id: n.id,
      title: n.title || 'Untitled Note',
      body: n.body || '',
      color: n.color || 'slate',
      isPinned: Boolean(n.isPinned),
      updatedAt: n.updatedAt || n.createdAt,
    }));

  return {
    tasksJson: JSON.stringify(widgetTasks),
    notesJson: JSON.stringify(widgetNotes),
    completedToday,
    totalToday,
    dailyGoal,
    weeklyDone,
    weeklyGoal,
    streakScore,
    accentColor: resolveAccentColor(snapshot),
  };
}

/**
 * Pushes updated workspace metrics & task list to native Android home screen widgets.
 */
export async function syncAndroidWidgets(snapshot: WorkspaceSnapshot): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const payload = serializeWidgetState(snapshot);
    await CadenceWidgetBridge.updateWidgetState(payload);
  } catch {
    // ignore widget bridge errors when plugin is unavailable
  }
}

export function parsePendingWidgetQueues(
  actionsJson?: string,
  addsJson?: string
): PendingWidgetQueues {
  let actions: PendingWidgetAction[] = [];
  let adds: PendingWidgetAdd[] = [];
  try {
    const parsedActions = actionsJson ? JSON.parse(actionsJson) : [];
    if (Array.isArray(parsedActions)) {
      actions = parsedActions.filter(
        (item): item is PendingWidgetAction =>
          Boolean(item) &&
          typeof item.taskId === 'string' &&
          typeof item.completed === 'boolean'
      );
    }
  } catch {
    actions = [];
  }
  try {
    const parsedAdds = addsJson ? JSON.parse(addsJson) : [];
    if (Array.isArray(parsedAdds)) {
      adds = parsedAdds.filter(
        (item): item is PendingWidgetAdd =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          (item.kind === 'task' || item.kind === 'note') &&
          typeof item.text === 'string' &&
          item.text.trim().length > 0
      );
    }
  } catch {
    adds = [];
  }
  return { actions, adds };
}

/**
 * Atomically reads and clears any queued task completions or quick-adds created
 * directly from Android home-screen widgets while the app was closed/backgrounded.
 */
export async function consumePendingWidgetQueues(): Promise<PendingWidgetQueues> {
  if (!Capacitor.isNativePlatform()) {
    return { actions: [], adds: [] };
  }
  try {
    const result = await CadenceWidgetBridge.consumePendingWidgetQueues();
    return parsePendingWidgetQueues(result?.actionsJson, result?.addsJson);
  } catch {
    return { actions: [], adds: [] };
  }
}

export function extractWidgetRouteFromUrl(rawUrl: string): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('com.cadence.app://widget')) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.pathname.replace(/^\/+/, '').toLowerCase();
  } catch {
    return trimmed
      .replace(/^com\.cadence\.app:\/\/widget\/?/, '')
      .split('?')[0]
      .toLowerCase();
  }
}

export async function consumePendingWidgetLaunch(): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const res = await CadenceWidgetBridge.consumePendingWidgetLaunch();
    const route = res?.route?.trim();
    return route ? route.toLowerCase() : null;
  } catch {
    return null;
  }
}

export function addWidgetLaunchListener(
  onLaunch: (route: string) => void
): Promise<PluginListenerHandle> | null {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    return CadenceWidgetBridge.addListener('widgetLaunch', (data) => {
      const route = data?.route?.trim().toLowerCase();
      if (route) {
        onLaunch(route);
      }
    }).catch(() => ({
      remove: async () => {},
    }));
  } catch {
    return null;
  }
}
