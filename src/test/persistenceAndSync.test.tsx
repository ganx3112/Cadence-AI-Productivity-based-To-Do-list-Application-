import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  THEME_STORAGE_KEY,
  hasStoredThemePreference,
  readStoredThemePreferences,
  writeStoredThemePreferences,
} from '../context/ThemeContext';
import { createEmptyWorkspace } from '../data/seedData';
import {
  APP_ICON_STORAGE_KEY,
  getStoredAppIcon,
  hasStoredAppIconPreference,
  saveAppIconPreference,
} from '../services/appIcon';
import {
  clearWorkspaceCache,
  getWorkspaceCacheKey,
  readWorkspaceCache,
  writeWorkspaceCache,
} from '../services/workspaceCache';

describe('User-scoped cache, theme & icon persistence, and non-destructive sync', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('scopes workspace caches strictly by userId (cadence_cache_v2_${userId})', () => {
    const snapA = createEmptyWorkspace();
    snapA.tasks = [
      {
        id: 'task-a',
        title: 'User A task',
        description: '',
        priority: 1,
        status: 'todo',
        projectId: 'inbox',
        sectionId: null,
        tags: [],
        startDate: null,
        dueDate: null,
        dueTime: null,
        deadline: null,
        estimatedMinutes: 30,
        energyLevel: 'medium',
        recurrence: null,
        subtasks: [],
        attachments: [],
        isPinned: false,
        isFavorite: false,
        order: 0,
        postponeCount: 0,
        reminderMinutesBefore: 15,
        completedAt: null,
        createdAt: '2026-12-06T00:00:00.000Z',
        updatedAt: '2026-12-06T00:00:00.000Z',
      },
    ];

    writeWorkspaceCache({
      userId: 'user-a',
      authEmail: 'a@example.com',
      updatedAt: Date.now(),
      snapshot: snapA,
    });

    expect(getWorkspaceCacheKey('user-a')).toBe('cadence_cache_v2_user-a');
    expect(localStorage.getItem('cadence_cache_v2_user-a')).toBeTruthy();
    expect(readWorkspaceCache('user-a')?.snapshot.tasks[0]?.title).toBe('User A task');
    expect(readWorkspaceCache('user-b')).toBeNull();

    clearWorkspaceCache('user-a');
    expect(readWorkspaceCache('user-a')).toBeNull();
  });

  it('persists theme (cadence_theme_pref) and app icon (cadence_app_icon_pref) across cache clears', () => {
    expect(hasStoredThemePreference()).toBe(false);
    expect(hasStoredAppIconPreference()).toBe(false);

    writeStoredThemePreferences({
      themeMode: 'light',
      colorTheme: 'ocean',
      customAccent: '#0284c7',
      backgroundStyle: 'dots',
      density: 'comfortable',
      fontSize: 'md',
      reducedMotion: false,
    });
    saveAppIconPreference('emerald_green');

    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeTruthy();
    expect(localStorage.getItem(APP_ICON_STORAGE_KEY)).toBe('emerald_green');

    // Clearing workspace cache must NOT delete theme or app icon preferences
    clearWorkspaceCache();

    expect(hasStoredThemePreference()).toBe(true);
    expect(readStoredThemePreferences().themeMode).toBe('light');
    expect(readStoredThemePreferences().colorTheme).toBe('ocean');
    expect(hasStoredAppIconPreference()).toBe(true);
    expect(getStoredAppIcon()).toBe('emerald_green');
  });

  it('throws on Supabase loadSnapshot error instead of returning empty tasks array', async () => {
    vi.resetModules();
    const mockFrom = vi.fn(() => {
      let hasOrdered = false;
      const chain: Record<string, unknown> = {
        select: () => chain,
        order: () => {
          hasOrdered = true;
          return chain;
        },
        eq: () => chain,
        maybeSingle: () => Promise.resolve({ data: null, error: null }),
        then: (
          resolve: (val: unknown) => unknown,
          reject?: (err: unknown) => unknown
        ) =>
          Promise.resolve(
            hasOrdered
              ? { data: null, error: { message: 'Network timeout' } }
              : { data: [], error: null }
          ).then(resolve, reject),
      };
      return chain;
    });

    vi.doMock('../services/supabase', () => ({
      isSupabaseConfigured: true,
      supabase: {
        auth: {
          getSession: vi.fn().mockResolvedValue({
            data: { session: { user: { id: 'uid-123', email: 'u@test.com' } } },
            error: null,
          }),
        },
        from: mockFrom,
      },
    }));

    const { SupabaseRepository } = await import('../repositories/SupabaseRepository');
    const repo = new SupabaseRepository();
    await expect(repo.loadSnapshot('uid-123')).rejects.toThrow('Network timeout');
    vi.doUnmock('../services/supabase');
  });

  it('validates Supabase project URLs strictly (https:// and .supabase.co)', async () => {
    const { isValidSupabaseProjectUrl } = await import('../lib/supabase');
    expect(isValidSupabaseProjectUrl('https://abcdefg.supabase.co')).toBe(true);
    expect(isValidSupabaseProjectUrl('http://abcdefg.supabase.co')).toBe(false);
    expect(isValidSupabaseProjectUrl('http://localhost:54321')).toBe(false);
    expect(isValidSupabaseProjectUrl('')).toBe(false);
  });
});
