-- v0.2.36: admin "Issue a Device Code". A player can have extra device keys besides the main one
-- (secret_hash, which the stats widget's check code uses). Empty by default, so nothing changes for anyone yet.
alter table public.profiles add column if not exists extra_hashes jsonb not null default '[]'::jsonb;
