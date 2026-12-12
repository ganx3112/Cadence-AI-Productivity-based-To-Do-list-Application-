import { mergePreferences } from '../data/seedData';
import type { WorkspaceSnapshot } from '../types/storage';

export const WORKSPACE_CACHE_PREFIX = 'cadence_cache_v2_';
export const ACTIVE_CACHE_META_KEY = 'cadence_active_cache_uid';

export function getWorkspaceCacheKey(userId?: string | null): string {
  return `${WORKSPACE_CACHE_PREFIX}${userId ? userId : 'local'}`;
}

export interface CachedWorkspacePayload {
  userId: string | null;
  authEmail: string;
  updatedAt: number;
  snapshot: WorkspaceSnapshot;
}

export function getActiveCachedUserMeta(): { userId: string | null; authEmail: string } | null {
  try {
    const raw = localStorage.getItem(ACTIVE_CACHE_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { userId?: unknown; authEmail?: unknown };
    return {
      userId: typeof parsed.userId === 'string' ? parsed.userId : null,
      authEmail: typeof parsed.authEmail === 'string' ? parsed.authEmail : '',
    };
  } catch {
    return null;
  }
}

export function readWorkspaceCache(
  expectedUserId?: string | null
): CachedWorkspacePayload | null {
  try {
    const resolvedUserId =
      expectedUserId !== undefined
        ? expectedUserId
        : getActiveCachedUserMeta()?.userId;

    if (resolvedUserId === undefined) return null;

    const raw = localStorage.getItem(getWorkspaceCacheKey(resolvedUserId));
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
        notes: Array.isArray(snap.notes) ? snap.notes : [],
        preferences: mergePreferences(snap.preferences),
      },
    };
  } catch {
    return null;
  }
}

export function writeWorkspaceCache(payload: CachedWorkspacePayload): void {
  const key = getWorkspaceCacheKey(payload.userId);
  const meta = JSON.stringify({
    userId: payload.userId,
    authEmail: payload.authEmail,
  });
  try {
    localStorage.setItem(key, JSON.stringify(payload));
    localStorage.setItem(ACTIVE_CACHE_META_KEY, meta);
  } catch {
    // Fallback compact cache if localStorage quota is tight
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
      localStorage.setItem(key, JSON.stringify(compact));
      localStorage.setItem(ACTIVE_CACHE_META_KEY, meta);
    } catch {
      // ignore storage errors
    }
  }
}

export function clearWorkspaceCache(userId?: string | null): void {
  try {
    localStorage.removeItem(ACTIVE_CACHE_META_KEY);
    if (userId !== undefined) {
      localStorage.removeItem(getWorkspaceCacheKey(userId));
    } else {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (key && (key.startsWith(WORKSPACE_CACHE_PREFIX) || key === 'cadence_cache_v1')) {
          keysToRemove.push(key);
        }
      }
      for (const k of keysToRemove) {
        localStorage.removeItem(k);
      }
    }
  } catch {
    // ignore storage errors
  }
}
