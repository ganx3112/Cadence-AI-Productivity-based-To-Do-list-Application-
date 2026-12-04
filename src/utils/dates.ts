export function toLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDate(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

export function addDays(dateKey: string, days: number): string {
  const d = parseLocalDate(dateKey);
  d.setDate(d.getDate() + days);
  return toLocalDateKey(d);
}

export function diffDays(fromKey: string, toKey: string): number {
  const a = parseLocalDate(fromKey).getTime();
  const b = parseLocalDate(toKey).getTime();
  return Math.round((b - a) / 86400000);
}

export function formatMinutesToTime(minutes: number): string {
  const clamped = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatMinutes12h(minutes: number): string {
  const clamped = ((minutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(clamped / 60);
  const m = clamped % 60;
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

export function timeStringToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function formatFriendlyDate(dateKey: string | null, todayKey: string = toLocalDateKey()): string {
  if (!dateKey) return '';
  const diff = diffDays(todayKey, dateKey);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  const d = parseLocalDate(dateKey);
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() !== parseLocalDate(todayKey).getFullYear() ? 'numeric' : undefined,
  });
}

export function getStartOfWeek(dateKey: string, weekStartsOn: 0 | 1 = 1): string {
  const d = parseLocalDate(dateKey);
  const day = d.getDay();
  const diff = (day - weekStartsOn + 7) % 7;
  d.setDate(d.getDate() - diff);
  return toLocalDateKey(d);
}

export function getMonthGridDays(year: number, monthIndex0: number, weekStartsOn: 0 | 1 = 1): string[] {
  const first = new Date(year, monthIndex0, 1);
  const startKey = getStartOfWeek(toLocalDateKey(first), weekStartsOn);
  const days: string[] = [];
  for (let i = 0; i < 42; i++) {
    days.push(addDays(startKey, i));
  }
  return days;
}
