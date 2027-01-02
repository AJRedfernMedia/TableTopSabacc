#!/usr/bin/env python3
"""Checks the row of players under the header (and the Table tab) on a phone in every online game: with four
players, long names and an offline dealer, each box still shows a name, the D mark and the online dot, all inside it.

Run: python3 tests/seat_rows.py   (ends with ERRORS [] when everything passes)"""
import asyncio, pathlib, subprocess
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; PORT = 8981; errs = []
SHOTS = ROOT / "tests" / "shots"; SHOTS.mkdir(exist_ok=True)
GEOM = """()=>[...document.querySelectorAll('.seatc')].map(c=>{const B=c.getBoundingClientRect(),n=c.querySelector('.sct b'),d=c.querySelector('.dot').getBoundingClientRect(),N=n.getBoundingClientRect(),m=c.querySelector('.dmark,.dtag'),M=m&&m.getBoundingClientRect();
 return {name:Math.round(N.width),dot:d.left>=N.right-1&&d.right<=B.right+.5&&d.left>=B.left,mark:!m||(M.right<=B.right&&M.left>=B.left),dealer:!!m}})"""
PICK = """()=>{const R=e=>e.getBoundingClientRect(),s=R(document.querySelector('.strip')),T=[...document.querySelectorAll('.tools button')].map(R);
 return {left:Math.round(s.left),right:Math.round(s.right),cut:[...document.querySelectorAll('.strip .sct b,.strip .scs')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent),
  hit:[...document.querySelectorAll('.who>*,.strip')].filter(e=>{const r=R(e);return T.some(t=>t.left<r.right&&t.right>r.left&&t.top<r.bottom&&t.bottom>r.top)}).map(e=>e.className)}}"""

async def run(b, game, port):   # a server each, so the four Anns do not clash
    P = []
    for i in range(4):
        pg = await (await b.new_context(viewport={"width": 395, "height": 755}, device_scale_factor=2)).new_page(); P.append(pg)
        pg.on("pageerror", lambda e: errs.append(f"{game}: {e}")); await pg.goto(f"http://localhost:{port}/?api=/api")
        await pg.click("[data-a=go-profile]"); await pg.fill("input[data-pf=name]", ["Ann", "Bob", "Cat", "Dev"][i]); await pg.click(f"[data-a=pf-colour] >> nth={i}"); await pg.click("[data-a=pf-save]"); await pg.wait_for_timeout(150)
    A = P[0]; await A.click("[data-a=go-host]"); await A.click(f"[data-a=game][data-g={game}]"); await A.click("[data-a=game-ok]"); await A.click("[data-a=host-go]"); await A.wait_for_selector(".lobby")
    for pg in P[1:]:
        await pg.click("[data-a=go-join]")
        for ch in (await A.evaluate("__ks.net.view"))["session"]["code"]: await pg.click(f"[data-a=key][data-k='{ch}']")
        await pg.click("[data-a=join-go]"); await pg.wait_for_selector(".lobby")
    await A.wait_for_timeout(1200); await A.click("[data-a=start]"); await A.wait_for_function("__ks.state")
    if game == "kessel":   # choosing Shift Cards, then locked in: the row is as wide as the buttons under it, and nothing in it is cut short
        for w in (395, 375):
            await A.set_viewport_size({"width": w, "height": 755}); await A.wait_for_timeout(200)
            for when in ("choosing", "locked in"):
                if when == "locked in": await A.evaluate("__ks.dispatch({type:'DEAL',seat:0})"); await A.wait_for_timeout(250); await A.evaluate("__ks.dispatch({type:'READY',seat:0})"); await A.wait_for_function("__ks.state.game.ps[0].ready"); await A.wait_for_timeout(300)
                q = await A.evaluate(PICK); ok = q["left"] == 16 and q["right"] == w - 16 and not q["cut"] and not q["hit"]
                print(("PASS" if ok else "FAIL"), f"kessel, {when} Shift Cards at {w}px: row {q['left']} to {q['right']}, cut short {q['cut']}, under a button {q['hit']}"); ok or errs.append(f"kessel {when} {w} {q}")
            await A.evaluate("__ks.dispatch({type:'UNREADY',seat:0})"); await A.wait_for_function("!__ks.state.game.ps[0].ready"); await A.wait_for_timeout(300)
        await A.set_viewport_size({"width": 395, "height": 755})
    for i, pg in enumerate(P if game == "kessel" else []):
        for t in ("DEAL", "READY"): await pg.evaluate("a=>{__ks.dispatch(a)}", {"type": t, "seat": i}); await A.wait_for_timeout(250)
    for js, a in (("phase==='coin'", "FLIP"), ("coin!=null", "COIN_OK")): await A.wait_for_function("__ks.state.game." + js); await A.evaluate("t=>{__ks.dispatch({type:t})}", a)
    await A.wait_for_function("__ks.state.game.phase!=='coin'"); await A.wait_for_timeout(2500)
    await A.route("**/api**", lambda r: None)   # hold this phone still while its view is changed below
    await A.add_style_tag(content=".dealov{display:none!important}")   # the dealing pop-up blurs the row in the pictures
    for names, tag in ((None, "short"), (["Bartholomew Jone"] * 4, "long")):
        for gone in (False, True):
            await A.evaluate("([n,gone])=>{const s=__ks.state,v=__ks.net.view;s.game.dealer=1;if(n)s.players.forEach((p,i)=>p.name=n[i]);v.absent=gone?[1]:[];__ks.render()}", [names, gone]); await A.wait_for_timeout(200)
            c = await A.evaluate(GEOM); ok = len(c) == 3 and sum(q["dealer"] for q in c) == 1 and all(q["name"] >= 18 and q["dot"] and q["mark"] for q in c)
            print(("PASS" if ok else "FAIL"), f"{game}, {tag} names, dealer {'offline' if gone else 'online'}: names {[q['name'] for q in c]}px, dots inside {[q['dot'] for q in c]}"); ok or errs.append(f"{game} {tag} {gone}")
            await A.screenshot(path=str(SHOTS / f"seat-row-{game}-{tag}{'-off' if gone else ''}.png"), clip={"x": 0, "y": 0, "width": 395, "height": 190})
    await A.click("[data-a=ptab][data-t=table]") if await A.locator("[data-a=ptab][data-t=table]").count() else await A.get_by_text("Table", exact=True).last.click()
    await A.wait_for_timeout(300); c = await A.evaluate(GEOM); ok = len(c) == 4 and all(q["name"] >= 18 and q["dot"] and q["mark"] for q in c)
    print(("PASS" if ok else "FAIL"), f"{game}, the Table tab, long names, dealer offline: names {[q['name'] for q in c]}px"); ok or errs.append(f"{game} table tab {c}"); await A.screenshot(path=str(SHOTS / f"seat-row-{game}-tab.png"))

async def main():
    games = ("kessel", "shift", "redlion", "spike"); S = [subprocess.Popen(["node", str(ROOT / "tools" / "devserver.js"), str(PORT + i)], stdout=subprocess.PIPE) for i in range(4)]; [x.stdout.readline() for x in S]
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); await asyncio.gather(*[run(b, g, PORT + i) for i, g in enumerate(games)]); await b.close()
    finally: [x.terminate() for x in S]
    print("ERRORS", errs); raise SystemExit(bool(errs))
asyncio.run(main())
