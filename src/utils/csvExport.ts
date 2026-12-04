import type { Priority, Task } from '../types/domain';
import type { ExportBundle } from '../types/storage';
import { createId } from './cn';

function escapeCsvCell(val: string | number | boolean | null | undefined): string {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function tasksToCsv(tasks: Task[], projectMap: Record<string, string>): string {
  const headers = [
    'ID',
    'Title',
    'Description',
    'Priority',
    'Status',
    'Project',
    'Tags',
    'StartDate',
    'DueDate',
    'DueTime',
    'Deadline',
    'EstimatedMinutes',
    'EnergyLevel',
    'CompletedAt',
  ];
  const rows = [headers.join(',')];
  for (const t of tasks) {
    rows.push(
      [
        escapeCsvCell(t.id),
        escapeCsvCell(t.title),
        escapeCsvCell(t.description),
        escapeCsvCell(`P${t.priority}`),
        escapeCsvCell(t.status),
        escapeCsvCell(projectMap[t.projectId] || 'Inbox'),
        escapeCsvCell(t.tags.join(';')),
        escapeCsvCell(t.startDate),
        escapeCsvCell(t.dueDate),
        escapeCsvCell(t.dueTime),
        escapeCsvCell(t.deadline),
        escapeCsvCell(t.estimatedMinutes),
        escapeCsvCell(t.energyLevel),
        escapeCsvCell(t.completedAt),
      ].join(',')
    );
  }
  return rows.join('\n');
}

function parseCsvRow(line: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur);
  return cells;
}

export function csvToTasks(csvText: string): Task[] {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = parseCsvRow(lines[0]).map((h) => h.trim().toLowerCase());
  const nowIso = new Date().toISOString();
  const tasks: Task[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvRow(lines[i]);
    const get = (name: string) => {
      const idx = headers.indexOf(name.toLowerCase());
      return idx >= 0 ? (cols[idx] ?? '').trim() : '';
    };
    const title = get('title');
    if (!title) continue;
    const rawP = get('priority').replace(/^p/i, '');
    const pNum = Number(rawP);
    const priority: Priority = [1, 2, 3, 4].includes(pNum) ? (pNum as Priority) : 4;
    const statusRaw = get('status');
    const status = statusRaw === 'done' || statusRaw === 'in_progress' ? statusRaw : 'todo';

    tasks.push({
      id: get('id') || createId(),
      title,
      description: get('description'),
      priority,
      status,
      projectId: 'inbox',
      sectionId: null,
      tags: get('tags') ? get('tags').split(/[;|]/).map((s) => s.trim()).filter(Boolean) : [],
      startDate: get('startdate') || null,
      dueDate: get('duedate') || null,
      dueTime: get('duetime') || null,
      deadline: get('deadline') || null,
      estimatedMinutes: Number(get('estimatedminutes')) || 30,
      energyLevel: (['low', 'medium', 'high'].includes(get('energylevel'))
        ? get('energylevel')
        : 'medium') as Task['energyLevel'],
      recurrence: null,
      subtasks: [],
      attachments: [],
      isPinned: false,
      isFavorite: false,
      order: i - 1,
      postponeCount: 0,
      reminderMinutesBefore: null,
      completedAt: get('completedat') || (status === 'done' ? nowIso : null),
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }
  return tasks;
}

export function validateExportBundle(raw: unknown): raw is ExportBundle {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  if (obj.app !== 'cadence' || !obj.data || typeof obj.data !== 'object') return false;
  const data = obj.data as Record<string, unknown>;
  return Array.isArray(data.tasks) && Array.isArray(data.projects);
}
