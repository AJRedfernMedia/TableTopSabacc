"""Drives the admin portal against the local dev server (sign-in is skipped there)
and checks that site settings reach the app. Screenshots go to tests/shots/admin/.
Run: python3 tests/admin_test.py
"""
import asyncio, json, pathlib, subprocess
from datetime import datetime, timedelta, timezone
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "tests" / "shots" / "admin"; SHOTS.mkdir(parents=True, exist_ok=True)
PORT = 8799; BASE = f"http://localhost:{PORT}"
ERRORS = []

async def main():
    srv = subprocess.Popen(["node", str(ROOT / "tools" / "devserver.js"), str(PORT)], stdout=subprocess.PIPE); srv.stdout.readline()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            def page(ctx, i):
                async def mk():
                    pg = await ctx.new_page()
                    pg.on("console", lambda m: ERRORS.append(f"{i}: {m.text}") if m.type == "error" else None)
                    pg.on("pageerror", lambda e: ERRORS.append(f"{i}: {e}"))
                    return pg
                return mk()
            # two players and a table screen that hosts without a profile
            phones = []
            for i, n in enumerate(["Ann", "Bob", "ann"]):
                ctx = await b.new_context(viewport={"width": 395, "height": 755}); pg = await page(ctx, i)
                await pg.goto(BASE + "/?api=/api"); await pg.click("[data-a=go-profile]"); await pg.fill("input[data-pf=name]", n)
                await pg.click("[data-a=pf-save]"); await pg.wait_for_timeout(300)
                if i == 2: print("same name refused:", await pg.inner_text(".msg")); await ctx.close(); continue
                phones.append(pg)
            tctx = await b.new_context(viewport={"width": 395, "height": 755}, device_scale_factor=2); table = await page(tctx, "table")
            await table.goto(BASE + "/?api=/api"); await table.click("[data-a=go-host]"); await table.click("[data-a=game-ok]"); await table.click("[data-a=hrole][data-r=table]")
            await table.click("[data-a=host-go]"); await table.wait_for_selector(".lobby")
            v = await table.evaluate("window.__ks.net.view"); code = v["session"]["code"]
            print("table hosts without a profile:", v["me"]["role"], v["me"]["host"], "profile:", await table.evaluate("window.__ks.net.profile"))
            for pg in phones:
                await pg.goto(BASE + f"/?api=/api&join={code}"); await pg.click("[data-a=join-go]"); await pg.wait_for_selector(".lobby")
            await table.wait_for_timeout(1200); await table.screenshot(path=str(SHOTS / "1-table-host-lobby.png"))
            await table.click("[data-a=start]"); await table.wait_for_timeout(1200); await table.screenshot(path=str(SHOTS / "1b-table-phone.png"))
            # admin portal
            actx = await b.new_context(viewport={"width": 1100, "height": 900}); ad = await page(actx, "admin")
            await ad.goto(BASE + "/admin.html?api=1"); await ad.wait_for_selector(".stat"); await ad.screenshot(path=str(SHOTS / "2-overview.png"), full_page=True)
            await ad.click("[data-a=menu]"); await ad.click("[data-a=tab][data-t=players]"); await ad.wait_for_selector("[data-a=pick-player]")
            await ad.click("[data-a=pick-player] >> nth=0"); await ad.wait_for_selector("[data-a=p-code]")
            await ad.click("[data-a=p-code]"); await ad.click(".ov [data-x=yes]"); await ad.wait_for_selector(".mcode")
            mcode = await ad.inner_text(".mcode"); await ad.screenshot(path=str(SHOTS / "3-player.png"), full_page=True)
            print("move code issued:", mcode)
            # a fresh phone redeems it
            nctx = await b.new_context(viewport={"width": 395, "height": 755}); np_ = await page(nctx, "new")
            await np_.goto(BASE + "/?api=/api"); await np_.click("[data-a=go-profile]"); await np_.fill("input[data-mv]", mcode); await np_.click("[data-a=pf-redeem]")
            await np_.wait_for_timeout(500); print("redeemed as:", await np_.evaluate("window.__ks.net.profile && window.__ks.net.profile.name"))
            # rename
            await ad.click("[data-a=p-rename]"); await ad.fill(".ov input", "Annie"); await ad.click(".ov [data-x=yes]"); await ad.wait_for_timeout(500)
            print("players after rename:", await ad.eval_on_selector_all("[data-a=pick-player] .name", "els=>els.map(e=>e.textContent)"))
            # games
            await ad.click("[data-a=menu]"); await ad.click("[data-a=tab][data-t=games]"); await ad.wait_for_selector("[data-a=g-end]"); await ad.screenshot(path=str(SHOTS / "4-games.png"), full_page=True)
            # the Overview's Announcement panel saves the same setting as Site Settings
            await ad.click("[data-a=menu]"); await ad.click("[data-a=tab][data-t=overview]"); await ad.wait_for_selector("details.annd")
            await ad.click("details.annd summary"); await ad.check("form[data-f=ann] input[name=annOn]")
            await ad.fill("form[data-f=ann] input[name=annTitle]", "From Overview"); await ad.fill("form[data-f=ann] input[name=annDate]", "2027-02-01")
            ou = await ad.input_value("form[data-f=ann] input[name=annUntil]")
            await ad.click("form[data-f=ann] [type=submit]"); await ad.wait_for_timeout(500)
            await ad.screenshot(path=str(SHOTS / "4b-overview-ann.png"), full_page=True)
            still_open = await ad.evaluate("document.querySelector('details.annd').open")
            await ad.click("[data-a=menu]"); await ad.click("[data-a=tab][data-t=settings]"); await ad.wait_for_selector("form[data-f=site]")
            if await ad.evaluate("document.querySelector('form[data-f=site] details').open"): ERRORS.append("announcement should start closed on Site Settings")
            await ad.click("form[data-f=site] summary")
            st = await ad.input_value("form[data-f=site] input[name=annTitle]")
            print("overview announcement saved to settings:", st, "| until followed:", ou, "| panel stayed open:", still_open)
            if st != "From Overview" or ou != "2027-02-01": ERRORS.append(f"overview announcement {st} {ou}")
            await ad.fill("input[name=annFrom]", ""); await ad.fill("input[name=annUntil]", "")
            await ad.click("[data-a=menu]"); await ad.click("[data-a=tab][data-t=settings]"); await ad.wait_for_selector("form[data-f=site]")
            # settings: announcement, defaults, then switch online off
            await ad.click("[data-a=menu]"); await ad.click("[data-a=tab][data-t=settings]"); await ad.wait_for_selector("form[data-f=site]")
            await ad.check("input[name=annOn]"); await ad.fill("input[name=annTitle]", "Next Pub Night"); await ad.fill("input[name=annDate]", "2027-01-05")
            u1 = await ad.input_value("input[name=annUntil]"); await ad.fill("input[name=annDate]", "2027-01-06"); u2 = await ad.input_value("input[name=annUntil]")
            await ad.fill("input[name=annUntil]", "2027-01-10"); u3 = await ad.input_value("input[name=annUntil]")
            print("show until follows date:", u1, u2, "manual override:", u3)
            if (u1, u2, u3) != ("2027-01-05", "2027-01-06", "2027-01-10"): ERRORS.append(f"show until {u1} {u2} {u3}")
            # iOS fires only change: a saved Date and Show Until that match still follow
            await ad.evaluate("(()=>{const d=document.querySelector('input[name=annDate]'),u=document.querySelector('input[name=annUntil]');u.value='2027-01-05';d.value='2026-12-20';d.dataset.was='2026-12-20';d.value='2026-12-22';d.dispatchEvent(new Event('change',{bubbles:true}))})()")
            u4 = await ad.input_value("input[name=annUntil]"); print("change only:", u4)
            if u4 != "2026-12-22": ERRORS.append(f"change-only follow {u4}")
            await ad.fill("input[name=annDate]", "2027-01-05")
            await ad.fill("input[name=annUntil]", ""); await ad.fill("textarea[name=annNotes]", "8pm at The Red Lion"); await ad.fill("input[name=annLoc]", "The Red Lion, Doncaster"); await ad.fill("input[name=annMap]", "https://maps.apple.com/?q=The+Red+Lion")
            await ad.click("form[data-f=site] [type=submit]"); await ad.wait_for_timeout(500)
            await ad.screenshot(path=str(SHOTS / "5-settings.png"), full_page=True)
            # Game Settings saves only the games' settings, and Site Settings only the site's
            get = "fetch('/admin-api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({op:'settings'})}).then(r=>r.json())"
            a0 = await ad.evaluate(get)
            await ad.click("[data-a=menu]"); await ad.click("[data-a=tab][data-t=gameset]"); await ad.wait_for_selector("form[data-f=games]")
            await ad.screenshot(path=str(SHOTS / "5a-game-settings-closed.png"))
            if await ad.locator(".sfold[open]").count() or await ad.evaluate("[...document.querySelectorAll('.sfs')].some(e=>!e.textContent||/NaN|undefined|null/.test(e.textContent))"): ERRORS.append("settings cards should start closed, each saying what is in it")
            await ad.click(".sfold[data-k=kessel] summary"); await ad.fill("input[name=chips]", "6"); await ad.check("input[name=proxyDraw]"); await ad.click(".sfold[data-k=kessel] summary")
            if "6 chips" not in await ad.inner_text(".sfold[data-k=kessel] .sfs") or await ad.locator(".pill.new:visible").count() != 1: ERRORS.append("a closed card does not show its unsaved change")
            await ad.set_viewport_size({"width": 395, "height": 755}); await ad.evaluate("scrollTo(0,0)"); await ad.wait_for_timeout(150); await ad.screenshot(path=str(SHOTS / "5c-phone-closed.png"))
            await ad.evaluate("document.querySelectorAll('.sfold').forEach(d=>{d.open=true})"); await ad.wait_for_timeout(200); await ad.screenshot(path=str(SHOTS / "5d-phone-open.png"))
            if not await ad.evaluate("(r=>r.top>0&&r.bottom<=innerHeight)(document.querySelector('.save').getBoundingClientRect())"): ERRORS.append("Save is not within reach at the top of a long page")
            await ad.set_viewport_size({"width": 1100, "height": 900}); await ad.check("input[name=shiftRaise][value='1']"); await ad.check("input[name=lionRaise][value='1']"); await ad.check("input[name=spikeRaise][value='1']")
            before = a0["gameDefaults"]
            if before["shift"]["deals"] != 1 or before["shift"]["dealsTable"] != 2 or before["redlion"]["buyIn"] != 100 or before["spike"]["rules"] != "full": ERRORS.append(f"new game defaults do not match the games {before}")
            await ad.fill("input[name='shift.dealsTable']", "3"); await ad.select_option("select[name='redlion.betting']", "false"); await ad.fill("input[name='redlion.buyIn']", "200")
            await ad.select_option("select[name='spike.rules']", "basic"); await ad.fill("input[name='spike.startCredits']", "2000"); await ad.select_option("select[name='spike.colours']", "green")
            await ad.evaluate("document.querySelectorAll('.sfold').forEach(d=>{d.open=false})")   # closed cards are saved too
            await ad.click("form[data-f=games] [type=submit]"); await ad.wait_for_timeout(500); a1 = await ad.evaluate(get)
            want = json.loads(json.dumps(before)); want["shift"]["dealsTable"] = 3; want["redlion"].update(betting=False, buyIn=200); want["spike"].update(rules="basic", startCredits=2000, colours="green")
            if a1["gameDefaults"] != want: ERRORS.append(f"new game defaults not saved {a1['gameDefaults']}")
            await ad.wait_for_timeout(2500)
            await ad.screenshot(path=str(SHOTS / "5b-game-settings.png"), full_page=True)
            # a phone that opens the Datapad starts new games with them, on Table Top and online, and keeps what it changes itself
            dctx = await b.new_context(viewport={"width": 395, "height": 755}); dp = await page(dctx, "defaults")
            await dp.goto(BASE + "/?api=/api"); await dp.wait_for_function("window.__ks.net.site"); D = "(d=>({tt:[d.shift.deals,d.redlion.buyIn,d.redlion.betting,d.spike.rules,d.spike.startCredits],on:[d.on.shift.deals,d.on.redlion.buyIn,d.on.spike.colours,d.on.spike.rules],k:d.settings.chips}))(window.__ks.draft)"
            got = await dp.evaluate(D)
            if got != {"tt": [3, 200, False, "basic", 2000], "on": [1, 200, "green", "basic"], "k": 6}: ERRORS.append(f"new games do not start with the defaults {got}")
            await dctx.close()
            if a1["announcement"] != a0["announcement"] or a1["online"] != a0["online"]: ERRORS.append("Game Settings changed a site setting")
            if a1["defaults"] != dict(a0["defaults"], chips=6) or a1["play"] != {"proxyDraw": True, "shiftRaise": True, "lionRaise": True, "spikeRaise": True}: ERRORS.append(f"game settings not saved {a1}")
            await ad.click("[data-a=menu]"); await ad.click("[data-a=tab][data-t=settings]"); await ad.wait_for_selector("form[data-f=site]")
            if await ad.locator("input[name=offMsg]").is_visible(): ERRORS.append("off message showing while online play is on")
            await ad.click("form[data-f=site] [type=submit]"); await ad.wait_for_timeout(500); a2 = await ad.evaluate(get)
            if a2["defaults"] != a1["defaults"] or a2["play"] != a1["play"] or a2["online"] != a1["online"]: ERRORS.append("Site Settings changed a game setting")
            print("each page saves only its own settings:", a2["defaults"], a2["play"])
            await np_.goto(BASE + "/?api=/api"); await np_.wait_for_selector(".banner"); await np_.screenshot(path=str(SHOTS / "6-app-banner.png"))
            print("banner:", await np_.inner_text(".banner"), "| default chips:", await np_.evaluate("1") and await np_.evaluate("(()=>{return document.querySelector('.banner')?1:0})()"))
            bt = await np_.inner_text(".banner")
            href = await np_.get_attribute(".banner a.al", "href")
            print("map link:", href)
            if href != "https://maps.apple.com/?q=The+Red+Lion": ERRORS.append(f"map link {href}")
            # widths: no box wider than its card
            over = await ad.evaluate("(()=>{const c=document.querySelector('form[data-f=site] .card').getBoundingClientRect();return [...document.querySelectorAll('form[data-f=site] .card:first-child input,form[data-f=site] .card:first-child textarea')].filter(e=>e.getBoundingClientRect().right>c.right-1).map(e=>e.name)})()")
            if over: ERRORS.append(f"boxes past the card edge {over}")
            if not ("Next Pub Night" in bt and "Tuesday 5 January 2027" in bt and "Red Lion" in bt): ERRORS.append("announcement banner: " + bt)
            # centred between the top and the logo card (since v0.2.93 the banner has 14px more above, matching the gap under it)
            g = await np_.evaluate("(()=>{const b=document.querySelector('.banner').getBoundingClientRect(),z=document.querySelector('.annzone').getBoundingClientRect();return [Math.round(b.top-z.top),Math.round(z.bottom-b.bottom)]})()")
            print("banner gap above/below in its space:", g)
            if abs(g[0]-g[1]-14) > 2: ERRORS.append(f"banner not centred {g}")
            # a future Show From hides it, and Show Until before Show From is refused
            await ad.fill("input[name=annFrom]", "2099-01-01"); await ad.click("form[data-f=site] [type=submit]"); await ad.wait_for_timeout(400)
            await np_.goto(BASE + "/?api=/api"); await np_.wait_for_timeout(800)
            if await np_.locator(".banner").count(): ERRORS.append("scheduled announcement showed early")
            print("admin state:", await ad.inner_text("form[data-f=site] .pill"))
            await ad.fill("input[name=annUntil]", "2098-01-01"); await ad.click("form[data-f=site] [type=submit]"); await ad.wait_for_timeout(400)
            print("until before from:", await ad.locator(".msg").last.inner_text())
            await ad.fill("input[name=annUntil]", ""); await ad.fill("input[name=annMap]", "https://evil.example/maps"); await ad.click("form[data-f=site] [type=submit]"); await ad.wait_for_timeout(400)
            print("bad map link:", await ad.locator(".msg").last.inner_text())
            ERRORS[:] = [e for e in ERRORS if "400 (Bad Request)" not in e]
            await ad.fill("input[name=annMap]", "https://maps.apple.com/?q=The+Red+Lion")
            ERRORS[:] = [e for e in ERRORS if "400 (Bad Request)" not in e]
            await ad.fill("input[name=annFrom]", ""); await ad.fill("input[name=annUntil]", ""); await ad.click("form[data-f=site] [type=submit]"); await ad.wait_for_timeout(400)
            await ad.click(".sfold[data-k=online] summary"); await ad.uncheck("input[name=onlineOn]")
            if not await ad.locator("input[name=offMsg]").is_visible(): ERRORS.append("off message not showing")
            await ad.click("form[data-f=site] [type=submit]"); await ad.wait_for_timeout(400)
            await np_.goto(BASE + "/?api=/api"); await np_.wait_for_selector(".banner.off"); await np_.click("[data-a=go-host]"); await np_.wait_for_timeout(300)
            print("online off message:", await np_.inner_text(".msg"))
            await ad.check("input[name=onlineOn]"); await ad.uncheck("input[name=annOn]"); await ad.click("form[data-f=site] [type=submit]"); await ad.wait_for_timeout(300)
            # end the game; phones are sent home
            await ad.click("[data-a=menu]"); await ad.click("[data-a=tab][data-t=games]"); await ad.wait_for_selector("[data-a=g-end]"); await ad.click("[data-a=g-end]"); await ad.click(".ov [data-x=yes]")
            await phones[1].wait_for_timeout(1800)
            print("phone after end:", await phones[1].evaluate("window.__ks.net.view && window.__ks.net.view.session.status"))
            await ad.click("[data-a=menu]"); await ad.click("[data-a=tab][data-t=log]"); await ad.wait_for_selector(".logrow"); await ad.screenshot(path=str(SHOTS / "7-log.png"), full_page=True)
            print("log:", await ad.eval_on_selector_all(".logrow b", "els=>els.map(e=>e.textContent)"))
            # mobile admin
            await ad.evaluate("fetch('/api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({op:'ping'})})")
            await ad.set_viewport_size({"width": 390, "height": 844}); await ad.click("[data-a=menu]"); await ad.click("[data-a=tab][data-t=overview]"); await ad.wait_for_selector(".stat")
            try: await ad.wait_for_selector(".kabar:has-text('Kept awake')", timeout=4000); ka = 1
            except Exception: ka = 0
            print(("PASS" if ka == 1 else "FAIL") + " keep-alive shown in admin")
            if ka != 1: ERRORS.append("keep-alive banner")
            await ad.screenshot(path=str(SHOTS / "8b-overview-tiles.png"))
            # no check for over a day: the banner gives way to an amber warning; under a day it stays
            for hrs, want in [(23, "kept"), (25, "warned")]:
                async def aged(route, _req, h=hrs):
                    if (route.request.post_data_json or {}).get("op") != "overview": return await route.continue_()
                    r = await route.fetch(); j = await r.json()
                    j["pause"].update(keepAlive=(datetime.now(timezone.utc) - timedelta(hours=h)).isoformat(), daysLeft=6)
                    await route.fulfill(response=r, json=j)
                pat = lambda u: u.startswith(BASE)
                await ad.route(pat, aged); await ad.click("[data-a=reload]"); await ad.wait_for_timeout(600); await ad.unroute(pat, aged)
                kept = await ad.locator(".kabar").count(); warned = await ad.locator(".stat.warn:has-text('ran 1 day ago, so it may have stopped')").count()
                ok = (kept, warned) == ((1, 0) if want == "kept" else (0, 1))
                print(("PASS" if ok else "FAIL") + f" last check {hrs} hours ago: {want}")
                if not ok: ERRORS.append(f"keep-alive {hrs}h")
                await ad.screenshot(path=str(SHOTS / f"8c-keepalive-{want}.png"), full_page=True)
            await ad.click("[data-a=reload]"); await ad.wait_for_selector(".kabar")
            for label, tab, which in [("Registered Players", "Players", None), ("Games Being Played", "Games", "live"), ("Lobbies Waiting", "Games", "live"), ("Last Activity", "Games", "recent")]:
                await ad.click("[data-a=menu]"); await ad.click("[data-a=tab][data-t=overview]"); await ad.wait_for_selector("[data-a=go]")
                await ad.click(f"[data-a=go]:has-text('{label}')"); await ad.wait_for_timeout(500)
                sect = await ad.inner_text("h2.sect"); w = await ad.evaluate("document.querySelector('[data-a=which].on')?.dataset.w || null")
                ok = sect == tab and (which is None or w == which)
                print(("PASS" if ok else "FAIL") + f" tile {label} opens {sect} {w or ''}")
                if not ok: ERRORS.append("tile " + label)
            await ad.click("[data-a=menu]"); await ad.wait_for_selector(".menu"); await ad.screenshot(path=str(SHOTS / "9-menu-phone.png"))
            await ad.click("[data-a=tab][data-t=games]"); await ad.click("[data-a=which][data-w=recent]"); await ad.wait_for_timeout(400); await ad.screenshot(path=str(SHOTS / "10-games-month-phone.png"))
            # v0.2.55: Finished Nights lists Table Top nights too, and opens one
            import json as _j, urllib.request as _u
            tt = {"ref": "99999999-1111-0000-0000-000000000000", "kind": "tabletop", "started_at": "2026-12-19T11:21:00Z", "ended_at": "2026-12-19T11:23:00Z",
                  "settings": {"startCredits": 1050, "buyIn": 350, "chips": 8, "tokens": 3}, "winner": 0, "note": None, "pids": [],
                  "players": [{"pid": None, "name": "Zed", "colour": "#e0525a", "credits": 1400, "net": 350, "wins": 1, "played": 1}, {"pid": None, "name": "Player 2", "colour": "#e8b964", "credits": 700, "net": -350, "wins": 0, "played": 1}],
                  "games": [{"no": 1, "winners": [0], "pot": 700, "rounds": 1, "history": []}]}
            _u.urlopen(_u.Request(BASE + "/__night", data=_j.dumps(tt).encode(), method="POST")).read()
            await ad.click("[data-a=which][data-w=nights]"); await ad.wait_for_selector("[data-a=g-night]")
            txt = await ad.inner_text(".stack")
            if "Zed" not in txt or "Table Top" not in txt: ERRORS.append("finished nights missing the Table Top night")
            await ad.screenshot(path=str(SHOTS / "11-finished-nights-phone.png"))
            await ad.click("[data-a=g-night] >> text=Zed"); await ad.wait_for_selector("[data-a=g-night-x]")
            await ad.screenshot(path=str(SHOTS / "12-finished-night-open-phone.png"))
            await ad.click("[data-a=g-night-x]"); await ad.wait_for_selector("[data-a=g-night]")
            print("PASS finished nights")
            # v0.2.56: In More Depth, grouped, with Shift Card icons
            import importlib.util as _iu
            _sp = _iu.spec_from_file_location("ss", str(ROOT / "tests" / "stats_screen.py")); _src = open(_sp.origin).read().split("async def main")[0]
            _ns = {"__file__": _sp.origin}; exec(_src, _ns)
            pl = _j.loads(_u.urlopen(_u.Request(BASE + "/admin-api", data=_j.dumps({"op": "players", "q": ""}).encode(), method="POST", headers={"content-type": "application/json"})).read())["players"][0]
            for k, day in enumerate([10, 12], 1):
                nn = _ns["night"](pl["id"], k + 5, day); _u.urlopen(_u.Request(BASE + "/__night", data=_j.dumps(nn).encode(), method="POST")).read()
            await ad.click("[data-a=menu]"); await ad.click("[data-a=tab][data-t=players]"); await ad.wait_for_selector("[data-a=pick-player]")
            await ad.click(f"[data-a=pick-player][data-id='{pl['id']}']"); await ad.wait_for_selector(".dgrp")
            n_ic = await ad.evaluate("[...document.querySelectorAll('.dgrp .scl svg use')].filter(u=>document.querySelector(u.getAttribute('href'))).length")
            if n_ic < 1: ERRORS.append("admin Shift Card icons missing")
            await ad.eval_on_selector(".dgrp", "e=>e.previousElementSibling.scrollIntoView()"); await ad.screenshot(path=str(SHOTS / "13-in-more-depth-phone.png"))
            await ad.eval_on_selector(".dgrp .dbox:nth-child(4)", "e=>e.scrollIntoView()"); await ad.screenshot(path=str(SHOTS / "13b-in-more-depth-cards-phone.png"))
            print("PASS in more depth", n_ic)
            await ad.screenshot(path=str(SHOTS / "8-overview-phone.png"), full_page=True)
            await b.close()
    finally:
        srv.terminate()
    # the refused duplicate name gives one 409; Ann's first phone is signed out on purpose once her move code is used: its one 401 is expected
    print("ERRORS", [e for e in ERRORS if not (e.startswith("0:") and "401" in e) and not (e.startswith("2:") and "409" in e)])
asyncio.run(main())
