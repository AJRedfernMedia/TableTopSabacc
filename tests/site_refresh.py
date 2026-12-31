"""An open Datapad picks up the admin's new game settings without a reload. The Home Screen web app has no reload button."""
import asyncio, json, pathlib, subprocess, urllib.request
from playwright.async_api import async_playwright
ROOT = str(pathlib.Path(__file__).resolve().parents[1]); PORT = 8793; HOST = f"http://localhost:{PORT}"
def admin(**b):
    return json.load(urllib.request.urlopen(urllib.request.Request(HOST + "/admin-api", json.dumps(b).encode(), {"content-type": "application/json"})))
VALS = "(d=>({tt:[d.settings.buyIn,d.shift.buyIn,d.redlion.buyIn,d.spike.buyIn],on:[d.on.shift.buyIn,d.on.redlion.buyIn,d.on.spike.buyIn],raise:['shiftRaise','lionRaise','spikeRaise'].map(k=>!!__ks.net.site.play[k])}))(__ks.draft)"
# the web app leaves and comes back: the page is hidden, then shown again, and is never loaded again
HIDE = "h=>{Object.defineProperty(document,'hidden',{value:h,configurable:true});Object.defineProperty(document,'visibilityState',{value:h?'hidden':'visible',configurable:true});document.dispatchEvent(new Event('visibilitychange'))}"
async def main():
    srv = subprocess.Popen(["node", ROOT + "/tools/devserver.js", str(PORT)], stdout=subprocess.PIPE); srv.stdout.readline(); errs = []
    base = admin(op="settings"); on = {"on": True}
    def save(buy, raise_=False):
        g = json.loads(json.dumps(base["gameDefaults"]))
        for k in g: g[k].update(buyIn=buy, startCredits=buy * 4)
        admin(op="settings.save", announcement={}, online=on, defaults=dict(base["defaults"], buyIn=buy, startCredits=buy * 4), gameDefaults=g, play={k: raise_ for k in ("shiftRaise", "lionRaise", "spikeRaise")})
    def want(buy, r): return {"tt": [buy] * 4, "on": [buy] * 3, "raise": [r] * 3}
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); ctx = await b.new_context(viewport={"width": 393, "height": 852}, is_mobile=True, has_touch=True)
            await ctx.add_init_script("Object.defineProperty(navigator,'standalone',{value:true})")
            pg = await ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e))); loads = []
            pg.on("domcontentloaded", lambda _: loads.append(1))
            async def check(name, w):
                await pg.wait_for_timeout(500); got = await pg.evaluate(VALS); print("ok " if got == w else "BAD", name, got)
                if got != w: errs.append(name)
            async def back(): await pg.evaluate(HIDE, True); await pg.wait_for_timeout(1600); await pg.evaluate(HIDE, False)
            async def tap(a): await pg.locator(f"{a}:visible").first.click(); await pg.wait_for_timeout(150)
            save(100); await pg.goto(HOST + "/?api=/api"); await pg.wait_for_function("__ks.net.site"); await check("opens", want(100, False))
            save(200, True); await back(); await check("comes back to the front", want(200, True))
            await pg.wait_for_timeout(1600); save(250); await tap("[data-a=play]"); await check("setup opens", want(250, False))
            # each game's own setup screen fetches them, and shows them
            for i, k in enumerate(["shift", "redlion", "spike"]):
                await pg.wait_for_timeout(1600); buy = 300 + 100 * i; save(buy, i % 2 == 0)
                await tap(f"[data-g={k}]"); await tap("[data-a=game-ok]"); await check(f"{k} setup", want(buy, i % 2 == 0))
                t = await pg.inner_text("#app")
                if f"{buy} buy-in" not in t: errs.append(f"{k} screen does not show {buy}")
                await tap("[data-a=play]")
            # changes made on this phone stay while the game is being set up
            await tap("[data-g=shift]"); await tap("[data-a=game-ok]"); await tap("[data-a=sh-set][data-k=betting][data-v=false]")
            save(600); await back(); await pg.wait_for_timeout(500)
            g = await pg.evaluate("[__ks.draft.shift.betting,__ks.draft.shift.buyIn,__ks.draft.redlion.buyIn]"); print("own change kept", g)
            if g != [False, 500, 600]: errs.append(f"own change {g}")
            # no redraw while a name is being typed
            await tap("[data-a=sh-names]"); await pg.wait_for_timeout(1700)
            i = pg.locator("input[data-name]:visible").first; await i.click(); await i.fill("Cam"); save(650); await back(); await pg.wait_for_timeout(500)
            if not await pg.evaluate("document.activeElement.matches('input')&&document.activeElement.value==='Cam'"): errs.append("typing was interrupted")
            for n, v in enumerate(["Cam", "Dee"]):
                x = pg.locator(f"input[data-name='{n}']:visible")
                if await x.count(): await x.first.fill(v)
            await tap("[data-a=confirm-names]"); s0 = await pg.evaluate("JSON.stringify(__ks.state.settings)"); print("started with", s0)
            if json.loads(s0)["betting"] is not False or json.loads(s0)["buyIn"] != 500: errs.append("the game did not start with the settings shown")
            # a game that has started never changes
            save(700, True); await back(); await pg.wait_for_timeout(500)
            if await pg.evaluate("JSON.stringify(__ks.state.settings)") != s0: errs.append("a started game changed")
            await check("next game", want(700, True))
            # without a signal it still works from the last values, and catches up when the signal returns
            await ctx.set_offline(True); save(800); await back(); await check("no signal", want(700, True))
            await ctx.set_offline(False); await check("signal returns", want(800, False))
            # Host: the same for every game
            await pg.evaluate("__ks.state&&0"); await pg.locator("[data-a=menu]:visible").first.click(); await tap("[data-a=title]")
            await tap("[data-a=go-profile]"); await pg.fill("input[data-pf=name]", "Ann"); await tap("[data-a=pf-save]"); await pg.wait_for_timeout(500)
            if await pg.locator("[data-a=go-host]:visible").count() == 0: await tap("[data-a=pf-back]")
            await tap("[data-a=go-host]")
            for i, k in enumerate(["kessel", "shift", "redlion", "spike"]):
                await pg.wait_for_timeout(1600); buy = 900 + 50 * i; save(buy)
                await tap(f"[data-g={k}]"); await tap("[data-a=game-ok]"); await check(f"host {k}", want(buy, False))
                t = await pg.inner_text("#app")
                if f"{buy:,} buy-in" not in t.lower(): errs.append(f"host {k} screen does not show {buy}: {t[:300]}")
                if k == "kessel": await pg.screenshot(path=ROOT + "/tests/shots/site-refresh-host.png")
                await tap("[data-a=ho-back]")
            if len(loads) != 1: errs.append("the page was loaded again")
            await b.close()
    finally: srv.kill()
    print("ERRORS", errs)
asyncio.run(main())
