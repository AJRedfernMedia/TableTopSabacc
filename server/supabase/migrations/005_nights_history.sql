-- Table Top Sabacc v0.2.9: the Nights History.
-- One row per finished night, online or Table Top. As with the other tables,
-- row level security is on with no policies: only the edge functions read it.
create table public.nights (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('online','tabletop')),
  ref uuid not null unique,                 -- the session or Table Top record it came from
  started_at timestamptz,
  ended_at timestamptz not null default now(),
  settings jsonb not null,
  players jsonb not null,                   -- [{pid,name,colour,avatar,credits,net,wins,played}]
  games jsonb not null default '[]'::jsonb,  -- each game with its rounds, hands and Shift Tokens
  winner int,
  note text,
  pids jsonb not null default '[]'::jsonb    -- the profiles who played, for each player's list
);
create index nights_pids on public.nights using gin (pids jsonb_path_ops);
create index nights_ended on public.nights (ended_at desc);
alter table public.nights enable row level security;

-- online nights that already finished (their games have no round detail yet)
insert into public.nights (kind, ref, started_at, ended_at, settings, players, games, note, pids)
select 'online', s.id, s.created_at, s.updated_at, s.state->'settings',
  (select jsonb_agg(jsonb_build_object('pid', p->'pid', 'name', p->'name', 'colour', p->'colour', 'avatar', p->'avatar',
     'credits', p->'credits', 'net', (p->>'credits')::int - (s.state->'settings'->>'startCredits')::int,
     'wins', coalesce(p->'wins', '0'::jsonb), 'played', coalesce(p->'played', '0'::jsonb)) order by x.ord)
   from jsonb_array_elements(s.state->'players') with ordinality as x(p, ord)),
  coalesce(s.state->'night'->'games', '[]'::jsonb),
  s.state->>'ended',
  (select coalesce(jsonb_agg(p->'pid') filter (where p->>'pid' is not null), '[]'::jsonb) from jsonb_array_elements(s.state->'players') p)
from public.sessions s
where s.state->>'screen' = 'final'
on conflict (ref) do nothing;

-- the night's winner: the one player with the most credits (none on a tie)
update public.nights n set winner = w.idx
from (
  select id,
    (select (x.ord - 1)::int from jsonb_array_elements(players) with ordinality as x(p, ord)
      where (x.p->>'credits')::int = (select max((q->>'credits')::int) from jsonb_array_elements(players) q) limit 1) as idx,
    (select count(*) from jsonb_array_elements(players) q
      where (q->>'credits')::int = (select max((r->>'credits')::int) from jsonb_array_elements(players) r)) as tops
  from public.nights
) w
where n.id = w.id and w.tops = 1 and n.winner is null;
