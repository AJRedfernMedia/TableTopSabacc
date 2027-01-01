"""The deck check on screen in all four games: Table Top at phone size, then Kessel and Coruscant Shift online with three phones and a
Table Screen. Checks that every screen fits and that the night's record replays the same without the check.
Run: python3 tests/deck_check.py   (ends with ERRORS []). Pictures: tests/shots/deck_check/
"""
import asyncio, json, pathlib, subprocess
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "tests/shots/deck_check"; SHOTS.mkdir(parents=True, exist_ok=True)
ERR = []; PORT = 8931; URL = f"http://localhost:{PORT}"
FIT = "[...document.querySelectorAll('section>.pane:not(.scroll),section>.pane:not(.scroll) .grow')].filter(q=>q.scrollHeight>q.clientHeight+1).map(q=>q.className+' '+q.scrollHeight+'>'+q.clientHeight)"
# replays a log the way a server without the check does, and says what was scored
REPLAY = """()=>{const K=window.__ks,R={shift:ShiftEngine,redlion:RedLionEngine,spike:SpikeEngine}[K.state.variant]||SabaccEngine;const run=l=>{let s=null,refused=0;l.forEach((a,i)=>{const b=i?a:Object.assign({},a,{settings:Object.assign({},a.settings,{deck:undefined})}),n=R.reduce(s,b);if(n===s)refused++;s=n});return [refused,JSON.stringify([s.players.map(p=>[p.credits,p.wins]),s.game&&s.game.results&&s.game.results.rows])]};
 const [r,x]=run(K.ttTidy(K.tt.night.log));return [r,x===JSON.stringify([K.state.players.map(p=>[p.credits,p.wins]),K.state.game&&K.state.game.results&&K.state.game.results.rows])]}"""

async def main():
    srv = subprocess.Popen(["node", str(ROOT / "tools/devserver.js"), str(PORT)], stdout=subprocess.PIPE); srv.stdout.readline()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            async def page(w=395, h=755):
                pg = await (await b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2)).new_page()
                pg.on("pageerror", lambda e: ERR.append(str(e))); pg.on("console", lambda m: ERR.append(m.text) if m.type == "error" else None)
                await pg.goto(URL + "/?api=/api"); return pg
            async def shot(pg, name):
                await pg.wait_for_timeout(250)
                bad = await pg.evaluate(FIT)
                if bad: ERR.append(f"{name}: does not fit {bad}")
                await pg.screenshot(path=str(SHOTS / f"{name}.png"))
            go = lambda pg, *a: pg.evaluate("l=>l.map(a=>window.__ks.dispatch(a))", list(a))
            st = lambda pg: pg.evaluate("window.__ks.state")
            for game in ("kessel", "shift", "redlion", "spike"):
                pg = await page()
                await pg.click("[data-a=play]"); await pg.click(f"[data-a=game][data-g={game}]"); await pg.click("[data-a=game-ok]")
                if game != "kessel": await pg.click("[data-a=sh-names]")
                await pg.fill('input[data-name="0"]', "AJ"); await pg.fill('input[data-name="1"]', "Sam"); await pg.click("[data-a=confirm-names]")
                for _ in range(80):   # play straight through to the reveal
                    g = (await st(pg))["game"]; ph = g["phase"]
                    if ph == "reveal": break
                    a = g["order"][g["pos"]] if g["order"] else 0; each = lambda t, **k: [dict(type=t, seat=i, **k) for i in (0, 1)]
                    await go(pg, *(each("DEAL") + each("READY") if ph == "pick" else [{"type": "FLIP"}, {"type": "COIN_OK"}] if ph == "coin" else [{"type": "DEALT"}] if ph == "deal" else [{"type": "STAND", "seat": a}] if ph == "play"
                        else [{"type": "REVEAL"}] if ph == "preveal" else [{"type": "DICE"}] if ph == "roll" else each("AIMED") if ph == "aim" else each("KEEP", n=5) if ph == "select" else each("ADD", n=0) if ph == "improve"
                        else [{"type": "MOVE", "seat": a, "m": "stand" if game == "spike" else "stay"}] if ph == "draw" else [{"type": "STAY", "seat": a, "n": 25 if game == "redlion" else 0 if game == "spike" else 1}] if ph in ("bet", "bet1", "bet2") else [{"type": "SPIKE"}] + each("GO")))
                await pg.wait_for_timeout(300)
                if game == "kessel":
                    H = lambda i, s, c: [{"type": "HAND", "seat": i, "fam": "sand", "card": s}, {"type": "HAND", "seat": i, "fam": "blood", "card": c}]
                    await go(pg, *H(0, "sylop", "imp"), {"type": "CARDS", "seat": 0}, {"type": "ROLL", "seat": 0, "fam": "blood"}, {"type": "DIE", "seat": 0, "fam": "blood", "i": 0}, {"type": "LOCK", "seat": 0}, *H(1, "sylop", 4))
                    await pg.wait_for_timeout(1500); await pg.click('section[data-seat="1"] [data-a=lock]')
                else:
                    n = 5 if game == "shift" else 2
                    hand = lambda i, first: [{"type": "CARD", "seat": i, "v": v, "s": s} for v, s in ([(5, "t")] + [(k + (4 if i else 0), "s" if i else "c") for k in range(1, 5)])[:n]]
                    if game == "spike": hand = lambda i, first: [{"type": "CARD", "seat": i, "v": v} for v in ((0, 0) if i else (0, 7))]
                    await go(pg, *hand(0, 1), {"type": "LOCK", "seat": 0}, *hand(1, 1), {"type": "LOCK", "seat": 1})
                S = await st(pg)
                if not S["game"].get("clash"): ERR.append(f"{game}: not stopped"); continue
                await shot(pg, f"{game}-1-check")
                if await pg.locator("[data-a=undo]:not([disabled])").count(): ERR.append(f"{game}: undo offered")
                # Player 1 is sure of their cards, Player 2 corrects theirs
                await pg.click('section[data-seat="0"] [data-a=lock]'); await shot(pg, f"{game}-2-one-locked")
                if game == "kessel": await pg.click('section[data-seat="1"] [data-a=card][data-f=sand][data-v="4"]')
                else:
                    await pg.click('section[data-seat="1"] [data-a=sh-un] >> nth=0')
                    await go(pg, {"type": "CARD", "seat": 1, "v": 9, "s": "t"})
                await pg.click('section[data-seat="1"] [data-a=lock]'); await pg.wait_for_timeout(200)
                S = await st(pg)
                if S["game"]["phase"] == "reveal" and not S["game"]["results"] or S["game"].get("clash"): ERR.append(f"{game}: not scored after the correction")
                r = await pg.evaluate(REPLAY)
                if r != [0, True]: ERR.append(f"{game}: the night's record replays differently {r}")
                print(game, "ok", r); await pg.context.close()
            # online
            for game in ("shift", "kessel"):
                ph = [await page() for _ in range(3)]; table = await page(1024, 768)
                for i, pg in enumerate(ph):
                    await pg.click("[data-a=go-profile]"); await pg.fill("input[data-pf=name]", ["Ann", "Bob", "Cat"][i] + game[0]); await pg.click(f"[data-a=pf-colour] >> nth={i}"); await pg.click("[data-a=pf-save]"); await pg.wait_for_selector("[data-a=go-host]")
                await ph[0].click("[data-a=go-host]"); await ph[0].click(f"[data-a=game][data-g={game}]"); await ph[0].click("[data-a=game-ok]"); await ph[0].click("[data-a=host-go]"); await ph[0].wait_for_selector(".lobby")
                code = (await ph[0].evaluate("window.__ks.net.view"))["session"]["code"]
                for pg in ph[1:] + [table]:
                    await pg.click("[data-a=go-join]")
                    for ch in code: await pg.click(f"[data-a=key][data-k='{ch}']")
                    if pg is table: await pg.click("[data-a=jrole][data-r=table]")
                    await pg.click("[data-a=join-go]"); await pg.wait_for_selector(".lobby")
                await ph[0].click("[data-a=start]"); await ph[0].wait_for_timeout(1200)
                async def act(i, *acts):
                    for a in acts:
                        await ph[i].evaluate("""a=>{const n=window.__ks.net,v=n.view;return fetch('/api',{method:'POST',body:JSON.stringify({op:'game.act',sid:v.session.id,pid:n.profile.pid,key:n.profile.key,games:['shift','redlion','spike'],action:a})}).then(r=>r.json()).then(j=>{if(j.error)throw Error(JSON.stringify(a)+JSON.stringify(j))})}""", a)
                async def sync(): await asyncio.sleep(1.6)
                for _ in range(40):
                    await sync(); g = (await st(ph[0]))["game"]; x = g["phase"]
                    if x == "reveal": break
                    if x == "pick":
                        for i in range(3): await act(i, {"type": "DEAL"}, {"type": "READY"})
                    elif x == "coin": await act(0, {"type": "FLIP"}, {"type": "COIN_OK"})
                    elif x == "deal": await act(g["dealer"], {"type": "DEALT"})
                    elif x == "play":
                        for i in g["order"][g["pos"]:]: await act(i, {"type": "STAND"})
                    elif x == "preveal": await act(0, {"type": "REVEAL"})
                    elif x == "roll": await act(g["dealer"], {"type": "DICE"})
                    elif x == "select":
                        for i in range(3): await act(i, {"type": "KEEP", "n": 5})
                    else:
                        for i in g["order"]: await act(i, {"type": "STAY", "n": 1})
                if game == "kessel": hands = [[("sand", "sylop"), ("blood", 3)], [("sand", "sylop"), ("blood", 4)], [("sand", 2), ("blood", 2)]]
                else: hands = [[(5, "t"), (1, "c"), (2, "c"), (3, "c"), (4, "c")], [(5, "t"), (6, "s"), (7, "s"), (8, "s"), (9, "s")], [(-1, "c"), (-2, "c"), (-3, "c"), (-4, "c"), (-6, "c")]]   # no two totals are ever the same distance from a target, so it can't end in a draw
                for i in range(3): await act(i, *[({"type": "HAND", "fam": f, "card": c} if game == "kessel" else {"type": "CARD", "v": f, "s": c}) for f, c in hands[i]], {"type": "LOCK"})
                await sync()
                seen = await ph[1].evaluate("[...document.querySelectorAll('.ytw')].map(e=>e.textContent)"); await asyncio.sleep(2.6)
                await shot(ph[0], f"online-{game}-1-involved"); await shot(ph[2], f"online-{game}-2-not-involved"); await shot(table, f"online-{game}-3-table")
                if not await ph[0].locator(".clash").count() or await ph[2].locator(".clash").count(): ERR.append(f"online {game}: the note is on the wrong phones")
                g = (await st(ph[2]))["game"]
                if game == "kessel" and any("sand" in (q["hand"] or {}) for q in g["ps"][:2]) or game == "shift" and any(q["cards"] for q in g["ps"][:2]): ERR.append(f"online {game}: a hand was shown")
                await act(1, *([{"type": "HAND", "fam": "sand", "card": 4}] if game == "kessel" else [{"type": "UNCARD", "i": 0}, {"type": "CARD", "v": 10, "s": "s"}]), {"type": "LOCK"}); await act(0, {"type": "LOCK"}); await sync()
                for _ in range(8):   # each phone asks the server now and then, a little later on a busy computer
                    g = (await st(ph[2]))["game"]
                    if g["results"]: break
                    await asyncio.sleep(.6)
                if not g["results"] or g.get("clash"): ERR.append(f"online {game}: not scored after the correction"); print(g["phase"], g.get("clash"), g.get("target"), g.get("dice"), g["order"], [(q.get("cards"), q.get("locked"), q.get("ready")) for q in g["ps"]])
                print("online", game, "ok, pop-up:", seen)
                for pg in ph + [table]: await pg.context.close()
            await b.close()
    finally: srv.kill()
    print("ERRORS", json.dumps(ERR))
asyncio.run(main())
