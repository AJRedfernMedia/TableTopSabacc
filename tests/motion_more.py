"""Checks folding, close reveals and the carbonite for a player who is out, on Table Top and online (three phones and a Table Screen on the local dev server).
Screenshots go to tests/shots/motion-m-*.png.
Run: python3 tests/motion_more.py [top|spike|shift|kessel]   (no name runs all four at once; ends with ERRORS [])"""
import asyncio, pathlib, subprocess, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; SHOTS = ROOT / "tests" / "shots"; SHOTS.mkdir(exist_ok=True); errs = []
def check(ok, what):
    print("PASS" if ok else "FAIL", what)
    if not ok: errs.append(what)
D = lambda pg, *a: pg.evaluate("l=>{l.forEach(a=>__ks.dispatch(a))}", list(a))
G = lambda pg: pg.evaluate("__ks.state.game")
N = lambda pg, sel: pg.evaluate("s=>document.querySelectorAll(s).length", sel)
async def quiet(pg, what):
    for _ in range(90):
        if not await pg.evaluate("__ks.motion.running"): break
        await pg.wait_for_timeout(50)
    check(await pg.evaluate("__ks.motion.running===0&&!document.querySelectorAll('#motion>*').length"), f"{what}: ends and leaves nothing behind")
def watch(pg, name):
    pg.on("pageerror", lambda e: errs.append(f"{name}: {e}")); pg.on("console", lambda m: m.type == "error" and errs.append(f"{name}: {m.text}"))

async def top(b):
    async def start(variant):
        pg = await (await b.new_context(viewport={"width": 395, "height": 755})).new_page(); watch(pg, "top"); await pg.goto((ROOT / "index.html").as_uri())
        await pg.click("[data-a=play]"); await pg.click(f"[data-g={variant}]")
        for _ in range(4):
            if await pg.query_selector("[data-name='0']"): break
            await pg.click("[data-a=sh-names]" if await pg.query_selector("[data-a=sh-names]") else ".row .btn.primary")
        await pg.fill("[data-name='0']", "AJ"); await pg.fill("[data-name='1']", "Sam"); await pg.click("[data-a=confirm-names]"); return pg
    async def junk():
        pg = await start("spike"); await D(pg, {"type": "FLIP"}, {"type": "COIN_OK"}, {"type": "DEALT"}); await pg.wait_for_timeout(1900)
        g = await G(pg); s = g["order"][g["pos"]]; await D(pg, {"type": "MOVE", "seat": s, "m": "junk"}); await pg.wait_for_timeout(330)
        check(await N(pg, "#motion .cback") == 2, "junking on Table Top: both cards leave"); await pg.wait_for_timeout(300); await pg.screenshot(path=str(SHOTS / "motion-m-junk.png")); await quiet(pg, "junking")
        check(await pg.evaluate(f"[...document.querySelectorAll('.pots [data-p=\"{s}\"]')].every(e=>getComputedStyle(e).opacity==='0.5'&&e.querySelector('[data-cards]').textContent==='0')"), "their box stays dim and shows 0 cards")
        check(await N(pg, ".pots .gone") == 2, "and only their box is dim")
    async def reveal(a, c, close):
        pg = await start("kessel"); await D(pg, *[{"type": t, "seat": s} for t in ("DEAL", "READY") for s in (0, 1)], {"type": "FLIP"}, {"type": "COIN_OK"}, {"type": "DEALT"})
        for _ in range(6):
            g = await G(pg); await D(pg, {"type": "STAND", "seat": g["order"][g["pos"]]})
        await D(pg, {"type": "REVEAL"}, *[{"type": "HAND", "seat": s, "fam": f, "card": v} for s, h in ((0, a), (1, c)) for f, v in zip(("sand", "blood"), h)], {"type": "LOCK", "seat": 0}, {"type": "LOCK", "seat": 1}); await pg.wait_for_timeout(450)
        t = f"{a} against {c}"; said = await pg.evaluate("[...document.querySelectorAll('#motion .gg')].map(e=>e.textContent)"); check(said == (["So Close…"] * 2 if close else []), f"{t}: {'a pause' if close else 'no pause'} {said}")
        if close:
            check(await N(pg, ".splash.l") == 2 and await pg.evaluate("[...document.querySelectorAll('.splash')].every(e=>getComputedStyle(e).opacity==='1'&&[...e.querySelectorAll('.lt,.muted,.tap')].every(x=>getComputedStyle(x).opacity==='0')&&(e.querySelector('.lt')||getComputedStyle(e.querySelector('.sres')).opacity==='0'))"), "nothing shows who won during the pause"); await pg.screenshot(path=str(SHOTS / "motion-m-close.png"))
            await pg.wait_for_timeout(1900); check(await N(pg, ".splash.w") == 1, "then the winner is shown"); await pg.screenshot(path=str(SHOTS / "motion-m-close-end.png"))
        await quiet(pg, t); await pg.wait_for_selector(".splash", state="detached", timeout=4000)
    async def tap():
        pg = await start("kessel"); got = await pg.evaluate("""()=>{const k=(x,y)=>__ks.motion.hold({game:{results:{rows:[{i:0,win:true,e:x},{i:1,win:false,e:y}]}}})>0,e=(sab,diff,pure)=>({sab,diff,pure:!!pure});
          const sh=(v,x,y,how)=>__ks.motion.hold({variant:v,game:{results:{how,rows:[{i:0,win:true,...x},{i:1,win:false,...y},{i:2,win:false,fold:true,total:null}]}}})>0;
          return [k(e(true,0),e(true,0)),k(e(false,2),e(false,2)),k(e(false,1),e(false,2)),k(e(true,0,true),e(true,0)),k(e(true,0),e(false,1)),
           sh('shift',{total:4,off:1},{total:7,off:2},'close'),sh('shift',{total:4,off:1},{total:8,off:3},'close'),sh('shift',{total:4,off:1},{total:4,off:1},'draw'),sh('shift',{total:null},{fold:true,total:null},'fold'),
           sh('spike',{total:1,hand:'Nulrhek'},{total:-2,hand:'Nulrhek'},'hand'),sh('spike',{total:0,hand:'Sabacc'},{total:1,hand:'Nulrhek'},'hand')]}""")
        check(got == [True, True, False, False, False, True, False, False, False, True, False], f"only a hand that is level or one apart counts as close {got}")
        await D(pg, *[{"type": t, "seat": s} for t in ("DEAL", "READY") for s in (0, 1)])
    await asyncio.gather(junk(), reveal((2, 3), (4, 5), True), reveal((2, 3), (1, 6), False), tap())

async def online(b, game):
    port = {"spike": 8970, "shift": 8971, "kessel": 8972}[game]; srv = subprocess.Popen(["node", str(ROOT / "tools" / "devserver.js"), str(port)], stdout=subprocess.PIPE); srv.stdout.readline(); E = {"spike": "SpikeEngine", "shift": "ShiftEngine", "kessel": ""}[game]
    P = []
    try:
        for i in range(4):
            pg = await (await b.new_context(viewport={"width": 395, "height": 755} if i < 3 else {"width": 1024, "height": 768})).new_page(); watch(pg, f"{game} {i}"); await pg.goto(f"http://localhost:{port}/?api=/api"); P.append(pg)
            if i < 3: await pg.click("[data-a=go-profile]"); await pg.fill("input[data-pf=name]", ["Ann", "Bob", "Cat"][i]); await pg.click(f"[data-a=pf-colour] >> nth={i}"); await pg.click("[data-a=pf-save]"); await pg.wait_for_timeout(150)
        A, T = P[0], P[3]; await A.click("[data-a=go-host]"); await A.click(f"[data-a=game][data-g={game}]"); await A.click("[data-a=game-ok]"); await A.click("[data-a=host-go]"); await A.wait_for_selector(".lobby"); code = (await A.evaluate("__ks.net.view"))["session"]["code"]
        for pg in P[1:]:
            await pg.click("[data-a=go-join]")
            for ch in code: await pg.click(f"[data-a=key][data-k='{ch}']")
            if pg is T: await pg.click("[data-a=jrole][data-r=table]")
            await pg.click("[data-a=join-go]"); await pg.wait_for_selector(".lobby")
        async def act(i, a): await P[i].evaluate("a=>{__ks.dispatch(a)}", a)
        async def all_at(js):
            for pg in P: await pg.wait_for_function(js, timeout=12000)
            await A.wait_for_timeout(150)
        async def each(live, g, a):   # one at a time, so no two phones write at once
            for i in live:
                if not g["ps"][i]["ready"]: await act(i, a(i)); await A.wait_for_timeout(350)
        actor = lambda: A.evaluate(f"{E}.actor(__ks.state.game)")
        if game == "kessel":
            await A.click("[data-a=set-open]")
            for _ in range(6): await A.click("[data-a=lstep][data-k=chips][data-d='-1']"); await A.wait_for_timeout(200)
            await A.evaluate("document.querySelector('[data-a=set-open]')?.click()")
        await A.wait_for_timeout(1200); await A.click("[data-a=start]");
        if game == "kessel":
            await all_at("__ks.state")
            for i in range(3): await act(i, {"type": "DEAL", "seat": i}); await A.wait_for_timeout(200); await act(i, {"type": "READY", "seat": i}); await A.wait_for_timeout(200)
        await all_at("__ks.state&&__ks.state.game.phase==='coin'"); await act(0, {"type": "FLIP"}); await all_at("__ks.state.game.coin!=null"); await act(0, {"type": "COIN_OK"}); await all_at("__ks.state.game.phase==='deal'"); d = (await G(A))["dealer"]; await act(d, {"type": "DEALT"})
        if game == "kessel":
            async def turns():
                await all_at("__ks.state.game.phase==='play'")
                while True:
                    g = await G(A)
                    if g["phase"] != "play": break
                    k = g["order"][g["pos"]]; v = await A.evaluate("__ks.net.view.session.version"); await act(k, {"type": "STAND", "seat": k}); await A.wait_for_function("v=>__ks.net.view.session.version>v", arg=v)
                    for pg in P: await pg.wait_for_function("v=>__ks.net.view.session.version>v", arg=v)
                await all_at("__ks.state.game.phase==='preveal'")
            async def hands(l):
                await all_at("__ks.state.game.phase==='reveal'")
                for i, h in l:
                    for f, v in zip(("sand", "blood"), h): await act(i, {"type": "HAND", "seat": i, "fam": f, "card": v}); await A.wait_for_timeout(120)
                    await act(i, {"type": "LOCK", "seat": i}); await A.wait_for_timeout(300)
                await all_at("__ks.state.game.results")
            await turns(); await act(0, {"type": "REVEAL"}); await hands([(0, (3, 3)), (1, (1, 6)), (2, (2, 3))]); g = await G(A); check([q["chips"] for q in g["ps"]] == [2, 0, 1] and g["ps"][1]["out"], "Bob runs out of chips")
            for pg in P: await quiet(pg, "the result"); await pg.evaluate("window.__c=0;new MutationObserver(l=>l.forEach(m=>m.addedNodes.forEach(n=>{if(n.firstChild&&n.firstChild.matches&&n.firstChild.matches('.frost'))__c++}))).observe(document,{childList:true,subtree:true})")
            check(not sum([await N(pg, ".ice") for pg in P]), "nothing freezes while the result is up")
            B = P[1]; await act(0, {"type": "NEXT"}); await T.wait_for_selector("#motion .frost", state="attached"); await T.wait_for_timeout(900); await T.screenshot(path=str(SHOTS / "motion-m-ice-table.png")); await B.screenshot(path=str(SHOTS / "motion-m-ice-own.png")); await all_at("__ks.state.game.phase==='deal'")
            for pg in P: await quiet(pg, "the freeze")
            c = [await pg.evaluate("__c") for pg in P]; check(c == [0, 1, 0, 1], f"carbonite rises on Bob’s phone and at Bob’s seat only {c}"); await T.screenshot(path=str(SHOTS / "motion-m-ice-table-end.png"))
            check("Good Game, Bob" in await B.inner_text(".ice.pg") and not await N(B, ".dealov,[data-a=draw]"), "Bob’s phone says so, with no cards or buttons to play"); check([await N(pg, ".seatc.iced") for pg in P] == [1, 0, 1, 1], "everyone else sees Bob’s seat frozen")
            d = (await G(A))["dealer"]; await act(d, {"type": "DEALT"}); await turns(); await A.wait_for_timeout(300); check(await N(B, ".ice.pg") == 1, "still frozen at the end of the turns"); await B.screenshot(path=str(SHOTS / "motion-m-ice-reveal.png"))
            await B.evaluate("document.querySelectorAll('[data-a=alert-x]').forEach(e=>e.click())"); await B.click("[data-a=reveal]"); await all_at("__ks.state.game.phase==='reveal'"); check(await N(B, ".ice.pg") == 1 and not await N(B, ".seg"), "Bob can still tap Reveal, and then has no hand to enter"); await hands([(0, (3, 3)), (2, (1, 6))])
            check(not sum([await N(pg, ".ice") for pg in P]), "the results are clear of ice"); c = [await pg.evaluate("__c") for pg in P]; check(c == [0, 1, 0, 1], "and it only happened once"); await act(0, {"type": "NEXT"}); await all_at("__ks.state.game.phase==='over'"); return
        if game == "shift":
            await all_at("__ks.state.game.phase==='roll'"); await act(d, {"type": "DICE", "seat": d}); await all_at("__ks.state.game.phase==='select'"); await A.wait_for_timeout(1500)
            for i in range(3): await act(i, {"type": "KEEP", "seat": i, "n": 3}); await A.wait_for_timeout(350)
            await all_at("__ks.state.game.phase==='bet1'")
        else: await all_at("__ks.state.game.phase==='draw'")
        for pg in P: await quiet(pg, "before the fold")
        s = await actor(); n = await T.evaluate(f"document.querySelectorAll('.tcard[data-p=\"{s}\"] .tcb .mb').length")
        for pg in P: await pg.evaluate("window.__c=0;new MutationObserver(l=>l.forEach(m=>m.addedNodes.forEach(n=>{if(n.firstChild&&n.firstChild.matches&&n.firstChild.matches('.cback,.fcard'))__c++}))).observe(document,{childList:true,subtree:true})")
        await P[s].evaluate("document.querySelectorAll('[data-a=alert-x]').forEach(e=>e.click())"); await act(s, {"type": "MOVE", "seat": s, "m": "junk"} if game == "spike" else {"type": "FOLD", "seat": s}); await T.wait_for_selector("#motion .fcard", state="attached"); await T.wait_for_timeout(350); await T.screenshot(path=str(SHOTS / f"motion-m-{game}-table.png")); await P[s].screenshot(path=str(SHOTS / f"motion-m-{game}-own.png"))
        await all_at(f"__ks.state.game.ps[{s}].fold"); 
        for pg in P: await quiet(pg, "the fold")
        c = [await pg.evaluate("__c") for pg in P]; check(n > 0 and c[3] == n and c[s] == n and not any(c[i] for i in range(3) if i != s), f"{n} cards slide away at their seat and on their own phone only {c}")
        check(await T.evaluate(f"(()=>{{const e=document.querySelector('.tcard[data-p=\"{s}\"]');return getComputedStyle(e).opacity==='0.5'&&/^(Folded|Junked)$/.test(e.querySelector('.tcb').textContent)}})()"), "their box on the Table Screen stays dim and says so")
        if game == "shift":   # play on to a close reveal
            for _ in range(30):
                g = await G(A); ph = g["phase"]; live = [i for i in g["order"] if not g["ps"][i]["fold"]]
                if ph in ("bet1", "bet2"): k = await actor(); v = await A.evaluate("__ks.net.view.session.version"); await act(k, {"type": "STAY", "seat": k, "n": 1 if g["bet"] is None else g["bet"]}); await A.wait_for_function("v=>__ks.net.view.session.version>v", arg=v); await A.wait_for_timeout(200)
                elif ph == "shift": await each(live, g, lambda i: {"type": "DRAWN", "seat": i})
                elif ph == "improve": await each(live, g, lambda i: {"type": "ADD", "seat": i, "n": 0})
                elif ph == "reveal": break
                await A.wait_for_timeout(450)
            await all_at("__ks.state.game.phase==='reveal'"); t = g["target"]["v"]; h = await A.evaluate("ShiftEngine.held(__ks.state.game.ps[%d])" % live[0]); held = {i: await A.evaluate("ShiftEngine.held(__ks.state.game.ps[%d])" % i) for i in live}
            for off, i in enumerate(live):   # the first is on the target, the second one away, each from its own shape
                want = t - off if t > 0 else t + off; suit = "ct"[off]; n0 = held[i]; best = next(x for x in combos(n0, want))
                for v in best: await act(i, {"type": "CARD", "seat": i, "card": {"v": v, "s": suit if v else None}, "v": v, "s": suit if v else None}); await A.wait_for_timeout(60)
            for pg in P: await pg.evaluate("window.__say=[];new MutationObserver(l=>l.forEach(m=>m.addedNodes.forEach(n=>{if(n.firstChild&&n.firstChild.matches&&n.firstChild.matches('.gg'))__say.push(n.textContent)}))).observe(document,{childList:true,subtree:true})")
            await A.wait_for_timeout(500); await act(live[0], {"type": "LOCK", "seat": live[0]}); await A.wait_for_timeout(600); await act(live[1], {"type": "LOCK", "seat": live[1]}); await T.wait_for_selector("#motion .gg", state="attached", timeout=8000); await T.wait_for_timeout(1500); await T.screenshot(path=str(SHOTS / "motion-m-hand-to-go.png"))
            check(await T.locator(".r3 .win").count() == 0, "the winner isn’t lit during the pause")
            for pg in P: await quiet(pg, "the close reveal")
            say = [await pg.evaluate("__say") for pg in P]; check(say[3] == ["One Hand to Go…"] * 2 and all(say[i] == (["So Close…"] if i in live else ["It’s Close…"]) for i in range(3)), f"every screen pauses {say}"); check(await T.locator(".r3 .win").count() == 2, "then the winner’s row lights up")
    finally:
        for pg in P: await pg.context.close()   # or they call a server that has gone
        srv.kill()
def combos(n, want):
    """n different cards from -10 to 10 that add up to want"""
    import itertools
    return (c for c in itertools.combinations([v for v in range(-10, 11) if v], n) if sum(c) == want)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); jobs = {"top": lambda: top(b), "spike": lambda: online(b, "spike"), "shift": lambda: online(b, "shift"), "kessel": lambda: online(b, "kessel")}; await asyncio.gather(*[jobs[k]() for k in (sys.argv[1:] or jobs)]); await b.close()
    print("ERRORS", errs); raise SystemExit(bool(errs))
asyncio.run(main())
