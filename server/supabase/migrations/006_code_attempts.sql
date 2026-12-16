-- v0.2.20: count wrong codes (join, link, claim, move, stats check), so guessing codes is slowed down.
-- One row per key: 'p:<profile id>' for a signed-in phone, 'n:<ip address>' for an internet connection.
-- Only the game edge function (service role) reads or writes it.
create table public.code_attempts (
  key text primary key,
  count int not null default 0,
  since timestamptz not null default now()
);
alter table public.code_attempts enable row level security;

-- adds one wrong code to a key, starting a new window when the old one is over; tidies old rows as it goes
create function public.code_miss(k text, win_s int) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from public.code_attempts where since < now() - interval '1 day';
  insert into public.code_attempts as a (key, count, since) values (k, 1, now())
  on conflict (key) do update set
    count = case when a.since < now() - make_interval(secs => win_s) then 1 else a.count + 1 end,
    since = case when a.since < now() - make_interval(secs => win_s) then now() else a.since end
  returning a.count into n;
  return n;
end $$;
revoke execute on function public.code_miss(text, int) from public, anon, authenticated;
grant execute on function public.code_miss(text, int) to service_role;
