import type {
  AIChatMessage,
  DailyPlanResult,
  ParsedTaskFields,
  ProductivityInsightsReport,
  ProposedTaskAction,
  RescheduleProposal,
  ScheduleDiffItem,
  ScheduledSlot,
  TaskSuggestions,
} from '../../types/ai';
import type { Project, Task, TimeBlock, UserPreferences } from '../../types/domain';
import { buildTimeSeriesMetrics, getOverdueAndNeglectedTasks } from '../../utils/analytics';
import { createId } from '../../utils/cn';
import { addDays, formatMinutesToTime, toLocalDateKey } from '../../utils/dates';
import { parseNaturalLanguageTask } from '../../utils/nlParser';
import type { ChatResponsePayload, IAIProvider, WorkspaceAIContext } from './IAIProvider';

export class HeuristicAIProvider implements IAIProvider {
  readonly id = 'heuristic' as const;

  async parseNaturalLanguage(input: string, projects: Project[]): Promise<ParsedTaskFields> {
    const parsed = parseNaturalLanguageTask(input);
    if (parsed.projectHint) {
      const match = projects.find((p) =>
        p.name.toLowerCase().includes(parsed.projectHint!.toLowerCase())
      );
      if (match) parsed.projectHint = match.name;
    }
    return parsed;
  }

  async parseBrainDump(paragraph: string, projects: Project[]): Promise<ParsedTaskFields[]> {
    const rawChunks = paragraph
      .split(/\n+|(?<=[.!?])\s+|;\s+|\bthen\b/i)
      .map((s) => s.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter((s) => s.length >= 3);

    const results: ParsedTaskFields[] = [];
    for (const chunk of rawChunks) {
      results.push(await this.parseNaturalLanguage(chunk, projects));
    }
    return results;
  }

  async suggestTaskMetadata(
    title: string,
    description: string,
    projects: Project[]
  ): Promise<TaskSuggestions> {
    const combined = `${title} ${description}`.trim();
    const parsed = parseNaturalLanguageTask(combined);
    const lower = combined.toLowerCase();

    let suggestedProjectId: string | null = null;
    for (const p of projects) {
      if (p.isFolder) continue;
      const pLower = p.name.toLowerCase();
      if (lower.includes(pLower)) {
        suggestedProjectId = p.id;
        break;
      }
      if (pLower.includes('study') && /(dbms|exam|study|course|lecture|assignment|college)/.test(lower)) {
        suggestedProjectId = p.id;
        break;
      }
      if (pLower.includes('work') || pLower.includes('launch') || pLower.includes('product')) {
        if (/(spec|api|deploy|meeting|client|demo|sprint|report)/.test(lower)) {
          suggestedProjectId = p.id;
          break;
        }
      }
      if (pLower.includes('personal') || pLower.includes('health')) {
        if (/(gym|run|grocer|doctor|dentist|clean|bill|budget)/.test(lower)) {
          suggestedProjectId = p.id;
          break;
        }
      }
    }

    const bestTimeWindow =
      parsed.energyLevel === 'high'
        ? '09:00–12:00 (Deep Focus Window)'
        : parsed.energyLevel === 'low'
        ? '15:30–17:30 (Low-Energy Batch)'
        : '13:30–15:30 (Steady Afternoon)';

    return {
      priority: parsed.priority,
      estimatedMinutes: parsed.estimatedMinutes,
      energyLevel: parsed.energyLevel,
      tags: parsed.tags,
      suggestedProjectId,
      bestTimeWindow,
      rationale: `Heuristic estimate based on "${parsed.energyLevel}" cognitive load keywords and urgency signals.`,
    };
  }

  async breakDownTask(
    task: Pick<Task, 'title' | 'description' | 'estimatedMinutes'>
  ): Promise<string[]> {
    const lower = `${task.title} ${task.description}`.toLowerCase();

    if (/(assignment|lab|homework|paper|essay|thesis|study|exam)/.test(lower)) {
      return [
        'Review requirements, rubric, and grading criteria',
        'Gather lecture notes, references, and outline key sections',
        'Complete core draft / problem solutions',
        'Verify edge cases, formatting, and citations',
        'Final proofread and submit before deadline',
      ];
    }
    if (/(architecture|api|code|feature|bug|deploy|build|app|refactor)/.test(lower)) {
      return [
        'Clarify scope, inputs/outputs, and acceptance criteria',
        'Design interface / data flow and check edge cases',
        'Implement core logic in small verifiable steps',
        'Write unit/integration tests and fix any regressions',
        'Review diff, update docs, and verify build',
      ];
    }
    if (/(presentation|slides|demo|pitch|meeting)/.test(lower)) {
      return [
        'Define key takeaway and target audience',
        'Outline 5–7 slide narrative structure',
        'Draft slides with clear visuals and concise metrics',
        'Run a 5-minute timed dry run and refine pacing',
      ];
    }
    if (/(clean|organize|trip|plan|event|errand|budget)/.test(lower)) {
      return [
        'List everything required and gather supplies/info',
        'Handle highest-impact item first (15-min sprint)',
        'Finish remaining checklist items and confirm completion',
      ];
    }

    const targetSteps = task.estimatedMinutes >= 60 ? 4 : 3;
    const base = [
      `Define clear outcome & gather materials for "${task.title}"`,
      'Execute the main work block (first 70%)',
      'Review quality, polish details, and wrap up',
      'Confirm delivery / log next follow-up if needed',
    ];
    return base.slice(0, targetSteps);
  }

  async generateDailyPlan(
    tasks: Task[],
    existingBlocks: TimeBlock[],
    prefs: UserPreferences,
    dateKey: string
  ): Promise<DailyPlanResult> {
    const workStart = prefs.workStartHour * 60;
    const workEnd = prefs.workEndHour * 60;

    // Collect occupied intervals for dateKey
    const occupied = existingBlocks
      .filter((b) => b.date === dateKey)
      .map((b) => ({ start: b.startMinutes, end: b.startMinutes + b.durationMinutes }))
      .sort((a, b) => a.start - b.start);

    // Find open intervals >= 15 min
    const gaps: Array<{ start: number; end: number }> = [];
    let cursor = workStart;
    for (const occ of occupied) {
      if (occ.start > cursor) {
        gaps.push({ start: cursor, end: Math.min(occ.start, workEnd) });
      }
      cursor = Math.max(cursor, occ.end);
    }
    if (cursor < workEnd) {
      gaps.push({ start: cursor, end: workEnd });
    }

    const candidates = tasks
      .filter((t) => t.status !== 'done' && (!t.dueDate || t.dueDate <= dateKey))
      .sort((a, b) => {
        if (a.priority !== b.priority) return a.priority - b.priority;
        const aDue = a.dueDate ?? '9999-12-31';
        const bDue = b.dueDate ?? '9999-12-31';
        if (aDue !== bDue) return aDue.localeCompare(bDue);
        return b.energyLevel === 'high' ? -1 : 1;
      });

    const slots: ScheduledSlot[] = [];
    const unscheduledTaskIds: string[] = [];

    const alreadyBlockedTaskIds = new Set(
      existingBlocks.filter((b) => b.date === dateKey && b.taskId).map((b) => b.taskId!)
    );

    for (const task of candidates) {
      if (alreadyBlockedTaskIds.has(task.id)) continue;
      const dur = Math.max(15, Math.min(180, task.estimatedMinutes || 30));

      // Prefer morning gap for high energy when peakEnergyWindow is morning
      let chosenGapIdx = -1;
      if (task.energyLevel === 'high' && prefs.peakEnergyWindow === 'morning') {
        chosenGapIdx = gaps.findIndex((g) => g.end - g.start >= dur && g.start < 13 * 60);
      } else if (task.energyLevel === 'low') {
        chosenGapIdx = gaps.findIndex((g) => g.end - g.start >= dur && g.start >= 14 * 60);
      }
      if (chosenGapIdx === -1) {
        chosenGapIdx = gaps.findIndex((g) => g.end - g.start >= dur);
      }

      if (chosenGapIdx !== -1) {
        const gap = gaps[chosenGapIdx];
        const startMinutes = gap.start;
        slots.push({
          taskId: task.id,
          taskTitle: task.title,
          date: dateKey,
          startMinutes,
          durationMinutes: dur,
          reason:
            task.priority === 1
              ? 'P1 urgent task placed in earliest aligned focus gap'
              : `Matched ${task.energyLevel}-energy task (${dur}m) to open slot`,
        });
        // Leave 10m buffer between scheduled blocks
        gap.start += dur + 10;
        if (gap.end - gap.start < 15) {
          gaps.splice(chosenGapIdx, 1);
        }
      } else {
        unscheduledTaskIds.push(task.id);
      }
    }

    const totalMinutes = slots.reduce((s, x) => s + x.durationMinutes, 0);
    return {
      summary:
        slots.length > 0
          ? `Scheduled ${slots.length} priority tasks (${totalMinutes} mins total) around your existing time blocks.`
          : 'No unblocked tasks fit inside your remaining work hours today.',
      slots,
      unscheduledTaskIds,
      tips: [
        `Peak energy window is set to ${prefs.peakEnergyWindow}; high-focus tasks are prioritized there.`,
        unscheduledTaskIds.length > 0
          ? `${unscheduledTaskIds.length} task(s) did not fit today — consider deferring P3/P4 items to tomorrow.`
          : 'You have healthy buffer time between blocks.',
      ],
    };
  }

  async smartReschedule(
    scenario: string,
    tasks: Task[],
    _existingBlocks: TimeBlock[],
    prefs: UserPreferences,
    todayKey: string
  ): Promise<RescheduleProposal> {
    const lower = scenario.toLowerCase();
    const isSickTomorrow = /sick\s*tomorrow|out\s*tomorrow|off\s*tomorrow/.test(lower);
    const isSickToday = /sick\s*today|exhausted|burnout|rest\s*today/.test(lower);
    const lostHoursMatch = lower.match(/lost\s+(\d+(?:\.\d+)?)\s*h/);
    const onlyHoursMatch = lower.match(/only\s+(\d+(?:\.\d+)?)\s*h/);

    let availableTodayMinutes = (prefs.workEndHour - prefs.workStartHour) * 60;
    if (lostHoursMatch) {
      availableTodayMinutes = Math.max(60, availableTodayMinutes - parseFloat(lostHoursMatch[1]) * 60);
    } else if (onlyHoursMatch) {
      availableTodayMinutes = Math.max(30, parseFloat(onlyHoursMatch[1]) * 60);
    } else if (isSickToday) {
      availableTodayMinutes = 0;
    }

    const openTasks = tasks
      .filter((t) => t.status !== 'done')
      .sort((a, b) => a.priority - b.priority);

    const changes: ScheduleDiffItem[] = [];
    const droppedOrDeferredIds: string[] = [];

    let usedToday = 0;
    let tomorrowOffset = 1;
    if (isSickTomorrow) tomorrowOffset = 2;

    const targetOverflowDate = addDays(todayKey, tomorrowOffset);
    let overflowCursorMinutes = prefs.workStartHour * 60;
    let currentOverflowDay = isSickToday ? addDays(todayKey, 1) : targetOverflowDate;

    for (const task of openTasks) {
      const dur = task.estimatedMinutes || 30;
      const isDueTodayOrOverdue = !task.dueDate || task.dueDate <= todayKey;

      if (isSickTomorrow && task.dueDate === addDays(todayKey, 1)) {
        const afterTime = formatMinutesToTime(overflowCursorMinutes);
        changes.push({
          taskId: task.id,
          taskTitle: task.title,
          beforeDate: task.dueDate,
          beforeTime: task.dueTime,
          afterDate: addDays(todayKey, 2),
          afterTime,
          estimatedMinutes: dur,
          reason: 'Moved off tomorrow so you can recover',
        });
        overflowCursorMinutes += dur + 15;
        if (overflowCursorMinutes > prefs.workEndHour * 60) {
          overflowCursorMinutes = prefs.workStartHour * 60;
        }
        continue;
      }

      if (isDueTodayOrOverdue) {
        if (usedToday + dur <= availableTodayMinutes && (task.priority <= 2 || !lostHoursMatch)) {
          usedToday += dur;
          if (task.dueDate && task.dueDate < todayKey) {
            changes.push({
              taskId: task.id,
              taskTitle: task.title,
              beforeDate: task.dueDate,
              beforeTime: task.dueTime,
              afterDate: todayKey,
              afterTime: task.dueTime || formatMinutesToTime(prefs.workStartHour * 60 + usedToday - dur),
              estimatedMinutes: dur,
              reason: 'Overdue priority item pulled into remaining capacity today',
            });
          }
        } else {
          const afterTime = formatMinutesToTime(overflowCursorMinutes);
          changes.push({
            taskId: task.id,
            taskTitle: task.title,
            beforeDate: task.dueDate,
            beforeTime: task.dueTime,
            afterDate: currentOverflowDay,
            afterTime,
            estimatedMinutes: dur,
            reason: isSickToday
              ? 'Deferred to recovery day while keeping P1 tasks first'
              : 'Moved to next open day due to reduced capacity today',
          });
          droppedOrDeferredIds.push(task.id);
          overflowCursorMinutes += dur + 15;
          if (overflowCursorMinutes >= prefs.workEndHour * 60) {
            overflowCursorMinutes = prefs.workStartHour * 60;
            currentOverflowDay = addDays(currentOverflowDay, 1);
          }
        }
      }
    }

    return {
      scenarioSummary: `Adjusted schedule for: "${scenario}"`,
      changes,
      droppedOrDeferredIds,
      advice:
        changes.length > 0
          ? `Protected your highest-priority work and shifted ${changes.length} item(s) cleanly without overloading tomorrow.`
          : 'Your current schedule already fits comfortably within this constraint.',
    };
  }

  async chatWithAssistant(
    message: string,
    _history: AIChatMessage[],
    context: WorkspaceAIContext
  ): Promise<ChatResponsePayload> {
    const lower = message.toLowerCase().trim();
    const proposedActions: ProposedTaskAction[] = [];

    // Check if user wants to create a task
    if (/^(add|create|remind me to|new task|schedule)\b/i.test(lower)) {
      const cleaned = message.replace(/^(add|create|new task|schedule)\s*(a\s*task\s*(to)?)?/i, '').trim();
      const parsed = parseNaturalLanguageTask(cleaned || message);
      proposedActions.push({
        id: createId(),
        type: 'create_task',
        summary: `Create task "${parsed.title}" (P${parsed.priority}${parsed.dueDate ? `, due ${parsed.dueDate}` : ''})`,
        payload: {
          title: parsed.title,
          priority: parsed.priority,
          dueDate: parsed.dueDate,
          dueTime: parsed.dueTime,
          tags: parsed.tags,
          estimatedMinutes: parsed.estimatedMinutes,
          energyLevel: parsed.energyLevel,
          recurrence: parsed.recurrence,
        },
      });
      return {
        reply: `I've drafted a structured task from your request. Review and click **Apply** to add it to your workspace (you can undo anytime).`,
        proposedActions,
      };
    }

    // Check if user wants to complete a task
    if (/^(complete|finish|mark done|done with)\b/i.test(lower)) {
      const query = lower.replace(/^(complete|finish|mark done|done with)\s*/i, '').trim();
      const match = context.tasks.find(
        (t) => t.status !== 'done' && t.title.toLowerCase().includes(query)
      );
      if (match) {
        proposedActions.push({
          id: createId(),
          type: 'complete_task',
          summary: `Mark "${match.title}" as completed`,
          payload: { taskId: match.id },
        });
        return {
          reply: `Found "${match.title}". Confirm below to mark it complete.`,
          proposedActions,
        };
      }
    }

    // Check if user asks what to focus on today
    const { overdue, neglected, totalOpenMinutesToday } = getOverdueAndNeglectedTasks(
      context.tasks,
      context.todayKey
    );
    const todayOpen = context.tasks
      .filter((t) => t.status !== 'done' && t.dueDate === context.todayKey)
      .sort((a, b) => a.priority - b.priority);

    if (/focus|today|what should i do|plan|priorit/i.test(lower)) {
      const top = todayOpen.slice(0, 3);
      const listText = top.length
        ? top.map((t, idx) => `${idx + 1}. **${t.title}** (P${t.priority}, ~${t.estimatedMinutes}m)`).join('\n')
        : 'You have no open tasks scheduled for today!';
      return {
        reply: `Here is your top focus queue for today (${Math.round(totalOpenMinutesToday / 60 * 10) / 10}h total planned):\n\n${listText}\n\n${
          overdue.length > 0 ? `Note: You also have **${overdue.length} overdue** task(s).` : ''
        }`,
        proposedActions,
      };
    }

    if (/reschedule|overdue|postpone|move overdue/i.test(lower) && overdue.length > 0) {
      for (const t of overdue.slice(0, 5)) {
        proposedActions.push({
          id: createId(),
          type: 'reschedule_task',
          summary: `Move overdue "${t.title}" to Today (${context.todayKey})`,
          payload: { taskId: t.id, dueDate: context.todayKey },
        });
      }
      return {
        reply: `You have ${overdue.length} overdue task(s). I prepared quick actions to bring the top ones to Today.`,
        proposedActions,
      };
    }

    // General status summary
    const openCount = context.tasks.filter((t) => t.status !== 'done').length;
    const doneToday = context.tasks.filter(
      (t) => t.status === 'done' && t.completedAt && toLocalDateKey(new Date(t.completedAt)) === context.todayKey
    ).length;

    return {
      reply: `Workspace snapshot (Offline Assistant): You have **${openCount} open tasks** (${todayOpen.length} due today, ${overdue.length} overdue, ${neglected.length} postponed 2+ times) and completed **${doneToday}** task(s) today.\n\nTry asking me:\n- *"Add task Prepare sprint review tomorrow 3pm P1 #work"*\n- *"What should I focus on today?"*\n- *"Move overdue tasks to today"*`,
      proposedActions,
    };
  }

  async generateInsightsReport(context: WorkspaceAIContext): Promise<ProductivityInsightsReport> {
    const series = buildTimeSeriesMetrics(context.tasks, context.focusSessions, 7, context.todayKey);
    const weeklyCompleted = series.reduce((s, d) => s + d.completed, 0);
    const weeklyFocusMin = series.reduce((s, d) => s + d.focusMinutes, 0);
    const { overdue, neglected, totalOpenMinutesToday } = getOverdueAndNeglectedTasks(
      context.tasks,
      context.todayKey
    );

    const capacityMins = Math.max(60, (context.preferences.workEndHour - context.preferences.workStartHour) * 60);
    const isOvercommitted = totalOpenMinutesToday > capacityMins * 1.1;

    const warnings: string[] = [];
    if (isOvercommitted) {
      warnings.push(
        `Overcommitment alert: Today's tasks total ${Math.round(totalOpenMinutesToday / 60 * 10) / 10}h vs your ${Math.round(capacityMins / 60)}h work window.`
      );
    }
    if (neglected.length > 0) {
      warnings.push(
        `Procrastination trend: ${neglected.length} task(s) have been postponed 2+ times (e.g. "${neglected[0].title}").`
      );
    }
    if (overdue.length > 3) {
      warnings.push(`${overdue.length} tasks are overdue — run Smart Reschedule to clear backlog stress.`);
    }

    return {
      headline:
        weeklyCompleted >= 5
          ? `Strong momentum: ${weeklyCompleted} tasks completed this week`
          : `Steady pace: ${weeklyCompleted} tasks completed in the last 7 days`,
      summary: `Over the past 7 days you completed ${weeklyCompleted} task(s) and logged ${weeklyFocusMin} minutes of deep Pomodoro focus. ${
        warnings.length === 0
          ? 'Your workload balance looks sustainable.'
          : 'There are a few workload signals worth addressing below.'
      }`,
      patterns: [
        `Peak energy preference: ${context.preferences.peakEnergyWindow} — keep P1 tasks anchored there.`,
        `Active habits tracked: ${context.habits.length}.`,
      ],
      warnings,
      recommendations: [
        neglected.length > 0
          ? `Use 1-click AI Breakdown on "${neglected[0].title}" to lower friction and start with a 10-minute step.`
          : 'Batch low-energy admin tasks into a single afternoon 30-minute block.',
        'Reserve 20% unscheduled buffer in your daily calendar for unexpected disruptions.',
      ],
    };
  }
}
