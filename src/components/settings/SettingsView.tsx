import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  Bot,
  Check,
  Download,
  Eye,
  EyeOff,
  HardDrive,
  LayoutGrid,
  Loader2,
  Palette,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { ATTACHMENT_LIMITS } from '../../repositories/IDataRepository';
import { isGeminiConfigured } from '../../services/ai/AIService';
import { OllamaAIProvider } from '../../services/ai/OllamaAIProvider';
import {
  ensureNativeNotificationChannel,
  getNativeNotificationPermissionState,
  requestNotificationPermission,
} from '../../services/notifications';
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
    setNotificationPromptOpen,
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

  const [attachBytes, setAttachBytes] = useState(0);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  const geminiAvailable = isGeminiConfigured();

  useEffect(() => {
    if (repo) {
      void repo.getTotalAttachmentBytes().then(setAttachBytes);
    }
  }, [repo, snapshot.tasks]);

  const sortedWidgets = useMemo(
    () => [...prefs.dashboardWidgets].sort((a, b) => a.order - b.order),
    [prefs.dashboardWidgets]
  );

  const toggleWidgetVisibility = (id: string) => {
    const next = sortedWidgets.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w));
    void updatePreferences({ dashboardWidgets: next });
  };

  const moveWidgetOrder = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= sortedWidgets.length) return;
    const copy = [...sortedWidgets];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    void updatePreferences({
      dashboardWidgets: copy.map((w, idx) => ({ ...w, order: idx })),
    });
  };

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
        `Could not connect to local Ollama service. Ensure Ollama is running with OLLAMA_ORIGINS="*". (${
          err instanceof Error ? err.message : 'Error'
        })`
      );
    } finally {
      setTestingOllama(false);
    }
  };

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

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-8">
      <div>
        <h1 className="text-xl font-bold text-[var(--text-primary)]">Settings & Personalization</h1>
        <p className="text-xs text-[var(--text-muted)]">
          100% free forever — zero subscriptions, zero locked features. Customize themes, widget layout, AI assistant behavior, and backups.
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

      {/* Dashboard Widget Layout */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <LayoutGrid className="h-4 w-4 text-[var(--accent)]" />
            Today Dashboard Widget Layout
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Choose which widgets appear on your Today view and reorder them to match your workflow.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
          {sortedWidgets.map((w, idx) => (
            <div
              key={w.id}
              className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 px-3 py-2"
            >
              <span className="font-medium text-[var(--text-primary)]">{w.label}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => moveWidgetOrder(idx, -1)}
                  disabled={idx === 0}
                  aria-label={`Move ${w.label} up`}
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] disabled:opacity-30"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveWidgetOrder(idx, 1)}
                  disabled={idx === sortedWidgets.length - 1}
                  aria-label={`Move ${w.label} down`}
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] disabled:opacity-30"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleWidgetVisibility(w.id)}
                  aria-label={`${w.visible ? 'Hide' : 'Show'} ${w.label}`}
                  className={`rounded p-1 ${
                    w.visible ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {w.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* AI Assistant Preferences (No credentials or API keys exposed) */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Bot className="h-4 w-4 text-[var(--accent)]" />
          AI Assistant Preferences
        </h2>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
          {([
            {
              id: 'heuristic',
              title: 'Offline Heuristic',
              desc: '100% local, instant, zero API calls',
            },
            {
              id: 'ollama',
              title: 'Ollama (Local LLM)',
              desc: 'Self-hosted local models',
            },
            {
              id: 'gemini',
              title: 'Google Gemini',
              desc: geminiAvailable
                ? 'Configured via environment'
                : 'Falls back to Heuristic if unconfigured',
            },
          ] as const).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() =>
                updateAISettings({ ...aiSettings, preferredProvider: opt.id as AIProviderType })
              }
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
            <label className="block space-y-1">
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
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTestOllama}
                disabled={testingOllama}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 font-semibold text-white"
              >
                {testingOllama ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Test & Fetch Models
              </button>
              {ollamaStatus && <span className="text-[var(--text-secondary)]">{ollamaStatus}</span>}
            </div>
          </div>
        )}

        {aiSettings.preferredProvider === 'gemini' && (
          <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3 text-xs">
            <label className="block space-y-1">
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
            <p className="text-[11px] text-[var(--text-muted)]">
              API credentials are managed privately via server/environment configuration.
              If rate-limited (HTTP 429) or unconfigured, Cadence automatically falls back to the Offline Heuristic Engine.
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
