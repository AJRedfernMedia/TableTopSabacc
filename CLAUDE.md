# Working on Table Top Sabacc

The owner wants **every change to the tracker committed and pushed to this repository** (`AJRedfernMedia/TableTopSabacc`, branch `main`). GitHub Pages publishes `main` to https://ajredfernmedia.github.io/TableTopSabacc/ automatically.

## For every update

1. Edit `src/index.src.html` (never `index.html` by hand). Swap SVGs in `src/icons/` or `src/values/` if the change is to artwork.
2. Bump `VERSION` in `src/index.src.html` (and the matching "Kessel Sabacc Table Tracker vX.Y.Z" comment). Update the version line in `README.md`.
3. Rebuild: `python3 tools/build.py`.
4. Test: `python3 tests/unit.py` (all PASS) and `python3 tests/play_game.py` (ends with `ERRORS []`). Add a rule check to `tests/unit.py` for any rule change.
5. Commit with a short message naming the version and what changed, then push to `main`.
6. If the owner also uses the Claude artifact version, publish the same `index.html` there too so both match.
7. Tell the owner the version, what changed, and that the live site updates within a minute or two.

## House style

- British English. No em dashes in any text the players see.
- Two-sided layout: Player 1 at the bottom, Player 2's half rotated 180 degrees. Every screen must fit each half without scrolling on a phone inside the Claude app (test around 395 x 755).
- The game engine (`reduce(state, action)`) stays pure: random values (spin, dice, deals) arrive in the action, so a future multi-phone version can replay the same actions.
