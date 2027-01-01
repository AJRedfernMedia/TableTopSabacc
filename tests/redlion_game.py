"""Plays Red Lion Shift on Table Top through the real page: A Spike dice match, every kind of win, and a tie.
Checks that no half needs scrolling. Screenshots go to tests/shots/rl-*.png.
Run: python3 tests/redlion_game.py [395x755] [name1 name2] (ends with ERRORS [])
"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = (ROOT / "index.html").as_uri(); SHOTS = ROOT / "tests" / "shots"; SHOTS.mkdir(exist_ok=True)
N0, N1 = sys.argv[2:4] if len(sys.argv) > 3 else ("AJ", "Sam")
W, H = (int(x) for x in (sys.argv[1] if len(sys.argv) > 1 else "395x755").split("x"))
errs = []
def check(ok, what):
    print("PASS" if ok else "FAIL", what)
    if not ok: errs.append(what)
# moves per seat role (o = left of the dealer, d = dealer), the Spike rolls, and the hands: how the other player wins
GAMES = [
    (("add", "swap", "add"), ("stay", "add", "stay"), ((4, 4), (2, 5)), "close"),
    (("stay", "stay", "stay"), ("stay", "stay", "stay"), ((1, 6), (3, 3)), "suits"),
    (("add", "stay", "stay"), ("stay", "stay", "swap"), ((1, 2), (1, 2)), "cards"),
    (("stay", "stay", "stay"), ("stay", "stay", "stay"), ((1, 2), (1, 2)), "high"),
    (("add", "add", "add"), ("add", "add", "add"), ((5, 5), (6, 6)), "draw"),
]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={"width": W, "height": H}, device_scale_factor=2)
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "ERR_" not in m.text else None); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.set_default_timeout(6000); await pg.goto(PAGE); await pg.wait_for_timeout(500)
        S = lambda i: f'section[data-seat="{i}"] '
        async def st(): return await pg.evaluate("window.__ks.state")
        async def shot(n):
            await pg.wait_for_timeout(120)
            bad = await pg.evaluate("""()=>{const o=[];document.querySelectorAll('section>.pane').forEach((q,i)=>{if(q.scrollHeight>q.clientHeight+1)o.push(i+': '+(q.scrollHeight-q.clientHeight)+'px over');if(q.style.transform)o.push(i+': shrunk '+q.style.transform)});
              document.querySelectorAll('.pane :is(b,span,p,button,small,h3)').forEach(e=>{if(e.scrollWidth>e.clientWidth+1&&e.clientWidth>0&&getComputedStyle(e).overflow!=='visible')o.push('cut: '+e.textContent.slice(0,40))});
              document.querySelectorAll('.hd .tb').forEach(t=>{t.querySelectorAll('*').forEach(e=>{const c=getComputedStyle(e);if(e.tagName!=='I'&&(parseFloat(c.borderBottomWidth)||parseFloat(c.borderTopWidth)))o.push('stray line in the round box: '+e.textContent)});const k=[...t.children].map(e=>e.getBoundingClientRect()).sort((a,b)=>a.top-b.top);k.forEach((r,j)=>{if(j&&r.top<k[j-1].bottom-2)o.push('overlap in the round box: '+t.textContent)})});return o}""")
            if bad: errs.append(f"{n}: {bad}")
            await pg.screenshot(path=str(SHOTS / f"rl-{n}.png"))
        async def tap(i, a, extra=""): await pg.click(S(i) + f"[data-a={a}]{extra}")
        async def hand(i, *v):
            for x in v:
                n = int(x if isinstance(x, int) else x[:-1])
                if not n: await tap(i, "sh-card", '[data-v="0"]'); continue
                await tap(i, "sh-n", f'[data-n="{abs(n)}"]'); await tap(i, "sh-card", f'[data-v="{n}"][data-s="{x[-1]}"]')
        async def splash():
            await pg.wait_for_timeout(150)
            while await pg.locator("[data-a=splash-x]").count(): await pg.locator("[data-a=splash-x]").first.click()
        await pg.click("[data-a=play]"); await shot("01-choose")
        check(await pg.locator(".vc .vt>b").all_inner_texts() == ["Kessel Sabacc", "Coruscant Shift", "Red Lion Shift", "Corellian Spike"] and await pg.locator(".vc.on .vt>b").all_inner_texts() == ["Kessel Sabacc"], "listed under Shift, Kessel still picked")
        await pg.click("[data-g=redlion]"); await pg.click("[data-a=game-ok]"); await shot("02-settings")
        await pg.click("[data-a=set-open]"); await shot("02-settings-open")
        await pg.click('[data-a=sh-step][data-k=buyIn][data-d="1"]'); check("125" in await pg.inner_text(".set2"), "buy-in changes"); await pg.click('[data-a=sh-step][data-k=buyIn][data-d="-1"]')
        await pg.click("[data-a=sh-names]"); await pg.fill('input[data-name="0"]', N0); await pg.fill('input[data-name="1"]', N1); await shot("03-names")
        await tap(0, "confirm-names"); await shot("04-coin"); await tap(0, "flip"); await pg.wait_for_timeout(1900); await shot("05-dealer"); await tap(1, "coin-ok")
        for k, (mo, md, sp, how) in enumerate(GAMES):
            g = (await st())["game"]; d = g["dealer"]; o = 1 - d
            if k == 0: await shot("06-deal"); first = d
            check(d == (first + k) % 2 and g["phase"] == "deal", f"game {k+1}: dealer passes left")
            await tap(d, "dealt")
            if k == 0: await shot("07-roll")
            await tap(d, "sh-dice"); await pg.wait_for_timeout(950); await shot(f"08-target-{k}")
            if k == 0: check(await pg.is_disabled(S(d) + "[data-a=undo]"), "Shift dice can't be undone")
            await tap(0, "rl-aimed"); await tap(1, "rl-aimed")
            for r in range(3):
                if k == 0: await shot(f"09-draw-{r+1}")
                await tap(o, "rl-move", f"[data-m={mo[r]}]")
                if k == 0: await shot(f"10-draw-{r+1}-dealer")
                await tap(d, "rl-move", f"[data-m={md[r]}]")
                if r == 2: break
                if k == 0: await shot(f"10-bet-{r+1}")
                await tap(o, "rl-bet"); await tap(d, "rl-bet")
                if k == 0 and r == 0: await shot("11-spike")
                # the Spike dice come up as this game needs, for this one roll
                await pg.evaluate("([a,b])=>{const E=RedLionEngine,w=E.withRandom;E.withRandom=(s,x,r)=>x.type==='SPIKE'?Object.assign({},x,{a,b}):w(s,x,r);window.__w=w}", list(sp[r]))
                await tap(d, "rl-spike"); await pg.evaluate("RedLionEngine.withRandom=window.__w;0")
                await pg.wait_for_timeout(950)
                hit = sp[r][0] == sp[r][1]
                if k == 0: check(await pg.locator(S(0) + ".ob .tline .dd").count() == 2 and await pg.locator(S(0) + ".grow .dd").count() == 0, "the target is in the top-right box, away from the Spike dice")
                if k == 0: await shot(f"12-spike-{'match' if hit else 'none'}"); check(await pg.is_disabled(S(d) + "[data-a=undo]"), "Spike dice can't be undone")
                n = [q["keep"] for q in (await st())["game"]["ps"]]
                if hit: await tap(o, "rl-go"); await tap(d, "rl-go")
                else: await tap(d, "rl-go")
                check([q["keep"] for q in (await st())["game"]["ps"]] == n, f"game {k+1}: hands keep their size after the Spike dice")
            g = (await st())["game"]; t = g["target"]; v = t["v"]; x = t["suit"]; y, z = [c for c in "cts" if c != x]
            # hands that leave the winner decided by `how`
            if how == "close": ho = [f"{v}{y}" if v else 0, 0, "3" + y, "-3" + z] if v else ["2" + y, "-2" + y, "3" + y, "-3" + z]; hd = ["9" + x, "8" + x, "7" + x]
            elif how == "suits": ho = [f"{v}{x}" if v else "2" + x, 0 if v else "-2" + x]; hd = [f"{v-1}{y}", "1" + y] if v > -10 else ["-9" + y, "-1" + y]
            elif how == "cards": ho = [{0: "3", 5: "2", -5: "-2", 10: "5", -10: "-5"}[v] + y, {0: "-1", 5: "4", -5: "-4", 10: "3", -10: "-3"}[v] + z, {0: "-2", 5: "-1", -5: "1", 10: "2", -10: "-2"}[v] + z]; hd = [{0: "3", 5: "3", -5: "-3", 10: "6", -10: "-6"}[v] + z, {0: "-3", 5: "2", -5: "-2", 10: "4", -10: "-4"}[v] + z]
            elif how == "high": ho = [{0: "9", 5: "9", -5: "-9", 10: "9", -10: "-9"}[v] + y, {0: "-9", 5: "-4", -5: "4", 10: "1", -10: "-1"}[v] + z]; hd = [{0: "3", 5: "3", -5: "-3", 10: "6", -10: "-6"}[v] + z, {0: "-3", 5: "2", -5: "-2", 10: "4", -10: "-4"}[v] + z]
            else: ho = ["9" + y, "-9" + y, "8" + z, "-8" + z, "1" + y]; hd = ["9" + z, "-9" + z, "8" + y, "-8" + y, "1" + z]
            if k == 0:
                await hand(o, *ho[:2]); await shot("13-reveal-number"); await tap(o, "sh-n", '[data-n="3"]'); await shot("13-reveal-card"); await tap(o, "sh-nback"); check(await pg.locator(S(o) + "[data-a=sh-n]").count() == 10, "Back returns to the numbers")
                await tap(o, "sh-un", '[data-i="0"]'); check(len((await st())["game"]["ps"][o]["cards"]) == 1 and await pg.locator(S(o) + "[data-a=lock]").count() == 0, "tapping a card takes it out, and Lock In waits for every card"); await hand(o, ho[0]); await hand(o, *ho[2:])
            else: await hand(o, *ho)
            await hand(d, *hd)
            if k in (0, 4): await shot(f"14-reveal-{k}")
            await tap(o, "lock"); await tap(d, "lock")
            if how == "draw": await shot("15-tie"); await tap(0, "sh-high", f'[data-i="{o}"]')
            for _ in range(30):   # a busy computer can take a moment to score it
                g = (await st())["game"]
                if g["results"]: break
                await pg.wait_for_timeout(100)
            if not g["results"]: print("NOT SCORED", k, how, v, ho, hd, {x: g.get(x) for x in ("phase", "clash", "target", "ps")})
            R = g["results"]; check(next(r["i"] for r in R["rows"] if r["win"]) == o and R["how"] == how, f"game {k+1}: won by {R['how']}")
            if k == 0: await shot("16-splash")
            await splash(); await shot(f"17-result-{k}")
            if k == 0: await pg.reload(); await pg.wait_for_timeout(400); await pg.click("[data-a=resume]"); check((await st())["game"]["phase"] == "result", "saved and resumed after a reload")
            await tap(0, "next"); await pg.screenshot(path=str(SHOTS / f"rl-18-over-{k}.png"))
            s = await st(); check(sum(q["credits"] for q in s["players"]) == 2000, f"game {k+1}: credits add up {[q['credits'] for q in s['players']]}")
            await tap(0, "newgame")
        await tap((await st())["game"]["dealer"], "dealt"); await tap(0, "menu"); await shot("19-menu"); await tap(0, "rules"); await pg.wait_for_timeout(150); await pg.screenshot(path=str(SHOTS / "rl-20-guide.png")); check("Spike" in await pg.inner_text(S(0) + ".sheet"), "in-game guide is for this game"); await tap(0, "close")
        await tap(0, "menu"); await tap(0, "endnight"); await tap(0, "yes"); await pg.screenshot(path=str(SHOTS / "rl-21-final.png"))
        await tap(0, "recap"); await pg.wait_for_selector(".recapov img"); await pg.wait_for_timeout(300); await pg.screenshot(path=str(SHOTS / "rl-22-recap.png")); await pg.click(".recapov [data-x=close]")
        check(await pg.evaluate("window.__ks.tt.night.log[0].variant") == "redlion", "the night is recorded for the stats")
        await tap(0, "newnight"); await tap(0, "sh-back"); check("Red Lion Shift" in await pg.inner_text(".choose .who"), "New Night goes back to this game's settings")
        await pg.click("[data-a=play]"); await pg.click("[data-a=title]"); await pg.click("[data-a=go-guide]"); await pg.click("[data-a=gg][data-g=redlion]"); await pg.wait_for_timeout(150)
        for t in ("play", "cards"):
            await pg.click(f"[data-a=tab][data-t={t}]"); await pg.screenshot(path=str(SHOTS / f"rl-23-guide-{t}.png"))
            c = pg.locator(".credit"); check("Sodacan" in await c.inner_text() and await c.locator("a").count() == 2, f"lion credit on the {t} tab"); await c.scroll_into_view_if_needed(); await pg.wait_for_timeout(100); await pg.screenshot(path=str(SHOTS / f"rl-24-guide-{t}-end.png"))
        print("ERRORS", errs); await b.close()
asyncio.run(main())
