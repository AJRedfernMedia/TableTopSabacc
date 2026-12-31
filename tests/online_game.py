"""Plays an online game with several phones against the local dev server
(tools/devserver.js, in-memory) and saves screenshots to tests/shots/online/.
Run: python3 tests/online_game.py [players]   (2 to 6, default 3)
"""
import os, asyncio, json, pathlib, subprocess, sys, time, urllib.request
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "tests" / "shots" / "online"; SHOTS.mkdir(parents=True, exist_ok=True)
N = int(sys.argv[1]) if len(sys.argv) > 1 else 3
PORT = 8790 + N
BASE = f"http://localhost:{PORT}/?api=/api"
NAMES = ["Ann", "Bob", "Cat", "Dev", "Eve", "Fin"]
ERRORS = []

def seen(sid, pid, ago):
    req = urllib.request.Request(f"http://localhost:{PORT}/__seen", data=json.dumps({"sid": sid, "pid": pid, "ago": ago}).encode(), method="POST")
    urllib.request.urlopen(req).read()

async def shot(pg, name): await pg.screenshot(path=str(SHOTS / f"{N}p-{name}.png"))
async def state(pg): return await pg.evaluate("window.__ks.state")
async def netv(pg): return await pg.evaluate("window.__ks.net.view")
async def settle(pages, ms=1400): await asyncio.sleep(ms / 1000)

async def main():
    srv = subprocess.Popen(["node", str(ROOT / "tools" / "devserver.js"), str(PORT)], stdout=subprocess.PIPE)
    srv.stdout.readline()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            pages = []
            for i in range(N + 1):  # N phones plus one table screen
                ctx = await b.new_context(viewport={"width": 395, "height": 755} if i < N else {"width": 1024, "height": 768}, device_scale_factor=2)
                if i == N and os.environ.get("SHAPE"): await ctx.add_init_script(f"localStorage.setItem('kessel-sabacc-tshape','{os.environ['SHAPE']}')")
                pg = await ctx.new_page()
                pg.on("console", lambda m, i=i: ERRORS.append(f"{i}: {m.text}") if m.type == "error" else None)
                pg.on("pageerror", lambda e, i=i: ERRORS.append(f"{i}: {e}"))
                await pg.goto(BASE); pages.append(pg)
            host, table = pages[0], pages[N]
            # profiles
            for i, pg in enumerate(pages):
                if i == N: continue  # the table screen needs no profile
                await pg.click("[data-a=go-profile]")
                await pg.fill("input[data-pf=name]", NAMES[i] if i < N else "Table")
                await pg.click(f"[data-a=pf-avatar] >> nth={i + 1}")
                if i == 0: await shot(pg, "1-profile")
                await pg.click("[data-a=pf-save]"); await pg.wait_for_timeout(300)
            # host creates
            await host.click("[data-a=go-host]"); await host.click("[data-a=game-ok]"); await shot(host, "2-host")
            await host.click("[data-a=host-go]"); await host.wait_for_selector(".lobby")
            code = (await netv(host))["session"]["code"]; sid = (await netv(host))["session"]["id"]
            print("code", code)
            # others join via keypad
            for i, pg in enumerate(pages[1:], 1):
                await pg.click("[data-a=go-join]")
                for ch in code: await pg.click(f"[data-a=key][data-k='{ch}']")
                if i == N: await pg.click("[data-a=jrole][data-r=table]")
                if i == 1 and N > 2:  # swap to a table screen and back again in the lobby
                    await pg.click("[data-a=join-go]"); await pg.wait_for_selector(".lobby")
                    await pg.click("[data-a=lrole][data-r=table]"); await pg.wait_for_timeout(500)
                    print("switched to table:", (await netv(pg))["me"]["role"], "profile kept:", (await pg.evaluate("window.__ks.net.profile.name")))
                    await pg.click("[data-a=lrole][data-r=player]"); await pg.wait_for_timeout(500)
                    print("switched back:", (await netv(pg))["me"]["role"]); continue
                if i == 1: await shot(pg, "3-join")
                await pg.click("[data-a=join-go]"); await pg.wait_for_selector(".lobby")
            await settle(pages); await host.wait_for_timeout(600)
            await shot(host, "4-lobby-host"); await shot(pages[1], "4-lobby-guest")
            # host moves the last player to seat 1 with the arrows, then back
            ids = [m["pid"] for m in (await netv(host))["members"] if m["role"] == "player"]
            await host.click(f"[data-a=seat-up][data-pid='{ids[-1]}']"); await host.wait_for_timeout(400)
            order = [m["name"] for m in (await netv(host))["members"] if m["role"] == "player"]
            print("order after move up", order)
            await host.click("[data-a=set-open]"); await host.click("[data-a=lstep][data-k=chips][data-d='-1']"); await host.wait_for_timeout(300)
            await host.click("[data-a=start]"); await settle(pages)
            st = await state(host); print("players", [p["name"] for p in st["players"]], "chips", st["settings"]["chips"])
            seat_page = {}
            for pg in pages[:N]:
                seat_page[(await netv(pg))["me"]["seat"]] = pg
            # privacy: phones see only their own picks
            for s, pg in seat_page.items():
                await pg.click("[data-a=deal]"); await pg.wait_for_timeout(250)
            await settle(pages, 600)
            v1 = await state(seat_page[1])
            leak = [q["picked"] for i, q in enumerate(v1["game"]["ps"]) if i != 1 and q["picked"]]
            print("picks leaked to seat 1:", leak)
            await shot(seat_page[0], "5-pick")
            await seat_page[0].click("[data-a=ready]"); await seat_page[0].wait_for_timeout(400); await shot(seat_page[0], "5b-locked-in")
            for s, pg in seat_page.items():
                if s != 0: await pg.click("[data-a=ready]"); await pg.wait_for_timeout(200)
            await settle(pages)
            await shot(table, "6-table-coin")
            await seat_page[1].click("[data-a=flip]"); await settle(pages, 2200)
            await shot(seat_page[0], "7-spin-result")
            await table.click("[data-a=coin-ok]"); await settle(pages)
            g = (await state(host))["game"]; dealer = g["dealer"]
            await shot(seat_page[dealer], "8-dealer"); await shot(table, "8-table-deal")
            await seat_page[dealer].click("[data-a=dealt]"); await settle(pages)
            await shot(seat_page[0], "8b-after-dealt"); await shot(table, "8c-table-after-dealt")
            # three turns each; first active player plays a token
            played = False; cur = host
            for k in range(3 * len(g["order"])):
                g = (await state(cur))["game"]
                if g["phase"] != "play": break
                a = g["order"][g["pos"]]; pg = seat_page[a]
                await pg.wait_for_timeout(200)
                if k == 0: await shot(pg, "9-your-turn"); await pg.evaluate("document.querySelectorAll('[data-a=alert-x]').forEach(b=>b.click())")   # it may close by itself first
                if not played:
                    toks = [t["id"] for t in (await state(pg))["game"]["ps"][a]["tokens"]]
                    for tid in toks:
                        await pg.click(f"[data-a=tk][data-id='{tid}']")
                        if await pg.is_enabled("[data-a=tk-play]"):
                            await pg.click("[data-a=tk-play]"); await pg.wait_for_timeout(500)
                            if await pg.is_visible("[data-a=target] >> nth=0"): await pg.click("[data-a=target] >> nth=0")
                            if tid == "prime-sabacc": await pg.wait_for_timeout(900); await pg.click("[data-a=prime] >> nth=0")
                            played = tid; break
                        await pg.click("[data-a=close]")
                    await settle(pages, 700)
                    await shot(seat_page[(a + 1) % N], "10-token-toast")
                    nxp = seat_page[(a + 1) % N]
                    if await nxp.is_visible("[data-a=toast-x]"): await nxp.click("[data-a=toast-x]")
                    await shot(nxp, "10b-token-chip")
                    if k == 0: await shot(table, "10-table-play")
                btn = "draw" if k % 2 == 0 else "stand"
                if await pg.is_disabled(f"[data-a={btn}]"): btn = "stand"
                try: await pg.click(f"[data-a={btn}]", timeout=5000)
                except Exception as e:
                    for s2, p2 in seat_page.items(): await shot(p2, f"ERR-seat{s2}")
                    print("ERR at", k, "active", a, "host view", g["pos"], g["turn"], "page view", (await state(pg))["game"]["pos"]); raise
                await pg.wait_for_timeout(350); cur = pg
            print("token played", played)
            await settle(pages)
            g = (await state(host))["game"]; print("phase", g["phase"])
            await shot(seat_page[0], "11-preveal")
            # the last seat goes offline; the table screen enters their hand for them
            away = max(x for x in range(N) if seat_page[x] is not host)
            away_pid = (await state(host))["players"][away]["pid"]
            await seat_page[away].close()
            seen(sid, away_pid, 60000)
            await host.click("[data-a=reveal]"); await settle(pages)
            hands = [(2, 2), ("sylop", 4), (6, "imp"), (1, 5), (3, 3), (4, 6)]
            for s in [x for x in range(N) if x != away]:
                pg = seat_page[s]; h = hands[s]
                for fam, c in zip(("sand", "blood"), h): await pg.click(f"[data-a=card][data-f={fam}][data-v='{c}']")
                if "imp" in h and not (await state(pg))["game"]["fx"]["fraud"]:
                    await pg.click("[data-a=cards]"); await settle(pages); await shot(table, "12b-table-imp-cards")
                    if not await table.locator(".seatc .rvc").count(): ERRORS.append("table view does not show the Impostor hand")
                    await pg.click("[data-a=roll]"); await pg.wait_for_timeout(1000); await pg.click("[data-a=die] >> nth=0")
                    await settle(pages); await shot(table, "12c-table-imp-chosen")
                    o = seat_page[0]
                    await o.click("[data-a=view-tab][data-t=table]"); await o.wait_for_timeout(400); await shot(o, "12d-phone-table-tab")
                    await o.click("[data-a=view-tab][data-t=me]"); await o.wait_for_timeout(300)
                if s == min(x for x in range(N) if x != away): await shot(pg, "12-reveal")
                try: await pg.click("[data-a=lock]", timeout=6000)
                except Exception:
                    await shot(pg, f"ERR-lock-{s}"); print("lock failed seat", s, (await state(pg))["game"]["ps"][s]["hand"], (await state(pg))["game"]["phase"]); raise
                await pg.wait_for_timeout(300)
            await settle(pages)
            await shot(table, "13-table-absent")
            print("non-host table screen can play for others:", await table.locator("[data-a=as]").count() > 0)
            await host.click("[data-a=view-tab][data-t=table]"); await host.wait_for_timeout(300)
            await host.click(f"[data-a=as][data-i='{away}']"); await host.wait_for_timeout(300)
            await shot(host, "14-host-proxy")
            h = hands[away]
            for fam, c in zip(("sand", "blood"), h): await host.click(f"[data-a=card][data-f={fam}][data-v='{c}']"); await host.wait_for_timeout(400)
            if "imp" in h and not (await state(host))["game"]["fx"]["fraud"]:
                await host.click("[data-a=cards]"); await host.wait_for_timeout(400)
                await host.click("[data-a=roll]"); await host.wait_for_timeout(1000); await host.click("[data-a=die] >> nth=1")
            await host.click("[data-a=lock]"); await asyncio.sleep(0.9)
            for s in range(N):
                try:
                    if await seat_page[s].locator(".splash").count(): await shot(seat_page[s], f"15a-splash-{s}")
                except Exception: pass
            await settle(pages, 1700)
            g = (await state(host))["game"]
            print("results", [(r["i"], r["e"]["label"], r["win"]) for r in g["results"]["rows"]])
            await shot(host, "15-results"); await shot(table, "15-table-results")
            await host.click("[data-a=view-tab][data-t=table]"); await host.wait_for_timeout(200); await shot(host, "16-me-table-tab")
            await host.click("[data-a=view-tab][data-t=me]")
            # undo by the host, then redo the lock
            await host.click("[data-a=menu]"); await shot(host, "17-menu"); await host.click("[data-a=close]")
            await host.click("[data-a=next]"); await settle(pages)
            g = (await state(host))["game"]; print("round", g["round"], "phase", g["phase"], "dealer", g["dealer"])
            # host hands over to seat 1
            await host.click("[data-a=menu]"); await host.click("[data-a=give-open]")
            await shot(host, "17a-give"); await host.click("[data-a=give]:not(:has-text('offline')) >> nth=0"); await settle(pages, 800)
            print("host now", [m["name"] for m in (await netv(host))["members"] if m["host"]], "msg", await host.evaluate("window.__ks.net.msg"))
            await shot(host, "17b-after-give")
            # end night by new host
            newhost = []
            for _ in range(16):   # the new host's phone hears about it at its next check
                newhost = [p for p in [seat_page[x] for x in range(N) if x != away] + [table] if (await netv(p))["me"]["host"]]
                if newhost: break
                await host.wait_for_timeout(300)
            if not newhost: ERRORS.append("nobody saw that they are the new host")
            if newhost:
                pg = newhost[0]
                await pg.click("[data-a=menu]"); await pg.click("[data-a=endnight]"); await pg.click("[data-a=yes]"); await settle(pages)
                await shot(pg, "18-final"); await shot(table, "18-table-final")
                print("screen", (await state(pg))["screen"])
            # stats
            await host.wait_for_selector("[data-a=leave-done]", timeout=8000); await host.click("[data-a=leave-done]"); await host.click("[data-a=go-profile]"); await host.wait_for_timeout(600)
            await shot(host, "19-stats")
            print("stats", await host.evaluate("window.__ks.net.stats"))
            # fit check: no page scrolls on phones except long lists
            await b.close()
    finally:
        srv.terminate()
    print("ERRORS", ERRORS)

asyncio.run(main())
