"""Checks the animations online: two or three phones and a Table Screen against the local dev server. Each effect must reach the right
screens, once, and leave nothing behind. Screenshots go to tests/shots/motion-o-*.png.
Run: python3 tests/motion_online.py [kessel|spike|shift]   (ends with ERRORS [])"""
import asyncio, pathlib, subprocess, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; SHOTS = ROOT / "tests" / "shots"; SHOTS.mkdir(exist_ok=True); errs = []
GAME = sys.argv[1] if len(sys.argv) > 1 else "kessel"; PORT = 8960 + ["kessel", "spike", "shift"].index(GAME); URL = f"http://localhost:{PORT}/?api=/api"
def check(ok, what):
    print("PASS" if ok else "FAIL", what)
    if not ok: errs.append(what)
# counts every piece of an animation as it is made, so nothing depends on catching it on screen. A redraw gives an animation a new element
# and it carries on from where it was, which isn't a second one: those go in __on. The first slide in the Lobby always gets such a redraw
WATCH = """window.__c={};window.__on={};new MutationObserver(l=>l.forEach(m=>m.addedNodes.forEach(n=>{const k=n.firstChild&&n.firstChild.className;if(k)__c[k]=(__c[k]||0)+1}))).observe(document,{childList:true,subtree:true});
 const o=Element.prototype.animate;Element.prototype.animate=function(){if(!this.closest('#motion')){const k=this.matches('.lrow')?'row':this.matches('.splash')?'splash':this.matches('.st tr')?'st':this.matches('.shc')||this.closest('.hi')?'flip':'';const an=o.apply(this,arguments);if(k)queueMicrotask(()=>{const c=an.currentTime>30?__on:__c;c[k]=(c[k]||0)+1;if(k==='row'&&!window.__re){window.__re=1;setTimeout(()=>__ks.render(),120)}});return an}return o.apply(this,arguments)}"""
sys.path.insert(0, str(ROOT / "tests"))
from motion_fly import FLY
async def main():
    srv = subprocess.Popen(["node", str(ROOT / "tools" / "devserver.js"), str(PORT)], stdout=subprocess.PIPE); srv.stdout.readline()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); pages = []
            for i in range(3):
                pg = await (await b.new_context(viewport={"width": 395, "height": 755} if i < 2 else {"width": 1024, "height": 768})).new_page(); pg.set_default_timeout(6000)
                pg.on("pageerror", lambda e, i=i: errs.append(f"{i}: {e}")); pg.on("console", lambda m, i=i: m.type == "error" and errs.append(f"{i}: {m.text}"))
                await pg.add_init_script(WATCH); await pg.add_init_script("addEventListener('DOMContentLoaded',()=>{" + FLY + "})"); await pg.goto(URL); pages.append(pg)
                if i < 2:
                    await pg.click("[data-a=go-profile]"); await pg.fill("input[data-pf=name]", ["Ann", "Bob"][i]); await pg.click(f"[data-a=pf-avatar] >> nth={i + 1}"); await pg.click(f"[data-a=pf-colour] >> nth={i}"); await pg.click("[data-a=pf-save]"); await pg.wait_for_timeout(150)
            A, B, TB = pages
            async def new(): return [await pg.evaluate("(()=>{const c=__c;__c={};return c})()") for pg in pages]
            async def shots(n, *w):
                for pg in w: await pg.screenshot(path=str(SHOTS / f"motion-o-{GAME}-{n}-{pages.index(pg)}.png"))
            S = lambda: A.evaluate("__ks.state")
            async def settle():
                """every screen has the newest state and nothing is still moving"""
                for _ in range(100):
                    v = [await pg.evaluate("[__ks.net.view.session.version,__ks.motion.running]") for pg in pages]
                    if len({x[0] for x in v}) == 1 and not any(x[1] for x in v): return
                    await A.wait_for_timeout(60)
                errs.append(f"never settled {v}")
            async def flew(what):
                """every chip on every screen starts on that player's chips, credits or name, and lands on a pot"""
                for pg in pages:
                    f = await pg.evaluate("(()=>{const f=__fly;__fly=[];return f})()"); print("  ", what, pages.index(pg), f)
                    check(all(x[0].split()[0] in ("chips", "credits", "sct", "mc", "nxl") and not x[1].startswith(("nothing", "off")) for x in f), f"{what}: nothing starts or lands on empty space on screen {pages.index(pg)}")
            async def act(pg, a): await pg.evaluate("a=>{__ks.dispatch(a)}", a)
            await A.click("[data-a=go-host]"); await A.click(f"[data-a=game][data-g={GAME}]"); await A.click("[data-a=game-ok]"); await A.click("[data-a=host-go]"); await A.wait_for_selector(".lobby")
            code = (await A.evaluate("__ks.net.view"))["session"]["code"]; await new()
            for pg in (B, TB):
                await pg.click("[data-a=go-join]")
                for ch in code: await pg.click(f"[data-a=key][data-k='{ch}']")
                if pg is TB: await pg.click("[data-a=jrole][data-r=table]")
                await pg.click("[data-a=join-go]"); await pg.wait_for_selector(".lobby")
            await settle(); await A.wait_for_timeout(1100); c = await new(); on = await A.evaluate("__on.row||0"); check(c[0].get("row") == 1 and on >= 1 and not c[1].get("row"), f"a new player slides into the host’s Lobby, once, and carries on through a redraw {c[0].get('row'), on, c[1].get('row')}")
            await A.click("[data-a=start]"); await TB.wait_for_function("__ks.state")
            if GAME == "kessel":
                for i, pg in enumerate((A, B)): await act(pg, {"type": "DEAL", "seat": i}); await act(pg, {"type": "READY", "seat": i})
            await A.wait_for_timeout(500); await act(A, {"type": "FLIP"}); await A.wait_for_timeout(300); await act(A, {"type": "COIN_OK"}); await A.wait_for_timeout(300); await settle(); await act(pages[(await S())["game"]["dealer"]], {"type": "DEALT"}); await A.wait_for_timeout(1000); await settle(); await new()
            if GAME == "kessel":
                await A.wait_for_timeout(1000)
                g = (await S())["game"]; i = g["order"][g["pos"]]; pg = pages[i]
                await pg.evaluate("document.querySelectorAll('[data-a=alert-x]').forEach(e=>e.click())"); await pg.click("[data-a=draw]"); await TB.wait_for_function("document.querySelector('#motion .comet')"); await TB.wait_for_timeout(120); await shots("draw", A, B, TB); await settle(); await A.wait_for_timeout(1000); c = await new(); print(c)
                check(c[i].get("coin1") == 1, "a draw: the chip flies on that player’s phone"); check(c[2].get("coin1") == 1 and c[2].get("comet") == 5, "the Table Screen: a chip at that player’s seat, and the turn travels"); await flew("a draw"); check(not c[0].get("comet") and not c[1].get("comet"), "phones don’t show the turn travelling")
                for _ in range(9):
                    g = (await S())["game"]
                    if g["phase"] != "play": break
                    k = g["order"][g["pos"]]; await act(pages[k], {"type": "STAND", "seat": k}); await A.wait_for_timeout(1100)
                await act(A, {"type": "REVEAL"}); await A.wait_for_timeout(1100)
                for k, h in enumerate((("sylop", "sylop"), ("imp", 3))):
                    for f, v in zip(("sand", "blood"), h): await act(pages[k], {"type": "HAND", "seat": k, "fam": f, "card": v})
                await act(A, {"type": "LOCK", "seat": 0}); await act(B, {"type": "CARDS", "seat": 1}); await B.wait_for_timeout(500); await new()
                await B.route("**/api**", lambda r: asyncio.create_task(late(r)))
                async def late(r): await asyncio.sleep(.6); await r.continue_()
                await B.click("[data-a=roll]"); await B.wait_for_timeout(250); check("Rolling" in await B.inner_text(".rollbtn") and await B.is_disabled(".rollbtn"), "a slow signal: the button says Rolling and can’t be tapped twice")
                await B.wait_for_selector("#motion .cubew", state="attached"); await B.wait_for_timeout(300); await shots("impostor", B); await B.wait_for_selector("[data-a=die]"); await B.unroute_all(behavior="wait"); c = await new(); check(c[1].get("cubew") == 2, "then the dice tumble to the server’s result")
                await B.click("[data-a=die]"); await B.wait_for_timeout(300); await act(B, {"type": "LOCK", "seat": 1})
            else:
                E = {"spike": "SpikeEngine", "shift": "ShiftEngine"}[GAME]
                async def actor(): await A.wait_for_function(E + ".actor(__ks.state.game)!=null"); return await A.evaluate(E + ".actor(__ks.state.game)")
                if GAME == "shift":
                    d = (await S())["game"]["dealer"]; await pages[d].click("[data-a=sh-dice]"); await TB.wait_for_selector("#motion .cubew", state="attached"); await TB.wait_for_timeout(300); await shots("dice", A, TB); await settle(); await A.wait_for_timeout(1000); c = await new(); print(c)
                    check([x.get("cubew") for x in c] == [2, 2, 4], "the target dice tumble on every phone and on both sides of the table")
                    for k in (0, 1): await act(pages[k], {"type": "KEEP", "seat": k, "n": 5})
                    await A.wait_for_timeout(1000)
                g = (await S())["game"]; k = await actor(); await new()
                if GAME == "spike":
                    for _ in range(2):
                        k = await actor(); await act(pages[k], {"type": "MOVE", "seat": k, "m": "stand"}); await A.wait_for_timeout(1100)
                    k = await actor(); await new()
                await settle(); await new(); await pages[k].evaluate("document.querySelectorAll('[data-a=alert-x]').forEach(e=>e.click())"); await act(pages[k], {"type": "STAY", "seat": k, "n": 25 if GAME == "spike" else 1}); await TB.wait_for_selector("#motion .coin1", state="attached"); await TB.wait_for_timeout(150); await shots("bet", A, B, TB); await settle(); await A.wait_for_timeout(1000); c = await new(); print(c)
                n = 3 if GAME == "spike" else 1; check(c[k].get("coin1") == n and c[2].get("coin1") == n, "a bet flies to the pot on that player’s phone and from their seat on the Table Screen"); check(not c[1 - k].get("coin1"), "the next player gets Your Turn, with nothing flying over it"); await flew("a bet"); check(c[2].get("comet") == 5, "the turn travels to the next player")
                k = 1 - k; await act(pages[k], {"type": "FOLD", "seat": k})
            await TB.wait_for_selector(".res,.r3"); await A.wait_for_timeout(450); await shots("result", A, B, TB); await settle(); c = await new(); print(c)
            check(c[0].get("splash") and c[1].get("splash"), "both phones get their result"); 
            if GAME == "kessel": check(c[2].get("cback") == 8, "every card turns over on both sides of the table"); check(await TB.locator(".res .win").count() == 2, "and the winner’s row is lit at the end")
            check(not sum([await pg.evaluate("document.querySelectorAll('#motion>*').length") for pg in pages]), "nothing is left behind")
            if GAME == "spike":
                await act(A, {"type": "NEXT"}); await TB.wait_for_function("__ks.state.game.phase==='over'"); await A.wait_for_timeout(1000); await settle(); await flew("the payout")
                tp = await TB.evaluate("[...document.querySelectorAll('.tinfo .mc.pot b')].map(e=>e.textContent)"); sab = await A.evaluate("__ks.state.night.sabacc"); check(sorted(tp) == sorted(["0", f"{sab:,}"] * 2), f"the Table Screen’s Game Pot ends empty and the Sabacc Pot carries over {tp}")
            await act(A, {"type": "END_NIGHT"}); await TB.wait_for_function("__ks.state.screen==='final'"); await TB.wait_for_timeout(750); await shots("night", A, B, TB); await settle(); c = await new(); cr = [x["credits"] for x in (await S())["players"]]; print(c, cr)
            check([bool(x.get("bit")) for x in c] == [cr[0] > cr[1], cr[1] > cr[0], cr[0] != cr[1]], "the shower falls for the winner and on the Table Screen only, and not for a draw")
            await A.reload(); await A.wait_for_timeout(800); c = await A.evaluate("__c"); check(not c.get("st") and not c.get("splash"), "opening the app again doesn’t replay the results")
            await b.close()
    finally: srv.kill()
    print("ERRORS", errs)
asyncio.run(main())
