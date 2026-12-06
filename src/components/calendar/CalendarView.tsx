import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { aiService } from '../../services/ai/AIService';
import { useAppStore } from '../../store/useAppStore';
import type { GoogleCalendarEvent, Task, TimeBlock } from '../../types/domain';
import {
  addDays,
  formatMinutes12h,
  getMonthGridDays,
  getStartOfWeek,
  parseLocalDate,
  toLocalDateKey,
} from '../../utils/dates';
import { exportToIcs, importFromIcs } from '../../utils/ics';
import { doesRecurrenceOccurOn } from '../../utils/recurrence';
import { GoogleCalendarConnectCard } from './GoogleCalendarConnectCard';

type CalendarMode = 'day' | 'week' | 'month';

const HOURS = Array.from({ length: 16 }, (_, i) => i + 6); // 06:00 .. 21:00
const HOUR_HEIGHT = 56; // px per hour

export const CalendarView: React.FC = () => {
  const {
    snapshot,
    aiSettings,
    googleCalendarToken,
    googleEvents,
    refreshGoogleCalendar,
    createTimeBlock,
    updateTimeBlock,
    deleteTimeBlock,
    applyTimeBlocksBatch,
    createTask,
    setSelectedTaskId,
    pushToast,
  } = useAppStore();

  const [mode, setMode] = useState<CalendarMode>('week');
  const [cursorDate, setCursorDate] = useState<string>(toLocalDateKey());
  const [aiPlanning, setAiPlanning] = useState(false);
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [draggingBlockId, setDraggingBlockId] = useState<string | null>(null);
  const icsInputRef = useRef<HTMLInputElement>(null);

  const todayKey = toLocalDateKey();
  const weekStartsOn = snapshot.preferences.startOfWeek ?? 1;

  useEffect(() => {
    if (googleCalendarToken) {
      void refreshGoogleCalendar();
    }
  }, [googleCalendarToken, refreshGoogleCalendar]);

  const visibleDays = useMemo(() => {
    if (mode === 'day') return [cursorDate];
    if (mode === 'week') {
      const start = getStartOfWeek(cursorDate, weekStartsOn);
      return Array.from({ length: 7 }, (_, i) => addDays(start, i));
    }
    const d = parseLocalDate(cursorDate);
    return getMonthGridDays(d.getFullYear(), d.getMonth(), weekStartsOn);
  }, [cursorDate, mode, weekStartsOn]);

  const googleEventsForDay = (dateKey: string): GoogleCalendarEvent[] => {
    return googleEvents.filter((ev) => {
      if (ev.start.date) return ev.start.date === dateKey;
      if (ev.start.dateTime) return toLocalDateKey(new Date(ev.start.dateTime)) === dateKey;
      return false;
    });
  };

  const unscheduledTasks = useMemo(
    () =>
      snapshot.tasks
        .filter((t) => t.status !== 'done')
        .sort((a, b) => a.priority - b.priority)
        .slice(0, 25),
    [snapshot.tasks]
  );

  const tasksForDay = (dateKey: string): Task[] => {
    return snapshot.tasks.filter((t) => {
      if (t.dueDate === dateKey || t.deadline === dateKey) return true;
      if (t.recurrence && t.dueDate && t.status !== 'done') {
        return doesRecurrenceOccurOn(t.dueDate, dateKey, t.recurrence);
      }
      return false;
    });
  };

  const navigate = (dir: -1 | 1) => {
    if (mode === 'day') setCursorDate(addDays(cursorDate, dir));
    else if (mode === 'week') setCursorDate(addDays(cursorDate, dir * 7));
    else {
      const d = parseLocalDate(cursorDate);
      d.setMonth(d.getMonth() + dir);
      setCursorDate(toLocalDateKey(d));
    }
  };

  const handleDropOnHour = async (dateKey: string, hour: number) => {
    const startMinutes = hour * 60;
    if (draggingTaskId) {
      const task = snapshot.tasks.find((t) => t.id === draggingTaskId);
      setDraggingTaskId(null);
      if (!task) return;
      const proj = snapshot.projects.find((p) => p.id === task.projectId);
      await createTimeBlock({
        taskId: task.id,
        title: task.title,
        date: dateKey,
        startMinutes,
        durationMinutes: Math.max(15, task.estimatedMinutes || 30),
        color: proj?.color ?? '#4f46e5',
        completed: task.status === 'done',
      });
      pushToast(`Time-blocked "${task.title}" at ${formatMinutes12h(startMinutes)}`, true);
    } else if (draggingBlockId) {
      const id = draggingBlockId;
      setDraggingBlockId(null);
      await updateTimeBlock(id, { date: dateKey, startMinutes });
    }
  };

  const startResizeBlock = (e: React.MouseEvent, block: TimeBlock) => {
    e.stopPropagation();
    e.preventDefault();
    const startY = e.clientY;
    const origDur = block.durationMinutes;

    const onMove = (moveEvt: MouseEvent) => {
      const deltaPx = moveEvt.clientY - startY;
      const deltaMin = Math.round((deltaPx / HOUR_HEIGHT) * 60 / 15) * 15;
      const nextDur = Math.max(15, Math.min(480, origDur + deltaMin));
      void updateTimeBlock(block.id, { durationMinutes: nextDur });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleAutoPlanDay = async () => {
    setAiPlanning(true);
    try {
      const res = await aiService.generateDailyPlan(
        snapshot.tasks,
        snapshot.timeBlocks,
        snapshot.preferences,
        cursorDate,
        aiSettings
      );
      if (res.data.slots.length === 0) {
        pushToast(res.data.summary);
        return;
      }
      await applyTimeBlocksBatch(
        res.data.slots.map((s) => ({
          taskId: s.taskId,
          title: s.taskTitle,
          date: s.date,
          startMinutes: s.startMinutes,
          durationMinutes: s.durationMinutes,
          color: '#4f46e5',
          completed: false,
        }))
      );
      pushToast(`AI scheduled ${res.data.slots.length} block(s) via ${res.providerUsed}`, true);
    } finally {
      setAiPlanning(false);
    }
  };

  const handleExportIcs = () => {
    const ics = exportToIcs(snapshot.tasks, snapshot.timeBlocks);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cadence-calendar-${todayKey}.ics`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Exported .ics calendar file');
  };

  const handleImportIcs = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const res = importFromIcs(text);
    for (const t of res.tasks) {
      await createTask(t);
    }
    if (res.timeBlocks.length) {
      await applyTimeBlocksBatch(res.timeBlocks);
    }
    pushToast(`Imported ${res.tasks.length} event(s) and ${res.timeBlocks.length} time block(s)`);
  };

  const headerLabel = useMemo(() => {
    const d = parseLocalDate(cursorDate);
    if (mode === 'day') {
      return d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    }
    if (mode === 'month') {
      return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    }
    const start = parseLocalDate(visibleDays[0]);
    const end = parseLocalDate(visibleDays[visibleDays.length - 1]);
    return `${start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${end.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
  }, [cursorDate, mode, visibleDays]);

  return (
    <div className="space-y-4">
      <GoogleCalendarConnectCard compact />

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Previous period"
            className="rounded-lg border border-[var(--border-subtle)] p-1.5 hover:bg-[var(--bg-elevated)]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setCursorDate(todayKey)}
            className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--bg-elevated)]"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => navigate(1)}
            aria-label="Next period"
            className="rounded-lg border border-[var(--border-subtle)] p-1.5 hover:bg-[var(--bg-elevated)]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <h2 className="ml-2 text-sm font-semibold sm:text-base">{headerLabel}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-[var(--bg-elevated)] p-0.5 text-xs font-medium">
            {(['day', 'week', 'month'] as CalendarMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-lg px-2.5 py-1 capitalize transition ${
                  mode === m
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleAutoPlanDay}
            disabled={aiPlanning}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            {aiPlanning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            AI Auto-Block Day
          </button>

          <button
            type="button"
            onClick={handleExportIcs}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
          >
            <Download className="h-3.5 w-3.5" />
            .ics
          </button>
          <button
            type="button"
            onClick={() => icsInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
          >
            <Upload className="h-3.5 w-3.5" />
            Import .ics
          </button>
          <input
            ref={icsInputRef}
            type="file"
            accept=".ics,text/calendar"
            className="hidden"
            onChange={handleImportIcs}
          />
        </div>
      </div>

      {/* Main Split: Time Grid + Draggable Task Dock */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        {/* Draggable Task Queue */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 lg:col-span-1">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Drag to Time-Block
            </h3>
            <CalendarIcon className="h-3.5 w-3.5 text-[var(--accent)]" />
          </div>
          <div className="max-h-[540px] space-y-1.5 overflow-y-auto pr-1">
            {unscheduledTasks.map((t) => (
              <div
                key={t.id}
                draggable
                onDragStart={() => setDraggingTaskId(t.id)}
                onDragEnd={() => setDraggingTaskId(null)}
                className="flex cursor-grab items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 px-2.5 py-2 text-xs hover:border-[var(--accent)]"
              >
                <button
                  type="button"
                  onClick={() => setSelectedTaskId(t.id)}
                  className="truncate text-left font-medium text-[var(--text-primary)]"
                >
                  {t.title}
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <span className="text-[10px] text-[var(--text-muted)]">{t.estimatedMinutes}m</span>
                  <button
                    type="button"
                    title="Quick schedule at 9:00 AM on selected date"
                    aria-label={`Quick schedule ${t.title}`}
                    onClick={() =>
                      void createTimeBlock({
                        taskId: t.id,
                        title: t.title,
                        date: cursorDate,
                        startMinutes: 9 * 60,
                        durationMinutes: Math.max(15, t.estimatedMinutes || 30),
                        color: '#4f46e5',
                        completed: false,
                      })
                    }
                    className="rounded p-0.5 text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Calendar Grid */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 lg:col-span-3 overflow-x-auto">
          {mode === 'month' ? (
            <div className="grid grid-cols-7 gap-1 min-w-[640px]">
              {(weekStartsOn === 0
                ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
                : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
              ).map((d) => (
                <div
                  key={d}
                  className="pb-2 text-center text-xs font-semibold text-[var(--text-muted)]"
                >
                  {d}
                </div>
              ))}
              {visibleDays.map((dayKey) => {
                const dayTasks = tasksForDay(dayKey);
                const dayBlocks = snapshot.timeBlocks.filter((b) => b.date === dayKey);
                const dayGoogle = googleEventsForDay(dayKey);
                const inMonth =
                  parseLocalDate(dayKey).getMonth() === parseLocalDate(cursorDate).getMonth();
                const isToday = dayKey === todayKey;

                return (
                  <div
                    key={dayKey}
                    onClick={() => {
                      setCursorDate(dayKey);
                      setMode('day');
                    }}
                    className={`min-h-[96px] cursor-pointer rounded-xl border p-1.5 text-xs transition ${
                      isToday
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]/30'
                        : 'border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]/40'
                    } ${!inMonth ? 'opacity-45' : ''}`}
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <span
                        className={`font-semibold ${
                          isToday ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {parseLocalDate(dayKey).getDate()}
                      </span>
                      {dayBlocks.length > 0 && (
                        <span className="text-[10px] text-[var(--accent)]">
                          {dayBlocks.length} blk
                        </span>
                      )}
                    </div>
                    <div className="space-y-1">
                      {dayGoogle.slice(0, 2).map((ev) => (
                        <div
                          key={ev.id}
                          className="truncate rounded bg-emerald-500/15 px-1.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300"
                          title={`Google Calendar: ${ev.summary}`}
                        >
                          {ev.summary}
                        </div>
                      ))}
                      {dayTasks.slice(0, 3).map((t) => (
                        <div
                          key={t.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTaskId(t.id);
                          }}
                          className="truncate rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-xs font-medium"
                        >
                          {t.title}
                        </div>
                      ))}
                      {dayTasks.length > 3 && (
                        <span className="text-xs text-[var(--text-muted)]">
                          +{dayTasks.length - 3} more
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="min-w-[540px]">
              {/* Day Column Headers */}
              <div
                className="grid border-b border-[var(--border-subtle)] pb-2 text-xs"
                style={{
                  gridTemplateColumns: `60px repeat(${visibleDays.length}, minmax(0, 1fr))`,
                }}
              >
                <div />
                {visibleDays.map((dayKey) => {
                  const d = parseLocalDate(dayKey);
                  const isToday = dayKey === todayKey;
                  const dueCount = tasksForDay(dayKey).length;
                  return (
                    <div key={dayKey} className="px-2 text-center">
                      <div
                        className={`font-semibold ${
                          isToday ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })}
                      </div>
                      {dueCount > 0 && (
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {dueCount} due
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Time Slots */}
              <div className="relative mt-1 max-h-[560px] overflow-y-auto">
                <div
                  className="grid"
                  style={{
                    gridTemplateColumns: `60px repeat(${visibleDays.length}, minmax(0, 1fr))`,
                  }}
                >
                  {/* Hour Labels */}
                  <div>
                    {HOURS.map((h) => (
                      <div
                        key={h}
                        style={{ height: HOUR_HEIGHT }}
                        className="pr-2 text-right text-[11px] text-[var(--text-muted)]"
                      >
                        {formatMinutes12h(h * 60)}
                      </div>
                    ))}
                  </div>

                  {/* Day Columns */}
                  {visibleDays.map((dayKey) => {
                    const dayBlocks = snapshot.timeBlocks.filter((b) => b.date === dayKey);
                    const dayGoogleTimed = googleEventsForDay(dayKey).filter((ev) => Boolean(ev.start.dateTime));
                    return (
                      <div
                        key={dayKey}
                        className="relative border-l border-[var(--border-subtle)]"
                      >
                        {HOURS.map((h) => (
                          <div
                            key={h}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => void handleDropOnHour(dayKey, h)}
                            style={{ height: HOUR_HEIGHT }}
                            className="border-b border-[var(--border-subtle)]/60 hover:bg-[var(--accent-soft)]/25 transition"
                          />
                        ))}

                        {/* Google Calendar Timed Events */}
                        {dayGoogleTimed.map((ev) => {
                          const startDt = new Date(ev.start.dateTime!);
                          const endDt = ev.end.dateTime ? new Date(ev.end.dateTime) : new Date(startDt.getTime() + 60 * 60_000);
                          const startMins = startDt.getHours() * 60 + startDt.getMinutes();
                          const durMins = Math.max(25, Math.round((endDt.getTime() - startDt.getTime()) / 60_000));
                          const offsetMins = startMins - HOURS[0] * 60;
                          const top = Math.max(0, (offsetMins / 60) * HOUR_HEIGHT);
                          const height = Math.max(26, (durMins / 60) * HOUR_HEIGHT);
                          return (
                            <div
                              key={ev.id}
                              style={{ top, height }}
                              className="absolute inset-x-1 z-10 flex flex-col justify-between overflow-hidden rounded-lg border-l-3 border-emerald-500 bg-emerald-500/15 px-2 py-1 text-xs shadow-xs"
                            >
                              <span className="truncate font-semibold text-emerald-800 dark:text-emerald-200">
                                {ev.summary}
                              </span>
                              <span className="text-xs text-emerald-700/80 dark:text-emerald-300/80">
                                {formatMinutes12h(startMins)} · Google
                              </span>
                            </div>
                          );
                        })}

                        {/* Positioned Time Blocks */}
                        {dayBlocks.map((block) => {
                          const offsetMins = block.startMinutes - HOURS[0] * 60;
                          const top = Math.max(0, (offsetMins / 60) * HOUR_HEIGHT);
                          const height = Math.max(24, (block.durationMinutes / 60) * HOUR_HEIGHT);

                          return (
                            <div
                              key={block.id}
                              draggable
                              onDragStart={() => setDraggingBlockId(block.id)}
                              onDragEnd={() => setDraggingBlockId(null)}
                              style={{
                                top,
                                height,
                                backgroundColor: `${block.color}22`,
                                borderLeft: `3px solid ${block.color}`,
                              }}
                              className="group absolute inset-x-1 z-10 flex flex-col justify-between overflow-hidden rounded-lg px-2 py-1 text-[11px] shadow-xs cursor-grab"
                            >
                              <div className="flex items-start justify-between gap-1">
                                <span
                                  onClick={() => {
                                    if (block.taskId) setSelectedTaskId(block.taskId);
                                  }}
                                  className="cursor-pointer font-semibold text-[var(--text-primary)] line-clamp-2"
                                >
                                  {block.title}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void deleteTimeBlock(block.id)}
                                  aria-label={`Remove time block ${block.title}`}
                                  className="opacity-0 group-hover:opacity-100 text-red-500"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                              <span className="text-[10px] text-[var(--text-muted)]">
                                {formatMinutes12h(block.startMinutes)} · {block.durationMinutes}m
                              </span>

                              {/* Resize Handle */}
                              <div
                                onMouseDown={(e) => startResizeBlock(e, block)}
                                title="Drag to resize duration"
                                className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize bg-transparent hover:bg-[var(--accent)]/35"
                              />
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
