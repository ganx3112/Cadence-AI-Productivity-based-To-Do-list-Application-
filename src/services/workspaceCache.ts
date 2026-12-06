import { mergePreferences } from '../data/seedData';
import type { WorkspaceSnapshot } from '../types/storage';

export const WORKSPACE_CACHE_KEY = 'cadence_cache_v1';

export interface CachedWorkspacePayload {
  userId: string | null;
  authEmail: string;
  updatedAt: number;
  snapshot: WorkspaceSnapshot;
}

export function readWorkspaceCache(
  expectedUserId?: string | null
): CachedWorkspacePayload | null {
  try {
    const raw = localStorage.getItem(WORKSPACE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedWorkspacePayload>;
    if (!parsed || !parsed.snapshot || typeof parsed.snapshot !== 'object') {
      return null;
    }
    const snap = parsed.snapshot;
    if (!Array.isArray(snap.tasks) || !Array.isArray(snap.habits) || !snap.preferences) {
      return null;
    }
    const userId = typeof parsed.userId === 'string' ? parsed.userId : null;
    if (expectedUserId !== undefined && userId !== expectedUserId) {
      return null;
    }
    return {
      userId,
      authEmail: typeof parsed.authEmail === 'string' ? parsed.authEmail : '',
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      snapshot: {
        ...snap,
        projects: Array.isArray(snap.projects) ? snap.projects : [],
        sections: Array.isArray(snap.sections) ? snap.sections : [],
        labels: Array.isArray(snap.labels) ? snap.labels : [],
        savedFilters: Array.isArray(snap.savedFilters) ? snap.savedFilters : [],
        timeBlocks: Array.isArray(snap.timeBlocks) ? snap.timeBlocks : [],
        goals: Array.isArray(snap.goals) ? snap.goals : [],
        focusSessions: Array.isArray(snap.focusSessions) ? snap.focusSessions : [],
        notifications: Array.isArray(snap.notifications) ? snap.notifications : [],
        preferences: mergePreferences(snap.preferences),
      },
    };
  } catch {
    return null;
  }
}

export function writeWorkspaceCache(payload: CachedWorkspacePayload): void {
  try {
    localStorage.setItem(WORKSPACE_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Fallback compact cache (latest tasks, habits, projects, and profile/preferences) if quota is tight
    try {
      const compact: CachedWorkspacePayload = {
        userId: payload.userId,
        authEmail: payload.authEmail,
        updatedAt: payload.updatedAt,
        snapshot: {
          ...payload.snapshot,
          tasks: payload.snapshot.tasks.slice(0, 200),
          focusSessions: payload.snapshot.focusSessions.slice(0, 50),
          notifications: payload.snapshot.notifications.slice(0, 30),
        },
      };
      localStorage.setItem(WORKSPACE_CACHE_KEY, JSON.stringify(compact));
    } catch {
      // ignore storage errors
    }
  }
}

export function clearWorkspaceCache(): void {
  try {
    localStorage.removeItem(WORKSPACE_CACHE_KEY);
  } catch {
    // ignore storage errors
  }
}
