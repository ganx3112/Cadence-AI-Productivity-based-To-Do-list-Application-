import React, { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  ArrowLeft,
  Bell,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  Download,
  Flame,
  Info,
  Loader2,
  LogOut,
  Navigation,
  Palette,
  PlusSquare,
  RefreshCw,
  Sliders,
  Sparkles,
  Smartphone,
  Trash2,
  Type,
  Upload,
  User,
} from 'lucide-react';
import { ATTACHMENT_LIMITS } from '../../repositories/IDataRepository';
import { APP_ICON_VARIANTS } from '../../services/appIcon';
import {
  ensureNativeNotificationChannel,
  getNativeNotificationPermissionState,
  playGentleChime,
  requestNotificationPermission,
  triggerBrowserNotification,
} from '../../services/notifications';
import {
  checkForOtaUpdate,
  DEFAULT_APP_VERSION,
  dispatchOtaUpdateAvailable,
  getCurrentInstalledVersion,
} from '../../services/otaUpdater';
import { useAppStore } from '../../store/useAppStore';
import type {
  AppIconId,
  BackgroundStyle,
  ColorThemeId,
  FontSizeMode,
  Priority,
  ThemeMode,
  UserGender,
  UserRole,
} from '../../types/domain';
import { csvToTasks, tasksToCsv, validateExportBundle } from '../../utils/csvExport';
import { GoogleCalendarConnectCard } from '../calendar/GoogleCalendarConnectCard';
import { CadenceMark } from '../common/CadenceLogo';
import { Modal } from '../common/Modal';
import { ROLE_OPTIONS, RoutineEditorFields } from '../onboarding/RoutineEditorFields';
import { getDefaultRoutineForRole } from '../../data/seedData';

type SettingsPage =
  | 'root'
  | 'account'
  | 'general'
  | 'calendar'
  | 'theme'
  | 'app_icon'
  | 'text_size'
  | 'navbar'
  | 'quick_add'
  | 'productivity'
  | 'reminders'
  | 'notifications'
  | 'backup'
  | 'about'
  | 'whats_new';

const COLOR_THEMES: Array<{ id: ColorThemeId; label: string; swatch: string }> = [
  { id: 'indigo', label: 'Slate Indigo', swatch: '#4f46e5' },
  { id: 'sage', label: 'Forest Sage', swatch: '#0f766e' },
  { id: 'terracotta', label: 'Warm Terracotta', swatch: '#c2410c' },
  { id: 'ocean', label: 'Midnight Ocean', swatch: '#0284c7' },
  { id: 'rose', label: 'Rose Quartz', swatch: '#be185d' },
  { id: 'amber', label: 'Amber Dusk', swatch: '#b45309' },
  { id: 'custom', label: 'Custom Color', swatch: '#7c3aed' },
];

export const SettingsView: React.FC = () => {
  const {
    snapshot,
    authUser,
    repo,
    updatePreferences,
    saveUserProfile,
    setNotificationPromptOpen,
    exportWorkspace,
    importWorkspace,
    createTask,
    loadSampleData,
    resetWorkspace,
    signOut,
    deleteUserAccount,
    pushToast,
  } = useAppStore();

  const prefs = snapshot.preferences;
  const profile = prefs.profile;

  const [page, setPage] = useState<SettingsPage>('root');
  const [attachBytes, setAttachBytes] = useState(0);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [installedVersion, setInstalledVersion] = useState<string>(
    (import.meta.env.VITE_APP_VERSION ?? '').trim() || DEFAULT_APP_VERSION
  );
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateCheckStatus, setUpdateCheckStatus] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  // Account editor draft state
  const [editName, setEditName] = useState(profile.name);
  const [editGender, setEditGender] = useState<UserGender | null>(profile.gender);
  const [editRole, setEditRole] = useState<UserRole>(profile.role ?? 'ceo_employee');
  const [editRoutine, setEditRoutine] = useState(profile.routine);
  const [editAvatarColor, setEditAvatarColor] = useState(profile.avatarColor || '#4f46e5');
  const [savingAccount, setSavingAccount] = useState(false);

  const jsonInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (repo) {
      void repo.getTotalAttachmentBytes().then(setAttachBytes);
    }
  }, [repo, snapshot.tasks]);

  useEffect(() => {
    let cancelled = false;
    void getCurrentInstalledVersion().then((ver) => {
      if (!cancelled) setInstalledVersion(ver);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCheckForUpdates = async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    setUpdateCheckStatus(null);
    try {
      const result = await checkForOtaUpdate();
      setInstalledVersion(result.currentVersion);
      if (result.status === 'update-available') {
        setUpdateCheckStatus({
          kind: 'success',
          text: `Update available: v${result.remoteVersion}`,
        });
        dispatchOtaUpdateAvailable({
          currentVersion: result.currentVersion,
          remoteVersion: result.remoteVersion,
          url: result.url,
        });
      } else if (result.status === 'up-to-date') {
        const msg = `You're on the latest version (v${result.currentVersion}).`;
        setUpdateCheckStatus({ kind: 'success', text: msg });
        pushToast(msg);
      } else {
        setUpdateCheckStatus({ kind: 'error', text: result.errorMessage });
        pushToast(result.errorMessage);
      }
    } finally {
      setCheckingUpdate(false);
    }
  };

  useEffect(() => {
    if (page === 'account') {
      setEditName(profile.name);
      setEditGender(profile.gender);
      setEditRole(profile.role ?? 'ceo_employee');
      setEditRoutine(profile.routine);
      setEditAvatarColor(profile.avatarColor || '#4f46e5');
    }
  }, [page, profile]);

  const handleToggleNotifications = async () => {
    if (!prefs.notificationsEnabled) {
      if (Capacitor.isNativePlatform()) {
        const permState = await getNativeNotificationPermissionState();
        if (permState === 'granted') {
          await ensureNativeNotificationChannel();
          await updatePreferences({ notificationsEnabled: true });
          pushToast('Notifications enabled');
        } else {
          setNotificationPromptOpen(true);
        }
        return;
      }

      const perm = await requestNotificationPermission();
      if (perm === 'granted') {
        await updatePreferences({ notificationsEnabled: true });
        pushToast('Browser notifications enabled');
      } else if (perm === 'unsupported') {
        await updatePreferences({ notificationsEnabled: true });
        pushToast('In-app reminders enabled');
      } else {
        pushToast('Notification permission was denied');
      }
    } else {
      await updatePreferences({ notificationsEnabled: false });
    }
  };

  const handleTestNotification = async () => {
    await triggerBrowserNotification(
      'Cadence Test Notification',
      'Notifications are working cleanly on your device.'
    );
    playGentleChime();
    pushToast('Sent test notification');
  };

  const handleSaveAccount = async () => {
    setSavingAccount(true);
    try {
      await saveUserProfile({
        ...profile,
        name: editName.trim() || profile.name,
        gender: editGender,
        role: editRole,
        routine: editRoutine,
        avatarColor: editAvatarColor,
        onboardingCompleted: true,
      });
      pushToast('Account & routine saved');
    } finally {
      setSavingAccount(false);
    }
  };

  const handleExportJson = async () => {
    const bundle = await exportWorkspace();
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cadence-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Exported JSON workspace backup');
  };

  const handleExportCsv = () => {
    const projectMap: Record<string, string> = {};
    for (const p of snapshot.projects) projectMap[p.id] = p.name;
    const csv = tasksToCsv(snapshot.tasks, projectMap);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cadence-tasks-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Exported tasks CSV');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!validateExportBundle(parsed)) {
        pushToast('Invalid Cadence backup file.');
        return;
      }
      await importWorkspace(parsed, 'merge');
    } catch {
      pushToast('Failed to read JSON backup.');
    }
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const tasks = csvToTasks(await file.text());
    for (const t of tasks) {
      await createTask(t);
    }
    pushToast(`Imported ${tasks.length} task(s) from CSV`);
  };

  const SubPageHeader: React.FC<{ title: string; subtitle?: string }> = ({ title, subtitle }) => (
    <div className="flex items-center gap-3 pb-2">
      <button
        type="button"
        onClick={() => setPage('root')}
        aria-label="Back to Settings"
        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
      >
        <ArrowLeft className="h-4 w-4" />
      </button>
      <div>
        <h1 className="text-[21px] font-bold tracking-tight text-[var(--text-primary)]">{title}</h1>
        {subtitle && <p className="text-sm text-[var(--text-muted)]">{subtitle}</p>}
      </div>
    </div>
  );

  const SettingsRow: React.FC<{
    icon: React.ReactNode;
    label: string;
    value?: string;
    onClick: () => void;
  }> = ({ icon, label, value, onClick }) => (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[var(--bg-elevated)]/60"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="shrink-0 text-[var(--text-secondary)]">{icon}</span>
        <span className="truncate text-[16px] font-medium text-[var(--text-primary)]">{label}</span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {value && <span className="text-sm text-[var(--text-muted)]">{value}</span>}
        <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
      </div>
    </button>
  );

  if (page === 'account') {
    const initials = (editName.trim() || authUser?.email || 'C')
      .split(/\s+/)
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    return (
      <div className="mx-auto max-w-2xl space-y-5 pb-10">
        <SubPageHeader title="Account" subtitle="Profile, role & daily routine" />

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex items-center gap-4">
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt="Account avatar"
                className="h-16 w-16 rounded-full object-cover border-2 border-[var(--accent)]"
              />
            ) : (
              <div
                style={{ backgroundColor: editAvatarColor }}
                className="flex h-16 w-16 items-center justify-center rounded-full text-xl font-bold text-white"
              >
                {initials}
              </div>
            )}
            <div className="min-w-0">
              <div className="text-[16px] font-semibold text-[var(--text-primary)] truncate">
                {editName || 'Cadence User'}
              </div>
              <div className="text-sm text-[var(--text-muted)] truncate">
                {authUser?.email || 'Local offline account'}
              </div>
            </div>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">Full Name</span>
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-[16px] text-[var(--text-primary)]"
            />
          </label>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[var(--text-secondary)]">Gender</span>
            <div className="grid grid-cols-2 gap-2">
              {([
                { id: 'male', label: 'Male' },
                { id: 'female', label: 'Female' },
              ] as const).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setEditGender(g.id)}
                  className={`rounded-xl border py-2 text-sm font-semibold ${
                    editGender === g.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-[var(--text-secondary)]'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[var(--text-secondary)]">Role</span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {ROLE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setEditRole(opt.id);
                    setEditRoutine(getDefaultRoutineForRole(opt.id));
                  }}
                  className={`rounded-xl border p-3 text-left text-sm font-semibold ${
                    editRole === opt.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-[var(--text-secondary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <RoutineEditorFields role={editRole} routine={editRoutine} onChange={setEditRoutine} />

          <button
            type="button"
            disabled={savingAccount}
            onClick={() => void handleSaveAccount()}
            className="w-full rounded-xl bg-[var(--accent)] py-3 text-[15px] font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-55"
          >
            {savingAccount ? 'Saving...' : 'Save Account & Routine'}
          </button>
        </div>

        {/* Danger Zone: Delete Account */}
        <div className="rounded-2xl border border-red-500/30 bg-red-500/5 p-5 space-y-3">
          <div className="text-base font-bold text-red-600 dark:text-red-400">Danger Zone</div>
          <p className="text-sm text-[var(--text-muted)]">
            Permanently remove your workspace tasks, routine, and profile data from this device and cloud sync.
          </p>
          <button
            type="button"
            onClick={() => setDeleteConfirmOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-2.5 text-sm font-semibold text-red-600 dark:text-red-300 hover:bg-red-500/25"
          >
            <Trash2 className="h-4 w-4" />
            Delete account
          </button>
        </div>

        <Modal
          open={deleteConfirmOpen}
          onClose={() => setDeleteConfirmOpen(false)}
          title="Delete account?"
          subtitle="This action clears all your tasks, habits, and routine settings."
          maxWidth="max-w-md"
        >
          <div className="space-y-4 text-sm">
            <p className="text-[var(--text-secondary)]">
              Are you sure you want to permanently delete your account data? This cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(false)}
                className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmOpen(false);
                  void deleteUserAccount();
                }}
                className="rounded-xl bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700"
              >
                Yes, Delete Account
              </button>
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  if (page === 'general') {
    return (
      <div className="mx-auto max-w-2xl space-y-5 pb-10">
        <SubPageHeader title="General" subtitle="Week start, clock format & landing tab" />
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4 text-sm">
          <label className="block space-y-1.5">
            <span className="font-semibold text-[var(--text-secondary)]">Start of week</span>
            <select
              value={prefs.startOfWeek}
              onChange={(e) =>
                void updatePreferences({ startOfWeek: Number(e.target.value) as 0 | 1 })
              }
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5"
            >
              <option value={1}>Monday</option>
              <option value={0}>Sunday</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="font-semibold text-[var(--text-secondary)]">Time format</span>
            <select
              value={prefs.timeFormat}
              onChange={(e) =>
                void updatePreferences({ timeFormat: e.target.value as '12h' | '24h' })
              }
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5"
            >
              <option value="12h">12-hour (AM / PM)</option>
              <option value="24h">24-hour</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="font-semibold text-[var(--text-secondary)]">Default home view</span>
            <select
              value={prefs.defaultHomeView}
              onChange={(e) =>
                void updatePreferences({
                  defaultHomeView: e.target.value as typeof prefs.defaultHomeView,
                })
              }
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5"
            >
              <option value="inbox">Inbox</option>
              <option value="calendar">Calendar</option>
              <option value="ai">AI Coach</option>
              <option value="habits">Habits</option>
              <option value="focus">Focus</option>
            </select>
          </label>
        </div>
      </div>
    );
  }

  if (page === 'calendar') {
    return (
      <div className="mx-auto max-w-2xl space-y-5 pb-10">
        <SubPageHeader title="Calendar" subtitle="Google Calendar connection & task sync" />
        <GoogleCalendarConnectCard />
      </div>
    );
  }

  if (page === 'theme') {
    return (
      <div className="mx-auto max-w-2xl space-y-5 pb-10">
        <SubPageHeader title="Theme" subtitle="Color mode, accent palette & background" />
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5 text-sm">
          <label className="block space-y-1.5">
            <span className="font-semibold text-[var(--text-secondary)]">Appearance Mode</span>
            <select
              value={prefs.themeMode}
              onChange={(e) => void updatePreferences({ themeMode: e.target.value as ThemeMode })}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5"
            >
              <option value="system">System Default</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>

          <div className="space-y-2">
            <span className="block font-semibold text-[var(--text-secondary)]">Accent Color</span>
            <div className="flex flex-wrap items-center gap-2">
              {COLOR_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => void updatePreferences({ colorTheme: t.id })}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 font-medium transition ${
                    prefs.colorTheme === t.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50'
                  }`}
                >
                  <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: t.swatch }} />
                  {t.label}
                </button>
              ))}
              {prefs.colorTheme === 'custom' && (
                <input
                  type="color"
                  value={prefs.customAccent}
                  onChange={(e) => void updatePreferences({ customAccent: e.target.value })}
                  aria-label="Pick custom accent color"
                  className="h-9 w-12 cursor-pointer rounded-lg border border-[var(--border-subtle)]"
                />
              )}
            </div>
          </div>

          <label className="block space-y-1.5">
            <span className="font-semibold text-[var(--text-secondary)]">Canvas Background</span>
            <select
              value={prefs.backgroundStyle}
              onChange={(e) =>
                void updatePreferences({ backgroundStyle: e.target.value as BackgroundStyle })
              }
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5"
            >
              <option value="clean">Clean Solid</option>
              <option value="mesh">Soft Accent Mesh</option>
              <option value="dots">Subtle Dot Matrix</option>
              <option value="grid">Planner Grid</option>
            </select>
          </label>
        </div>
      </div>
    );
  }

  if (page === 'app_icon') {
    return (
      <div className="mx-auto max-w-2xl space-y-5 pb-10">
        <SubPageHeader
          title="App Icon"
          subtitle="Choose your Cadence icon color across the app and Android launcher"
        />
        <div className="grid grid-cols-2 gap-4">
          {APP_ICON_VARIANTS.map((variant) => {
            const active = prefs.appIcon === variant.id;
            return (
              <button
                key={variant.id}
                type="button"
                onClick={() => {
                  void updatePreferences({ appIcon: variant.id as AppIconId });
                  pushToast(`App icon set to ${variant.label}`);
                }}
                className={`flex flex-col items-center gap-3 rounded-2xl border p-5 transition ${
                  active
                    ? 'border-[var(--accent)] ring-2 ring-[var(--accent)] bg-[var(--accent-soft)]/35'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div
                  style={{ backgroundColor: variant.bgHex }}
                  className="flex h-16 w-16 items-center justify-center rounded-2xl shadow-md"
                >
                  <CadenceMark
                    className="h-10 w-10"
                    primaryColor={variant.barHex}
                    accentColor={variant.accentHex}
                  />
                </div>
                <span className="text-[15px] font-semibold text-[var(--text-primary)]">
                  {variant.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (page === 'text_size') {
    return (
      <div className="mx-auto max-w-2xl space-y-5 pb-10">
        <SubPageHeader title="Text Size" subtitle="Adjust global readability across Cadence" />
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5">
          {([
            { id: 'sm', label: 'Normal', preview: 'Crisp everyday reading (14.5px base)' },
            { id: 'md', label: 'Large', preview: 'Comfortable default mobile sizing (16px base)' },
            { id: 'lg', label: 'Extra Large', preview: 'Maximum legibility (18px base)' },
          ] as Array<{ id: FontSizeMode; label: string; preview: string }>).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => void updatePreferences({ fontSize: opt.id })}
              className={`flex w-full items-center justify-between rounded-xl border px-4 py-3.5 text-left transition ${
                prefs.fontSize === opt.id
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40'
              }`}
            >
              <div>
                <div className="text-[16px] font-semibold text-[var(--text-primary)]">{opt.label}</div>
                <div className="text-xs text-[var(--text-muted)]">{opt.preview}</div>
              </div>
              {prefs.fontSize === opt.id && <Check className="h-5 w-5 text-[var(--accent)]" />}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (page === 'navbar') {
    return (
      <div className="mx-auto max-w-2xl space-y-5 pb-10">
        <SubPageHeader title="Navigation bar" subtitle="Customize bottom bar labels & motion" />
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4 text-sm">
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-[var(--text-primary)]">Show tab labels</div>
              <div className="text-xs text-[var(--text-muted)]">
                Display Inbox, Calendar, AI, Habits &amp; Focus labels below icons
              </div>
            </div>
            <input
              type="checkbox"
              checked={prefs.showNavLabels}
              onChange={(e) => void updatePreferences({ showNavLabels: e.target.checked })}
              className="h-5 w-5 accent-[var(--accent)]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-3 pt-3 border-t border-[var(--border-subtle)]">
            <div>
              <div className="font-semibold text-[var(--text-primary)]">Reduce animations</div>
              <div className="text-xs text-[var(--text-muted)]">
                Minimize page &amp; modal motion transitions
              </div>
            </div>
            <input
              type="checkbox"
              checked={prefs.reducedMotion}
              onChange={(e) => void updatePreferences({ reducedMotion: e.target.checked })}
              className="h-5 w-5 accent-[var(--accent)]"
            />
          </label>
        </div>
      </div>
    );
  }

  if (page === 'quick_add') {
    return (
      <div className="mx-auto max-w-2xl space-y-5 pb-10">
        <SubPageHeader title="Quick Add" subtitle="Defaults for the + Task Creator sheet" />
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4 text-sm">
          <label className="block space-y-1.5">
            <span className="font-semibold text-[var(--text-secondary)]">Default due date</span>
            <select
              value={prefs.quickAdd.defaultDueDate}
              onChange={(e) =>
                void updatePreferences({
                  quickAdd: {
                    ...prefs.quickAdd,
                    defaultDueDate: e.target.value as 'none' | 'today' | 'tomorrow',
                  },
                })
              }
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5"
            >
              <option value="none">No Date</option>
              <option value="today">Today</option>
              <option value="tomorrow">Tomorrow</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="font-semibold text-[var(--text-secondary)]">Default priority</span>
            <select
              value={prefs.quickAdd.defaultPriority}
              onChange={(e) =>
                void updatePreferences({
                  quickAdd: {
                    ...prefs.quickAdd,
                    defaultPriority: Number(e.target.value) as Priority,
                  },
                })
              }
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5"
            >
              <option value={1}>P1 (Urgent)</option>
              <option value={2}>P2 (High)</option>
              <option value={3}>P3 (Medium)</option>
              <option value={4}>P4 (Normal)</option>
            </select>
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-3 pt-2">
            <div>
              <div className="font-semibold text-[var(--text-primary)]">Auto-detect dates in title</div>
              <div className="text-xs text-[var(--text-muted)]">
                Automatically parse phrases like &quot;tomorrow 6pm&quot; when adding tasks
              </div>
            </div>
            <input
              type="checkbox"
              checked={prefs.quickAdd.autoDetectDates}
              onChange={(e) =>
                void updatePreferences({
                  quickAdd: { ...prefs.quickAdd, autoDetectDates: e.target.checked },
                })
              }
              className="h-5 w-5 accent-[var(--accent)]"
            />
          </label>
        </div>
      </div>
    );
  }

  if (page === 'productivity') {
    return (
      <div className="mx-auto max-w-2xl space-y-5 pb-10">
        <SubPageHeader title="Productivity" subtitle="Daily goals & peak energy window" />
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4 text-sm">
          <label className="block space-y-1.5">
            <span className="font-semibold text-[var(--text-secondary)]">Daily task goal</span>
            <input
              type="number"
              min={1}
              max={30}
              value={prefs.dailyTaskGoal}
              onChange={(e) =>
                void updatePreferences({ dailyTaskGoal: Math.max(1, Number(e.target.value) || 5) })
              }
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="font-semibold text-[var(--text-secondary)]">Peak Focus Energy</span>
            <select
              value={prefs.peakEnergyWindow}
              onChange={(e) =>
                void updatePreferences({
                  peakEnergyWindow: e.target.value as 'morning' | 'afternoon' | 'evening',
                })
              }
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5"
            >
              <option value="morning">Morning</option>
              <option value="afternoon">Afternoon</option>
              <option value="evening">Evening</option>
            </select>
          </label>
        </div>
      </div>
    );
  }

  if (page === 'reminders') {
    return (
      <div className="mx-auto max-w-2xl space-y-5 pb-10">
        <SubPageHeader title="Reminders" subtitle="Default lead time & Pomodoro alert chime" />
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4 text-sm">
          <label className="block space-y-1.5">
            <span className="font-semibold text-[var(--text-secondary)]">Default reminder lead time</span>
            <select
              value={prefs.defaultReminderMinutes}
              onChange={(e) =>
                void updatePreferences({ defaultReminderMinutes: Number(e.target.value) })
              }
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5"
            >
              <option value={0}>At due time</option>
              <option value={5}>5 minutes before</option>
              <option value={15}>15 minutes before</option>
              <option value={30}>30 minutes before</option>
              <option value={60}>1 hour before</option>
            </select>
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-3 pt-2">
            <div>
              <div className="font-semibold text-[var(--text-primary)]">Alert sound</div>
              <div className="text-xs text-[var(--text-muted)]">
                Play gentle chime on reminders and completed focus sessions
              </div>
            </div>
            <input
              type="checkbox"
              checked={prefs.pomodoro.soundEnabled}
              onChange={(e) =>
                void updatePreferences({
                  pomodoro: { ...prefs.pomodoro, soundEnabled: e.target.checked },
                })
              }
              className="h-5 w-5 accent-[var(--accent)]"
            />
          </label>
        </div>
      </div>
    );
  }

  if (page === 'notifications') {
    return (
      <div className="mx-auto max-w-2xl space-y-5 pb-10">
        <SubPageHeader
          title="Notifications"
          subtitle="System reminders & 5:00 AM – 11:00 PM AI Coach nudges"
        />
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4 text-sm">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="font-semibold text-[var(--text-primary)]">Task &amp; Pomodoro Notifications</div>
              <div className="text-xs text-[var(--text-muted)]">
                High-priority alerts for scheduled tasks and Pomodoro timers
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleToggleNotifications()}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                prefs.notificationsEnabled
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
              }`}
            >
              {prefs.notificationsEnabled ? 'Enabled' : 'Enable Notifications'}
            </button>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
            <div>
              <div className="font-semibold text-[var(--text-primary)]">
                AI Coach Routine Nudges (5 AM – 11 PM)
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                Nudges during your free or study windows; strictly silenced from 11 PM to 5 AM
              </div>
            </div>
            <input
              type="checkbox"
              checked={prefs.aiCoachNotificationsEnabled}
              onChange={(e) =>
                void updatePreferences({ aiCoachNotificationsEnabled: e.target.checked })
              }
              className="h-5 w-5 accent-[var(--accent)]"
            />
          </label>

          <div className="border-t border-[var(--border-subtle)] pt-4">
            <button
              type="button"
              onClick={() => void handleTestNotification()}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Bell className="h-4 w-4 text-[var(--accent)]" />
              Send Test Notification
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (page === 'backup') {
    return (
      <div className="mx-auto max-w-2xl space-y-5 pb-10">
        <SubPageHeader title="Backup & Export" subtitle="JSON/CSV backups & local storage" />
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="text-xs text-[var(--text-muted)]">
            Attachments used: {(attachBytes / (1024 * 1024)).toFixed(2)} MB /{' '}
            {ATTACHMENT_LIMITS.ADVISORY_TOTAL_BYTES / (1024 * 1024)} MB advisory
          </div>
          <div className="flex flex-wrap gap-2.5 text-sm">
            <button
              type="button"
              onClick={() => void handleExportJson()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 font-semibold text-white"
            >
              <Download className="h-4 w-4" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 font-medium"
            >
              <Download className="h-4 w-4" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 font-medium"
            >
              <Upload className="h-4 w-4" />
              Import JSON
            </button>
            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 font-medium"
            >
              <Upload className="h-4 w-4" />
              Import CSV
            </button>
            <button
              type="button"
              onClick={() => void loadSampleData()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-4 py-2 font-medium hover:bg-[var(--bg-elevated)]"
            >
              <Check className="h-4 w-4 text-emerald-500" />
              Load Sample Data
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Clear all local workspace tasks and data?')) {
                  void resetWorkspace();
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 font-medium text-red-500"
            >
              <Trash2 className="h-4 w-4" />
              Reset Workspace
            </button>

            <input
              ref={jsonInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleImportJson}
            />
            <input
              ref={csvInputRef}
              type="file"
              accept="text/csv,.csv"
              className="hidden"
              onChange={handleImportCsv}
            />
          </div>
        </div>
      </div>
    );
  }

  if (page === 'about' || page === 'whats_new') {
    return (
      <div className="mx-auto max-w-2xl space-y-5 pb-10">
        <SubPageHeader
          title={page === 'about' ? 'About Cadence' : "What's New"}
          subtitle="Free-forever AI Productivity & Personal Planner"
        />
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3 text-sm text-[var(--text-secondary)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-semibold text-[var(--text-primary)]">
              Version: v{installedVersion}
            </div>
            <button
              type="button"
              disabled={checkingUpdate}
              onClick={() => void handleCheckForUpdates()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-55"
            >
              {checkingUpdate ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              {checkingUpdate ? 'Checking...' : 'Check for Updates'}
            </button>
          </div>
          {updateCheckStatus && (
            <p
              role="status"
              className={`rounded-xl px-3 py-2 text-xs font-medium ${
                updateCheckStatus.kind === 'error'
                  ? 'border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-300'
                  : 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {updateCheckStatus.text}
            </p>
          )}
          {page === 'about' ? (
            <p>
              Cadence combines fast Inbox task capture, Google Calendar integration, routine-aware AI coaching, habit streaks, and Pomodoro focus sprints—100% free with zero paywalls.
            </p>
          ) : (
            <ul className="list-disc pl-5 space-y-1.5">
              <li>Personalized 2-step role &amp; daily routine onboarding.</li>
              <li>Clean 5-tab navigation bar with Floating + Task Creator &amp; sub-tasks.</li>
              <li>Google Calendar two-way event &amp; task sync.</li>
              <li>Dedicated AI Coach tab with 5 AM – 11 PM smart routine notifications.</li>
              <li>4-color Cadence App Icon switcher &amp; grouped Settings.</li>
            </ul>
          )}
        </div>
      </div>
    );
  }

  // Root Grouped Settings List
  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-10">
      <div>
        <h1 className="text-[22px] font-bold tracking-tight text-[var(--text-primary)]">Settings</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Customize your workspace, routine, notifications, and appearance.
        </p>
      </div>

      {/* Top / General Section */}
      <section className="space-y-2">
        <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
          General
        </h2>
        <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <SettingsRow
            icon={<User className="h-5 w-5 text-sky-500" />}
            label="Account"
            value={profile.name || 'Set up'}
            onClick={() => setPage('account')}
          />
          <SettingsRow
            icon={<Sliders className="h-5 w-5 text-slate-500" />}
            label="General"
            value={prefs.timeFormat}
            onClick={() => setPage('general')}
          />
          <SettingsRow
            icon={<Calendar className="h-5 w-5 text-emerald-500" />}
            label="Calendar"
            onClick={() => setPage('calendar')}
          />
        </div>
      </section>

      {/* Personalization Section */}
      <section className="space-y-2">
        <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
          Personalization
        </h2>
        <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <SettingsRow
            icon={<Palette className="h-5 w-5 text-indigo-500" />}
            label="Theme"
            value={prefs.themeMode}
            onClick={() => setPage('theme')}
          />
          <SettingsRow
            icon={<Smartphone className="h-5 w-5 text-purple-500" />}
            label="App Icon"
            value={APP_ICON_VARIANTS.find((v) => v.id === prefs.appIcon)?.label}
            onClick={() => setPage('app_icon')}
          />
          <SettingsRow
            icon={<Type className="h-5 w-5 text-blue-500" />}
            label="Text Size"
            value={prefs.fontSize === 'sm' ? 'Normal' : prefs.fontSize === 'md' ? 'Large' : 'Extra Large'}
            onClick={() => setPage('text_size')}
          />
          <SettingsRow
            icon={<Navigation className="h-5 w-5 text-teal-500" />}
            label="Navigation bar"
            onClick={() => setPage('navbar')}
          />
          <SettingsRow
            icon={<PlusSquare className="h-5 w-5 text-amber-500" />}
            label="Quick Add"
            onClick={() => setPage('quick_add')}
          />
        </div>
      </section>

      {/* Productivity Section */}
      <section className="space-y-2">
        <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
          Productivity
        </h2>
        <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <SettingsRow
            icon={<Flame className="h-5 w-5 text-orange-500" />}
            label="Productivity"
            value={`${prefs.dailyTaskGoal}/day`}
            onClick={() => setPage('productivity')}
          />
          <SettingsRow
            icon={<Clock className="h-5 w-5 text-rose-500" />}
            label="Reminders"
            value={`${prefs.defaultReminderMinutes}m`}
            onClick={() => setPage('reminders')}
          />
          <SettingsRow
            icon={<Bell className="h-5 w-5 text-emerald-500" />}
            label="Notifications"
            value={prefs.notificationsEnabled ? 'On' : 'Off'}
            onClick={() => setPage('notifications')}
          />
        </div>
      </section>

      {/* More Section */}
      <section className="space-y-2">
        <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
          More
        </h2>
        <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <SettingsRow
            icon={<Download className="h-5 w-5 text-slate-500" />}
            label="Backup & Export"
            onClick={() => setPage('backup')}
          />
          <button
            type="button"
            disabled={checkingUpdate}
            onClick={() => void handleCheckForUpdates()}
            className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[var(--bg-elevated)]/60 disabled:opacity-60"
          >
            <div className="flex items-center gap-3.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--bg-elevated)]">
                {checkingUpdate ? (
                  <Loader2 className="h-5 w-5 animate-spin text-[var(--accent)]" />
                ) : (
                  <RefreshCw className="h-5 w-5 text-[var(--accent)]" />
                )}
              </span>
              <div>
                <div className="text-[16px] font-medium text-[var(--text-primary)]">
                  Check for Updates
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  Current version: v{installedVersion}
                </div>
              </div>
            </div>
            <span className="text-sm font-semibold text-[var(--accent)]">
              {checkingUpdate ? 'Checking...' : 'Check'}
            </span>
          </button>
          {updateCheckStatus && (
            <div
              role="status"
              className={`px-4 py-2.5 text-xs font-medium ${
                updateCheckStatus.kind === 'error'
                  ? 'bg-red-500/10 text-red-600 dark:text-red-300'
                  : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {updateCheckStatus.text}
            </div>
          )}
          <SettingsRow
            icon={<Info className="h-5 w-5 text-sky-500" />}
            label="About"
            value={`v${installedVersion}`}
            onClick={() => setPage('about')}
          />
          <SettingsRow
            icon={<Sparkles className="h-5 w-5 text-purple-500" />}
            label="What's New"
            onClick={() => setPage('whats_new')}
          />
        </div>
      </section>

      {/* Bottom Log out */}
      <div className="pt-2 text-center space-y-1.5">
        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-red-500/30 bg-red-500/10 py-3.5 text-[16px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/20"
        >
          <LogOut className="h-5 w-5" />
          Log out
        </button>
        {authUser?.email && (
          <div className="text-xs text-[var(--text-muted)]">
            Signed in as {authUser.email}
          </div>
        )}
      </div>
    </div>
  );
};
