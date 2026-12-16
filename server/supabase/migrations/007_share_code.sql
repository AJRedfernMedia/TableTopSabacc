-- v0.2.32: "Use on Another Device". A player's one-time device code carries their own key, sealed with the code
-- (AES-GCM), so another device becomes the same profile. Cleared when the code is used. Nullable, so older
-- functions and the live site are unaffected.
alter table public.profiles add column if not exists move_box text;
