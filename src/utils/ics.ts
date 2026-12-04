import type { Task, TimeBlock } from '../types/domain';
import { createId } from './cn';
import { formatMinutesToTime, parseLocalDate, timeStringToMinutes, toLocalDateKey } from './dates';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIcsDate(dateKey: string, time?: string | null): string {
  const cleanDate = dateKey.replace(/-/g, '');
  if (!time) return cleanDate;
  const [h, m] = time.split(':').map(Number);
  return `${cleanDate}T${pad2(h || 0)}${pad2(m || 0)}00`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function unescapeIcsText(value: string): string {
  return value
    .replace(/\\n/g, '\n')
    .replace(/\\;/g, ';')
    .replace(/\\,/g, ',')
    .replace(/\\\\/g, '\\');
}

export function exportToIcs(tasks: Task[], timeBlocks: TimeBlock[]): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Cadence//AI Productivity Assistant//EN',
    'CALSCALE:GREGORIAN',
  ];

  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

  for (const task of tasks) {
    if (!task.dueDate) continue;
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:task-${task.id}@cadence.local`);
    lines.push(`DTSTAMP:${stamp}`);
    if (task.dueTime) {
      const startMin = timeStringToMinutes(task.dueTime);
      const endMin = Math.min(1439, startMin + (task.estimatedMinutes || 30));
      lines.push(`DTSTART:${toIcsDate(task.dueDate, task.dueTime)}`);
      lines.push(`DTEND:${toIcsDate(task.dueDate, formatMinutesToTime(endMin))}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${toIcsDate(task.dueDate)}`);
    }
    lines.push(`SUMMARY:${escapeIcsText(task.title)}`);
    if (task.description) {
      lines.push(`DESCRIPTION:${escapeIcsText(task.description)}`);
    }
    lines.push(`STATUS:${task.status === 'done' ? 'COMPLETED' : 'CONFIRMED'}`);
    lines.push('END:VEVENT');
  }

  for (const block of timeBlocks) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:block-${block.id}@cadence.local`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART:${toIcsDate(block.date, formatMinutesToTime(block.startMinutes))}`);
    lines.push(
      `DTEND:${toIcsDate(
        block.date,
        formatMinutesToTime(Math.min(1439, block.startMinutes + block.durationMinutes))
      )}`
    );
    lines.push(`SUMMARY:${escapeIcsText(`[TimeBlock] ${block.title}`)}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export interface ImportedIcsResult {
  tasks: Task[];
  timeBlocks: TimeBlock[];
}

function parseIcsDateTime(raw: string): { date: string; time: string | null } | null {
  const val = raw.trim().replace(/Z$/, '');
  const m = val.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?)?$/);
  if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  const time = m[4] ? `${m[4]}:${m[5]}` : null;
  return { date, time };
}

export function importFromIcs(icsContent: string): ImportedIcsResult {
  const unfolded = icsContent.replace(/\r?\n[ \t]/g, '');
  const rawLines = unfolded.split(/\r?\n/);

  const tasks: Task[] = [];
  const timeBlocks: TimeBlock[] = [];
  let inEvent = false;
  let current: Record<string, string> = {};
  const nowIso = new Date().toISOString();

  for (const line of rawLines) {
    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      current = {};
      continue;
    }
    if (line === 'END:VEVENT' && inEvent) {
      inEvent = false;
      const summary = unescapeIcsText(current.SUMMARY || 'Imported Event').trim();
      const description = unescapeIcsText(current.DESCRIPTION || '').trim();
      const dtStart = current.DTSTART ? parseIcsDateTime(current.DTSTART) : null;
      const dtEnd = current.DTEND ? parseIcsDateTime(current.DTEND) : null;

      let durationMinutes = 30;
      if (dtStart?.time && dtEnd?.time && dtStart.date === dtEnd.date) {
        const diff = timeStringToMinutes(dtEnd.time) - timeStringToMinutes(dtStart.time);
        if (diff > 0) durationMinutes = diff;
      }

      const date = dtStart?.date ?? toLocalDateKey(parseLocalDate(toLocalDateKey()));
      const taskId = createId();

      if (summary.startsWith('[TimeBlock]')) {
        const cleanTitle = summary.replace(/^\[TimeBlock\]\s*/, '');
        timeBlocks.push({
          id: createId(),
          taskId: null,
          title: cleanTitle,
          date,
          startMinutes: dtStart?.time ? timeStringToMinutes(dtStart.time) : 9 * 60,
          durationMinutes,
          color: '#4f46e5',
          completed: current.STATUS === 'COMPLETED',
          createdAt: nowIso,
        });
      } else {
        tasks.push({
          id: taskId,
          title: summary,
          description,
          priority: 3,
          status: current.STATUS === 'COMPLETED' ? 'done' : 'todo',
          projectId: 'inbox',
          sectionId: null,
          tags: ['imported'],
          startDate: date,
          dueDate: date,
          dueTime: dtStart?.time ?? null,
          deadline: null,
          estimatedMinutes: durationMinutes,
          energyLevel: 'medium',
          recurrence: null,
          subtasks: [],
          attachments: [],
          isPinned: false,
          isFavorite: false,
          order: tasks.length,
          postponeCount: 0,
          reminderMinutesBefore: null,
          completedAt: current.STATUS === 'COMPLETED' ? nowIso : null,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
      continue;
    }

    if (inEvent) {
      const idx = line.indexOf(':');
      if (idx > 0) {
        const rawKey = line.slice(0, idx).split(';')[0].toUpperCase();
        const val = line.slice(idx + 1);
        current[rawKey] = val;
      }
    }
  }

  return { tasks, timeBlocks };
}
