-- v0.4.33: achievements, kept with each player's profile so they follow the player to any device and are in every backup.
-- Empty by default: a profile's achievements are worked out from its Nights History the first time they are needed.
alter table public.profiles add column if not exists achievements jsonb;
