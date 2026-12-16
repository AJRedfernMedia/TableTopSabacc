"""Hidden admin entry: hold the home cards for 2 s, Admin link after sign-in, gone after Sign Out. Run: python3 tests/admin_entry.py"""
import asyncio, subprocess
from playwright.async_api import async_playwright
import pathlib
R=str(pathlib.Path(__file__).resolve().parent.parent); E=[]
async def main():
    srv=subprocess.Popen(["node",R+"/tools/devserver.js","8797"],stdout=subprocess.PIPE); srv.stdout.readline()
    try:
        async with async_playwright() as p:
            b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":395,"height":755},has_touch=True,device_scale_factor=2)
            pg=await ctx.new_page(); pg.on("pageerror",lambda e:E.append(str(e)))
            await pg.goto("http://localhost:8797/?api=/api"); await pg.wait_for_selector(".home .logo")
            print("admin link before:", await pg.query_selector(".admlink") is not None)
            box=await pg.locator(".home .logo").bounding_box(); x,y=box["x"]+box["width"]/2,box["y"]+box["height"]/2
            await pg.mouse.move(x,y); await pg.mouse.down(); await pg.wait_for_timeout(800); await pg.mouse.up(); await pg.wait_for_timeout(1700)
            print("short press stays:", pg.url)
            await pg.mouse.down(); await pg.wait_for_timeout(2300); await pg.mouse.up(); await pg.wait_for_timeout(800)
            print("long press goes to:", pg.url)
            await pg.wait_for_selector(".stat"); await pg.click("[data-a=menu]"); await pg.screenshot(path="'+R+'/tests/shots/admin/9-admin-menu.png")
            await pg.click("a.mi[href='./']"); await pg.wait_for_selector(".home .logo"); print("back to tracker:", pg.url)
            await pg.goto("http://localhost:8797/?api=/api"); await pg.wait_for_selector(".home .logo"); print("admin link after sign-in:", await pg.query_selector(".admlink") is not None)
            await pg.screenshot(path="'+R+'/tests/shots/admin/9-home-admin-link.png")
            await pg.click(".admlink"); await pg.wait_for_selector(".stat"); await pg.click("[data-a=menu]"); await pg.click("[data-a=signout-x]"); await pg.wait_for_timeout(500)
            await pg.goto("http://localhost:8797/?api=/api"); await pg.wait_for_selector(".home .logo")
            print("admin link after sign out:", await pg.query_selector(".admlink") is not None)
            await b.close()
    finally: srv.terminate()
    print("ERRORS",E)
asyncio.run(main())
