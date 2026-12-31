"""The new version notice: home banner, in-game reload prompt, and the reload-now case.
Run: python3 tests/update_notice.py   (ends with ERRORS [])"""
import asyncio, pathlib, re
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "tests" / "shots"; SHOTS.mkdir(exist_ok=True)
PAGE = (ROOT / "index.html").read_text()
CUR = re.search(r"const VERSION='([0-9.]+)', KEY=", PAGE).group(1)
URL = "https://example.github.io/TableTopSabacc-Preview/"
def bumped(compat):
    v = CUR.split("."); v[-1] = str(int(v[-1]) + 1); nv = ".".join(v)
    return nv, PAGE.replace(f"const VERSION='{CUR}', KEY=", f"const VERSION='{nv}', KEY=").replace("const COMPAT=1;", f"const COMPAT={compat};")
async def run(p, compat, errs):
    b = await p.chromium.launch(); pg = await b.new_page(viewport={"width": 395, "height": 755}, device_scale_factor=2)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    nv, newer = bumped(compat)
    async def handle(route):
        u = route.request.url
        if "?u=" in u: await route.fulfill(body=newer, content_type="text/html")
        elif u.rstrip("/").endswith("TableTopSabacc-Preview") or u.endswith("/index.html"): await route.fulfill(body=PAGE, content_type="text/html")
        else: await route.abort()
    await pg.route("**/*", lambda r: r.abort())
    await pg.route("https://example.github.io/**", handle)
    await pg.goto(URL); await pg.wait_for_timeout(5500)
    if compat == 1:
        if not await pg.locator(".updbar").count(): errs.append("no home banner")
        await pg.screenshot(path=str(SHOTS / "upd-home.png"))
        await pg.click("[data-a=play]"); await pg.click("[data-a=game-ok]"); await pg.wait_for_timeout(500)
        if not await pg.locator(".updpop [data-a=upd-later]").count(): errs.append("no in-game prompt with Later")
        await pg.screenshot(path=str(SHOTS / "upd-game.png"))
        await pg.click(".updpop [data-a=upd-later]"); await pg.wait_for_timeout(200)
        if await pg.locator(".updpop").count(): errs.append("Later did not hide the prompt")
    else:
        await pg.click("[data-a=play]"); await pg.click("[data-a=game-ok]"); await pg.wait_for_timeout(500)
        if not await pg.locator(".updpop [data-a=update]").count() or await pg.locator(".updpop [data-a=upd-later]").count(): errs.append("must-reload prompt wrong")
        await pg.screenshot(path=str(SHOTS / "upd-game-must.png"))
    await b.close()
async def main():
    errs = []
    async with async_playwright() as p:
        await run(p, 1, errs); await run(p, 2, errs)
    print("ERRORS", errs)
asyncio.run(main())
