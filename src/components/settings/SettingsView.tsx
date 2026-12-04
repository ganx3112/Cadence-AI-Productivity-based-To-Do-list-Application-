import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Bot,
  Check,
  Cloud,
  Database,
  Download,
  HardDrive,
  Loader2,
  Palette,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { ATTACHMENT_LIMITS } from '../../repositories/IDataRepository';
import { loadSupabaseConfig, saveSupabaseConfig } from '../../repositories/RepositoryManager';
import { SupabaseRepository } from '../../repositories/SupabaseRepository';
import { OllamaAIProvider } from '../../services/ai/OllamaAIProvider';
import { requestNotificationPermission } from '../../services/notifications';
import { useAppStore } from '../../store/useAppStore';
import type { AIProviderType } from '../../types/ai';
import type {
  BackgroundStyle,
  ColorThemeId,
  DensityMode,
  FontSizeMode,
  ThemeMode,
} from '../../types/domain';
import { csvToTasks, tasksToCsv, validateExportBundle } from '../../utils/csvExport';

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
    aiSettings,
    repo,
    updatePreferences,
    updateAISettings,
    switchRepository,
    exportWorkspace,
    importWorkspace,
    createTask,
    loadSampleData,
    resetWorkspace,
    pushToast,
  } = useAppStore();

  const prefs = snapshot.preferences;
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [testingOllama, setTestingOllama] = useState(false);
  const [ollamaStatus, setOllamaStatus] = useState<string | null>(null);

  const [supaCfg, setSupaCfg] = useState(loadSupabaseConfig);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authUserEmail, setAuthUserEmail] = useState<string | null>(null);
  const [supaBusy, setSupaBusy] = useState(false);

  const [attachBytes, setAttachBytes] = useState(0);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (repo) {
      void repo.getTotalAttachmentBytes().then(setAttachBytes);
      if (repo instanceof SupabaseRepository) {
        void repo.getCurrentUser().then((u) => setAuthUserEmail(u?.email ?? null));
      }
    }
  }, [repo, snapshot.tasks]);

  const handleTestOllama = async () => {
    setTestingOllama(true);
    setOllamaStatus(null);
    try {
      const models = await OllamaAIProvider.listModels(aiSettings.ollamaUrl);
      setOllamaModels(models);
      setOllamaStatus(
        models.length > 0
          ? `Connected! Found ${models.length} local model(s).`
          : 'Connected to Ollama, but no models downloaded yet (run: ollama pull llama3.2).'
      );
    } catch (err) {
      setOllamaStatus(
        `Could not connect to Ollama at ${aiSettings.ollamaUrl}. Ensure Ollama is running with OLLAMA_ORIGINS="*". (${
          err instanceof Error ? err.message : 'Error'
        })`
      );
    } finally {
      setTestingOllama(false);
    }
  };

  const handleToggleNotifications = async () => {
    if (!prefs.notificationsEnabled) {
      const perm = await requestNotificationPermission();
      if (perm === 'granted') {
        await updatePreferences({ notificationsEnabled: true });
        pushToast('Browser notifications enabled');
      } else if (perm === 'unsupported') {
        await updatePreferences({ notificationsEnabled: true });
        pushToast('In-app reminders enabled (browser Notification API unavailable here)');
      } else {
        pushToast('Browser notification permission was denied');
      }
    } else {
      await updatePreferences({ notificationsEnabled: false });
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

  const handleSaveSupabase = async (enabled: boolean) => {
    const next = { ...supaCfg, enabled };
    setSupaCfg(next);
    saveSupabaseConfig(next);
    await switchRepository();
    pushToast(enabled ? 'Switched to Supabase Cloud Sync' : 'Switched to Local IndexedDB');
  };

  const handleSupabaseAuth = async (mode: 'signin' | 'signup') => {
    if (!(repo instanceof SupabaseRepository)) return;
    setSupaBusy(true);
    try {
      const user =
        mode === 'signin'
          ? await repo.signIn(authEmail, authPassword)
          : await repo.signUp(authEmail, authPassword);
      setAuthUserEmail(user.email);
      await switchRepository();
      pushToast(`Signed in as ${user.email}`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Auth failed');
    } finally {
      setSupaBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-8">
      <div>
        <h1 className="text-xl font-bold text-[var(--text-primary)]">Settings & Personalization</h1>
        <p className="text-xs text-[var(--text-muted)]">
          100% free forever — zero subscriptions, zero locked features. Customize themes, AI providers, sync, and backups.
        </p>
      </div>

      {/* Appearance & Themes */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Palette className="h-4 w-4 text-[var(--accent)]" />
          Themes, Layout & Accessibility
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs">
          <label className="space-y-1">
            <span className="font-medium text-[var(--text-muted)]">Theme Mode</span>
            <select
              value={prefs.themeMode}
              onChange={(e) => void updatePreferences({ themeMode: e.target.value as ThemeMode })}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
            >
              <option value="system">System Default</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-medium text-[var(--text-muted)]">Density</span>
            <select
              value={prefs.density}
              onChange={(e) => void updatePreferences({ density: e.target.value as DensityMode })}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
            >
              <option value="compact">Compact</option>
              <option value="comfortable">Comfortable</option>
              <option value="spacious">Spacious</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-medium text-[var(--text-muted)]">Font Size</span>
            <select
              value={prefs.fontSize}
              onChange={(e) => void updatePreferences({ fontSize: e.target.value as FontSizeMode })}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
            >
              <option value="sm">Small</option>
              <option value="md">Medium (Default)</option>
              <option value="lg">Large</option>
            </select>
          </label>
        </div>

        {/* Color Palette Swatches */}
        <div className="space-y-2 text-xs">
          <span className="font-medium text-[var(--text-muted)]">Accent Color Theme</span>
          <div className="flex flex-wrap items-center gap-2">
            {COLOR_THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => void updatePreferences({ colorTheme: t.id })}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-medium transition ${
                  prefs.colorTheme === t.id
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50'
                }`}
              >
                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: t.swatch }} />
                {t.label}
              </button>
            ))}
            {prefs.colorTheme === 'custom' && (
              <input
                type="color"
                value={prefs.customAccent}
                onChange={(e) => void updatePreferences({ customAccent: e.target.value })}
                aria-label="Pick custom accent color"
                className="h-8 w-10 cursor-pointer rounded-lg border border-[var(--border-subtle)]"
              />
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
          <label className="space-y-1">
            <span className="font-medium text-[var(--text-muted)]">Canvas Background</span>
            <select
              value={prefs.backgroundStyle}
              onChange={(e) =>
                void updatePreferences({ backgroundStyle: e.target.value as BackgroundStyle })
              }
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
            >
              <option value="clean">Clean Solid</option>
              <option value="mesh">Soft Accent Mesh</option>
              <option value="dots">Subtle Dot Matrix</option>
              <option value="grid">Planner Grid</option>
            </select>
          </label>

          <div className="flex items-end">
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 px-3 py-2 w-full">
              <input
                type="checkbox"
                checked={prefs.reducedMotion}
                onChange={(e) => void updatePreferences({ reducedMotion: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              <span>Reduce animations & motion</span>
            </label>
          </div>
        </div>

        {/* Work Hours & Peak Energy */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs pt-2 border-t border-[var(--border-subtle)]">
          <label className="space-y-1">
            <span className="font-medium text-[var(--text-muted)]">Work Start Hour</span>
            <input
              type="number"
              min={0}
              max={22}
              value={prefs.workStartHour}
              onChange={(e) =>
                void updatePreferences({ workStartHour: Number(e.target.value) || 9 })
              }
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-[var(--text-muted)]">Work End Hour</span>
            <input
              type="number"
              min={1}
              max={24}
              value={prefs.workEndHour}
              onChange={(e) =>
                void updatePreferences({ workEndHour: Number(e.target.value) || 18 })
              }
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-[var(--text-muted)]">Peak Focus Energy</span>
            <select
              value={prefs.peakEnergyWindow}
              onChange={(e) =>
                void updatePreferences({
                  peakEnergyWindow: e.target.value as 'morning' | 'afternoon' | 'evening',
                })
              }
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5"
            >
              <option value="morning">Morning</option>
              <option value="afternoon">Afternoon</option>
              <option value="evening">Evening</option>
            </select>
          </label>
        </div>
      </section>

      {/* AI Provider Configuration */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Bot className="h-4 w-4 text-[var(--accent)]" />
          AI Provider (Free / Self-Hostable + Offline Fallback)
        </h2>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
          {([
            {
              id: 'heuristic',
              title: 'Offline Heuristic',
              desc: '100% local, instant, zero API keys',
            },
            {
              id: 'ollama',
              title: 'Ollama (Local LLM)',
              desc: 'Self-hosted models on localhost:11434',
            },
            {
              id: 'gemini',
              title: 'Google Gemini Free Tier',
              desc: 'Your own AI Studio key (stored locally)',
            },
          ] as const).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => updateAISettings({ ...aiSettings, preferredProvider: opt.id as AIProviderType })}
              className={`rounded-xl border p-3 text-left transition ${
                aiSettings.preferredProvider === opt.id
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40'
              }`}
            >
              <div className="font-semibold text-[var(--text-primary)]">{opt.title}</div>
              <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{opt.desc}</div>
            </button>
          ))}
        </div>

        {aiSettings.preferredProvider === 'ollama' && (
          <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span>Ollama Base URL</span>
                <input
                  type="url"
                  value={aiSettings.ollamaUrl}
                  onChange={(e) => updateAISettings({ ...aiSettings, ollamaUrl: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span>Model Name</span>
                {ollamaModels.length > 0 ? (
                  <select
                    value={aiSettings.ollamaModel}
                    onChange={(e) =>
                      updateAISettings({ ...aiSettings, ollamaModel: e.target.value })
                    }
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                  >
                    {ollamaModels.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={aiSettings.ollamaModel}
                    onChange={(e) =>
                      updateAISettings({ ...aiSettings, ollamaModel: e.target.value })
                    }
                    placeholder="llama3.2"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                  />
                )}
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTestOllama}
                disabled={testingOllama}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 font-semibold text-white"
              >
                {testingOllama ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                Test & Fetch Models
              </button>
              {ollamaStatus && <span className="text-[var(--text-secondary)]">{ollamaStatus}</span>}
            </div>
          </div>
        )}

        {aiSettings.preferredProvider === 'gemini' && (
          <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span>Gemini API Key (saved only in localStorage)</span>
                <input
                  type="password"
                  value={aiSettings.geminiApiKey}
                  onChange={(e) =>
                    updateAISettings({ ...aiSettings, geminiApiKey: e.target.value })
                  }
                  placeholder="AIza..."
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span>Gemini Model</span>
                <select
                  value={aiSettings.geminiModel}
                  onChange={(e) =>
                    updateAISettings({ ...aiSettings, geminiModel: e.target.value })
                  }
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                >
                  <option value="gemini-2.5-flash">gemini-2.5-flash (Free Tier)</option>
                  <option value="gemini-2.0-flash">gemini-2.0-flash (Free Tier)</option>
                </select>
              </label>
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              Free-tier quotas (~10–15 requests/min & daily caps) are enforced by Google AI Studio.
              If rate-limited (HTTP 429) or offline, Cadence automatically falls back to the Offline Heuristic Engine.
            </p>
          </div>
        )}
      </section>

      {/* Notifications */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex items-center justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Bell className="h-4 w-4 text-[var(--accent)]" />
            Browser & Pomodoro Notifications
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Alerts before scheduled tasks and when Pomodoro focus sprints finish.
          </p>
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
      </section>

      {/* Storage & Optional Supabase Cloud Sync */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Cloud className="h-4 w-4 text-[var(--accent)]" />
            Storage Backend (Local IndexedDB vs Optional Supabase Sync)
          </h2>
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[11px] font-medium">
            <Database className="h-3 w-3 text-[var(--accent)]" />
            Active: {repo?.backend ?? 'indexeddb'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
          <label className="space-y-1">
            <span>Supabase Project URL</span>
            <input
              type="url"
              value={supaCfg.url}
              onChange={(e) => setSupaCfg({ ...supaCfg, url: e.target.value })}
              placeholder="https://your-project.supabase.co"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5"
            />
          </label>
          <label className="space-y-1">
            <span>Supabase Anon Key</span>
            <input
              type="password"
              value={supaCfg.anonKey}
              onChange={(e) => setSupaCfg({ ...supaCfg, anonKey: e.target.value })}
              placeholder="eyJ..."
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            disabled={!supaCfg.url || !supaCfg.anonKey}
            onClick={() => void handleSaveSupabase(!supaCfg.enabled)}
            className="rounded-xl bg-[var(--accent)] px-3.5 py-1.5 font-semibold text-white disabled:opacity-45"
          >
            {supaCfg.enabled ? 'Switch Back to Local IndexedDB' : 'Enable Supabase Backend'}
          </button>
        </div>

        {repo instanceof SupabaseRepository && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3 text-xs space-y-2">
            {authUserEmail ? (
              <div className="flex items-center justify-between">
                <span>
                  Signed in as <strong>{authUserEmail}</strong>
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await repo.signOut();
                    setAuthUserEmail(null);
                    await switchRepository();
                  }}
                  className="rounded-lg bg-[var(--bg-surface)] px-3 py-1 font-medium"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="email"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="Email"
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                />
                <input
                  type="password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Password"
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                />
                <button
                  type="button"
                  disabled={supaBusy}
                  onClick={() => void handleSupabaseAuth('signin')}
                  className="rounded-lg bg-[var(--accent)] px-3 py-1.5 font-semibold text-white"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  disabled={supaBusy}
                  onClick={() => void handleSupabaseAuth('signup')}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 font-semibold"
                >
                  Sign Up
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Export / Import & Local Storage Quota */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <HardDrive className="h-4 w-4 text-[var(--accent)]" />
            Backup, Export/Import & Local Storage
          </h2>
          <span className="text-xs text-[var(--text-muted)]">
            Attachments used: {(attachBytes / (1024 * 1024)).toFixed(2)} MB /{' '}
            {ATTACHMENT_LIMITS.ADVISORY_TOTAL_BYTES / (1024 * 1024)} MB advisory
          </span>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 font-semibold text-white"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON Backup
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 font-medium"
          >
            <Download className="h-3.5 w-3.5" />
            Export Tasks CSV
          </button>
          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 font-medium"
          >
            <Upload className="h-3.5 w-3.5" />
            Import JSON
          </button>
          <button
            type="button"
            onClick={() => csvInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 font-medium"
          >
            <Upload className="h-3.5 w-3.5" />
            Import CSV
          </button>
          <button
            type="button"
            onClick={() => void loadSampleData()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3.5 py-2 font-medium hover:bg-[var(--bg-elevated)]"
          >
            <Check className="h-3.5 w-3.5 text-emerald-500" />
            Load Sample Workspace
          </button>
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Clear all local workspace tasks and data?')) {
                void resetWorkspace();
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 font-medium text-red-500"
          >
            <Trash2 className="h-3.5 w-3.5" />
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
      </section>
    </div>
  );
};
