"""Draws the app icons (icons/*.png) from src/app-icon.svg, for the Home Screen web app.
Run after changing the artwork:  python3 tools/icons.py   (needs Playwright with Chromium)"""
import asyncio, pathlib
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SIZES = {"apple-touch-icon.png": 180, "icon-192.png": 192, "icon-512.png": 512, "favicon-32.png": 32}


async def main():
    svg = (ROOT / "src" / "app-icon.svg").read_text()
    (ROOT / "icons").mkdir(exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for name, n in SIZES.items():
            pg = await b.new_page(viewport={"width": n, "height": n})
            await pg.set_content('<body style="margin:0">' + svg.replace("<svg ", f'<svg width="{n}" height="{n}" ', 1) + "</body>")
            await pg.screenshot(path=str(ROOT / "icons" / name), omit_background=False)
            await pg.close()
        await b.close()
    print("icons:", ", ".join(SIZES))

asyncio.run(main())
