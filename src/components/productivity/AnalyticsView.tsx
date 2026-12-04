import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Flame, Loader2, Sparkles, TrendingUp } from 'lucide-react';
import { aiService } from '../../services/ai/AIService';
import { useAppStore } from '../../store/useAppStore';
import type { ProductivityInsightsReport } from '../../types/ai';
import { buildTimeSeriesMetrics, computeProductivityStreak } from '../../utils/analytics';
import { toLocalDateKey } from '../../utils/dates';

type ReportRange = 'daily' | 'weekly' | 'monthly';

export const AnalyticsView: React.FC = () => {
  const { snapshot, aiSettings } = useAppStore();
  const [range, setRange] = useState<ReportRange>('weekly');
  const [aiReport, setAiReport] = useState<{
    report: ProductivityInsightsReport;
    provider: string;
  } | null>(null);
  const [loadingAI, setLoadingAI] = useState(false);

  const todayKey = toLocalDateKey();
  const days = range === 'daily' ? 1 : range === 'weekly' ? 7 : 30;

  const series = useMemo(
    () => buildTimeSeriesMetrics(snapshot.tasks, snapshot.focusSessions, days, todayKey),
    [snapshot.tasks, snapshot.focusSessions, days, todayKey]
  );

  const streak = useMemo(
    () => computeProductivityStreak(snapshot.tasks, todayKey),
    [snapshot.tasks, todayKey]
  );

  const totals = useMemo(() => {
    const completed = series.reduce((s, d) => s + d.completed, 0);
    const focusMins = series.reduce((s, d) => s + d.focusMinutes, 0);
    const open = snapshot.tasks.filter((t) => t.status !== 'done').length;
    const totalDone = snapshot.tasks.filter((t) => t.status === 'done').length;
    return { completed, focusMins, open, totalDone };
  }, [series, snapshot.tasks]);

  const priorityBreakdown = useMemo(() => {
    const counts = [1, 2, 3, 4].map((p) => ({
      name: `P${p}`,
      value: snapshot.tasks.filter((t) => t.priority === p).length,
      color:
        p === 1 ? '#dc2626' : p === 2 ? '#ea580c' : p === 3 ? '#2563eb' : '#64748b',
    }));
    return counts.filter((c) => c.value > 0);
  }, [snapshot.tasks]);

  const handleGenerateAISummary = async () => {
    setLoadingAI(true);
    try {
      const res = await aiService.generateInsightsReport(
        {
          tasks: snapshot.tasks,
          projects: snapshot.projects,
          timeBlocks: snapshot.timeBlocks,
          habits: snapshot.habits,
          goals: snapshot.goals,
          focusSessions: snapshot.focusSessions,
          preferences: snapshot.preferences,
          todayKey,
        },
        aiSettings
      );
      setAiReport({ report: res.data, provider: res.providerUsed });
    } finally {
      setLoadingAI(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">
            Productivity Analytics & Reports
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Track completions, focus minutes, procrastination patterns, and AI insights.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl bg-[var(--bg-elevated)] p-0.5 text-xs font-medium">
            {(['daily', 'weekly', 'monthly'] as ReportRange[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-lg px-3 py-1 capitalize ${
                  range === r ? 'bg-[var(--bg-surface)] shadow-xs' : 'text-[var(--text-muted)]'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleGenerateAISummary}
            disabled={loadingAI}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            {loadingAI ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            AI Report Summary
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <Flame className="h-3.5 w-3.5 text-orange-500" />
            Current Streak
          </div>
          <div className="mt-1 text-2xl font-bold">{streak} days</div>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Completed ({range})</div>
          <div className="mt-1 text-2xl font-bold text-emerald-600">{totals.completed}</div>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Focus Time ({range})</div>
          <div className="mt-1 text-2xl font-bold text-[var(--accent)]">{totals.focusMins}m</div>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Open / Total Done</div>
          <div className="mt-1 text-2xl font-bold">
            {totals.open} / {totals.totalDone}
          </div>
        </div>
      </div>

      {/* AI Written Report */}
      {aiReport && (
        <div className="rounded-2xl border border-[var(--accent)]/35 bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
              <TrendingUp className="h-4 w-4 text-[var(--accent)]" />
              {aiReport.report.headline}
            </h2>
            <span className="rounded bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--accent)]">
              {aiReport.provider}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            {aiReport.report.summary}
          </p>

          {aiReport.report.warnings.length > 0 && (
            <div className="space-y-1 rounded-xl bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
              {aiReport.report.warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-1.5">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
            <div className="rounded-xl bg-[var(--bg-elevated)]/50 p-3">
              <div className="mb-1 font-semibold">Observed Patterns</div>
              <ul className="list-disc space-y-1 pl-4 text-[var(--text-secondary)]">
                {aiReport.report.patterns.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl bg-[var(--bg-elevated)]/50 p-3">
              <div className="mb-1 font-semibold">Recommendations</div>
              <ul className="list-disc space-y-1 pl-4 text-[var(--text-secondary)]">
                {aiReport.report.recommendations.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <h2 className="mb-3 text-sm font-semibold">Tasks Completed vs Created</h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="completed"
                  stroke="#10b981"
                  fill="#10b98133"
                  name="Completed"
                />
                <Area
                  type="monotone"
                  dataKey="created"
                  stroke="#4f46e5"
                  fill="#4f46e522"
                  name="Created"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <h2 className="mb-3 text-sm font-semibold">Focus Minutes Logged</h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="focusMinutes" fill="var(--accent)" radius={[6, 6, 0, 0]} name="Focus Mins" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 lg:col-span-2">
          <h2 className="mb-3 text-sm font-semibold">Task Distribution by Priority</h2>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={priorityBreakdown}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={75}
                  label={({ name, value }) => `${name}: ${value}`}
                >
                  {priorityBreakdown.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
