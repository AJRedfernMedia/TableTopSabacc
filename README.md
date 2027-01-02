# Sabacc Datapad

A table-side companion for Sabacc (called Table Top Sabacc before v0.4.0). You play with real cards at the table; the Datapad handles turns, chips, the pot and Galactic Credits. It plays **Kessel Sabacc**, the card game from *Star Wars Outlaws*, and also **Coruscant Shift**, **Red Lion Shift** and **Corellian Spike**.

**Current version:** v0.4.41. Two ways to play:

- **Table Top**: two players on one phone, sitting at either end, each with their own half of the screen.
- **Online**: 2 to 6 players, each on their own phone, joined with a 6-symbol game code. A phone or tablet can also sit in the middle as the **table screen**.

## What it does

- **Setup** from Player 1's side: names, starting credits (default 1,050, changed one buy-in at a time and never below the buy-in), buy-in (default 350), chips per game (default 8) and Shift Cards each (default 3).
- **Shift Cards** chosen privately before each game, then hidden until tapped on your own turn. Two-player games leave out Extra Refund, Embezzlement, General Audit and Target Audit. Effects such as tariffs, refunds and Embargo apply automatically, and active effects can be tapped for details.
- **Spin to start**, then a **Dealer** step at the start of every round (the dealer moves clockwise each round).
- **Three turns per round**: play a token if you like, then Draw (1 chip) or Stand.
- **Reveal**: either player taps Reveal, both enter their Sand and Blood cards, Impostors are rolled for, and the round is scored with Winner and Loser cards.
- **Hand ranking**: Pure Sabacc, Prime Sabacc (1/1), Sabacc (2's) to (5's), Cheap Sabacc (6/6), then the smallest difference. Cook the Books flips the Sabacc order.
- **Game over and night totals**: round history per game, and the winner of the night is whoever has the most Galactic Credits.
- Progress is saved on the device, so a locked screen or refresh carries on where you left off.
- The screen stays awake while a game is open (on browsers that support it).
- **Tablets and computers**: the felt runs edge to edge with the controls in a centred column, and on a tablet the whole interface is drawn larger to fill the screen. Phones are unchanged.

## Choose Your Game and Coruscant Shift (v0.4.0, Table Top only)

- **Table Top** opens Choose Your Game, listed by category: Kessel first and already picked, then Shift. Host a Game still plays Kessel Sabacc.
- **Coruscant Shift** is one game with a Betting setting. **On** (default) plays the Halcyon rules: 10 chips, 1 to play each deal, and bet or fold after Select and after Improve. **Off** plays the printed rules: no chips, and stay in or fold after Select and after the Shift.
- House choices: the dealer rolls; the first player bets 1 to 3 chips and the rest match or fold (never more than the poorest player still in can cover); Deals Each is 2; the final selection needs at least one card; ties go to the silver die's shape, then a card draw.
- Cards are entered with their number and shape (v0.4.1), so the Datapad counts the shapes for a tie.
- **Red Lion Shift** (v0.4.5) is the owner's pub version and always its own game: two cards each, the target dice, then three draws (add, swap or stay). The dealer rolls two Spike dice after the first and second draws; if they match, every hand is binned and the same number of cards is dealt again. The target never changes, there is no betting or folding, and the closest total takes the pot. Ties: most cards of the target shape, then most cards, then the highest card (plus or minus alike), then a card draw. Rules in `src/redlion.js`, screens in `src/redlionui.js` (saved with `variant:'redlion'`). Its tile art, `src/art/red-lion-tile.svg`, is adapted from "Lion Rampant" by Sodacan (Wikimedia Commons, CC BY-SA 3.0), so the credit in its Guide must stay.
- **Corellian Spike** (v0.4.15, online from v0.4.20) follows the printed Galaxy's Edge sheet: two cards each, three rounds of gain (draw one, or discard one and then draw), swap, stand or junk, and the Spike dice after every round. The Datapad names each hand and settles ties. **Full Rules** with Betting On adds one bet a round and a Sabacc Pot (half the buy-in) that only a winning total of exactly 0 takes. **Basic Rules** is the owner's simpler version: add, swap or stay, two dice rolls, closest to 0 wins. Rules in `src/spike.js`, screens in `src/spikeui.js`, online play in `src/shiftnet.js`. The page offers it online only once the `game` server lists it. Its One Raise choice is `settings.play.spikeRaise` in the admin portal.
- **Set in the admin portal** (v0.4.21): what new games of each game start with. Kessel uses `settings.defaults`; the others use `settings.gameDefaults`, kept within the limits in `server/core.js`. More Stats opens on **All**, which adds the games together from `allInsights` in `server/nights.js`.
- The rules are in `src/shift.js` and the screens in `src/shiftui.js`, apart from Kessel's `src/engine.js`. Saved nights carry `v:3` and `variant:'shift'`, so older pages leave them alone. These nights are never sent to the server and don't count towards profile stats yet.

## Home Screen app (v0.2.21)

- In Safari, tap Share, then **Add to Home Screen**. The tracker then opens full screen with its own icon and no browser bars (`manifest.webmanifest`, `icons/`). Keeping the screen awake works there on iOS 18.4 or later.
- The home screen and app icon show the Sand and Blood cards in the real card shape, with the Sylop in the centre. The icon is drawn from `src/app-icon.svg` by `python3 tools/icons.py`.

## Guide, QR scanning, Night Recap and data tools (v0.2.20)

- **Guide** on the home screen (and in every game's menu): Rules, How to Play, Shift Cards and Cards. Cards shows which symbol means which value, in Sand and Blood, plus the best hands in order.
- **Scan QR Code** under Join a Game reads the host's QR code with the camera (the phone asks to allow the camera the first time). It also reads link, claim and move codes.
- **Share Night Recap** on the final screen draws a picture of the night (winner, standings, games, rounds, Sabaccs, biggest pot and best hand) to share through the phone's share sheet or save.
- **Wrong codes are limited**: 5 wrong codes from one profile, or 30 from one internet connection, within 10 minutes pause code look-ups until the 10 minutes are up (`code_attempts` table, migration 006).
- **Admin, Backup and Clear Data**: download everything as one JSON file, and choose for each player Keep, Clear Data (stats to zero, profile kept) or Remove (profile deleted), optionally with their Nights History and closed rooms. Type CLEAR to confirm.
- **Admin, Restore from Backup** (v0.2.27): choose a backup file, see what would change, then Bring Back Missing (adds back missing players, nights, rooms and cleared stats, leaves the rest) or Restore Everything (sets everything back to the backup). A fresh backup downloads first, then type RESTORE. Waits while any game is open.
- **Hidden admin entry** (v0.2.29): hold the cards on the home page for 5 seconds to open the admin page (web copies only). After an admin sign-in on that device, a small Admin button shows above the version until Sign Out. The admin menu has Back to Datapad.

## Online play (v0.2)

- **Profiles**: a name, colour and badge, saved on the phone. Stats (games, wins, rounds, nights, credits) are kept online. A one-time **move code** takes a profile to a new phone.
- **Host a game** as a player or as the table screen, choose the settings, then share the code, QR code or link. Codes use the card symbols: Sylop, 1 to 6 and Impostor.
- **Lobby**: the host sets the seat order (drag or arrows), removes players and changes settings before starting.
- **Privacy**: the server only ever sends a phone its own Shift Cards and hand. Everyone else's stay hidden until played or revealed.
- **During play**: a "Your turn" alert with an optional chime (and a buzz on Android), a strip showing every other player, and a Table tab for the whole table.
- **Someone's phone dies**: the host (a player's phone or the Table Screen, if it is hosting) can give them random tokens, Stand for them (Draw too, if the admin allows it), or enter their hand. Their Shift Cards are never shown. They can rejoin from the start screen at any time.
- **Sounds**: dice, coins, Shift Cards, Sabacc Shift! and wins. A speaker button beside Menu mutes the device in one tap; every device starts muted; a phone can choose My Turn Only or All Sounds, and the Table Screen and Table Top are on or off.
- **Host handover**: the host can hand over, and anyone can take over if the host has been offline for 45 seconds. Only the host can undo.
- Three or more players use all 16 Shift Cards; targeted tokens ask who to target.
- **Table screens** need no player profile: a phone or tablet can host or join as the table screen with just the code.
- **The Table Screen sits in the middle of the table**: it shows two halves, the far one turned to face the other side. Players are split between the two sides in seat order (up to 3 a side), and their seats get bigger when fewer sit on a side. Each seat shows the name (with the Dealer tag and an online dot), chips (with the chips they have played into the pot this round) and credits across the top, with the Shift Cards large underneath; the player whose turn it is glows in their colour while the others dim. A banner facing each side shows the Game, Round, Turn, Pot and the Join Code (for anyone who needs to rejoin). The dealer taps Dealt on their own seat. In its menu, **Table Shape** switches between **Rectangle** (seats along each edge) and **Round** (each seat sits on a circle round the screen, turned to face its player).
- On the phones, any Shift Cards in play show just under the other players, with room to tap them for details.
- **Prime Sabacc and Cook the Books** in the same round: the one played last wins.
- **Player names are unique** (ignoring capitals), so nobody appears twice in a game.
- **Playing for an offline player** allows Stand only, unless the admin portal also allows Draw.

## Table Top stats (v0.2.5)

- **Player 1** is the phone's profile, unless they choose **Play as Guest**.
- **Player 2** is set up from Player 1's side: type a name to add them, or tap **Link Player 2**. Linking shows a QR code on Player 2's half, which they scan with their own phone (or enter the 6 symbols under Join a Game) and confirm. Remembered players are listed too: tapping one sends a request that they confirm on their phone.
- Nobody can add a night to someone else's profile without that person confirming on their own phone.
- The phone keeps every move of the night and sends them after each round (or later, if there is no signal). The server replays them with the same rules engine before adding the stats, and each round, game and night counts once.
- Table Top results go into the same totals as online games, with a Table Top and Online breakdown on the Profile screen.
- **New Night** keeps the same players linked.
- **Claim This Game**: a guest's half (including a Player 2 added by name) of the final screen can show a QR code and an 8-character code. Scanning it (or entering it under Profile) within 24 hours adds that night to their profile.

## Nights History (v0.2.9)

- When a night is ended (online or Table Top), the server keeps a record of it in the `nights` table: the players, final credits, and every game with its rounds, hands and Shift Cards played. The engine keeps each finished game's rounds in `night.games` for this.
- Players open **Profile, Nights History** to see their nights, with stats worked out from them (average per night, best night, winning run, Sabaccs made, favourite Shift Card), and tap a night for its standings and game-by-game detail. They only see nights they played in.
- In the admin portal, a player's page shows win rates, the same night stats, the Table Top and Online split, and their Nights History; any night can be opened in full.
- Nights that were ended before v0.2.9 show their standings, but not round detail.
- The admin can delete a night (type DELETE to confirm). It leaves every Nights History, its nights, games, rounds and credits come off the players' stats (never below zero), and the room or Table Top record it came from is removed.
- A player's page in the admin portal lists their **Online Game Rooms** that are still open or were closed before the night was ended. **End Night** (there, or in Games) ends such a night exactly as the host would and adds it to the Nights History and stats. **Close Room** in Games closes a room without saving a night.

## Keeping the server awake (v0.2.7)

Supabase pauses a free project after about a week with little use. A GitHub Action (`.github/workflows/keep-alive.yml`) pings the game server four times a day (00:23, 06:23, 12:23 and 18:23 UTC), so it stays ready between monthly game nights. The admin Overview shows **Kept Awake** with the time of the last check, or a warning if there has been no check for a day. To run it by hand: GitHub, Actions, Keep the Server Awake, Run workflow.

## Admin portal (v0.2.1)

`admin.html` on the site, for the owner only. Sign-in is email and password plus a code from an authenticator app (Supabase Auth with multi-factor authentication). The page holds no data: everything comes from the `admin` edge function, which checks the sign-in, the authenticator code and the admins list on every request. The sign-in lasts only for the browser tab and ends after 30 minutes without use. Search engines are asked not to index it.

- **Overview**: players, games being played, lobbies, last activity, days before the free server may pause, games and players for the last 8 weeks, and a CSV export of player stats.
- **Players**: search, stats, a move code for someone who has lost access, rename, merge two profiles, reset stats, delete.
- **Games**: open and recent games with who is online, end a game, change the host, remove someone from a lobby or a table screen.
- **Site settings**: an announcement on the start screen, switching online play off for maintenance, the default game settings, and whether Draw is allowed when playing for an offline player.
- **Admin log**: every change made in the portal.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The live page. Built, not edited by hand. |
| `src/index.src.html` | The page's source: styles and screens. |
| `src/engine.js` | The game rules (`reduce(state, action)`), shared by the page and the server. |
| `src/motion.js` | Every animation: how each starts once from its event and carries on through a redraw, and the timings (`MOTION`). |
| `src/online.js` | Online play on the page: profiles, hosting, joining, lobby, server link. |
| `server/core.js` | The online game server: profiles, sessions, moves, privacy, stats, site settings. |
| `server/admin.js` | The admin server behind the admin portal. |
| `admin.html` | The admin portal page. |
| `server/supabase/` | Database migrations, the shared database store, and the `game` and `admin` edge functions. |
| `vendor/` | Supabase's browser library (live updates) and a QR code generator, both MIT licensed. |
| `tools/devserver.js` | A local server with the game server in memory, for testing online play. |
| `tests/deck_check.js`, `tests/deck_check.py` | The deck check in all four games: the rules, then the screens on Table Top and online. |
| `tests/online_game.py` | Plays an online game with 2 to 6 phones and a table screen against the local server. |
| `tests/admin_test.py` | Drives the admin portal and checks its settings reach the app (local server). |
| `tests/tabletop_core.js` | Server checks for Table Top linking, replayed results and claims (`node tests/tabletop_core.js`). |
| `tests/tabletop_link.py` | Table Top linking with three phones against the local server. |
| `tests/table_shapes.py` | The Table Screen for 2 to 6 players, rectangle and round, landscape and portrait (run one player count at a time). |
| `src/icons/` | Shift Card icons (SVG, coloured by the page). |
| `src/values/` | Card and dice value icons: Sylop, 1 to 6, Impostor. |
| `tools/build.py` | Puts the engine, online code and icons into the source and writes `index.html`. Copies the engine and server beside the edge function. |
| `tests/unit.py` | Rule checks for rankings, tokens, dealer and Reveal steps. |
| `tests/play_game.py` | Plays a full game through the page on a phone-sized screen. |

## Making a change

1. Edit the files in `src/` (or swap an SVG in `src/icons/` or `src/values/`).
2. Run `python3 tools/build.py` to rebuild `index.html`.
3. Run the tests (they need `pip install playwright` and `playwright install chromium`): `tests/unit.py`, `tests/play_game.py` and `tests/online_game.py 3`.
4. If `src/engine.js` or `server/` changed, redeploy the `game` edge function from `server/supabase/functions/game/`.
5. Commit to `preview`, test, then merge into `main`. GitHub Pages publishes `main`.

The online server runs on a free Supabase project. Free projects pause after a week without use; restore it from the Supabase dashboard if online play stops answering.

## Credits

Shift Card, card and dice artwork by the repository owner. Fan-made tracker for personal use; not affiliated with or endorsed by Lucasfilm, Disney or Ubisoft.
