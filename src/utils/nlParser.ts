import type { EnergyLevel, Priority, RecurrenceRule } from '../types/domain';
import type { ParsedTaskFields } from '../types/ai';
import { addDays, parseLocalDate, toLocalDateKey } from './dates';

const WEEKDAY_MAP: Record<string, number> = {
  sunday: 0, sun: 0,
  monday: 1, mon: 1,
  tuesday: 2, tue: 2, tues: 2,
  wednesday: 3, wed: 3,
  thursday: 4, thu: 4, thurs: 4,
  friday: 5, fri: 5,
  saturday: 6, sat: 6,
};

const ORDINAL_MAP: Record<string, number> = {
  '1st': 1, first: 1,
  '2nd': 2, second: 2,
  '3rd': 3, third: 3,
  '4th': 4, fourth: 4,
  last: -1,
};

function nextWeekdayDate(fromKey: string, targetDow: number, forceNextWeek = false): string {
  const d = parseLocalDate(fromKey);
  const current = d.getDay();
  let delta = (targetDow - current + 7) % 7;
  if (delta === 0 || forceNextWeek) {
    delta = delta === 0 ? 7 : delta + (forceNextWeek ? 7 : 0);
  }
  return addDays(fromKey, delta);
}

export function parseNaturalLanguageTask(
  rawInput: string,
  referenceDate: Date = new Date()
): ParsedTaskFields {
  let working = rawInput.trim();
  const todayKey = toLocalDateKey(referenceDate);

  let priority: Priority = 4;
  let dueDate: string | null = null;
  let dueTime: string | null = null;
  let deadline: string | null = null;
  let estimatedMinutes = 30;
  let energyLevel: EnergyLevel = 'medium';
  let recurrence: RecurrenceRule | null = null;
  let projectHint: string | null = null;
  const tags: string[] = [];

  // 1. Extract tags (#college, #work, etc.)
  working = working.replace(/(^|\s)#([a-zA-Z0-9_-]+)/g, (_m, lead, tag) => {
    const clean = tag.toLowerCase();
    if (!tags.includes(clean)) tags.push(clean);
    return lead;
  });

  // 2. Extract project hint (@Project or /Project)
  working = working.replace(/(^|\s)@([a-zA-Z0-9_-]+)/g, (_m, lead, proj) => {
    projectHint = proj;
    return lead;
  });

  // 3. Extract explicit priority (p1..p4 or high/medium/low/urgent priority)
  working = working.replace(/\b(p[1-4])\b/gi, (_m, p) => {
    priority = Number(p.slice(1)) as Priority;
    return '';
  });
  working = working.replace(/\b(urgent|critical)\s*(priority)?\b/gi, () => {
    priority = 1;
    return '';
  });
  working = working.replace(/\bhigh\s*priority\b/gi, () => {
    priority = 1;
    return '';
  });
  working = working.replace(/\bmedium\s*priority\b/gi, () => {
    priority = 2;
    return '';
  });
  working = working.replace(/\blow\s*priority\b/gi, () => {
    priority = 3;
    return '';
  });

  // 4. Extract duration (~45m, 1h, 90 min, for 2 hours)
  working = working.replace(/(?:~|\bfor\s+)?(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/gi, (_m, num, unit) => {
    const val = parseFloat(num);
    if (/^h/i.test(unit)) {
      estimatedMinutes = Math.max(5, Math.round(val * 60));
    } else {
      estimatedMinutes = Math.max(5, Math.round(val));
    }
    return '';
  });

  // 5. Extract recurrence ("every 2nd tuesday", "every weekday", "daily", "weekly", "every 3 days")
  const nthMatch = working.match(
    /\bevery\s+(1st|first|2nd|second|3rd|third|4th|fourth|last)\s+(sunday|sun|monday|mon|tuesday|tue|tues|wednesday|wed|thursday|thu|thurs|friday|fri|saturday|sat)\b/i
  );
  if (nthMatch) {
    recurrence = {
      frequency: 'nthWeekday',
      interval: 1,
      nthWeek: ORDINAL_MAP[nthMatch[1].toLowerCase()] ?? 1,
      nthWeekday: WEEKDAY_MAP[nthMatch[2].toLowerCase()] ?? 1,
    };
    working = working.replace(nthMatch[0], '');
  } else if (/\bevery\s+weekday(s)?\b/i.test(working)) {
    recurrence = { frequency: 'weekly', interval: 1, daysOfWeek: [1, 2, 3, 4, 5] };
    working = working.replace(/\bevery\s+weekday(s)?\b/i, '');
  } else {
    const everyIntervalMatch = working.match(/\bevery\s+(\d+)\s+(day|days|week|weeks|month|months)\b/i);
    if (everyIntervalMatch) {
      const interval = parseInt(everyIntervalMatch[1], 10);
      const unit = everyIntervalMatch[2].toLowerCase();
      recurrence = {
        frequency: unit.startsWith('day') ? 'daily' : unit.startsWith('week') ? 'weekly' : 'monthly',
        interval,
      };
      working = working.replace(everyIntervalMatch[0], '');
    } else if (/\b(every\s+day|daily)\b/i.test(working)) {
      recurrence = { frequency: 'daily', interval: 1 };
      working = working.replace(/\b(every\s+day|daily)\b/i, '');
    } else if (/\b(every\s+week|weekly)\b/i.test(working)) {
      recurrence = { frequency: 'weekly', interval: 1 };
      working = working.replace(/\b(every\s+week|weekly)\b/i, '');
    } else if (/\b(every\s+month|monthly)\b/i.test(working)) {
      recurrence = { frequency: 'monthly', interval: 1 };
      working = working.replace(/\b(every\s+month|monthly)\b/i, '');
    } else {
      const everyDayMatch = working.match(
        /\bevery\s+(sunday|sun|monday|mon|tuesday|tue|tues|wednesday|wed|thursday|thu|thurs|friday|fri|saturday|sat)\b/i
      );
      if (everyDayMatch) {
        const dow = WEEKDAY_MAP[everyDayMatch[1].toLowerCase()];
        recurrence = { frequency: 'weekly', interval: 1, daysOfWeek: [dow] };
        dueDate = nextWeekdayDate(todayKey, dow);
        working = working.replace(everyDayMatch[0], '');
      }
    }
  }

  // 6. Extract explicit deadline ("deadline friday" / "by 2026-12-10")
  const isoMatch = working.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    dueDate = isoMatch[1];
    working = working.replace(isoMatch[0], '');
  }

  // 7. Extract relative dates (today, tomorrow, next week, in N days, weekday names)
  if (!dueDate) {
    if (/\btoday\b/i.test(working)) {
      dueDate = todayKey;
      working = working.replace(/\btoday\b/i, '');
    } else if (/\b(tomorrow|tmrw|tom)\b/i.test(working)) {
      dueDate = addDays(todayKey, 1);
      working = working.replace(/\b(tomorrow|tmrw|tom)\b/i, '');
    } else if (/\bday after tomorrow\b/i.test(working)) {
      dueDate = addDays(todayKey, 2);
      working = working.replace(/\bday after tomorrow\b/i, '');
    } else if (/\bnext week\b/i.test(working)) {
      dueDate = addDays(todayKey, 7);
      working = working.replace(/\bnext week\b/i, '');
    } else {
      const inDaysMatch = working.match(/\bin\s+(\d+)\s+days?\b/i);
      if (inDaysMatch) {
        dueDate = addDays(todayKey, parseInt(inDaysMatch[1], 10));
        working = working.replace(inDaysMatch[0], '');
      } else {
        const weekdayMatch = working.match(
          /\b(next\s+)?(sunday|sun|monday|mon|tuesday|tue|tues|wednesday|wed|thursday|thu|thurs|friday|fri|saturday|sat)\b/i
        );
        if (weekdayMatch) {
          const isNext = Boolean(weekdayMatch[1]);
          const dow = WEEKDAY_MAP[weekdayMatch[2].toLowerCase()];
          dueDate = nextWeekdayDate(todayKey, dow, isNext);
          working = working.replace(weekdayMatch[0], '');
        }
      }
    }
  }

  if (recurrence && !dueDate) {
    dueDate = todayKey;
  }

  // 8. Extract time ("6pm", "6:30 pm", "18:00", "at 9am")
  const timeMatch = working.match(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i)
    || working.match(/\b(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (timeMatch) {
    let hour = parseInt(timeMatch[1], 10);
    const min = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
    const meridiem = timeMatch[3]?.toLowerCase();
    if (meridiem === 'pm' && hour < 12) hour += 12;
    if (meridiem === 'am' && hour === 12) hour = 0;
    if (hour >= 0 && hour <= 23 && min >= 0 && min <= 59) {
      dueTime = `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
      if (!dueDate) dueDate = todayKey;
      working = working.replace(timeMatch[0], '');
    }
  }

  // Clean stray punctuation/connectors left behind
  let title = working
    .replace(/\s*,\s*(?=,|$)/g, ' ')
    .replace(/^[\s,;-]+|[\s,;-]+$/g, '')
    .replace(/\s+(at|on|by)\s*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!title) {
    title = rawInput.trim();
  }

  // Infer energy level and smart defaults if not specified
  const lower = title.toLowerCase();
  if (/(study|assignment|architecture|design|code|debug|write|report|exam|presentation|deep)/.test(lower)) {
    energyLevel = 'high';
    if (estimatedMinutes === 30) estimatedMinutes = 60;
  } else if (/(email|call|pay|buy|clean|reply|water|laundry|grocer)/.test(lower)) {
    energyLevel = 'low';
    if (estimatedMinutes === 30) estimatedMinutes = 15;
  }

  if (/(submit|exam|deadline|urgent|bill|doctor|interview)/.test(lower) && priority === 4) {
    priority = 2;
  }

  if (dueDate && !deadline && /(submit|exam|assignment|deadline|invoice)/.test(lower)) {
    deadline = dueDate;
  }

  // Auto-infer tag from common keywords if none given
  if (tags.length === 0) {
    if (/(assignment|study|exam|lecture|dbms|college|homework)/.test(lower)) tags.push('study');
    else if (/(meeting|client|sprint|deploy|pr|review|report)/.test(lower)) tags.push('work');
    else if (/(gym|run|workout|doctor|health|meditate)/.test(lower)) tags.push('health');
  }

  return {
    title,
    priority,
    dueDate,
    dueTime,
    deadline,
    tags,
    projectHint,
    estimatedMinutes,
    energyLevel,
    recurrence,
    confidence: 0.9,
  };
}
