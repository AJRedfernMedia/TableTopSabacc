"""v0.4.34, the gallery v0.4.41: achievements in the admin portal, in real pages against the local dev server: a player's page, their full list, the
page across every player, secrets shown in full, and an admin server that has none yet. Screenshots go to tests/shots/admin-achievements/.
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
                    bad = await pg.evaluate("[document.documentElement.scrollWidth>innerWidth?'page':'',...[...document.querySelectorAll('.achs *,.achall *,.ach *,.asheet *')].filter(e=>!e.closest('svg')&&getComputedStyle(e).display!=='inline'&&!e.matches('.achips,.anew,.asx:has(>.anew)')&&e.scrollWidth>e.clientWidth+1).map(e=>e.className+':'+e.textContent.slice(0,20))].filter(Boolean)")
                    check(not bad, f"{dev}, {what}: nothing is cut off", bad)
                async def tab(t): await pg.click("[data-a=menu]"); await pg.click(f"[data-a=tab][data-t={t}]"); await pg.wait_for_timeout(350)
                await pg.goto(B + "/admin.html?api=1"); await pg.wait_for_selector(".stat"); await tab("ach"); await pg.wait_for_selector(".agal")
                t = (await pg.inner_text(".astrip")).split("\n"); tot = sum(len([k for k in p["got"] if k not in {e["id"] for e in a["extras"]}]) for p in a["players"]); check(str(tot) in t and "Secrets Found" in t and any(x.endswith("/9") for x in t), f"{dev}: totals across everyone, without the extras", [t, tot]); await fits("the gallery")
                shown = lambda l: pg.evaluate("s=>s.filter(x=>!document.querySelector('#app,.wrap,body').innerText.includes(x))", l); extras = [s["name"] for s in a["extras"]]; pub = await pg.evaluate("SabaccAchievements.LIST.length")
                check(not await shown(srvsecrets + extras), f"{dev}: every secret and extra is shown by name with no tap", await shown(srvsecrets + extras)); check(await pg.locator(".agal .ac").count() == pub + 9 + len(extras), f"{dev}: every achievement is in the gallery once")
                await shot("1-gallery", True); n = len([p for p in a["players"] if p["got"].get("winning-hand")]); c = pg.locator(".agal [data-id=winning-hand]"); check(await c.locator(".aini").count() == n, f"{dev}: an initial for each player who has it")
                await c.scroll_into_view_if_needed(); y = await pg.evaluate("scrollY"); await c.click(); r = (await pg.inner_text(".asheet")).split("\n"); check("Winning Hand" in r and f"{n} of 5 players" in r and r.index("Ann") < r.index("Bob") and "Maximilian Longer" not in r, f"{dev}: a tap shows who has it, highest first", r); check(await pg.locator(".alev .medal").count() == 5, f"{dev}: and its levels"); await shot("2-sheet"); await fits("the panel")
                await pg.keyboard.press("Escape"); check(await pg.locator(".asheet").count() == 0 and abs(await pg.evaluate("scrollY") - y) < 2 and await pg.evaluate("document.activeElement.dataset.id") == "winning-hand", f"{dev}: Escape closes it, and the page has not moved")
                for s, what in ((a["secrets"][0], "Players who haven’t found it"), (a["extras"][0], "no sign of it")):
                    await pg.click(f".agal [data-id='{s['id']}']"); t = await pg.inner_text(".asheet"); check(s["how"] in t and what in t, f"{dev}: a secret’s panel says how to earn it", t); await shot("3-secret"); await pg.click(".aclose")
                await pg.click(".anew button >> nth=0"); check(await pg.locator(".asheet").count() == 1, f"{dev}: Latest opens the panel too"); await pg.mouse.click(5, 5); check(await pg.locator(".asheet").count() == 0, f"{dev}: and a tap outside closes it")
                for g, want in (("g-kessel", 1), ("g-secret", 2), ("none", 1), ("all", 6 + 1 + 1)):
                    await pg.click(f".achips [data-g={g}]"); b2 = await pg.evaluate("g=>{const b=document.querySelector(`.achips [data-g=${g}]`),q=b.getBoundingClientRect();return [b.getAttribute('aria-pressed'),q.left>=0&&q.right<=innerWidth]}", g); check(await pg.locator(".asx").count() == want and b2 == ["true", True], f"{dev}: the {g} filter", [await pg.locator(".asx").count(), b2]); await fits(g); await shot(f"4-{g}")
                # a player's page; Ann has found one secret, and two extras (one of the made-up nights ended on 17 November)
                await tab("players"); await pg.click("[data-a=pick-player]:has-text('Ann')"); await pg.wait_for_selector(".achs"); await pg.evaluate("document.querySelector('.achs').scrollIntoView({block:'center'})"); await shot("4-player"); await fits("a player"); check("None yet" not in await pg.inner_text(".achs") and await pg.locator(".achs .asec").count() == 2, f"{dev}: the latest four name their secrets"); await pg.click("[data-a=ac-all]"); await pg.wait_for_selector(".achall"); top = await pg.evaluate("document.querySelector('.achall').getBoundingClientRect().top"); check(0 <= top < 300, f"{dev}: the full list opens at its top", top); await shot("5-full-list"); await fits("the full list")
                for g in ("kessel", "shift", "secret"): await pg.click(f".afh[data-g={g}]"); await fits("their " + g)
                x = await pg.inner_text(".afold:has(.axtra)"); check("of 9 + 2 Extras" in x and not await shown(srvsecrets + extras) and "Not Yet" in x and "Tap to Show" not in x, f"{dev}: their list names every secret and extra, found or not", x); await shot("5-their-extra")
                await pg.click("[data-a=reload]"); await pg.wait_for_timeout(400); check(await pg.locator(".achall").count() == 1, f"{dev}: Reload keeps the list open"); await pg.click("[data-a=ac-all-x]"); check(await pg.locator(".achs").count() == 1 and await pg.locator(".acts").count() == 1, f"{dev}: Back returns to the player")
                await pg.click("[data-a=pick-player]:has-text('Maximilian')"); await pg.wait_for_timeout(300); check("None yet" in await pg.inner_text(".achs"), f"{dev}: a player with none"); await pg.click("[data-a=ac-all]"); await fits("a long name")
            # plenty of players, two whose names start the same
            async def many(route):
                r = await route.fetch(); j = await r.json()
                if "players" in j and "secrets" in j: j["players"] = [{"id": f"x{i}", "name": n, "colour": "#e8b964", "got": {"regular": ["2026-12-01T20:00:00Z"]} if i < 7 else {}, "val": {"regular": 9 - i}} for i, n in enumerate(["A.J.", "Andy", "Bea", "Cy", "Di", "Edie <b>", "Flo", "Gus", "Hal"])]
                await route.fulfill(response=r, body=json.dumps(j))
            await pg.set_viewport_size({"width": 390, "height": 844}); await pg.route("**/admin-api", many); await pg.click("[data-a=menu]"); await pg.click("[data-a=tab][data-t=ach]"); await pg.wait_for_selector(".agal [data-id=regular][aria-label*=Flo]")
            t = await pg.evaluate("[...document.querySelectorAll('.agal [data-id=regular] .awh>*')].map(e=>e.textContent)"); check(t == ["AJ", "An", "B", "+4"], "many players: two letters where names start the same, then how many more", t); await fits("many players")
            await pg.click(".agal [data-id=regular]"); t = await pg.inner_text(".asheet"); check("Edie <b>" in t and "7 of 9 players" in t and "On the Way to Bronze" in t and "Gus" in t.split("On the Way")[1], "and the panel lists them all, with who is on the way", t); await fits("a long panel"); await shot("6-many"); await pg.click(".aclose")
            await pg.unroute("**/admin-api"); await pg.click("[data-a=menu]"); await pg.click("[data-a=tab][data-t=players]"); await pg.wait_for_timeout(300)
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
