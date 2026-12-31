"""Admin Reload button and pull to refresh, on every admin page, against the local dev server.
Run: python3 tests/admin_reload.py
"""
import asyncio, pathlib, subprocess
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "tests" / "shots" / "admin-reload"; SHOTS.mkdir(parents=True, exist_ok=True)
PORT = 8797; BASE = f"http://localhost:{PORT}"
ERRORS = []
def check(name, ok):
    print(("PASS " if ok else "FAIL ") + name)
    if not ok: ERRORS.append(name)

async def main():
    srv = subprocess.Popen(["node", str(ROOT / "tools" / "devserver.js"), str(PORT)], stdout=subprocess.PIPE); srv.stdout.readline()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            ph = await (await b.new_context(viewport={"width": 395, "height": 755})).new_page()
            await ph.goto(BASE + "/?api=/api"); await ph.click("[data-a=go-profile]"); await ph.fill("input[data-pf=name]", "Ann"); await ph.click("[data-a=pf-save]"); await ph.wait_for_timeout(300)
            ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
            ad = await ctx.new_page(); ad.on("pageerror", lambda e: ERRORS.append(str(e))); ad.on("console", lambda m: ERRORS.append(m.text) if m.type == "error" else None)
            calls = []
            ad.on("request", lambda r: calls.append(r.post_data_json.get("op")) if r.url.endswith("/admin-api") else None)
            await ad.goto(BASE + "/admin.html?api=1"); await ad.wait_for_selector(".stat")
            cdp = await ctx.new_cdp_session(ad)
            async def touch(kind, x=195, y=0): await cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [] if kind == "touchEnd" else [{"x": x, "y": y}]})
            async def pull(dist, y=300, shot=None, x2=195):
                await touch("touchStart", 195, y)
                for i in range(1, 11): await touch("touchMove", 195 + (x2 - 195) * i / 10, y + dist * i / 10)
                if shot: await ad.screenshot(path=str(SHOTS / shot))
                await touch("touchEnd"); await ad.wait_for_timeout(500)
            async def tab(t): await ad.click("[data-a=menu]"); await ad.click(f"[data-a=tab][data-t={t}]"); await ad.wait_for_timeout(400)
            want = {"overview": "overview", "players": "players", "games": "games", "data": "players", "gameset": "settings", "settings": "settings", "log": "log"}
            for t, op in want.items():
                await tab(t); calls.clear(); await ad.click("[data-a=reload]"); await ad.wait_for_timeout(500)
                check(f"{t}: button", op in calls and await ad.locator(".spin").count() == 0)
                calls.clear(); await ad.evaluate("scrollTo(0,0)"); await pull(200, y=78); check(f"{t}: pull", op in calls)
            await tab("games"); check("old Refresh button gone", await ad.locator("text=Refresh").count() == 0)
            await ad.evaluate("document.querySelectorAll('.msg').forEach(m=>m.remove())"); await ad.screenshot(path=str(SHOTS / "1-games.png")); await pull(200, shot="2-pull.png")
            calls.clear(); await pull(60); check("short pull does nothing", not calls)
            await pull(-200); check("push up does nothing", not calls)
            await pull(40, x2=380); check("sideways swipe does nothing", not calls)
            # new information arrives, and the open player stays open
            await tab("players"); await ad.click("[data-a=pick-player]"); await ad.wait_for_selector(".acts")
            await ad.click("[data-a=p-devcode]"); await ad.wait_for_selector(".mcode"); await ad.click("[data-a=reload]"); await ad.wait_for_timeout(400)
            check("open player and live code kept", await ad.locator(".mcode").count() == 1)
            await ad.evaluate("fetch('/admin-api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({op:'player.create',name:'Zed',colour:'#9ad77e'})})")
            await ad.click("[data-a=reload]"); await ad.wait_for_timeout(400)
            check("new player shows after reload", await ad.locator("td .name:has-text('Zed')").count() == 1)
            await ad.evaluate("scrollTo(0,300)"); calls.clear(); await pull(200); check("pull while scrolled down only scrolls", not calls)
            # unsaved changes are never lost without asking
            await tab("gameset"); await ad.click(".sfold[data-k=kessel] summary"); await ad.fill("input[name=chips]", "99"); await ad.click(".sfold[data-k=kessel] summary"); calls.clear(); await ad.click("form[data-f=games] [type=submit]"); await ad.wait_for_timeout(200)
            check("a wrong number in a closed card opens it instead of saving", await ad.locator(".sfold[data-k=kessel][open]").count() == 1 and not calls)
            await ad.fill("input[name=chips]", "9"); await ad.click("[data-a=reload]"); await ad.wait_for_selector(".ov"); await ad.screenshot(path=str(SHOTS / "3-unsaved.png"))
            await ad.click(".ov [data-x=no]"); check("Cancel keeps the change", await ad.input_value("input[name=chips]") == "9")
            await ad.click("[data-a=reload]"); await ad.click(".ov [data-x=yes]"); await ad.wait_for_timeout(400); check("Reload drops it", await ad.input_value("input[name=chips]") != "9")
            await tab("settings"); await ad.click("form[data-f=site] summary"); await ad.select_option("select[name=annTo]", index=1); await ad.click("[data-a=reload]"); check("Show To counts as a change", await ad.locator(".ov").count() == 1); await ad.click(".ov [data-x=no]")
            # a slow server: no form to type in until the fresh values are here
            async def late(r): await asyncio.sleep(.5); await r.continue_()
            await ad.route("**/admin-api", late)
            for t, f in (("gameset", "games"), ("settings", "site")):
                await ad.click("[data-a=menu]"); await ad.click(f"[data-a=tab][data-t={t}]"); early = await ad.locator(f"form[data-f={f}]").count()
                await ad.wait_for_selector(f"form[data-f={f}]"); check(f"{t}: nothing typed early can be lost", early == 0); await ad.wait_for_timeout(700)
            await ad.unroute("**/admin-api", late)
            # slow reload: spins, forms locked, second press ignored
            await tab("settings")
            async def slow(r): await asyncio.sleep(.5); await r.continue_()
            await ad.route("**/admin-api", slow); calls.clear(); await ad.click("[data-a=reload]"); await ad.click("[data-a=reload]"); await ad.wait_for_timeout(100)
            check("spins and locks the form", await ad.locator(".rl.spin").count() == 1 and await ad.evaluate("document.querySelector('form').inert"))
            await ad.wait_for_timeout(1500); check("one reload only", calls.count("settings") == 1); await ad.unroute("**/admin-api")
            await ad.route("**/admin-api", lambda r: r.abort()); await ad.evaluate("document.querySelectorAll('.msg').forEach(m=>m.remove())"); await ad.click("[data-a=reload]"); await ad.wait_for_timeout(400)
            check("offline says so", "reach the server" in await ad.inner_text(".msg") and await ad.locator(".spin").count() == 0)
            await ad.unroute("**/admin-api"); ERRORS[:] = [e for e in ERRORS if "ERR_FAILED" not in e]
            # the Games buttons stay on one line and scroll sideways when they don't fit
            for w in (320, 390, 430, 1100):
                await ad.set_viewport_size({"width": w, "height": 800}); await tab("games"); await ad.click("[data-a=which][data-w=live]"); await ad.wait_for_timeout(300)
                tops = await ad.eval_on_selector_all(".tabs button", "els=>new Set(els.map(e=>e.offsetTop)).size")
                await ad.evaluate("document.querySelectorAll('.msg').forEach(m=>m.remove())"); await ad.screenshot(path=str(SHOTS / f"5-row-{w}.png"))
                await ad.click("[data-a=which][data-w=nights]"); await ad.wait_for_timeout(400)
                seen = await ad.evaluate("document.querySelector('.tabs .on').getBoundingClientRect().right<=innerWidth"); await ad.screenshot(path=str(SHOTS / f"5-row-{w}-end.png"))
                check(f"button row at {w}", tops == 1 and seen and await ad.evaluate("document.documentElement.scrollWidth<=innerWidth"))
            for w in (320, 1100):
                await ad.set_viewport_size({"width": w, "height": 800}); await tab("games")
                check(f"header fits at {w}", await ad.evaluate("document.documentElement.scrollWidth<=innerWidth&&document.querySelector('.burger.rl').getBoundingClientRect().left>=document.querySelector('.pv-tag').getBoundingClientRect().right"))
                await ad.screenshot(path=str(SHOTS / f"4-games-{w}.png"))
                await tab("gameset"); await ad.evaluate("document.querySelectorAll('.sfold').forEach(d=>{d.open=true})"); await ad.screenshot(path=str(SHOTS / f"6-game-settings-{w}.png"))
                check(f"game settings tags fit at {w}", await ad.evaluate("[...document.querySelectorAll('.gsub')].every(g=>g.lastElementChild.scrollWidth<=g.lastElementChild.clientWidth&&g.lastElementChild.getBoundingClientRect().right<=g.getBoundingClientRect().right+1)"))
            await b.close()
    finally: srv.terminate()
    print("ERRORS", ERRORS)
asyncio.run(main())
