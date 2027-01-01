"""v0.4.34: achievements in the admin portal, in real pages against the local dev server: a player's page, their full list, the
page across every player, covered secrets, and an admin server that has none yet. Screenshots go to tests/shots/admin-achievements/.
Run: python3 tests/admin_achievements.py   (ends with ERRORS [])"""
import asyncio, json, pathlib, subprocess, urllib.request
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; SHOTS = ROOT / "tests" / "shots" / "admin-achievements"; SHOTS.mkdir(parents=True, exist_ok=True)
PORT = 8987; B = f"http://localhost:{PORT}"; ERRORS = []
def check(ok, what, extra=""):
    print("PASS" if ok else "FAIL", what, "" if ok else extra)
    if not ok: ERRORS.append(what)
def post(path, b):
    r = urllib.request.urlopen(urllib.request.Request(B + path, data=json.dumps(b).encode(), method="POST")).read()
    return None if path == "/__night" else json.loads(r)
NAMES = {"Ann": "#e8b964", "Bob": "#38cbbb", "Cat": "#a796ff", "Dev": "#8fd3ff", "Maximilian Longer": "#f27fd0"}
S = "Sabacc (3’s)"
def kes(win, rounds, n): return {"no": 1, "winners": [win], "pot": 100 * n, "rounds": len(rounds), "sat": [False] * n, "credits": [1000] * n, "history": [{"round": k + 1, "tokens": [{"by": 0, "token": t, "target": None}] if t else [],
    "rows": [{"i": i, "label": l if i == 0 else "1/2, off by 1", "win": (i == win) != (l == "Pure Sabacc" and i < 2), "lost": 0 if i == win else 1, "chips": 6} for i in range(n)]} for k, (l, t) in enumerate(rounds)]}
async def main():
    srv = subprocess.Popen(["node", str(ROOT / "tools" / "devserver.js"), str(PORT)], stdout=subprocess.PIPE); srv.stdout.readline()
    try:
        ids = {n: post("/api", {"op": "profile.save", "name": n, "colour": c}) for n, c in NAMES.items()}
        none = post("/admin-api", {"op": "achievements"}); check(none["on"] and len(none["players"]) == 5 and not any(p["got"] for p in none["players"]) and len(none["secrets"]) == 9, "nothing earned yet")
        groups = [("Ann", "Bob"), ("Ann", "Cat"), ("Bob", "Cat"), ("Ann", "Bob", "Dev"), ("Cat", "Ann")]
        for k in range(28):
            g = groups[k % 5]; n = len(g); pids = [ids[x]["pid"] for x in g]; at = f"2026-{10 + k // 10}-{1 + k % 10 * 2:02d}T22:00:00Z"
            post("/__night", {"id": f"{k:08d}-0000-0000-0000-000000000000", "ref": f"{k:08d}-1111-0000-0000-000000000000", "kind": "online" if k % 2 else "tabletop", "started_at": at, "ended_at": at, "settings": {"startCredits": 1000, "buyIn": 100, "chips": 8},
                "players": [{"pid": p, "name": x, "colour": NAMES[x], "credits": 1200 if i == 0 else 900, "net": 200 if i == 0 else -100} for i, (p, x) in enumerate(zip(pids, g))], "winner": 0,
                "games": [kes(0, ([("Pure Sabacc", None)] if k == 25 else []) + [(S, "refund"), ("1/2, off by 1", None), (S, "embargo"), ("Cheap Sabacc" if k % 7 == 0 else S, None)], n)], "pids": pids})
        a = post("/admin-api", {"op": "achievements"}); ann = next(p for p in a["players"] if p["name"] == "Ann"); det = post("/admin-api", {"op": "player", "id": ann["id"]})["achievements"]
        check(ann["val"]["winning-hand"] > 10 and len(ann["got"]["winning-hand"]) == 1 and det["got"] == ann["got"] and det["val"] == ann["val"], "players who have not opened the Datapad are counted, the same on both pages", ann)
        mine = post("/api", {"op": "profile.get", "pid": ids["Ann"]["pid"], "key": ids["Ann"]["key"]})["profile"]["achievements"]; check({k: v for k, v in ann["got"].items() if k in mine["got"]} == mine["got"] and mine["val"] == ann["val"], "and the same as the player sees")
        check(mine["news"], "looking in the admin portal does not use up the player’s own unlock animations")
        srvsecrets = [s["name"] for s in a["secrets"]]; html = (ROOT / "admin.html").read_text(); check(not [s for s in srvsecrets if s in html], "the admin page itself never names a secret")
        async with async_playwright() as p:
            b = await p.chromium.launch()
            for dev, w, h in (("phone", 390, 844), ("computer", 1120, 900)):
                pg = await (await b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2)).new_page(); pg.set_default_timeout(6000)
                pg.on("pageerror", lambda e: ERRORS.append(str(e))); pg.on("console", lambda m: m.type == "error" and ERRORS.append(m.text))
                async def shot(n, full=False): await pg.evaluate("document.fonts.ready"); await pg.screenshot(path=str(SHOTS / f"{n}-{dev}.png"), full_page=full)
                async def fits(what):
                    bad = await pg.evaluate("[document.documentElement.scrollWidth>innerWidth?'page':'',...[...document.querySelectorAll('.achs *,.achall *,.asplit *,.ag *')].filter(e=>!e.closest('svg')&&getComputedStyle(e).display!=='inline'&&e.scrollWidth>e.clientWidth+1).map(e=>e.className+':'+e.textContent.slice(0,20))].filter(Boolean)")
                    check(not bad, f"{dev}, {what}: nothing is cut off", bad)
                async def tab(t): await pg.click("[data-a=menu]"); await pg.click(f"[data-a=tab][data-t={t}]"); await pg.wait_for_timeout(350)
                await pg.goto(B + "/admin.html?api=1"); await pg.wait_for_selector(".stat"); await tab("ach"); await pg.wait_for_selector(".asplit")
                t = await pg.inner_text(".ag"); check("4 of 5" in t and "Secrets Found" in t, f"{dev}: totals across everyone", t); await fits("every player")
                sec = lambda: pg.evaluate("s=>s.filter(x=>document.querySelector('#app,.wrap,body').innerText.includes(x))", srvsecrets)
                check(not await sec(), f"{dev}: secrets start covered", await sec())
                await pg.click(".ar[data-id=winning-hand]"); r = (await pg.inner_text(".awho")).split("\n"); check(r[0] == "Ann" and "Bob" in r and "Dev" not in r, f"{dev}: who has it, highest first", r); await shot("1-everyone", True)
                for g in ("kessel", "secret", "none"):
                    y = await pg.evaluate(f"document.querySelector('.afh[data-g={g}]').scrollIntoView({{block:'center'}}),document.querySelector('.afh[data-g={g}]').getBoundingClientRect().top"); await pg.click(f".afh[data-g={g}]"); y2 = await pg.evaluate(f"document.querySelector('.afh[data-g={g}]').getBoundingClientRect().top")
                    check(await pg.locator(".afb").count() == 1 and 0 <= y2 < h - 50, f"{dev}: {g} opens, the last one closes, and it stays on screen", [y, y2]); await fits(g); await shot(f"2-{g}")
                await pg.click(".afh[data-g=secret]"); x = await pg.inner_text(".afold:has(.axtra)"); check("Extra, Not in the Total" in x and "of 9 earned" in x and "4 of 5" in x.split("Not in the Total")[1], f"{dev}: the extra is under its own heading, outside the total", x); n = await pg.locator(".afb [data-a=ac-show]").count(); await pg.locator(".afb [data-a=ac-show]").first.click(); check(len(await sec()) == 1 and await pg.locator(".afb [data-a=ac-show]").count() == n - 1, f"{dev}: a tap shows one secret only"); await shot("3-secret-shown"); await fits("a secret")
                # a player's page; Ann has found one secret, and two extras (one of the made-up nights ended on 17 November)
                await tab("players"); await pg.click("[data-a=pick-player]:has-text('Ann')"); await pg.wait_for_selector(".achs"); await pg.evaluate("document.querySelector('.achs').scrollIntoView({block:'center'})"); await shot("4-player"); await fits("a player"); check(await pg.locator(".achs [data-a=ac-show]").count() == 2, f"{dev}: the latest four include a covered secret"); check(not await sec(), f"{dev}: covered again on another page", await sec())
                await pg.click(".achs [data-a=ac-show]"); check(len(await sec()) == 1, f"{dev}: and a tap shows it"); await pg.click("[data-a=ac-all]"); await pg.wait_for_selector(".achall"); top = await pg.evaluate("document.querySelector('.achall').getBoundingClientRect().top"); check(0 <= top < 300, f"{dev}: the full list opens at its top", top); await shot("5-full-list"); await fits("the full list")
                for g in ("kessel", "shift", "secret"): await pg.click(f".afh[data-g={g}]"); await fits("their " + g)
                x = await pg.inner_text(".afold:has(.axtra)"); check("of 9 + 2 Extras" in x, f"{dev}: and in their own list too", x); await shot("5-their-extra")
                await pg.click("[data-a=reload]"); await pg.wait_for_timeout(400); check(await pg.locator(".achall").count() == 1, f"{dev}: Reload keeps the list open"); await pg.click("[data-a=ac-all-x]"); check(await pg.locator(".achs").count() == 1 and await pg.locator(".acts").count() == 1, f"{dev}: Back returns to the player")
                await pg.click("[data-a=pick-player]:has-text('Maximilian')"); await pg.wait_for_timeout(300); check("None yet" in await pg.inner_text(".achs"), f"{dev}: a player with none"); await pg.click("[data-a=ac-all]"); await fits("a long name")
            # an admin server from before this version
            async def old(route):
                q = route.request.post_data_json
                if q["op"] == "achievements": return await route.fulfill(status=400, json={"error": "Unknown request."})
                r = await route.fetch(); j = await r.json(); j.pop("achievements", None); await route.fulfill(response=r, body=json.dumps(j))
            ERRORS2 = len(ERRORS); await pg.route("**/admin-api", old); await pg.click("[data-a=pick-player]:has-text('Ann')"); await pg.wait_for_timeout(300); check(await pg.locator(".achs").count() == 0 and await pg.locator(".acts").count() == 1, "an older admin server: the player’s page is as it was")
            await pg.reload(); await pg.wait_for_selector(".stat"); await tab("ach"); check("can’t be shown" in await pg.inner_text("body"), "and the new page says so"); ERRORS[ERRORS2:] = [e for e in ERRORS[ERRORS2:] if "400" not in e]
            await b.close()
    finally: srv.terminate()
    print("ERRORS", ERRORS)
asyncio.run(main())
