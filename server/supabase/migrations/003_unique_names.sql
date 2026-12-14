-- Table Top Sabacc v0.2.2: player names are unique (ignoring capitals), so nobody appears twice in a game.
-- Any existing duplicates keep the oldest profile's name; later ones get " (2)", " (3)" and so on.
with d as (
  select id, name, row_number() over (partition by lower(name) order by created_at) as rn
  from public.profiles where kind = 'player'
)
update public.profiles p set name = left(d.name, 12) || ' (' || d.rn || ')'
from d where p.id = d.id and d.rn > 1;

create unique index profiles_player_name on public.profiles (lower(name)) where kind = 'player';
