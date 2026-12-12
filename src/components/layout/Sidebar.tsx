import React, { useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bot,
  Calendar,
  CalendarDays,
  CalendarRange,
  Filter,
  Flame,
  Folder,
  Hash,
  Inbox,
  LogIn,
  LogOut,
  Plus,
  Settings,
  Star,
  Target,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { useBackButtonDismiss, useOutsideDismiss } from '../../hooks/useOutsideDismiss';
import { useAppStore } from '../../store/useAppStore';
import type { ActiveNavView } from '../../types/domain';
import { cn } from '../../utils/cn';
import { toLocalDateKey } from '../../utils/dates';
import { CadenceLogo } from '../common/CadenceLogo';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, onCloseMobile }) => {
  const {
    snapshot,
    authUser,
    isCloudEnabled,
    activeNav,
    setActiveNav,
    createProject,
    deleteProject,
    signOut,
  } = useAppStore();

  const [creatingProj, setCreatingProj] = useState(false);
  const [newProjName, setNewProjName] = useState('');
  const [newProjColor, setNewProjColor] = useState('#4f46e5');
  const [isFolder, setIsFolder] = useState(false);
  const createProjFormRef = useRef<HTMLFormElement>(null);

  useBackButtonDismiss(mobileOpen, onCloseMobile);
  useBackButtonDismiss(creatingProj, () => setCreatingProj(false));
  useOutsideDismiss(createProjFormRef, creatingProj, () => setCreatingProj(false));

  const todayKey = toLocalDateKey();

  const counts = useMemo(() => {
    const open = snapshot.tasks.filter((t) => t.status !== 'done');
    return {
      today: open.filter((t) => t.dueDate && t.dueDate <= todayKey).length,
      inbox: open.filter((t) => t.projectId === 'inbox').length,
      upcoming: open.filter((t) => t.dueDate && t.dueDate > todayKey).length,
    };
  }, [snapshot.tasks, todayKey]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const t of snapshot.tasks) {
      for (const tag of t.tags) set.add(tag);
    }
    return Array.from(set).sort();
  }, [snapshot.tasks]);

  const isCurrent = (check: ActiveNavView) => JSON.stringify(activeNav) === JSON.stringify(check);

  const go = (view: ActiveNavView) => {
    setActiveNav(view);
    onCloseMobile();
  };

  const handleAddProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName.trim()) return;
    const p = await createProject({
      name: newProjName.trim(),
      color: newProjColor,
      isFolder,
    });
    setNewProjName('');
    setCreatingProj(false);
    go({ kind: 'project', projectId: p.id });
  };

  const navBtn = (
    active: boolean,
    label: string,
    icon: React.ReactNode,
    onClick: () => void,
    badge?: number,
    key?: React.Key
  ) => (
    <button
      key={key}
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[14px] font-medium transition',
        active
          ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
      )}
    >
      <span className="flex items-center gap-2.5 truncate">
        {icon}
        <span className="truncate">{label}</span>
      </span>
      {badge !== undefined && badge > 0 && (
        <span className="rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 text-xs font-semibold text-[var(--text-muted)]">
          {badge}
        </span>
      )}
    </button>
  );

  const rootProjects = snapshot.projects.filter((p) => !p.parentId);
  const favorites = snapshot.projects.filter((p) => p.isFavorite);

  const content = (
    <div className="flex h-full flex-col bg-[var(--bg-surface)] text-[var(--text-primary)]">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3.5">
        <CadenceLogo
          size="md"
          subtitle="Personal Planner"
          iconVariant={snapshot.preferences.appIcon}
        />
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-lg p-1 text-[var(--text-muted)] md:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Nav */}
      <nav aria-label="Primary navigation" className="flex-1 space-y-5 overflow-y-auto p-3">
        {/* Core Views (aligned with 5-tab bar) */}
        <div className="space-y-0.5">
          {navBtn(isCurrent({ kind: 'inbox' }), 'Inbox', <Inbox className="h-4 w-4 text-sky-500" />, () => go({ kind: 'inbox' }), counts.inbox)}
          {navBtn(isCurrent({ kind: 'calendar' }), 'Calendar', <Calendar className="h-4 w-4 text-emerald-500" />, () => go({ kind: 'calendar' }))}
          {navBtn(isCurrent({ kind: 'ai' }), 'Consilium', <Bot className="h-4 w-4 text-[var(--accent)]" />, () => go({ kind: 'ai' }))}
          {navBtn(isCurrent({ kind: 'habits' }), 'Habits', <Flame className="h-4 w-4 text-orange-500" />, () => go({ kind: 'habits' }))}
          {navBtn(isCurrent({ kind: 'focus' }), 'Focus', <Timer className="h-4 w-4 text-purple-500" />, () => go({ kind: 'focus' }))}
        </div>

        {/* More Views */}
        <div className="space-y-0.5">
          <div className="px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Workspace
          </div>
          {navBtn(isCurrent({ kind: 'upcoming' }), 'Upcoming', <CalendarRange className="h-4 w-4 text-indigo-500" />, () => go({ kind: 'upcoming' }), counts.upcoming)}
          {navBtn(activeNav.kind === 'planner', 'Planner', <CalendarDays className="h-4 w-4 text-purple-500" />, () => go({ kind: 'planner', mode: 'daily' }))}
          {navBtn(isCurrent({ kind: 'goals' }), 'Goals', <Target className="h-4 w-4 text-rose-500" />, () => go({ kind: 'goals' }))}
          {navBtn(isCurrent({ kind: 'analytics' }), 'Analytics', <BarChart3 className="h-4 w-4 text-teal-500" />, () => go({ kind: 'analytics' }))}
        </div>

        {/* Favorites */}
        {favorites.length > 0 && (
          <div className="space-y-0.5">
            <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Favorites
            </div>
            {favorites.map((p) =>
              navBtn(
                activeNav.kind === 'project' && activeNav.projectId === p.id,
                p.name,
                <Star className="h-3.5 w-3.5 fill-yellow-500 text-yellow-500" />,
                () => go({ kind: 'project', projectId: p.id }),
                undefined,
                p.id
              )
            )}
          </div>
        )}

        {/* Projects & Folders */}
        <div className="space-y-1">
          <div className="flex items-center justify-between px-2.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Projects & Folders
            </span>
            <button
              type="button"
              onClick={() => setCreatingProj((v) => !v)}
              aria-label="New project or folder"
              className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {creatingProj && (
            <form
              ref={createProjFormRef}
              onSubmit={handleAddProject}
              className="space-y-1.5 rounded-xl bg-[var(--bg-elevated)] p-2 text-xs"
            >
              <input
                autoFocus
                value={newProjName}
                onChange={(e) => setNewProjName(e.target.value)}
                placeholder="Project name..."
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 focus:outline-none"
              />
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1 text-[11px]">
                  <input
                    type="checkbox"
                    checked={isFolder}
                    onChange={(e) => setIsFolder(e.target.checked)}
                  />
                  Folder
                </label>
                <input
                  type="color"
                  value={newProjColor}
                  onChange={(e) => setNewProjColor(e.target.value)}
                  aria-label="Project color"
                  className="h-5 w-6 cursor-pointer rounded"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--accent)] px-2 py-1 text-[11px] font-semibold text-white"
                >
                  Add
                </button>
              </div>
            </form>
          )}

          <div className="space-y-0.5">
            {rootProjects.map((proj) => {
              const children = snapshot.projects.filter((c) => c.parentId === proj.id);
              return (
                <div key={proj.id}>
                  <div className="group flex items-center">
                    <div className="flex-1 min-w-0">
                      {navBtn(
                        activeNav.kind === 'project' && activeNav.projectId === proj.id,
                        proj.name,
                        proj.isFolder ? (
                          <Folder className="h-3.5 w-3.5" style={{ color: proj.color }} />
                        ) : (
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: proj.color }}
                          />
                        ),
                        () => go({ kind: 'project', projectId: proj.id })
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void deleteProject(proj.id)}
                      aria-label={`Delete project ${proj.name}`}
                      className="opacity-0 group-hover:opacity-100 rounded p-1 text-[var(--text-muted)] hover:text-red-500"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>

                  {children.length > 0 && (
                    <div className="ml-4 space-y-0.5 border-l border-[var(--border-subtle)] pl-2">
                      {children.map((child) =>
                        navBtn(
                          activeNav.kind === 'project' && activeNav.projectId === child.id,
                          child.name,
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: child.color }}
                          />,
                          () => go({ kind: 'project', projectId: child.id }),
                          undefined,
                          child.id
                        )
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Saved Filters */}
        <div className="space-y-0.5">
          <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Saved Filters
          </div>
          {snapshot.savedFilters.map((f) =>
            navBtn(
              activeNav.kind === 'filter' && activeNav.filterId === f.id,
              f.name,
              <Filter className="h-3.5 w-3.5" style={{ color: f.color }} />,
              () => go({ kind: 'filter', filterId: f.id }),
              undefined,
              f.id
            )
          )}
        </div>

        {/* Tags */}
        {allTags.length > 0 && (
          <div className="space-y-1">
            <div className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Labels & Tags
            </div>
            <div className="flex flex-wrap gap-1 px-2">
              {allTags.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => go({ kind: 'tag', tag: t })}
                  className={cn(
                    'inline-flex items-center gap-0.5 rounded-lg px-2 py-0.5 text-[11px] font-medium transition',
                    activeNav.kind === 'tag' && activeNav.tag === t
                      ? 'bg-[var(--accent)] text-white'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  )}
                >
                  <Hash className="h-2.5 w-2.5" />
                  {t}
                </button>
              ))}
            </div>
          </div>
        )}
      </nav>

      {/* Footer Settings & Account */}
      <div className="space-y-1 border-t border-[var(--border-subtle)] p-2.5">
        {navBtn(
          isCurrent({ kind: 'settings' }),
          'Settings',
          <Settings className="h-4 w-4" />,
          () => go({ kind: 'settings' })
        )}
        {authUser ? (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-elevated)]/60 px-3 py-2 text-xs">
            <span className="truncate text-xs font-medium text-[var(--text-secondary)]" title={authUser.email}>
              {authUser.email}
            </span>
            <button
              type="button"
              onClick={() => {
                onCloseMobile();
                void signOut();
              }}
              aria-label="Sign out"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-[var(--bg-surface)]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Log out</span>
            </button>
          </div>
        ) : (
          isCloudEnabled &&
          navBtn(
            isCurrent({ kind: 'login' }),
            'Sign In',
            <LogIn className="h-4 w-4 text-[var(--accent)]" />,
            () => go({ kind: 'login' })
          )
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-[var(--border-subtle)] md:block">
        {content}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] shadow-2xl">{content}</aside>
        </div>
      )}
    </>
  );
};
