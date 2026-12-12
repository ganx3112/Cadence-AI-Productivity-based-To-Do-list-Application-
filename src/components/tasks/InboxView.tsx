import React, { useMemo, useRef, useState } from 'react';
import { CalendarDays, Check, ChevronDown, FileText, Inbox } from 'lucide-react';
import { useBackButtonDismiss, useOutsideDismiss } from '../../hooks/useOutsideDismiss';
import { useAppStore } from '../../store/useAppStore';
import { toLocalDateKey } from '../../utils/dates';
import { searchTasks } from '../../utils/filters';
import { NotesPanel } from '../notes/NotesPanel';
import { TaskList } from './TaskList';

type InboxMode = 'today' | 'inbox' | 'notes';

const VIEW_OPTIONS: Array<{
  id: InboxMode;
  label: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'inbox', label: 'Inbox', subtitle: 'All captured tasks', icon: Inbox },
  { id: 'today', label: 'Today', subtitle: 'Due today & overdue', icon: CalendarDays },
  { id: 'notes', label: 'Notes', subtitle: 'Quick notes & ideas', icon: FileText },
];

export const InboxView: React.FC = () => {
  const { snapshot, searchQuery, inboxViewMode, setInboxViewMode } = useAppStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useBackButtonDismiss(menuOpen, () => setMenuOpen(false));
  useOutsideDismiss(dropdownRef, menuOpen, () => setMenuOpen(false));

  const todayKey = toLocalDateKey();

  const visibleTasks = useMemo(() => {
    const base =
      inboxViewMode === 'today'
        ? snapshot.tasks.filter((t) => Boolean(t.dueDate && t.dueDate <= todayKey))
        : snapshot.tasks.filter((t) => t.projectId === 'inbox');
    return searchTasks(base, searchQuery);
  }, [inboxViewMode, searchQuery, snapshot.tasks, todayKey]);

  const openCount = visibleTasks.filter((t) => t.status !== 'done').length;
  const noteCount = (snapshot.notes ?? []).length;

  const activeOption =
    VIEW_OPTIONS.find((opt) => opt.id === inboxViewMode) ?? VIEW_OPTIONS[0];

  const subtitleText =
    inboxViewMode === 'notes'
      ? noteCount === 0
        ? 'No saved notes yet'
        : `${noteCount} ${noteCount === 1 ? 'note' : 'notes'}`
      : openCount === 0
      ? inboxViewMode === 'today'
        ? 'Nothing remaining for today'
        : 'Everything captured and clear'
      : `${openCount} open ${openCount === 1 ? 'task' : 'tasks'}`;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-haspopup="listbox"
            aria-expanded={menuOpen}
            aria-label="Switch Tasks or Notes view"
            className="inline-flex items-center gap-2 rounded-2xl px-2 py-1 -ml-2 text-[22px] font-bold tracking-tight text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
          >
            <span>{activeOption.label}</span>
            <ChevronDown
              className={`h-5 w-5 text-[var(--text-muted)] transition-transform ${
                menuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
          <p className="text-[14px] text-[var(--text-muted)]">{subtitleText}</p>

          {menuOpen && (
            <div
              role="listbox"
              aria-label="Select Inbox view"
              className="absolute left-0 top-11 z-40 w-60 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 shadow-[var(--shadow-float)]"
            >
              {VIEW_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const selected = opt.id === inboxViewMode;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      setInboxViewMode(opt.id);
                      setMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition ${
                      selected
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" />
                      <div>
                        <div className="text-[14px] font-semibold leading-tight">
                          {opt.label}
                        </div>
                        <div className="text-[12px] text-[var(--text-muted)]">
                          {opt.subtitle}
                        </div>
                      </div>
                    </div>
                    {selected && <Check className="h-4 w-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {inboxViewMode === 'notes' ? (
        <NotesPanel />
      ) : openCount === 0 && visibleTasks.length === 0 ? (
        <div className="flex min-h-[50vh] flex-col items-center justify-center rounded-3xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 px-6 py-14 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
            {inboxViewMode === 'today' ? (
              <CalendarDays className="h-8 w-8" />
            ) : (
              <Inbox className="h-8 w-8" />
            )}
          </div>
          <h2 className="mt-4 text-xl font-bold text-[var(--text-primary)]">
            {inboxViewMode === 'today' ? 'All clear for today' : 'Capture now, plan later'}
          </h2>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-[var(--text-muted)]">
            Keep your mind clear. Tap the + button below to quickly capture tasks, notes, or due times.
          </p>
        </div>
      ) : (
        <TaskList
          tasks={visibleTasks}
          showProject={inboxViewMode === 'today'}
          emptyTitle={
            inboxViewMode === 'today' ? 'All clear for today' : 'Capture now, plan later'
          }
          emptyDescription="Tap the + button below to add a new task or note."
        />
      )}
    </div>
  );
};
