"""v0.4.37: who can see Red Lion Shift, in real pages: the admin setting and a player's switch, then phones with and without it,
joining by code, no signal, signing out, an older server and a new night after it is taken away. Screenshots: tests/shots/lion-access/.
Run: python3 tests/lion_access.py   (ends with ERRORS [])"""
import asyncio, json, pathlib, re, subprocess, urllib.request
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; SHOTS = ROOT / "tests" / "shots" / "lion-access"; SHOTS.mkdir(parents=True, exist_ok=True)
PORT = 8993; B = f"http://localhost:{PORT}"; ERRORS = []
def check(ok, what, extra=""):
    print("PASS" if ok else "FAIL", what, "" if ok else extra)
    if not ok: ERRORS.append(what)
def post(path, **b): return json.loads(urllib.request.urlopen(urllib.request.Request(B + path, data=json.dumps(b).encode(), method="POST")).read())
COL = {"Ann": "#e8b964", "Bob": "#38cbbb", "Cat": "#a796ff", "Dev": "#8fd3ff", "Maximilian Longr": "#f27fd0"}
async def main():
    srv = subprocess.Popen(["node", str(ROOT / "tools" / "devserver.js"), str(PORT)], stdout=subprocess.PIPE); srv.stdout.readline()
    try:
        P = {n: post("/api", op="profile.save", name=n, colour=c) for n, c in COL.items()}
        async with async_playwright() as p:
            b = await p.chromium.launch()
            async def page(w, h, url, who=None, old=False):
                c = await b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2)
                if who: await c.add_init_script("if(!sessionStorage.s){sessionStorage.s=1;localStorage.setItem('kessel-sabacc-profile',%s)}" % json.dumps(json.dumps(dict(pid=P[who]["pid"], key=P[who]["key"], name=who, colour=COL[who], avatar=None))))
                g = await c.new_page(); g.set_default_timeout(6000); g.on("pageerror", lambda e: ERRORS.append(str(e)))
                if old:
                    async def strip(route):
                        r = await route.fetch(); j = await r.json(); j.pop("access", None); await route.fulfill(response=r, body=json.dumps(j))
                    await g.route(re.compile(r":\d+/api$"), strip)
                await g.goto(B + url); await g.wait_for_timeout(500); return g
            async def shot(g, n): await g.evaluate("document.querySelectorAll('body>.msg').forEach(e=>e.remove());document.fonts.ready"); await g.wait_for_timeout(250); await g.screenshot(path=str(SHOTS / f"{n}.png"))
            async def fits(g, what, sel=".pane *"):
                bad = await g.evaluate("s=>[document.documentElement.scrollWidth>innerWidth?'page':'',...[...document.querySelectorAll(s)].filter(e=>!(e instanceof SVGElement)&&!e.matches('.ib,:has(>.ib)')&&getComputedStyle(e).display!=='inline'&&e.scrollWidth>e.clientWidth+1).map(e=>e.className+':'+e.textContent.slice(0,20))].filter(Boolean)", sel); check(not bad, f"{what}: nothing is cut off", bad)
            games = lambda g: g.evaluate("[...document.querySelectorAll('.vc')].map(e=>e.dataset.g)")
            async def choose(g): await g.click("[data-a=play]"); await g.wait_for_timeout(350); return await games(g)
            guest = await page(395, 755, "/?api=/api"); check("redlion" in await choose(guest), "everyone: a guest sees it")
            # the admin portal
            ad = await page(390, 844, "/admin.html?api=1")
            async def tab(t): await ad.click("[data-a=menu]"); await ad.click(f"[data-a=tab][data-t={t}]"); await ad.wait_for_timeout(400)
            lion = "details[data-k=redlion]"; await tab("players"); await ad.click("[data-a=pick-player]:has-text('Cat')"); await ad.wait_for_selector("[data-lion]"); check(await ad.is_disabled("[data-lion]") and await ad.is_checked("[data-lion]"), "admin: a player's switch says everyone has it")
            await tab("gameset"); check("Everyone" in await ad.inner_text(lion + " .sfs"), "admin: the closed card says Everyone"); await ad.click(lion + " summary"); check(not await ad.is_visible(".lionpick"), "admin: no list for Everyone")
            await ad.check("[name=lionTo][value=selected]"); await ad.check(f"[name=lionPid][value='{P['Ann']['pid']}']"); await ad.check(f"[name=lionPid][value='{P['Bob']['pid']}']")
            check("(2 of 5)" in await ad.inner_text(".lioncount") and "Selected Players: 2" in await ad.inner_text(lion + " .sfs") and await ad.is_visible(lion + " .pill.new"), "admin: ticks are counted, and it says Not Saved")
            await ad.click("form[data-f=games] [type=submit]"); await ad.wait_for_timeout(600); check(post("/admin-api", op="settings")["access"]["redlion"] == "selected", "admin: saved")
            # without it
            dev = await page(395, 755, "/?api=/api", "Dev"); check(await choose(dev) == ["kessel", "shift", "spike"], "no access: three games at Table Top", await games(dev)); await shot(dev, "4-choose-without-access"); await fits(dev, "Choose Your Game", ".pane .vt, .pane .vt *")
            await dev.click("[data-a=title]"); await dev.click("[data-a=go-host]"); await dev.wait_for_timeout(300); check(await games(dev) == ["kessel", "shift", "spike"], "and when hosting"); await dev.click("[data-a=title]")
            await dev.click("[data-a=go-guide]"); await dev.wait_for_timeout(300); check(await dev.locator("[data-a=gg][data-g=redlion]").count() == 0 and await dev.locator("[data-a=gg]").count() == 3, "no access: not in the Guide"); await shot(dev, "6-guide-without-access"); await fits(dev, "Guide"); await dev.click("[data-a=title]")
            await dev.click("[data-a=go-profile]"); await dev.wait_for_timeout(400); await dev.click("[data-a=st-open]"); await dev.wait_for_timeout(600); check("Red Lion" not in await dev.inner_text("#app") and await dev.locator("[data-a=st-game]").count() == 4, "no access: not in More Stats"); await dev.click("[data-a=nh-back]")
            await dev.click("[data-a=ac-open]"); t = await dev.inner_text("#app"); check("Red Lion" not in t and "0/24" in t and "0/77" in t and "0/8" in t, "no access: achievements and totals leave it out", t); await shot(dev, "7-achievements-without-access")
            await dev.click("[data-id=all-rounder]"); check("Kessel Sabacc, Coruscant Shift and Corellian Spike" in await dev.inner_text(".asheet"), "All-Rounder names three games"); await shot(dev, "8-all-rounder"); await dev.click("[data-a=ac-x]")
            await guest.reload(); await guest.wait_for_timeout(500); check("redlion" not in await choose(guest), "a guest no longer sees it")
            # joining by code
            room = post("/api", op="session.create", pid=P["Bob"]["pid"], key=P["Bob"]["key"], games=["redlion"], settings={"game": "redlion"}, role="player")
            cat = await page(395, 755, "/?api=/api&join=" + room["session"]["code"], "Cat"); await cat.click("[data-a=join-go]"); await cat.wait_for_selector(".addbox"); await cat.wait_for_timeout(2600); check(await cat.locator(".addbox").count() == 1, "joining by code says it has been added, and the note stays"); await shot(cat, "5-joined-by-code"); await fits(cat, "the lobby")
            await cat.click("[data-a=leave]"); await cat.locator("[data-a=yes],[data-a=confirm-yes],.sheet .btn.primary").first.click(); await cat.wait_for_timeout(300)
            check("redlion" in await choose(cat), "and it is there to play afterwards"); await shot(cat, "3-choose-with-access"); await cat.click("[data-a=title]")
            await cat.click("[data-a=go-profile]"); await cat.wait_for_timeout(500); await cat.click("[data-a=ac-open]"); t = await cat.inner_text("#app"); check("Red Lion" in t and "0/28" in t and "0/9" in t, "with access: everything is counted", t); await cat.click("[data-a=ac-back]"); await cat.click("[data-a=pf-back]")
            # a player's page in the admin portal
            await tab("gameset"); await ad.evaluate("document.querySelector('details[data-k=redlion]').open=true"); await ad.evaluate("window.scrollTo(0,document.querySelector('details[data-k=redlion]').getBoundingClientRect().top+scrollY-14)"); check("Joined Bob’s game" in await ad.inner_text(".lionpick"), "admin: the list says how Cat got it"); await shot(ad, "1-admin-who-can-see-it"); await fits(ad, "admin Game Settings", lion + " *")
            await tab("players"); await ad.click("[data-a=pick-player]:has-text('Cat')"); await ad.wait_for_selector("[name=lionState]"); mid = "document.querySelector('[name=lionState]').closest('.dbox').scrollIntoView({block:'center'})"; await ad.evaluate(mid); await shot(ad, "2-admin-player-page")
            # the "i" button: shut to begin with, opens the three notes, stays open when a choice is saved
            box = ".dbox:has([name=lionState])"; check("Joined Bob’s game" in await ad.inner_text(box), "admin: and so does Cat’s page"); check(not await ad.is_visible("#info-lion") and await ad.get_attribute("[data-k=lion][data-a=info]", "aria-expanded") == "false", "admin: the notes start closed")
            await ad.click("[data-a=info][data-k=lion]"); t = await ad.inner_text("#info-lion"); check(await ad.is_visible("#info-lion") and all(x in t for x in ("They can see, host and join it.", "Hidden until they join a game by code or QR. New players start here.", "Stays hidden. They can still play a game they join by code, but it isn’t added.")), "admin: i opens the three notes", t); await ad.evaluate(mid); await shot(ad, "2b-admin-player-page-info"); await fits(ad, "the player's page", box + " *")
            check(await ad.input_value("[name=lionState]") == "on", "admin: Cat is On")
            await ad.select_option("[name=lionState]", "join"); await ad.wait_for_timeout(600); check(await ad.input_value("[name=lionState]") == "join" and await ad.is_visible("#info-lion") and post("/admin-api", op="player", id=P["Cat"]["pid"])["player"]["lion"] is None, "admin: Unlocks When They Join saves straight away"); await ad.evaluate(mid); await shot(ad, "2d-admin-player-page-info-join")
            await ad.click("[data-a=info][data-k=lion]"); check(not await ad.is_visible("#info-lion"), "admin: i closes them again"); await ad.evaluate(mid); await shot(ad, "2c-admin-player-page-join")
            # the Selected Players list
            post("/admin-api", op="player.access", id=P["Dev"]["pid"], state="off"); await tab("gameset"); await ad.evaluate("document.querySelector('details[data-k=redlion]').open=true"); row = lambda n: ad.locator(f".lionpick label:has-text('{n}')")
            check("Unlocks when they join" in await row("Cat").inner_text() and "Off" in await row("Dev").inner_text(), "admin: the list says who unlocks and who is Off")
            await row("Ann").locator("input").uncheck(); check("Unlocks when they join" in await row("Ann").inner_text(), "admin: unticking says what it will do")
            await ad.click("[data-a=info][data-k=lionwho]"); check(await ad.is_visible("#info-lionwho") and not await row("Ann").locator("input").is_checked(), "admin: i by the list keeps unsaved ticks"); top = "window.scrollTo(0,document.querySelector('details[data-k=redlion]').getBoundingClientRect().top+scrollY-14)"; await ad.evaluate(top); await shot(ad, "1c-admin-who-can-see-it-info"); await fits(ad, "the list", lion + " *")
            await ad.click("[data-a=info][data-k=lionwho]"); await ad.evaluate(top); await shot(ad, "1b-admin-three-choices-list"); await ad.click("form[data-f=games] [type=submit]"); await ad.wait_for_timeout(600)
            L = lambda n: post("/admin-api", op="player", id=P[n]["pid"])["player"]["lion"]; check(L("Ann") is None and L("Dev")["on"] is False and L("Bob")["on"] is True, "admin: saved: Ann unlocks when they join, Dev stays Off, Bob stays On")
            # an admin server from before this: the plain switch, and no promise it can't keep
            o2 = await b.new_page(viewport={"width": 390, "height": 844}); o2.on("pageerror", lambda e: ERRORS.append(str(e)))
            async def strip2(route):
                r = await route.fetch(); j = await r.json(); j.pop("lionJoin", None); await route.fulfill(response=r, body=json.dumps(j))
            await o2.route(re.compile(r"/admin-api$"), strip2); await o2.goto(B + "/admin.html?api=1"); await o2.wait_for_timeout(500); await o2.click("[data-a=menu]"); await o2.click("[data-a=tab][data-t=players]"); await o2.click("[data-a=pick-player]:has-text('Bob')"); await o2.wait_for_selector("[data-lion]"); check(await o2.locator("[name=lionState],[data-a=info]").count() == 0, "an older admin server: the plain switch"); await o2.close()
            for n in ("Ann", "Cat"): post("/admin-api", op="player.access", id=P[n]["pid"], state="on")
            post("/admin-api", op="player.access", id=P["Dev"]["pid"], state="join"); await tab("players"); await ad.click("[data-a=pick-player]:has-text('Cat')"); await ad.wait_for_selector("[name=lionState]")
            # no signal: the phone remembers; taken away: it goes the next time the phone asks
            await cat.evaluate("history.replaceState(0,'','/?api=/api')"); await cat.route(re.compile(r":\d+/api$"), lambda r: r.abort()); await cat.reload(); await cat.wait_for_timeout(500); check("redlion" in await choose(cat), "no signal: the last answer is remembered")
            await cat.click("[data-a=game][data-g=redlion]"); await cat.click("[data-a=game-ok]"); await cat.click("[data-a=sh-names]"); await cat.wait_for_timeout(200)
            await ad.select_option("[name=lionState]", "off"); await ad.wait_for_timeout(600); check("Off since" in await ad.inner_text(box), "admin: the switch saves straight away", await ad.inner_text(box))
            await cat.unroute(re.compile(r":\d+/api$")); await cat.evaluate("loadSite()"); await cat.wait_for_timeout(500); check(await games(cat) == ["kessel", "shift", "spike"], "taken away while setting a game up: back to Choose Your Game")
            # a night already on this phone carries on, but the next one is another game
            await ad.select_option("[name=lionState]", "on"); await ad.wait_for_timeout(500); await cat.evaluate("loadSite()"); await cat.wait_for_timeout(400); await cat.click("[data-a=game][data-g=redlion]"); await cat.click("[data-a=game-ok]"); await cat.click("[data-a=sh-names]"); await cat.click("[data-a=confirm-names]"); await cat.wait_for_timeout(300)
            await ad.select_option("[name=lionState]", "off"); await ad.wait_for_timeout(500); await cat.evaluate("loadSite()"); await cat.wait_for_timeout(500); check(await cat.evaluate("__ks.state.variant==='redlion'&&!__ks.net.site.access.redlion") and not await games(cat), "a night under way carries on")
            await cat.evaluate("__ks.dispatch({type:'END_NIGHT'})"); await cat.wait_for_timeout(1500); await cat.locator("[data-a=newnight]").first.click(); await cat.wait_for_timeout(300); check(await games(cat) == ["kessel", "shift", "spike"], "the next night starts at Choose Your Game")
            # signing out; then an older server
            ann = await page(395, 755, "/?api=/api", "Ann"); check("redlion" in await choose(ann), "a ticked player has it"); await ann.click("[data-a=title]"); await ann.click("[data-a=go-profile]"); await ann.click("[data-a=so-open]"); await ann.click("[data-a=so-out]"); await ann.fill("input[data-so]", "SIGN OUT"); await ann.click("[data-a=so-confirm]"); await ann.wait_for_timeout(500); check("redlion" not in await choose(ann), "signing out hides it")
            o = await page(395, 755, "/?api=/api", old=True); check("redlion" in await choose(o), "an older server: every game shows, as before")
            await b.close()
    finally: srv.terminate()
    print("ERRORS", ERRORS)
asyncio.run(main())
