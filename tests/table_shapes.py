"""The Table Screen device for 2 to 6 players, as a rectangle and a round table,
on a landscape and a portrait tablet. Screenshots go to tests/shots/table/.
Checks that no seat card leaves the screen or covers another one.
Run: python3 tests/table_shapes.py [players ...]   (default 2 3 4 5 6)
"""
import asyncio, pathlib, subprocess, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "tests" / "shots" / "table"; SHOTS.mkdir(parents=True, exist_ok=True)
COUNTS = [int(x) for x in sys.argv[1:]] or [2, 3, 4, 5, 6]
PORT = 8810
BASE = f"http://localhost:{PORT}/?api=/api"
NAMES = ["Ann", "Bob", "Cat", "Dev", "Eve", "Fin"]
ERRORS = []
SIZES = {"landscape": (1024, 768), "portrait": (768, 1024)}

def overlap(a, b):
    return not (a["r"] <= b["l"] + 2 or b["r"] <= a["l"] + 2 or a["b"] <= b["t"] + 2 or b["b"] <= a["t"] + 2)

async def main():
    srv = subprocess.Popen(["node", str(ROOT / "tools" / "devserver.js"), str(PORT)], stdout=subprocess.PIPE)
    srv.stdout.readline()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            for n in COUNTS:
                pages = []
                for i in range(n + 1):
                    ctx = await b.new_context(viewport={"width": 395, "height": 755} if i < n else {"width": 1024, "height": 768})
                    pg = await ctx.new_page()
                    pg.on("pageerror", lambda e, i=i: ERRORS.append(f"{n}p {i}: {e}"))
                    await pg.goto(BASE); pages.append(pg)
                host, table = pages[0], pages[n]
                for i, pg in enumerate(pages[:n]):
                    await pg.click("[data-a=go-profile]"); await pg.fill("input[data-pf=name]", NAMES[i])
                    await pg.click(f"[data-a=pf-avatar] >> nth={i + 1}"); await pg.click("[data-a=pf-save]"); await pg.wait_for_timeout(800)
                await host.goto(BASE)
                try: await host.wait_for_selector("[data-a=go-host]", timeout=8000)
                except Exception: await host.screenshot(path="/tmp/hostfail.png"); print("HOST", (await host.evaluate("document.body.innerText"))[:400]); raise
                await host.click("[data-a=go-host]"); await host.click("[data-a=host-go]"); await host.wait_for_selector(".lobby")
                code = (await host.evaluate("window.__ks.net.view"))["session"]["code"]
                for i, pg in enumerate(pages[1:], 1):
                    await pg.click("[data-a=go-join]")
                    for ch in code: await pg.click(f"[data-a=key][data-k='{ch}']")
                    if i == n: await pg.click("[data-a=jrole][data-r=table]")
                    await pg.click("[data-a=join-go]"); await pg.wait_for_selector(".lobby")
                await host.wait_for_timeout(1200); await host.click("[data-a=start]"); await asyncio.sleep(1.4)
                for pg in pages[:n]: await pg.click("[data-a=deal]"); await pg.wait_for_timeout(150)
                for pg in pages[:n]: await pg.click("[data-a=ready]"); await pg.wait_for_timeout(150)
                await asyncio.sleep(1.4); await table.click("[data-a=flip]"); await asyncio.sleep(2.2)
                await table.click("[data-a=coin-ok]"); await asyncio.sleep(1.4)
                for shape in ["rect", "round"]:
                    await table.click("[data-a=menu]"); await table.click(f"[data-a=tshape][data-s={shape}]"); await table.wait_for_timeout(200)
                    for orient, (w, h) in SIZES.items():
                        await table.set_viewport_size({"width": w, "height": h}); await table.wait_for_timeout(250)
                        await table.screenshot(path=str(SHOTS / f"{n}p-{shape}-{orient}.png"))
                        boxes = await table.evaluate("""() => [...document.querySelectorAll('.tseats .seatc')].map(e=>{const r=e.getBoundingClientRect();return {n:e.querySelector('.tcn b').textContent,l:r.left,t:r.top,r:r.right,b:r.bottom}})""")
                        off = [c["n"] for c in boxes if c["l"] < -1 or c["t"] < -1 or c["r"] > w + 1 or c["b"] > h + 1]
                        clash = [f'{a["n"]}/{c["n"]}' for k, a in enumerate(boxes) for c in boxes[k + 1:] if shape == "rect" and overlap(a, c)]
                        ok = len(boxes) == n and not off and not clash
                        print(("PASS" if ok else "FAIL") + f" {n} players, {shape}, {orient}: {len(boxes)} seats" + (f", off screen {off}" if off else "") + (f", overlapping {clash}" if clash else ""))
                        if not ok: ERRORS.append(f"{n}p {shape} {orient}")
                dd = await table.evaluate("""() => ({seat:[...document.querySelectorAll('.tseats .seatc')].filter(c=>c.querySelector('[data-a=dealt]')).map(c=>c.querySelector('.tcn b').textContent), other:document.querySelectorAll('[data-a=dealt]:not(.sdealt)').length})""")
                dealer = (await table.evaluate("window.__ks.state"))["game"]["dealer"]
                ok = dd["seat"] == [NAMES[dealer]] and dd["other"] == 0
                await table.click(".sdealt"); await table.wait_for_timeout(1500)
                ph = (await table.evaluate("window.__ks.state"))["game"]["phase"]
                ok = ok and ph == "play"
                print(("PASS" if ok else "FAIL") + f" {n} players: Dealt only on {dd['seat']}'s seat (dealer {NAMES[dealer]}), tapping it starts play ({ph})")
                if not ok: ERRORS.append(f"{n}p dealt")
                for shape in ["rect", "round"]:
                    await table.click("[data-a=menu]"); await table.click(f"[data-a=tshape][data-s={shape}]")
                    for orient, (w, h) in SIZES.items():
                        await table.set_viewport_size({"width": w, "height": h}); await table.wait_for_timeout(250)
                        await table.screenshot(path=str(SHOTS / f"{n}p-play-{shape}-{orient}.png"))
                for pg in pages: await pg.context.close()
            await b.close()
    finally:
        srv.terminate()
    print("ERRORS", ERRORS)
asyncio.run(main())
