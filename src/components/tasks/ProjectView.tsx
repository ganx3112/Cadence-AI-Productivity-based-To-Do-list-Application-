import React, { useMemo, useState } from 'react';
import { Columns3, Folder, Hash, Inbox, List, Plus, Star } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { addDays, toLocalDateKey } from '../../utils/dates';
import { matchesFilterRule, searchTasks } from '../../utils/filters';
import { KanbanBoard } from './KanbanBoard';
import { QuickAddBar } from './QuickAddBar';
import { TaskList } from './TaskList';

interface ProjectViewProps {
  mode: 'inbox' | 'upcoming' | 'project' | 'filter' | 'tag';
  projectId?: string;
  filterId?: string;
  tag?: string;
  onOpenBrainDump: () => void;
  quickAddRef: React.RefObject<HTMLInputElement | null>;
}

export const ProjectView: React.FC<ProjectViewProps> = ({
  mode,
  projectId,
  filterId,
  tag,
  onOpenBrainDump,
  quickAddRef,
}) => {
  const {
    snapshot,
    searchQuery,
    updateProject,
    createSection,
    setActiveNav,
  } = useAppStore();

  const [viewModeOverride, setViewModeOverride] = useState<'list' | 'board' | null>(null);
  const [newSectionName, setNewSectionName] = useState('');
  const todayKey = toLocalDateKey();

  const project =
    mode === 'project' ? snapshot.projects.find((p) => p.id === projectId) : undefined;
  const savedFilter =
    mode === 'filter' ? snapshot.savedFilters.find((f) => f.id === filterId) : undefined;
  const childProjects =
    mode === 'project' && projectId
      ? snapshot.projects.filter((p) => p.parentId === projectId)
      : [];
  const sections =
    mode === 'project' && projectId
      ? snapshot.sections.filter((s) => s.projectId === projectId)
      : [];

  const activeViewMode: 'list' | 'board' =
    viewModeOverride ?? project?.viewMode ?? 'list';

  const filteredTasks = useMemo(() => {
    let base = snapshot.tasks;
    if (mode === 'inbox') {
      base = base.filter((t) => t.projectId === 'inbox');
    } else if (mode === 'upcoming') {
      const end = addDays(todayKey, 14);
      base = base.filter((t) => t.dueDate && t.dueDate >= todayKey && t.dueDate <= end);
    } else if (mode === 'project' && projectId) {
      const childIds = new Set([projectId, ...childProjects.map((c) => c.id)]);
      base = base.filter((t) => childIds.has(t.projectId));
    } else if (mode === 'filter' && savedFilter) {
      base = base.filter((t) => matchesFilterRule(t, savedFilter.rule, todayKey));
    } else if (mode === 'tag' && tag) {
      base = base.filter((t) => t.tags.includes(tag));
    }
    return searchTasks(base, searchQuery);
  }, [
    snapshot.tasks,
    mode,
    todayKey,
    projectId,
    childProjects,
    savedFilter,
    tag,
    searchQuery,
  ]);

  const title =
    mode === 'inbox'
      ? 'Inbox'
      : mode === 'upcoming'
      ? 'Upcoming (Next 14 Days)'
      : mode === 'project'
      ? project?.name ?? 'Project'
      : mode === 'filter'
      ? savedFilter?.name ?? 'Filter'
      : `#${tag ?? ''}`;

  const handleAddSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId || !newSectionName.trim()) return;
    await createSection(projectId, newSectionName.trim());
    setNewSectionName('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {mode === 'inbox' && <Inbox className="h-5 w-5 text-[var(--accent)]" />}
          {mode === 'tag' && <Hash className="h-5 w-5 text-[var(--accent)]" />}
          {mode === 'project' && project && (
            <span
              className="h-3.5 w-3.5 rounded-full"
              style={{ backgroundColor: project.color }}
            />
          )}
          <h1 className="text-xl font-bold text-[var(--text-primary)]">{title}</h1>
          {mode === 'project' && project && (
            <button
              type="button"
              onClick={() => void updateProject(project.id, { isFavorite: !project.isFavorite })}
              aria-label="Toggle favorite project"
              className={`rounded-lg p-1 ${
                project.isFavorite ? 'text-yellow-500' : 'text-[var(--text-muted)]'
              }`}
            >
              <Star className={`h-4 w-4 ${project.isFavorite ? 'fill-current' : ''}`} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl bg-[var(--bg-elevated)] p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                setViewModeOverride('list');
                if (project) void updateProject(project.id, { viewMode: 'list' });
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 ${
                activeViewMode === 'list' ? 'bg-[var(--bg-surface)] shadow-xs' : 'text-[var(--text-muted)]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
            <button
              type="button"
              onClick={() => {
                setViewModeOverride('board');
                if (project) void updateProject(project.id, { viewMode: 'board' });
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 ${
                activeViewMode === 'board' ? 'bg-[var(--bg-surface)] shadow-xs' : 'text-[var(--text-muted)]'
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" />
              Board
            </button>
          </div>
        </div>
      </div>

      {/* Nested child projects inside a folder/project */}
      {childProjects.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {childProjects.map((child) => (
            <button
              key={child.id}
              type="button"
              onClick={() => setActiveNav({ kind: 'project', projectId: child.id })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium hover:border-[var(--accent)]"
            >
              <Folder className="h-3.5 w-3.5" style={{ color: child.color }} />
              {child.name}
            </button>
          ))}
        </div>
      )}

      <QuickAddBar
        defaultProjectId={mode === 'project' && project && !project.isFolder ? project.id : 'inbox'}
        onOpenBrainDump={onOpenBrainDump}
        inputRef={quickAddRef}
      />

      {mode === 'project' && project && !project.isFolder && activeViewMode === 'board' && (
        <form onSubmit={handleAddSection} className="flex items-center gap-2">
          <input
            type="text"
            value={newSectionName}
            onChange={(e) => setNewSectionName(e.target.value)}
            placeholder="New board section..."
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs focus:border-[var(--accent)] focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-hover)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Section
          </button>
        </form>
      )}

      {activeViewMode === 'board' ? (
        <KanbanBoard
          tasks={filteredTasks}
          projectId={mode === 'project' && projectId ? projectId : 'inbox'}
          sections={sections}
          mode={sections.length > 0 ? 'sections' : 'status'}
        />
      ) : (
        <TaskList
          tasks={filteredTasks}
          showProject={mode !== 'project'}
          emptyTitle={`No tasks in ${title}`}
          emptyDescription="Capture a task above using natural language or switch views."
        />
      )}
    </div>
  );
};
