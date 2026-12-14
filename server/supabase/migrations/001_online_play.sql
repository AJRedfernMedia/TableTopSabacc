-- Table Top Sabacc v0.2.0: online play.
-- Every table has row level security switched on and no policies, so phones
-- cannot read or write any of it directly. Only the `game` edge function
-- (which uses the service role) touches these tables.

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  secret_hash text not null,
  name text not null check (char_length(name) between 1 and 16),
  colour text not null,
  avatar text,
  games int not null default 0,
  games_won int not null default 0,
  rounds int not null default 0,
  rounds_won int not null default 0,
  nights int not null default 0,
  nights_won int not null default 0,
  credits_net bigint not null default 0,
  move_hash text,
  move_expires timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_move_hash on public.profiles (move_hash) where move_hash is not null;

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  code text not null check (code ~ '^[S1-6I]{6}$'),
  status text not null default 'lobby' check (status in ('lobby','playing','ended')),
  host uuid not null references public.profiles(id),
  settings jsonb not null,
  members jsonb not null default '[]'::jsonb,
  state jsonb,
  history jsonb not null default '[]'::jsonb,
  stat_keys jsonb not null default '[]'::jsonb,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index sessions_live_code on public.sessions (code) where status <> 'ended';
create index sessions_host on public.sessions (host);

create table public.presence (
  session_id uuid not null references public.sessions(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  last_seen timestamptz not null default now(),
  primary key (session_id, profile_id)
);
create index presence_profile on public.presence (profile_id);

alter table public.profiles enable row level security;
alter table public.sessions enable row level security;
alter table public.presence enable row level security;

-- adds to a player's stats in one step, so two games finishing together can't lose a count
create function public.add_stats(p uuid, d jsonb) returns void
language sql security invoker set search_path = '' as $$
  update public.profiles set
    games = games + coalesce((d->>'games')::int, 0),
    games_won = games_won + coalesce((d->>'games_won')::int, 0),
    rounds = rounds + coalesce((d->>'rounds')::int, 0),
    rounds_won = rounds_won + coalesce((d->>'rounds_won')::int, 0),
    nights = nights + coalesce((d->>'nights')::int, 0),
    nights_won = nights_won + coalesce((d->>'nights_won')::int, 0),
    credits_net = credits_net + coalesce((d->>'credits_net')::bigint, 0),
    updated_at = now()
  where id = p;
$$;
revoke execute on function public.add_stats(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.add_stats(uuid, jsonb) to service_role;
