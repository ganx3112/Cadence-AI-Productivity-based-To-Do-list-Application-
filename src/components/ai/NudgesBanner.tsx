import React, { useMemo } from 'react';
import { AlertTriangle, Calendar, Sparkles } from 'lucide-react';
import { aiService } from '../../services/ai/AIService';
import { useAppStore } from '../../store/useAppStore';
import { getOverdueAndNeglectedTasks } from '../../utils/analytics';
import { createId } from '../../utils/cn';
import { toLocalDateKey } from '../../utils/dates';

interface NudgesBannerProps {
  onOpenReschedule: () => void;
}

export const NudgesBanner: React.FC<NudgesBannerProps> = ({ onOpenReschedule }) => {
  const { snapshot, aiSettings, updateTask, pushToast } = useAppStore();
  const todayKey = toLocalDateKey();

  const { overdue, neglected, totalOpenMinutesToday } = useMemo(
    () => getOverdueAndNeglectedTasks(snapshot.tasks, todayKey),
    [snapshot.tasks, todayKey]
  );

  const capacityMins = Math.max(
    60,
    (snapshot.preferences.workEndHour - snapshot.preferences.workStartHour) * 60
  );
  const overloaded = totalOpenMinutesToday > capacityMins * 1.1;

  if (overdue.length === 0 && neglected.length === 0 && !overloaded) {
    return null;
  }

  const firstNeglected = neglected[0];

  const handleBreakDownNeglected = async () => {
    if (!firstNeglected) return;
    const res = await aiService.breakDownTask(firstNeglected, aiSettings);
    await updateTask(firstNeglected.id, {
      subtasks: [
        ...firstNeglected.subtasks,
        ...res.data.map((title, idx) => ({
          id: createId(),
          title,
          completed: false,
          order: firstNeglected.subtasks.length + idx,
        })),
      ],
    });
    pushToast(`Broke down "${firstNeglected.title}" into ${res.data.length} small steps`, true);
  };

  return (
    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/8 p-3.5 text-sm">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <div className="space-y-0.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              Gentle AI Productivity Nudge
            </p>
            <p className="text-[var(--text-secondary)]">
              {overdue.length > 0 && `${overdue.length} overdue task(s). `}
              {firstNeglected &&
                `"${firstNeglected.title}" has been postponed ${firstNeglected.postponeCount} times. `}
              {overloaded &&
                `Today's load (${Math.round(totalOpenMinutesToday / 60 * 10) / 10}h) exceeds your ${Math.round(
                  capacityMins / 60
                )}h work window.`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {overdue.length > 0 && (
            <button
              type="button"
              onClick={onOpenReschedule}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/25"
            >
              <Calendar className="h-3.5 w-3.5" />
              Smart Reschedule
            </button>
          )}
          {firstNeglected && firstNeglected.subtasks.length === 0 && (
            <button
              type="button"
              onClick={() => void handleBreakDownNeglected()}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--accent)] hover:opacity-90"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Break Down Stuck Task
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
