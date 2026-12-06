import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import {
  Bell,
  Bot,
  Calendar,
  Command,
  Flame,
  HelpCircle,
  Inbox,
  Menu,
  Moon,
  Redo2,
  Search,
  Sun,
  Timer,
  Undo2,
} from 'lucide-react';
import { AIAssistantDrawer } from './components/ai/AIAssistantDrawer';
import { BrainDumpModal } from './components/ai/BrainDumpModal';
import { SmartRescheduleModal } from './components/ai/SmartRescheduleModal';
import { AuthPage } from './components/auth/AuthPage';
import { CadenceLogo } from './components/common/CadenceLogo';
import { NotificationPermissionModal } from './components/common/NotificationPermissionModal';
import { ToastStack } from './components/common/ToastStack';
import { UpdateModal } from './components/common/UpdateModal';
import { CommandPalette } from './components/layout/CommandPalette';
import { NotificationsPopover } from './components/layout/NotificationsPopover';
import { Sidebar } from './components/layout/Sidebar';
import { OnboardingModal } from './components/onboarding/OnboardingModal';
import { ShortcutCheatSheet } from './components/onboarding/ShortcutCheatSheet';
import { PlannerView } from './components/planner/PlannerView';
import { TodayView } from './components/planner/TodayView';
import { FocusPomodoroView } from './components/productivity/FocusPomodoroView';
import { GoalsView } from './components/productivity/GoalsView';
import { HabitsView } from './components/productivity/HabitsView';
import { SettingsView } from './components/settings/SettingsView';
import { BulkActionsBar } from './components/tasks/BulkActionsBar';
import { ProjectView } from './components/tasks/ProjectView';
import { TaskDetailDrawer } from './components/tasks/TaskDetailDrawer';
import { TaskList } from './components/tasks/TaskList';
import { AppProvider, useAppStore } from './store/useAppStore';
import { searchTasks } from './utils/filters';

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
    snapshot,
    authUser,
    isCloudEnabled,
    activeNav,
    setActiveNav,
    searchQuery,
    setSearchQuery,
    updatePreferences,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useAppStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [brainDumpOpen, setBrainDumpOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const quickAddRef = useRef<HTMLInputElement | null>(null);
  const unreadNotifs = snapshot.notifications.filter((n) => !n.read).length;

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
        quickAddRef.current?.focus();
      } else if (e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setAiDrawerOpen((v) => !v);
      } else if (e.key === '1') setActiveNav({ kind: 'today' });
      else if (e.key === '2') setActiveNav({ kind: 'inbox' });
      else if (e.key === '3') setActiveNav({ kind: 'upcoming' });
      else if (e.key === '4') setActiveNav({ kind: 'calendar' });
      else if (e.key === '5') setActiveNav({ kind: 'habits' });
      else if (e.key === '6') setActiveNav({ kind: 'analytics' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [redo, setActiveNav, undo]);

  const bgClass = `bg-pattern-${snapshot.preferences.backgroundStyle}`;

  const renderMainView = () => {
    if (loading) return <ViewFallback />;

    if (searchQuery.trim() && activeNav.kind === 'today') {
      const results = searchTasks(snapshot.tasks, searchQuery);
      return (
        <div className="space-y-4">
          <h1 className="text-lg font-bold">Search results for "{searchQuery}" ({results.length})</h1>
          <TaskList tasks={results} emptyTitle="No matching tasks" emptyDescription="Try another keyword or clear search." />
        </div>
      );
    }

    switch (activeNav.kind) {
      case 'today':
        return (
          <TodayView
            onOpenBrainDump={() => setBrainDumpOpen(true)}
            onOpenReschedule={() => setRescheduleOpen(true)}
            quickAddRef={quickAddRef}
          />
        );
      case 'inbox':
        return (
          <ProjectView
            mode="inbox"
            onOpenBrainDump={() => setBrainDumpOpen(true)}
            quickAddRef={quickAddRef}
          />
        );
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

  if (loading && isCloudEnabled && !authUser) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-muted)]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--accent)] border-t-transparent" />
      </div>
    );
  }

  if (!loading && isCloudEnabled && !authUser) {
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

  return (
    <div className={`flex h-screen w-full overflow-hidden ${bgClass}`}>
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 px-3 backdrop-blur-md sm:px-5">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-xl p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <CadenceLogo size="sm" showWordmark={false} className="md:hidden" />

            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tasks, tags, notes..."
                aria-label="Search workspace"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              title="Command Palette (Ctrl/Cmd+K)"
            >
              <Command className="h-3 w-3" />
              <span>K</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void undo()}
              disabled={!canUndo}
              aria-label="Undo"
              title="Undo (Ctrl/Cmd+Z)"
              className="rounded-xl p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] disabled:opacity-35"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void redo()}
              disabled={!canRedo}
              aria-label="Redo"
              title="Redo (Ctrl/Cmd+Shift+Z)"
              className="hidden sm:inline-flex rounded-xl p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] disabled:opacity-35"
            >
              <Redo2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() =>
                void updatePreferences({
                  themeMode: snapshot.preferences.themeMode === 'dark' ? 'light' : 'dark',
                })
              }
              aria-label="Toggle color mode"
              className="rounded-xl p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
            >
              {snapshot.preferences.themeMode === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="Notifications and reminders"
              className="relative rounded-xl p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifs > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-red-500" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              aria-label="Keyboard shortcuts"
              className="hidden sm:inline-flex rounded-xl p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
            >
              <HelpCircle className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setAiDrawerOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[var(--accent-hover)]"
            >
              <Bot className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">AI Assistant</span>
            </button>
          </div>
        </header>

        {/* Main Scroll Area */}
        <main className="flex-1 overflow-y-auto px-4 py-5 pb-24 sm:px-6 md:pb-8">
          <div className="mx-auto max-w-5xl">{renderMainView()}</div>
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Mobile quick navigation"
          className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 py-1.5 backdrop-blur-md md:hidden"
        >
          <button
            type="button"
            onClick={() => setActiveNav({ kind: 'today' })}
            className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] ${
              activeNav.kind === 'today' ? 'text-[var(--accent)] font-semibold' : 'text-[var(--text-muted)]'
            }`}
          >
            <Sun className="h-4 w-4" />
            Today
          </button>
          <button
            type="button"
            onClick={() => setActiveNav({ kind: 'inbox' })}
            className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] ${
              activeNav.kind === 'inbox' ? 'text-[var(--accent)] font-semibold' : 'text-[var(--text-muted)]'
            }`}
          >
            <Inbox className="h-4 w-4" />
            Inbox
          </button>
          <button
            type="button"
            onClick={() => setActiveNav({ kind: 'calendar' })}
            className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] ${
              activeNav.kind === 'calendar' ? 'text-[var(--accent)] font-semibold' : 'text-[var(--text-muted)]'
            }`}
          >
            <Calendar className="h-4 w-4" />
            Calendar
          </button>
          <button
            type="button"
            onClick={() => setActiveNav({ kind: 'habits' })}
            className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] ${
              activeNav.kind === 'habits' ? 'text-[var(--accent)] font-semibold' : 'text-[var(--text-muted)]'
            }`}
          >
            <Flame className="h-4 w-4" />
            Habits
          </button>
          <button
            type="button"
            onClick={() => setActiveNav({ kind: 'focus' })}
            className={`flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] ${
              activeNav.kind === 'focus' ? 'text-[var(--accent)] font-semibold' : 'text-[var(--text-muted)]'
            }`}
          >
            <Timer className="h-4 w-4" />
            Focus
          </button>
        </nav>
      </div>

      {/* Drawers, Modals & Floating Overlays */}
      <TaskDetailDrawer />
      <AIAssistantDrawer open={aiDrawerOpen} onClose={() => setAiDrawerOpen(false)} />
      <NotificationsPopover open={notifOpen} onClose={() => setNotifOpen(false)} />
      <SmartRescheduleModal open={rescheduleOpen} onClose={() => setRescheduleOpen(false)} />
      <BrainDumpModal open={brainDumpOpen} onClose={() => setBrainDumpOpen(false)} />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onOpenAI={() => setAiDrawerOpen(true)}
        onOpenReschedule={() => setRescheduleOpen(true)}
        onOpenBrainDump={() => setBrainDumpOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />
      <ShortcutCheatSheet open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <OnboardingModal />
      <NotificationPermissionModal />
      <BulkActionsBar />
      <ToastStack />
    </div>
  );
};

export function App() {
  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      void CapacitorUpdater.notifyAppReady().catch(() => {});
    }
  }, []);

  return (
    <AppProvider>
      <AppShell />
      <UpdateModal />
    </AppProvider>
  );
}

export default App;
