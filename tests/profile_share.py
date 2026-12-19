"""Use on Another Device: phone A gets a device code, phone B enters it and becomes the same player
(same profile id and key); A stays signed in. Run: python3 tests/profile_share.py"""
import asyncio, pathlib, subprocess
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "tests" / "shots" / "share"; SHOTS.mkdir(parents=True, exist_ok=True)
PORT = 8795; BASE = f"http://localhost:{PORT}/?api=/api"; ERRORS = []
async def main():
    srv = subprocess.Popen(["node", str(ROOT / "tools" / "devserver.js"), str(PORT)], stdout=subprocess.PIPE); srv.stdout.readline()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            async def phone(n):
                ctx = await b.new_context(viewport={"width": 395, "height": 755}, device_scale_factor=2); pg = await ctx.new_page()
                pg.on("pageerror", lambda e: ERRORS.append(f"{n}: {e}")); await pg.goto(BASE); return pg
            a = await phone("A"); await a.click("[data-a=go-profile]"); await a.fill("input[data-pf=name]", "A.J."); await a.click("[data-a=pf-save]")
            await a.wait_for_timeout(400); await a.click("[data-a=go-profile]"); await a.click("[data-a=pf-page][data-p=devices]"); await a.wait_for_selector("[data-a=pf-share]")
            await a.click("[data-a=pf-share]"); await a.wait_for_selector(".mcode"); await a.wait_for_timeout(600)
            code = await a.inner_text(".mcode"); el = await a.query_selector(".movebox")
            await el.scroll_into_view_if_needed(); await a.screenshot(path=str(SHOTS / "1-device-code.png"))
            print("code:", code, "qr drawn:", await a.query_selector(".movebox .qr svg") is not None)
            bb = await phone("B"); await bb.click("[data-a=go-profile]"); await bb.wait_for_selector("[data-a=pf-redeem]")
            await bb.locator("[data-a=pf-redeem]").scroll_into_view_if_needed(); await bb.screenshot(path=str(SHOTS / "2-new-device.png"))
            await bb.fill("input[data-mv]", code); await bb.click("[data-a=pf-redeem]"); await bb.wait_for_timeout(600)
            pa = await a.evaluate("window.__ks.net.profile"); pb = await bb.evaluate("window.__ks.net.profile")
            same = pa and pb and pa["pid"] == pb["pid"] and pa["key"] == pb["key"]
            print("same player and key:", same, "| B name:", pb and pb["name"])
            if not same: ERRORS.append("B is not the same player")
            await a.click("[data-a=pf-page][data-p=\"\"]"); await a.click("[data-a=pf-back]"); await a.wait_for_timeout(200); await a.click("[data-a=go-profile]"); await a.wait_for_timeout(600)
            print("A still signed in:", await a.evaluate("!!(window.__ks.net.profile&&window.__ks.net.stats)"))
            if not await a.evaluate("!!window.__ks.net.profile"): ERRORS.append("A signed out")
            await b.close()
    finally:
        srv.terminate()
    print("ERRORS", ERRORS)
asyncio.run(main())
