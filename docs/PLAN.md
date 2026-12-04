# Cadence — Development Plan & Analysis

## Phase 1: Requirements Analysis, Assumptions & Resolutions

### 1.1 Product Vision
**Cadence** is a free-forever, local-first, AI-powered personal productivity assistant and to-do application. Unlike traditional task managers where AI is a bolted-on chat sidebar, Cadence integrates an intelligent scheduling, parsing, planning, and reflection engine into every stage of task management—while remaining 100% functional offline and with zero paid API keys required via a deterministic heuristic fallback engine.

### 1.2 Ambiguities & Resolved Design Decisions
| Area | Ambiguity / Question | Sensible Default Resolution |
|---|---|---|
| **Offline vs Cloud Storage** | Users may want zero-setup offline usage or multi-device sync via Supabase. | Default to **IndexedDB** (`cadence-db`) for all primary entities (tasks, projects, sections, habits, goals, time blocks, focus sessions, notifications, attachments) and `localStorage` for lightweight UI preferences/AI keys. Abstract everything behind an `IDataRepository` interface so switching to **Supabase** (Postgres + Auth) is a runtime toggle in Settings without rewriting UI or domain logic. |
| **Attachments Storage** | Local IndexedDB cannot store unlimited multi-GB files safely across browsers. | Store attachment metadata and binary `Blob`s in an IndexedDB `attachments` object store with explicit client-side limits: **5 MB max per file**, **25 MB max per task**, and a **100 MB advisory quota** displayed in Settings with cleanup controls. |
| **AI Availability & Privacy** | Users may lack an API key, hit free-tier rate limits, or prefer fully local inference. | Implement an `IAIProvider` pipeline with 3 adapters: (1) **Ollama** (local self-hosted HTTP `localhost:11434`), (2) **Google Gemini Free Tier** (user-supplied API key stored locally), and (3) **Offline Heuristic Engine** (rule-based NLP parser, priority/duration estimator, scheduler, diff-based rescheduler, and insights generator). Automatic fallback to Heuristic Engine whenever a remote/local LLM errors, times out, or hits rate limits, with clear status badges. |
| **Natural-Language Quick Add** | Parsing dates, times, priorities, tags, projects, recurrence, and duration from free text. | Build a fast, synchronous local NLP parser (`nlParser.ts`) that powers **instant live preview** as the user types (zero latency/API cost), optionally enhanced by the active LLM provider for complex multi-task paragraphs or vague instructions. |
| **Smart Reschedule & AI Actions** | AI modifying user tasks could cause unintended data loss. | Every AI action (task creation from chat, bulk breakdown, smart reschedule) generates a structured **Action Proposal / Schedule Diff** with Accept / Reject controls and pushes to the global **Undo/Redo** history stack. |
| **Recurrence Engine** | Complex patterns like "every 2nd Tuesday" or "last weekday of month" need reliable calculation. | Implement a self-contained RFC-like recurrence model (`RecurrenceRule`) supporting `daily`, `weekly`, `monthly`, `yearly`, and `nthWeekday` patterns (`every 2nd Tuesday`, `every 3 days`, `weekdays`, etc.), generating next occurrences cleanly upon completion and projecting future instances onto the Calendar without duplicating database rows prematurely. |
| **Calendar & Time-Blocking** | Tasks can have a due date, a start date, a hard deadline, and scheduled time blocks. | Support distinct `startDate`, `dueDate`, `deadline`, and `TimeBlock` entries (`date`, `startMinutes`, `durationMinutes`). Users can drag tasks onto Daily/Weekly calendar slots to create or move time blocks and drag the bottom handle to resize duration. |
| **Notifications in Browser** | Browser `Notification` API only fires while the app or service worker is active. | Combine the Web Notifications API (with permission prompt and Service Worker notification support) with an in-app **Reminders & Notifications Center** plus a background scheduler tick every 30 seconds while open, and clear documentation of browser background limitations. |
| **Cost Transparency** | Prompt requires INR estimates and honest free-tier limits. | Document exact free-tier quotas (Gemini API free tier RPM/TPM/RPD, Ollama local hardware notes, Vercel/Netlify/Cloudflare Pages, Supabase Free Tier) and realistic INR operating costs in `docs/AI_LIMITS_AND_COSTS.md`. |

---

## Phase 2: Milestones, Task Breakdown & Dependencies

### Milestone 1: Foundation, Design System & Data Layer
- Initialize Vite + React 19 + TypeScript + Tailwind CSS + Lucide + Framer Motion + dnd-kit + Recharts + Vitest + Playwright.
- Define CSS design tokens (color themes, light/dark/system, typography scale, spacing, radii, shadows, motion tokens, reduced-motion support).
- Define core TypeScript domain models (`src/types/domain.ts`).
- Implement `IDataRepository`, `IndexedDBRepository`, `SupabaseRepository` (with auth + sync bridge), and `RepositoryContext`.
- Create SQL migrations & RLS policies (`supabase/migrations/001_initial_schema.sql`).
- Create seed/sample dataset & onboarding flow.

### Milestone 2: Core Task Engine, Undo/Redo, Views & Drag-and-Drop
- Implement recurrence engine (`src/utils/recurrence.ts`), NLP quick-add parser (`src/utils/nlParser.ts`), and filter/search engine (`src/utils/filters.ts`).
- Build global state store with Undo/Redo command history (`src/store/useAppStore.ts`).
- Build **Inbox**, **Today / Dashboard** (with customizable/draggable/hideable widgets), **Upcoming**, **Project View** (nested folders, sections), **Labels & Saved Filters**, **Favorites**.
- Build **List View**, **Kanban Board View** (dnd-kit cross-column & reorder), and **Task Detail Drawer** (markdown notes, subtasks checklist + progress bar, attachments, dates, recurrence, best-time badge, AI breakdown button).
- Implement Bulk Actions toolbar, Keyboard Shortcuts (`?` cheat-sheet), and Command Palette (`Ctrl/Cmd+K`).

### Milestone 3: Deeply Integrated AI Productivity Assistant
- Build AI Provider abstraction (`src/services/ai/`):
  - `HeuristicAIAdapter`: deterministic NLP, multi-task splitting, auto-suggest priority/tags/duration/project, task breakdown templates, greedy interval scheduler, smart reschedule diff engine, procrastination/overload insights, conversational intent executor.
  - `OllamaAIAdapter`: local REST client (`/api/chat` / `/api/generate`) with JSON schema prompts, model selector, connection test, and timeout handling.
  - `GeminiAIAdapter`: Gemini REST `generateContent` with user-supplied API key, structured JSON output parsing, rate-limit (429) tracking, and automatic fallback.
- Wire AI across the app:
  - Live NL Quick-Add bar + Multi-task "Brain Dump" converter.
  - Auto-suggest chips on task creation.
  - One-click "Break into subtasks" in Task Detail & Task Card.
  - Daily & Weekly Plan Generator + Best-Time Suggestions.
  - Overdue & Neglected Task Nudges banner/panel.
  - Smart Reschedule modal ("I lost 3 hours today", "I'm sick tomorrow", custom disruption) with visual Before/After diff and Accept/Reject.
  - AI Assistant Drawer/View with full workspace context, executable action previews, and Undo support.

### Milestone 4: Calendar, Time-Blocking, Pomodoro & Notifications
- Build **Calendar View** (Day, Week, Month modes) with drag-and-drop task scheduling, time-slot drag-to-move, bottom-edge resize handle for time-blocks, and recurring projection.
- Build **Daily Planner** & **Weekly Planner** focused views.
- Implement `.ics` import & export (`src/utils/ics.ts`).
- Build **Focus Mode & Pomodoro Timer** (configurable work/short break/long break, task binding, automatic session logging to analytics).
- Build **Notifications & Reminders Center** + Web Notifications API integration.

### Milestone 5: Analytics, Habits, Goals, Customization & PWA
- Build **Habits** tracker (daily/weekly habits, streak calculation, 12-week contribution heatmap).
- Build **Goals** manager (linked to projects/tasks, automatic progress calculation).
- Build **Analytics & Reports** (daily/weekly/monthly tabs, Recharts bar/area/pie charts, streak metrics, procrastination/workload alerts, AI-written summary).
- Build **Settings & Customization** (Light/Dark/System, 6 curated color themes + custom accent picker, density, font size, background styles, AI provider config, Supabase sync toggle, JSON/CSV export & import, attachment storage manager).
- Configure **PWA** (web app manifest, service worker offline caching, install prompt handling).

### Milestone 6: Testing, Optimization & Verification
- Unit tests (Vitest): recurrence engine, NL parser, AI heuristic scheduler/rescheduler, ICS import/export, streaks & analytics calculations, repository CRUD & export/import.
- E2E & Accessibility tests (Playwright + axe-core): task CRUD, quick add, drag-and-drop, AI plan & smart reschedule diff, Pomodoro, themes, export/import, keyboard navigation, mobile responsiveness.
- Performance optimization: `React.lazy` route/view splitting (especially Recharts), memoized selectors, chunked/virtualized long task lists.
- Complete `docs/FEATURE_CHECKLIST.md` and `README.md`.

### Dependency Graph
```
[Design Tokens & Types]
        │
        ├──▶ [Repository Layer (IndexedDB + Supabase)] ──▶ [Seed Data & Onboarding]
        │
        ├──▶ [Domain Engines: Recurrence, NL Parser, ICS, Filters]
        │
        └──▶ [AI Service Layer: Heuristic + Ollama + Gemini]
                    │
                    ▼
        [App Store + Undo/Redo + Notifications]
                    │
        ┌───────────┼───────────────────┬──────────────────┐
        ▼           ▼                   ▼                  ▼
  [Task Views:   [Calendar &        [AI Planner,      [Habits, Goals,
   List/Kanban]   Time-Blocking]     Reschedule, Chat]  Pomodoro & Analytics]
        │           │                   │                  │
        └───────────┴───────────────────┴──────────────────┘
                                │
                                ▼
             [PWA, Settings, Tests, Optimization, Docs]
```
