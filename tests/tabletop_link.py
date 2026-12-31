"""Table Top linking in real pages against the local dev server: Player 1's profile,
Player 2 linking by QR link, a night counted for both, New Night keeping the link,
a request to a remembered player, the Join keypad taking a link code, and a guest
claiming a finished night. Screenshots go to tests/shots/tabletop/.
Run: python3 tests/tabletop_link.py   (ends with ERRORS [])
"""
import asyncio, json, pathlib, subprocess, urllib.request
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "tests" / "shots" / "tabletop"; SHOTS.mkdir(parents=True, exist_ok=True)
PORT = 8799
BASE = f"http://localhost:{PORT}/?api=/api"
ERRORS = []
BOT = 'section[data-seat="0"] '; TOP = 'section[data-seat="1"] '

PLAY = """() => { const K=window.__ks, D=a=>K.dispatch(a); let guard=0;
 while(guard++<3000){ const s=K.state, g=s.game; if(s.screen==='final') break;
  if(g.phase==='pick'){ g.ps.forEach((q,i)=>{ if(!q.ready&&!q.out){ D({type:'DEAL',seat:i}); D({type:'READY',seat:i}) } }); continue }
  if(g.phase==='coin'){ g.coin==null?D({type:'FLIP'}):D({type:'COIN_OK'}); continue }
  if(g.phase==='deal'){ D({type:'DEALT'}); continue }
  if(g.phase==='play'){ const i=g.order[g.pos]; if(!D({type:'DRAW',seat:i})) D({type:'STAND',seat:i}); continue }
  if(g.phase==='preveal'){ D({type:'REVEAL'}); continue }
  if(g.phase==='reveal'){ if(g.results){ D({type:'NEXT'}); continue }
   g.order.forEach(i=>{ const h=K.state.game.ps[i].hand; if(!h||h.locked) return; D({type:'HAND',seat:i,fam:'sand',card:1+(i+guard)%6}); D({type:'HAND',seat:i,fam:'blood',card:1+(i*3+guard)%6}); D({type:'LOCK',seat:i}) }); continue }
  if(g.phase==='over'){ D({type:'END_NIGHT'}); continue }
  break }
 return K.state.screen }"""

def api(op, who=None, **body):
    b = dict(body, op=op)
    if who: b.update(pid=who["pid"], key=who["key"])
    req = urllib.request.Request(f"http://localhost:{PORT}/api", data=json.dumps(b).encode(), headers={"content-type": "application/json"})
    try: return json.loads(urllib.request.urlopen(req).read())
    except urllib.error.HTTPError as e: return json.loads(e.read())

async def shot(pg, name): await pg.screenshot(path=str(SHOTS / f"{name}.png"))
async def who(pg): return await pg.evaluate("window.__ks.net.profile")
def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name, extra)
    if not cond: ERRORS.append(name)

async def fits(pg, name):
    over = await pg.evaluate("[...document.querySelectorAll('section>.pane')].filter(p=>p.scrollHeight>p.clientHeight+1).length")
    check(f"{name}: both halves fit", over == 0, over)

async def wait_synced(pg):
    for _ in range(40):
        if not await pg.evaluate("window.__ks.tt.night.dirty"): return True
        await pg.wait_for_timeout(150)
    return False

async def main():
    srv = subprocess.Popen(["node", str(ROOT / "tools" / "devserver.js"), str(PORT)], stdout=subprocess.PIPE)
    srv.stdout.readline()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            pages = []
            for i, nm in enumerate(["AJ", "Sam", "Jo"]):
                ctx = await b.new_context(viewport={"width": 395, "height": 755}, device_scale_factor=2)
                pg = await ctx.new_page()
                pg.on("console", lambda m, i=i: ERRORS.append(f"{i}: {m.text}") if m.type == "error" and "the server responded with a status of 4" not in m.text else None)
                pg.on("pageerror", lambda e, i=i: ERRORS.append(f"{i}: {e}"))
                await pg.goto(BASE)
                await pg.click("[data-a=go-profile]"); await pg.fill("input[data-pf=name]", nm)
                await pg.click(f"[data-a=pf-avatar] >> nth={i + 2}")
                await pg.click("[data-a=pf-save]"); await pg.wait_for_timeout(300)
                pages.append(pg)
            aj, sam, jo = pages
            AJ, SAM, JO = [await who(x) for x in pages]

            # night 1: AJ is Player 1 from his profile, Sam links by the QR link
            await aj.click("[data-a=play]"); await aj.click("[data-a=game-ok]")
            check("Player 1 is AJ's profile", "AJ" in await aj.inner_text(BOT + ".ttp"))
            await shot(aj, "1-names"); await fits(aj, "names")
            await aj.click(BOT + "[data-a=tt-guest]")
            check("guest shows a name box", await aj.locator(BOT + "input[data-name='0']").count() == 1)
            await aj.click(BOT + "[data-a=tt-guest]")
            await aj.click(BOT + "[data-a=tt-pick]"); await aj.wait_for_selector(BOT + ".sheet")
            await shot(aj, "1b-link-sheet")
            await aj.click(BOT + ".sheet [data-a=tt-link]:not([data-pid])"); await aj.wait_for_selector(TOP + ".ttlink .qr svg")
            await shot(aj, "2-link-qr"); await fits(aj, "link QR")
            code = await aj.evaluate("window.__ks.tt.set.link.code")
            await sam.goto(BASE + "&link=" + code); await sam.wait_for_selector("[data-a=lk-yes]")
            await shot(sam, "3-sam-confirm")
            await sam.click("[data-a=lk-yes]"); await sam.wait_for_timeout(300)
            await aj.wait_for_selector(BOT + ".ttp:has([data-a=tt-unlink])", timeout=5000)
            await shot(aj, "4-linked"); await fits(aj, "linked")
            check("Sam shown on both halves", "Sam" in await aj.inner_text(TOP + ".ttp") and await aj.locator(BOT + ".ttp:has-text('Sam')").count() == 1)
            await aj.click(BOT + "[data-a=confirm-names]")
            st = await aj.evaluate("window.__ks.state")
            check("START carries both profiles", [x["pid"] for x in st["players"]] == [AJ["pid"], SAM["pid"]])
            check("night played", await aj.evaluate(PLAY) == "final")
            check("night sent", await wait_synced(aj))
            s_sam = api("profile.get", SAM)["profile"]["stats"]; s_aj = api("profile.get", AJ)["profile"]["stats"]
            check("Sam's stats counted", s_sam["nights"] == 1 and s_sam["tableTop"]["nights"] == 1 and s_sam["games"] >= 1, s_sam)
            check("AJ's stats counted", s_aj["nights"] == 1 and s_aj["tableTop"]["games"] == s_aj["games"], s_aj)
            check("no claim button for linked seats", await aj.locator("[data-a=tt-claim]").count() == 0)
            await shot(aj, "5-final")

            # night 2: New Night keeps Sam linked
            await aj.click(BOT + "[data-a=newnight]")
            check("New Night keeps Sam", "Sam" in await aj.inner_text(TOP + ".ttp"))
            await aj.click(BOT + "[data-a=confirm-names]")
            await aj.evaluate(PLAY); check("second night sent", await wait_synced(aj))
            check("Sam has two nights", api("profile.get", SAM)["profile"]["stats"]["nights"] == 2)

            # night 3: Sam is remembered; a request goes to his phone, which is on the start screen
            await sam.goto(BASE); await sam.wait_for_timeout(300)
            await aj.click(BOT + "[data-a=title]"); await aj.click("[data-a=play]"); await aj.click("[data-a=game-ok]")
            await aj.click(BOT + "[data-a=tt-pick]")
            check("Sam in Recent", await aj.locator(BOT + ".sheet .recent .chip").count() == 1)
            await shot(aj, "6-recent")
            await aj.click(BOT + ".sheet .recent .chip"); await aj.wait_for_selector(TOP + ".ttlink")
            await shot(aj, "7-waiting")
            await sam.wait_for_selector("[data-a=lk-no]", timeout=6000)
            await shot(sam, "8-sam-asked")
            await sam.click("[data-a=lk-no]")
            await aj.wait_for_selector(BOT + "[data-a=tt-pick]", timeout=6000)
            check("decline clears the request", await aj.evaluate("window.__ks.tt.set.link") is None)
            # Jo links with the Join keypad
            await aj.click(BOT + "[data-a=tt-pick]"); await aj.click(BOT + ".sheet [data-a=tt-link]:not([data-pid])"); await aj.wait_for_selector(TOP + ".ttlink")
            code = await aj.evaluate("window.__ks.tt.set.link.code")
            await jo.click("[data-a=go-join]")
            for ch in code: await jo.click(f"[data-a=key][data-k='{ch}']")
            await jo.click("[data-a=join-go]"); await jo.wait_for_selector("[data-a=lk-yes]")
            await jo.click("[data-a=lk-yes]")
            await aj.wait_for_selector(TOP + ".ttp", timeout=5000)
            check("Jo linked from the keypad", "Jo" in await aj.inner_text(TOP + ".ttp"))

            # night 4: Jo unlinks and plays as a guest, then claims the night
            await aj.click(BOT + "[data-a=tt-unlink]")
            await aj.fill(BOT + "input[data-name='1']", "Guesty")
            await shot(aj, "8b-added-by-name"); await fits(aj, "added by name")
            await aj.click(BOT + "[data-a=confirm-names]")
            await aj.evaluate(PLAY)
            check("guest night sent for AJ", await wait_synced(aj))
            await aj.click(TOP + "[data-a=tt-claim]"); await aj.wait_for_selector(TOP + ".sheet .qr svg")
            await shot(aj, "9-claim-qr")
            claim = await aj.evaluate("window.__ks.tt.night.gid") and (await aj.inner_text(TOP + ".ccode")).replace("-", "")
            await jo.goto(BASE + "&claim=" + claim); await jo.wait_for_selector("[data-a=cl-yes]")
            await shot(jo, "10-jo-claim")
            await jo.click("[data-a=cl-yes]"); await jo.wait_for_timeout(500)
            s_jo = api("profile.get", JO)["profile"]["stats"]
            check("Jo has the guest night", s_jo["nights"] == 1 and s_jo["tableTop"]["nights"] == 1, s_jo)
            await jo.wait_for_selector(".pfmenu")
            await shot(jo, "11-jo-profile")
            check("AJ has three nights", api("profile.get", AJ)["profile"]["stats"]["nights"] == 3)
            # Nights History on Sam's phone
            await sam.goto(BASE); await sam.click("[data-a=go-profile]"); await sam.click("[data-a=nh-open]"); await sam.wait_for_selector(".nrow")
            check("Sam sees his two nights", await sam.locator(".nrow").count() == 2)
            await shot(sam, "12-nights-history"); await sam.screenshot(path=str(SHOTS / "12b-nights-full.png"), full_page=True)
            await sam.click(".nrow >> nth=0"); await sam.wait_for_selector(".gcard")
            await sam.click(".gcard summary >> nth=0"); await sam.wait_for_selector(".gcard[open] .rnd")
            check("night shows rounds and hands", await sam.locator(".gcard[open] .hands li").count() >= 2)
            await shot(sam, "13-night"); await sam.screenshot(path=str(SHOTS / "13b-night-full.png"), full_page=True)
            await sam.click("[data-a=nh-list]"); await sam.wait_for_selector(".nrow")
            # the same nights in the admin portal (local test admin)
            await jo.goto(f"http://localhost:{PORT}/admin.html?api=1"); await jo.wait_for_selector(".stat")
            await jo.click("[data-a=menu]"); await jo.click("[data-a=tab][data-t=players]"); await jo.click("[data-a=pick-player]:has-text('Sam')")
            await jo.wait_for_selector("[data-a=p-night]")
            check("admin lists Sam's nights", await jo.locator("[data-a=p-night]").count() == 2)
            await jo.screenshot(path=str(SHOTS / "14-admin-player.png"), full_page=True)
            await jo.click("[data-a=p-night] >> nth=0"); await jo.wait_for_selector(".gcard")
            await jo.click(".gcard summary >> nth=0"); await jo.wait_for_timeout(200)
            await jo.screenshot(path=str(SHOTS / "15-admin-night.png"), full_page=True)
            before = api("profile.get", SAM)["profile"]["stats"]
            await jo.click("[data-a=n-delete]"); await jo.fill(".ov input", "DELETE"); await jo.click(".ov [data-x=yes]")
            await jo.wait_for_selector("[data-a=p-code]")
            after = api("profile.get", SAM)["profile"]["stats"]
            check("deleting a night takes it off the stats", after["nights"] == before["nights"] - 1 and after["tableTop"]["nights"] == before["tableTop"]["nights"] - 1 and after["games"] < before["games"], (before, after))
            check("night gone from the history", await jo.locator("[data-a=p-night]").count() == 1)
            await jo.screenshot(path=str(SHOTS / "16-admin-buttons.png"))
            await b.close()
    finally:
        srv.terminate()
    print("ERRORS", ERRORS)

asyncio.run(main())
