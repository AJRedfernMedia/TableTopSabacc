"""Checks the sounds and the mute setting (src/sounds.js): each place starts on the right setting and remembers it, the speaker mutes in one
tap, every sound plays once from its event and at the moment its animation lands, and an undo or a reload plays nothing.
Screenshots go to tests/shots/sound-*.png. Run: python3 tests/sound_test.py (ends with ERRORS [])"""
import asyncio, pathlib, subprocess
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; SHOTS = ROOT / "tests" / "shots"; SHOTS.mkdir(exist_ok=True); errs = []; PORT = 8957; URL = f"http://localhost:{PORT}/?api=/api"
def check(ok, what):
    print("PASS" if ok else "FAIL", what)
    if not ok: errs.append(what)
# every recording's start: [seconds after the tap or answer, seconds into the recording]
WATCH = """window.__s=[];const a=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(t,o){if(this.buffer&&this.buffer.numberOfChannels&&o!=null&&this.buffer.duration<1.3&&!this.buffer.__n)__s.push([+(t-this.context.currentTime).toFixed(3),+o.toFixed(3),+this.buffer.duration.toFixed(2)]);return a.apply(this,arguments)}"""
async def main():
    srv = subprocess.Popen(["node", str(ROOT / "tools" / "devserver.js"), str(PORT)], stdout=subprocess.PIPE); srv.stdout.readline()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            async def page(w=395, h=755, **k):
                pg = await (await b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, **k)).new_page(); pg.set_default_timeout(6000)
                pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
                await pg.add_init_script(WATCH)
                await pg.goto(URL); return pg
            level = lambda pg: pg.evaluate("__ks.sfx.level()")
            async def log(pg, ms=150):
                await pg.wait_for_timeout(ms); return await pg.evaluate("(()=>{const l=__ks.sfx.log.slice();__ks.sfx.log.length=0;return l})()")
            shot = lambda pg, n: pg.screenshot(path=str(SHOTS / f"sound-{n}.png"))
            D = lambda pg, *a: pg.evaluate("l=>{l.forEach(a=>__ks.dispatch(a))}", list(a)); G = lambda pg: pg.evaluate("__ks.state.game")
            rig = lambda pg: pg.evaluate("crypto.getRandomValues=a=>a.fill(9);Math.random=()=>.6")

            # ---- Table Top, one shared phone
            pg = await page(); await pg.click("[data-a=play]"); await pg.click("[data-g=spike]")
            for _ in range(4):
                if await pg.query_selector("[data-name='0']"): break
                await pg.click("[data-a=sh-names]" if await pg.query_selector("[data-a=sh-names]") else ".row .btn.primary")
            await pg.fill("[data-name='0']", "AJ"); await pg.fill("[data-name='1']", "Sam"); await shot(pg, "names"); await pg.click("[data-a=confirm-names]")
            check(await level(pg) == "off" and await pg.locator(".spkb.off").count() == 2, "Table Top starts off, with a speaker on each half")
            await D(pg, {"type": "FLIP"}, {"type": "COIN_OK"}, {"type": "DEALT"}); g = await G(pg)
            while g["phase"] == "draw": await D(pg, {"type": "MOVE", "seat": g["order"][g["pos"]], "m": "stand"}); g = await G(pg)
            bet = lambda: pg.evaluate("document.querySelector(`section[data-seat='${SpikeEngine.actor(__ks.state.game)}'] [data-a=rl-bet]`).click()")
            await bet(); check(await log(pg) == [], "off: a bet is silent"); await pg.click("section[data-seat='0'] [data-a=undo]")
            await pg.click("section[data-seat='1'] .spkb"); check(await level(pg) == "all" and await pg.locator(".spkb.all").count() == 2, "one tap from either half turns it on for the phone"); await shot(pg, "tabletop-on")
            await pg.wait_for_timeout(200); await pg.evaluate("__s.length=0"); await bet(); check(await log(pg) == ["chips"], "on: a bet plays the coins, once"); s = await pg.evaluate("__s"); check(len(s) == 1 and .45 < s[0][0] + s[0][1] < .58, f"the first coin sounds as it lands {s}")
            await pg.wait_for_timeout(900); await pg.click("section[data-seat='0'] [data-a=undo]"); check(await log(pg) == [], "an undo plays nothing")
            await bet(); await pg.click("section[data-seat='0'] .spkb"); check(await level(pg) == "off", "muted"); await log(pg); await bet(); await pg.wait_for_timeout(900); check(await log(pg) == [] and (await G(pg))["phase"] == "spike", "muted again: silent")
            await pg.reload(); await pg.click("[data-a=resume]"); check(await level(pg) == "off", "the choice is still there after a reload")
            await pg.click("section[data-seat='0'] .spkb"); await pg.wait_for_timeout(200); check(await log(pg) == [], "a reload and the speaker play nothing"); await pg.evaluate("__s.length=0"); await rig(pg)
            dl = (await G(pg))["dealer"]; await pg.click(f'section[data-seat="{dl}"] [data-a=rl-spike]'); g = await G(pg); hit = g["spike"][0] == g["spike"][1]
            check(hit and sorted(await log(pg)) == ["dice", "shift"], "two halves, one roll: dice, then Sabacc Shift!"); s = [x for x in await pg.evaluate("__s") if x[1] < .1]; check(len(s) >= 1 and .2 < s[0][0] < .3, f"the first die sounds as it lands {s}")
            await shot(pg, "tabletop-dice"); await pg.wait_for_timeout(1800)
            for k in (0, 1): await pg.click(f'section[data-seat="{k}"] [data-a=rl-go]')
            g = await G(pg); await log(pg, 0); a = g["order"][g["pos"]]; await D(pg, {"type": "MOVE", "seat": a, "m": "junk"}); check(await log(pg) == ["win"], "a win plays once, and losing is silent"); await pg.click(f'section[data-seat="{1-a}"] .splash')
            await pg.click(f'section[data-seat="{1-a}"] [data-a=next]'); check(await log(pg) == ["pot"], "the pot pays out in coins"); await pg.wait_for_timeout(900); await D(pg, {"type": "NEW_GAME"}); check(await log(pg) == [], "a new game is silent"); await pg.context.close()

            # ---- Table Top Kessel: a Shift Card and a Pure Sabacc, with Reduce Motion
            pg = await page(reduced_motion="reduce"); await pg.click("[data-a=play]"); await pg.click("[data-g=kessel]")
            for _ in range(4):
                if await pg.query_selector("[data-name='0']"): break
                await pg.click(".row .btn.primary")
            await pg.fill("[data-name='0']", "AJ"); await pg.fill("[data-name='1']", "Sam"); await pg.click("[data-a=confirm-names]"); await D(pg, {"type": "DEAL", "seat": 0}, {"type": "DEAL", "seat": 1}, {"type": "READY", "seat": 0}, {"type": "READY", "seat": 1}, {"type": "FLIP"}, {"type": "COIN_OK"}, {"type": "DEALT"}); await shot(pg, "kessel")
            await pg.click("section[data-seat='0'] .spkb"); await log(pg); g = await G(pg); a = g["order"][0]; await pg.click(f'section[data-seat="{a}"] [data-a=draw]'); check(await log(pg) == ["chips"], "Kessel, Reduce Motion: a chip still sounds")
            g = await G(pg); a = g["order"][g["pos"]]; tk = next((x["id"] for x in g["ps"][a]["tokens"] if x["id"] in ("free-draw", "immunity", "mark-down", "general-tariff", "embargo")), None)
            if tk: await D(pg, {"type": "TOKEN", "seat": a, "id": tk, "target": 1 - a}); check(await log(pg) == ["card"], f"a Shift Card plays once ({tk})")
            for _ in range(9):
                g = await G(pg)
                if g["phase"] != "play": break
                await D(pg, {"type": "STAND", "seat": g["order"][g["pos"]]})
            check(await log(pg) == [], "standing is silent"); await D(pg, {"type": "REVEAL"}, {"type": "HAND", "seat": 0, "fam": "sand", "card": "sylop"}, {"type": "HAND", "seat": 0, "fam": "blood", "card": "sylop"}, {"type": "LOCK", "seat": 0}, {"type": "HAND", "seat": 1, "fam": "sand", "card": "imp"}, {"type": "HAND", "seat": 1, "fam": "blood", "card": 3}, {"type": "CARDS", "seat": 1}); await log(pg, 0)
            await pg.click('section[data-seat="1"] [data-a=roll]'); check(await log(pg) == ["dice"], "the Impostor dice sound"); await pg.click('section[data-seat="1"] [data-a=die]'); await D(pg, {"type": "LOCK", "seat": 1}); check(await log(pg) == ["pure"], "Pure Sabacc has its own sound"); await pg.context.close()

            # ---- online: two phones and the Table Screen
            A = await page(); B = await page(); T = await page(1024, 768)
            for i, q in enumerate((A, B)):
                await q.click("[data-a=go-profile]"); await q.fill("input[data-pf=name]", ["Ann", "Bob"][i]); await q.click(f"[data-a=pf-colour] >> nth={i}")
                check(await q.locator(".sndbox [data-s=off].on").count() == 1 and await q.locator(".sndbox button").count() == 3, "a phone starts on Off, and Edit Profile offers all three"); i or await shot(q, "profile"); await q.click("[data-a=pf-save]")
            await A.click("[data-a=go-host]"); await A.click("[data-a=game][data-g=spike]"); await A.click("[data-a=game-ok]"); await A.click("[data-a=host-go]"); await A.wait_for_selector(".lobby"); code = (await A.evaluate("__ks.net.view"))["session"]["code"]
            for q in (B, T):
                await q.click("[data-a=go-join]")
                for ch in code: await q.click(f"[data-a=key][data-k='{ch}']")
                if q is T: await q.click("[data-a=jrole][data-r=table]")
                await q.click("[data-a=join-go]"); await q.wait_for_selector(".lobby")
            await A.wait_for_timeout(1200); await A.click("[data-a=start]"); await T.wait_for_function("__ks.state"); await A.wait_for_timeout(400)
            check([await level(q) for q in (A, B, T)] == ["off"] * 3, "online: every device starts off")
            await B.click(".spkb"); check(await level(B) == "turn", "a phone’s first tap turns on its own chime only")
            await A.click("[data-a=menu]"); await shot(A, "menu"); top = await A.evaluate("(()=>{const s=document.querySelector('.sheet').getBoundingClientRect(),e=document.elementFromPoint(s.x+s.width/2,s.y+12);return !!e.closest('.sheet')&&s.y>=0})()"); check(top, "the Menu, with its sound row, sits above everything")
            await A.set_viewport_size({"width": 375, "height": 560}); await A.wait_for_timeout(200); r = await A.evaluate("(()=>{const c=document.querySelector('.mclose').getBoundingClientRect();return c.top>0&&c.bottom<=innerHeight&&!!document.elementFromPoint(c.x+50,c.y+c.height/2).closest('.mclose')})()"); check(r, "Close stays on the screen on a small phone"); await shot(A, "menu-small"); await A.set_viewport_size({"width": 395, "height": 755}); await A.wait_for_timeout(200)
            await A.click("[data-a=sound-set][data-s=all]"); await A.click(".sheet [data-a=close]"); await T.click("[data-a=menu]"); check(await T.locator(".sndbox >> nth=0 >> button").all_inner_texts() == ["Off", "On"], "the Table Screen offers Off and On"); await shot(T, "table-menu"); await T.click("[data-a=sound-set][data-s=all] >> nth=0"); await T.click("[data-a=close] >> nth=0"); await shot(T, "table")
            check([await level(q) for q in (A, B, T)] == ["all", "turn", "all"], "each device has its own setting")
            phones = (A, B); act = lambda q, a: q.evaluate("a=>{__ks.dispatch(a)}", a); wait = lambda: A.wait_for_timeout(500)
            await act(A, {"type": "FLIP"}); await wait(); await act(A, {"type": "COIN_OK"}); await wait(); g = await G(A); await act(phones[g["dealer"]], {"type": "DEALT"}); await wait(); g = await G(A)
            for q in (A, B, T): await log(q, 50)
            n = 0
            while g["phase"] in ("draw", "bet") and n < 12:
                n += 1; i = await A.evaluate("SpikeEngine.actor(__ks.state.game)"); await log(A, 20); await log(B, 20); await log(T, 20); ph = g["phase"]
                await (act(phones[i], {"type": "MOVE", "seat": i, "m": "stand"}) if ph == "draw" else phones[i].click("[data-a=rl-bet]")); await A.wait_for_timeout(1100); g = await G(A); l = [await log(q, 0) for q in (A, B, T)]
                if ph == "bet": check("chips" in l[0] and "chips" not in l[1] and l[2] == ["chips"], f"a bet: coins on the phone set to All Sounds and on the Table Screen only {l}")
                else: check("turn" not in l[i] or g["phase"] != "draw", f"no chime for the one who just moved {l}"); check(l[2] == [], "a stay is silent on the Table Screen")
            check(g["phase"] == "spike", f"the Spike dice come next ({g['phase']})"); i = g["dealer"]; await phones[i].evaluate("document.querySelectorAll('[data-a=alert-x]').forEach(e=>e.click())")
            await act(phones[i], {"type": "SPIKE"}); await A.wait_for_timeout(1300); l = [[x for x in await log(q, 0) if x != "turn"] for q in (A, B, T)]; l = [sorted(x) for x in l]; g = await G(A); w = ["dice", "shift"] if g["spike"][0] == g["spike"][1] else ["dice"]; check(l == [w, [], w], f"the roll: {w} on both, nothing on My Turn Only {l}")
            await B.evaluate("__ks.sfx.set('all');__ks.render()")
            for q in (A, B): await q.evaluate("document.querySelectorAll('[data-a=rl-go]').forEach(e=>e.click())"); await wait()
            g = await G(A); await A.wait_for_timeout(600)
            for q in (A, B, T): await log(q, 0)
            i = await A.evaluate("SpikeEngine.actor(__ks.state.game)"); await act(phones[i], {"type": "MOVE", "seat": i, "m": "junk"}); await T.wait_for_function("__ks.state.game.phase==='result'"); await A.wait_for_timeout(900); l = [[x for x in await log(q, 0) if x != "turn"] for q in (A, B, T)]
            check((await G(A))["phase"] == "result" and l[1 - i] == ["win"] and l[i] == [] and l[2] == ["win"], f"the winner’s phone and the Table Screen cheer, the loser’s doesn’t {l}"); await act(A, {"type": "NEXT"}); await T.wait_for_function("__ks.state.game.phase==='over'"); await A.wait_for_timeout(900); l = [[x for x in await log(q, 0) if x != "turn"] for q in (A, B, T)]; check(l[1 - i] == ["pot"] and l[i] == [] and l[2] == ["pot"], f"and hear the pot {l}"); await B.evaluate("__ks.sfx.set('turn');__ks.render()")
            for q in (A, B):   # a first win earns achievements, whose pop-up covers the speaker until it is tapped away
                for _ in range(40):
                    if not await q.locator(".achv").count(): break
                    await q.evaluate("document.querySelectorAll('.achv').forEach(e=>e.click())"); await q.wait_for_timeout(250)
            await B.click(".spkb"); check(await level(B) == "off", "the speaker mutes a phone"); await shot(B, "phone-off"); await B.click(".spkb"); check(await level(B) == "turn", "and goes back to My Turn Only"); await A.click(".spkb"); await A.click(".spkb"); check(await level(A) == "all", "or to All Sounds")
            await A.reload(); await A.wait_for_timeout(900); check(await log(A) == [], "reloading mid-game plays nothing")

            # ---- someone who had already turned the chime off
            # ---- a phone that had today's chime, and has never used the new controls, is muted too, but is still told it's their turn
            await A.evaluate("document.querySelectorAll('[data-a=alert-x]').forEach(e=>e.click())"); await B.evaluate("(()=>{const k='kessel-sabacc-profile',p=JSON.parse(localStorage.getItem(k));p.sound=true;localStorage.setItem(k,JSON.stringify(p));localStorage.removeItem('sabacc-sound')})()"); await B.reload(); await B.wait_for_function("__ks.state"); check(await level(B) == "off", "a phone with the old chime on starts off"); await B.mouse.click(5, 700)
            async def same():
                for _ in range(60):
                    if len({await q.evaluate("__ks.net.view.session.version") for q in (A, B)}) == 1: return
                    await A.wait_for_timeout(50)
            for t in ("NEW_GAME", "DEALT"): await wait(); await same(); await act(phones[(await G(A))["dealer"]] if t == "DEALT" else A, {"type": t})
            await wait(); await same(); g = await G(A)
            if g["order"][g["pos"]] != 1: await B.evaluate("document.querySelectorAll('[data-a=alert-x]').forEach(e=>e.click())"); await act(A, {"type": "MOVE", "seat": 0, "m": "stand"})
            await B.wait_for_function("document.querySelector('.yt')?.textContent.includes('Your Turn')"); check(await log(B) == [], "muted: Your Turn still fills the screen, without a sound"); await shot(B, "muted-turn")
            await b.close()
    finally: srv.terminate()
    print("ERRORS", errs)
asyncio.run(main())
