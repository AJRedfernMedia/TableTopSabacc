-- v0.4.37: which games a player has been let into. Only Red Lion Shift uses it: {"redlion":{"on":true,"at":"...","by":"admin|join|played","from":"name"}}
-- Nothing reads it until the game and admin functions are updated, and an empty value changes nothing.
alter table public.profiles add column if not exists access jsonb;
