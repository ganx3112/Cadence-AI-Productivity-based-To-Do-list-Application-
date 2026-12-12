import React, { useMemo, useState } from 'react';
import { FileText, Pin, Plus, Search, Trash2, X } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { NOTE_COLORS } from './NoteCreatorSheet';

function formatNoteTimestamp(iso: string): string {
  try {
    const dt = new Date(iso);
    return dt.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

export const NotesPanel: React.FC = () => {
  const {
    snapshot,
    searchQuery,
    setNoteCreatorOpen,
    setSelectedNoteId,
    togglePinNote,
    deleteNote,
  } = useAppStore();

  const [localFilter, setLocalFilter] = useState('');
  const notes = snapshot.notes ?? [];
  const effectiveQuery = (localFilter || searchQuery).trim().toLowerCase();

  const filteredNotes = useMemo(() => {
    const sorted = [...notes].sort((a, b) => {
      if (Boolean(a.isPinned) !== Boolean(b.isPinned)) {
        return a.isPinned ? -1 : 1;
      }
      return (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
    });
    if (!effectiveQuery) return sorted;
    return sorted.filter(
      (n) =>
        n.title.toLowerCase().includes(effectiveQuery) ||
        n.body.toLowerCase().includes(effectiveQuery) ||
        (n.tags ?? []).some((t) => t.toLowerCase().includes(effectiveQuery))
    );
  }, [effectiveQuery, notes]);

  if (notes.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/40 px-6 py-16 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent)]/12 text-[var(--accent)]">
          <FileText className="h-7 w-7" />
        </div>
        <h3 className="text-[20px] font-bold text-[var(--text-primary)]">
          Capture thoughts &amp; notes
        </h3>
        <p className="mt-1.5 max-w-sm text-[14px] text-[var(--text-secondary)]">
          Keep quick study reminders, meeting notes, or ideas handy and accessible from your home screen widget.
        </p>
        <button
          type="button"
          onClick={() => {
            setSelectedNoteId(null);
            setNoteCreatorOpen(true);
          }}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-[14px] font-semibold text-white shadow-sm transition hover:bg-[var(--accent-hover)]"
        >
          <Plus className="h-4 w-4" />
          New Note
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={localFilter}
            onChange={(e) => setLocalFilter(e.target.value)}
            placeholder="Search notes by title, text, or tag..."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-9 pr-8 py-2 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
          {localFilter && (
            <button
              type="button"
              onClick={() => setLocalFilter('')}
              aria-label="Clear note search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            setSelectedNoteId(null);
            setNoteCreatorOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-[14px] font-semibold text-white shadow-sm hover:bg-[var(--accent-hover)]"
        >
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">Add Note</span>
        </button>
      </div>

      {filteredNotes.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-[14px] text-[var(--text-secondary)]">
          No notes matching &ldquo;{effectiveQuery}&rdquo;.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {filteredNotes.map((note) => {
            const colorMeta =
              NOTE_COLORS.find((c) => c.id === note.color) ?? NOTE_COLORS[0];
            return (
              <div
                key={note.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedNoteId(note.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedNoteId(note.id);
                  }
                }}
                className={`group flex flex-col justify-between rounded-2xl border p-4 text-left transition hover:shadow-md cursor-pointer ${colorMeta.tint}`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-[16px] font-semibold text-[var(--text-primary)] line-clamp-1">
                      {note.title || 'Untitled Note'}
                    </h3>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void togglePinNote(note.id);
                        }}
                        aria-label={note.isPinned ? 'Unpin note' : 'Pin note'}
                        className={`rounded-lg p-1.5 transition ${
                          note.isPinned
                            ? 'text-[var(--accent)] bg-[var(--accent)]/12'
                            : 'text-[var(--text-muted)] opacity-80 hover:bg-[var(--bg-elevated)] hover:opacity-100'
                        }`}
                      >
                        <Pin className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void deleteNote(note.id);
                        }}
                        aria-label={`Delete note ${note.title}`}
                        className="rounded-lg p-1.5 text-[var(--text-muted)] opacity-80 transition hover:bg-rose-500/12 hover:text-rose-500 hover:opacity-100"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {note.body && (
                    <p className="text-[14px] leading-relaxed text-[var(--text-secondary)] line-clamp-3 whitespace-pre-line">
                      {note.body}
                    </p>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]/60">
                  <div className="flex flex-wrap gap-1.5">
                    {(note.tags ?? []).slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[12px] font-medium text-[var(--text-secondary)]"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                  <span className="text-[12px] text-[var(--text-muted)]">
                    {formatNoteTimestamp(note.updatedAt || note.createdAt)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
