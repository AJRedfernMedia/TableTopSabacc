# Working on Sabacc Datapad

The owner tests every change before it goes live. Two places:

- **Test copy:** the Claude artifact "Sabacc Datapad" (slug `9c8d5d81-1d52-4313-9a32-d01accdc9410`), opened on the owner's phone inside Claude.
- **Live site:** branch `main` of this repository, which GitHub Pages publishes to https://ajredfernmedia.github.io/TableTopSabacc/.
- **Online test build:** online play can't run inside the Claude artifact (it can't reach the server), so online changes are also pushed to the separate repository `AJRedfernMedia/TableTopSabacc-Preview` (branch `main`), published at https://ajredfernmedia.github.io/TableTopSabacc-Preview/.
- **Admin portal:** `admin.html`. Sign-in is email + password + authenticator code (Supabase Auth MFA, aal2); the `admin` function also checks the `admins` table. Never put data, emails or secrets in the page itself.
- **Keep-alive:** `.github/workflows/keep-alive.yml` (on `main`, because GitHub only runs scheduled jobs from the default branch) sends `{op:'ping'}` to the `game` function four times a day so the free Supabase project is never paused; it also re-enables itself and stamps the `keep-alive` branch monthly. It is the one exception to the preview-first rule. The admin Overview shows when it last ran.
- **Server:** Supabase project `TableTopSabacc` (ref `skfhbqfaubjgervucaqp`, London). Tables are locked (RLS on, no policies); only the `game` edge function touches them. The live site and the preview build share this one server, so keep server changes backwards compatible until the owner releases.

All work is saved on the `preview` branch. **Never push to `main` until the owner says to release.**

## For every update

1. Work on the `preview` branch. Edit `src/index.src.html`, `src/engine.js` (Kessel rules), `src/online.js` (online screens), `src/shift.js` (Coruscant Shift rules), `src/shiftui.js` (Choose Your Game and the Coruscant Shift screens), `src/redlion.js` (Red Lion Shift rules), `src/redlionui.js` (its screens), `src/spike.js` (Corellian Spike rules), `src/spikeui.js` (its screens) `src/shiftnet.js` (both Shift games and Corellian Spike online, and their stats) or `src/motion.js` (every animation: dice, chips, results, the logo), never `index.html` by hand. Swap SVGs in `src/icons/` or `src/values/` if the change is to artwork.
2. Bump `VERSION` in `src/index.src.html` (and the matching "Sabacc Datapad vX.Y.Z" comment). Update the version line in `README.md`.
3. Rebuild: `python3 tools/build.py`.
4. Test: `python3 tests/unit.py` (all PASS), `python3 tests/play_game.py`, `node tests/shift_rules.js`, `python3 tests/shift_game.py`, `node tests/redlion_rules.js`, `python3 tests/redlion_game.py`, `node tests/spike_rules.js` `python3 tests/spike_game.py` and `python3 tests/motion_test.py` (the animations), `python3 tests/motion_more.py` (folding, close reveals and Frozen in Carbonite), `node tests/deck_check.js` and `python3 tests/deck_check.py` (no card entered more often than the deck holds it) (each ends with `ERRORS []`) and, for online changes, `python3 tests/online_game.py 3` (ends with `ERRORS []`; it runs `tools/devserver.js`), `node tests/shift_online_core.js`, `python3 tests/shift_online.py shift 3`, `python3 tests/shift_online.py shift 4 raise`, `python3 tests/shift_online.py redlion 3`, `python3 tests/shift_online.py spike N` for N from 2 to 6, `python3 tests/shift_online.py spike 4 raise`, `python3 tests/shift_online.py spike 2 basic`, `python3 tests/motion_online.py kessel`, `spike` and `shift`, `python3 tests/shift_raise.py`, `python3 tests/seat_rows.py` (the row of players on a phone), `python3 tests/redlion_bet.py`, `python3 tests/admin_test.py`, `python3 tests/stats_screen.py`, `node tests/tabletop_core.js`, `python3 tests/announce_to.py` (who an announcement is sent to) and `python3 tests/tabletop_link.py` and `python3 tests/site_refresh.py` (an open Datapad picks up new admin settings) and, for admin portal changes, `python3 tests/admin_reload.py` (each ends with `ERRORS []`). For Table Screen layout changes, also `python3 tests/table_shapes.py N` for each N from 2 to 6, one at a time (all PASS). Add a rule check to `tests/unit.py` for any rule change.
5. Publish the new `index.html` to the Claude artifact above so the owner can test it. For online changes, also push `index.html`, `admin.html`, `robots.txt`, `manifest.webmanifest`, `icons/`, `vendor/` and `.nojekyll` to the preview repository. If the app icon artwork (`src/app-icon.svg`) changes, run `python3 tools/icons.py` first. If `src/engine.js`, `src/shift.js`, `src/redlion.js`, `src/spike.js`, `server/core.js`, `server/admin.js`, `server/nights.js` or `server/supabase/store.ts` changed, redeploy the edge functions that use the changed code, `game` and/or `admin` (files in `server/supabase/functions/<name>/`, `verify_jwt` false; each checks its own callers). A change only one function calls (for example an admin-only store method) needs only that function redeployed; the other picks it up at its next deploy. Since v0.2.11 both functions use the same `engine.js`, `core.js` and `nights.js` (the build copies them).
6. Commit with a short message naming the version and what changed, and push to `preview`.
7. Tell the owner the version and what changed, then **ask them to test it and confirm whether to release it to GitHub**.
8. **Back-end changes reach the live site straight away.** The live site and the preview build share one Supabase project, so a database migration or an edge function redeploy (`game` or `admin`) affects live players before any release. Whenever a change touches the server, say so plainly in the update: what changed, whether the live site is affected, and how (no effect, works the same, or a visible difference). If a server change could break or change the live site, explain it and ask the owner before deploying it. Changes only to `index.html`, `admin.html` or the tests never affect the live site until a release.

## Releasing (only when the owner confirms)

1. Merge `preview` into `main` (fast-forward when possible) and push `main`.
2. Tell the owner which version is now live; the site updates within a minute or two.

## House style

- British English. No em dashes in any text the players see.
- Headings, prompts, statuses, buttons and labels are in title case, with small joining words ("or", "and", "of", "the", "in", "to") in lower case unless they come first: "You Folded", "Choosing Now", "Match, Raise or Fold?", "In for 25". Full sentences and descriptions stay in sentence case.
- Two-sided layout: Player 1 at the bottom, Player 2's half rotated 180 degrees. Every screen must fit each half without scrolling on a phone inside the Claude app (test around 395 x 755).
- The game engine (`reduce(state, action)`) stays pure: random values (spin, dice, deals) arrive in the action, so a future multi-phone version can replay the same actions.
