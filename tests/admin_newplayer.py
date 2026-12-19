"""Admin New Player (v0.2.73): create a profile for someone, hand it over with a
invite code, and check a device that already has a profile is asked first.
Run: python3 tests/admin_newplayer.py   (ends with ERRORS [])
"""
import asyncio, pathlib, subprocess
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "tests" / "shots" / "admin"; SHOTS.mkdir(parents=True, exist_ok=True)
PORT = 8797; BASE = f"http://localhost:{PORT}"
ERRORS = []

def check(ok, what):
    print(("PASS " if ok else "FAIL ") + what)
    if not ok: ERRORS.append(what)

async def main():
    srv = subprocess.Popen(["node", str(ROOT / "tools" / "devserver.js"), str(PORT)], stdout=subprocess.PIPE); srv.stdout.readline()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            async def page(i, **kw):
                ctx = await b.new_context(viewport={"width": 395, "height": 755}, **kw); pg = await ctx.new_page()
                pg.on("console", lambda m: ERRORS.append(f"{i}: {m.text}") if m.type == "error" and "Failed to load resource" not in m.text else None)
                pg.on("pageerror", lambda e: ERRORS.append(f"{i}: {e}"))
                return pg
            # an existing player on their phone
            ann = await page("ann")
            await ann.goto(BASE + "/?api=/api"); await ann.click("[data-a=go-profile]"); await ann.fill("input[data-pf=name]", "Ann")
            await ann.click("[data-a=pf-save]"); await ann.wait_for_timeout(300)
            # admin makes "Sam R"
            ad = await page("admin", device_scale_factor=2)
            await ad.goto(BASE + "/admin.html?api=1"); await ad.wait_for_selector(".stat")
            await ad.click("[data-a=menu]"); await ad.click("[data-a=tab][data-t=players]"); await ad.wait_for_selector("[data-a=p-new]")
            await ad.click("[data-a=p-new]"); await ad.fill("form[data-f=newp] input[name=name]", "Sam R")
            await ad.click("[data-a=np-col] >> nth=4"); await ad.screenshot(path=str(SHOTS / "np-1-form.png"), full_page=True)
            await ad.click("form[data-f=newp] [type=submit]"); await ad.wait_for_selector(".mcode")
            code = await ad.inner_text(".mcode"); txt = await ad.inner_text(".movecard")
            await ad.screenshot(path=str(SHOTS / "np-2-code.png"), full_page=True)
            check("Invite Code for Sam R" in txt and "until" in txt, "invite code shown, lasting days: " + code)
            check(await ad.locator("[data-a=p-share]").count() == 1 and await ad.locator("[data-a=p-cancel]").count() == 1, "share and cancel buttons")
            # tap away and back: the invite can be viewed again
            await ad.click("[data-a=pick-player] >> nth=0"); await ad.wait_for_timeout(300)
            await ad.click("[data-a=pick-player] >> nth=1"); await ad.wait_for_selector("[data-a=p-view]")
            check(await ad.locator("[data-a=p-code]").count() == 1 and await ad.locator(".acts [data-a=p-cancel]").count() == 1, "View Code, Cancel Code and Get a New Invite Code while active")
            check("Table Top Sabacc v" in await ad.inner_text(".verline"), "version shown in admin")
            await ad.screenshot(path=str(SHOTS / "np-2b-active.png"), full_page=True)
            await ad.click("[data-a=p-view]"); await ad.wait_for_selector(".mcode")
            check(await ad.inner_text(".mcode") == code, "View Code shows the same code")
            rows = await ad.inner_text("table")
            check("Not set up yet" in rows, "list marks Sam R as not set up")
            # the same name again is refused
            await ad.click("[data-a=p-new]"); await ad.fill("form[data-f=newp] input[name=name]", "ann")
            await ad.click("form[data-f=newp] [type=submit]"); await ad.wait_for_timeout(400)
            check(await ad.locator("form[data-f=newp]").count() == 1, "taken name refused")
            await ad.click("[data-a=np-x]")
            # Ann opens the link by mistake: asked first, Cancel keeps Ann
            raw = code.replace("-", "")
            await ann.goto(BASE + f"/?api=/api&move={raw}"); await ann.wait_for_timeout(500)
            await ann.click("[data-a=pf-redeem]"); await ann.wait_for_selector(".ov")
            check("Switch This Device?" in await ann.inner_text(".ov"), "device with a profile is asked first")
            await ann.screenshot(path=str(SHOTS / "np-3-switch.png"))
            await ann.click("[data-a=swap-x]"); await ann.wait_for_timeout(300)
            prof = await ann.evaluate("window.__ks.net.profile")
            check(prof and prof["name"] == "Ann", "cancel keeps Ann on this device")
            # Sam's new phone uses the link: no question, becomes Sam R
            sam = await page("sam")
            await sam.goto(BASE + f"/?api=/api&move={raw}"); await sam.wait_for_timeout(500)
            await sam.click("[data-a=pf-redeem]"); await sam.wait_for_timeout(600)
            prof = await sam.evaluate("window.__ks.net.profile")
            check(prof and prof["name"] == "Sam R" and prof["colour"] == "#8fd3ff", "new phone becomes Sam R")
            # used once: the same code no longer works
            other = await page("other")
            await other.goto(BASE + f"/?api=/api&move={raw}"); await other.wait_for_timeout(500)
            await other.click("[data-a=pf-redeem]"); await other.wait_for_timeout(600)
            check(not await other.evaluate("window.__ks.net.profile"), "code works once only")
            # admin now shows Sam R as set up, with move/device codes
            await ad.click("[data-a=menu]"); await ad.click("[data-a=tab][data-t=players]"); await ad.wait_for_selector("[data-a=pick-player]")
            await ad.wait_for_timeout(400); tt = await ad.inner_text("table"); print(tt)
            check("Not set up yet" not in tt, "Sam R set up after hand-over")
            # cancel: a fresh invite code for a new player can be cancelled
            await ad.click("[data-a=p-new]"); await ad.fill("form[data-f=newp] input[name=name]", "Tom")
            await ad.click("form[data-f=newp] [type=submit]"); await ad.wait_for_selector(".mcode")
            raw2 = (await ad.inner_text(".mcode")).replace("-", "")
            await ad.click("[data-a=p-cancel]"); await ad.click(".ov [data-x=yes]"); await ad.wait_for_timeout(500)
            check(await ad.locator(".mcode").count() == 0, "code card gone after cancel")
            check(await ad.locator("[data-a=p-view]").count() == 0 and await ad.locator("[data-a=p-code]").count() == 1, "after cancel only Get a New Invite Code")
            tom = await page("tom")
            await tom.goto(BASE + f"/?api=/api&move={raw2}"); await tom.wait_for_timeout(500)
            await tom.click("[data-a=pf-redeem]"); await tom.wait_for_timeout(600)
            check(not await tom.evaluate("window.__ks.net.profile"), "cancelled code refused")
            await ad.screenshot(path=str(SHOTS / "np-4-cancelled.png"), full_page=True)
            await b.close()
    finally:
        srv.terminate()
    print("ERRORS", ERRORS)

asyncio.run(main())
