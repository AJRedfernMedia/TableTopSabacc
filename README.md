# Table Top Sabacc

A table-side tracker for **Kessel Sabacc**, the card game from *Star Wars Outlaws*. You play with real cards at the table; the tracker handles turns, Shift Tokens, chips, the pot and Galactic Credits.

**Current version:** v0.1.23. Two players on one phone, sitting at either end, each with their own half of the screen.

## What it does

- **Setup** from Player 1's side: names, starting credits (default 1,050), buy-in (default 350), chips per game (default 8) and Shift Tokens each (default 3).
- **Shift Tokens** chosen privately before each game, then hidden until tapped on your own turn. Two-player games leave out Extra Refund, Embezzlement, General Audit and Target Audit. Effects such as tariffs, refunds and Embargo apply automatically, and active effects can be tapped for details.
- **Spin to start**, then a **Dealer** step at the start of every round (the dealer moves clockwise each round).
- **Three turns per round**: play a token if you like, then Draw (1 chip) or Stand.
- **Reveal**: either player taps Reveal, both enter their Sand and Blood cards, Impostors are rolled for, and the round is scored with Winner and Loser cards.
- **Hand ranking**: Pure Sabacc, Prime Sabacc (1/1), Sabacc (2's) to (5's), Cheap Sabacc (6/6), then the smallest difference. Cook the Books flips the Sabacc order.
- **Game over and night totals**: round history per game, and the winner of the night is whoever has the most Galactic Credits.
- Progress is saved on the device, so a locked screen or refresh carries on where you left off.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The live page. Built, not edited by hand. |
| `src/index.src.html` | The page's source: styles, game engine and screens. |
| `src/icons/` | Shift Token icons (SVG, coloured by the page). |
| `src/values/` | Card and dice value icons: Sylop, 1 to 6, Impostor. |
| `tools/build.py` | Puts the icons into the source and writes `index.html`. |
| `tests/unit.py` | Rule checks for rankings, tokens, dealer and Reveal steps. |
| `tests/play_game.py` | Plays a full game through the page on a phone-sized screen. |

## Making a change

1. Edit `src/index.src.html` (or swap an SVG in `src/icons/` or `src/values/`).
2. Run `python3 tools/build.py` to rebuild `index.html`.
3. Optionally run the tests (they need `pip install playwright` and `playwright install chromium`).
4. Commit and push to `main`. GitHub Pages publishes the new version automatically.

## Credits

Shift Token, card and dice artwork by the repository owner. Fan-made tracker for personal use; not affiliated with or endorsed by Lucasfilm, Disney or Ubisoft.
