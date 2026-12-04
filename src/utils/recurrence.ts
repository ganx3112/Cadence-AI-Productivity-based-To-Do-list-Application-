import type { RecurrenceRule } from '../types/domain';
import { addDays, parseLocalDate, toLocalDateKey } from './dates';

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ORDINALS: Record<number, string> = { 1: '1st', 2: '2nd', 3: '3rd', 4: '4th', '-1': 'last' };

export function describeRecurrence(rule: RecurrenceRule | null): string {
  if (!rule) return '';
  const interval = Math.max(1, rule.interval || 1);

  switch (rule.frequency) {
    case 'daily':
      return interval === 1 ? 'Every day' : `Every ${interval} days`;
    case 'weekly': {
      const days = rule.daysOfWeek?.length
        ? ` on ${rule.daysOfWeek.map((d) => WEEKDAY_NAMES[d]).join(', ')}`
        : '';
      return interval === 1 ? `Weekly${days}` : `Every ${interval} weeks${days}`;
    }
    case 'monthly':
      return interval === 1 ? 'Monthly' : `Every ${interval} months`;
    case 'yearly':
      return interval === 1 ? 'Yearly' : `Every ${interval} years`;
    case 'nthWeekday': {
      const ord = ORDINALS[rule.nthWeek ?? 1] ?? `${rule.nthWeek}th`;
      const day = WEEKDAY_NAMES[rule.nthWeekday ?? 1] ?? 'Mon';
      return interval === 1
        ? `Every ${ord} ${day} of the month`
        : `Every ${interval} months on the ${ord} ${day}`;
    }
    default:
      return 'Recurring';
  }
}

export function getNthWeekdayInMonth(
  year: number,
  monthIndex0: number,
  nthWeek: number,
  weekday: number
): Date {
  if (nthWeek === -1) {
    const lastDay = new Date(year, monthIndex0 + 1, 0);
    const diff = (lastDay.getDay() - weekday + 7) % 7;
    lastDay.setDate(lastDay.getDate() - diff);
    return lastDay;
  }
  const firstDay = new Date(year, monthIndex0, 1);
  const offset = (weekday - firstDay.getDay() + 7) % 7;
  const dayOfMonth = 1 + offset + (nthWeek - 1) * 7;
  const candidate = new Date(year, monthIndex0, dayOfMonth);
  // If 5th doesn't exist, clamp to last matching weekday in month
  if (candidate.getMonth() !== monthIndex0) {
    return getNthWeekdayInMonth(year, monthIndex0, -1, weekday);
  }
  return candidate;
}

export function getNextOccurrence(currentDateKey: string, rule: RecurrenceRule): string | null {
  const interval = Math.max(1, rule.interval || 1);
  const base = parseLocalDate(currentDateKey);
  let nextKey: string;

  switch (rule.frequency) {
    case 'daily': {
      nextKey = addDays(currentDateKey, interval);
      break;
    }
    case 'weekly': {
      const days = rule.daysOfWeek && rule.daysOfWeek.length > 0
        ? [...rule.daysOfWeek].sort((a, b) => a - b)
        : [base.getDay()];

      const currentDow = base.getDay();
      const laterThisWeek = days.find((d) => d > currentDow);
      if (laterThisWeek !== undefined) {
        nextKey = addDays(currentDateKey, laterThisWeek - currentDow);
      } else {
        const daysUntilSunday = 7 - currentDow;
        const firstDayNextCycle = days[0];
        const totalDays = daysUntilSunday + (interval - 1) * 7 + firstDayNextCycle;
        nextKey = addDays(currentDateKey, totalDays);
      }
      break;
    }
    case 'monthly': {
      const targetDay = rule.dayOfMonth ?? base.getDate();
      const targetMonth = base.getMonth() + interval;
      const candidate = new Date(base.getFullYear(), targetMonth, 1);
      const maxDay = new Date(candidate.getFullYear(), candidate.getMonth() + 1, 0).getDate();
      candidate.setDate(Math.min(targetDay, maxDay));
      nextKey = toLocalDateKey(candidate);
      break;
    }
    case 'yearly': {
      const candidate = new Date(base.getFullYear() + interval, base.getMonth(), base.getDate());
      nextKey = toLocalDateKey(candidate);
      break;
    }
    case 'nthWeekday': {
      const nth = rule.nthWeek ?? 1;
      const wd = rule.nthWeekday ?? base.getDay();
      const targetMonthDate = new Date(base.getFullYear(), base.getMonth() + interval, 1);
      const candidate = getNthWeekdayInMonth(
        targetMonthDate.getFullYear(),
        targetMonthDate.getMonth(),
        nth,
        wd
      );
      nextKey = toLocalDateKey(candidate);
      break;
    }
    default:
      nextKey = addDays(currentDateKey, 1);
  }

  if (rule.endDate && nextKey > rule.endDate) {
    return null;
  }
  return nextKey;
}

export function doesRecurrenceOccurOn(
  anchorDateKey: string,
  targetDateKey: string,
  rule: RecurrenceRule
): boolean {
  if (targetDateKey < anchorDateKey) return false;
  if (rule.endDate && targetDateKey > rule.endDate) return false;
  if (targetDateKey === anchorDateKey) return true;

  let cursor: string | null = anchorDateKey;
  let guard = 0;
  while (cursor && cursor < targetDateKey && guard < 400) {
    cursor = getNextOccurrence(cursor, rule);
    if (cursor === targetDateKey) return true;
    guard++;
  }
  return false;
}
