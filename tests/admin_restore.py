"""Admin Restore from Backup against the local dev server: download a backup, remove a player,
then bring them back from the file. Screenshots go to tests/shots/admin/.
Run: python3 tests/admin_restore.py
"""
import asyncio, pathlib, subprocess, json
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "tests" / "shots" / "admin"; SHOTS.mkdir(parents=True, exist_ok=True)
PORT = 8798; BASE = f"http://localhost:{PORT}"
ERRORS = []

async def main():
    srv = subprocess.Popen(["node", str(ROOT / "tools" / "devserver.js"), str(PORT)], stdout=subprocess.PIPE); srv.stdout.readline()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            for n in ["Ann", "Bob"]:
                ctx = await b.new_context(viewport={"width": 395, "height": 755}); pg = await ctx.new_page()
                await pg.goto(BASE + "/?api=/api"); await pg.click("[data-a=go-profile]"); await pg.fill("input[data-pf=name]", n)
                await pg.click("[data-a=pf-save]"); await pg.wait_for_timeout(300); await ctx.close()
            actx = await b.new_context(viewport={"width": 1100, "height": 900}, device_scale_factor=2, accept_downloads=True); ad = await actx.new_page()
            ad.on("console", lambda m: ERRORS.append(m.text) if m.type == "error" else None); ad.on("pageerror", lambda e: ERRORS.append(str(e)))
            await ad.goto(BASE + "/admin.html?api=1"); await ad.wait_for_selector(".stat")
            await ad.click("[data-a=menu]"); await ad.click("[data-a=tab][data-t=data]"); await ad.wait_for_selector(".seg3")
            async with ad.expect_download() as d: await ad.click(".card [data-a=backup]")
            bk = SHOTS / "backup.json"; await (await d.value).save_as(str(bk))
            # remove Bob
            await ad.click("[data-a=cl-set][data-v=remove] >> nth=1"); await ad.click("[data-a=cl-go]")
            await ad.fill(".ov input", "CLEAR"); await ad.click(".ov [data-x=yes]"); await ad.wait_for_timeout(600)
            names = lambda: ad.eval_on_selector_all(".seg3", "els=>els.map(e=>e.getAttribute('aria-label'))")
            print("after remove:", await names())
            # restore preview
            async with ad.expect_file_chooser() as fc: await ad.click("[data-a=rs-pick]")
            await (await fc.value).set_files(str(bk))
            await ad.wait_for_selector("[data-a=rs-go]:not([disabled])")
            await ad.screenshot(path=str(SHOTS / "8-restore-preview.png"), full_page=True)
            print("preview:", (await ad.inner_text(".card:has([data-a=rs-go])"))[:400].replace("\n", " | "))
            await ad.click("[data-a=rs-mode][data-v=all]"); await ad.wait_for_timeout(200)
            await ad.screenshot(path=str(SHOTS / "8b-restore-all.png"), full_page=True)
            await ad.click("[data-a=rs-mode][data-v=missing]")
            await ad.click("[data-a=rs-go]"); await ad.fill(".ov input", "RESTORE")
            async with ad.expect_download() as d2: await ad.click(".ov [data-x=yes]")
            print("safety backup:", (await d2.value).suggested_filename)
            await ad.wait_for_timeout(800); print("flash:", await ad.inner_text(".msg"))
            got = await names(); print("after restore:", got)
            if "Bob" not in got: ERRORS.append("Bob not brought back")
            await b.close()
    finally:
        srv.terminate()
    print("ERRORS", ERRORS)
asyncio.run(main())
