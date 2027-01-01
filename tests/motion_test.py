"""Checks the animations (src/motion.js) on Table Top: each starts once from its event, survives a redraw, never shows a dice result
early, never blocks a tap, leaves nothing behind, and gives way to Reduce Motion. Also the Home Screen logo shuffle.
Screenshots go to tests/shots/motion-*.png. Run: python3 tests/motion_test.py (ends with ERRORS [])"""
import asyncio, pathlib
from playwright.async_api import async_playwright
from motion_fly import FLY, WATCH_FRAMES
ROOT = pathlib.Path(__file__).resolve().parent.parent; SHOTS = ROOT / "tests" / "shots"; SHOTS.mkdir(exist_ok=True); errs = []
def check(ok, what):
    print("PASS" if ok else "FAIL", what)
    if not ok: errs.append(what)
NAMES = "[{name:'AJ',colour:'#e8b964'},{name:'Sam',colour:'#5ab4e8'}]"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        async def page(**k):
            pg = await (await b.new_context(viewport={"width": 395, "height": 755}, **k)).new_page(); pg.set_default_timeout(5000)
            pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
            await pg.add_init_script("addEventListener('DOMContentLoaded',()=>{" + FLY + ";" + WATCH_FRAMES + "})"); await pg.goto((ROOT / "index.html").as_uri()); return pg
        D = lambda pg, *a: pg.evaluate("l=>l.forEach(a=>__ks.dispatch(a))", list(a))
        G = lambda pg: pg.evaluate("__ks.state.game")
        run = lambda pg: pg.evaluate("__ks.motion.running")
        shot = lambda pg, n: pg.screenshot(path=str(SHOTS / f"motion-{n}.png"))
        async def quiet(pg, what):
            for _ in range(60):
                if not await run(pg): break
                await pg.wait_for_timeout(50)
            check(await pg.evaluate("__ks.motion.running===0&&!document.querySelectorAll('#motion>*').length"), f"{what}: ends and leaves nothing behind")
        async def start(pg, variant):
            """a new night through the real screens, so the page is on the game"""
            await pg.click("[data-a=play]")
            if variant != "kessel": await pg.click(f"[data-g={variant}]")
            else: await pg.click("[data-g=kessel]")
            for _ in range(4):
                if await pg.query_selector("[data-name='0']"): break
                await pg.click("[data-a=sh-names]" if await pg.query_selector("[data-a=sh-names]") else ".row .btn.primary")
            await pg.fill("[data-name='0']", "AJ"); await pg.fill("[data-name='1']", "Sam"); await pg.click("[data-a=confirm-names]")

        async def flew(pg, what, a, b):
            f = await pg.evaluate("(()=>{const f=__fly;__fly=[];return f})()"); check(bool(f) and all(x[0].startswith(a) and b in x[1] for x in f), f"{what}: chips start and land on something you can see {f[:1]}")

        # ---- the logo
        pg = await page()
        box = lambda: pg.evaluate("(()=>{const r=document.querySelector('.home .logo').getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()")
        b0 = await box(); check(await run(pg) == 4, "opening: the logo fans out"); await quiet(pg, "opening")
        await pg.click("[data-a=go-guide]"); await pg.click("[data-a=title]"); check(await run(pg) == 0, "coming back Home does not play it again")
        await pg.evaluate("__ks.MOTION.logoFirst=300;__ks.MOTION.logoEvery=2500"); order = "[...document.querySelectorAll('.home .logo>g use')].map(u=>u.getAttribute('href')).join()"
        await pg.evaluate("""()=>{const R=()=>__ks.motion.running,turned=()=>%s==='#ks-blood,#ks-sand';addEventListener('pointerdown',()=>{__watch('start',()=>R()===2);__watch('turned',()=>{if(!turned())return false;const r=document.querySelector('.home .logo').getBoundingClientRect();window.__box=[r.x,r.y,r.width,r.height];return true});
          __watch('end',()=>__when.turned!=null&&R()===0&&!turned());__watch('again',()=>__when.end!=null&&R()===2)},{capture:true,once:true})}""" % order); await pg.mouse.click(200, 5)
        await pg.wait_for_function("__when.start!=null"); await shot(pg, "logo-1"); await pg.wait_for_function("__when.again!=null", timeout=9000); w = await pg.evaluate("__when")
        check(w["start"] > 280, f"the cards shuffle once nobody has touched the screen, and not straight away {w}"); check(w["start"] < w["turned"] < w["end"], "Sand passes over Blood, and the logo ends exactly as it was"); check(await pg.evaluate("__box") == b0, "the logo keeps its size and place")
        check(w["again"] > w["end"], "and shuffles again later"); await pg.mouse.click(200, 5); check(await run(pg) == 0 and await pg.evaluate(order) == "#ks-sand,#ks-blood", "a touch stops the shuffle and tidies up")
        await pg.click("[data-a=go-guide]"); await pg.wait_for_timeout(600); check(await run(pg) == 0, "no shuffle on other screens")
        await pg.click("[data-a=title]")

        # ---- Corellian Spike: Sabacc Shift!, chips and an early tap
        await start(pg, "spike"); await D(pg, {"type": "FLIP"}, {"type": "COIN_OK"}, {"type": "DEALT"})
        g = await G(pg)
        while g["phase"] == "draw":
            await D(pg, {"type": "MOVE", "seat": g["order"][g["pos"]], "m": "stand"}); g = await G(pg)
        check(g["phase"] == "bet", "the bets come next"); act = await pg.evaluate("SpikeEngine.actor(__ks.state.game)"); await quiet(pg, "before the bet")
        pot = g["pot"]; await pg.evaluate("__made={};0"); pots = "[...document.querySelectorAll('.pots .pot:not(.sp) b')].map(e=>+e.textContent.replace(',',''))"
        first = await pg.evaluate("async s=>{document.querySelector(s).click();await new Promise(requestAnimationFrame);return %s}" % pots, f'section[data-seat="{act}"] [data-a=rl-bet]'); await pg.wait_for_timeout(250)
        check(await pg.evaluate("__made.coin1") == 3, "a bet: three chips fly"); await shot(pg, "bet"); await flew(pg, "a bet", "credits 850", "pot")
        check(first == [pot, pot], "the pot waits for them, on both halves")
        await quiet(pg, "a bet"); check(await pg.evaluate(pots) == [pot + 25, pot + 25], "then shows the new total")
        await pg.click(f'section[data-seat="{1-act}"] [data-a=rl-bet]'); g = await G(pg); check(g["phase"] == "spike", "the Spike dice come next"); await quiet(pg, "the match")
        await pg.evaluate("window.__g=crypto.getRandomValues;crypto.getRandomValues=a=>a.fill(9);window.__r=Math.random;Math.random=()=>.6"); dl = g["dealer"]
        face = "[...document.querySelectorAll('#motion .fc>span')].some(s=>s.innerHTML.includes('#i-v-'+__ks.state.game.spike[0]+'\"'))"
        await pg.evaluate("()=>{__watch('face',()=>__ks.state.game.spike&&" + face + ");__watch('roll',()=>{const n=document.querySelectorAll('#motion .cubew').length;if(n)window.__roll=[n,document.querySelector('section[data-seat=\"0\"] .say').innerText,[...document.querySelectorAll('.spk .die')].every(d=>getComputedStyle(d).visibility==='hidden')];return n>0})}")
        await pg.click(f'section[data-seat="{dl}"] [data-a=rl-spike]'); await pg.evaluate("Math.random=__r;delete crypto.getRandomValues")
        g = await G(pg); check(g["spike"][0] == g["spike"][1], "a matching roll")
        t = lambda s: pg.inner_text(f'section[data-seat="{s}"] .say')
        await pg.wait_for_function("__when.roll!=null"); first = await pg.evaluate("__roll"); await pg.wait_for_timeout(330); await shot(pg, "roll"); check(first[0] == 4, "two cubes roll on each half")
        await pg.wait_for_function("__when.face!=null"); seen = await pg.evaluate("__when.face"); check(seen > 440, f"the result only goes on the cubes for the last quarter turn ({seen:.0f} ms)"); check(first[1:] == ["Rolling…", True], f"and is not on the screen {first}")
        await pg.wait_for_function("document.querySelector('#motion .ring')"); await pg.wait_for_timeout(240); check("Sabacc Shift" in await t(0), "Sabacc Shift! follows the landing"); await shot(pg, "shift"); await quiet(pg, "Sabacc Shift!")
        check(await pg.evaluate("document.querySelectorAll('.spk.hit').length") == 2, "the matching dice stay lit")
        await pg.click('section[data-seat="0"] [data-a=rl-go]'); await pg.click('section[data-seat="1"] [data-a=rl-go]')
        # a win by Junk, then the pot pays out
        g = await G(pg); a = g["order"][g["pos"]]; cr = await pg.evaluate("__ks.state.players.map(p=>p.credits)"); await D(pg, {"type": "MOVE", "seat": a, "m": "junk"}); w = 1 - a
        await pg.wait_for_timeout(300); check(await pg.locator(f'section[data-seat="{w}"] .splash .lt').count() == 6, "Winner rises letter by letter"); await shot(pg, "win")
        crn = lambda: pg.evaluate(f"+document.querySelector('section[data-seat=\"{w}\"] .crn').textContent.replace(',','')")
        check(await crn() == cr[w], "the winner’s credits wait for the pot"); await pg.click(f'section[data-seat="{w}"] .splash'); check(await pg.locator(f'section[data-seat="{w}"] .splash').count() == 0, "one tap closes it at once")
        pots = lambda: pg.evaluate("[...document.querySelectorAll('.pots .mc.pot b')].map(e=>+e.textContent.replace(',',''))"); was = await pots(); check(was[0] > 0 and was[1] > 0 and was[:2] == was[2:], f"the result still shows what is in both pots {was}")
        first, frames = await pg.evaluate("""async w=>{__fly=[];const num=e=>+e.textContent.replace(',',''),pots=()=>[...document.querySelectorAll('.pots .mc.pot b')].map(num),out=[],s=performance.now();document.querySelector(`section[data-seat="${w}"] [data-a=next]`).click();
          const first=num(document.querySelector(`section[data-seat="${w}"] .crn`));do{await new Promise(requestAnimationFrame);out.push(pots())}while(out[out.length-1][0]>was0()&&performance.now()-s<3000);return [first,out];function was0(){return out[0][0]*.4}}""", w)
        mid = next((f for f in frames if 0 < f[0] < was[0] and 0 < f[2] < was[0]), None); check(mid is not None, f"the Game Pot goes down as the credits leave, on both halves {mid}"); await shot(pg, "payout"); await flew(pg, "the payout", "mc pot", "credits"); check(first == cr[w], f"Game Over starts from the old credits {first}"); await quiet(pg, "the pot pays out")
        check(await crn() == await pg.evaluate(f"__ks.state.players[{w}].credits"), "and ends on the new credits"); check(await pg.evaluate("__ks.state.game.phase") == "over", "still Game Over")
        check(await pots() == [0, was[1], 0, was[1]], "the Game Pot ends empty and the Sabacc Pot carries over"); check(f"{was[0]} credits" in await pg.inner_text(f'section[data-seat="{w}"] .half, section[data-seat="{w}"]'), "the words still say what was won")
        # the same win with the Sabacc Pot as well
        await pg.evaluate(f"(()=>{{const s=__ks.state,g=s.game;g.phase='result';g.took=g.sabacc;s.night.sabacc=0;s.players[{w}].credits+=g.took;__ks.render()}})()"); check(await pots() == was, "back on the result, both pots are full")
        await pg.evaluate("for(let i=0;i<2;i++)document.querySelector('.splash')?.click()"); await pg.evaluate("s=>{__fly=[];const now=()=>[...document.querySelectorAll('.pots .mc.pot b')].map(e=>+e.textContent.replace(',',''));__watch('mid',()=>{const p=now();window.__mid=p;return p[0]>0&&p[0]<s[0]&&p[1]>0&&p[1]<s[1]})}", was); await pg.click(f'section[data-seat="{w}"] [data-a=next]'); await pg.wait_for_function("__when.mid!=null"); mid = await pg.evaluate("__mid"); await shot(pg, "payout-both"); check(0 < mid[0] < was[0] and 0 < mid[1] < was[1], f"both pots go down {mid}")
        await flew(pg, "both pots pay", "mc pot", "credits"); await quiet(pg, "both pots pay"); check(await pots() == [0, 0, 0, 0], "both pots end empty")
        await pg.evaluate("__made={};0"); await D(pg, {"type": "END_NIGHT"}); await pg.wait_for_timeout(700); await shot(pg, "night"); check(await pg.evaluate("__made.bit") == 26, "one shower at the end of the night, for the winner"); await quiet(pg, "the end of the night")
        await pg.context.close()

        # ---- Kessel: a draw, a Shift Card, the Impostor dice, a big win
        pg = await page(); await start(pg, "kessel"); await D(pg, {"type": "DEAL", "seat": 0}, {"type": "DEAL", "seat": 1}, {"type": "READY", "seat": 0}, {"type": "READY", "seat": 1}, {"type": "FLIP"}, {"type": "COIN_OK"}, {"type": "DEALT"})
        g = await G(pg); a = g["order"][0]; await quiet(pg, "before the draw"); got = await pg.evaluate("""async a=>{const look=()=>[document.querySelectorAll('#motion .coin1').length,document.querySelectorAll(`.potrow [data-p="${a}"] .mp i:not(.e)`).length],f=()=>new Promise(requestAnimationFrame);
          document.querySelector(`section[data-seat="${a}"] [data-a=draw]`).click();await f();const one=look();await f();window.__n=0;const o=Element.prototype.animate;Element.prototype.animate=function(){if(this.matches('.coin1'))window.__n++;return o.apply(this,arguments)};__ks.render();__ks.render();return [one,look()]}""", a)
        await shot(pg, "draw"); await flew(pg, "a draw", "chips 8", "mp"); check(got[0] == [1, 0], f"a draw: one chip flies, and its place fills when it lands {got[0]}"); check(got[1] == [1, 0], f"a redraw half way through carries on, without a second chip {got[1]}")
        await quiet(pg, "a draw"); check(await pg.evaluate(f"document.querySelectorAll('.potrow [data-p=\"{a}\"] .mp i:not(.e)').length") == 2, "and is filled on both halves"); check(await pg.evaluate("__n") == 0, "nothing plays twice")
        g = await G(pg); a = g["order"][g["pos"]]; tk = "immunity"; await pg.evaluate("([a,t])=>{__ks.state.game.ps[a].tokens=[{id:t,used:false}]}", [a, tk])   # a card that can always be played: a Refund needs chips in the pot
        await pg.evaluate("__made={};0"); await D(pg, {"type": "TOKEN", "seat": a, "id": tk, "target": 1 - a}); await pg.wait_for_timeout(150); await shot(pg, "card"); check(await pg.evaluate("__made.tback") == 2, "a Shift Card flies in face down on both halves"); await quiet(pg, "a Shift Card")
        for _ in range(9):
            g = await G(pg)
            if g["phase"] != "play": break
            await D(pg, {"type": "STAND", "seat": g["order"][g["pos"]]})
        await D(pg, {"type": "REVEAL"}, {"type": "HAND", "seat": 0, "fam": "sand", "card": "sylop"}, {"type": "HAND", "seat": 0, "fam": "blood", "card": "sylop"}, {"type": "LOCK", "seat": 0}, {"type": "HAND", "seat": 1, "fam": "sand", "card": "imp"}, {"type": "HAND", "seat": 1, "fam": "blood", "card": 3}, {"type": "CARDS", "seat": 1})
        fraud = await pg.evaluate("!!__ks.state.game.fx.fraud")
        if not fraud:
            await pg.evaluate("""()=>{__made={};__watch('imp',()=>{const n=document.querySelectorAll('#motion .cubew').length;if(n)window.__imp=[n,document.querySelectorAll('section[data-seat="1"] [data-a=die]').length];return n>0})}"""); await pg.click('section[data-seat="1"] [data-a=roll]'); await pg.wait_for_function("__when.imp!=null"); await pg.wait_for_timeout(250); await shot(pg, "impostor"); check(await pg.evaluate("__imp") == [2, 0] and await pg.evaluate("__made.cubew") == 2, "Impostor dice roll as cubes, and can’t be chosen before they land")
            await pg.wait_for_selector('section[data-seat="1"] [data-a=die]'); check(await pg.locator("#motion .cubew").count() == 0, "the real dice take their place"); await pg.click('section[data-seat="1"] [data-a=die]')
        await pg.evaluate("__made={};0"); await D(pg, {"type": "LOCK", "seat": 1}); await pg.wait_for_timeout(600); await shot(pg, "pure")
        won = await pg.evaluate("__ks.state.game.results.rows.find(r=>r.i===0).win")
        if won: check(await pg.evaluate("__made.shard") == 14, "Pure Sabacc gets the bigger win"); check(await pg.locator('section[data-seat="1"] .splash .lt').count() == 0, "the Loser screen only fades")
        await pg.wait_for_timeout(1700); await pg.wait_for_function("!document.querySelector('.splash')"); check(await pg.locator(".splash").count() == 0, "the result screen still closes after 2 seconds"); await quiet(pg, "a big win"); await pg.context.close()

        # ---- Reduce Motion
        pg = await page(reduced_motion="reduce"); check(await run(pg) == 0, "Reduce Motion: the logo stays still"); await pg.evaluate("__ks.MOTION.logoFirst=100"); await pg.mouse.click(200, 5); await pg.wait_for_timeout(400); check(await run(pg) == 0, "Reduce Motion: no shuffle")
        await start(pg, "shift"); await D(pg, {"type": "FLIP"}, {"type": "COIN_OK"}, {"type": "DEALT"}); d = (await G(pg))["dealer"]; await pg.click(f'section[data-seat="{d}"] [data-a=sh-dice]'); await pg.wait_for_timeout(60)
        check(await pg.locator("#motion>*").count() == 0 and await pg.locator(".bigdice.rolling").count() == 0 and "Aim for" in await pg.inner_text('section[data-seat="0"] .say'), "Reduce Motion: the dice simply appear"); await quiet(pg, "Reduce Motion")
        await b.close()
    print("ERRORS", errs)
asyncio.run(main())
