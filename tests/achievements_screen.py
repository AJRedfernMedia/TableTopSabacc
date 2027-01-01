"""v0.4.33: the achievements screens and the unlock animation in real pages, against the local dev server.
Profile panel, All Achievements, the detail sheets, then the animation online (two phones), at Table Top (one half only),
with Reduce Motion, and against an older server that has no achievements. Screenshots go to tests/shots/achievements/.
Run: python3 tests/achievements_screen.py   (ends with ERRORS [])"""
import asyncio, json, pathlib, subprocess, urllib.request
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; SHOTS = ROOT / "tests" / "shots" / "achievements"; SHOTS.mkdir(parents=True, exist_ok=True)
PORT = 8977; BASE = f"http://localhost:{PORT}/?api=/api"; ERRORS = []
BOB = "22222222-2222-2222-2222-222222222222"
def check(ok, what, extra=""):
    print("PASS" if ok else "FAIL", what, "" if ok else extra)
    if not ok: ERRORS.append(what)
def post(path, b): urllib.request.urlopen(urllib.request.Request(f"http://localhost:{PORT}{path}", data=json.dumps(b).encode(), method="POST")).read()
def night(pid, n, at, games, game=None, credits=(1000, 1000)):
    st = {"startCredits": 1000, "buyIn": 100, "chips": 8}; st.update({"game": game} if game else {})
    return {"id": f"{n:08d}-0000-0000-0000-000000000000", "ref": f"{n:08d}-1111-0000-0000-000000000000", "kind": "online" if n % 2 else "tabletop", "started_at": at, "ended_at": at, "settings": st,
            "players": [{"pid": pid, "name": "Ann", "colour": "#e8b964", "credits": credits[0], "net": credits[0] - 1000}, {"pid": BOB, "name": "Bob", "colour": "#38cbbb", "credits": credits[1], "net": credits[1] - 1000}],
            "winner": 0 if credits[0] > credits[1] else None, "games": games, "pids": [pid, BOB]}
def kes(rounds, won=True):
    return {"no": 1, "winners": [0 if won else 1], "pot": 200, "rounds": len(rounds), "sat": [False, False], "credits": [1000, 1000], "history": [{"round": k + 1, "tokens": [{"by": 0, "token": t, "target": None}] if t else [],
            "rows": [{"i": 0, "label": l, "win": w, "lost": 0 if w else 1, "chips": 6}, {"i": 1, "label": "1/2, off by 1", "win": not w, "lost": 1, "chips": 5}]} for k, (l, w, t) in enumerate(rounds)]}
def spk(**row): return {"no": 1, "winners": [0], "pot": 300, "sabacc": 0, "rounds": 1, "matches": 2, "sat": [False, False], "credits": [1000, 1000], "history": [{"round": 1, "how": "hand", "rows": [dict({"i": 0, "win": True, "total": 0, "did": ["stand"]}, **row), {"i": 1, "win": False, "total": 3, "did": []}]}]}
# plays Red Lion Shift from wherever it is to Game Over; seat 0 always wins. send(seat) says which pages may act
PLAY = """async seat=>{const K=__ks,wait=ms=>new Promise(r=>setTimeout(r,ms)),L=document.querySelector('#app');
 for(let n=0;n<400;n++){const s=K.state,g=s&&s.game;if(!g||s.screen==='final'||g.phase==='over')return;const mine=i=>seat==null||seat===i,D=a=>K.dispatch(a),ph=g.phase,q=g.ps;
  const R={deal:()=>mine(g.dealer)&&D({type:'DEALT'}),roll:()=>mine(g.dealer)&&D({type:'DICE'}),coin:()=>mine(0)&&D({type:g.coin==null?'FLIP':'COIN_OK'}),aim:()=>[0,1].forEach(i=>mine(i)&&!q[i].ready&&D({type:'AIMED',seat:i})),
   draw:()=>{const i=g.order[g.pos];if(mine(i))D({type:'MOVE',seat:i,m:'stay'})},spike:()=>{if(!g.spike)return mine(g.dealer)&&D({type:'SPIKE'});[0,1].forEach(i=>mine(i)&&!q[i].ready&&D({type:'GO',seat:i}))},
   reveal:()=>{const t=g.target.v,sg=t<0?-1:1;[0,1].forEach(i=>{if(!mine(i)||q[i].ready)return;const c=i===0?(t===0?[[3,'c'],[-3,'c']]:[[t-sg,'c'],[sg,'c']]):[[-sg*9,'t'],[-sg*8,'s']];if(q[i].cards.length<2)D({type:'CARD',seat:i,v:c[q[i].cards.length][0],s:c[q[i].cards.length][1]});else D({type:'LOCK',seat:i})})},
   result:()=>mine(0)&&D({type:'NEXT'})};R[ph]&&R[ph]();await wait(seat==null?5:60)}}"""
async def main():
    srv = subprocess.Popen(["node", str(ROOT / "tools" / "devserver.js"), str(PORT)], stdout=subprocess.PIPE); srv.stdout.readline()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            async def phone(name, **kw):
                pg = await (await b.new_context(viewport={"width": 395, "height": 755}, device_scale_factor=2, **kw)).new_page(); pg.set_default_timeout(8000)
                pg.on("console", lambda m: ERRORS.append(f"{name}: {m.text}") if m.type == "error" else None); pg.on("pageerror", lambda e: ERRORS.append(f"{name}: {e}"))
                await pg.goto(BASE); await pg.click("[data-a=go-profile]"); await pg.fill("input[data-pf=name]", name); await pg.click("[data-a=pf-save]"); await pg.wait_for_timeout(300)
                return pg, await pg.evaluate("__ks.net.profile.pid")
            async def shot(pg, n): await pg.evaluate("document.fonts.ready"); await pg.screenshot(path=str(SHOTS / f"{n}.png"))
            async def fits(pg, what):
                bad = await pg.evaluate("[...document.querySelectorAll('.pane *,.sheet *')].filter(e=>!(e instanceof SVGElement)&&getComputedStyle(e).display!=='inline'&&e.scrollWidth>e.clientWidth+1).map(e=>e.className+':'+e.textContent.slice(0,20))")
                check(not bad, f"{what}: nothing is cut off", bad)
            A, aid = await phone("Ann")
            await A.click("[data-a=go-profile]"); await A.wait_for_selector(".achp"); check("None yet" in await A.inner_text(".achp"), "a new profile says how to earn the first"); await shot(A, "01-empty")
            check(await A.locator(".achv").count() == 0, "nothing plays when nothing is new"); await A.click("[data-a=pf-back]")
            # a few finished nights, as if played before achievements arrived
            S = "Sabacc (3’s)"
            for i in range(10): post("/__night", night(aid, 10 + i, f"2026-{i // 4 + 9:02d}-{i % 4 * 7 + 1:02d}T22:00:00Z", [kes([(S, True, "refund"), ("1/2, off by 1", False, None), (S, True, "embargo"), ("Cheap Sabacc", True, None)])], credits=(1200, 800)))
            post("/__night", night(aid, 30, "2026-12-20T22:00:00Z", [kes([("Pure Sabacc", False, None), ("Cheap Sabacc", True, None), ("Cheap Sabacc", True, "immunity"), (S, True, None)])]))
            post("/__night", night(aid, 31, "2026-12-27T22:00:00Z", [spk(hand="Fleet")], "spike"))
            await A.click("[data-a=go-profile]"); await A.wait_for_selector(".achv"); await A.wait_for_timeout(4200); await shot(A, "02-several")
            t = await A.inner_text(".achv"); n = len({(x["id"]) for x in await A.evaluate("__ks.net.ach?__ks.net.ach.news:[]")})
            check(f"{n} Achievements Earned" in t and f"Plus {n - 4} more" in t and "Tap to Continue" in t, "older nights: several together, four shown", t)
            await A.click(".achv"); await A.wait_for_timeout(400); check(await A.locator(".achv").count() == 0, "a tap closes it")
            await shot(A, "03-profile"); await fits(A, "Profile"); lat = await A.evaluate("[...document.querySelectorAll('.latest .ach')].map(e=>[e.querySelector('b').textContent,e.querySelector('small').textContent])")
            check(len(lat) == 4 and lat[0][1] == "27 Dec 2026" or lat[0][1] == "27 Dec", "the newest four, newest first, with dates", lat)
            await A.click("[data-a=pf-back]"); await A.click("[data-a=go-profile]"); await A.wait_for_timeout(1200); check(await A.locator(".achv").count() == 0, "it plays once only")
            # All Achievements
            await A.click("[data-a=ac-open]"); await A.wait_for_selector(".achpage"); await shot(A, "04-all"); await fits(A, "All Achievements")
            check(await A.locator(".agrid").count() == 1 and await A.locator(".fh").count() == 6, "six sections, only Every Game open")
            for g in ["kessel", "shift", "redlion", "spike", "secret"]:
                y = await A.evaluate(f"document.querySelector('.fh[data-g={g}]').getBoundingClientRect().top"); await A.click(f".fh[data-g={g}]"); await A.wait_for_timeout(60); await fits(A, g); await shot(A, f"05-{g}")
                r = await A.evaluate(f"(()=>{{const b=document.querySelector('.fh[data-g={g}]').getBoundingClientRect(),p=document.querySelector('.achpage').getBoundingClientRect();return [document.querySelectorAll('.agrid').length,b.top>=p.top-1&&b.bottom<=p.bottom+1]}})()")
                check(r == [2 if g == 'secret' else 1, True], f"opening {g} closes the last, and stays on screen", r)
            sec = await A.evaluate("[...document.querySelector('.agrid').querySelectorAll('.ach b')].map(e=>e.textContent)"); ach = await A.evaluate("__ks.net.ach"); check(len(sec) == 9 and sec.count("Secret") == 9 - len(ach["secrets"]) and "Order 66" in sec, "found secrets have names, the rest don’t", sec)
            x = await A.inner_text(".fold:has(.xtra)"); head = await A.inner_text(".achpage .stats"); check("Extra" in x and "Foundling" in x and "Extras aren’t part" in x and f"{len(ach['secrets'])} of 9 + Extra" in x and f"{len(ach['secrets'])}/9" in head, "the extra has its own row and isn’t in the total", [x, head])
            six = json.loads(subprocess.check_output(["node", "-e", "console.log(JSON.stringify(require('./server/secrets.js')))"], cwd=ROOT)); was = await A.evaluate("JSON.stringify(__ks.net.ach.extras)")
            await A.evaluate("l=>{__ks.net.ach.extras=l.filter(s=>s.extra).map(s=>({...s,at:'2027-11-17T22:00:00Z',k:'online',w:['Bob']}));__ks.render()}", six); await A.set_viewport_size({"width": 395, "height": 1250}); await fits(A, "every extra"); await shot(A, "05-extras"); await A.set_viewport_size({"width": 395, "height": 755})
            check("of 9 + 6 Extras" in await A.inner_text(".fold:has(.xtra)") and await A.locator(".xtra + .agrid .ach").count() == 6, "six extras together")
            await A.evaluate("t=>{__ks.net.ach.extras=JSON.parse(t);__ks.render()}", was)
            html = await (await A.context.request.get(f"http://localhost:{PORT}/index.html")).text()
            check(not [x["name"] for x in six if x["name"] in html or x["how"] in html or x["art"][:60] in html], "the page itself never names a secret")
            for idx, (g, i) in enumerate([("secret", "order-66"), ("secret", "foundling"), ("secret", "?"), ("kessel", "on-a-roll"), ("all", "regular"), ("kessel", "cheap-shot"), ("shift", "suits-you")]):
                if not await A.locator(f'.ach[data-id="{i}"]').count(): await A.click(f".fh[data-g={g}]")
                top = await A.evaluate("document.querySelector('.achpage').scrollTop"); await A.click(f'.ach[data-id="{i}"] >> nth=0'); await A.wait_for_selector(".asheet"); await fits(A, i); await shot(A, f"06-sheet-{idx}")
                sh = await A.evaluate("(()=>{const e=document.querySelector('.asheet');return [e.innerText,e.scrollHeight<=e.clientHeight+1,document.querySelector('.achpage').scrollTop]})()")
                check(sh[1] and sh[2] >= 0, f"{i}: the sheet fits", sh); print("  ", sh[0].replace("\n", " | "))
                await A.click("[data-a=ac-x]")
            await A.click("[data-a=ac-back]"); await A.wait_for_selector(".achp"); await A.click("[data-a=pf-back]")
            # online: two phones play Red Lion Shift; Bob's has Reduce Motion on
            B, bid = await phone("Bo", reduced_motion="reduce"); await A.click("[data-a=go-host]"); await A.click("[data-a=game][data-g=redlion]"); await A.click("[data-a=game-ok]"); await A.click("[data-a=host-go]"); await A.wait_for_selector(".lobby")
            code = await A.evaluate("__ks.net.view.session.code"); await A.evaluate("__ks.net.view"); await B.click("[data-a=go-join]")
            for ch in code: await B.click(f"[data-a=key][data-k='{ch}']")
            await B.click("[data-a=join-go]"); await B.wait_for_selector(".lobby"); await A.wait_for_timeout(1100)
            api = lambda op, **k: A.evaluate("async([op,k])=>{const n=__ks.net;const r=await fetch('/api',{method:'POST',body:JSON.stringify({op,sid:n.sid,pid:n.profile.pid,key:n.profile.key,games:['shift','redlion','spike'],...k})});return r.json()}", [op, k])
            await api("lobby.settings", settings={"game": "redlion", "startCredits": 1000, "buyIn": 100, "betting": False}); await A.wait_for_timeout(1100)
            await A.click("[data-a=start]"); await B.wait_for_function("__ks.state")
            await asyncio.gather(A.evaluate(PLAY, 0), B.evaluate(PLAY, 1)); await A.wait_for_selector(".achv"); await A.wait_for_timeout(700); await shot(A, "07-online-flip"); await A.wait_for_timeout(3600); await shot(A, "08-online")
            t = await A.inner_text(".achv"); check("Leader of the Pride" in t and "Steady Paw" in t, "online: the winner’s phone shows what was just earned", t)
            runs = await A.evaluate("document.querySelector('.achv').getAnimations({subtree:true}).length"); await A.evaluate("__ks.render()"); check(runs == await A.evaluate("document.querySelector('.achv').getAnimations({subtree:true}).length"), "a redraw doesn’t touch it")
            await B.wait_for_selector(".achv"); await B.wait_for_timeout(400); t = await B.inner_text(".achv"); await shot(B, "08b-extra"); check("Extra Secret Found" in t and "Foundling" in t and "Winning" not in t and "Leader of the Pride" not in t, "the other phone shows only the extra, for their first finished game", t)
            await B.click(".achv"); await B.wait_for_timeout(300); check(await B.locator(".achv").count() == 0, "and a tap closes it")
            await A.click(".achv"); await A.wait_for_timeout(300); await A.click("[data-a=endnight]"); await A.click("[data-a=yes]"); await B.wait_for_selector(".achv"); await B.wait_for_timeout(400); await shot(B, "09-reduced")
            t = await B.inner_text(".achv"); n = await B.evaluate("document.querySelector('.achv').getAnimations({subtree:true}).length"); check("Bronze Achievement" in t and "Regular" in t and n <= 1, "the end of the night, with Reduce Motion: a short fade only", [t, n])
            await B.click(".achv"); await B.wait_for_timeout(300); check(await B.locator(".achv").count() == 0, "and a tap closes it")
            news = await B.evaluate("fetch('/api',{method:'POST',body:JSON.stringify({op:'profile.get',pid:__ks.net.profile.pid,key:__ks.net.profile.key,extras:true})}).then(r=>r.json()).then(r=>r.profile.achievements.news)"); check(news == [], "the server knows it has been shown", news)
            # Table Top: Cy's phone, a guest as Player 2
            C, cid = await phone("Cy"); await C.click("[data-a=go-table],[data-a=new],[data-a=tabletop] >> nth=0") if await C.locator("[data-a=go-table],[data-a=new],[data-a=tabletop]").count() else None
            await C.evaluate("p=>{__ks.tt.night={gid:null,as:null,from:null,log:[],dirty:false};__ks.dispatch({type:'START',variant:'redlion',players:[{name:'Cy',pid:p.pid,colour:p.colour,avatar:null},{name:'Dot',colour:'#38cbbb'}],settings:{game:'redlion',startCredits:1000,buyIn:100,betting:false,raise:false,colours:'gold'}})}", await C.evaluate("__ks.net.profile"))
            await C.evaluate("""()=>{const d=document.querySelector('[data-a=resume],[data-a=continue],[data-a=game-on]');if(d)d.click()}""")
            check(await C.locator("#app section[data-seat='1']").count() == 1, "Table Top is on the screen", await C.evaluate("document.querySelector('#app').innerText.slice(0,200)"))
            # the dice always match here, so the game earns two secrets every time: a secret can't be tapped away until it has been revealed (2.1 seconds)
            await C.evaluate("()=>{const g=crypto.getRandomValues.bind(crypto);crypto.getRandomValues=a=>__ks.state.game&&__ks.state.game.phase==='spike'?a.fill(9):g(a)}")
            await C.evaluate(PLAY, None); await C.wait_for_selector(".achv"); await C.wait_for_timeout(3200); await shot(C, "10-table-top")
            r = await C.evaluate("(()=>{const a=document.querySelectorAll('.achv'),x=a[0].getBoundingClientRect(),h=document.querySelector('#app section[data-seat=\"0\"]').getBoundingClientRect();return [a.length,Math.abs(x.top-h.top)<2&&Math.abs(x.height-h.height)<2,[...a[0].querySelectorAll('.av-txt,.av-tap')].every(e=>{const q=e.getBoundingClientRect();return q.top>=x.top&&q.bottom<=x.bottom+1})]})()"); check(r == [1, True, True], "it stays on that player’s half", r)
            seen = [await C.inner_text(".achv b")]
            for n in range(8):
                await C.evaluate("document.querySelector('.achv').click()"); await C.wait_for_timeout(600)
                if n == 0: await C.evaluate("document.querySelector('.achv').click()"); await C.wait_for_timeout(200); early = await C.inner_text(".achv b")
                await C.wait_for_timeout(1700)
                if not await C.locator(".achv").count(): break
                seen.append(await C.inner_text(".achv b"))
            check(early == seen[1] and {"Where the Fun Begins", "Foundling"} == set(seen[:2]), "two secrets in one game: a quick second tap doesn’t skip the reveal", [early, seen])
            check(len(seen) == len(set(seen)) >= 3 and not await C.locator(".achv").count(), "one after another, each once", seen); print("  ", seen)
            await C.evaluate("__ks.render()"); await C.wait_for_timeout(1700); check(not await C.locator(".achv").count(), "and never again for the same game")
            # Player 2's half is upside down, and both halves can play at once; then small and tall phones
            await C.evaluate("[0,1].forEach(seat=>__ks.unlock.show([{id:seat?'on-a-roll':'regular',lv:seat?5:3}],{seat,from:'game'}))"); await C.wait_for_timeout(5000); await shot(C, "12-both-halves")
            r = await C.evaluate("[...document.querySelectorAll('.achv')].map(e=>[e.querySelector('b').getBoundingClientRect().top>e.querySelector('i').getBoundingClientRect().top,getComputedStyle(e).transform!=='none'])"); check(r == [[True, False], [False, True]], "Player 2’s is turned to face them", r)
            await C.evaluate("document.querySelectorAll('.achv').forEach(e=>e.click())"); await C.wait_for_timeout(400)
            for w, h in ((375, 620), (430, 900), (1024, 768)):
                await C.set_viewport_size({"width": w, "height": h})
                await C.evaluate("__ks.unlock.show(['regular','on-a-roll','leader-of-the-pride','card-collector','jackpot','cheap-shot'].map((id,i)=>({id,lv:2})),{})"); await C.wait_for_timeout(4300); await shot(C, f"13-several-{w}")
                r = await C.evaluate("(()=>{const q=[...document.querySelectorAll('.achv .av-txt>*,.achv .av-tap')].map(e=>{const r=document.createRange();r.selectNodeContents(e);return [e.textContent,r.getBoundingClientRect()]});const bad=[];q.forEach(([t,a],i)=>{if(a.left<0||a.right>innerWidth||a.bottom>innerHeight)bad.push('off '+t);q.slice(i+1).forEach(([u,b])=>{if(a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-5&&b.top<a.bottom-5)bad.push(t+' / '+u)})});return bad})()"); check(not r, f"several at {w} x {h}: no words overlap or leave the screen", r)
                await C.evaluate("document.querySelector('.achv').click()"); await C.wait_for_timeout(300)
            # an older server: no achievements in its answers
            O, oid = await phone("Ola")
            async def old(route):
                r = await route.fetch(); j = await r.json()
                if "profile" in j: j["profile"].pop("achievements", None)
                j.pop("unlocked", None); await route.fulfill(response=r, body=json.dumps(j))
            await O.route("**/api**", old); await O.click("[data-a=go-profile]"); await O.wait_for_timeout(700)
            check(await O.locator(".achp").count() == 0 and await O.locator("text=Manage Profile").count() == 1, "an older server: Profile looks as it did before"); await shot(O, "11-old-server")
            await b.close()
    finally: srv.terminate()
    print("ERRORS", ERRORS)
asyncio.run(main())
