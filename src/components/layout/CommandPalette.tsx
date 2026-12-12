import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bot,
  Calendar,
  CalendarClock,
  Flame,
  Folder,
  Inbox,
  Search,
  Settings,
  Sun,
  Target,
  Timer,
  Wand2,
} from 'lucide-react';
import { useBackButtonDismiss } from '../../hooks/useOutsideDismiss';
import { useAppStore } from '../../store/useAppStore';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onOpenAI: () => void;
  onOpenReschedule: () => void;
  onOpenBrainDump: () => void;
  onOpenShortcuts: () => void;
}

interface CommandEntry {
  id: string;
  label: string;
  group: string;
  icon: React.ReactNode;
  run: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  onOpenAI,
  onOpenReschedule,
  onOpenBrainDump,
  onOpenShortcuts,
}) => {
  const {
    snapshot,
    setActiveNav,
    setSelectedTaskId,
    updatePreferences,
    undo,
    canUndo,
  } = useAppStore();
  const [query, setQuery] = useState('');

  useBackButtonDismiss(open, onClose);

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const entries = useMemo<CommandEntry[]>(() => {
    const navs: CommandEntry[] = [
      {
        id: 'nav-inbox',
        label: 'Go to Inbox',
        group: 'Navigation',
        icon: <Inbox className="h-4 w-4 text-sky-500" />,
        run: () => setActiveNav({ kind: 'inbox' }),
      },
      {
        id: 'nav-ai',
        label: 'Go to Consilium',
        group: 'Navigation',
        icon: <Bot className="h-4 w-4 text-[var(--accent)]" />,
        run: () => setActiveNav({ kind: 'ai' }),
      },
      {
        id: 'nav-upcoming',
        label: 'Go to Upcoming',
        group: 'Navigation',
        icon: <Calendar className="h-4 w-4 text-indigo-500" />,
        run: () => setActiveNav({ kind: 'upcoming' }),
      },
      {
        id: 'nav-planner',
        label: 'Go to Daily / Weekly Planner',
        group: 'Navigation',
        icon: <CalendarClock className="h-4 w-4 text-purple-500" />,
        run: () => setActiveNav({ kind: 'planner', mode: 'daily' }),
      },
      {
        id: 'nav-calendar',
        label: 'Go to Calendar & Time Blocking',
        group: 'Navigation',
        icon: <Calendar className="h-4 w-4 text-emerald-500" />,
        run: () => setActiveNav({ kind: 'calendar' }),
      },
      {
        id: 'nav-habits',
        label: 'Go to Habits & Streaks',
        group: 'Navigation',
        icon: <Flame className="h-4 w-4 text-orange-500" />,
        run: () => setActiveNav({ kind: 'habits' }),
      },
      {
        id: 'nav-goals',
        label: 'Go to Goals',
        group: 'Navigation',
        icon: <Target className="h-4 w-4 text-rose-500" />,
        run: () => setActiveNav({ kind: 'goals' }),
      },
      {
        id: 'nav-focus',
        label: 'Open Focus Mode & Pomodoro',
        group: 'Navigation',
        icon: <Timer className="h-4 w-4 text-[var(--accent)]" />,
        run: () => setActiveNav({ kind: 'focus' }),
      },
      {
        id: 'nav-analytics',
        label: 'Open Analytics & Reports',
        group: 'Navigation',
        icon: <BarChart3 className="h-4 w-4 text-emerald-500" />,
        run: () => setActiveNav({ kind: 'analytics' }),
      },
      {
        id: 'nav-settings',
        label: 'Open Settings & Themes',
        group: 'Navigation',
        icon: <Settings className="h-4 w-4" />,
        run: () => setActiveNav({ kind: 'settings' }),
      },
    ];

    const actions: CommandEntry[] = [
      {
        id: 'act-ai',
        label: 'Toggle AI Productivity Assistant',
        group: 'AI & Actions',
        icon: <Bot className="h-4 w-4 text-[var(--accent)]" />,
        run: onOpenAI,
      },
      {
        id: 'act-resched',
        label: 'AI Smart Reschedule (Compute Schedule Diff)',
        group: 'AI & Actions',
        icon: <CalendarClock className="h-4 w-4 text-amber-500" />,
        run: onOpenReschedule,
      },
      {
        id: 'act-braindump',
        label: 'AI Brain Dump (Convert Paragraph to Tasks)',
        group: 'AI & Actions',
        icon: <Wand2 className="h-4 w-4 text-purple-500" />,
        run: onOpenBrainDump,
      },
      {
        id: 'act-theme',
        label: 'Toggle Dark / Light Mode',
        group: 'AI & Actions',
        icon: <Sun className="h-4 w-4" />,
        run: () =>
          void updatePreferences({
            themeMode: snapshot.preferences.themeMode === 'dark' ? 'light' : 'dark',
          }),
      },
      {
        id: 'act-shortcuts',
        label: 'View Keyboard Shortcuts (?)',
        group: 'AI & Actions',
        icon: <Settings className="h-4 w-4" />,
        run: onOpenShortcuts,
      },
    ];

    if (canUndo) {
      actions.unshift({
        id: 'act-undo',
        label: 'Undo Last Change',
        group: 'AI & Actions',
        icon: <Settings className="h-4 w-4" />,
        run: () => void undo(),
      });
    }

    const projects: CommandEntry[] = snapshot.projects.map((p) => ({
      id: `proj-${p.id}`,
      label: `Project: ${p.name}`,
      group: 'Projects',
      icon: <Folder className="h-4 w-4" style={{ color: p.color }} />,
      run: () => setActiveNav({ kind: 'project', projectId: p.id }),
    }));

    const tasks: CommandEntry[] = snapshot.tasks.slice(0, 20).map((t) => ({
      id: `task-${t.id}`,
      label: t.title,
      group: 'Tasks',
      icon: <span className="text-[11px] font-bold text-[var(--accent)]">P{t.priority}</span>,
      run: () => setSelectedTaskId(t.id),
    }));

    return [...actions, ...navs, ...projects, ...tasks];
  }, [
    snapshot.projects,
    snapshot.tasks,
    snapshot.preferences.themeMode,
    canUndo,
    onOpenAI,
    onOpenReschedule,
    onOpenBrainDump,
    onOpenShortcuts,
    setActiveNav,
    setSelectedTaskId,
    updatePreferences,
    undo,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries.slice(0, 14);
    return entries.filter(
      (e) => e.label.toLowerCase().includes(q) || e.group.toLowerCase().includes(q)
    );
  }, [entries, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 p-4 pt-20 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-[var(--shadow-float)]"
      >
        <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
          <Search className="h-4 w-4 text-[var(--text-muted)]" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && filtered[0]) {
                filtered[0].run();
                onClose();
              }
            }}
            placeholder="Type a command, project, or task..."
            aria-label="Command palette search"
            className="w-full bg-transparent text-sm text-[var(--text-primary)] focus:outline-none"
          />
          <kbd className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
            Esc
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">
              No matching commands or tasks.
            </p>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  item.run();
                  onClose();
                }}
                className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs hover:bg-[var(--bg-elevated)]"
              >
                <div className="flex items-center gap-2.5 truncate">
                  {item.icon}
                  <span className="truncate font-medium text-[var(--text-primary)]">
                    {item.label}
                  </span>
                </div>
                <span className="shrink-0 text-[10px] text-[var(--text-muted)]">{item.group}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
