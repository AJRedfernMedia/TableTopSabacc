import asyncio, subprocess, json
from playwright.async_api import async_playwright
import pathlib; ROOT=str(pathlib.Path(__file__).resolve().parents[1]); PORT=8791; BASE=f"http://localhost:{PORT}/?api=/api"
async def main():
    srv=subprocess.Popen(["node",ROOT+"/tools/devserver.js",str(PORT)],stdout=subprocess.PIPE); srv.stdout.readline(); errs=[]
    try:
        async with async_playwright() as p:
            b=await p.chromium.launch(); pg=await (await b.new_context(viewport={"width":395,"height":755})).new_page(); pg.on("pageerror",lambda e:errs.append(str(e)))
            await pg.goto(BASE); await pg.click("[data-a=go-profile]"); await pg.fill("input[data-pf=name]","AJ")
            await pg.click("[data-a=pf-avatar][data-v=b-black-sun]"); await pg.click("[data-a=pf-save]"); await pg.wait_for_timeout(500)
            key=await pg.evaluate("Object.keys(localStorage).find(k=>k.startsWith('kessel-sabacc-profile'))")
            await pg.evaluate(f"(()=>{{const p=JSON.parse(localStorage['{key}']);p.avatar=null;p.colour='#38cbbb';localStorage['{key}']=JSON.stringify(p)}})()")
            await pg.reload(); await pg.wait_for_timeout(1500)
            a=await pg.evaluate("[window.__ks.net.profile.avatar, document.querySelector('.pfmi use')?.getAttribute('href')]")
            print("after reload:",a)
            if a[0]!='b-black-sun' or a[1]!='#i-b-black-sun': errs.append('not synced')
            await b.close()
    finally: srv.kill()
    print("ERRORS",errs)
asyncio.run(main())
