"""Plays a full game through the real page on a phone-sized screen and saves screenshots to tests/shots/.
Needs: pip install playwright && playwright install chromium
Run: python3 tests/test.py
"""
import pathlib
PAGE = (pathlib.Path(__file__).resolve().parent.parent / "index.html").as_uri()
SHOTS = str(pathlib.Path(__file__).resolve().parent / "shots")
pathlib.Path(SHOTS).mkdir(exist_ok=True)
import asyncio, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width':390,'height':844}, device_scale_factor=2)
        errs=[]
        pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(PAGE)
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=SHOTS+'/1-title.png')
        bot='section[data-seat="0"] '; top='section[data-seat="1"] '
        await pg.click(bot+'[data-a=play]'); await pg.click("[data-a=game-ok]")
        await pg.fill(bot+'input[data-name="0"]', 'AJ'); await pg.fill(bot+'input[data-name="1"]', 'Sam')
        await pg.screenshot(path=SHOTS+'/2-names.png')
        await pg.click(bot+'[data-a=confirm-names]')
        await pg.click(bot+'[data-a=pick][data-id=target-tariff]')
        await pg.click(bot+'[data-a=pick][data-id=cook-the-books]')
        await pg.click(bot+'[data-a=pick][data-id=prime-sabacc]')
        await pg.click(top+'[data-a=deal]')
        await pg.screenshot(path=SHOTS+'/4-pick.png')
        await pg.click(bot+'[data-a=guide]'); await pg.screenshot(path=SHOTS+'/4b-guide.png'); await pg.click(bot+'[data-a=close]')
        await pg.click(bot+'[data-a=ready]'); await pg.click(top+'[data-a=ready]')
        await pg.click(bot+'[data-a=flip]')
        await pg.wait_for_timeout(900); await pg.screenshot(path=SHOTS+'/3a-spin.png')
        await pg.wait_for_timeout(1000)
        await pg.screenshot(path=SHOTS+'/3-coin.png')
        await pg.click(top+'[data-a=coin-ok]')
        await pg.screenshot(path=SHOTS+'/3b-deal.png')
        await pg.click('[data-a=dealt]')
        st = await pg.evaluate('window.__ks.state')
        print('phase', st['game']['phase'], 'starter', st['game']['coin'], 'tokens', [[t['id'] for t in q['tokens']] for q in st['game']['ps']])
        await pg.screenshot(path=SHOTS+'/5-play.png')
        bad=await pg.evaluate("""()=>{const o=[];document.querySelectorAll('.hd .tb').forEach(t=>{t.querySelectorAll('*').forEach(e=>{const c=getComputedStyle(e);if(e.tagName!=='I'&&(parseFloat(c.borderBottomWidth)||parseFloat(c.borderTopWidth)))o.push('stray line in the round box: '+e.textContent)});const k=[...t.children].map(e=>e.getBoundingClientRect()).sort((a,b)=>a.top-b.top);k.forEach((r,j)=>{if(j&&r.top<k[j-1].bottom-2)o.push('overlap in the round box: '+t.textContent)})});return [o,document.querySelectorAll('.hd .tb').length]}"""); assert bad==[[],2], bad
        # play through 3 turns
        for step in range(6):
            st = await pg.evaluate('window.__ks.state'); g=st['game']
            act = g['order'][g['pos']]; sec = f'section[data-seat="{act}"] '
            if act==0 and step<2:
                tid = 'target-tariff' if step==0 else 'prime-sabacc'
                await pg.click(sec+f'[data-a=tk][data-id={tid}]')
                await pg.screenshot(path=SHOTS+f'/6-preview-{step}.png')
                await pg.click(sec+'[data-a=pv][data-d="1"]'); await pg.screenshot(path=SHOTS+f'/6c-cycle-{step}.png'); await pg.click(sec+'[data-a=pv][data-d="-1"]'); await pg.click(sec+'[data-a=tk-play]')
                if tid=='prime-sabacc':
                    await pg.screenshot(path=SHOTS+'/6b-prime.png')
                    await pg.click(sec+'[data-a=prime] >> nth=0')
                await pg.screenshot(path=SHOTS+f'/7-toast-{step}.png')
            btn = 'draw' if step%2==0 else 'stand'
            if await pg.is_disabled(sec+f'[data-a={btn}]'): btn='stand'
            await pg.click(sec+f'[data-a={btn}]')
        st = await pg.evaluate('window.__ks.state'); g=st['game']
        print('after turns phase', g['phase'], 'fx', g['fx'], [(q['chips'],q['inv']) for q in g['ps']])
        await pg.click('[data-a=toast-x]') if await pg.locator('[data-a=toast-x]').count() else None
        # hands
        await pg.screenshot(path=SHOTS+'/7b-preveal.png')
        await pg.click(top+'[data-a=reveal]')
        await pg.click(bot+'[data-a=card][data-f=sand][data-v="3"]')
        await pg.click(bot+'[data-a=card][data-f=blood][data-v=imp]'); await pg.screenshot(path=SHOTS+'/8a-imp.png')
        await pg.click(bot+'[data-a=cards]')
        await pg.screenshot(path=SHOTS+'/8b-preroll.png'); await pg.click(bot+'[data-a=roll]'); await pg.wait_for_timeout(300); await pg.screenshot(path=SHOTS+'/8c-rolling.png'); await pg.wait_for_timeout(600); await pg.screenshot(path=SHOTS+'/8d-rolled.png')
        await pg.click(bot+'[data-a=die] >> nth=0')
        # two Impostors: Sand roll and pick, then Blood roll and pick
        await pg.click(top+'[data-a=card][data-f=sand][data-v=imp]')
        await pg.click(top+'[data-a=card][data-f=blood][data-v=imp]'); await pg.screenshot(path=SHOTS+'/8d-two-imps-cards.png')
        if await pg.locator(top+'[data-a=roll]').count(): errs.append('roll shown before cards locked')
        await pg.click(top+'[data-a=cards]'); await pg.screenshot(path=SHOTS+'/8e-two-imps.png')
        await pg.click(top+'[data-a=roll][data-f=sand]'); await pg.wait_for_timeout(900)
        if not await pg.is_disabled(top+'[data-a=undo]'): errs.append('undo allowed after a roll')
        await pg.click(top+'[data-a=die][data-f=sand] >> nth=0'); await pg.screenshot(path=SHOTS+'/8f-sand-kept.png')
        if not await pg.is_disabled(top+'[data-a=lock]'): errs.append('lock enabled before blood roll')
        await pg.click(top+'[data-a=roll][data-f=blood]'); await pg.wait_for_timeout(900)
        await pg.click(top+'[data-a=die][data-f=blood] >> nth=1'); await pg.screenshot(path=SHOTS+'/8g-both-kept.png')
        h2=(await pg.evaluate('window.__ks.state'))['game']['ps'][1]['hand']
        if not (h2['iv']['sand']==h2['dice'][0] and h2['iv']['blood']==h2['dice2'][1]): errs.append('two imps values '+str(h2))
        await pg.screenshot(path=SHOTS+'/8-reveal.png')
        await pg.click(bot+'[data-a=lock]'); await pg.click(top+'[data-a=lock]')
        await pg.wait_for_timeout(500); await pg.screenshot(path=SHOTS+'/9a-splash.png')
        await pg.click(bot+'[data-a=splash-x]'); await pg.wait_for_timeout(2100)
        await pg.screenshot(path=SHOTS+'/9-results.png')
        st = await pg.evaluate('window.__ks.state'); g=st['game']
        print('results', [(r['i'], r['e']['label'], r['win'], r['back'], r['lost'], r['pen'], r['chips']) for r in g['results']['rows']])
        # loop rounds until game over: everyone stands, bottom hand 6/6 with no prime? random rounds
        for rnd in range(30):
            st = await pg.evaluate('window.__ks.state'); g=st['game']
            if g['phase']=='over': break
            if g['phase']=='deal':
                await pg.click('[data-a=dealt]'); continue
            if g['phase']=='preveal':
                await pg.click(bot+'[data-a=reveal]'); continue
            if g['phase']=='reveal' and g['results']:
                while await pg.locator('[data-a=splash-x]').count(): await pg.locator('[data-a=splash-x]').first.click()
                await pg.click('section[data-seat="0"] [data-a=next]'); continue
            if g['phase']=='play':
                act = g['order'][g['pos']]; sec=f'section[data-seat="{act}"] '
                btn='draw' if not await pg.is_disabled(sec+'[data-a=draw]') else 'stand'
                await pg.click(sec+f'[data-a={btn}]'); continue
            if g['phase']=='reveal':
                await pg.click(bot+'[data-a=card][data-f=sand][data-v="2"]'); await pg.click(bot+'[data-a=card][data-f=blood][data-v="2"]')
                await pg.click(top+'[data-a=card][data-f=sand][data-v="1"]'); await pg.click(top+'[data-a=card][data-f=blood][data-v="6"]')
                await pg.click(bot+'[data-a=lock]'); await pg.click(top+'[data-a=lock]')
        for i in range(60):
            st = await pg.evaluate('window.__ks.state'); g=st['game']
            if g['phase']=='over': break
            if g['phase']=='deal':
                await pg.click('[data-a=dealt]'); continue
            if g['phase']=='preveal':
                await pg.click(bot+'[data-a=reveal]'); continue
            if g['phase']=='reveal' and g['results']:
                while await pg.locator('[data-a=splash-x]').count(): await pg.locator('[data-a=splash-x]').first.click()
                await pg.click(bot+'[data-a=next]'); continue
            if g['phase']=='play':
                act = g['order'][g['pos']]; sec=f'section[data-seat="{act}"] '
                btn='draw' if not await pg.is_disabled(sec+'[data-a=draw]') else 'stand'
                await pg.click(sec+f'[data-a={btn}]'); continue
            if g['phase']=='reveal':
                await pg.click(bot+'[data-a=card][data-f=sand][data-v="2"]'); await pg.click(bot+'[data-a=card][data-f=blood][data-v="2"]')
                await pg.click(top+'[data-a=card][data-f=sand][data-v="1"]'); await pg.click(top+'[data-a=card][data-f=blood][data-v="6"]')
                await pg.click(bot+'[data-a=lock]'); await pg.click(top+'[data-a=lock]')
        st = await pg.evaluate('window.__ks.state')
        print('game phase', st['game']['phase'], 'credits', [(p['name'],p['credits'],p['wins'],p['played']) for p in st['players']], st['night'])
        await pg.screenshot(path=SHOTS+'/10-over.png')
        await pg.click(bot+'[data-a=newgame]')
        await pg.click(bot+'[data-a=deal]'); await pg.click(top+'[data-a=deal]'); await pg.click(bot+'[data-a=ready]'); await pg.click(top+'[data-a=ready]')
        await pg.click(bot+'[data-a=flip]'); await pg.wait_for_timeout(1800); await pg.click(bot+'[data-a=coin-ok]'); await pg.click('[data-a=dealt]')
        st = await pg.evaluate('window.__ks.state'); print('game2', st['game']['no'], st['game']['pot'], [p['credits'] for p in st['players']])
        await pg.click(bot+'[data-a=menu]'); await pg.screenshot(path=SHOTS+'/11-menu.png')
        await pg.click(bot+'[data-a=endnight]'); await pg.click(bot+'[data-a=yes]')
        await pg.screenshot(path=SHOTS+'/12-final.png')
        st = await pg.evaluate('window.__ks.state'); print('final', st['screen'], [p['credits'] for p in st['players']], st['ended'])
        # v0.2.20: the Night Recap picture
        await pg.click(bot+'[data-a=recap]'); await pg.wait_for_selector('.recapov img'); await pg.wait_for_timeout(300)
        await pg.screenshot(path=SHOTS+'/12b-recap.png')
        src = await pg.locator('.recapov img').get_attribute('src')
        import base64; open(SHOTS+'/12c-recap-image.png','wb').write(base64.b64decode(src.split(',')[1]))
        if not src.startswith('data:image/png'): errs.append('recap image')
        await pg.click('.recapov [data-x=close]')
        if await pg.locator('.recapov').count(): errs.append('recap close')
        # v0.2.20: the in-game Guide has the card symbols
        await pg.click(bot+'[data-a=menu]'); await pg.click(bot+'[data-a=rules]'); await pg.click(bot+'[data-a=tab][data-t=cards]')
        await pg.screenshot(path=SHOTS+'/12d-guide-cards.png')
        if not await pg.locator(bot+'.cardgrid').count(): errs.append('guide cards')
        await pg.click(bot+'[data-a=close]')
        # reload persistence
        await pg.reload(); await pg.wait_for_timeout(300)
        print('resume button', await pg.locator('[data-a=resume]').count())
        # v0.2.23: a finished night offers its results, not "Resume"
        await pg.click('[data-a=title]') if await pg.locator('[data-a=title]').count() else None
        await pg.wait_for_timeout(200)
        rt = await pg.locator('[data-a=resume]').first.inner_text() if await pg.locator('[data-a=resume]').count() else ''
        print('resume label', rt)
        if 'Results' not in rt: errs.append('finished night label')
        await pg.screenshot(path=SHOTS+'/13-home-finished.png')
        print('ERRORS', errs)
        await b.close()
asyncio.run(main())
