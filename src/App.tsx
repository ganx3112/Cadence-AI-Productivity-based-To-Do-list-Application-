import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  Bell,
  Bot,
  Calendar,
  CheckSquare,
  FileText,
  Flame,
  Inbox,
  Menu,
  Plus,
  Search,
  Timer,
  X,
} from 'lucide-react';
import { AIAssistantDrawer } from './components/ai/AIAssistantDrawer';
import { BrainDumpModal } from './components/ai/BrainDumpModal';
import { ConsiliumView } from './components/ai/ConsiliumView';
import { SmartRescheduleModal } from './components/ai/SmartRescheduleModal';
import { AuthPage } from './components/auth/AuthPage';
import { NotificationPermissionModal } from './components/common/NotificationPermissionModal';
import { ToastStack } from './components/common/ToastStack';
import { UpdateModal } from './components/common/UpdateModal';
import { CommandPalette } from './components/layout/CommandPalette';
import { NotificationsPopover } from './components/layout/NotificationsPopover';
import { Sidebar } from './components/layout/Sidebar';
import { OnboardingFlow } from './components/onboarding/OnboardingFlow';
import { ShortcutCheatSheet } from './components/onboarding/ShortcutCheatSheet';
import { PlannerView } from './components/planner/PlannerView';
import { FocusPomodoroView } from './components/productivity/FocusPomodoroView';
import { GoalsView } from './components/productivity/GoalsView';
import { HabitsView } from './components/productivity/HabitsView';
import { SettingsView } from './components/settings/SettingsView';
import { BulkActionsBar } from './components/tasks/BulkActionsBar';
import { NoteCreatorSheet } from './components/notes/NoteCreatorSheet';
import { InboxView } from './components/tasks/InboxView';
import { ProjectView } from './components/tasks/ProjectView';
import { TaskCreatorSheet } from './components/tasks/TaskCreatorSheet';
import { TaskDetailDrawer } from './components/tasks/TaskDetailDrawer';
import { ThemeProvider } from './context/ThemeContext';
import { dismissTopOverlay, useBackButtonDismiss, useOutsideDismiss } from './hooks/useOutsideDismiss';
import { AppProvider, useAppStore } from './store/useAppStore';

// Lazy-loaded heavy views (Calendar + Recharts Analytics)
const CalendarView = lazy(() =>
  import('./components/calendar/CalendarView').then((m) => ({ default: m.CalendarView }))
);
const AnalyticsView = lazy(() =>
  import('./components/productivity/AnalyticsView').then((m) => ({ default: m.AnalyticsView }))
);

const ViewFallback: React.FC = () => (
  <div className="space-y-3 animate-pulse">
    <div className="h-8 w-48 rounded-xl bg-[var(--bg-elevated)]" />
    <div className="h-64 rounded-2xl bg-[var(--bg-elevated)]" />
  </div>
);

const AppShell: React.FC = () => {
  const {
    loading,
    isAuthenticating,
    snapshot,
    authUser,
    isCloudEnabled,
    activeNav,
    setActiveNav,
    inboxViewMode,
    taskCreatorOpen,
    setTaskCreatorOpen,
    setNoteCreatorOpen,
    setSelectedNoteId,
    searchQuery,
    setSearchQuery,
    undo,
    redo,
  } = useAppStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchExpanded, setSearchExpanded] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [brainDumpOpen, setBrainDumpOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [fabMenuOpen, setFabMenuOpen] = useState(false);

  const quickAddRef = useRef<HTMLInputElement | null>(null);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const fabContainerRef = useRef<HTMLDivElement | null>(null);
  const activeNavRef = useRef(activeNav);
  activeNavRef.current = activeNav;
  const unreadNotifs = snapshot.notifications.filter((n) => !n.read).length;
  const showNavLabels = snapshot.preferences.showNavLabels ?? true;

  useBackButtonDismiss(searchExpanded, () => setSearchExpanded(false));
  useOutsideDismiss(searchContainerRef, searchExpanded, () => setSearchExpanded(false));
  useBackButtonDismiss(fabMenuOpen, () => setFabMenuOpen(false));
  useOutsideDismiss(fabContainerRef, fabMenuOpen, () => setFabMenuOpen(false));

  // Android hardware back button: dismiss open popups/modals/drawers first
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listenerPromise = CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      if (dismissTopOverlay()) return;
      if (activeNavRef.current.kind !== 'inbox' && activeNavRef.current.kind !== 'login') {
        if (canGoBack && window.history.length > 1) {
          window.history.back();
        } else {
          setActiveNav({ kind: 'inbox' });
        }
        return;
      }
      void CapacitorApp.exitApp();
    });
    return () => {
      void listenerPromise.then((handle) => handle.remove());
    };
  }, [setActiveNav]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !inInput) {
        e.preventDefault();
        if (e.shiftKey) void redo();
        else void undo();
        return;
      }

      if (inInput) return;

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      } else if (e.key.toLowerCase() === 'q') {
        e.preventDefault();
        setTaskCreatorOpen(true);
      } else if (e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setActiveNav({ kind: 'ai' });
      } else if (e.key === '1') setActiveNav({ kind: 'inbox' });
      else if (e.key === '2') setActiveNav({ kind: 'calendar' });
      else if (e.key === '3') setActiveNav({ kind: 'ai' });
      else if (e.key === '4') setActiveNav({ kind: 'habits' });
      else if (e.key === '5') setActiveNav({ kind: 'focus' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [redo, setActiveNav, setTaskCreatorOpen, undo]);

  const bgClass = `bg-pattern-${snapshot.preferences.backgroundStyle}`;

  const activeTitle = (() => {
    switch (activeNav.kind) {
      case 'today':
      case 'inbox':
        return inboxViewMode === 'today'
          ? 'Today'
          : inboxViewMode === 'notes'
          ? 'Notes'
          : 'Inbox';
      case 'calendar':
        return 'Calendar';
      case 'ai':
        return 'Consilium';
      case 'habits':
        return 'Habits';
      case 'focus':
        return 'Focus';
      case 'upcoming':
        return 'Upcoming';
      case 'planner':
        return 'Planner';
      case 'goals':
        return 'Goals';
      case 'analytics':
        return 'Analytics';
      case 'settings':
        return 'Settings';
      case 'project':
        return (
          snapshot.projects.find((p) => p.id === activeNav.projectId)?.name ?? 'Project'
        );
      case 'filter':
        return (
          snapshot.savedFilters.find((f) => f.id === activeNav.filterId)?.name ?? 'Filter'
        );
      case 'tag':
        return `#${activeNav.tag}`;
      case 'login':
        return 'Sign In';
    }
  })();

  const renderMainView = () => {
    if (loading) return <ViewFallback />;

    switch (activeNav.kind) {
      case 'today':
      case 'inbox':
        return <InboxView />;
      case 'upcoming':
        return (
          <ProjectView
            mode="upcoming"
            onOpenBrainDump={() => setBrainDumpOpen(true)}
            quickAddRef={quickAddRef}
          />
        );
      case 'project':
        return (
          <ProjectView
            mode="project"
            projectId={activeNav.projectId}
            onOpenBrainDump={() => setBrainDumpOpen(true)}
            quickAddRef={quickAddRef}
          />
        );
      case 'filter':
        return (
          <ProjectView
            mode="filter"
            filterId={activeNav.filterId}
            onOpenBrainDump={() => setBrainDumpOpen(true)}
            quickAddRef={quickAddRef}
          />
        );
      case 'tag':
        return (
          <ProjectView
            mode="tag"
            tag={activeNav.tag}
            onOpenBrainDump={() => setBrainDumpOpen(true)}
            quickAddRef={quickAddRef}
          />
        );
      case 'planner':
        return <PlannerView initialMode={activeNav.mode} />;
      case 'calendar':
        return (
          <Suspense fallback={<ViewFallback />}>
            <CalendarView />
          </Suspense>
        );
      case 'ai':
        return <ConsiliumView />;
      case 'habits':
        return <HabitsView />;
      case 'goals':
        return <GoalsView />;
      case 'focus':
        return <FocusPomodoroView />;
      case 'analytics':
        return (
          <Suspense fallback={<ViewFallback />}>
            <AnalyticsView />
          </Suspense>
        );
      case 'settings':
        return <SettingsView />;
      case 'login':
        return null;
    }
  };

  if ((loading || isAuthenticating) && isCloudEnabled && !authUser) {
    return (
      <div
        className={`flex min-h-screen w-full flex-col items-center justify-center gap-3 ${bgClass} text-[var(--text-muted)]`}
      >
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--accent)] border-t-transparent" />
        {isAuthenticating && (
          <p className="text-sm font-medium text-[var(--text-secondary)]">Signing you in...</p>
        )}
      </div>
    );
  }

  if (!loading && !isAuthenticating && isCloudEnabled && !authUser) {
    return (
      <>
        <AuthPage />
        <ToastStack />
      </>
    );
  }

  if (activeNav.kind === 'login') {
    return (
      <>
        <AuthPage />
        <ToastStack />
      </>
    );
  }

  if (!loading && isCloudEnabled && authUser && !snapshot.preferences.profile.onboardingCompleted) {
    return (
      <>
        <OnboardingFlow />
        <ToastStack />
      </>
    );
  }

  const showFab = activeNav.kind !== 'ai' && activeNav.kind !== 'settings';

  return (
    <div className={`flex h-screen w-full overflow-hidden ${bgClass}`}>
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean Simplified Header: Menu, Active Tab Title, Expandable Search, Notification Bell */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-xl p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            {searchExpanded ? (
              <div ref={searchContainerRef} className="flex flex-1 items-center gap-2">
                <div className="relative flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    autoFocus
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search tasks..."
                    aria-label="Search workspace"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 py-1.5 pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchExpanded(false);
                  }}
                  aria-label="Close search"
                  className="rounded-xl p-2 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <span className="truncate text-[20px] font-bold tracking-tight text-[var(--text-primary)]">
                {activeTitle}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {!searchExpanded && (
              <button
                type="button"
                onClick={() => setSearchExpanded(true)}
                aria-label="Search tasks"
                className="rounded-xl p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              >
                <Search className="h-5 w-5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="Notifications and reminders"
              className="relative rounded-xl p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
            >
              <Bell className="h-5 w-5" />
              {unreadNotifs > 0 && (
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-red-500" />
              )}
            </button>
          </div>
        </header>

        {/* Main Scroll Area */}
        <main className="flex-1 overflow-y-auto px-4 py-5 pb-28 sm:px-6 md:pb-10">
          <div className="mx-auto max-w-5xl">{renderMainView()}</div>
        </main>

        {/* Prominent Floating Action Button (+) with Task / Note Speed-Dial Chooser */}
        {showFab && (
          <div
            ref={fabContainerRef}
            className="fixed bottom-20 right-5 z-30 flex flex-col items-end gap-2.5 md:bottom-8 md:right-8"
          >
            {fabMenuOpen && (
              <div
                role="menu"
                aria-label="Quick create options"
                className="flex flex-col items-end gap-2 mb-1"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setFabMenuOpen(false);
                    setSelectedNoteId(null);
                    setNoteCreatorOpen(true);
                  }}
                  className="flex items-center gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-[14px] font-semibold text-[var(--text-primary)] shadow-[var(--shadow-float)] transition hover:border-[var(--accent)]"
                >
                  <FileText className="h-4 w-4 text-[var(--accent)]" />
                  <span>Add Note</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setFabMenuOpen(false);
                    setTaskCreatorOpen(true);
                  }}
                  className="flex items-center gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-[14px] font-semibold text-[var(--text-primary)] shadow-[var(--shadow-float)] transition hover:border-[var(--accent)]"
                >
                  <CheckSquare className="h-4 w-4 text-[var(--accent)]" />
                  <span>Add Task</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setFabMenuOpen((v) => !v)}
              aria-label={fabMenuOpen ? 'Close create menu' : 'Create task or note'}
              aria-expanded={fabMenuOpen}
              className={`flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent)] text-white shadow-xl transition hover:scale-105 hover:bg-[var(--accent-hover)] ${
                fabMenuOpen ? 'rotate-45' : ''
              }`}
            >
              <Plus className="h-6 w-6" />
            </button>
          </div>
        )}

        {/* Exact 5-Tab Bottom Navigation Bar: Inbox, Calendar, AI, Habits, Focus */}
        <nav
          aria-label="Mobile quick navigation"
          className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 py-2 backdrop-blur-md md:hidden"
        >
          {(
            [
              { kind: 'inbox', label: 'Inbox', icon: Inbox },
              { kind: 'calendar', label: 'Calendar', icon: Calendar },
              { kind: 'ai', label: 'Consilium', icon: Bot },
              { kind: 'habits', label: 'Habits', icon: Flame },
              { kind: 'focus', label: 'Focus', icon: Timer },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active =
              activeNav.kind === tab.kind ||
              (tab.kind === 'inbox' && activeNav.kind === 'today');
            return (
              <button
                key={tab.kind}
                type="button"
                onClick={() => setActiveNav({ kind: tab.kind })}
                aria-label={tab.label}
                className={`flex flex-col items-center gap-0.5 px-2 py-1 text-xs transition ${
                  active
                    ? 'font-semibold text-[var(--accent)]'
                    : 'font-medium text-[var(--text-muted)]'
                }`}
              >
                <Icon className="h-5 w-5" />
                {showNavLabels && <span>{tab.label}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Drawers, Sheets, Modals & Floating Overlays */}
      <TaskCreatorSheet
        open={taskCreatorOpen}
        onClose={() => setTaskCreatorOpen(false)}
        defaultProjectId={
          activeNav.kind === 'project' ? activeNav.projectId : 'inbox'
        }
      />
      <NoteCreatorSheet />
      <TaskDetailDrawer />
      <AIAssistantDrawer open={aiDrawerOpen} onClose={() => setAiDrawerOpen(false)} />
      <NotificationsPopover open={notifOpen} onClose={() => setNotifOpen(false)} />
      <SmartRescheduleModal open={rescheduleOpen} onClose={() => setRescheduleOpen(false)} />
      <BrainDumpModal open={brainDumpOpen} onClose={() => setBrainDumpOpen(false)} />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onOpenAI={() => setActiveNav({ kind: 'ai' })}
        onOpenReschedule={() => setRescheduleOpen(true)}
        onOpenBrainDump={() => setBrainDumpOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />
      <ShortcutCheatSheet open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <NotificationPermissionModal />
      <BulkActionsBar />
      <ToastStack />
    </div>
  );
};

export function App() {
  return (
    <ThemeProvider>
      <AppProvider>
        <AppShell />
        <UpdateModal />
      </AppProvider>
    </ThemeProvider>
  );
}

export default App;
