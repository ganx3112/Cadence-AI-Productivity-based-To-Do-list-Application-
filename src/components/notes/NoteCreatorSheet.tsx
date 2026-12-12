import React, { useEffect, useState } from 'react';
import { Pin, Plus, Trash2, X } from 'lucide-react';
import { useBackButtonDismiss } from '../../hooks/useOutsideDismiss';
import { useAppStore } from '../../store/useAppStore';

export const NOTE_COLORS = [
  { id: 'slate', label: 'Slate', dot: '#64748b', tint: 'border-slate-500/30 bg-[var(--bg-surface)]' },
  { id: 'indigo', label: 'Indigo', dot: '#6366f1', tint: 'border-indigo-500/35 bg-indigo-500/[0.06]' },
  { id: 'emerald', label: 'Emerald', dot: '#10b981', tint: 'border-emerald-500/35 bg-emerald-500/[0.06]' },
  { id: 'amber', label: 'Amber', dot: '#f59e0b', tint: 'border-amber-500/35 bg-amber-500/[0.06]' },
  { id: 'rose', label: 'Rose', dot: '#f43f5e', tint: 'border-rose-500/35 bg-rose-500/[0.06]' },
] as const;

export const NoteCreatorSheet: React.FC = () => {
  const {
    snapshot,
    noteCreatorOpen,
    setNoteCreatorOpen,
    selectedNoteId,
    setSelectedNoteId,
    createNote,
    updateNote,
    deleteNote,
    pushToast,
  } = useAppStore();

  const editingNote = selectedNoteId
    ? (snapshot.notes ?? []).find((n) => n.id === selectedNoteId) ?? null
    : null;
  const open = noteCreatorOpen || Boolean(editingNote);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [color, setColor] = useState<string>('slate');
  const [isPinned, setIsPinned] = useState(false);
  const [tagDraft, setTagDraft] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const handleClose = () => {
    setNoteCreatorOpen(false);
    setSelectedNoteId(null);
  };

  useBackButtonDismiss(open, handleClose);

  useEffect(() => {
    if (!open) return;
    if (editingNote) {
      setTitle(editingNote.title);
      setBody(editingNote.body);
      setColor(editingNote.color || 'slate');
      setIsPinned(Boolean(editingNote.isPinned));
      setTags(editingNote.tags ?? []);
    } else {
      setTitle('');
      setBody('');
      setColor('slate');
      setIsPinned(false);
      setTags([]);
    }
    setTagDraft('');
  }, [editingNote, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  const addTag = () => {
    const clean = tagDraft.trim().replace(/^#/, '');
    if (!clean) return;
    if (!tags.includes(clean)) {
      setTags((prev) => [...prev, clean]);
    }
    setTagDraft('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!title.trim() && !body.trim()) || submitting) return;
    setSubmitting(true);
    try {
      const pendingTag = tagDraft.trim().replace(/^#/, '');
      const nextTags =
        pendingTag && !tags.includes(pendingTag) ? [...tags, pendingTag] : tags;
      const finalTitle =
        title.trim() || body.trim().split(/\r?\n/)[0]?.slice(0, 80) || 'Untitled Note';

      if (editingNote) {
        await updateNote(editingNote.id, {
          title: finalTitle,
          body,
          color,
          tags: nextTags,
          isPinned,
        });
        pushToast('Note updated');
      } else {
        await createNote({
          title: finalTitle,
          body,
          color,
          tags: nextTags,
          isPinned,
        });
        pushToast(`Saved note "${finalTitle}"`);
      }
      handleClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!editingNote || submitting) return;
    setSubmitting(true);
    try {
      await deleteNote(editingNote.id);
      handleClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingNote ? 'Edit Note' : 'New Note'}
    >
      <div
        className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
        onClick={handleClose}
      />

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="relative z-10 w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 pb-7 sm:pb-6 shadow-[var(--shadow-float)] max-h-[90vh] overflow-y-auto space-y-4"
      >
        <div className="mx-auto mb-1 h-1 w-10 rounded-full bg-[var(--border-strong)] sm:hidden" />

        <div className="flex items-center justify-between">
          <h2 className="text-[20px] font-bold text-[var(--text-primary)]">
            {editingNote ? 'Edit Note' : 'New Note'}
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsPinned((p) => !p)}
              aria-label={isPinned ? 'Unpin note' : 'Pin note'}
              className={`rounded-xl p-1.5 transition ${
                isPinned
                  ? 'bg-[var(--accent)]/15 text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              <Pin className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close note editor"
              className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          <input
            autoFocus
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Note title"
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3.5 py-2.5 text-[16px] font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
          <textarea
            rows={5}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write down thoughts, lecture notes, ideas, or snippets..."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 px-3.5 py-2.5 text-[14px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        {/* Color accent & Tags */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-[var(--text-secondary)]">
              Accent color
            </span>
            <div className="flex items-center gap-2">
              {NOTE_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setColor(c.id)}
                  aria-label={`Color ${c.label}`}
                  className={`h-6 w-6 rounded-full transition ${
                    color === c.id
                      ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-surface)] scale-110'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c.dot }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addTag();
                  }
                }}
                placeholder="Add a tag (e.g. study, ideas)..."
                className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 px-3 py-2 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
              <button
                type="button"
                onClick={addTag}
                className="rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1 text-[12px] font-medium text-[var(--text-secondary)]"
                  >
                    #{tag}
                    <button
                      type="button"
                      onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                      aria-label={`Remove tag ${tag}`}
                      className="text-[var(--text-muted)] hover:text-rose-500"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2">
          {editingNote ? (
            <button
              type="button"
              onClick={() => void handleDelete()}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-[14px] font-medium text-rose-500 hover:bg-rose-500/10"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-xl px-4 py-2.5 text-[14px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || (!title.trim() && !body.trim())}
              className="rounded-xl bg-[var(--accent)] px-5 py-2.5 text-[14px] font-semibold text-white shadow-sm transition hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {editingNote ? 'Save Changes' : 'Save Note'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
