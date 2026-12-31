"""Red Lion Shift betting on Table Top: the settings, a bet, One Raise, folding, no credits left to bet, and Betting Off. Every half fits.
Run: python3 tests/redlion_bet.py [395x755] (ends with ERRORS [])"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; SHOTS = ROOT / "tests" / "shots"; SHOTS.mkdir(exist_ok=True); errs = []
W, H = (int(x) for x in (sys.argv[1] if len(sys.argv) > 1 else "395x755").split("x"))
def check(ok, what):
    print("PASS" if ok else "FAIL", what)
    if not ok: errs.append(what)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        async def night(raise_, prep=()):
            pg = await (await b.new_context(viewport={"width": W, "height": H}, device_scale_factor=2)).new_page(); pg.set_default_timeout(6000)
            pg.on("pageerror", lambda e: errs.append(str(e))); await pg.goto((ROOT / "index.html").as_uri())
            if raise_: await pg.evaluate("localStorage.setItem('sabacc-shift-raise-lion','1')")
            await pg.click("[data-a=play]"); await pg.click("[data-g=redlion]"); await pg.click("[data-a=game-ok]")
            for s in prep: await pg.click(s)
            text = await pg.inner_text(".pane.choose"); await pg.click("[data-a=sh-names]")
            for i, n in enumerate(("AJ", "Christopher Long")): await pg.fill(f'input[data-name="{i}"]', n)
            await pg.click('[data-a=confirm-names]'); await pg.click("[data-a=flip] >> nth=0"); await pg.wait_for_timeout(1900); await pg.click("[data-a=coin-ok] >> nth=0")
            return pg, text
        g = lambda pg: pg.evaluate("window.__ks.state.game")
        async def tap(pg, i, sel): await pg.click(f'section[data-seat="{i}"] {sel}')
        async def shot(pg, n):
            await pg.wait_for_timeout(150)
            if await pg.evaluate("[...document.querySelectorAll('section>.pane')].some(q=>q.scrollHeight>q.clientHeight+1||q.style.transform)"): errs.append(n + ": does not fit")
            await pg.screenshot(path=str(SHOTS / f"rlbet-{n}.png"))
        async def draw1(pg):
            d = (await g(pg))["dealer"]; o = 1 - d
            await tap(pg, d, "[data-a=dealt]"); await tap(pg, d, "[data-a=sh-dice]"); await pg.wait_for_timeout(950)
            for i in (0, 1): await tap(pg, i, "[data-a=rl-aimed]")
            for i in (o, d): await tap(pg, i, "[data-a=rl-move][data-m=stay]")
            return o, d
        pg, text = await night(True); check("One Raise" in text and "Bet up to 50 credits" in text, "settings show the bet and the raise rule")
        o, d = await draw1(pg); await shot(pg, "1-bet"); await tap(pg, o, "[data-a=rl-bet]"); await shot(pg, "2-raise")
        await tap(pg, d, "[data-a=rl-raise]"); s = await g(pg); check(s["bet"] == 50 and s["pot"] == 275, "raised to 50"); await shot(pg, "3-answer")
        await tap(pg, o, "[data-a=rl-bet]"); s = await g(pg); check(s["phase"] == "spike" and s["pot"] == 300, "raise matched, then the Spike dice"); await tap(pg, d, "[data-a=rl-spike]"); await pg.wait_for_timeout(950)
        hit = len(set((await g(pg))["spike"])) == 1
        for i in ((o, d) if hit else (d,)): await tap(pg, i, "[data-a=rl-go]")
        for i in (o, d): await tap(pg, i, "[data-a=rl-move][data-m=stay]")
        await tap(pg, o, "[aria-label='Bet more']"); await tap(pg, o, "[data-a=rl-bet]"); await shot(pg, "4-most"); check(not await pg.locator("[data-a=rl-raise]").count(), "a bet of 50 can’t be raised")
        await tap(pg, d, "[data-a=sh-fold]"); await pg.wait_for_timeout(200); await shot(pg, "5-fold")
        while await pg.locator("[data-a=splash-x]").count(): await pg.locator("[data-a=splash-x]").first.click()
        await shot(pg, "6-result"); check(await pg.evaluate("window.__ks.state.players.map(p=>p.credits).sort((a,b)=>a-b).join()") == "850,1150", "the last player in takes the pot")
        pg, text = await night(False, ("[data-a=sh-set][data-k=betting][data-v=false]",)); check("No bets or folding" in text, "Betting Off is explained"); await draw1(pg); check((await g(pg))["phase"] == "spike", "Betting Off goes straight to the dice")
        pg, text = await night(False); await pg.evaluate("window.__ks.state.players[1].credits=20"); o, d = await draw1(pg); s = await g(pg)
        check(s["phase"] == "spike" and s["noBet"], "no bet when someone has under 25 credits"); await shot(pg, "7-no-bet")
        await b.close()
    print("ERRORS", errs)
asyncio.run(main())
