import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { createEmptyWorkspace, createSeedWorkspace, getDefaultPreferences, mergePreferences } from '../data/seedData';
import { createActiveRepository } from '../repositories/RepositoryManager';
import { SupabaseRepository } from '../repositories/SupabaseRepository';
import {
  clearWorkspaceCache,
  readWorkspaceCache,
  writeWorkspaceCache,
} from '../services/workspaceCache';
import { loadAISettings, saveAISettings } from '../services/ai/AIService';
import { applyAppIconVariant, getStoredAppIcon, hasStoredAppIconPreference } from '../services/appIcon';
import {
  extractThemePreferences,
  hasStoredThemePreference,
  readStoredThemePreferences,
  THEME_STORAGE_KEY,
  ThemeProvider,
  useThemeOptional,
  writeStoredThemePreferences,
  type ThemePreferences,
} from '../context/ThemeContext';
import {
  clearGoogleCalendarEventMap,
  fetchGoogleCalendarEvents,
  getStoredGoogleCalendarToken,
  GOOGLE_CALENDAR_EVENT_MAP_KEY,
  GOOGLE_PROVIDER_TOKEN_KEY,
  saveGoogleCalendarToken,
  upsertGoogleCalendarEventForTask,
} from '../services/googleCalendar';
import {
  addWidgetLaunchListener,
  consumePendingWidgetLaunch,
  consumePendingWidgetQueues,
  extractWidgetRouteFromUrl,
  syncAndroidWidgets,
  type PendingWidgetQueues,
} from '../services/widgetBridge';
import {
  deleteLocalNote,
  readLocalNotes,
  upsertLocalNote,
  writeLocalNotes,
} from '../services/notesStorage';
import {
  ensureNativeNotificationChannel,
  getNativeNotificationPermissionState,
  playGentleChime,
  syncRoutineCoachNotifications,
  syncTaskReminderNotifications,
  triggerBrowserNotification,
} from '../services/notifications';
import { isSupabaseConfigured, supabase } from '../services/supabase';
import type { AISettings, ProposedTaskAction } from '../types/ai';
import type {
  ActiveNavView,
  AppNotification,
  FocusSession,
  Goal,
  GoogleCalendarEvent,
  Habit,
  Label,
  Note,
  Priority,
  Project,
  SavedFilter,
  Section,
  Task,
  TimeBlock,
  UserPreferences,
  UserProfile,
} from '../types/domain';
import type { AuthUser, ExportBundle, IDataRepository, WorkspaceSnapshot } from '../types/storage';
import { createId } from '../utils/cn';
import { toLocalDateKey } from '../utils/dates';
import { getNextOccurrence } from '../utils/recurrence';

interface ToastMessage {
  id: string;
  message: string;
  canUndo?: boolean;
}

interface HistorySnapshot {
  tasks: Task[];
  projects: Project[];
  timeBlocks: TimeBlock[];
}

interface AppContextValue {
  loading: boolean;
  isAuthenticating: boolean;
  repo: IDataRepository | null;
  authUser: AuthUser | null;
  isCloudEnabled: boolean;
  passwordRecoveryMode: boolean;
  snapshot: WorkspaceSnapshot;
  aiSettings: AISettings;
  activeNav: ActiveNavView;
  inboxViewMode: 'today' | 'inbox' | 'notes';
  selectedTaskId: string | null;
  selectedTaskIds: string[];
  taskCreatorOpen: boolean;
  noteCreatorOpen: boolean;
  selectedNoteId: string | null;
  searchQuery: string;
  toasts: ToastMessage[];
  notificationPromptOpen: boolean;
  googleCalendarToken: string | null;
  googleEvents: GoogleCalendarEvent[];
  googleCalendarUnauthorized: boolean;
  googleCalendarForbidden: boolean;
  googleCalendarError: string | null;
  canUndo: boolean;
  canRedo: boolean;

  setActiveNav: (view: ActiveNavView) => void;
  setInboxViewMode: (mode: 'today' | 'inbox' | 'notes') => void;
  setSelectedTaskId: (id: string | null) => void;
  setTaskCreatorOpen: (open: boolean) => void;
  setNoteCreatorOpen: (open: boolean) => void;
  setSelectedNoteId: (id: string | null) => void;
  setSearchQuery: (q: string) => void;
  setNotificationPromptOpen: (open: boolean) => void;
  toggleTaskSelection: (id: string) => void;
  clearTaskSelection: () => void;
  selectAllTasks: (ids: string[]) => void;

  updateAISettings: (next: AISettings) => void;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  saveUserProfile: (profile: UserProfile) => Promise<void>;
  refreshGoogleCalendar: (timeMinIso?: string, timeMaxIso?: string) => Promise<void>;
  disconnectGoogleCalendar: () => void;
  signOut: () => Promise<void>;
  deleteUserAccount: () => Promise<void>;
  clearPasswordRecovery: () => void;

  createTask: (partial: Partial<Task> & { title: string }) => Promise<Task>;
  updateTask: (id: string, patch: Partial<Task>) => Promise<void>;
  toggleTaskDone: (id: string) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  reorderTasks: (updated: Task[]) => Promise<void>;
  bulkUpdateTasks: (ids: string[], patch: Partial<Task>) => Promise<void>;
  bulkDeleteTasks: (ids: string[]) => Promise<void>;

  createNote: (partial: Partial<Note> & { title: string }) => Promise<Note>;
  updateNote: (id: string, patch: Partial<Note>) => Promise<void>;
  togglePinNote: (id: string) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;

  createProject: (partial: Partial<Project> & { name: string }) => Promise<Project>;
  updateProject: (id: string, patch: Partial<Project>) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;

  createSection: (projectId: string, name: string) => Promise<Section>;
  deleteSection: (id: string) => Promise<void>;

  createLabel: (name: string, color: string) => Promise<Label>;
  deleteLabel: (id: string) => Promise<void>;

  createSavedFilter: (filter: Omit<SavedFilter, 'id'>) => Promise<SavedFilter>;
  deleteSavedFilter: (id: string) => Promise<void>;

  createTimeBlock: (block: Omit<TimeBlock, 'id' | 'createdAt'>) => Promise<TimeBlock>;
  updateTimeBlock: (id: string, patch: Partial<TimeBlock>) => Promise<void>;
  deleteTimeBlock: (id: string) => Promise<void>;
  applyTimeBlocksBatch: (blocks: Array<Omit<TimeBlock, 'id' | 'createdAt'>>) => Promise<void>;

  createHabit: (habit: Omit<Habit, 'id' | 'createdAt' | 'completions'>) => Promise<Habit>;
  toggleHabitDate: (id: string, dateKey: string) => Promise<void>;
  deleteHabit: (id: string) => Promise<void>;

  createGoal: (goal: Omit<Goal, 'id' | 'createdAt'>) => Promise<Goal>;
  updateGoal: (id: string, patch: Partial<Goal>) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;

  recordFocusSession: (session: Omit<FocusSession, 'id'>) => Promise<void>;
  addNotification: (notif: Omit<AppNotification, 'id' | 'createdAt' | 'read'>) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;

  applyProposedAction: (action: ProposedTaskAction) => Promise<void>;

  undo: () => Promise<void>;
  redo: () => Promise<void>;
  pushToast: (message: string, canUndo?: boolean) => void;
  dismissToast: (id: string) => void;

  loadSampleData: () => Promise<void>;
  completeOnboarding: (withSampleData: boolean) => Promise<void>;
  exportWorkspace: () => Promise<ExportBundle>;
  importWorkspace: (bundle: ExportBundle, mode: 'replace' | 'merge') => Promise<void>;
  resetWorkspace: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function parseNavFromHash(): ActiveNavView {
  const hash = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  if (!hash || hash === 'today' || hash === 'inbox') return { kind: 'inbox' };
  if (hash === 'login') return { kind: 'login' };
  if (hash === 'upcoming') return { kind: 'upcoming' };
  if (hash === 'planner/weekly') return { kind: 'planner', mode: 'weekly' };
  if (hash === 'planner' || hash === 'planner/daily') return { kind: 'planner', mode: 'daily' };
  if (hash === 'calendar') return { kind: 'calendar' };
  if (hash === 'ai') return { kind: 'ai' };
  if (hash === 'habits') return { kind: 'habits' };
  if (hash === 'goals') return { kind: 'goals' };
  if (hash === 'focus') return { kind: 'focus' };
  if (hash === 'analytics') return { kind: 'analytics' };
  if (hash === 'settings') return { kind: 'settings' };
  if (hash.startsWith('project/')) return { kind: 'project', projectId: hash.slice(8) };
  if (hash.startsWith('filter/')) return { kind: 'filter', filterId: hash.slice(7) };
  if (hash.startsWith('tag/')) return { kind: 'tag', tag: decodeURIComponent(hash.slice(4)) };
  return { kind: 'inbox' };
}

function navToHash(view: ActiveNavView): string {
  switch (view.kind) {
    case 'today': return '#/inbox';
    case 'inbox': return '#/inbox';
    case 'upcoming': return '#/upcoming';
    case 'planner': return `#/planner/${view.mode}`;
    case 'calendar': return '#/calendar';
    case 'ai': return '#/ai';
    case 'habits': return '#/habits';
    case 'goals': return '#/goals';
    case 'focus': return '#/focus';
    case 'analytics': return '#/analytics';
    case 'settings': return '#/settings';
    case 'login': return '#/login';
    case 'project': return `#/project/${view.projectId}`;
    case 'filter': return `#/filter/${view.filterId}`;
    case 'tag': return `#/tag/${encodeURIComponent(view.tag)}`;
  }
}

const PROFILE_CACHE_PREFIX = 'cadence_user_profile_';

function readCachedProfile(userId?: string): Partial<UserProfile> | null {
  try {
    const raw = localStorage.getItem(`${PROFILE_CACHE_PREFIX}${userId ?? 'local'}`);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<UserProfile>;
  } catch {
    return null;
  }
}

function writeCachedProfile(profile: UserProfile, userId?: string): void {
  try {
    localStorage.setItem(`${PROFILE_CACHE_PREFIX}${userId ?? 'local'}`, JSON.stringify(profile));
  } catch {
    // ignore storage errors
  }
}

function createWorkspacePreservingTheme(): WorkspaceSnapshot {
  const fresh = createEmptyWorkspace();
  const savedTheme = readStoredThemePreferences();
  const savedIcon = getStoredAppIcon();
  fresh.preferences = {
    ...fresh.preferences,
    ...savedTheme,
    appIcon: savedIcon,
  };
  return fresh;
}

function clearAuthStoragePreservingTheme(userId?: string | null): void {
  saveGoogleCalendarToken(null);
  clearGoogleCalendarEventMap();
  clearWorkspaceCache(userId);
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (
        !key ||
        key === THEME_STORAGE_KEY ||
        key === 'cadence_theme_preferences' ||
        key === 'cadence_app_icon_pref' ||
        key === 'cadence_app_icon'
      ) {
        continue;
      }
      if (
        key === GOOGLE_PROVIDER_TOKEN_KEY ||
        key === GOOGLE_CALENDAR_EVENT_MAP_KEY ||
        key.startsWith(PROFILE_CACHE_PREFIX) ||
        key.startsWith('sb-') ||
        key.includes('supabase.auth') ||
        key.includes('code-verifier') ||
        key.includes('auth-token')
      ) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

function getInitialHydration(): {
  hasCache: boolean;
  snapshot: WorkspaceSnapshot;
  authUser: AuthUser | null;
} {
  const cached = readWorkspaceCache();
  const savedTheme = readStoredThemePreferences();
  const savedIcon = getStoredAppIcon();
  if (!cached) {
    return {
      hasCache: false,
      snapshot: createWorkspacePreservingTheme(),
      authUser: null,
    };
  }
  if (isSupabaseConfigured && !cached.userId) {
    return {
      hasCache: false,
      snapshot: createWorkspacePreservingTheme(),
      authUser: null,
    };
  }
  return {
    hasCache: true,
    snapshot: {
      ...cached.snapshot,
      preferences: mergePreferences({
        ...cached.snapshot.preferences,
        ...savedTheme,
        appIcon: savedIcon,
      }),
    },
    authUser:
      isSupabaseConfigured && cached.userId
        ? { id: cached.userId, email: cached.authEmail }
        : null,
  };
}

const ThemeSyncBridge: React.FC<{
  preferences: UserPreferences;
  active: boolean;
}> = ({ preferences, active }) => {
  const themeCtx = useThemeOptional();
  const syncTheme = themeCtx?.syncThemeFromPreferences;
  useEffect(() => {
    if (!active || !syncTheme) return;
    syncTheme(preferences);
  }, [active, preferences, syncTheme]);
  return null;
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const outerTheme = useThemeOptional();
  const initialHydration = useMemo(() => getInitialHydration(), []);
  const [loading, setLoading] = useState(!initialHydration.hasCache);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [repo, setRepo] = useState<IDataRepository | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(initialHydration.authUser);
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState(false);
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>(initialHydration.snapshot);
  const hasHydratedCacheRef = useRef(initialHydration.hasCache);
  const [aiSettings, setAISettings] = useState<AISettings>(loadAISettings);
  const [activeNav, setActiveNavState] = useState<ActiveNavView>(() => parseNavFromHash());
  const [inboxViewMode, setInboxViewMode] = useState<'today' | 'inbox' | 'notes'>('inbox');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [taskCreatorOpen, setTaskCreatorOpen] = useState(false);
  const [noteCreatorOpen, setNoteCreatorOpen] = useState(false);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [notificationPromptOpen, setNotificationPromptOpen] = useState(false);
  const [googleCalendarToken, setGoogleCalendarToken] = useState<string | null>(
    getStoredGoogleCalendarToken
  );
  const [googleEvents, setGoogleEvents] = useState<GoogleCalendarEvent[]>([]);
  const [googleCalendarUnauthorized, setGoogleCalendarUnauthorized] = useState(false);
  const [googleCalendarForbidden, setGoogleCalendarForbidden] = useState(false);
  const [googleCalendarError, setGoogleCalendarError] = useState<string | null>(null);

  const undoStack = useRef<HistorySnapshot[]>([]);
  const redoStack = useRef<HistorySnapshot[]>([]);
  const [historyVersion, setHistoryVersion] = useState(0);
  const firedRemindersRef = useRef<Set<string>>(new Set());
  const promptedNotifsRef = useRef(false);

  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const recoveryRef = useRef(passwordRecoveryMode);
  recoveryRef.current = passwordRecoveryMode;
  const isAuthenticatingRef = useRef(isAuthenticating);
  isAuthenticatingRef.current = isAuthenticating;
  const handledOAuthUrlsRef = useRef<Set<string>>(new Set());
  const pendingWidgetRouteRef = useRef<string | null>(null);
  const activeNavRef = useRef(activeNav);
  activeNavRef.current = activeNav;
  const widgetQueueSyncingRef = useRef(false);
  const processedWidgetAddIdsRef = useRef<Set<string>>(new Set());
  const authUserRef = useRef(authUser);
  authUserRef.current = authUser;
  const repoRef = useRef(repo);
  repoRef.current = repo;

  const pushToast = useCallback((message: string, canUndo = false) => {
    const id = createId();
    setToasts((prev) => {
      if (prev.some((t) => t.message === message)) return prev;
      return [...prev.slice(-3), { id, message, canUndo }];
    });
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const recordHistory = useCallback(() => {
    const cur = snapshotRef.current;
    undoStack.current.push({
      tasks: structuredClone(cur.tasks),
      projects: structuredClone(cur.projects),
      timeBlocks: structuredClone(cur.timeBlocks),
    });
    if (undoStack.current.length > 35) undoStack.current.shift();
    redoStack.current = [];
    setHistoryVersion((v) => v + 1);
  }, []);

  const setActiveNav = useCallback((view: ActiveNavView) => {
    setActiveNavState(view);
    const nextHash = navToHash(view);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
  }, []);

  const applyWidgetRoute = useCallback(
    (rawRoute: string) => {
      const route = rawRoute.trim().replace(/^\/+/, '');
      if (!route && route !== '') return;
      const lower = route.toLowerCase();
      pendingWidgetRouteRef.current = lower || 'inbox';

      if (lower === 'today') {
        setInboxViewMode('today');
        setActiveNav({ kind: 'inbox' });
      } else if (lower === 'inbox' || lower === '') {
        setInboxViewMode('inbox');
        setActiveNav({ kind: 'inbox' });
      } else if (lower === 'notes') {
        setInboxViewMode('notes');
        setActiveNav({ kind: 'inbox' });
      } else if (lower === 'ai' || lower === 'consilium') {
        setActiveNav({ kind: 'ai' });
      } else if (lower === 'add') {
        setActiveNav({ kind: 'inbox' });
        setTaskCreatorOpen(true);
      } else if (lower === 'add-note') {
        setInboxViewMode('notes');
        setActiveNav({ kind: 'inbox' });
        setNoteCreatorOpen(true);
      } else if (lower.startsWith('task/')) {
        const taskId = decodeURIComponent(route.slice(5));
        if (taskId) {
          setActiveNav({ kind: 'inbox' });
          setSelectedTaskId(taskId);
        }
      } else if (lower.startsWith('note/')) {
        const noteId = decodeURIComponent(route.slice(5));
        if (noteId) {
          setInboxViewMode('notes');
          setActiveNav({ kind: 'inbox' });
          setSelectedNoteId(noteId);
        }
      }
    },
    [setActiveNav]
  );

  useEffect(() => {
    const onHash = () => setActiveNavState(parseNavFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const bootRepository = useCallback(
    async (knownUser?: {
      id: string;
      email?: string;
      user_metadata?: Record<string, unknown>;
    }) => {
      if (!hasHydratedCacheRef.current) {
        setLoading(true);
      }

      try {
        let supaUser: {
          id: string;
          email?: string;
          user_metadata?: Record<string, unknown>;
        } | null = null;
        let activeRepo: IDataRepository;
        let loaded: WorkspaceSnapshot;
        let dbProfile: Partial<UserProfile> | null = null;
        let hasRemotePrefs = false;

        if (isSupabaseConfigured && supabase) {
          const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
          if (sessionErr) {
            // Non-destructive: preserve existing state and user cache on transient session errors
            return;
          }

          if (sessionData.session?.provider_token) {
            saveGoogleCalendarToken(sessionData.session.provider_token);
            setGoogleCalendarToken(sessionData.session.provider_token);
            setGoogleCalendarUnauthorized(false);
            setGoogleCalendarForbidden(false);
            setGoogleCalendarError(null);
          }

          const resolvedUser = sessionData.session?.user ?? knownUser ?? null;
          if (!resolvedUser?.id) {
            clearWorkspaceCache();
            hasHydratedCacheRef.current = false;
            setAuthUser(null);
            setRepo(null);
            setSnapshot(createWorkspacePreservingTheme());
            return;
          }

          supaUser = resolvedUser;
          setAuthUser({ id: resolvedUser.id, email: resolvedUser.email ?? '' });

          // Immediately hydrate user-scoped cache before network requests if not yet hydrated
          if (!hasHydratedCacheRef.current) {
            const userCached = readWorkspaceCache(resolvedUser.id);
            if (userCached) {
              const localTheme = readStoredThemePreferences();
              const localIcon = getStoredAppIcon();
              hasHydratedCacheRef.current = true;
              setSnapshot({
                ...userCached.snapshot,
                preferences: mergePreferences({
                  ...userCached.snapshot.preferences,
                  ...(hasStoredThemePreference() ? localTheme : {}),
                  ...(hasStoredAppIconPreference() ? { appIcon: localIcon } : {}),
                }),
              });
              setLoading(false);
            }
          }

          const supaRepo = new SupabaseRepository();

          let loadedSnapshot: WorkspaceSnapshot;
          let profileRes: { data: unknown } = { data: null };
          try {
            const [, snap, prof] = await Promise.all([
              supaRepo.init(resolvedUser.id),
              supaRepo.loadSnapshot(resolvedUser.id),
              supabase
                .from('user_profiles')
                .select('name, avatar_url, avatar_color, gender, role, routine, onboarding_completed')
                .eq('user_id', resolvedUser.id)
                .maybeSingle()
                .then(
                  (r) => r,
                  () => ({ data: null })
                ),
            ]);
            loadedSnapshot = snap;
            profileRes = prof;
          } catch (syncErr) {
            setRepo(supaRepo);
            throw syncErr;
          }

          activeRepo = supaRepo;
          loaded = loadedSnapshot;
          hasRemotePrefs = supaRepo.hasRemotePreferences;

          const row = profileRes?.data as Record<string, any> | null;
          if (row) {
            dbProfile = {
              name: row.name,
              avatarUrl: row.avatar_url,
              avatarColor: row.avatar_color,
              gender: row.gender,
              role: row.role,
              routine: row.routine,
              onboardingCompleted: Boolean(row.onboarding_completed),
            };
          }
        } else {
          setAuthUser(null);
          activeRepo = await createActiveRepository();
          loaded = await activeRepo.loadSnapshot();
        }

        const localHasTheme = hasStoredThemePreference();
        const localTheme = readStoredThemePreferences();
        const localHasIcon = hasStoredAppIconPreference();
        const localIcon = getStoredAppIcon();

        if (supaUser) {
          const meta = supaUser.user_metadata ?? {};
          const metaProfile = (meta.cadence_profile ?? {}) as Partial<UserProfile>;
          const metaTheme =
            meta.cadence_theme && typeof meta.cadence_theme === 'object'
              ? (meta.cadence_theme as Partial<ThemePreferences>)
              : null;
          const cachedProfile = readCachedProfile(supaUser.id);

          const googleName =
            typeof meta.full_name === 'string'
              ? meta.full_name
              : typeof meta.name === 'string'
              ? meta.name
              : '';
          const googleAvatar = typeof meta.avatar_url === 'string' ? meta.avatar_url : null;

          const mergedProfile: UserProfile = {
            ...loaded.preferences.profile,
            ...metaProfile,
            ...cachedProfile,
            ...dbProfile,
            name:
              dbProfile?.name ||
              cachedProfile?.name ||
              metaProfile.name ||
              loaded.preferences.profile.name ||
              googleName,
            avatarUrl:
              dbProfile?.avatarUrl ??
              cachedProfile?.avatarUrl ??
              metaProfile.avatarUrl ??
              loaded.preferences.profile.avatarUrl ??
              googleAvatar,
            routine: {
              ...loaded.preferences.profile.routine,
              ...(metaProfile.routine ?? {}),
              ...(cachedProfile?.routine ?? {}),
              ...(dbProfile?.routine ?? {}),
            },
            onboardingCompleted: Boolean(
              dbProfile?.onboardingCompleted ||
                cachedProfile?.onboardingCompleted ||
                metaProfile.onboardingCompleted ||
                meta.onboarding_completed ||
                loaded.preferences.profile.onboardingCompleted
            ),
          };

          // Preserve local theme unless unset locally; never let empty DB/defaults overwrite user's theme
          const resolvedThemePatch: Partial<ThemePreferences> = localHasTheme
            ? localTheme
            : hasRemotePrefs
            ? extractThemePreferences(loaded.preferences)
            : metaTheme
            ? extractThemePreferences(metaTheme)
            : {};

          if (!localHasTheme && (hasRemotePrefs || metaTheme)) {
            writeStoredThemePreferences(extractThemePreferences(resolvedThemePatch));
          }

          loaded.preferences = mergePreferences({
            ...loaded.preferences,
            ...resolvedThemePatch,
            ...(localHasIcon ? { appIcon: localIcon } : {}),
            onboardingCompleted:
              mergedProfile.onboardingCompleted || loaded.preferences.onboardingCompleted,
            profile: mergedProfile,
          });
        } else {
          const cachedLocal = readCachedProfile('local');
          loaded.preferences = mergePreferences({
            ...loaded.preferences,
            ...(localHasTheme ? localTheme : {}),
            ...(localHasIcon ? { appIcon: localIcon } : {}),
            ...(cachedLocal
              ? {
                  profile: {
                    ...loaded.preferences.profile,
                    ...cachedLocal,
                    routine: {
                      ...loaded.preferences.profile.routine,
                      ...(cachedLocal.routine ?? {}),
                    },
                  },
                }
              : {}),
          });
        }

        const applyQueuesToLoadedSnapshot = async (
          base: WorkspaceSnapshot,
          userId: string | null,
          targetRepo: IDataRepository
        ): Promise<WorkspaceSnapshot> => {
          const localNotes = readLocalNotes(userId);
          const remoteNotes = Array.isArray(base.notes) ? base.notes : [];
          const noteById = new Map<string, Note>();
          for (const n of localNotes) noteById.set(n.id, n);
          for (const n of remoteNotes) noteById.set(n.id, n);

          let nextTasks = [...base.tasks];
          let nextNotes = Array.from(noteById.values());
          writeLocalNotes(nextNotes, userId);

          if (!Capacitor.isNativePlatform()) {
            return { ...base, tasks: nextTasks, notes: nextNotes };
          }

          const queues = await consumePendingWidgetQueues();
          const tasksToPersist: Task[] = [];
          const notesToPersist: Note[] = [];

          for (const act of queues.actions) {
            const idx = nextTasks.findIndex((t) => t.id === act.taskId);
            if (idx === -1) continue;
            const existing = nextTasks[idx];
            const shouldBeDone = Boolean(act.completed);
            if ((existing.status === 'done') === shouldBeDone) continue;
            const tsIso = new Date(act.timestamp || Date.now()).toISOString();
            const updated: Task = {
              ...existing,
              status: shouldBeDone ? 'done' : 'todo',
              completedAt: shouldBeDone ? tsIso : null,
              updatedAt: tsIso,
            };
            nextTasks[idx] = updated;
            tasksToPersist.push(updated);
          }

          const existingTaskIds = new Set(nextTasks.map((t) => t.id));
          const existingNoteIds = new Set(nextNotes.map((n) => n.id));
          const defaultReminder = base.preferences.defaultReminderMinutes ?? 15;
          const defaultPriority = (base.preferences.quickAdd.defaultPriority ?? 4) as Priority;

          for (const add of queues.adds) {
            if (processedWidgetAddIdsRef.current.has(add.id)) continue;
            processedWidgetAddIdsRef.current.add(add.id);
            const rawText = add.text.trim();
            if (!rawText) continue;
            const tsIso = new Date(add.timestamp || Date.now()).toISOString();

            if (add.kind === 'task') {
              if (existingTaskIds.has(add.id)) continue;
              existingTaskIds.add(add.id);
              const newTask: Task = {
                id: add.id,
                title: rawText,
                description: '',
                priority: defaultPriority,
                status: 'todo',
                projectId: 'inbox',
                sectionId: null,
                tags: [],
                startDate: null,
                dueDate: add.target === 'today' ? toLocalDateKey() : null,
                dueTime: null,
                deadline: null,
                estimatedMinutes: 30,
                energyLevel: 'medium',
                recurrence: null,
                subtasks: [],
                attachments: [],
                isPinned: false,
                isFavorite: false,
                order: nextTasks.length,
                postponeCount: 0,
                reminderMinutesBefore: defaultReminder,
                completedAt: null,
                createdAt: tsIso,
                updatedAt: tsIso,
              };
              nextTasks = [newTask, ...nextTasks];
              tasksToPersist.push(newTask);
            } else if (add.kind === 'note') {
              if (existingNoteIds.has(add.id)) continue;
              existingNoteIds.add(add.id);
              const lines = rawText.split(/\r?\n/);
              const firstLine = (lines[0] ?? '').trim();
              const restBody = lines.slice(1).join('\n').trim();
              const newNote: Note = {
                id: add.id,
                title: firstLine.slice(0, 80) || 'Quick Note',
                body: restBody || rawText,
                color: 'slate',
                tags: [],
                isPinned: false,
                createdAt: tsIso,
                updatedAt: tsIso,
              };
              nextNotes = [newNote, ...nextNotes];
              upsertLocalNote(newNote, userId);
              notesToPersist.push(newNote);
            }
          }

          for (const t of tasksToPersist) {
            try {
              await targetRepo.saveTask(t);
            } catch {
              // keep locally hydrated; next sync will retry if offline
            }
          }
          for (const n of notesToPersist) {
            try {
              await targetRepo.saveNote?.(n);
            } catch {
              // keep in localStorage fallback
            }
          }

          return { ...base, tasks: nextTasks, notes: nextNotes };
        };

        widgetQueueSyncingRef.current = true;
        try {
          loaded = await applyQueuesToLoadedSnapshot(loaded, supaUser?.id ?? null, activeRepo);
        } finally {
          widgetQueueSyncingRef.current = false;
        }

        hasHydratedCacheRef.current = true;
        writeWorkspaceCache({
          userId: supaUser?.id ?? null,
          authEmail: supaUser?.email ?? '',
          updatedAt: Date.now(),
          snapshot: loaded,
        });
        setRepo(activeRepo);
        setSnapshot(loaded);
      } catch (err) {
        // Non-destructive sync: NEVER wipe existing React state or user cache on Supabase/network failure
        if (hasHydratedCacheRef.current) {
          pushToast(
            err instanceof Error
              ? `Cloud sync unavailable (${err.message}); showing saved data`
              : 'Cloud sync unavailable; showing saved data'
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [pushToast]
  );

  useEffect(() => {
    void bootRepository();
  }, [bootRepository]);

  // Keep user-scoped cadence_cache_v2_${userId} fresh and sync native Android widgets whenever snapshot updates
  useEffect(() => {
    if (!repo) return;
    if (isSupabaseConfigured && !authUser?.id) return;
    writeWorkspaceCache({
      userId: authUser?.id ?? null,
      authEmail: authUser?.email ?? '',
      updatedAt: Date.now(),
      snapshot,
    });
    if (!widgetQueueSyncingRef.current) {
      void syncAndroidWidgets(snapshot);
    }
  }, [authUser, repo, snapshot]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecoveryMode(true);
        setActiveNav({ kind: 'login' });
        return;
      }

      if (event === 'SIGNED_OUT' || !session?.user) {
        if (event !== 'SIGNED_OUT' && isAuthenticatingRef.current) {
          return;
        }
        clearWorkspaceCache();
        hasHydratedCacheRef.current = false;
        setAuthUser(null);
        setPasswordRecoveryMode(false);
        saveGoogleCalendarToken(null);
        clearGoogleCalendarEventMap();
        setGoogleCalendarToken(null);
        setGoogleEvents([]);
        setGoogleCalendarUnauthorized(false);
        setGoogleCalendarForbidden(false);
        setGoogleCalendarError(null);
        setRepo(null);
        setSnapshot(createWorkspacePreservingTheme());
        undoStack.current = [];
        redoStack.current = [];
        setHistoryVersion((v) => v + 1);
        setActiveNav({ kind: 'login' });
        return;
      }

      if (session.provider_token) {
        saveGoogleCalendarToken(session.provider_token);
        setGoogleCalendarToken(session.provider_token);
        setGoogleCalendarUnauthorized(false);
        setGoogleCalendarForbidden(false);
        setGoogleCalendarError(null);
      }

      if (event === 'SIGNED_IN' || event === 'USER_UPDATED' || event === 'TOKEN_REFRESHED') {
        setAuthUser({ id: session.user.id, email: session.user.email ?? '' });
        if (event === 'SIGNED_IN') {
          void bootRepository(session.user);
          if (!recoveryRef.current) {
            if (pendingWidgetRouteRef.current) {
              applyWidgetRoute(pendingWidgetRouteRef.current);
            } else if (activeNavRef.current.kind === 'login') {
              setActiveNav({ kind: snapshotRef.current.preferences.defaultHomeView || 'inbox' });
            }
          }
        }
      }
    });
    return () => {
      listener.subscription.unsubscribe();
    };
  }, [applyWidgetRoute, bootRepository, setActiveNav]);

  // Handle native Capacitor OAuth deep-link callback (com.cadence.app://login-callback)
  useEffect(() => {
    if (!Capacitor.isNativePlatform() || !isSupabaseConfigured || !supabase) return;
    const client = supabase;
    let cancelled = false;

    const handleOAuthCallbackUrl = async (url: string) => {
      if (!url.startsWith('com.cadence.app://login-callback')) return;
      if (handledOAuthUrlsRef.current.has(url)) return;
      handledOAuthUrlsRef.current.add(url);

      try {
        await Browser.close().catch(() => {});
        const parsed = new URL(url);
        const queryParams = parsed.searchParams;
        const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''));

        const errorDesc =
          queryParams.get('error_description') ||
          hashParams.get('error_description') ||
          queryParams.get('error') ||
          hashParams.get('error');

        if (errorDesc) {
          const { data: sessionData } = await client.auth.getSession();
          if (sessionData.session) {
            return;
          }
          if (!cancelled) pushToast(`Google sign-in failed: ${errorDesc}`);
          return;
        }

        const code = queryParams.get('code');
        if (code) {
          isAuthenticatingRef.current = true;
          setIsAuthenticating(true);
          try {
            const { data, error } = await client.auth.exchangeCodeForSession(code);
            if (error) {
              if (!cancelled) pushToast(`Google sign-in failed: ${error.message}`);
              return;
            }
            if (data?.session?.provider_token) {
              saveGoogleCalendarToken(data.session.provider_token);
              setGoogleCalendarToken(data.session.provider_token);
              setGoogleCalendarUnauthorized(false);
              setGoogleCalendarForbidden(false);
              setGoogleCalendarError(null);
            }
            if (data?.session?.user) {
              setAuthUser({ id: data.session.user.id, email: data.session.user.email ?? '' });
              await bootRepository(data.session.user);
              if (!recoveryRef.current) {
                setActiveNav({ kind: snapshotRef.current.preferences.defaultHomeView || 'inbox' });
              }
            }
          } finally {
            if (!cancelled) {
              isAuthenticatingRef.current = false;
              setIsAuthenticating(false);
            }
          }
          return;
        }

        const accessToken = hashParams.get('access_token');
        const refreshToken = hashParams.get('refresh_token');
        if (accessToken && refreshToken) {
          isAuthenticatingRef.current = true;
          setIsAuthenticating(true);
          try {
            const { data, error } = await client.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
            if (error) {
              if (!cancelled) pushToast(`Google sign-in failed: ${error.message}`);
              return;
            }
            if (data?.session?.provider_token) {
              saveGoogleCalendarToken(data.session.provider_token);
              setGoogleCalendarToken(data.session.provider_token);
              setGoogleCalendarUnauthorized(false);
              setGoogleCalendarForbidden(false);
              setGoogleCalendarError(null);
            }
            if (data?.session?.user) {
              setAuthUser({ id: data.session.user.id, email: data.session.user.email ?? '' });
              await bootRepository(data.session.user);
              if (!recoveryRef.current) {
                setActiveNav({ kind: snapshotRef.current.preferences.defaultHomeView || 'inbox' });
              }
            }
          } finally {
            if (!cancelled) {
              isAuthenticatingRef.current = false;
              setIsAuthenticating(false);
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          isAuthenticatingRef.current = false;
          setIsAuthenticating(false);
          pushToast(err instanceof Error ? err.message : 'Google sign-in callback failed');
        }
      }
    };

    void CapacitorApp.getLaunchUrl().then((res) => {
      if (res?.url && !cancelled) {
        void handleOAuthCallbackUrl(res.url);
      }
    });

    const listenerPromise = CapacitorApp.addListener('appUrlOpen', ({ url }) => {
      void handleOAuthCallbackUrl(url);
    });

    return () => {
      cancelled = true;
      void listenerPromise.then((handle) => handle.remove());
    };
  }, [bootRepository, pushToast, setActiveNav]);

  // Handle native Android widget deep links (com.cadence.app://widget/... and MainActivity onNewIntent)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let cancelled = false;

    const handleWidgetDeepLink = (url: string) => {
      if (cancelled) return;
      const route = extractWidgetRouteFromUrl(url);
      if (route !== null) {
        applyWidgetRoute(route);
      }
    };

    void CapacitorApp.getLaunchUrl().then((res) => {
      if (res?.url && !cancelled) {
        handleWidgetDeepLink(res.url);
      }
    });

    void consumePendingWidgetLaunch().then((route) => {
      if (route && !cancelled) {
        applyWidgetRoute(route);
      }
    });

    const urlListenerPromise = CapacitorApp.addListener('appUrlOpen', ({ url }) => {
      handleWidgetDeepLink(url);
    });

    const bridgeListenerPromise = addWidgetLaunchListener((route) => {
      if (!cancelled) {
        applyWidgetRoute(route);
      }
    });

    const stateListenerPromise = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (!isActive || cancelled) return;
      void consumePendingWidgetLaunch().then((route) => {
        if (route && !cancelled) {
          applyWidgetRoute(route);
        }
      });
    });

    return () => {
      cancelled = true;
      void urlListenerPromise.then((handle) => handle.remove());
      if (bridgeListenerPromise) {
        void bridgeListenerPromise.then((handle) => handle.remove());
      }
      void stateListenerPromise.then((handle) => handle.remove());
    };
  }, [applyWidgetRoute]);

  // Sync pending widget completions & quick-adds whenever the Android app returns to foreground
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let cancelled = false;

    const syncQueuesOnResume = async () => {
      if (cancelled || widgetQueueSyncingRef.current) return;
      const targetRepo = repoRef.current;
      if (!targetRepo) return;

      widgetQueueSyncingRef.current = true;
      try {
        const queues: PendingWidgetQueues = await consumePendingWidgetQueues();
        if (cancelled) return;
        if (queues.actions.length === 0 && queues.adds.length === 0) return;

        const cur = snapshotRef.current;
        const userId = authUserRef.current?.id ?? null;
        let nextTasks = [...cur.tasks];
        let nextNotes = [...(cur.notes ?? [])];
        const tasksToPersist: Task[] = [];
        const notesToPersist: Note[] = [];

        for (const act of queues.actions) {
          const idx = nextTasks.findIndex((t) => t.id === act.taskId);
          if (idx === -1) continue;
          const existing = nextTasks[idx];
          const shouldBeDone = Boolean(act.completed);
          if ((existing.status === 'done') === shouldBeDone) continue;
          const tsIso = new Date(act.timestamp || Date.now()).toISOString();
          const updated: Task = {
            ...existing,
            status: shouldBeDone ? 'done' : 'todo',
            completedAt: shouldBeDone ? tsIso : null,
            updatedAt: tsIso,
          };
          nextTasks[idx] = updated;
          tasksToPersist.push(updated);
        }

        const existingTaskIds = new Set(nextTasks.map((t) => t.id));
        const existingNoteIds = new Set(nextNotes.map((n) => n.id));
        const defaultReminder = cur.preferences.defaultReminderMinutes ?? 15;
        const defaultPriority = (cur.preferences.quickAdd.defaultPriority ?? 4) as Priority;

        for (const add of queues.adds) {
          if (processedWidgetAddIdsRef.current.has(add.id)) continue;
          processedWidgetAddIdsRef.current.add(add.id);
          const rawText = add.text.trim();
          if (!rawText) continue;
          const tsIso = new Date(add.timestamp || Date.now()).toISOString();

          if (add.kind === 'task') {
            if (existingTaskIds.has(add.id)) continue;
            existingTaskIds.add(add.id);
            const newTask: Task = {
              id: add.id,
              title: rawText,
              description: '',
              priority: defaultPriority,
              status: 'todo',
              projectId: 'inbox',
              sectionId: null,
              tags: [],
              startDate: null,
              dueDate: add.target === 'today' ? toLocalDateKey() : null,
              dueTime: null,
              deadline: null,
              estimatedMinutes: 30,
              energyLevel: 'medium',
              recurrence: null,
              subtasks: [],
              attachments: [],
              isPinned: false,
              isFavorite: false,
              order: nextTasks.length,
              postponeCount: 0,
              reminderMinutesBefore: defaultReminder,
              completedAt: null,
              createdAt: tsIso,
              updatedAt: tsIso,
            };
            nextTasks = [newTask, ...nextTasks];
            tasksToPersist.push(newTask);
          } else if (add.kind === 'note') {
            if (existingNoteIds.has(add.id)) continue;
            existingNoteIds.add(add.id);
            const lines = rawText.split(/\r?\n/);
            const firstLine = (lines[0] ?? '').trim();
            const restBody = lines.slice(1).join('\n').trim();
            const newNote: Note = {
              id: add.id,
              title: firstLine.slice(0, 80) || 'Quick Note',
              body: restBody || rawText,
              color: 'slate',
              tags: [],
              isPinned: false,
              createdAt: tsIso,
              updatedAt: tsIso,
            };
            nextNotes = [newNote, ...nextNotes];
            upsertLocalNote(newNote, userId);
            notesToPersist.push(newNote);
          }
        }

        if (tasksToPersist.length > 0 || notesToPersist.length > 0) {
          const nextSnapshot: WorkspaceSnapshot = {
            ...cur,
            tasks: nextTasks,
            notes: nextNotes,
          };
          setSnapshot(nextSnapshot);
          for (const t of tasksToPersist) {
            try {
              await targetRepo.saveTask(t);
            } catch {
              // ignore; kept locally
            }
          }
          for (const n of notesToPersist) {
            try {
              await targetRepo.saveNote?.(n);
            } catch {
              // ignore; kept locally
            }
          }
          void syncAndroidWidgets(nextSnapshot);
        }
      } finally {
        widgetQueueSyncingRef.current = false;
      }
    };

    const resumeHandle = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        void syncQueuesOnResume();
      }
    });

    return () => {
      cancelled = true;
      void resumeHandle.then((handle) => handle.remove());
    };
  }, []);

  // Enforce #/login redirect for unauthenticated users when Supabase cloud auth is active
  useEffect(() => {
    if (loading || isAuthenticating || !isSupabaseConfigured) return;
    if (!authUser && activeNav.kind !== 'login') {
      setActiveNav({ kind: 'login' });
    } else if (authUser && activeNav.kind === 'login' && !passwordRecoveryMode) {
      if (pendingWidgetRouteRef.current) {
        applyWidgetRoute(pendingWidgetRouteRef.current);
      } else {
        setActiveNav({ kind: snapshotRef.current.preferences.defaultHomeView || 'inbox' });
      }
    }
  }, [
    activeNav.kind,
    applyWidgetRoute,
    authUser,
    isAuthenticating,
    loading,
    passwordRecoveryMode,
    setActiveNav,
  ]);

  const signOut = useCallback(async () => {
    if (supabase) {
      try {
        await supabase.auth.signOut({ scope: 'local' });
      } catch {
        // continue clearing local auth state even if signOut rejects
      }
    }
    clearAuthStoragePreservingTheme(authUser?.id);
    handledOAuthUrlsRef.current.clear();
    hasHydratedCacheRef.current = false;
    isAuthenticatingRef.current = false;
    setIsAuthenticating(false);
    setAuthUser(null);
    setPasswordRecoveryMode(false);
    setGoogleCalendarToken(null);
    setGoogleEvents([]);
    setGoogleCalendarUnauthorized(false);
    setGoogleCalendarForbidden(false);
    setGoogleCalendarError(null);
    setRepo(null);
    setSnapshot(createWorkspacePreservingTheme());
    undoStack.current = [];
    redoStack.current = [];
    setHistoryVersion((v) => v + 1);
    setActiveNav({ kind: 'login' });
    pushToast('Signed out');
  }, [authUser?.id, pushToast, setActiveNav]);

  const deleteUserAccount = useCallback(async () => {
    try {
      if (repo) {
        await repo.clearWorkspace();
      }
      if (authUser) {
        localStorage.removeItem(`${PROFILE_CACHE_PREFIX}${authUser.id}`);
      }
      localStorage.removeItem(`${PROFILE_CACHE_PREFIX}local`);
      saveGoogleCalendarToken(null);
      if (supabase && authUser) {
        try {
          await supabase.from('user_profiles').delete().eq('user_id', authUser.id);
        } catch {
          // ignore if table does not exist
        }
        try {
          await supabase.rpc('delete_user');
        } catch {
          // ignore if delete_user RPC is not provisioned on project
        }
      }
    } finally {
      await signOut();
      pushToast('Account data deleted');
    }
  }, [authUser, pushToast, repo, signOut]);

  const clearPasswordRecovery = useCallback(() => {
    setPasswordRecoveryMode(false);
  }, []);

  // Theme, density, font size & accent CSS variables are applied by ThemeProvider & ThemeSyncBridge

  // Native Android notification setup, auto-prompt, and tap-to-open handler
  useEffect(() => {
    if (!Capacitor.isNativePlatform() || loading || activeNav.kind === 'login') return;
    let cancelled = false;

    const initNativeNotifications = async () => {
      const state = await getNativeNotificationPermissionState();
      if (cancelled) return;
      if (state === 'granted') {
        await ensureNativeNotificationChannel();
      } else if (!promptedNotifsRef.current) {
        promptedNotifsRef.current = true;
        setNotificationPromptOpen(true);
      }
    };

    void initNativeNotifications();

    const actionListener = LocalNotifications.addListener(
      'localNotificationActionPerformed',
      (action) => {
        const taskId = action.notification?.extra?.taskId;
        if (typeof taskId === 'string' && taskId) {
          setSelectedTaskId(taskId);
        }
      }
    );

    return () => {
      cancelled = true;
      void actionListener.then((handle) => handle.remove());
    };
  }, [activeNav.kind, loading]);

  // Keep native Android scheduled task reminders synced whenever tasks or notification preference change
  useEffect(() => {
    if (!Capacitor.isNativePlatform() || !repo) return;
    void syncTaskReminderNotifications(
      snapshot.tasks,
      snapshot.preferences.notificationsEnabled
    );
    void syncRoutineCoachNotifications(
      snapshot.preferences.profile,
      snapshot.tasks,
      snapshot.preferences.notificationsEnabled && snapshot.preferences.aiCoachNotificationsEnabled
    );
  }, [
    repo,
    snapshot.preferences.aiCoachNotificationsEnabled,
    snapshot.preferences.notificationsEnabled,
    snapshot.preferences.profile,
    snapshot.tasks,
  ]);

  // Background reminder checker (every 30s)
  useEffect(() => {
    if (!repo) return;
    const checkReminders = () => {
      const now = new Date();
      const today = toLocalDateKey(now);
      const curMin = now.getHours() * 60 + now.getMinutes();

      for (const task of snapshotRef.current.tasks) {
        if (task.status === 'done' || !task.dueDate || !task.dueTime) continue;
        if (task.dueDate !== today) continue;
        const [h, m] = task.dueTime.split(':').map(Number);
        const dueMin = (h || 0) * 60 + (m || 0);
        const offset = task.reminderMinutesBefore ?? 15;
        const triggerMin = dueMin - offset;
        const key = `${task.id}-${today}-${task.dueTime}`;
        if (curMin >= triggerMin && curMin <= dueMin + 2 && !firedRemindersRef.current.has(key)) {
          firedRemindersRef.current.add(key);
          const notif: AppNotification = {
            id: createId(),
            title: `Upcoming Task: ${task.title}`,
            message: `Scheduled at ${task.dueTime} (${offset === 0 ? 'now' : `in ~${Math.max(0, dueMin - curMin)}m`})`,
            type: 'reminder',
            taskId: task.id,
            read: false,
            createdAt: new Date().toISOString(),
          };
          setSnapshot((prev) => ({
            ...prev,
            notifications: [notif, ...prev.notifications],
          }));
          void repo.saveNotification(notif);
          if (snapshotRef.current.preferences.notificationsEnabled) {
            if (!Capacitor.isNativePlatform()) {
              void triggerBrowserNotification(notif.title, notif.message);
            }
            playGentleChime();
          }
        }
      }
    };

    checkReminders();
    const id = window.setInterval(checkReminders, 30000);
    return () => window.clearInterval(id);
  }, [repo]);

  const updateAISettings = useCallback((next: AISettings) => {
    setAISettings(next);
    saveAISettings(next);
  }, []);

  const outerSyncTheme = outerTheme?.syncThemeFromPreferences;

  const updatePreferences = useCallback(
    async (patch: Partial<UserPreferences>) => {
      const current = snapshotRef.current.preferences;
      const hasAnyChange = (Object.keys(patch) as Array<keyof UserPreferences>).some(
        (key) => patch[key] !== current[key]
      );
      if (!hasAnyChange) return;

      const next = { ...current, ...patch };
      setSnapshot((prev) => ({ ...prev, preferences: next }));

      const hasThemeChange =
        patch.themeMode !== undefined ||
        patch.colorTheme !== undefined ||
        patch.customAccent !== undefined ||
        patch.backgroundStyle !== undefined ||
        patch.density !== undefined ||
        patch.fontSize !== undefined ||
        patch.reducedMotion !== undefined;

      if (hasThemeChange) {
        const nextTheme = extractThemePreferences(next);
        writeStoredThemePreferences(nextTheme);
        outerSyncTheme?.(next);
        if (supabase && authUser) {
          void supabase.auth
            .updateUser({ data: { cadence_theme: nextTheme } })
            .catch(() => {});
        }
      }

      // Only update native launcher icon alias when the user explicitly selects an icon in Settings
      if (patch.appIcon !== undefined) {
        void applyAppIconVariant(patch.appIcon);
      }

      if (repo) {
        try {
          await repo.savePreferences(next);
        } catch (err) {
          pushToast(
            err instanceof Error
              ? `Failed to save preferences: ${err.message}`
              : 'Failed to save preferences'
          );
        }
      }
    },
    [authUser, outerSyncTheme, pushToast, repo]
  );

  const saveUserProfile = useCallback(
    async (profile: UserProfile) => {
      writeCachedProfile(profile, authUser?.id);
      const startHour = Number(profile.routine.primaryStart.split(':')[0]);
      const endHour = Number(profile.routine.primaryEnd.split(':')[0]);
      await updatePreferences({
        profile,
        onboardingCompleted: profile.onboardingCompleted,
        workStartHour: Number.isFinite(startHour) ? startHour : snapshotRef.current.preferences.workStartHour,
        workEndHour: Number.isFinite(endHour) ? endHour : snapshotRef.current.preferences.workEndHour,
      });

      if (supabase && authUser) {
        try {
          await supabase.auth.updateUser({
            data: {
              cadence_profile: profile,
              onboarding_completed: profile.onboardingCompleted,
            },
          });
        } catch {
          // ignore metadata update error
        }
        try {
          await supabase.from('user_profiles').upsert({
            user_id: authUser.id,
            name: profile.name,
            avatar_url: profile.avatarUrl,
            avatar_color: profile.avatarColor,
            gender: profile.gender,
            role: profile.role,
            routine: profile.routine,
            onboarding_completed: profile.onboardingCompleted,
            updated_at: new Date().toISOString(),
          });
        } catch {
          // optional user_profiles table
        }
      }
    },
    [authUser, updatePreferences]
  );

  const refreshGoogleCalendar = useCallback(
    async (timeMinIso?: string, timeMaxIso?: string) => {
      if (!googleCalendarToken) return;
      const now = new Date();
      const start =
        timeMinIso ?? new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7).toISOString();
      const end =
        timeMaxIso ?? new Date(now.getFullYear(), now.getMonth(), now.getDate() + 30).toISOString();
      try {
        const res = await fetchGoogleCalendarEvents(googleCalendarToken, start, end);
        if (res.unauthorized) {
          saveGoogleCalendarToken(null);
          setGoogleCalendarToken(null);
          setGoogleCalendarUnauthorized(true);
          setGoogleCalendarForbidden(false);
          setGoogleCalendarError(
            res.errorMessage ?? 'Session expired. Please reconnect Google Calendar.'
          );
          setGoogleEvents([]);
          return;
        }
        if (res.forbidden) {
          setGoogleCalendarUnauthorized(false);
          setGoogleCalendarForbidden(true);
          setGoogleCalendarError(
            res.errorMessage ??
              'Google Calendar API access denied (HTTP 403). Enable Google Calendar API in Google Cloud Console and reconnect.'
          );
          setGoogleEvents([]);
          return;
        }
        setGoogleCalendarUnauthorized(false);
        setGoogleCalendarForbidden(false);
        setGoogleCalendarError(null);
        setGoogleEvents(res.events);
      } catch {
        // leave existing events intact on transient network failure
      }
    },
    [googleCalendarToken]
  );

  const disconnectGoogleCalendar = useCallback(() => {
    saveGoogleCalendarToken(null);
    clearGoogleCalendarEventMap();
    setGoogleCalendarToken(null);
    setGoogleEvents([]);
    setGoogleCalendarUnauthorized(false);
    setGoogleCalendarForbidden(false);
    setGoogleCalendarError(null);
    void updatePreferences({ googleCalendarSyncEnabled: false });
    pushToast('Google Calendar disconnected');
  }, [pushToast, updatePreferences]);

  // Defer Google Calendar background sync by 2s so app startup stays non-blocking
  useEffect(() => {
    if (!googleCalendarToken || !repo) return;
    const timer = window.setTimeout(() => {
      void refreshGoogleCalendar();
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [googleCalendarToken, refreshGoogleCalendar, repo]);

  const resolveActiveRepo = useCallback((): IDataRepository | null => {
    if (repo) return repo;
    if (isSupabaseConfigured) return new SupabaseRepository();
    return null;
  }, [repo]);

  const createTask = useCallback(
    async (partial: Partial<Task> & { title: string }): Promise<Task> => {
      const targetRepo = resolveActiveRepo();
      if (!targetRepo) {
        pushToast('Workspace is not ready yet. Please try again.');
        throw new Error('Workspace repository unavailable');
      }
      recordHistory();
      const nowIso = new Date().toISOString();
      const defaultReminder = snapshotRef.current.preferences.defaultReminderMinutes ?? 15;
      const task: Task = {
        id: partial.id ?? createId(),
        title: partial.title.trim(),
        description: partial.description ?? '',
        priority: (partial.priority ?? snapshotRef.current.preferences.quickAdd.defaultPriority ?? 4) as Priority,
        status: partial.status ?? 'todo',
        projectId: partial.projectId ?? 'inbox',
        sectionId: partial.sectionId ?? null,
        tags: partial.tags ?? [],
        startDate: partial.startDate ?? null,
        dueDate: partial.dueDate ?? null,
        dueTime: partial.dueTime ?? null,
        deadline: partial.deadline ?? null,
        estimatedMinutes: partial.estimatedMinutes ?? 30,
        energyLevel: partial.energyLevel ?? 'medium',
        recurrence: partial.recurrence ?? null,
        subtasks: partial.subtasks ?? [],
        attachments: partial.attachments ?? [],
        isPinned: partial.isPinned ?? false,
        isFavorite: partial.isFavorite ?? false,
        order: partial.order ?? snapshotRef.current.tasks.length,
        postponeCount: partial.postponeCount ?? 0,
        reminderMinutesBefore: partial.reminderMinutesBefore ?? defaultReminder,
        completedAt: partial.completedAt ?? null,
        createdAt: partial.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
      setSnapshot((prev) => ({ ...prev, tasks: [task, ...prev.tasks] }));
      try {
        await targetRepo.saveTask(task);
      } catch (err) {
        setSnapshot((prev) => ({
          ...prev,
          tasks: prev.tasks.filter((t) => t.id !== task.id),
        }));
        const msg = err instanceof Error ? err.message : 'Database save failed';
        pushToast(`Failed to save task: ${msg}`);
        throw err;
      }
      if (
        snapshotRef.current.preferences.googleCalendarSyncEnabled &&
        googleCalendarToken &&
        task.dueDate &&
        task.dueTime
      ) {
        const calToken = googleCalendarToken;
        void (async () => {
          try {
            const res = await upsertGoogleCalendarEventForTask(calToken, task);
            if (res.unauthorized) {
              saveGoogleCalendarToken(null);
              setGoogleCalendarToken(null);
              setGoogleCalendarUnauthorized(true);
              setGoogleCalendarForbidden(false);
              setGoogleCalendarError(res.error ?? 'Session expired. Please reconnect.');
            } else if (res.forbidden) {
              setGoogleCalendarUnauthorized(false);
              setGoogleCalendarForbidden(true);
              setGoogleCalendarError(
                res.error ?? 'Google Calendar API needs to be enabled in Google Cloud Console.'
              );
            } else if (res.ok) {
              await refreshGoogleCalendar();
            }
          } catch {
            // Isolated from Supabase task save
          }
        })();
      }
      return task;
    },
    [googleCalendarToken, pushToast, recordHistory, refreshGoogleCalendar, resolveActiveRepo]
  );

  const updateTask = useCallback(
    async (id: string, patch: Partial<Task>) => {
      const existing = snapshotRef.current.tasks.find((t) => t.id === id);
      if (!existing) return;
      const targetRepo = resolveActiveRepo();
      recordHistory();

      let postponeDelta = 0;
      if (patch.dueDate && existing.dueDate && patch.dueDate > existing.dueDate) {
        postponeDelta = 1;
      }

      const updated: Task = {
        ...existing,
        ...patch,
        postponeCount: patch.postponeCount ?? existing.postponeCount + postponeDelta,
        updatedAt: new Date().toISOString(),
      };
      setSnapshot((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === id ? updated : t)),
      }));
      if (targetRepo) {
        try {
          await targetRepo.saveTask(updated);
        } catch (err) {
          setSnapshot((prev) => ({
            ...prev,
            tasks: prev.tasks.map((t) => (t.id === id ? existing : t)),
          }));
          const msg = err instanceof Error ? err.message : 'Database update failed';
          pushToast(`Failed to save task changes: ${msg}`);
          throw err;
        }
      }
      if (
        snapshotRef.current.preferences.googleCalendarSyncEnabled &&
        googleCalendarToken &&
        (patch.title !== undefined ||
          patch.description !== undefined ||
          patch.estimatedMinutes !== undefined ||
          patch.dueDate !== undefined ||
          patch.dueTime !== undefined) &&
        updated.dueDate &&
        updated.dueTime
      ) {
        const calToken = googleCalendarToken;
        void (async () => {
          try {
            const res = await upsertGoogleCalendarEventForTask(calToken, updated);
            if (res.unauthorized) {
              saveGoogleCalendarToken(null);
              setGoogleCalendarToken(null);
              setGoogleCalendarUnauthorized(true);
              setGoogleCalendarForbidden(false);
              setGoogleCalendarError(res.error ?? 'Session expired. Please reconnect.');
            } else if (res.forbidden) {
              setGoogleCalendarUnauthorized(false);
              setGoogleCalendarForbidden(true);
              setGoogleCalendarError(
                res.error ?? 'Google Calendar API needs to be enabled in Google Cloud Console.'
              );
            } else if (res.ok) {
              await refreshGoogleCalendar();
            }
          } catch {
            // Isolated from Supabase task update
          }
        })();
      }
    },
    [googleCalendarToken, pushToast, recordHistory, refreshGoogleCalendar, resolveActiveRepo]
  );

  const toggleTaskDone = useCallback(
    async (id: string) => {
      const existing = snapshotRef.current.tasks.find((t) => t.id === id);
      if (!existing) return;
      const targetRepo = resolveActiveRepo();
      recordHistory();

      const nowIso = new Date().toISOString();
      const isCompleting = existing.status !== 'done';

      const updated: Task = {
        ...existing,
        status: isCompleting ? 'done' : 'todo',
        completedAt: isCompleting ? nowIso : null,
        updatedAt: nowIso,
      };

      const nextTasksToAdd: Task[] = [];
      if (isCompleting && existing.recurrence) {
        const anchor = existing.dueDate || toLocalDateKey();
        const nextDue = getNextOccurrence(anchor, existing.recurrence);
        if (nextDue) {
          nextTasksToAdd.push({
            ...existing,
            id: createId(),
            status: 'todo',
            dueDate: nextDue,
            completedAt: null,
            postponeCount: 0,
            subtasks: existing.subtasks.map((s) => ({ ...s, completed: false })),
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        }
      }

      const prevTasks = snapshotRef.current.tasks;
      setSnapshot((prev) => ({
        ...prev,
        tasks: [
          ...nextTasksToAdd,
          ...prev.tasks.map((t) => (t.id === id ? updated : t)),
        ],
      }));

      if (targetRepo) {
        try {
          await targetRepo.saveTask(updated);
          for (const nt of nextTasksToAdd) {
            await targetRepo.saveTask(nt);
          }
        } catch (err) {
          setSnapshot((prev) => ({ ...prev, tasks: prevTasks }));
          const msg = err instanceof Error ? err.message : 'Database save failed';
          pushToast(`Failed to update task: ${msg}`);
          return;
        }
      }

      if (isCompleting) {
        pushToast(
          nextTasksToAdd.length
            ? `Completed "${existing.title}" — next occurrence scheduled for ${nextTasksToAdd[0].dueDate}`
            : `Completed "${existing.title}"`,
          true
        );
      }
    },
    [pushToast, recordHistory, resolveActiveRepo]
  );

  const deleteTask = useCallback(
    async (id: string) => {
      const existing = snapshotRef.current.tasks.find((t) => t.id === id);
      if (!existing) return;
      const targetRepo = resolveActiveRepo();
      recordHistory();
      const prevTasks = snapshotRef.current.tasks;
      setSnapshot((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== id),
      }));
      if (selectedTaskId === id) setSelectedTaskId(null);
      setSelectedTaskIds((prev) => prev.filter((x) => x !== id));
      if (targetRepo) {
        try {
          await targetRepo.deleteTask(id);
        } catch (err) {
          setSnapshot((prev) => ({ ...prev, tasks: prevTasks }));
          const msg = err instanceof Error ? err.message : 'Database delete failed';
          pushToast(`Failed to delete task: ${msg}`);
          return;
        }
      }
      pushToast(`Deleted "${existing.title}"`, true);
    },
    [pushToast, recordHistory, resolveActiveRepo, selectedTaskId]
  );

  const reorderTasks = useCallback(
    async (updated: Task[]) => {
      recordHistory();
      const map = new Map(updated.map((t) => [t.id, t]));
      setSnapshot((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => map.get(t.id) ?? t),
      }));
      if (repo) await repo.saveTasksBatch(updated);
    },
    [recordHistory, repo]
  );

  const bulkUpdateTasks = useCallback(
    async (ids: string[], patch: Partial<Task>) => {
      if (!ids.length) return;
      recordHistory();
      const idSet = new Set(ids);
      const nowIso = new Date().toISOString();
      const changed: Task[] = [];

      setSnapshot((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (!idSet.has(t.id)) return t;
          const next: Task = {
            ...t,
            ...patch,
            completedAt:
              patch.status === 'done'
                ? nowIso
                : patch.status
                ? null
                : t.completedAt,
            updatedAt: nowIso,
          };
          changed.push(next);
          return next;
        }),
      }));

      if (repo) await repo.saveTasksBatch(changed);
      pushToast(`Updated ${ids.length} task(s)`, true);
    },
    [pushToast, recordHistory, repo]
  );

  const bulkDeleteTasks = useCallback(
    async (ids: string[]) => {
      if (!ids.length) return;
      recordHistory();
      const idSet = new Set(ids);
      setSnapshot((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => !idSet.has(t.id)),
      }));
      setSelectedTaskIds([]);
      if (repo) {
        for (const id of ids) await repo.deleteTask(id);
      }
      pushToast(`Deleted ${ids.length} task(s)`, true);
    },
    [pushToast, recordHistory, repo]
  );

  const createNote = useCallback(
    async (partial: Partial<Note> & { title: string }): Promise<Note> => {
      const targetRepo = resolveActiveRepo();
      const nowIso = new Date().toISOString();
      const note: Note = {
        id: partial.id ?? createId(),
        title: partial.title.trim() || 'Untitled Note',
        body: partial.body ?? '',
        color: partial.color ?? 'slate',
        tags: partial.tags ?? [],
        isPinned: Boolean(partial.isPinned),
        createdAt: partial.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
      upsertLocalNote(note, authUser?.id ?? null);
      setSnapshot((prev) => ({ ...prev, notes: [note, ...(prev.notes ?? [])] }));
      if (targetRepo?.saveNote) {
        try {
          await targetRepo.saveNote(note);
        } catch {
          // Graceful fallback: localStorage keeps the note safely
        }
      }
      return note;
    },
    [authUser?.id, resolveActiveRepo]
  );

  const updateNote = useCallback(
    async (id: string, patch: Partial<Note>): Promise<void> => {
      const targetRepo = resolveActiveRepo();
      const existing = (snapshotRef.current.notes ?? []).find((n) => n.id === id);
      if (!existing) return;
      const updated: Note = {
        ...existing,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      upsertLocalNote(updated, authUser?.id ?? null);
      setSnapshot((prev) => ({
        ...prev,
        notes: (prev.notes ?? []).map((n) => (n.id === id ? updated : n)),
      }));
      if (targetRepo?.saveNote) {
        try {
          await targetRepo.saveNote(updated);
        } catch {
          // Graceful fallback: localStorage keeps the note safely
        }
      }
    },
    [authUser?.id, resolveActiveRepo]
  );

  const togglePinNote = useCallback(
    async (id: string): Promise<void> => {
      const existing = (snapshotRef.current.notes ?? []).find((n) => n.id === id);
      if (!existing) return;
      await updateNote(id, { isPinned: !existing.isPinned });
    },
    [updateNote]
  );

  const deleteNote = useCallback(
    async (id: string): Promise<void> => {
      const targetRepo = resolveActiveRepo();
      deleteLocalNote(id, authUser?.id ?? null);
      setSnapshot((prev) => ({
        ...prev,
        notes: (prev.notes ?? []).filter((n) => n.id !== id),
      }));
      if (selectedNoteId === id) {
        setSelectedNoteId(null);
      }
      if (targetRepo?.deleteNote) {
        try {
          await targetRepo.deleteNote(id);
        } catch {
          // Graceful fallback
        }
      }
      pushToast('Note deleted');
    },
    [authUser?.id, pushToast, resolveActiveRepo, selectedNoteId]
  );

  const createProject = useCallback(
    async (partial: Partial<Project> & { name: string }) => {
      const proj: Project = {
        id: partial.id ?? createId(),
        name: partial.name.trim(),
        color: partial.color ?? '#4f46e5',
        icon: partial.icon ?? (partial.isFolder ? 'folder' : 'hash'),
        parentId: partial.parentId ?? null,
        isFolder: partial.isFolder ?? false,
        isFavorite: partial.isFavorite ?? false,
        viewMode: partial.viewMode ?? 'list',
        order: partial.order ?? snapshotRef.current.projects.length,
        createdAt: new Date().toISOString(),
      };
      setSnapshot((prev) => ({ ...prev, projects: [...prev.projects, proj] }));
      if (repo) await repo.saveProject(proj);
      return proj;
    },
    [repo]
  );

  const updateProject = useCallback(
    async (id: string, patch: Partial<Project>) => {
      const existing = snapshotRef.current.projects.find((p) => p.id === id);
      if (!existing) return;
      const updated = { ...existing, ...patch };
      setSnapshot((prev) => ({
        ...prev,
        projects: prev.projects.map((p) => (p.id === id ? updated : p)),
      }));
      if (repo) await repo.saveProject(updated);
    },
    [repo]
  );

  const deleteProject = useCallback(
    async (id: string) => {
      setSnapshot((prev) => ({
        ...prev,
        projects: prev.projects.filter((p) => p.id !== id),
        tasks: prev.tasks.map((t) => (t.projectId === id ? { ...t, projectId: 'inbox' } : t)),
      }));
      if (repo) await repo.deleteProject(id);
    },
    [repo]
  );

  const createSection = useCallback(
    async (projectId: string, name: string) => {
      const sec: Section = {
        id: createId(),
        projectId,
        name: name.trim(),
        order: snapshotRef.current.sections.filter((s) => s.projectId === projectId).length,
      };
      setSnapshot((prev) => ({ ...prev, sections: [...prev.sections, sec] }));
      if (repo) await repo.saveSection(sec);
      return sec;
    },
    [repo]
  );

  const deleteSection = useCallback(
    async (id: string) => {
      setSnapshot((prev) => ({
        ...prev,
        sections: prev.sections.filter((s) => s.id !== id),
        tasks: prev.tasks.map((t) => (t.sectionId === id ? { ...t, sectionId: null } : t)),
      }));
      if (repo) await repo.deleteSection(id);
    },
    [repo]
  );

  const createLabel = useCallback(
    async (name: string, color: string) => {
      const label: Label = { id: createId(), name: name.trim().toLowerCase(), color };
      setSnapshot((prev) => ({ ...prev, labels: [...prev.labels, label] }));
      if (repo) await repo.saveLabel(label);
      return label;
    },
    [repo]
  );

  const deleteLabel = useCallback(
    async (id: string) => {
      setSnapshot((prev) => ({ ...prev, labels: prev.labels.filter((l) => l.id !== id) }));
      if (repo) await repo.deleteLabel(id);
    },
    [repo]
  );

  const createSavedFilter = useCallback(
    async (filter: Omit<SavedFilter, 'id'>) => {
      const saved: SavedFilter = { id: createId(), ...filter };
      setSnapshot((prev) => ({ ...prev, savedFilters: [...prev.savedFilters, saved] }));
      if (repo) await repo.saveFilter(saved);
      return saved;
    },
    [repo]
  );

  const deleteSavedFilter = useCallback(
    async (id: string) => {
      setSnapshot((prev) => ({
        ...prev,
        savedFilters: prev.savedFilters.filter((f) => f.id !== id),
      }));
      if (repo) await repo.deleteFilter(id);
    },
    [repo]
  );

  const createTimeBlock = useCallback(
    async (block: Omit<TimeBlock, 'id' | 'createdAt'>) => {
      recordHistory();
      const created: TimeBlock = {
        id: createId(),
        ...block,
        createdAt: new Date().toISOString(),
      };
      setSnapshot((prev) => ({ ...prev, timeBlocks: [...prev.timeBlocks, created] }));
      if (repo) await repo.saveTimeBlock(created);
      return created;
    },
    [recordHistory, repo]
  );

  const updateTimeBlock = useCallback(
    async (id: string, patch: Partial<TimeBlock>) => {
      const existing = snapshotRef.current.timeBlocks.find((b) => b.id === id);
      if (!existing) return;
      const updated = { ...existing, ...patch };
      setSnapshot((prev) => ({
        ...prev,
        timeBlocks: prev.timeBlocks.map((b) => (b.id === id ? updated : b)),
      }));
      if (repo) await repo.saveTimeBlock(updated);
    },
    [repo]
  );

  const deleteTimeBlock = useCallback(
    async (id: string) => {
      recordHistory();
      setSnapshot((prev) => ({
        ...prev,
        timeBlocks: prev.timeBlocks.filter((b) => b.id !== id),
      }));
      if (repo) await repo.deleteTimeBlock(id);
    },
    [recordHistory, repo]
  );

  const applyTimeBlocksBatch = useCallback(
    async (blocks: Array<Omit<TimeBlock, 'id' | 'createdAt'>>) => {
      recordHistory();
      const nowIso = new Date().toISOString();
      const created: TimeBlock[] = blocks.map((b) => ({
        id: createId(),
        ...b,
        createdAt: nowIso,
      }));
      setSnapshot((prev) => ({ ...prev, timeBlocks: [...prev.timeBlocks, ...created] }));
      if (repo) await repo.saveTimeBlocksBatch(created);
      pushToast(`Scheduled ${created.length} time block(s)`, true);
    },
    [pushToast, recordHistory, repo]
  );

  const createHabit = useCallback(
    async (habit: Omit<Habit, 'id' | 'createdAt' | 'completions'>) => {
      const targetRepo = resolveActiveRepo();
      const created: Habit = {
        id: createId(),
        ...habit,
        completions: {},
        createdAt: new Date().toISOString(),
      };
      setSnapshot((prev) => ({ ...prev, habits: [...prev.habits, created] }));
      if (targetRepo) {
        try {
          await targetRepo.saveHabit(created);
        } catch (err) {
          setSnapshot((prev) => ({
            ...prev,
            habits: prev.habits.filter((h) => h.id !== created.id),
          }));
          const msg = err instanceof Error ? err.message : 'Database save failed';
          pushToast(`Failed to save habit: ${msg}`);
          throw err;
        }
      }
      return created;
    },
    [pushToast, resolveActiveRepo]
  );

  const toggleHabitDate = useCallback(
    async (id: string, dateKey: string) => {
      const existing = snapshotRef.current.habits.find((h) => h.id === id);
      if (!existing) return;
      const targetRepo = resolveActiveRepo();
      const nextCompletions = { ...existing.completions };
      if (nextCompletions[dateKey]) {
        delete nextCompletions[dateKey];
      } else {
        nextCompletions[dateKey] = true;
      }
      const updated = { ...existing, completions: nextCompletions };
      setSnapshot((prev) => ({
        ...prev,
        habits: prev.habits.map((h) => (h.id === id ? updated : h)),
      }));
      if (targetRepo) {
        try {
          await targetRepo.saveHabit(updated);
        } catch (err) {
          setSnapshot((prev) => ({
            ...prev,
            habits: prev.habits.map((h) => (h.id === id ? existing : h)),
          }));
          const msg = err instanceof Error ? err.message : 'Database save failed';
          pushToast(`Failed to update habit: ${msg}`);
        }
      }
    },
    [pushToast, resolveActiveRepo]
  );

  const deleteHabit = useCallback(
    async (id: string) => {
      const targetRepo = resolveActiveRepo();
      const prevHabits = snapshotRef.current.habits;
      setSnapshot((prev) => ({ ...prev, habits: prev.habits.filter((h) => h.id !== id) }));
      if (targetRepo) {
        try {
          await targetRepo.deleteHabit(id);
        } catch (err) {
          setSnapshot((prev) => ({ ...prev, habits: prevHabits }));
          const msg = err instanceof Error ? err.message : 'Database delete failed';
          pushToast(`Failed to delete habit: ${msg}`);
        }
      }
    },
    [pushToast, resolveActiveRepo]
  );

  const createGoal = useCallback(
    async (goal: Omit<Goal, 'id' | 'createdAt'>) => {
      const created: Goal = {
        id: createId(),
        ...goal,
        createdAt: new Date().toISOString(),
      };
      setSnapshot((prev) => ({ ...prev, goals: [...prev.goals, created] }));
      if (repo) await repo.saveGoal(created);
      return created;
    },
    [repo]
  );

  const updateGoal = useCallback(
    async (id: string, patch: Partial<Goal>) => {
      const existing = snapshotRef.current.goals.find((g) => g.id === id);
      if (!existing) return;
      const updated = { ...existing, ...patch };
      setSnapshot((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => (g.id === id ? updated : g)),
      }));
      if (repo) await repo.saveGoal(updated);
    },
    [repo]
  );

  const deleteGoal = useCallback(
    async (id: string) => {
      setSnapshot((prev) => ({ ...prev, goals: prev.goals.filter((g) => g.id !== id) }));
      if (repo) await repo.deleteGoal(id);
    },
    [repo]
  );

  const recordFocusSession = useCallback(
    async (session: Omit<FocusSession, 'id'>) => {
      const created: FocusSession = { id: createId(), ...session };
      setSnapshot((prev) => ({ ...prev, focusSessions: [...prev.focusSessions, created] }));
      if (repo) await repo.saveFocusSession(created);
    },
    [repo]
  );

  const addNotification = useCallback(
    async (notif: Omit<AppNotification, 'id' | 'createdAt' | 'read'>) => {
      const created: AppNotification = {
        id: createId(),
        ...notif,
        read: false,
        createdAt: new Date().toISOString(),
      };
      setSnapshot((prev) => ({ ...prev, notifications: [created, ...prev.notifications] }));
      if (repo) await repo.saveNotification(created);
    },
    [repo]
  );

  const markAllNotificationsRead = useCallback(async () => {
    setSnapshot((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
    if (repo) await repo.markAllNotificationsRead();
  }, [repo]);

  const deleteNotification = useCallback(
    async (id: string) => {
      setSnapshot((prev) => ({
        ...prev,
        notifications: prev.notifications.filter((n) => n.id !== id),
      }));
      if (repo) await repo.deleteNotification(id);
    },
    [repo]
  );

  const applyProposedAction = useCallback(
    async (action: ProposedTaskAction) => {
      const p = action.payload;
      switch (action.type) {
        case 'create_task': {
          await createTask({
            title: String(p.title || 'New AI Task'),
            priority: ([1, 2, 3, 4].includes(Number(p.priority)) ? Number(p.priority) : 3) as Priority,
            dueDate: (p.dueDate as string | null) ?? null,
            dueTime: (p.dueTime as string | null) ?? null,
            tags: Array.isArray(p.tags) ? (p.tags as string[]) : [],
            estimatedMinutes: Number(p.estimatedMinutes) || 30,
            energyLevel: (p.energyLevel as Task['energyLevel']) || 'medium',
          });
          pushToast(`AI created task "${String(p.title)}"`, true);
          break;
        }
        case 'complete_task': {
          if (typeof p.taskId === 'string') {
            await toggleTaskDone(p.taskId);
          }
          break;
        }
        case 'reschedule_task': {
          if (typeof p.taskId === 'string') {
            await updateTask(p.taskId, {
              dueDate: (p.dueDate as string | null) ?? toLocalDateKey(),
              dueTime: (p.dueTime as string | null) ?? null,
            });
            pushToast('Rescheduled task', true);
          }
          break;
        }
        case 'update_priority': {
          if (typeof p.taskId === 'string') {
            await updateTask(p.taskId, {
              priority: ([1, 2, 3, 4].includes(Number(p.priority)) ? Number(p.priority) : 2) as Priority,
            });
            pushToast('Updated priority', true);
          }
          break;
        }
        case 'add_subtasks': {
          if (typeof p.taskId === 'string' && Array.isArray(p.subtasks)) {
            const existing = snapshotRef.current.tasks.find((t) => t.id === p.taskId);
            if (existing) {
              const newSubs = (p.subtasks as string[]).map((title, idx) => ({
                id: createId(),
                title,
                completed: false,
                order: existing.subtasks.length + idx,
              }));
              await updateTask(existing.id, { subtasks: [...existing.subtasks, ...newSubs] });
              pushToast(`Added ${newSubs.length} subtasks`, true);
            }
          }
          break;
        }
      }
    },
    [createTask, pushToast, toggleTaskDone, updateTask]
  );

  const undo = useCallback(async () => {
    const prev = undoStack.current.pop();
    if (!prev) return;
    const cur = snapshotRef.current;
    redoStack.current.push({
      tasks: structuredClone(cur.tasks),
      projects: structuredClone(cur.projects),
      timeBlocks: structuredClone(cur.timeBlocks),
    });
    setSnapshot((s) => ({
      ...s,
      tasks: prev.tasks,
      projects: prev.projects,
      timeBlocks: prev.timeBlocks,
    }));
    setHistoryVersion((v) => v + 1);
    if (repo) {
      await repo.saveTasksBatch(prev.tasks);
      await repo.saveTimeBlocksBatch(prev.timeBlocks);
    }
    pushToast('Undid last change');
  }, [pushToast, repo]);

  const redo = useCallback(async () => {
    const next = redoStack.current.pop();
    if (!next) return;
    const cur = snapshotRef.current;
    undoStack.current.push({
      tasks: structuredClone(cur.tasks),
      projects: structuredClone(cur.projects),
      timeBlocks: structuredClone(cur.timeBlocks),
    });
    setSnapshot((s) => ({
      ...s,
      tasks: next.tasks,
      projects: next.projects,
      timeBlocks: next.timeBlocks,
    }));
    setHistoryVersion((v) => v + 1);
    if (repo) {
      await repo.saveTasksBatch(next.tasks);
      await repo.saveTimeBlocksBatch(next.timeBlocks);
    }
    pushToast('Redid change');
  }, [pushToast, repo]);

  const loadSampleData = useCallback(async () => {
    if (!repo) return;
    const seed = createSeedWorkspace(true);
    const bundle: ExportBundle = {
      version: 1,
      exportedAt: new Date().toISOString(),
      app: 'cadence',
      data: seed,
    };
    const next = await repo.importWorkspace(bundle, 'merge');
    await repo.savePreferences({ ...snapshotRef.current.preferences, onboardingCompleted: true });
    setSnapshot({
      ...next,
      preferences: { ...snapshotRef.current.preferences, onboardingCompleted: true },
    });
    pushToast('Sample workspace loaded!');
  }, [pushToast, repo]);

  const completeOnboarding = useCallback(
    async (withSampleData: boolean) => {
      if (withSampleData) {
        await loadSampleData();
      } else {
        await updatePreferences({ onboardingCompleted: true });
      }
    },
    [loadSampleData, updatePreferences]
  );

  const exportWorkspace = useCallback(async (): Promise<ExportBundle> => {
    if (!repo) {
      return {
        version: 1,
        exportedAt: new Date().toISOString(),
        app: 'cadence',
        data: snapshotRef.current,
      };
    }
    return repo.exportWorkspace();
  }, [repo]);

  const importWorkspace = useCallback(
    async (bundle: ExportBundle, mode: 'replace' | 'merge') => {
      if (!repo) return;
      const next = await repo.importWorkspace(bundle, mode);
      setSnapshot(next);
      pushToast(`Workspace imported (${mode})`);
    },
    [pushToast, repo]
  );

  const resetWorkspace = useCallback(async () => {
    if (!repo) return;
    await repo.clearWorkspace();
    const fresh = createEmptyWorkspace();
    fresh.preferences = { ...getDefaultPreferences(), onboardingCompleted: true };
    await repo.savePreferences(fresh.preferences);
    setSnapshot(fresh);
    pushToast('Workspace cleared');
  }, [pushToast, repo]);

  const toggleTaskSelection = useCallback((id: string) => {
    setSelectedTaskIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }, []);

  const clearTaskSelection = useCallback(() => setSelectedTaskIds([]), []);
  const selectAllTasks = useCallback((ids: string[]) => setSelectedTaskIds(ids), []);

  const value = useMemo<AppContextValue>(
    () => ({
      loading,
      isAuthenticating,
      repo,
      authUser,
      isCloudEnabled: isSupabaseConfigured,
      passwordRecoveryMode,
      snapshot,
      aiSettings,
      activeNav,
      inboxViewMode,
      selectedTaskId,
      selectedTaskIds,
      taskCreatorOpen,
      noteCreatorOpen,
      selectedNoteId,
      searchQuery,
      toasts,
      notificationPromptOpen,
      googleCalendarToken,
      googleEvents,
      googleCalendarUnauthorized,
      googleCalendarForbidden,
      googleCalendarError,
      canUndo: undoStack.current.length > 0 && historyVersion >= 0,
      canRedo: redoStack.current.length > 0 && historyVersion >= 0,

      setActiveNav,
      setInboxViewMode,
      setSelectedTaskId,
      setTaskCreatorOpen,
      setNoteCreatorOpen,
      setSelectedNoteId,
      setSearchQuery,
      setNotificationPromptOpen,
      toggleTaskSelection,
      clearTaskSelection,
      selectAllTasks,

      updateAISettings,
      updatePreferences,
      saveUserProfile,
      refreshGoogleCalendar,
      disconnectGoogleCalendar,
      signOut,
      deleteUserAccount,
      clearPasswordRecovery,

      createTask,
      updateTask,
      toggleTaskDone,
      deleteTask,
      reorderTasks,
      bulkUpdateTasks,
      bulkDeleteTasks,

      createNote,
      updateNote,
      togglePinNote,
      deleteNote,

      createProject,
      updateProject,
      deleteProject,

      createSection,
      deleteSection,

      createLabel,
      deleteLabel,

      createSavedFilter,
      deleteSavedFilter,

      createTimeBlock,
      updateTimeBlock,
      deleteTimeBlock,
      applyTimeBlocksBatch,

      createHabit,
      toggleHabitDate,
      deleteHabit,

      createGoal,
      updateGoal,
      deleteGoal,

      recordFocusSession,
      addNotification,
      markAllNotificationsRead,
      deleteNotification,

      applyProposedAction,

      undo,
      redo,
      pushToast,
      dismissToast,

      loadSampleData,
      completeOnboarding,
      exportWorkspace,
      importWorkspace,
      resetWorkspace,
    }),
    [
      loading,
      isAuthenticating,
      repo,
      authUser,
      passwordRecoveryMode,
      snapshot,
      aiSettings,
      activeNav,
      inboxViewMode,
      selectedTaskId,
      selectedTaskIds,
      taskCreatorOpen,
      noteCreatorOpen,
      selectedNoteId,
      searchQuery,
      toasts,
      notificationPromptOpen,
      googleCalendarToken,
      googleEvents,
      googleCalendarUnauthorized,
      googleCalendarForbidden,
      googleCalendarError,
      historyVersion,
      setActiveNav,
      toggleTaskSelection,
      clearTaskSelection,
      selectAllTasks,
      updateAISettings,
      updatePreferences,
      saveUserProfile,
      refreshGoogleCalendar,
      disconnectGoogleCalendar,
      signOut,
      deleteUserAccount,
      clearPasswordRecovery,
      createTask,
      updateTask,
      toggleTaskDone,
      deleteTask,
      reorderTasks,
      bulkUpdateTasks,
      bulkDeleteTasks,
      createNote,
      updateNote,
      togglePinNote,
      deleteNote,
      createProject,
      updateProject,
      deleteProject,
      createSection,
      deleteSection,
      createLabel,
      deleteLabel,
      createSavedFilter,
      deleteSavedFilter,
      createTimeBlock,
      updateTimeBlock,
      deleteTimeBlock,
      applyTimeBlocksBatch,
      createHabit,
      toggleHabitDate,
      deleteHabit,
      createGoal,
      updateGoal,
      deleteGoal,
      recordFocusSession,
      addNotification,
      markAllNotificationsRead,
      deleteNotification,
      applyProposedAction,
      undo,
      redo,
      pushToast,
      dismissToast,
      loadSampleData,
      completeOnboarding,
      exportWorkspace,
      importWorkspace,
      resetWorkspace,
    ]
  );

  const providerTree = (
    <AppContext.Provider value={value}>
      <ThemeSyncBridge preferences={snapshot.preferences} active={Boolean(repo)} />
      {children}
    </AppContext.Provider>
  );

  return outerTheme ? providerTree : <ThemeProvider>{providerTree}</ThemeProvider>;
};

export function useAppStore(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppStore must be used inside AppProvider');
  return ctx;
}
