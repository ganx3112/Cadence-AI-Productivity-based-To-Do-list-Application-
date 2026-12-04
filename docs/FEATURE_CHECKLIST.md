# Cadence — Feature Verification Checklist (Phase 8)

## 1. Non-Negotiable Rules
- [x] **Free forever:** Zero paywalls, zero Pro tiers, zero locked features or subscription gates.
- [x] **AI woven throughout:** Integrated in Quick Add, Brain Dump, Auto-Suggest, Task Breakdown, Daily/Weekly Planner, Calendar Auto-Block, Smart Reschedule Diff, Nudges, AI Chat, and Analytics Insights.
- [x] **Free / Self-hostable AI + Fallback:** Ollama adapter, user-supplied Gemini key adapter, and built-in deterministic Offline Heuristic Engine fallback with clear `providerUsed` & `fallbackReason` indicators.
- [x] **Real functionality only:** No placeholder buttons or "coming soon" stubs.
- [x] **Cost & limit transparency:** Documented in [docs/AI_LIMITS_AND_COSTS.md](AI_LIMITS_AND_COSTS.md) with INR estimates.

## 2. Tech Stack & Architecture
- [x] React 19 + Vite + TypeScript + Tailwind CSS + Lucide icons + Framer Motion + dnd-kit + Recharts.
- [x] Local-first IndexedDB (`idb`) + `localStorage` via `IDataRepository` abstraction.
- [x] Optional Supabase adapter (`SupabaseRepository`) + SQL schema & RLS policies (`supabase/migrations/001_initial_schema.sql`).
- [x] PWA support (`public/manifest.webmanifest`, `public/sw.js`, `public/icons/icon.svg`).

## 3. Core Task Management (3.1)
- [x] Create, edit, delete, and organize tasks.
- [x] Priorities P1–P4 with visual badges and rings.
- [x] Markdown descriptions/notes (Write & Preview tabs), tags, and local IndexedDB attachments (with 5 MB/file, 25 MB/task, 100 MB advisory limits).
- [x] Start dates, due dates/times, and hard deadlines.
- [x] Recurring tasks (daily, weekly, monthly, yearly, custom intervals, nthWeekday like "every 2nd Tuesday").
- [x] Subtasks & checklists with live progress bars.
- [x] Drag-and-drop reordering in List view and cross-column dragging in Kanban Board view (`@dnd-kit`).
- [x] Bulk actions bar (complete, move project, priority, Today/Tomorrow, delete).
- [x] Undo/Redo stack (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`, toast Undo).
- [x] Keyboard shortcuts, `?` cheat-sheet modal, and `Ctrl/Cmd+K` Command Palette.

## 4. AI-Powered Productivity Assistant (3.2)
- [x] Natural-language quick add with live parsed field preview.
- [x] Multi-task paragraph / vague instruction conversion (`BrainDumpModal`).
- [x] Auto-suggest priority, project, tags, duration, and best-time window.
- [x] One-click task breakdown into subtasks.
- [x] Daily & weekly plan generation with calendar time-block commit.
- [x] Overdue & neglected task detection with gentle nudges (`NudgesBanner`).
- [x] Smart reschedule diff modal (`SmartRescheduleModal`) with Accept / Reject.
- [x] Context-aware AI chat drawer (`AIAssistantDrawer`) with previewed, undoable actions.
- [x] Productivity insights & burnout/procrastination warnings (`AnalyticsView`).
- [x] Loading, error, and fallback states on AI surfaces.

## 5. Calendar & Scheduling (3.3)
- [x] Daily, Weekly, and Monthly calendar views.
- [x] Drag-and-drop task scheduling onto time slots + drag-to-move + bottom-edge resize handle.
- [x] Reminders & notifications center (`NotificationsPopover`) + Web Notification API & chime.
- [x] Recurring task projection across dates (`doesRecurrenceOccurOn`).
- [x] `.ics` export and import (`src/utils/ics.ts`).

## 6. Themes, Analytics & Extras (3.4–3.6)
- [x] Light, Dark, and System-default modes + 6 color themes + custom hex accent.
- [x] Customizable Today dashboard widgets (show/hide & reorder).
- [x] Canvas backgrounds (clean, mesh, dots, grid), density, font size, reduced motion.
- [x] Daily/weekly/monthly analytics reports with Recharts + AI summary.
- [x] Habits tracker with streaks & 12-week heatmap.
- [x] Goals linked to projects/tasks with auto-progress.
- [x] Focus Mode & configurable Pomodoro timer tied to tasks & analytics.
- [x] Projects & nested folders, sections, labels, saved filters, Inbox, Favorites, Pinned, Search.
- [x] JSON & CSV export/import and onboarding with sample data option.
