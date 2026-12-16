"""Sign Out Of This Device: the pop-up, Move to a New Device (move code signs this device out once used),
and Sign Out after typing SIGN OUT. Run: python3 tests/profile_signout.py"""
import asyncio, pathlib, subprocess
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "tests" / "shots" / "signout"; SHOTS.mkdir(parents=True, exist_ok=True)
PORT = 8790; BASE = f"http://localhost:{PORT}/?api=/api"; ERRORS = []
async def main():
    srv = subprocess.Popen(["node", str(ROOT / "tools" / "devserver.js"), str(PORT)], stdout=subprocess.PIPE); srv.stdout.readline()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            async def phone(n):
                ctx = await b.new_context(viewport={"width": 395, "height": 755}, device_scale_factor=2); pg = await ctx.new_page()
                pg.on("pageerror", lambda e: ERRORS.append(f"{n}: {e}")); await pg.goto(BASE); return pg
            async def signup(pg, name):
                await pg.click("[data-a=go-profile]"); await pg.fill("input[data-pf=name]", name); await pg.click("[data-a=pf-save]"); await pg.wait_for_timeout(400)
                await pg.click("[data-a=go-profile]"); await pg.wait_for_selector("[data-a=so-open]")
            a = await phone("A"); await signup(a, "Sam")
            await a.locator("[data-a=so-open]").scroll_into_view_if_needed(); await a.screenshot(path=str(SHOTS / "1-button.png"))
            await a.click("[data-a=so-open]"); await a.wait_for_selector("[data-a=so-move]"); await a.screenshot(path=str(SHOTS / "2-popup.png"))
            await a.click("[data-a=so-move]"); await a.wait_for_selector(".sheet .qr svg"); await a.screenshot(path=str(SHOTS / "3-move.png"))
            code = (await a.inner_text(".sheet .mcode")).strip(); pid = await a.evaluate("window.__ks.net.profile.pid")
            await a.click("[data-a=so-close]")
            nb = await phone("B"); await nb.click("[data-a=go-profile]"); await nb.fill("input[data-mv]", code); await nb.click("[data-a=pf-redeem]"); await nb.wait_for_timeout(600)
            pb = await nb.evaluate("window.__ks.net.profile"); print("new device is the same player:", pb and pb["pid"] == pid)
            if not (pb and pb["pid"] == pid): ERRORS.append("move failed")
            await a.click("[data-a=pf-back]"); await a.wait_for_timeout(200); await a.click("[data-a=go-profile]"); await a.wait_for_timeout(900)
            print("old device signed out after the move:", await a.evaluate("!window.__ks.net.profile"))
            if not await a.evaluate("!window.__ks.net.profile"): ERRORS.append("old device still signed in")
            c = await phone("C"); await signup(c, "Jo")
            await c.click("[data-a=so-open]"); await c.click("[data-a=so-out]"); await c.wait_for_selector("input[data-so]")
            await c.fill("input[data-so]", "sign"); await c.click("[data-a=so-confirm]"); await c.wait_for_timeout(300)
            print("wrong text keeps you signed in:", await c.evaluate("!!window.__ks.net.profile"))
            await c.fill("input[data-so]", "SIGN OUT"); await c.screenshot(path=str(SHOTS / "4-signout.png"))
            await c.click("[data-a=so-confirm]"); await c.wait_for_timeout(400)
            out = await c.evaluate("!window.__ks.net.profile&&!localStorage.getItem('ks-profile')"); print("signed out:", await c.evaluate("!window.__ks.net.profile"))
            if not await c.evaluate("!window.__ks.net.profile"): ERRORS.append("sign out failed")
            await c.reload(); await c.wait_for_timeout(500); print("still signed out after reload:", await c.evaluate("!window.__ks.net.profile"))
            if not await c.evaluate("!window.__ks.net.profile"): ERRORS.append("profile came back after reload")
            await b.close()
    finally:
        srv.terminate()
    print("ERRORS", ERRORS)
asyncio.run(main())
