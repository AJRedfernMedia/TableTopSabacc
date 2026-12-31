"""Coruscant Shift with One Raise on Table Top: the bet, raise included, stops at 3 chips each, and every half fits.
Run: python3 tests/shift_raise.py (ends with ERRORS [])"""
import asyncio, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; SHOTS = ROOT / "tests" / "shots"; SHOTS.mkdir(exist_ok=True); errs = []
def check(ok, what):
    print("PASS" if ok else "FAIL", what)
    if not ok: errs.append(what)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={"width": 395, "height": 755}, device_scale_factor=2)
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto((ROOT / "index.html").as_uri()); await pg.evaluate("localStorage.setItem('sabacc-shift-raise','1')"); await pg.wait_for_timeout(300)
        g = lambda: pg.evaluate("window.__ks.state.game")
        async def tap(i, sel): await pg.click(f'section[data-seat="{i}"] {sel}')
        async def shot(n):
            await pg.wait_for_timeout(150)
            if await pg.evaluate("[...document.querySelectorAll('section>.pane')].some(q=>q.scrollHeight>q.clientHeight+1||q.style.transform)"): errs.append(n + ": does not fit")
            await pg.screenshot(path=str(SHOTS / f"raise-{n}.png"))
        await pg.click("[data-a=play]"); await pg.click("[data-g=shift]"); await pg.click("[data-a=game-ok]"); await shot("1-settings")
        await pg.click("[data-a=sh-names]"); await pg.fill('input[data-name="0"]', "AJ"); await pg.fill('input[data-name="1"]', "Sam"); await tap(0, "[data-a=confirm-names]")
        await tap(0, "[data-a=flip]"); await pg.wait_for_timeout(1900); await tap(1, "[data-a=coin-ok]")
        d = (await g())["dealer"]; o = 1 - d
        await tap(d, "[data-a=dealt]"); await tap(d, "[data-a=sh-dice]"); await pg.wait_for_timeout(950)
        for i in (0, 1): await tap(i, "[data-a=sh-saw]")
        for i in (0, 1): await tap(i, '[data-a=sh-n][data-n="5"]'); await tap(i, "[data-a=sh-keep]")
        async def splash():
            await pg.wait_for_timeout(200)
            while await pg.locator("[data-a=splash-x]").count(): await pg.locator("[data-a=splash-x]").first.click()
        await splash(); await tap(o, "[data-a=sh-stay]"); await tap(d, "[aria-label='Raise by more']"); await shot("2-raise")
        check(await pg.is_disabled(f'section[data-seat="{d}"] [aria-label="Raise by more"]'), "a bet of 1 can only go up by 2")
        await tap(d, "[data-a=sh-raise]"); s = await g(); check(s["bet"] == 3 and s["ps"][d]["put"] == 3, "the raise takes the bet to 3 chips"); await shot("3-answer")
        await tap(o, "[data-a=sh-stay]"); s = await g(); check(s["phase"] == "bet2" and s["ps"][o]["chips"] == s["ps"][d]["chips"] == 6, "both have put in 3"); await splash()
        for _ in range(2): await tap(o, "[aria-label='Bet more']")
        await tap(o, "[data-a=sh-stay]"); await shot("4-no-raise")
        check(not await pg.locator("[data-a=sh-raise]").count() and "can’t be raised" in await pg.inner_text(f'section[data-seat="{d}"]'), "a bet of 3 can’t be raised")
        await b.close()
    print("ERRORS", errs)
asyncio.run(main())
