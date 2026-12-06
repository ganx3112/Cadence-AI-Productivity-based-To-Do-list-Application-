import React, { useMemo } from 'react';
import { Inbox } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { searchTasks } from '../../utils/filters';
import { TaskList } from './TaskList';

export const InboxView: React.FC = () => {
  const { snapshot, searchQuery } = useAppStore();

  const inboxTasks = useMemo(() => {
    const base = snapshot.tasks.filter((t) => t.projectId === 'inbox');
    return searchTasks(base, searchQuery);
  }, [snapshot.tasks, searchQuery]);

  const openCount = inboxTasks.filter((t) => t.status !== 'done').length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-[var(--text-primary)]">Inbox</h1>
          <p className="text-sm text-[var(--text-muted)]">
            {openCount === 0
              ? 'Everything captured and clear'
              : `${openCount} open ${openCount === 1 ? 'task' : 'tasks'}`}
          </p>
        </div>
      </div>

      {openCount === 0 && inboxTasks.length === 0 ? (
        <div className="flex min-h-[50vh] flex-col items-center justify-center rounded-3xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 px-6 py-14 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Inbox className="h-8 w-8" />
          </div>
          <h2 className="mt-4 text-xl font-bold text-[var(--text-primary)]">
            Capture now, plan later
          </h2>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-[var(--text-muted)]">
            Keep your mind clear. Tap the + button below to quickly capture tasks, due times, and sub-tasks.
          </p>
        </div>
      ) : (
        <TaskList
          tasks={inboxTasks}
          showProject={false}
          emptyTitle="Capture now, plan later"
          emptyDescription="Tap the + button below to add a new task to your Inbox."
        />
      )}
    </div>
  );
};
