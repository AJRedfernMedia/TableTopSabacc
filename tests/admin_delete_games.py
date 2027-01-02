"""Deleting ended games from Games, Last Month in the admin portal, against the local dev server.
Checks that open games are never deleted and that stats, achievements and nights don't change.
Run: python3 tests/admin_delete_games.py   Screenshots go to tests/shots/admin-delete-games/.
"""
import asyncio, json, pathlib, subprocess, time, urllib.request
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "tests" / "shots" / "admin-delete-games"; SHOTS.mkdir(parents=True, exist_ok=True)
PORT = 8796; BASE = f"http://localhost:{PORT}"
ERRORS = []
def check(name, ok):
    print(("PASS " if ok else "FAIL ") + name)
    if not ok: ERRORS.append(name)
def post(path, body):
    r = urllib.request.Request(BASE + path, json.dumps(body).encode(), {"content-type": "application/json"})
    try: t = urllib.request.urlopen(r).read().decode()
    except urllib.error.HTTPError as e: t = e.read().decode()
    try: return json.loads(t)
    except ValueError: return t
def admin(op, **k): return post("/admin-api", {"op": op, **k})
def month(): return {g["code"]: g for g in admin("games", which="recent")["games"]}

async def main():
    srv = subprocess.Popen(["node", str(ROOT / "tools" / "devserver.js"), str(PORT)], stdout=subprocess.PIPE); srv.stdout.readline()
    try:
        ids = {n: admin("player.create", name=n, colour=c)["id"] for n, c in (("Ann", "#e8b964"), ("Bob", "#38cbbb"))}
        mem = lambda *ns: [{"pid": ids[n], "name": n, "colour": c, "role": "player"} for n, c in (("Ann", "#e8b964"), ("Bob", "#38cbbb")) if n in ns]
        day = 86400000; now = int(time.time() * 1000); rooms = {}
        def room(code, status, members, ago, state=None, host=None):
            rooms[code] = post("/__room", dict(code=code, status=status, members=members, host=host, settings={}, state=state, history=[], stat_keys=[], version=1, updated_at=now - ago * day))
        st = lambda screen: {"screen": screen, "players": [dict(m, credits=c) for m, c in zip(mem("Ann", "Bob"), (120, 80))], "game": None}
        room("1234S6", "playing", mem("Ann", "Bob"), 0, st("game"), ids["Ann"])
        room("54I361", "ended", mem("Ann", "Bob"), 2, st("final"), ids["Ann"])
        room("3I4II3", "ended", mem("Ann", "Bob"), 9, st("game"))
        for i, c in enumerate(("2654S6", "664S14", "664652", "3266SS", "I23I41")): room(c, "ended", [], 14 + i, None, "gone" if i == 0 else None)
        post("/__night", {"kind": "online", "ref": rooms["54I361"], "ended_at": "2026-12-31T22:00:00Z", "pids": list(ids.values()), "winner": 0, "settings": {}, "games": [],
                          "players": [dict(m, credits=c, net=c - 100, played=3, wins=1) for m, c in zip(mem("Ann", "Bob"), (120, 80))]})
        keep = lambda: {k: v for k, v in admin("backup")["tables"].items() if k in ("profiles", "nights", "tabletop", "tabletop_claims", "site_settings")}
        before = keep()
        # the server on its own
        check("open game refused", admin("game.delete", ids=[rooms["1234S6"]]) == {"deleted": 0, "kept": 1} and "1234S6" in month())
        check("nothing chosen refused", "error" in admin("game.delete") and "error" in admin("game.delete", ids=[]))
        check("unknown id left alone", admin("game.delete", ids=["nope"]) == {"deleted": 0, "kept": 1})
        async with async_playwright() as p:
            b = await p.chromium.launch(); ctx = await b.new_context(viewport={"width": 393, "height": 852}, device_scale_factor=2, has_touch=True, is_mobile=True)
            ad = await ctx.new_page(); ad.on("pageerror", lambda e: ERRORS.append(str(e))); ad.on("console", lambda m: ERRORS.append(m.text) if m.type == "error" else None)
            await ad.goto(BASE + "/admin.html?api=1"); await ad.wait_for_selector(".stat")
            async def shot(n): await ad.evaluate("document.querySelectorAll('.msg').forEach(m=>m.remove())"); await ad.screenshot(path=str(SHOTS / n))
            async def go(w): await ad.click("[data-a=menu]"); await ad.click("[data-a=tab][data-t=games]"); await ad.click(f"[data-a=which][data-w={w}]"); await ad.wait_for_timeout(300)
            fits = lambda: ad.evaluate("document.documentElement.scrollWidth<=innerWidth")
            await go("live"); check("no delete on Open Games", await ad.locator("[data-a^=gd-]").count() == 0)
            await go("recent"); check("a Delete on each ended game only", await ad.locator("[data-a=gd-one]").count() == 7 and await fits()); await shot("1-last-month.png")
            # one game
            one = f"[data-a=gd-one][data-id='{rooms['I23I41']}']"
            await ad.click(one); await ad.wait_for_selector(".ov"); await shot("2-delete-one.png"); await ad.click(".ov [data-x=no]"); check("Cancel deletes nothing", "I23I41" in month())
            await ad.click(f"[data-a=gd-one][data-id='{rooms['3I4II3']}']"); check("warns about a night not saved", "never saved" in await ad.inner_text(".ov")); await ad.click(".ov [data-x=no]")
            await ad.click(one); await ad.click(".ov [data-x=yes]"); await ad.wait_for_timeout(300); check("one game deleted", "I23I41" not in month() and len(month()) == 7)
            # several
            await ad.click("[data-a=gd-start]"); check("nothing ticked to start", await ad.is_disabled("[data-a=gd-go]") and await ad.locator("[data-gd]").count() == 6)
            await ad.click("[data-a=gd-all]"); check("All Ended", "Delete 6 Games" in await ad.inner_text("[data-a=gd-go]"))
            await ad.click("[data-a=gd-none]"); await ad.click("[data-a=gd-empty]"); check("No Players", "Delete 4 Games" in await ad.inner_text("[data-a=gd-go]") and await fits()); await shot("3-select.png")
            await ad.click(f"label:has([data-gd='{rooms['3266SS']}'])"); check("untick one", "Delete 3 Games" in await ad.inner_text("[data-a=gd-go]"))
            await ad.click("[data-a=reload]"); await ad.wait_for_timeout(400); check("Reload keeps the ticks", await ad.locator("[data-gd]:checked").count() == 3)
            await ad.click("[data-a=gd-go]"); await ad.fill(".ov input", "delete"); await ad.click(".ov [data-x=yes]"); await ad.wait_for_timeout(200); check("needs DELETE in capitals", len(month()) == 7)
            await ad.click("[data-a=gd-go]"); await ad.wait_for_selector(".ov"); await shot("4-confirm.png"); await ad.fill(".ov input", "DELETE"); await ad.click(".ov [data-x=yes]"); await ad.wait_for_timeout(300)
            check("three deleted", set(month()) == {"1234S6", "54I361", "3I4II3", "3266SS"}); await shot("5-after.png")
            check("stats, achievements and nights unchanged", keep() == before)
            await ad.set_viewport_size({"width": 320, "height": 640}); await ad.click("[data-a=gd-start]"); await ad.click("[data-a=gd-all]"); check("fits at 320", await fits()); await ad.click("[data-a=gd-x]")
            await ad.click("[data-a=menu]"); await ad.click("[data-a=tab][data-t=log]"); await ad.wait_for_timeout(300); check("in the admin log", "Deleted ended games" in await ad.inner_text("#app"))
            # a server without the new request: nothing is offered
            async def old(r):
                q = await r.fetch(); j = await q.json(); j.pop("canDelete", None); await r.fulfill(response=q, json=j)
            await ad.route("**/admin-api", old); await go("recent"); check("hidden on an older server", await ad.locator("[data-a^=gd-]").count() == 0)
            await b.close()
    finally: srv.terminate()
    print("ERRORS", ERRORS)
asyncio.run(main())
