"""Plays Coruscant Shift on Table Top through the real page, with Betting On (Halcyon) then Off (Printed).
Checks that no half needs scrolling and that Kessel stays first. Screenshots go to tests/shots/.
Run: python3 tests/shift_game.py [395x755] [name1 name2] (ends with ERRORS [])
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
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={"width": W, "height": H}, device_scale_factor=2)
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "ERR_" not in m.text else None); pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(PAGE); await pg.wait_for_timeout(500)
        S = lambda i: f'section[data-seat="{i}"] '
        async def st(): return await pg.evaluate("window.__ks.state")
        async def shot(n):
            await pg.wait_for_timeout(120)
            bad = await pg.evaluate("""()=>{const o=[];document.querySelectorAll('section>.pane').forEach((q,i)=>{if(q.scrollHeight>q.clientHeight+1)o.push(i+': '+(q.scrollHeight-q.clientHeight)+'px over');if(q.style.transform)o.push(i+': shrunk '+q.style.transform)});
              document.querySelectorAll('.pane :is(b,span,p,button,small,h3)').forEach(e=>{if(e.scrollWidth>e.clientWidth+1&&e.clientWidth>0&&getComputedStyle(e).overflow!=='visible')o.push('cut: '+e.textContent.slice(0,40))});
              document.querySelectorAll('.hd .tb').forEach(t=>{t.querySelectorAll('*').forEach(e=>{const c=getComputedStyle(e);if(e.tagName!=='I'&&(parseFloat(c.borderBottomWidth)||parseFloat(c.borderTopWidth)))o.push('stray line in the round box: '+e.textContent)});const k=[...t.children].map(e=>e.getBoundingClientRect()).sort((a,b)=>a.top-b.top);k.forEach((r,j)=>{if(j&&r.top<k[j-1].bottom-2)o.push('overlap in the round box: '+t.textContent)})});return o}""")
            if bad: errs.append(f"{n}: {bad}")
            await pg.screenshot(path=str(SHOTS / f"sh-{n}.png"))
        async def tap(i, a, extra=""): await pg.click(S(i) + f"[data-a={a}]{extra}")
        async def num(i, n, ok): await tap(i, "sh-n", f'[data-n="{n}"]'); await tap(i, ok)
        async def hand(i, *v, first=None):
            """Enter cards. Each takes a shape that isn't the target's while it can, or `first` for all of them."""
            for x in v:
                if x == 0: await tap(i, "sh-card", '[data-v="0"]'); continue
                g = (await st())["game"]; ts = g["target"]["suit"]; had = [c["s"] for q in g["ps"] for c in q["cards"] if c["v"] == x]   # one of each card in the deck
                s = next(k for k in ([first] if first else []) + [k for k in "cts" if k != ts] + [ts] if k not in had)
                await tap(i, "sh-n", f'[data-n="{abs(x)}"]')
                if x == 3: await shot(f"16-shape-{i}")
                await tap(i, "sh-card", f'[data-v="{x}"][data-s="{s}"]')
        async def splash():
            await pg.wait_for_timeout(150)
            while await pg.locator("[data-a=splash-x]").count(): await pg.locator("[data-a=splash-x]").first.click()
        check(await pg.inner_text("h1") == "Sabacc Datapad", "new name on the Home Screen"); await shot("00-home")
        await pg.click("[data-a=play]"); await shot("01-choose")
        cats = await pg.locator(".gcat>h3").all_inner_texts(); on = await pg.locator(".vc.on .vt>b").all_inner_texts()
        check([c.lower() for c in cats] == ["kessel", "shift", "spike"] and on == ["Kessel Sabacc"], "Kessel first and already picked")
        for betting in (True, False):
            t = "on" if betting else "off"
            if betting: await pg.click("[data-g=shift]"); await pg.click("[data-a=game-ok]"); check(await pg.locator(".tabs .on").first.inner_text() == "On", "Halcyon is the default")
            else: await pg.click('[data-a=sh-set][data-v="false"]')
            await shot(f"02-settings-{t}"); check(not await pg.locator(".set2").count(), f"{t}: Game Settings start closed")
            await pg.click("[data-a=set-open]"); await shot(f"02-settings-open-{t}"); check(await pg.locator(".set2>div").count() == (4 if betting else 3), f"{t}: they open when tapped"); await pg.click("[data-a=set-open]"); await pg.click("[data-a=sh-names]")
            await pg.fill('input[data-name="0"]', N0); await pg.fill('input[data-name="1"]', N1); await shot(f"03-names-{t}")
            await tap(0, "confirm-names"); await shot(f"04-coin-{t}")
            await tap(0, "flip"); await pg.wait_for_timeout(1900); await shot(f"05-dealer-{t}"); await tap(1, "coin-ok")
            for deal in range(4):
                g = (await st())["game"]; d = g["dealer"]; o = 1 - d; k = f"{t}-{deal}"
                if deal < 2: await shot(f"06-deal-{k}")
                await tap(d, "dealt")
                if deal == 0: await shot(f"07-roll-{k}")
                await tap(d, "sh-dice"); await pg.wait_for_timeout(950)
                if deal == 0: await shot(f"08-target-{k}")
                check(await pg.is_disabled(S(d) + "[data-a=undo]"), f"{k}: dice can't be undone") if deal == 0 else None
                tv = (await st())["game"]["target"]["v"]
                await tap(0, "sh-saw"); await tap(1, "sh-saw")
                await num(o, 0 if deal == 1 else 2, "sh-keep")
                await tap(d, "sh-n", '[data-n="5"]') if deal == 1 else await tap(d, "sh-n", '[data-n="1"]')
                if deal < 2: await shot(f"09-select-{k}")
                await tap(d, "sh-keep")
                if deal < 2: await shot(f"10-choice1-{k}")
                if deal == 3 : await tap(o, "sh-fold"); await pg.wait_for_timeout(100); await shot(f"11-fold-splash-{k}"); await splash(); await shot(f"12-fold-result-{k}"); await tap(0, "next"); continue
                if betting: await tap(o, "sh-n", '[data-n="2"]')
                await tap(o, "sh-stay")
                if deal == 0: await shot(f"10b-choice1-second-{k}")
                await tap(d, "sh-stay")
                if deal < 2: await shot(f"13-shift-{k}")
                await tap(o, "sh-drawn")
                if deal != 1: await tap(d, "sh-drawn")
                async def improve():
                    if deal < 2: await shot(f"14-improve-{k}")
                    await num(o, 3 if deal != 1 else 2, "sh-add")
                    if deal != 1: await num(d, 3, "sh-add")
                async def second():
                    if deal < 2: await shot(f"15-choice2-{k}")
                    await tap(o, "sh-stay"); await tap(d, "sh-stay")
                for f in ((improve, second) if betting else (second, improve)): await f()
                g2 = (await st())["game"]
                # deal 0: a clear win for the other player. deal 1: a win on suits. deal 2: a card draw.
                if deal == 0: await hand(o, 10, 3, -4, -9); await shot(f"16-reveal-part-{k}"); await hand(o, tv or 1) if abs(tv) != 10 else await hand(o, tv); await hand(d, 9, 9, 9, 8)
                elif deal == 1: await hand(o, *((tv, 0) if tv else (3, -3)), first=g2["target"]["suit"]); await hand(d, 1, -1, 2, -2, tv)
                else:
                    ts = g2["target"]["suit"]; await hand(o, 4, -4, 1, -1); await hand(o, tv, first=ts); await hand(d, 3, first=ts)
                    await hand(d, -3, 1, tv - 1) if tv > -10 else await hand(d, -3, 5, -5)
                if deal == 2 and tv == -10: await pg.click(S(d) + '[data-a=sh-un][data-i="2"] >> nth=0'); await pg.click(S(d) + '[data-a=sh-un][data-i="2"] >> nth=0'); await hand(d, -5, -5)
                if deal < 2: await shot(f"17-reveal-{k}")
                await tap(o, "lock")
                if deal == 0: await shot(f"18-one-locked-{k}")
                await tap(d, "lock")
                if deal == 2: await shot(f"20-draw-{k}"); await tap(0, "sh-high", f'[data-i="{o}"]')
                R = (await st())["game"]["results"]; check(next(r["i"] for r in R["rows"] if r["win"]) == o and R["how"] == ["close", "suits", "draw"][deal], f"{k}: won by {R['how']}")
                if deal == 0: await shot(f"21-splash-{k}")
                await splash(); await shot(f"22-result-{k}")
                if deal == 0 and betting: await pg.reload(); await pg.wait_for_timeout(400); await pg.click("[data-a=resume]"); check((await st())["game"]["phase"] == "result", "saved and resumed after a reload")
                await tap(0, "next")
            s = await st(); check(s["game"]["phase"] == "over" and sum(q["credits"] for q in s["players"]) == 2100, f"{t}: game over, credits add up {[q['credits'] for q in s['players']]}")
            await pg.screenshot(path=str(SHOTS / f"sh-23-over-{t}.png"))
            await tap(0, "newgame"); await tap(0, "menu"); await shot(f"24-menu-{t}"); await tap(0, "rules"); await pg.screenshot(path=str(SHOTS / f"sh-25-guide-{t}.png")); check("Shift Cards" not in await pg.inner_text(S(0) + ".sheet"), f"{t}: in-game guide is for this game"); await tap(0, "close")
            await tap(0, "menu"); await tap(0, "endnight"); await tap(0, "yes"); await pg.screenshot(path=str(SHOTS / f"sh-26-final-{t}.png"))
            await tap(0, "recap"); await pg.wait_for_selector(".recapov img"); await pg.wait_for_timeout(300); await pg.screenshot(path=str(SHOTS / f"sh-27-recap-{t}.png")); await pg.click(".recapov [data-x=close]")
            check(await pg.evaluate("window.__ks.tt.night.log[0].variant") == "shift", f"{t}: the night is recorded for the stats")
            await tap(0, "newnight"); await tap(0, "sh-back")
        await pg.click("[data-a=play]"); await pg.click("[data-a=title]"); await pg.click("[data-a=go-guide]"); await pg.click("[data-a=gg][data-g=shift]"); await pg.screenshot(path=str(SHOTS / "sh-28-guide-home.png"))
        await pg.click("[data-a=tab][data-t=cards]"); await pg.screenshot(path=str(SHOTS / "sh-29-guide-cards.png"))
        await pg.click("[data-a=title]"); await pg.click("[data-a=play]"); await pg.click("[data-a=game-ok]"); check(await pg.locator("[data-k=tokens]").count() > 0, "Kessel is picked again next time")
        print("ERRORS", errs); await b.close()
asyncio.run(main())
