-- User Profiles table for onboarding & personalized daily routines
create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  avatar_url text,
  avatar_color text not null default '#4f46e5',
  gender text check (gender in ('male', 'female')),
  role text check (role in ('school_student', 'college_student', 'ceo_employee')),
  routine jsonb not null default '{}'::jsonb,
  onboarding_completed boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.user_profiles enable row level security;

create policy "user_profiles_select_own" on public.user_profiles
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "user_profiles_insert_own" on public.user_profiles
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "user_profiles_update_own" on public.user_profiles
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "user_profiles_delete_own" on public.user_profiles
  for delete to authenticated using ((select auth.uid()) = user_id);
