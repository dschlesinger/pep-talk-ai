-- Pep Talk AI — initial schema: profiles, sessions, résumé storage, RLS.

-- ---------------------------------------------------------------------------
-- profiles: one row per auth user, holding their links + parsed profile text.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  linkedin_url text,
  github_url text,
  resume_path text,
  -- Combined, LLM/Moss-ready text built from résumé + GitHub + LinkedIn.
  profile_text text,
  -- Structured fragments (parser output, GitHub repos, etc.).
  profile_json jsonb,
  -- Set true whenever links/résumé change; the agent rebuilds the Moss index.
  index_dirty boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles_select_own"
  on public.profiles for select
  using (auth.uid() = id);

create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- ---------------------------------------------------------------------------
-- sessions: one row per completed pep-talk call, with boost + transcript.
-- ---------------------------------------------------------------------------
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  room_name text,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  -- Hype on a 1-10 scale at the start and end of the call.
  hype_start integer check (hype_start between 1 and 10),
  hype_end integer check (hype_end between 1 and 10),
  summary text,
  highlights jsonb,
  transcript jsonb,
  moss_session_index text,
  is_public boolean not null default false,
  -- Stable public slug for the shareable hype card.
  share_slug text unique,
  created_at timestamptz not null default now()
);

create index sessions_user_id_idx on public.sessions (user_id);
create index sessions_share_slug_idx on public.sessions (share_slug);

alter table public.sessions enable row level security;

create policy "sessions_select_own"
  on public.sessions for select
  using (auth.uid() = user_id);

-- Public read for shared hype cards (drives /hype/[slug] without auth).
create policy "sessions_select_public"
  on public.sessions for select
  using (is_public = true);

create policy "sessions_insert_own"
  on public.sessions for insert
  with check (auth.uid() = user_id);

create policy "sessions_update_own"
  on public.sessions for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "sessions_delete_own"
  on public.sessions for delete
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Triggers: auto-create a profile row on signup; maintain profiles.updated_at.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Storage: private bucket for résumé uploads, scoped per user folder.
-- Object paths are expected to be "<user_id>/<filename>".
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('resumes', 'resumes', false)
on conflict (id) do nothing;

create policy "resumes_select_own"
  on storage.objects for select
  using (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "resumes_insert_own"
  on storage.objects for insert
  with check (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "resumes_update_own"
  on storage.objects for update
  using (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "resumes_delete_own"
  on storage.objects for delete
  using (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
