# Cadence — Free-Forever AI-Powered To-Do List & Personal Productivity Assistant

Cadence is a modern, local-first, offline-capable AI productivity assistant that helps you capture tasks naturally, plan your day and week, time-block on a calendar, build habits, track goals, run Pomodoro focus sessions, and stay ahead of deadlines—with **zero paywalls, zero subscriptions, and zero locked features**.

---

## Key Features

### Task Management
- **Full CRUD & Organization:** Projects, nested folders, sections, labels/tags, saved filters, Inbox, Favorites, and Pinned tasks.
- **Priorities & Scheduling:** P1–P4 visual priorities, start dates, due dates/times, hard deadlines, energy levels (`low` / `medium` / `high`), and time estimates.
- **Rich Notes & Checklists:** Markdown notes with write/preview tabs, subtasks with live progress bars, and local file attachments stored in IndexedDB (5 MB per file, 25 MB per task, 100 MB advisory quota).
- **Advanced Recurrence:** Daily, weekly, monthly, yearly, custom intervals, and Nth-weekday rules (e.g., *"every 2nd Tuesday"*).
- **Views & Interactions:** List view, Kanban Board view (status or project sections) with `@dnd-kit` drag-and-drop, Bulk Actions bar, Undo/Redo stack (`Ctrl/Cmd+Z`), Command Palette (`Ctrl/Cmd+K`), and Shortcut Cheat-Sheet (`?`).

### Deeply Integrated AI Assistant (3-Provider Architecture)
- **Natural-Language Quick Add:** Type `"Submit DBMS assignment tomorrow 6pm, high priority, #college"` and see a live structured preview before saving.
- **Brain Dump to Tasks:** Paste a paragraph or vague instructions and extract multiple structured tasks in one click.
- **Auto-Suggest & 1-Click Breakdown:** Suggests priority, project, tags, duration, and best time window; breaks complex tasks into actionable subtasks.
- **Daily & Weekly Plan Generation:** Schedules open tasks into non-overlapping calendar gaps aligned with your peak energy window.
- **Smart Reschedule Diff:** Tell Cadence *"I lost 3 hours today"* or *"I'm sick tomorrow"* and inspect a Before/After diff to Accept or Reject.
- **Context-Aware AI Chat:** Knows your tasks, projects, calendar blocks, habits, and goals, and proposes executable task actions with Undo support.
- **Overdue/Neglect Nudges & Insights:** Detects repeated postponements, overcommitment, and burnout risks.

### Calendar, Habits, Goals, Focus & Analytics
- **Calendar & Time-Blocking:** Day, Week, and Month views; drag tasks onto hourly slots; drag blocks to move; drag bottom handle to resize duration; `.ics` import and export.
- **Habits & Goals:** Streak tracking, 12-week contribution heatmap, and project-linked auto-progress goals.
- **Focus Mode & Pomodoro:** Configurable work/break durations linked directly to tasks and analytics.
- **Analytics & Reports:** Daily/weekly/monthly Recharts visualizations + AI-written summary reports.
- **Themes & PWA:** Light/Dark/System modes, 6 curated color themes + custom accent picker, canvas backgrounds, density & font scaling, reduced motion, installable offline PWA, JSON & CSV export/import.

---

## Quick Start (Local Mode)

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. Everything runs locally in IndexedDB with zero accounts or API keys required.

### Available Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start Vite development server |
| `npm run typecheck` | Run TypeScript type checking |
| `npm run build` | Typecheck and build production bundle in `dist/` |
| `npm run preview` | Preview production build locally |
| `npm test` | Run Vitest unit & repository tests |
| `npm run test:e2e` | Run Playwright end-to-end & axe accessibility tests |

---

## Configuring AI Providers

Cadence supports three interchangeable AI providers (configured in **Settings -> AI Provider**):

1. **Offline Heuristic Engine (Default):** Runs 100% in your browser with zero external calls, zero rate limits, and complete privacy.
2. **Ollama (Self-Hosted Local LLM):**
   - Install [Ollama](https://ollama.com) and pull a model (e.g. `ollama pull llama3.2`).
   - Start Ollama allowing browser CORS origin:
     - **Windows PowerShell:** `$env:OLLAMA_ORIGINS="*"; ollama serve`
     - **macOS/Linux:** `OLLAMA_ORIGINS="*" ollama serve`
   - In Cadence **Settings -> AI Provider**, choose **Ollama**, verify URL (`http://localhost:11434`), and click **Test & Fetch Models**.
3. **Google Gemini Free Tier (User-Supplied Key):**
   - Create a free API key in [Google AI Studio](https://aistudio.google.com/).
   - Paste your key into **Settings -> AI Provider -> Google Gemini Free Tier**. Your key is stored **only in your browser's `localStorage`** and never hard-coded.
   - See [docs/AI_LIMITS_AND_COSTS.md](docs/AI_LIMITS_AND_COSTS.md) for free-tier rate limits and automatic fallback details.

---

## Optional Cloud Sync with Supabase (Free Tier)

Cadence is local-first by default, with a swappable `IDataRepository` architecture:

1. Create a free project on [Supabase](https://supabase.com/).
2. Run the SQL migration in [supabase/migrations/001_initial_schema.sql](supabase/migrations/001_initial_schema.sql) inside the Supabase SQL Editor (creates all 11 tables, indexes, and Row Level Security policies).
3. Either set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env` (see `.env.example`) **or** enter them directly in **Settings -> Storage Backend** and sign in with email/password.

---

## Free Hosting & Deployment

Cadence builds to a static SPA (`dist/`) and deploys for **₹0/month** on:
- **Cloudflare Pages:** Build command `npm run build`, output directory `dist` (unlimited bandwidth on free tier).
- **Vercel / Netlify:** Connect repository, framework Vite, build `npm run build`, output `dist`.

See [docs/AI_LIMITS_AND_COSTS.md](docs/AI_LIMITS_AND_COSTS.md) for complete INR cost and quota breakdowns, and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) / [docs/PLAN.md](docs/PLAN.md) for system design.
