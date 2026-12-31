"""Plays Corellian Spike on Table Top through the real page: Full Rules with bets, Betting Off with Junk, and Basic Rules.
Checks that no half needs scrolling. Screenshots go to tests/shots/spike-*.png.
Run: python3 tests/spike_game.py [395x755] [name1 name2] (ends with ERRORS [])"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; SHOTS = ROOT / "tests" / "shots"; SHOTS.mkdir(exist_ok=True); errs = []
W, H = (int(x) for x in (sys.argv[1] if len(sys.argv) > 1 else "395x755").split("x"))
NAMES = sys.argv[2:4] if len(sys.argv) > 3 else ("AJ", "Sam")
def check(ok, what):
    print("PASS" if ok else "FAIL", what)
    if not ok: errs.append(what)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        async def shot(pg, n, fit=True):
            await pg.wait_for_timeout(150)
            bad = await pg.evaluate("""()=>{const o=[];document.querySelectorAll('section>.pane').forEach((q,i)=>{if(q.scrollHeight>q.clientHeight+1)o.push(i+': '+(q.scrollHeight-q.clientHeight)+'px over');if(q.style.transform)o.push(i+': shrunk '+q.style.transform)});
              document.querySelectorAll('.pane :is(b,span,p,button,small,h3)').forEach(e=>{if(e.scrollWidth>e.clientWidth+1&&e.clientWidth>0&&getComputedStyle(e).overflow!=='visible')o.push('cut: '+e.textContent.slice(0,40))});
              document.querySelectorAll('.hd .tb').forEach(t=>{t.querySelectorAll('*').forEach(e=>{const c=getComputedStyle(e);if(e.tagName!=='I'&&(parseFloat(c.borderBottomWidth)||parseFloat(c.borderTopWidth)))o.push('stray line in the round box: '+e.textContent)});const k=[...t.children].map(e=>e.getBoundingClientRect()).sort((a,b)=>a.top-b.top);k.forEach((r,j)=>{if(j&&r.top<k[j-1].bottom-2)o.push('overlap in the round box: '+t.textContent)})});return o}""")
            if bad and fit: errs.append(f"{n}: {bad}")
            await pg.screenshot(path=str(SHOTS / f"spike-{n}.png"))
        G = lambda pg: pg.evaluate("window.__ks.state.game")
        S = lambda i: f'section[data-seat="{i}"] '
        tap = lambda pg, i, sel: pg.click(S(i) + sel)
        async def night(taps=(), raise_=False, tag=None):
            pg = await (await b.new_context(viewport={"width": W, "height": H}, device_scale_factor=2)).new_page(); pg.set_default_timeout(5000)
            pg.on("pageerror", lambda e: errs.append(str(e))); await pg.goto((ROOT / "index.html").as_uri())
            if raise_: await pg.evaluate("localStorage.setItem('sabacc-shift-raise-spike','1')")
            await pg.click("[data-a=play]"); await pg.click("[data-g=spike]")
            if tag: await shot(pg, tag + "-choose", False)
            await pg.click("[data-a=game-ok]")
            for s in taps: await pg.click(s)
            if tag: await shot(pg, tag + "-settings")
            await pg.click("[data-a=sh-names]")
            for i in (0, 1): await pg.fill(f'input[data-name="{i}"]', NAMES[i])
            if tag: await shot(pg, tag + "-names")
            await pg.click("[data-a=confirm-names]"); await tap(pg, 0, "[data-a=flip]"); await pg.wait_for_timeout(1900); await tap(pg, 0, "[data-a=coin-ok]")
            if tag: await shot(pg, tag + "-deal")
            d = (await G(pg))["dealer"]; await tap(pg, d, "[data-a=dealt]"); return pg, 1 - d, d
        async def moves(pg, o, d, mo="stand", md="stand"):
            await tap(pg, o, f"[data-a=rl-move][data-m={mo}]"); await tap(pg, d, f"[data-a=rl-move][data-m={md}]")
        async def dice(pg, o, d, x, y, name=None):
            await pg.evaluate("([a,b])=>{const E=SpikeEngine,w=E.withRandom;E.withRandom=(s,x,r)=>x.type==='SPIKE'?Object.assign({},x,{a,b}):w(s,x,r);window.__w=w}", [x, y])
            await tap(pg, d, "[data-a=rl-spike]"); await pg.evaluate("SpikeEngine.withRandom=window.__w;0"); await pg.wait_for_timeout(950)
            if name: await shot(pg, name)
            for i in ((o, d) if x == y else (d,)): await tap(pg, i, "[data-a=rl-go]")
        async def hand(pg, i, cards, name=None):
            for k, v in enumerate(cards):
                if name and k == 1: await shot(pg, name + "-number")
                if v: await tap(pg, i, f'[data-a=sh-n][data-n="{abs(v)}"]')
                if name and k == 1 and v: await shot(pg, name + "-sign")
                await tap(pg, i, f'[data-a=sh-card][data-v="{v}"]')
        async def splash(pg):
            await pg.wait_for_timeout(150)
            while await pg.locator("[data-a=splash-x]").count(): await pg.locator("[data-a=splash-x]").first.click()
        # Full Rules, Betting On, One Raise
        pg, o, d = await night(raise_=True, tag="01"); await shot(pg, "02-turn"); check([x.split("\n")[0] for x in await pg.locator(S(o) + "[data-a=rl-move]").all_inner_texts()] == ["Draw 1", "Discard 1, Then Draw", "Swap", "Stand", "Junk"], "every choice shows at once, both ways to gain included"); g = await G(pg); check(g["pot"] == 200 and g["sabacc"] == 100, "both pots are filled")
        await tap(pg, o, "[data-a=rl-move][data-m=gain]"); await shot(pg, "03-dealer-turn"); await tap(pg, d, "[data-a=rl-move][data-m=trade]"); await shot(pg, "04-bet")
        await tap(pg, o, "[data-a=rl-check]"); await tap(pg, d, "[data-a=rl-bet]"); await shot(pg, "05-raise"); await tap(pg, o, "[data-a=rl-raise]"); await shot(pg, "06-answer"); await tap(pg, d, "[data-a=rl-bet]")
        g = await G(pg); check(g["phase"] == "spike" and g["pot"] == 300, "a check, a bet, a raise and a match"); await shot(pg, "07-dice"); await dice(pg, o, d, 4, 4, "08-match")
        await moves(pg, o, d); await tap(pg, o, "[data-a=rl-check]"); await tap(pg, d, "[data-a=rl-check]"); await dice(pg, o, d, 1, 5, "09-no-match")
        await moves(pg, o, d); await tap(pg, o, "[data-a=rl-check]"); await tap(pg, d, "[data-a=rl-check]"); await dice(pg, o, d, 2, 6, "10-last-dice")
        g = await G(pg); check(g["phase"] == "reveal" and len(g["rolls"]) == 3, "three rolls, then the reveal")
        await hand(pg, o, (5, -5, 0), "11"); await hand(pg, d, (3, -2)); await shot(pg, "12-hands"); await tap(pg, o, "[data-a=lock]"); await tap(pg, d, "[data-a=lock]"); await shot(pg, "13-splash"); await splash(pg); await shot(pg, "14-result")
        s = await pg.evaluate("window.__ks.state"); check(s["players"][o]["credits"] == 1200 and s["players"][d]["credits"] == 800, "Yee-Haa takes both pots"); await tap(pg, 0, "[data-a=next]"); await shot(pg, "15-over", False)
        await pg.reload(); await pg.wait_for_timeout(300); await pg.click("[data-a=resume]"); check((await G(pg))["phase"] == "over", "saved and resumed after a reload")
        # Junk while betting: the Sabacc Pot carries over, then is shared
        await tap(pg, 0, "[data-a=newgame]"); await tap(pg, o, "[data-a=dealt]"); await moves(pg, d, o); await tap(pg, d, "[data-a=sh-fold]"); await splash(pg); await shot(pg, "16-junked"); await tap(pg, 0, "[data-a=next]"); await shot(pg, "17-carry", False)
        check((await pg.evaluate("window.__ks.state.night.sabacc")) == 100 and "carries over" in await pg.inner_text(S(0)), "the Sabacc Pot carries over")
        await tap(pg, 0, "[data-a=endnight]"); await pg.wait_for_timeout(200)
        if await pg.locator("[data-a=yes]").count(): await pg.click("[data-a=yes]")
        await shot(pg, "18-final", False); s = await pg.evaluate("window.__ks.state"); check(s["screen"] == "final" and sum(q["credits"] for q in s["players"]) == 2000, "the last Sabacc Pot is shared at the end")
        # Betting Off: the printed sheet, with Junk on your turn
        pg, o, d = await night(("[data-a=sh-set][data-k=betting][data-v=false]",), tag="20"); g = await G(pg); check(g["pot"] == 200 and g["sabacc"] == 0, "Betting Off has one pot"); await moves(pg, o, d); check((await G(pg))["phase"] == "spike", "no bet"); await dice(pg, o, d, 1, 2); await tap(pg, o, "[data-a=rl-move][data-m=junk]"); await splash(pg); await shot(pg, "21-junk"); check((await G(pg))["winners"] == [d], "the last player left wins")
        # settings: there are always enough credits for both pots
        pg = await b.new_page(viewport={"width": W, "height": H}); pg.set_default_timeout(5000); await pg.goto((ROOT / "index.html").as_uri()); await pg.click("[data-a=play]"); await pg.click("[data-g=spike]"); await pg.click("[data-a=game-ok]"); await pg.click("[data-a=sh-set][data-v=basic]"); await pg.click("[data-a=set-open]")
        less = pg.locator('[data-a=sh-step][data-k=startCredits][data-d="-1"]')
        while await less.is_enabled(): await less.click()
        low = "Starting Credits" in await pg.inner_text(".set2") and "1,000" not in await pg.inner_text(".set2"); await pg.click("[data-a=sh-set][data-v=full]"); check(low and "200" in await pg.inner_text(".set2") and not await less.is_enabled(), "starting credits always cover both pots")
        # Basic Rules, with a full tie
        pg, o, d = await night(("[data-a=sh-set][data-k=rules][data-v=basic]",), tag="30"); await shot(pg, "31-basic-turn"); await moves(pg, o, d); await dice(pg, o, d, 1, 2); await moves(pg, o, d); await dice(pg, o, d, 3, 2); await moves(pg, o, d)
        g = await G(pg); check(g["phase"] == "reveal" and len(g["rolls"]) == 2, "Basic Rules: two rolls"); await hand(pg, o, (4, -4)); await hand(pg, d, (-4, 4)); await shot(pg, "32-basic-hands"); await tap(pg, o, "[data-a=lock]"); await tap(pg, d, "[data-a=lock]"); await shot(pg, "33-tie"); await tap(pg, 0, "[data-a=sh-high] >> nth=0"); await splash(pg); await shot(pg, "34-basic-result")
        # the Guide
        pg = await b.new_page(viewport={"width": W, "height": 2300}, device_scale_factor=2); pg.set_default_timeout(5000); pg.on("pageerror", lambda e: errs.append(str(e))); await pg.goto((ROOT / "index.html").as_uri()); await pg.click("[data-a=go-guide]"); await pg.click("[data-a=gg][data-g=spike]")
        for t in ("play", "hands", "cards"): await pg.click(f"[data-a=tab][data-t={t}]"); await shot(pg, "40-guide-" + t, False)
        await b.close()
    print("ERRORS", errs)
asyncio.run(main())
