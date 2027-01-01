"""The Menu and the small buttons on Table Top: Menu, the speaker and Undo never lie over anything else. In the Menu, every row and the whole Close button must be on the screen for both players, in all four games, at the owner's
screen size. On smaller phones the rows may scroll, but Close never leaves the screen. Pictures go to tests/shots/menu-*.png.
Run: python3 tests/menu_fit.py (ends with ERRORS [])"""
import asyncio, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; SHOTS = ROOT / "tests" / "shots"; SHOTS.mkdir(exist_ok=True); errs = []
SIZES = ((395, 755, True), (393, 741, True), (375, 667, False), (360, 640, False), (320, 568, False))
# a button of the tools (Menu, the speaker, Undo) lying over another control or over words
OVER = """()=>{const out=[];document.querySelectorAll('#app .tools button').forEach(t=>{const a=t.getBoundingClientRect(),sec=t.closest('section');sec.querySelectorAll('*').forEach(e=>{if(e.closest('.tools')||e.closest('svg'))return;const own=[...e.childNodes].some(n=>n.nodeType==3&&n.data.trim());if(!own&&!e.matches('button,input'))return;let rs;if(e.matches('button,input'))rs=[e.getBoundingClientRect()];else{const r=document.createRange();r.selectNodeContents(e);rs=[...r.getClientRects()]}rs.forEach(b=>{if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)out.push((t.dataset.a)+' over '+(e.textContent||e.dataset.name||e.tagName).slice(0,30))})})});return [...new Set(out)]}"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        async def game(g):
            pg = await (await b.new_context(viewport={"width": 395, "height": 755}, device_scale_factor=2)).new_page(); pg.set_default_timeout(5000); pg.on("pageerror", lambda e: errs.append(str(e)))
            await pg.goto((ROOT / "index.html").as_uri()); await pg.click("[data-a=play]"); await pg.click(f"[data-g={g}]")
            for _ in range(4):
                if await pg.query_selector("[data-name='0']"): break
                await pg.click("[data-a=sh-names]" if await pg.query_selector("[data-a=sh-names]") else ".row .btn.primary")
            await pg.fill("[data-name='0']", "Maximilian Longe"); await pg.fill("[data-name='1']", "Sam")
            async def clear(what):
                for w, h in ((395, 755), (375, 667)):
                    await pg.set_viewport_size({"width": w, "height": h}); await pg.wait_for_timeout(200); o = await pg.evaluate(OVER); print("FAIL" if o else "PASS", g, w, what, "tools clear", o)
                    if o: errs.append(f"{g} {what} {o}")
            await clear("names"); await pg.click("[data-a=confirm-names]")
            if g == "kessel": await clear("choosing Shift Cards")
            for w, h, whole in SIZES:
                await pg.set_viewport_size({"width": w, "height": h}); await pg.wait_for_timeout(200)
                for seat in (0, 1):
                    await pg.click(f"section[data-seat='{seat}'] [data-a=menu]")
                    r = await pg.evaluate("""s=>{const q=document.querySelector(`section[data-seat='${s}'] .sheet`),c=q.querySelector('.mclose').getBoundingClientRect(),b=q.getBoundingClientRect(),m=document.elementFromPoint(c.x+c.width/2,c.y+c.height/2);
                      return {over:q.scrollHeight-q.clientHeight,close:Math.round(c.height),inside:c.top>=b.top&&c.bottom<=b.bottom&&b.top>=0&&b.bottom<=innerHeight,tap:!!m.closest('.mclose'),rows:q.querySelectorAll('.btn').length,half:q.closest('section').clientHeight}}""", seat)
                    ok = r["inside"] and r["tap"] and r["close"] >= 40 and (r["over"] <= 0 or not whole); print("PASS" if ok else "FAIL", g, w, h, "seat", seat, r)
                    if not ok: errs.append(f"{g} {w}x{h} seat {seat} {r}")
                    if seat == 0 and g == "kessel" or (w, h) == (395, 755): await pg.screenshot(path=str(SHOTS / f"menu-{g}-{w}x{h}-{seat}.png"))
                    await pg.click(f"section[data-seat='{seat}'] .mclose")
                    if await pg.locator(".sheet").count(): errs.append("Close did not close")
            await pg.evaluate("__ks.dispatch({type:'END_NIGHT'})"); await pg.wait_for_timeout(2200); await clear("final"); await pg.context.close()
        await asyncio.gather(*(game(g) for g in ("kessel", "shift", "redlion", "spike"))); await b.close()
    print("ERRORS", errs)
asyncio.run(main())
