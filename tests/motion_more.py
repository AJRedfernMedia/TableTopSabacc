"""Checks folding, close reveals and the carbonite for a player who is out, on Table Top and online (three phones and a Table Screen on the local dev server).
Screenshots go to tests/shots/motion-m-*.png.
Run: python3 tests/motion_more.py [top|spike|shift|kessel|last]   (no name runs all five at once; ends with ERRORS [])"""
import asyncio, pathlib, subprocess, sys
from playwright.async_api import async_playwright
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from motion_fly import WATCH_FRAMES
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
        if close:   # looks at every frame of the pause, and for when it ends
            await pg.evaluate("()=>{" + WATCH_FRAMES + """;window.__p={said:[],solid:false,leak:false};const all=s=>[...document.querySelectorAll(s)],op=e=>getComputedStyle(e).opacity;
              __watch('pause',()=>{const s=all('#motion .gg');if(s.length)__p.said=s.map(e=>e.textContent);return s.length>0});
              __watch('won',()=>{const gg=all('#motion .gg').length;if(gg&&__p.t==null)__p.t=performance.now();if(gg&&performance.now()-__p.t<1200){if(all('.splash.l').length===2&&all('.splash').every(e=>op(e)==='1'))__p.solid=true;
                if(all('.splash').some(e=>all('.lt,.muted,.tap').some(x=>e.contains(x)&&op(x)!=='0')||!e.querySelector('.lt')&&op(e.querySelector('.sres'))!=='0'))__p.leak=true}
               return __p.t!=null&&!gg&&all('.splash.w').length===1&&all('.splash.w .lt').length>0&&all('.splash.w .lt').every(x=>op(x)==='1')})}""")
        await D(pg, {"type": "REVEAL"}, *[{"type": "HAND", "seat": s, "fam": f, "card": v} for s, h in ((0, a), (1, c)) for f, v in zip(("sand", "blood"), h)], {"type": "LOCK", "seat": 0}, {"type": "LOCK", "seat": 1}); await pg.wait_for_timeout(450)
        t = f"{a} against {c}"; said = await pg.evaluate("__p.said" if close else "[...document.querySelectorAll('#motion .gg')].map(e=>e.textContent)"); check(said == (["So Close…"] * 2 if close else []), f"{t}: {'a pause' if close else 'no pause'} {said}")
        if close:
            check(await N(pg, ".splash.l") == 2 and await pg.evaluate("[...document.querySelectorAll('.splash')].every(e=>getComputedStyle(e).opacity==='1'&&[...e.querySelectorAll('.lt,.muted,.tap')].every(x=>getComputedStyle(x).opacity==='0')&&(e.querySelector('.lt')||getComputedStyle(e.querySelector('.sres')).opacity==='0'))"), "nothing shows who won during the pause"); await pg.screenshot(path=str(SHOTS / "motion-m-close.png"))
            await pg.wait_for_function("__when.won!=null"); w = await pg.evaluate("__when"); check(w["won"] - w["pause"] > 1300, f"then the winner is shown {w}"); await pg.screenshot(path=str(SHOTS / "motion-m-close-end.png"))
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
        async def go(i, a):
            """a move, and then every screen has it. Without that wait the next move could come from an old copy of the game, and the server turns it away"""
            v = max([await pg.evaluate("__ks.net.view.session.version") for pg in P]); await act(i, a)
            for pg in P: await pg.wait_for_function("v=>__ks.net.view.session.version>v", arg=v, timeout=12000)
        async def each(live, g, a):   # one at a time, so no two phones write at once
            for i in live:
                if not g["ps"][i]["ready"]: await go(i, a(i))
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
            for i in range(3): await go(i, {"type": "KEEP", "seat": i, "n": 3})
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
                if ph in ("bet1", "bet2"): k = await actor(); await go(k, {"type": "STAY", "seat": k, "n": 1 if g["bet"] is None else g["bet"]})
                elif ph == "shift": await each(live, g, lambda i: {"type": "DRAWN", "seat": i})
                elif ph == "improve": await each(live, g, lambda i: {"type": "ADD", "seat": i, "n": 0})
                elif ph == "reveal": break
                await A.wait_for_timeout(450)
            await all_at("__ks.state.game.phase==='reveal'"); t = g["target"]["v"]; h = await A.evaluate("ShiftEngine.held(__ks.state.game.ps[%d])" % live[0]); held = {i: await A.evaluate("ShiftEngine.held(__ks.state.game.ps[%d])" % i) for i in live}
            for off, i in enumerate(live):   # the first is on the target, the second one away, each from its own shape
                want = t - off if t > 0 else t + off; suit = "ct"[off]; n0 = held[i]; best = next(x for x in combos(n0, want))
                for v in best: await act(i, {"type": "CARD", "seat": i, "card": {"v": v, "s": suit if v else None}, "v": v, "s": suit if v else None}); await A.wait_for_timeout(60)
            for pg in P: await pg.evaluate("window.__say=[];new MutationObserver(l=>l.forEach(m=>m.addedNodes.forEach(n=>{if(n.firstChild&&n.firstChild.matches&&n.firstChild.matches('.gg'))__say.push(n.textContent)}))).observe(document,{childList:true,subtree:true})")
            await T.evaluate("()=>{" + WATCH_FRAMES + ";__watch('pause',()=>document.querySelector('#motion .gg'));__watch('won',()=>document.querySelector('.r3 .win'))}")
            await A.wait_for_timeout(500); await go(live[0], {"type": "LOCK", "seat": live[0]}); await act(live[1], {"type": "LOCK", "seat": live[1]}); await T.wait_for_selector("#motion .gg", state="attached", timeout=8000); await T.wait_for_timeout(1500); await T.screenshot(path=str(SHOTS / "motion-m-hand-to-go.png"))
            await T.wait_for_function("__when.won!=null&&__when.pause!=null"); w = await T.evaluate("__when"); check(w["won"] - w["pause"] > 1300, f"the winner isn’t lit during the pause {w}")
            for pg in P: await quiet(pg, "the close reveal")
            say = [await pg.evaluate("__say") for pg in P]; check(say[3] == ["One Hand to Go…"] * 2 and all(say[i] == (["So Close…"] if i in live else ["It’s Close…"]) for i in range(3)), f"every screen pauses {say}"); check(await T.locator(".r3 .win").count() == 2, "then the winner’s row lights up")
    finally:
        for pg in P: await pg.context.close()   # or they call a server that has gone
        srv.kill()
async def last(b):
    """Carbonite is only for a game that carries on: never when the knock-out ends the game, so never with two players"""
    freeze = """([r,who,out])=>{const k=__ks,g0=k.state.game,g=structuredClone(g0);let s=Object.assign(structuredClone(k.state),{game:g});
      g.results=null;g.order=s.players.map((p,i)=>i).filter(i=>i!==out);g.dealer=g.lead=g.order[0];g.over=false;g.round=1;g.ps.forEach((q,i)=>{q.out=i===out;q.fold=false;q.chips=i===who||i===out?0:5;q.ready=true;q.tokens=q.tokens||[]});
      const go=a=>{const n=(r==='shift'?ShiftEngine:k).reduce(s,a);if(n===s)throw Error('refused '+JSON.stringify(a)+g.phase);s=n},put=()=>{const was=structuredClone(k.state);Object.assign(k.state,structuredClone(s));k.motion.change(was,k.state);k.render()};
      if(r==='kessel'){g.phase='reveal';const H=[[3,3],[1,6],[2,3]];g.ps[who].chips=1;g.ps.forEach(q=>{q.inv=0;q.hand={sand:null,blood:null,locked:false}});for(const i of g.order){['sand','blood'].forEach((f,x)=>go({type:'HAND',seat:i,fam:f,card:(i===who?H[1]:i?H[2]:H[0])[x]}));go({type:'LOCK',seat:i})}}
      else{g.phase='bet2';g.target={v:5,suit:'c'};g.chipsIn=5;g.bet=0;g.raised=null;g.deals=3;g.ps.forEach(q=>{q.keep=q.keep??3;q.acted=false;q.put=0;q.cards=q.cards||[]});for(let n=0;n<3&&s.game.phase==='bet2';n++){const a=ShiftEngine.actor(s.game);if(a!==g.order[0])go({type:'FOLD',seat:a});else go({type:'STAY',seat:a,n:0})}}
      if(!s.game.results)throw Error('no result '+s.game.phase);put();window.__go=()=>{go({type:'NEXT'});put();return [s.game.phase,document.querySelectorAll('.ice').length]};return s.game.ps[who].out}"""
    async def room(game, n, port):
        srv = subprocess.Popen(["node", str(ROOT / "tools" / "devserver.js"), str(port)], stdout=subprocess.PIPE); srv.stdout.readline(); P = []
        try:
            for i in range(n + 1):
                pg = await (await b.new_context(viewport={"width": 395, "height": 755} if i < n else {"width": 1024, "height": 768})).new_page(); watch(pg, f"last {game} {n} {i}"); await pg.goto(f"http://localhost:{port}/?api=/api"); P.append(pg)
                if i < n: await pg.click("[data-a=go-profile]"); await pg.fill("input[data-pf=name]", ["Ann", "Bob", "Cat"][i]); await pg.click(f"[data-a=pf-colour] >> nth={i}"); await pg.click("[data-a=pf-save]"); await pg.wait_for_timeout(150)
            A, T = P[0], P[n]; await A.click("[data-a=go-host]"); await A.click(f"[data-a=game][data-g={game}]"); await A.click("[data-a=game-ok]"); await A.click("[data-a=host-go]"); await A.wait_for_selector(".lobby")
            for pg in P[1:]:
                await pg.click("[data-a=go-join]")
                for ch in (await A.evaluate("__ks.net.view"))["session"]["code"]: await pg.click(f"[data-a=key][data-k='{ch}']")
                if pg is T: await pg.click("[data-a=jrole][data-r=table]")
                await pg.click("[data-a=join-go]"); await pg.wait_for_selector(".lobby")
            await A.wait_for_timeout(1200); await A.click("[data-a=start]")
            for pg in P: await pg.wait_for_function("__ks.state&&__ks.state.game")
            await A.wait_for_timeout(2500)
            for pg in P: await pg.route("**/api**", lambda r: None)   # from here each screen is shown its own copy of the same moves
            async def knock(what, out, ends):
                got = []
                for pg in P:
                    o = await pg.evaluate(freeze, [game, 1, out]); await pg.wait_for_timeout(300); await quiet(pg, "the result"); await pg.evaluate("document.querySelector('.splash')?.click();window.__c=0;window.__o||(window.__o=new MutationObserver(l=>l.forEach(m=>m.addedNodes.forEach(n=>{if(n.firstChild&&n.firstChild.matches&&n.firstChild.matches('.frost'))__c++})))).observe(document,{childList:true,subtree:true})")
                    ph, ice = await pg.evaluate("__go()"); await pg.wait_for_timeout(400); got.append((o, ph == "over", ice > 0, await pg.evaluate("__c") > 0))
                    if ends: await pg.screenshot(path=str(SHOTS / f"motion-m-last-{game}-{n}-{'table' if pg is T else P.index(pg)}.png"))
                    await quiet(pg, "the next screen")
                want = [(True, True, False, False)] * len(P) if ends else [(True, False, pg in (T, P[1]), pg in (T, P[1])) for pg in P]   # the other phones only dim their small box
                check(got == want, f"{game}, {n} players, {what}: " + ("straight to the winner, no carbonite on any screen" if ends else "carbonite at their seat and on their phone") + ("" if got == want else f" {got}"))
            if n == 2: await knock("one is knocked out", None, True)
            else: await knock("the first is knocked out", None, False); await knock("the last rival is knocked out", 2, True)
        finally:
            for pg in P: await pg.context.close()
            srv.kill()
    await asyncio.gather(*[room(g, n, 8973 + k) for k, (g, n) in enumerate((g, n) for g in ("kessel", "shift") for n in (2, 3))])

def combos(n, want):
    """n different cards from -10 to 10 that add up to want"""
    import itertools
    return (c for c in itertools.combinations([v for v in range(-10, 11) if v], n) if sum(c) == want)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); jobs = {"top": lambda: top(b), "spike": lambda: online(b, "spike"), "shift": lambda: online(b, "shift"), "kessel": lambda: online(b, "kessel"), "last": lambda: last(b)}; await asyncio.gather(*[jobs[k]() for k in (sys.argv[1:] or jobs)]); await b.close()
    print("ERRORS", errs); raise SystemExit(bool(errs))
asyncio.run(main())
