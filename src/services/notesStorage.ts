import type { Note } from '../types/domain';

const NOTES_STORAGE_PREFIX = 'cadence_notes_v1_';

export function getNotesStorageKey(userId?: string | null): string {
  return `${NOTES_STORAGE_PREFIX}${userId ? userId : 'local'}`;
}

export function readLocalNotes(userId?: string | null): Note[] {
  try {
    const raw = localStorage.getItem(getNotesStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is Note =>
        Boolean(item && typeof item === 'object' && typeof (item as Note).id === 'string')
    );
  } catch {
    return [];
  }
}

export function writeLocalNotes(notes: Note[], userId?: string | null): void {
  try {
    localStorage.setItem(getNotesStorageKey(userId), JSON.stringify(notes));
  } catch {
    // ignore storage quota errors
  }
}

export function upsertLocalNote(note: Note, userId?: string | null): Note[] {
  const existing = readLocalNotes(userId);
  const idx = existing.findIndex((n) => n.id === note.id);
  const next =
    idx >= 0
      ? existing.map((n) => (n.id === note.id ? note : n))
      : [note, ...existing];
  writeLocalNotes(next, userId);
  return next;
}

export function deleteLocalNote(noteId: string, userId?: string | null): Note[] {
  const existing = readLocalNotes(userId);
  const next = existing.filter((n) => n.id !== noteId);
  writeLocalNotes(next, userId);
  return next;
}
