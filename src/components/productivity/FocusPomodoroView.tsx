import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Coffee, Pause, Play, RotateCcw, SkipForward, Timer } from 'lucide-react';
import { playGentleChime, triggerBrowserNotification } from '../../services/notifications';
import { useAppStore } from '../../store/useAppStore';
import { toLocalDateKey } from '../../utils/dates';

type TimerMode = 'work' | 'short_break' | 'long_break';

export const FocusPomodoroView: React.FC = () => {
  const { snapshot, updatePreferences, recordFocusSession, pushToast } = useAppStore();
  const pom = snapshot.preferences.pomodoro;

  const [mode, setMode] = useState<TimerMode>('work');
  const [secondsLeft, setSecondsLeft] = useState(pom.workMinutes * 60);
  const [running, setRunning] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string>(
    () => snapshot.tasks.find((t) => t.status !== 'done')?.id ?? ''
  );
  const [cyclesDone, setCyclesDone] = useState(0);
  const sessionStartRef = useRef<string | null>(null);

  const durationForMode = (m: TimerMode) => {
    if (m === 'work') return pom.workMinutes * 60;
    if (m === 'short_break') return pom.shortBreakMinutes * 60;
    return pom.longBreakMinutes * 60;
  };

  useEffect(() => {
    if (!running) {
      setSecondsLeft(durationForMode(mode));
    }
  }, [pom.workMinutes, pom.shortBreakMinutes, pom.longBreakMinutes]);

  const completePhase = async () => {
    setRunning(false);
    const completedAt = new Date().toISOString();
    const mins = Math.round(durationForMode(mode) / 60);

    await recordFocusSession({
      taskId: selectedTaskId || null,
      mode,
      durationMinutes: mins,
      startedAt: sessionStartRef.current ?? completedAt,
      completedAt,
    });
    sessionStartRef.current = null;

    if (pom.soundEnabled) playGentleChime();
    if (snapshot.preferences.notificationsEnabled) {
      void triggerBrowserNotification(
        mode === 'work' ? 'Focus session complete!' : 'Break finished!',
        mode === 'work' ? 'Time for a well-earned break.' : 'Ready for your next focus sprint?'
      );
    }

    if (mode === 'work') {
      const nextCycles = cyclesDone + 1;
      setCyclesDone(nextCycles);
      const nextMode: TimerMode =
        nextCycles % pom.cyclesBeforeLongBreak === 0 ? 'long_break' : 'short_break';
      setMode(nextMode);
      setSecondsLeft(durationForMode(nextMode));
      pushToast(`Logged ${mins}m focus session! Starting ${nextMode.replace('_', ' ')}.`);
      if (pom.autoStartNext) setRunning(true);
    } else {
      setMode('work');
      setSecondsLeft(durationForMode('work'));
      pushToast('Break complete — ready to focus.');
      if (pom.autoStartNext) setRunning(true);
    }
  };

  useEffect(() => {
    if (!running) return;
    if (!sessionStartRef.current) {
      sessionStartRef.current = new Date().toISOString();
    }
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          void completePhase();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, mode, selectedTaskId, cyclesDone]);

  const switchMode = (next: TimerMode) => {
    setRunning(false);
    setMode(next);
    setSecondsLeft(durationForMode(next));
    sessionStartRef.current = null;
  };

  const reset = () => {
    setRunning(false);
    setSecondsLeft(durationForMode(mode));
    sessionStartRef.current = null;
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const totalSec = durationForMode(mode);
  const pct = Math.max(0, Math.min(100, Math.round(((totalSec - secondsLeft) / totalSec) * 100)));

  const todayKey = toLocalDateKey();
  const todaySessions = useMemo(
    () =>
      snapshot.focusSessions.filter(
        (s) => s.mode === 'work' && toLocalDateKey(new Date(s.completedAt)) === todayKey
      ),
    [snapshot.focusSessions, todayKey]
  );

  const openTasks = useMemo(
    () => snapshot.tasks.filter((t) => t.status !== 'done'),
    [snapshot.tasks]
  );

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="text-center">
        <h1 className="text-xl font-bold text-[var(--text-primary)]">Focus Mode & Pomodoro</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Distraction-free timer tied directly to your tasks and productivity analytics.
        </p>
      </div>

      {/* Main Timer Card */}
      <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center shadow-[var(--shadow-card)] space-y-5">
        <div className="flex justify-center gap-2">
          {([
            { id: 'work', label: 'Focus', icon: Timer },
            { id: 'short_break', label: 'Short Break', icon: Coffee },
            { id: 'long_break', label: 'Long Break', icon: Coffee },
          ] as const).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => switchMode(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                mode === item.id
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <item.icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          ))}
        </div>

        {/* Countdown Display */}
        <div className="py-2">
          <div
            className="font-mono text-6xl font-bold tracking-tight text-[var(--text-primary)] sm:text-7xl"
            aria-live="off"
          >
            {mm}:{ss}
          </div>
          <div className="mx-auto mt-4 h-2 max-w-sm overflow-hidden rounded-full bg-[var(--bg-elevated)]">
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Linked Task */}
        <div className="mx-auto max-w-md text-left">
          <label className="block space-y-1 text-xs">
            <span className="font-medium text-[var(--text-muted)]">Focusing on task:</span>
            <select
              value={selectedTaskId}
              onChange={(e) => setSelectedTaskId(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
            >
              <option value="">General Focus (No specific task)</option>
              {openTasks.map((t) => (
                <option key={t.id} value={t.id}>
                  [P{t.priority}] {t.title}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Controls */}
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="inline-flex items-center gap-2 rounded-2xl bg-[var(--accent)] px-7 py-3 text-sm font-semibold text-white shadow-md hover:bg-[var(--accent-hover)] transition"
          >
            {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {running ? 'Pause' : 'Start'}
          </button>
          <button
            type="button"
            onClick={reset}
            aria-label="Reset timer"
            className="rounded-2xl border border-[var(--border-subtle)] p-3 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void completePhase()}
            aria-label="Complete and skip to next phase"
            title="Complete & Log Session Now"
            className="rounded-2xl border border-[var(--border-subtle)] p-3 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
          >
            <SkipForward className="h-4 w-4" />
          </button>
        </div>

        <div className="text-xs text-[var(--text-muted)]">
          Today: <strong>{todaySessions.length}</strong> focus session(s) ·{' '}
          <strong>{todaySessions.reduce((s, x) => s + x.durationMinutes, 0)}</strong> mins logged
        </div>
      </div>

      {/* Configurable Durations */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Timer Settings
        </h2>
        <div className="grid grid-cols-3 gap-3 text-xs">
          <label className="space-y-1">
            <span>Focus (mins)</span>
            <input
              type="number"
              min={5}
              max={120}
              value={pom.workMinutes}
              onChange={(e) =>
                void updatePreferences({
                  pomodoro: { ...pom, workMinutes: Math.max(5, Number(e.target.value) || 25) },
                })
              }
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5"
            />
          </label>
          <label className="space-y-1">
            <span>Short Break</span>
            <input
              type="number"
              min={1}
              max={30}
              value={pom.shortBreakMinutes}
              onChange={(e) =>
                void updatePreferences({
                  pomodoro: { ...pom, shortBreakMinutes: Math.max(1, Number(e.target.value) || 5) },
                })
              }
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5"
            />
          </label>
          <label className="space-y-1">
            <span>Long Break</span>
            <input
              type="number"
              min={5}
              max={60}
              value={pom.longBreakMinutes}
              onChange={(e) =>
                void updatePreferences({
                  pomodoro: { ...pom, longBreakMinutes: Math.max(5, Number(e.target.value) || 15) },
                })
              }
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5"
            />
          </label>
        </div>
      </div>
    </div>
  );
};
