"""Plays Coruscant Shift, Red Lion Shift and Corellian Spike online with several phones and a Table Screen against the local dev server,
then checks the stats screens. Saves screenshots to tests/shots/shift_online/.
Run: python3 tests/shift_online.py [shift|redlion|spike] [players] [raise] [basic]   (ends with ERRORS [])
"""
import asyncio, json, pathlib, subprocess, sys, urllib.request
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "tests" / "shots" / "shift_online"; SHOTS.mkdir(parents=True, exist_ok=True)
GAME = sys.argv[1] if len(sys.argv) > 1 else "shift"
N = int(sys.argv[2]) if len(sys.argv) > 2 else 3
RAISE = "raise" in sys.argv
BASIC = "basic" in sys.argv
SPIKE = GAME == "spike"
PORT = 8850 + N + (10 if GAME == "redlion" else 40 if SPIKE else 0) + (20 if RAISE else 0) + (30 if BASIC else 0)
URL = f"http://localhost:{PORT}"
NAMES = ["Ann", "Bob", "Cat", "Dev", "Eve", "Fin"]
SHORT = GAME == "shift" and (RAISE or N > 3)
ERR, SEEN = [], set()

def post(path, body):
    r = urllib.request.Request(URL + path, data=json.dumps(body).encode(), method="POST")
    return urllib.request.urlopen(r).read()

async def tap_achievements(pg):
    """an achievement earned at Game Over waits for a tap: whenever one is in the way, the player taps it"""
    async def tap():
        await pg.wait_for_timeout(2200)
        if await pg.locator(".achv").count(): await pg.locator(".achv").first.click(force=True)
    await pg.add_locator_handler(pg.locator(".achv"), tap)

async def main():
    srv = subprocess.Popen(["node", str(ROOT / "tools" / "devserver.js"), str(PORT)], stdout=subprocess.PIPE); srv.stdout.readline()
    try:
        if RAISE: post("/admin-api", {"op": "settings.save", "announcement": {}, "online": {"on": True}, "defaults": {}, "play": {"spikeRaise" if SPIKE else "shiftRaise": True}})
        async with async_playwright() as p:
            b = await p.chromium.launch(); pages = []
            for i in range(N + 1):
                ctx = await b.new_context(viewport={"width": 395, "height": 755} if i < N else {"width": 1024, "height": 768}, device_scale_factor=2)
                pg = await ctx.new_page(); await tap_achievements(pg)
                pg.on("console", lambda m, i=i: ERR.append(f"{i}: {m.text}") if m.type == "error" else None)
                pg.on("pageerror", lambda e, i=i: ERR.append(f"{i}: {e}"))
                await pg.goto(URL + "/?api=/api"); pages.append(pg)
                if i < N:
                    await pg.click("[data-a=go-profile]"); await pg.fill("input[data-pf=name]", NAMES[i])
                    await pg.click(f"[data-a=pf-avatar] >> nth={i + 1}"); await pg.click(f"[data-a=pf-colour] >> nth={i}"); await pg.click("[data-a=pf-save]"); await pg.wait_for_timeout(150)
            host, table = pages[0], pages[N]
            tag = f"{GAME}-{N}p" + ("-raise" if RAISE else "") + ("-basic" if BASIC else "")
            async def shot(pg, name):
                if name in SEEN: return
                SEEN.add(name)
                await pg.wait_for_timeout(120)
                if name[0] == '1' and name[1] != '0' and name[1] != '1': await pg.evaluate("document.querySelectorAll('[data-a=alert-x]').forEach(b=>b.click())")
                over = await pg.evaluate("[...document.querySelectorAll('section>.pane:not(.scroll)')].some(q=>q.scrollHeight>q.clientHeight+1&&!q.querySelector('.hist,.st'))")
                if over: ERR.append(f"{name}: does not fit")
                await pg.screenshot(path=str(SHOTS / f"{tag}-{name}.png"))
            await host.click("[data-a=go-host]"); await shot(host, "01-choose")
            await host.click(f"[data-a=game][data-g={GAME}]"); await host.click("[data-a=game-ok]")
            if BASIC: await host.click("[data-a=ho-set][data-v=basic]")
            await shot(host, "02-host")
            await host.click("[data-a=host-go]"); await host.wait_for_selector(".lobby")
            v = await host.evaluate("window.__ks.net.view"); code, sid = v["session"]["code"], v["session"]["id"]
            if v["session"]["settings"].get("game") != GAME: ERR.append("wrong game")
            for i, pg in enumerate(pages[1:], 1):
                await pg.click("[data-a=go-join]")
                for ch in code: await pg.click(f"[data-a=key][data-k='{ch}']")
                if i == N: await pg.click("[data-a=jrole][data-r=table]")
                await pg.click("[data-a=join-go]"); await pg.wait_for_selector(".lobby")
            await host.wait_for_timeout(1100); await shot(host, "03-lobby-host"); await shot(pages[1], "04-lobby-guest")
            await host.click("[data-a=start]"); await host.wait_for_timeout(1200)
            st = lambda pg: pg.evaluate("window.__ks.state")
            async def tap(pg, sel):
                await pg.evaluate("document.querySelectorAll('[data-a=alert-x],[data-a=splash-x]').forEach(b=>b.click())")
                await pg.locator(sel).first.click(timeout=4000)
            ver = lambda pg: pg.evaluate("window.__ks.net.view.session.version")
            used, raised, same, last = set(), False, 0, None
            for step in range(700):
                vs = [await ver(pg) for pg in pages[:N]]; top = max(vs); S = await st(pages[vs.index(top)]); g = S["game"]   # the phone with the newest answer
                if not g: break
                if SHORT and g["round"] > 1: break   # one deal is enough with more phones, or to check raising
                ph = g["phase"]; key = json.dumps(g, sort_keys=True); same = same + 1 if key == last else 0; last = key
                if same > 25: ERR.append(f"stuck in {ph}"); break
                live = [i for i in g["order"] if not g["ps"][i].get("fold")]; d = g["dealer"]
                # every phone must have caught up before the pictures and the next tap
                async def caught(pg):
                    for _ in range(40):
                        if await ver(pg) >= top: return
                        await pg.wait_for_timeout(100)
                new = f"{ph}{g.get('draw') or ''}" not in SEEN and f"{ph}{g.get('draw') or ''}"
                if new and not RAISE:
                    SEEN.add(new); await asyncio.gather(*[caught(pg) for pg in pages]); await host.wait_for_timeout(2900 if ph in ("select", "aim", "result", "spike", "bet1", "deal") else 300)
                    await shot(host, f"10-{new}-host"); await shot(pages[1], f"10-{new}-p2"); await shot(table, f"11-{new}-table")
                    if new in ("select", "bet1", "draw1", "bet1", "result", "reveal"):
                        await pages[1].evaluate("document.querySelector('[data-a=view-tab][data-t=table]').click()"); await shot(pages[1], f"12-{new}-tab")
                        await pages[1].evaluate("document.querySelector('[data-a=view-tab][data-t=me]').click()")
                if ph == "coin": await caught(host); await tap(host, "[data-a=flip]" if g["coin"] is None else "[data-a=coin-ok]")
                elif ph == "deal": await caught(pages[d]); await tap(pages[d], "[data-a=dealt]")
                elif ph == "roll": await caught(pages[d]); await tap(pages[d], "[data-a=sh-dice]"); await host.wait_for_timeout(900)
                elif ph == "result": await caught(host); await tap(host, "[data-a=next]")
                elif ph == "over": break
                elif ph == "tie" or (ph == "draw" and g["tied"]):
                    w = g["tied"][0]; await caught(pages[w]); await shot(pages[w], "20-tie"); await tap(pages[w], f"[data-a=sh-high][data-i='{w}']")
                elif ph in ("bet1", "bet2", "draw", "bet"):
                    a = g["order"][g["pos"]]; pg = pages[a]; await caught(pg)
                    if SPIKE and N > 2 and not RAISE and a == 1 and ph == "draw" and "off" not in SEEN:   # one phone goes offline: the host can only Stand for them
                        SEEN.add("off"); await pages[1].context.set_offline(True)
                        post("/__seen", {"sid": sid, "pid": S["players"][1]["pid"], "ago": 999999}); await host.wait_for_timeout(1300)
                        await host.evaluate("document.querySelector('[data-a=view-tab][data-t=table]').click()"); await host.wait_for_timeout(200)
                        await shot(host, "22-offline-tab"); await tap(host, "[data-a=as]"); await shot(host, "23-stand-in"); await tap(host, "[data-a=rl-move][data-m=stand]"); await host.wait_for_timeout(500)
                        await host.evaluate("(document.querySelector('[data-a=as-done]')||document.querySelector('[data-a=view-tab][data-t=me]')).click()")
                        await host.evaluate("(document.querySelector('[data-a=view-tab][data-t=me]')||{click(){}}).click()")
                        await pages[1].context.set_offline(False); ERR[:] = [e for e in ERR if "ERR_INTERNET" not in e]; await pages[1].wait_for_timeout(1300); continue
                    if SPIKE and ph == "draw":
                        m = ["gain", "trade", "stand"][(a + g["draw"]) % 3] if BASIC else "junk" if a == 3 and g["draw"] == 2 else ["gain", "trade", "swap", "stand"][(a + g["draw"]) % 4]
                        await shot(pg, "14-my-turn")
                        await tap(pg, f"[data-a=rl-move][data-m={m}]")
                    elif SPIKE and ph == "bet":
                        await shot(pg, "18-my-bet")
                        if g["bet"] is None and g["draw"] == 1 and not RAISE: await tap(pg, "[data-a=rl-check]")
                        elif RAISE and g["bet"] and g["raised"] is None and await pg.locator("[data-a=rl-raise]").count(): await shot(pg, "13-can-raise"); await tap(pg, "[data-a=rl-raise]"); raised = True
                        else:
                            if RAISE and g["bet"] == 50 and g["raised"] is not None: SEEN.add("15-no-raise")
                            await tap(pg, "[data-a=sh-fold]" if a == 2 and g["draw"] == 2 and not RAISE else "[data-a=rl-bet]")
                    elif ph == "draw": await tap(pg, f"[data-a=rl-move][data-m={['add', 'swap', 'stay'][(a + g['draw']) % 3]}]")
                    elif ph == "bet": await tap(pg, "[data-a=sh-fold]" if a == 2 and g["draw"] == 2 and g["no"] == 1 else "[data-a=rl-bet]")
                    elif RAISE and g["bet"] and g["raised"] is None and a != 0:
                        if await pg.locator("[data-a=sh-raise]").count():
                            await tap(pg, "[aria-label='Raise by more']"); await shot(pg, "13-can-raise")
                            if "To 3 Chips" not in await pg.inner_text("[data-a=sh-raise]") or not await pg.is_disabled("[aria-label='Raise by more']"): ERR.append("the raise does not stop at 3 chips in total")
                            await tap(pg, "[data-a=sh-raise]"); raised = True
                        else:
                            if g["bet"] != 3: ERR.append(f"no raise offered on a bet of {g['bet']}")
                            await shot(pg, "15-no-raise"); await tap(pg, "[data-a=sh-stay]")
                    elif RAISE and not g["bet"] and ph == "bet2":
                        for _ in range(2): await tap(pg, "[aria-label='Bet more']")
                        await tap(pg, "[data-a=sh-stay]")
                    else:
                        if g.get("raised") is not None and g["ps"][a]["put"]: await shot(pg, "14-answer-raise")
                        await tap(pg, "[data-a=sh-fold]" if a == 2 and g["round"] == 1 and ph == "bet2" and not RAISE else "[data-a=sh-stay]")
                elif ph == "spike":
                    await caught(pages[d])
                    if not g["spike"]: await tap(pages[d], "[data-a=rl-spike]"); await host.wait_for_timeout(1000)
                    elif g["spike"][0] == g["spike"][1]:
                        await host.wait_for_timeout(900)
                        for i in live:
                            if not g["ps"][i]["ready"]: await caught(pages[i]); await pages[i].wait_for_timeout(1000); await shot(pages[i], "21-spike-match"); await tap(pages[i], "[data-a=rl-go]")
                    else: await host.wait_for_timeout(900); await tap(pages[d], "[data-a=rl-go]")
                else:
                    if ph in ("select", "aim"): await host.wait_for_timeout(900)
                    todo = [i for i in live if not g["ps"][i]["ready"]]
                    if N > 2 and not RAISE and ph == "select" and g["round"] == 1 and "off" not in SEEN:   # one phone goes offline: the host stands in
                        SEEN.add("off"); await pages[1].context.set_offline(True)
                        post("/__seen", {"sid": sid, "pid": S["players"][1]["pid"], "ago": 999999}); await host.wait_for_timeout(1300)
                        await host.evaluate("document.querySelector('[data-a=view-tab][data-t=table]').click()"); await host.wait_for_timeout(200)
                        await shot(host, "22-offline-tab"); await tap(host, "[data-a=as]"); await shot(host, "23-stand-in"); await tap(host, "[data-a=sh-keepall]"); await host.wait_for_timeout(500)
                        await host.evaluate("(document.querySelector('[data-a=as-done]')||document.querySelector('[data-a=view-tab][data-t=me]')).click()")
                        await host.evaluate("(document.querySelector('[data-a=view-tab][data-t=me]')||{click(){}}).click()")
                        await pages[1].context.set_offline(False); ERR[:] = [e for e in ERR if "ERR_INTERNET" not in e]; await pages[1].wait_for_timeout(1300); continue
                    for i in todo:
                        pg = pages[i]; await caught(pg)
                        if ph == "aim": await pg.wait_for_timeout(100); await tap(pg, "[data-a=rl-aimed]")
                        elif ph == "select":
                            await tap(pg, "[data-a=sh-saw]"); await tap(pg, f"[data-a=sh-n][data-n='{i % 4 + 1}']"); await shot(pg, "15-keep"); await tap(pg, "[data-a=sh-keep]")
                        elif ph == "shift": await tap(pg, "[data-a=sh-drawn]")
                        elif ph == "improve": await tap(pg, "[data-a=sh-n][data-n='1']"); await tap(pg, "[data-a=sh-add]")
                        elif ph == "reveal":
                            q = g["ps"][i]; n = q["keep"] + (q.get("add") or 0)
                            for k in range(n):
                                c = (i * 7 + k * 3 + g["round"]) % 10 + 1; await tap(pg, f"[data-a=sh-n][data-n='{c}']"); await shot(pg, "16-which-card")
                                await tap(pg, f"[data-a=sh-card][data-v='{c if k % 2 else -c}']{'' if SPIKE else f'[data-s={"cts"[i % 3]}]'}:not([disabled])")
                            await shot(pg, "17-cards-in"); await tap(pg, "[data-a=lock]")
                            if i == todo[0]: await pages[todo[-1]].wait_for_timeout(1100); c = (await st(pages[todo[-1]]))["game"]["ps"][i]["cards"]; (c and len(todo) > 1) and ERR.append("a hidden hand was sent out")
                await host.wait_for_timeout(120)
            await host.wait_for_timeout(1200); g = (await st(host))["game"]
            if SHORT:
                if RAISE and not raised: ERR.append("nobody could raise")
                if RAISE and "15-no-raise" not in SEEN: ERR.append("a bet of 3 was never tested")
                await b.close(); return
            if RAISE and not raised: ERR.append("nobody could raise")
            if not g or g["phase"] != "over": ERR.append("game did not finish")
            await host.wait_for_timeout(1200); await shot(host, "30-over"); await shot(table, "31-over-table")
            await tap(host, "[data-a=endnight]"); await tap(host, "[data-a=yes]"); await host.wait_for_timeout(1300); await shot(host, "32-final"); await shot(table, "33-final-table")
            await tap(host, "[data-a=leave-done]"); await tap(host, "[data-a=go-profile]"); await host.wait_for_timeout(500); await shot(host, "40-profile")
            await tap(host, "[data-a=st-open]"); await host.wait_for_timeout(400); await tap(host, f"[data-a=st-game][data-g={GAME}]"); await shot(host, "41-stats")
            await tap(host, "[data-a=st-tab][data-t=wins]"); await shot(host, "42-stats-wins"); await tap(host, "[data-a=st-tab][data-t=rivals]"); await shot(host, "43-stats-rivals")
            await tap(host, "[data-a=nh-open]"); await host.wait_for_timeout(400); await shot(host, "44-nights"); await tap(host, "[data-a=nh-night]"); await host.wait_for_timeout(400)
            await host.evaluate("document.querySelector('details').open=true"); await shot(host, "45-night")
            # the admin portal shows the same night and the player's stats for this game
            ad = await (await b.new_context(viewport={"width": 1100, "height": 900})).new_page()
            ad.on("console", lambda m: ERR.append(f"admin: {m.text}") if m.type == "error" else None); ad.on("pageerror", lambda e: ERR.append(f"admin: {e}"))
            await ad.goto(f"http://localhost:{PORT}/admin.html?api=1"); await ad.wait_for_selector(".stat")
            await ad.click("[data-a=menu]"); await ad.click("[data-a=tab][data-t=players]"); await ad.click("[data-a=pick-player] >> nth=0"); await ad.wait_for_selector("[data-a=p-code]")
            await ad.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)"); await ad.wait_for_timeout(300)
            await ad.screenshot(path=str(SHOTS / f"{tag}-50-admin-player.png"), full_page=True)
            txt = await ad.inner_text("body")
            await ad.click("[data-a=p-night]"); await ad.wait_for_timeout(300); await ad.screenshot(path=str(SHOTS / f"{tag}-51-admin-night.png"), full_page=True); txt += await ad.inner_text("body")
            if {"shift": "Coruscant Shift", "redlion": "Red Lion Shift", "spike": "Corellian Spike"}[GAME] not in txt or "undefined" in txt or "NaN" in txt: ERR.append("the admin player page is wrong for this game")
            await b.close()
    finally: srv.kill()
asyncio.run(main())
print("ERRORS", json.dumps(ERR))
