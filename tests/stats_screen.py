"""v0.2.54: the My Stats screen. Adds made-up nights for a profile on the local
test server, opens Profile > My Stats and checks each tab fits a phone.
Run: python3 tests/stats_screen.py  (ends with ERRORS [])"""
import asyncio, json, pathlib, subprocess, urllib.request
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "tests" / "shots" / "stats"; SHOTS.mkdir(parents=True, exist_ok=True)
PORT = 8799; BASE = f"http://localhost:{PORT}/?api=/api"; ERRORS = []
BOB = "22222222-2222-2222-2222-222222222222"
def night(pid, n, day):
    P = lambda p, name, col, c, av=None: {"pid": p, "name": name, "colour": col, "avatar": av, "credits": c, "net": c - 1000}
    import random; random.seed(n)
    labels = ["Pure Sabacc", "Prime Sabacc", "Sabacc (3’s)", "Cheap Sabacc", "1/2, off by 1", "2/5, off by 3", "4/6, off by 2", "Sabacc (5’s)"]
    cards = ["refund", "embargo", "cook-the-books", "target-tariff", "free-draw", "immunity"]
    hist = []
    for r in range(1, 6):
        w = random.randrange(3)
        hist.append({"round": r, "rows": [{"i": i, "label": random.choice(labels), "win": i == w} for i in range(3)],
                     "tokens": [{"by": random.randrange(3), "token": random.choice(cards), "target": random.choice([None, 0, 1])} for _ in range(2)]})
    me = 1000 + random.randrange(-400, 600)
    return {"id": f"0000000{n}-0000-0000-0000-000000000000", "ref": f"0000000{n}-1111-0000-0000-000000000000", "kind": "online",
            "started_at": f"2026-12-{day}T19:00:00Z", "ended_at": f"2026-12-{day}T22:00:00Z", "settings": {"startCredits": 1000},
            "players": [P(pid, "AJ", "#e8b964", me), P(BOB, "Bob", "#38cbbb", 900, "refund"), P(None, "Cat", "#e0525a", 1100)],
            "winner": 0 if me > 1100 else 2, "games": [{"winners": [hist[-1]["rows"][0]["i"] if hist[-1]["rows"][0]["win"] else 1], "pot": 700, "history": hist}],
            "pids": [pid, BOB]}
def other(pid, n, day, game, w):   # a night of another game, one game long
    x = night(pid, n, day); x["settings"].update(game=game, betting=True, deals=1)
    x["games"] = [{"no": 1, "winners": [w], "pot": 1050, "history": [{"round": 1, "how": "close", "target": {"v": 5, "suit": "c"}, "rows": [{"i": i, "win": i == w, "off": i, "total": 5 - i, "cards": []} for i in range(3)]}]}]
    return x
async def main():
    srv = subprocess.Popen(["node", str(ROOT / "tools" / "devserver.js"), str(PORT)], stdout=subprocess.PIPE); srv.stdout.readline()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); ctx = await b.new_context(viewport={"width": 395, "height": 755}, device_scale_factor=2)
            pg = await ctx.new_page()
            pg.on("console", lambda m: ERRORS.append(m.text) if m.type == "error" else None); pg.on("pageerror", lambda e: ERRORS.append(str(e)))
            await pg.goto(BASE); await pg.click("[data-a=go-profile]"); await pg.fill("input[data-pf=name]", "AJ")
            await pg.click("[data-a=pf-save]"); await pg.wait_for_timeout(400)
            await pg.click("[data-a=go-profile]"); await pg.wait_for_timeout(400)
            # empty state first
            await pg.click("[data-a=st-open]"); await pg.wait_for_selector(".sttabs")
            if "No finished nights yet" not in await pg.inner_text(".stbody"): ERRORS.append("empty text missing")
            await pg.click("[data-a=nh-back]")
            pid = await pg.evaluate("window.__ks.net.profile.pid")
            for n, day in enumerate([10, 12, 14, 16], 1):
                urllib.request.urlopen(urllib.request.Request(f"http://localhost:{PORT}/__night", data=json.dumps(night(pid, n, day)).encode(), method="POST")).read()
            for x in [other(pid, 5, 18, "shift", 0), other(pid, 6, 20, "shift", 1), other(pid, 7, 22, "redlion", 0)]:
                urllib.request.urlopen(urllib.request.Request(f"http://localhost:{PORT}/__night", data=json.dumps(x).encode(), method="POST")).read()
            await pg.click("[data-a=st-open]"); await pg.wait_for_selector(".sttabs")
            await pg.wait_for_timeout(3000)
            # All Games opens first, adds up its parts and leads to each game
            a = await pg.evaluate("window.__ks.net.nights.all"); by = a["byGame"]; k = await pg.evaluate("window.__ks.net.nights.insights")
            for f in ["nights", "nightsWon", "games", "gamesWon", "creditsNet"]:
                if a[f] != sum(g[f] for g in by): ERRORS.append(f"all games {f} does not add up")
            if a["nights"] != 7 or k["nights"] != 4 or by[0]["nights"] != 4: ERRORS.append("Kessel nights are not kept apart")
            if a["biggestPotWon"] != 1050: ERRORS.append("biggest pot across games")
            for t in ["over", "rivals"]:
                await pg.click(f"[data-a=st-tab][data-t={t}]"); await pg.wait_for_timeout(150); await pg.screenshot(path=str(SHOTS / f"all-{t}.png"))
                over = await pg.evaluate("[...document.querySelectorAll('.stbody *,.gshort,.gshort *')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className).slice(0,5)")
                if over: ERRORS.append(f"all {t} overflow {over}")
            await pg.click("[data-a=st-tab][data-t=over]"); await pg.click(".bgrow[data-g=shift]")
            if not await pg.evaluate("document.querySelector('[data-a=st-game][data-g=shift]').classList.contains('on')"): ERRORS.append("By Game row did not open that game")
            await pg.click("[data-a=st-game][data-g=kessel]")
            for t in ["over", "hands", "cards", "rivals"]:
                await pg.click(f"[data-a=st-tab][data-t={t}]"); await pg.wait_for_timeout(150)
                await pg.screenshot(path=str(SHOTS / f"{t}.png"), full_page=False)
                over = await pg.evaluate("[...document.querySelectorAll('.stbody *')].filter(e=>e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).overflowX!=='hidden').map(e=>e.className).slice(0,5)")
                if over: ERRORS.append(f"{t} overflow {over}")
            await pg.click("[data-a=st-tab][data-t=cards]"); await pg.click("[data-a=st-card][data-t=on]"); await pg.wait_for_timeout(150)
            await pg.screenshot(path=str(SHOTS / "cards-on.png"))
            if "You Lost" not in await pg.inner_text(".stbody"): ERRORS.append("played on you labels")
            await pg.click("[data-a=st-tab][data-t=rivals]")
            txt = await pg.inner_text(".stbody")
            if "Bob" not in txt or "Cat" not in txt: ERRORS.append("rivals missing")
            await pg.click("[data-a=st-tab][data-t=hands]"); await pg.click(".bnrow >> nth=0"); await pg.wait_for_timeout(400)
            if await pg.evaluate("!document.querySelector('[data-a=nh-list]')"): ERRORS.append("night did not open from best hand list")
            await b.close()
    finally: srv.terminate()
    print("ERRORS", ERRORS)
asyncio.run(main())
