-- Table Top Sabacc v0.2.5: Table Top games (two players, one phone) that count towards profiles.
-- As before, row level security is on with no policies: only the edge functions use these tables.

-- Table Top results are added to the same totals as online games; these columns keep the
-- Table Top share, so the profile can show a breakdown (online = total minus Table Top)
alter table public.profiles
  add column tt_games int not null default 0,
  add column tt_games_won int not null default 0,
  add column tt_rounds int not null default 0,
  add column tt_rounds_won int not null default 0,
  add column tt_nights int not null default 0,
  add column tt_nights_won int not null default 0,
  add column tt_credits_net bigint not null default 0;

-- one row per Table Top night. The phone that runs the night is the owner. A seat holds a
-- profile only once that player has confirmed the link on their own phone.
create table public.tabletop (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references public.profiles(id) on delete cascade,
  seats jsonb not null default '[null,null]'::jsonb,
  start_pids jsonb,                                  -- the profiles in the night's START, fixed once play begins
  claimed jsonb not null default '{}'::jsonb,         -- seat -> profile that claimed a guest seat afterwards
  unclaimed jsonb not null default '{}'::jsonb,       -- seat -> stats waiting for a claim
  stat_keys jsonb not null default '[]'::jsonb,
  summary jsonb,
  link_code text,
  link_seat int,
  link_target uuid,
  link_expires timestamptz,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tabletop_link_code on public.tabletop (link_code) where link_code is not null;
create index tabletop_link_target on public.tabletop (link_target) where link_target is not null;
create index tabletop_owner on public.tabletop (owner);

-- one-time codes that let a guest add a finished night to their profile (24 hours)
create table public.tabletop_claims (
  hash text primary key,
  game uuid not null references public.tabletop(id) on delete cascade,
  seat int not null,
  expires timestamptz not null
);
create index tabletop_claims_game on public.tabletop_claims (game);

alter table public.tabletop enable row level security;
alter table public.tabletop_claims enable row level security;

-- add_stats now also takes the tt_ columns; older callers that send only the totals still work
create or replace function public.add_stats(p uuid, d jsonb) returns void
language sql security invoker set search_path = '' as $$
  update public.profiles set
    games = games + coalesce((d->>'games')::int, 0),
    games_won = games_won + coalesce((d->>'games_won')::int, 0),
    rounds = rounds + coalesce((d->>'rounds')::int, 0),
    rounds_won = rounds_won + coalesce((d->>'rounds_won')::int, 0),
    nights = nights + coalesce((d->>'nights')::int, 0),
    nights_won = nights_won + coalesce((d->>'nights_won')::int, 0),
    credits_net = credits_net + coalesce((d->>'credits_net')::bigint, 0),
    tt_games = tt_games + coalesce((d->>'tt_games')::int, 0),
    tt_games_won = tt_games_won + coalesce((d->>'tt_games_won')::int, 0),
    tt_rounds = tt_rounds + coalesce((d->>'tt_rounds')::int, 0),
    tt_rounds_won = tt_rounds_won + coalesce((d->>'tt_rounds_won')::int, 0),
    tt_nights = tt_nights + coalesce((d->>'tt_nights')::int, 0),
    tt_nights_won = tt_nights_won + coalesce((d->>'tt_nights_won')::int, 0),
    tt_credits_net = tt_credits_net + coalesce((d->>'tt_credits_net')::bigint, 0),
    updated_at = now()
  where id = p;
$$;
revoke execute on function public.add_stats(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.add_stats(uuid, jsonb) to service_role;
