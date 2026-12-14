-- Table Top Sabacc v0.2.1: table screens without profiles, site settings and the admin portal.
-- As before, every table has row level security on and no policies: only the edge functions use them.

-- table screens get their own device identity, kept apart from players (no stats, not listed)
alter table public.profiles add column kind text not null default 'player' check (kind in ('player','table'));
create index profiles_kind_name on public.profiles (kind, name);

-- deleting a player who once hosted a game leaves that old game without a host
alter table public.sessions alter column host drop not null;
alter table public.sessions drop constraint sessions_host_fkey;
alter table public.sessions add constraint sessions_host_fkey foreign key (host) references public.profiles(id) on delete set null;
create index sessions_created on public.sessions (created_at);
create index sessions_members on public.sessions using gin (members jsonb_path_ops);

-- announcement, online on or off, and default game settings
create table public.site_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- accounts allowed into the admin portal (Supabase Auth users)
create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- every change made in the admin portal
create table public.admin_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  admin text not null,
  action text not null,
  detail jsonb
);

alter table public.site_settings enable row level security;
alter table public.admins enable row level security;
alter table public.admin_log enable row level security;
