# Cadence — System Architecture

## 1. Folder Structure

```
cadence/
├── public/
│   ├── icons/                  # PWA app icons (SVG/PNG)
│   ├── manifest.webmanifest    # PWA manifest
│   └── sw.js                   # Service worker for offline cache & notifications
├── docs/
│   ├── PLAN.md
│   ├── ARCHITECTURE.md
│   ├── AI_LIMITS_AND_COSTS.md
│   └── FEATURE_CHECKLIST.md
├── supabase/
│   └── migrations/
│       └── 001_initial_schema.sql  # Full Postgres schema, indexes, RLS policies
├── src/
│   ├── main.tsx                # App entry, SW registration
│   ├── App.tsx                 # Root shell, theme provider, repository provider, lazy routes
│   ├── index.css               # Tailwind CSS + Design System CSS variables
│   ├── types/
│   │   ├── domain.ts           # Core entities: Task, Project, Section, Habit, Goal, TimeBlock, etc.
│   │   ├── ai.ts               # AI provider contracts, proposals, schedule diffs, chat actions
│   │   └── storage.ts          # Repository interface & backup bundle types
│   ├── data/
│   │   └── seedData.ts         # Rich sample workspace for onboarding & demo mode
│   ├── repositories/
│   │   ├── IDataRepository.ts  # Clean swappable repository interface
│   │   ├── IndexedDBRepository.ts  # Local-first IndexedDB implementation (using idb)
│   │   ├── SupabaseRepository.ts   # Postgres + Auth adapter (using @supabase/supabase-js)
│   │   └── RepositoryManager.ts    # Runtime switcher + local-to-cloud migration helper
│   ├── services/
│   │   ├── ai/
│   │   │   ├── IAIProvider.ts          # Provider-agnostic AI interface
│   │   │   ├── HeuristicAIProvider.ts  # Deterministic offline NLP, scheduling & insights
│   │   │   ├── OllamaAIProvider.ts     # Local self-hosted Ollama adapter
│   │   │   ├── GeminiAIProvider.ts     # Google Gemini free-tier user-key adapter
│   │   │   ├── AIService.ts            # Orchestrator with fallback, rate-limit & error state
│   │   │   └── prompts.ts              # Structured system & JSON-output prompts
│   │   └── notifications.ts    # Web Notification API + in-app reminder scheduler
│   ├── utils/
│   │   ├── nlParser.ts         # Instant natural-language task & date/priority/tag parser
│   │   ├── recurrence.ts       # Recurrence calculation & calendar projection
│   │   ├── ics.ts              # RFC 5545 .ics export & import parser
│   │   ├── analytics.ts        # Streaks, heatmaps, workload & procrastination metrics
│   │   ├── csvExport.ts        # CSV & JSON export/import validation
│   │   └── cn.ts               # Classname utility
│   ├── store/
│   │   └── useAppStore.tsx     # React Context + Reducer with Undo/Redo command history
│   ├── hooks/
│   │   ├── useKeyboardShortcuts.ts
│   │   ├── useTheme.ts
│   │   └── useMediaQuery.ts
│   ├── components/
│   │   ├── layout/             # AppShell, Sidebar, TopBar, MobileNav, CommandPalette
│   │   ├── tasks/              # TaskItem, TaskList, KanbanBoard, TaskDetailDrawer, QuickAddBar, BulkBar
│   │   ├── ai/                 # AIAssistantDrawer, SmartRescheduleModal, BrainDumpModal, NudgesBanner
│   │   ├── calendar/           # CalendarView (Day/Week/Month), TimeBlockGrid, IcsModal
│   │   ├── planner/            # TodayDashboard (customizable widgets), DailyPlanner, WeeklyPlanner
│   │   ├── productivity/       # FocusPomodoroView, HabitsView, GoalsView, AnalyticsView
│   │   ├── settings/           # SettingsModal/View, ThemeCustomizer, AISettings, SyncSettings
│   │   ├── onboarding/         # OnboardingWizard, ShortcutCheatSheet
│   │   └── common/             # Modal, Toast, EmptyState, Skeleton, Badge, MarkdownPreview
│   └── test/                   # Unit tests & setup
└── e2e/                        # Playwright E2E + axe accessibility specs
```

---

## 2. Core Data Models (`src/types/domain.ts`)

- **Task**: `id`, `title`, `description` (Markdown), `priority` (`1 | 2 | 3 | 4`), `status` (`todo | in_progress | done`), `projectId`, `sectionId`, `tags` (`string[]`), `startDate` (`YYYY-MM-DD | null`), `dueDate` (`YYYY-MM-DD | null`), `dueTime` (`HH:mm | null`), `deadline` (`YYYY-MM-DD | null`), `estimatedMinutes` (`number`), `energyLevel` (`low | medium | high`), `recurrence` (`RecurrenceRule | null`), `subtasks` (`Subtask[]`), `attachments` (`AttachmentMeta[]`), `isPinned`, `isFavorite`, `order`, `postponeCount`, `completedAt`, `createdAt`, `updatedAt`.
- **Project**: `id`, `name`, `color`, `icon`, `parentId` (supports nested folders/projects), `isFolder`, `isFavorite`, `viewMode` (`list | board`), `order`, `createdAt`.
- **Section**: `id`, `projectId`, `name`, `order`.
- **Label**: `id`, `name`, `color`.
- **SavedFilter**: `id`, `name`, `icon`, `color`, `query` (priority, tags, dueRange, projectId, text).
- **TimeBlock**: `id`, `taskId` (nullable for standalone events), `title`, `date` (`YYYY-MM-DD`), `startMinutes` (`0..1439`), `durationMinutes`, `color`, `completed`.
- **Habit**: `id`, `name`, `description`, `frequency` (`daily | weekly`), `targetPerWeek`, `color`, `icon`, `completions` (`Record<string, boolean>` keyed by `YYYY-MM-DD`), `createdAt`.
- **Goal**: `id`, `title`, `description`, `targetDate`, `linkedProjectId`, `linkedTaskIds`, `manualProgress` (`0..100`), `useAutoProgress` (`boolean`), `status` (`active | completed`), `color`.
- **FocusSession**: `id`, `taskId`, `mode` (`work | short_break | long_break`), `durationMinutes`, `startedAt`, `completedAt`.
- **AppNotification**: `id`, `title`, `message`, `type` (`reminder | nudge | ai | system`), `taskId`, `read`, `createdAt`, `scheduledFor`.
- **AttachmentBlob**: stored separately in IndexedDB (`id`, `taskId`, `name`, `mimeType`, `size`, `blob`, `createdAt`) so task list queries remain fast.

---

## 3. Storage & Sync Abstraction (Repository Pattern)

```
UI / Store ──▶ IDataRepository
                   ├── IndexedDBRepository (default, zero-setup, offline-first)
                   └── SupabaseRepository  (optional, email/password auth + Postgres sync)
```

- `IDataRepository` exposes typed async methods (`getWorkspaceSnapshot`, `saveTask`, `deleteTask`, `saveProject`, `saveTimeBlock`, `saveHabit`, `saveGoal`, `saveFocusSession`, `saveAttachmentBlob`, `getAttachmentBlob`, `exportAll`, `importAll`, `clearAll`).
- Switching to Supabase runs an optional one-click **Migrate Local Data to Cloud** push so users never lose local tasks when enabling cloud sync.

---

## 4. Supabase Postgres Schema & Row Level Security (RLS)

Full SQL is maintained in `supabase/migrations/001_initial_schema.sql`. Key design choices following Postgres & Supabase best practices:
1. **Types**: `uuid` primary keys (matching client-generated UUIDs for conflict-free local-to-cloud migration), `text` instead of `varchar(n)`, `timestamptz` for all timestamps, `jsonb` for structured nested arrays (`subtasks`, `recurrence`, `attachments_meta`).
2. **Foreign Keys & Indexes**: Every `user_id` and foreign key (`project_id`, `section_id`, `task_id`) has an explicit B-tree index (`idx_tasks_user_status_due`, etc.) for fast filtered queries and RLS evaluation.
3. **RLS Performance**: Every table enables `ROW LEVEL SECURITY` and wraps `auth.uid()` in `(select auth.uid()) = user_id` so Postgres caches the UID per statement instead of invoking it per row. Separate policies for `SELECT`, `INSERT`, `UPDATE`, `DELETE` targeting `authenticated`.

---

## 5. AI Provider Abstraction (`src/services/ai/`)

```
Feature Callers (QuickAdd, Breakdown, DailyPlan, SmartReschedule, Chat, Insights)
        │
        ▼
  AIService (checks user config, rate limits, timeouts, catches failures)
   ├── 1. OllamaAIProvider    (local http://localhost:11434, user-selected model)
   ├── 2. GeminiAIProvider    (Google AI Studio REST, user-supplied key in localStorage)
   └── 3. HeuristicAIProvider (100% offline deterministic engine — always available)
```

Every AI call returns `AIResult<T>`:
```ts
interface AIResult<T> {
  data: T;
  providerUsed: 'ollama' | 'gemini' | 'heuristic';
  fallbackReason?: string;
  latencyMs: number;
}
```
This guarantees every AI surface in the UI transparently shows which engine responded, handles errors gracefully, and never fails silently.

---

## 6. Design System, Theming & Accessibility

- **CSS Custom Properties** on `:root` (`--bg-canvas`, `--bg-surface`, `--bg-elevated`, `--text-primary`, `--text-secondary`, `--accent`, `--accent-soft`, `--border-subtle`, `--p1`..`--p4`).
- **Themes**: Light, Dark, System (`prefers-color-scheme`) + 6 curated palettes + custom hex accent color + background style (`clean`, `mesh`, `dots`, `grid`) + density (`compact`, `comfortable`, `spacious`) + font scale (`sm`, `md`, `lg`) + `reducedMotion`.
- **Accessibility**: WCAG 2.1 AA contrast ratios, semantic landmarks (`<nav>`, `<main>`, `<aside>`), `aria-live` announcements for undo/notifications/AI states, roving/keyboard navigation, visible `:focus-visible` rings, `prefers-reduced-motion` respect.

---

## 7. Routing, Notifications & PWA

- **Navigation State**: Clean view routing (`inbox`, `today`, `upcoming`, `planner`, `calendar`, `project:<id>`, `filter:<id>`, `habits`, `goals`, `focus`, `analytics`, `settings`) synchronized with URL hash (`#/today`, `#/calendar`, etc.) so browser Back/Forward and deep links work cleanly on static hosting without server rewrite rules.
- **Notifications**: Background 30-second reminder checker triggers both in-app `AppNotification` items and `ServiceWorkerRegistration.showNotification()` / `new Notification()` when permitted.
- **PWA**: `public/manifest.webmanifest` + `public/sw.js` implementing stale-while-revalidate / cache-first for static assets and offline fallback.
