-- Cadence Postgres / Supabase Schema Migration (001_initial_schema.sql)
-- Follows Supabase Postgres Best Practices:
--   - UUID PKs matched to client UUIDs for local-first to cloud migration
--   - Explicit B-tree indexes on all user_id & foreign key columns
--   - RLS enabled on every table with (select auth.uid()) for single-evaluation caching

create extension if not exists "pgcrypto";

-- 1. Projects (including nested folders)
create table if not exists public.projects (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  color text not null default '#4f46e5',
  icon text not null default 'folder',
  parent_id uuid references public.projects(id) on delete set null,
  is_folder boolean not null default false,
  is_favorite boolean not null default false,
  view_mode text not null default 'list' check (view_mode in ('list', 'board')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists idx_projects_user_id on public.projects (user_id);
create index if not exists idx_projects_parent_id on public.projects (parent_id);

-- 2. Sections within projects
create table if not exists public.sections (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0
);
create index if not exists idx_sections_user_id on public.sections (user_id);
create index if not exists idx_sections_project_id on public.sections (project_id);

-- 3. Labels
create table if not exists public.labels (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  color text not null default '#0ea5e9'
);
create index if not exists idx_labels_user_id on public.labels (user_id);

-- 4. Saved Filters
create table if not exists public.saved_filters (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  color text not null default '#4f46e5',
  icon text not null default 'filter',
  rule jsonb not null default '{}'::jsonb
);
create index if not exists idx_saved_filters_user_id on public.saved_filters (user_id);

-- 5. Tasks
create table if not exists public.tasks (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null default '',
  priority smallint not null default 4 check (priority between 1 and 4),
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done')),
  project_id text not null default 'inbox',
  section_id uuid references public.sections(id) on delete set null,
  tags jsonb not null default '[]'::jsonb,
  start_date text,
  due_date text,
  due_time text,
  deadline text,
  estimated_minutes integer not null default 30,
  energy_level text not null default 'medium' check (energy_level in ('low', 'medium', 'high')),
  recurrence jsonb,
  subtasks jsonb not null default '[]'::jsonb,
  attachments jsonb not null default '[]'::jsonb,
  is_pinned boolean not null default false,
  is_favorite boolean not null default false,
  sort_order integer not null default 0,
  postpone_count integer not null default 0,
  reminder_minutes_before integer,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_tasks_user_status_due on public.tasks (user_id, status, due_date);
create index if not exists idx_tasks_project_id on public.tasks (user_id, project_id);

-- 6. Time Blocks (Calendar Scheduling)
create table if not exists public.time_blocks (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  title text not null,
  date text not null,
  start_minutes integer not null check (start_minutes >= 0 and start_minutes < 1440),
  duration_minutes integer not null check (duration_minutes > 0),
  color text not null default '#4f46e5',
  completed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_time_blocks_user_date on public.time_blocks (user_id, date);

-- 7. Habits
create table if not exists public.habits (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text not null default '',
  frequency text not null default 'daily' check (frequency in ('daily', 'weekly')),
  target_per_week integer not null default 7,
  color text not null default '#16a34a',
  icon text not null default 'flame',
  completions jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_habits_user_id on public.habits (user_id);

-- 8. Goals
create table if not exists public.goals (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null default '',
  target_date text,
  linked_project_id text,
  linked_task_ids jsonb not null default '[]'::jsonb,
  manual_progress integer not null default 0 check (manual_progress between 0 and 100),
  use_auto_progress boolean not null default true,
  status text not null default 'active' check (status in ('active', 'completed')),
  color text not null default '#0ea5e9',
  created_at timestamptz not null default now()
);
create index if not exists idx_goals_user_id on public.goals (user_id);

-- 9. Focus / Pomodoro Sessions
create table if not exists public.focus_sessions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  mode text not null check (mode in ('work', 'short_break', 'long_break')),
  duration_minutes integer not null,
  started_at timestamptz not null,
  completed_at timestamptz not null
);
create index if not exists idx_focus_sessions_user_id on public.focus_sessions (user_id);

-- 10. Notifications
create table if not exists public.notifications (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  message text not null,
  type text not null default 'system' check (type in ('reminder', 'nudge', 'ai', 'system')),
  task_id uuid references public.tasks(id) on delete set null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_notifications_user_id on public.notifications (user_id);

-- 11. User Preferences (1 row per user)
create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preferences jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- Enable Row Level Security & Optimized Policies
-- ============================================================================
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'projects', 'sections', 'labels', 'saved_filters',
    'tasks', 'time_blocks', 'habits', 'goals',
    'focus_sessions', 'notifications', 'user_preferences'
  ] loop
    execute format('alter table public.%I enable row level security;', tbl);

    execute format(
      'create policy "%s_select_own" on public.%I for select to authenticated using ((select auth.uid()) = user_id);',
      tbl, tbl
    );
    execute format(
      'create policy "%s_insert_own" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id);',
      tbl, tbl
    );
    execute format(
      'create policy "%s_update_own" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);',
      tbl, tbl
    );
    execute format(
      'create policy "%s_delete_own" on public.%I for delete to authenticated using ((select auth.uid()) = user_id);',
      tbl, tbl
    );
  end loop;
end $$;
