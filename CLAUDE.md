# Working on Table Top Sabacc

The owner tests every change before it goes live. Two places:

- **Test copy:** the Claude artifact "Kessel Sabacc Tracker" (slug `9c8d5d81-1d52-4313-9a32-d01accdc9410`), opened on the owner's phone inside Claude.
- **Live site:** branch `main` of this repository, which GitHub Pages publishes to https://ajredfernmedia.github.io/TableTopSabacc/.

All work is saved on the `preview` branch. **Never push to `main` until the owner says to release.**

## For every update

1. Work on the `preview` branch. Edit `src/index.src.html` (never `index.html` by hand). Swap SVGs in `src/icons/` or `src/values/` if the change is to artwork.
2. Bump `VERSION` in `src/index.src.html` (and the matching "Kessel Sabacc Table Tracker vX.Y.Z" comment). Update the version line in `README.md`.
3. Rebuild: `python3 tools/build.py`.
4. Test: `python3 tests/unit.py` (all PASS) and `python3 tests/play_game.py` (ends with `ERRORS []`). Add a rule check to `tests/unit.py` for any rule change.
5. Publish the new `index.html` to the Claude artifact above so the owner can test it.
6. Commit with a short message naming the version and what changed, and push to `preview`.
7. Tell the owner the version and what changed, then **ask them to test it and confirm whether to release it to GitHub**.

## Releasing (only when the owner confirms)

1. Merge `preview` into `main` (fast-forward when possible) and push `main`.
2. Tell the owner which version is now live; the site updates within a minute or two.

## House style

- British English. No em dashes in any text the players see.
- Two-sided layout: Player 1 at the bottom, Player 2's half rotated 180 degrees. Every screen must fit each half without scrolling on a phone inside the Claude app (test around 395 x 755).
- The game engine (`reduce(state, action)`) stays pure: random values (spin, dice, deals) arrive in the action, so a future multi-phone version can replay the same actions.
