"""Who an announcement is shown to (v0.3.1): Everyone, players with a profile, or selected players.
Checks what the server sends to each caller, the admin form, and the Home Screen.
Screenshots go to tests/shots/announce/. Run: python3 tests/announce_to.py
"""
import asyncio, json, pathlib, subprocess, urllib.request
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "tests" / "shots" / "announce"; SHOTS.mkdir(parents=True, exist_ok=True)
PORT = 8797; BASE = f"http://localhost:{PORT}"
ERRORS = []

def post(path, **body):
    r = urllib.request.Request(BASE + path, data=json.dumps(body).encode(), headers={"content-type": "application/json"})
    try: return json.loads(urllib.request.urlopen(r).read())
    except urllib.error.HTTPError as e: return json.loads(e.read())
api = lambda op, **b: post("/api", op=op, **b)
adm = lambda op, **b: post("/admin-api", op=op, **b)
def check(name, ok, got=""):
    print("PASS" if ok else "FAIL", name, "" if ok else got)
    if not ok: ERRORS.append(name)

async def main():
    srv = subprocess.Popen(["node", str(ROOT / "tools" / "devserver.js"), str(PORT)], stdout=subprocess.PIPE); srv.stdout.readline()
    try:
        P = {n: api("profile.save", name=n, colour=c) for n, c in [("Ann", "#e0525a"), ("Bob", "#38cbbb"), ("Cat", "#a796ff"), ("Dev", "#8fd3ff")]}
        table = api("profile.save", kind="table")
        cred = lambda n: {"pid": P[n]["pid"], "key": P[n]["key"]}
        sees = lambda **c: api("site.get", **c)["announcement"]
        keep = {k: v for k, v in adm("settings").items() if k != "announcement"}
        save = lambda **a: adm("settings.save", announcement=dict({"on": True, "title": "Secret Night"}, **a), **keep)
        # everyone: unchanged, and the audience is never sent to phones
        save()
        check("an older admin page saves for everyone", sees().get("title") == "Secret Night", sees())
        check("audience not sent to phones", not {"to", "pids"} & set(sees()), sees())
        # players with a profile
        save(to="players")
        check("players: guest gets nothing", sees() == {"on": False, "text": ""}, sees())
        check("players: table screen gets nothing", not sees(pid=table["pid"], key=table["key"])["on"])
        check("players: a player gets it", sees(**cred("Cat")).get("title") == "Secret Night")
        # selected players
        save(to="selected", pids=[P["Ann"]["pid"], P["Bob"]["pid"], "nobody", table["pid"]])
        check("selected: only real players kept", adm("settings")["announcement"]["pids"] == [P["Ann"]["pid"], P["Bob"]["pid"]])
        check("selected: chosen player gets it", sees(**cred("Ann")).get("title") == "Secret Night")
        check("selected: other player gets nothing", sees(**cred("Cat")) == {"on": False, "text": ""})
        check("selected: guest gets nothing", sees() == {"on": False, "text": ""})
        check("selected: wrong key gets nothing", sees(pid=P["Ann"]["pid"], key="wrong") == {"on": False, "text": ""})
        check("selected: list not sent to phones", not {"to", "pids"} & set(sees(**cred("Ann"))))
        save(title="Edited")
        check("an older admin page keeps the chosen players", adm("settings")["announcement"]["to"] == "selected" and not sees()["on"] and sees(**cred("Ann"))["title"] == "Edited")
        check("nobody chosen is refused", "at least one player" in save(to="selected", pids=[]).get("error", ""))
        check("unknown choice is refused", "error" in save(to="friends"))
        adm("player.merge", **{"from": P["Bob"]["pid"], "to": P["Dev"]["pid"]})
        check("a merged player's place moves over", sees(**cred("Dev")).get("title") == "Edited", adm("settings"))
        # map links: Apple's new share links (maps.apple) and full Google Maps addresses are kept; look-alikes are refused
        APPLE = "https://maps.apple/p/i8i~Ga1zEvYYsv"
        for u in ["https://maps.apple.com/?q=Pub", "https://www.google.com/maps/place/Pub", "https://maps.app.goo.gl/abc", APPLE]:
            check("map link kept: " + u, save(map=u).get("announcement", {}).get("map") == u)
        for u in ["https://maps.apple.evil.com/p/x", "https://evilmaps.apple/p/x", "http://maps.apple/p/x", "https://www.google.com/search?q=x"]:
            check("map link refused: " + u, "error" in save(map=u))
        save(to="all", location="The Red Lion", map=APPLE)
        async with async_playwright() as p:
            b = await p.chromium.launch()
            def watch(pg):
                pg.on("pageerror", lambda e: ERRORS.append(str(e))); pg.on("console", lambda m: ERRORS.append(m.text) if m.type == "error" else None)
            g0 = await b.new_page(); watch(g0); await g0.goto(BASE + "/?api=/api"); await g0.wait_for_selector(".banner.ann")
            check("Apple share link opens from the banner", await g0.locator(".banner a.al").get_attribute("href") == APPLE)
            ctx = await b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2); ad = await ctx.new_page(); watch(ad)
            await ad.goto(BASE + "/admin.html?api=1"); await ad.click("details.annd summary")
            f = "form[data-f=ann] "
            check("list hidden for everyone", not await ad.is_visible(f + ".annpick"))
            await ad.fill(f + "[name=annTitle]", "Next Pub Night"); await ad.fill(f + "[name=annDate]", "2099-01-05"); await ad.fill(f + "[name=annLoc]", "The Red Lion, Doncaster")
            await ad.select_option(f + "[name=annTo]", "selected"); await ad.check(f + f"[name=annPid][value='{P['Ann']['pid']}']"); await ad.check(f + f"[name=annPid][value='{P['Dev']['pid']}']")
            check("ticks counted", "2 selected" in await ad.inner_text(f + ".anncount"))
            check("typing kept while choosing", await ad.input_value(f + "[name=annTitle]") == "Next Pub Night")
            check("no sideways scroll", await ad.evaluate("document.documentElement.scrollWidth<=innerWidth"))
            await ad.locator("details.annd").screenshot(path=str(SHOTS / "admin-overview.png"))
            await ad.click(f + "[type=submit]"); await ad.wait_for_timeout(400)
            await ad.click("[data-a=menu]"); await ad.click("[data-a=tab][data-t=settings]"); g = "form[data-f=site] "; await ad.wait_for_selector(g + "[name=annTo]", state="attached")
            await ad.wait_for_timeout(300)
            check("Site Settings shows the same choice", await ad.input_value(g + "[name=annTo]") == "selected" and await ad.locator(g + "[name=annPid]:checked").count() == 2)
            await ad.click(g + "summary"); await ad.locator(g + ".card").first.screenshot(path=str(SHOTS / "admin-settings.png"))
            await ad.click(g + "[type=submit]"); await ad.wait_for_timeout(400)
            check("saving Site Settings keeps it", adm("settings")["announcement"]["to"] == "selected" and len(adm("settings")["announcement"]["pids"]) == 2)
            # phones: Ann sees it, signing out removes it, a guest who makes a profile sees a players announcement
            async def phone(name=None):
                c = await b.new_context(viewport={"width": 395, "height": 755}, device_scale_factor=2); pg = await c.new_page(); watch(pg)
                await pg.goto(BASE + "/?api=/api")
                if name:
                    k = "kessel-sabacc-profile"; await pg.evaluate("([k,v])=>localStorage.setItem(k,JSON.stringify(v))", [k, dict(cred(name), name=name, colour="#e0525a", avatar=None)]); await pg.reload()
                await pg.wait_for_timeout(600); return pg
            ann, cat, guest = await phone("Ann"), await phone("Cat"), await phone()
            for n, pg, want in [("chosen", ann, 1), ("not-chosen", cat, 0), ("guest", guest, 0)]:
                check(f"home screen: {n}", await pg.locator(".banner").count() == want); await pg.screenshot(path=str(SHOTS / f"home-{n}.png"))
            await ann.click("[data-a=go-profile]"); await ann.click("[data-a=so-open]"); await ann.click("[data-a=so-out]"); await ann.fill("input[data-so]", "SIGN OUT"); await ann.click("[data-a=so-confirm]"); await ann.wait_for_timeout(500)
            check("gone after signing out", await ann.locator(".banner").count() == 0)
            save(to="players")
            await guest.click("[data-a=go-profile]"); await guest.fill("input[data-pf=name]", "Eve"); await guest.click("[data-a=pf-save]"); await guest.wait_for_timeout(600)
            check("shown as soon as a guest makes a profile", await guest.locator(".banner.ann").count() == 1)
            await b.close()
    finally:
        srv.terminate()
    print("ERRORS", ERRORS)
asyncio.run(main())
