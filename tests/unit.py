"""Rule checks: hand rankings, hand names, Shift Token effects, dealer and Reveal steps.
Needs: pip install playwright && playwright install chromium
Run: python3 tests/unit.py
"""
import pathlib
PAGE = (pathlib.Path(__file__).resolve().parent.parent / "index.html").as_uri()
SHOTS = str(pathlib.Path(__file__).resolve().parent / "shots")
pathlib.Path(SHOTS).mkdir(exist_ok=True)
import asyncio
from playwright.async_api import async_playwright
JS = r"""
() => {
 const {reduce,evalHand,rankKey}=window.__ks; const out=[];
 const fx=o=>Object.assign({cook:false,markdown:false,fraud:false,prime:null,immune:[],embargo:null,free:null},o);
 const H=(s,b,iv)=>({sand:s,blood:b,iv:iv||{sand:null,blood:null}});
 const cmpk=(a,b)=>{for(let i=0;i<a.length;i++){if(a[i]!==b[i])return a[i]-b[i]}return 0};
 const better=(h1,h2,f)=>cmpk(rankKey(evalHand(h1,f),f),rankKey(evalHand(h2,f),f))<0;
 out.push(['40 badges in 4 groups of full rows, each drawn', SabaccEngine.AVATARS.length===40&&SabaccEngine.BADGE_GROUPS.length===4&&SabaccEngine.BADGE_GROUPS.every(([g,ids])=>ids.length%8===0)&&SabaccEngine.AVATARS.every(id=>document.getElementById('i-'+id))]);
 out.push(['1/1 beats 6/6', better(H(1,1),H(6,6),fx())]);
 out.push(['cook: 6/6 beats 1/1', better(H(6,6),H(1,1),fx({cook:true}))]);
 out.push(['pure beats 1/1', better(H('sylop','sylop'),H(1,1),fx())]);
 out.push(['prime 4 beats 1/1', better(H(4,4),H(1,1),fx({prime:4}))]);
 out.push(['markdown sylop+3 not sabacc', !evalHand(H('sylop',3),fx({markdown:true})).sab]);
 out.push(['fraud imp=6', evalHand(H('imp',6),fx({fraud:true})).sab]);
 out.push(['1/3 beats 4/6', better(H(1,3),H(4,6),fx())]);
 out.push(['cook: 6/6 beats pure', better(H(6,6),H('sylop','sylop'),fx({cook:true}))]);
 out.push(['cook: 5/5 beats 1/1', better(H(5,5),H(1,1),fx({cook:true}))]);
 out.push(['names', [H('sylop','sylop'),H(1,1),H(2,2),H(5,5),H(6,6),H('sylop',3)].map(h=>evalHand(h,fx()).label).join('|')==='Pure Sabacc|Prime Sabacc|Sabacc (2\u2019s)|Sabacc (5\u2019s)|Cheap Sabacc|Sabacc (3\u2019s)']);
 out.push(['prime token renames', evalHand(H(4,4),fx({prime:4})).label==='Prime Sabacc' && evalHand(H(1,1),fx({prime:4})).label==='Sabacc (1\u2019s)']);
 out.push(['non-sabacc below cheap', better(H(6,6),H(1,2),fx())]);
 // flow: embargo & immunity
 let s=reduce(null,{type:'START',names:['A','B'],settings:{startCredits:1000,buyIn:100,chips:6,tokens:3}});

 s=reduce(s,{type:'DEAL',seat:0,ids:['embargo','refund','free-draw']}); s=reduce(s,{type:'DEAL',seat:1,ids:['immunity','target-tariff','general-tariff']});
 s=reduce(s,{type:'READY',seat:0}); s=reduce(s,{type:'READY',seat:1}); out.push(['coin after tokens', s.game.phase==='coin']); s=reduce(s,{type:'FLIP',result:0}); s=reduce(s,{type:'COIN_OK'}); out.push(['deal after coin', s.game.phase==='deal'&&s.game.dealer===1]); out.push(['no draw before deal', reduce(s,{type:'DRAW',seat:0})===s]); s=reduce(s,{type:'DEALT'}); out.push(['play after deal', s.game.phase==='play']);
 const r0=reduce(s,{type:'TOKEN',seat:0,id:'refund'}); out.push(['refund blocked with empty pot', r0===s]);
 s=reduce(s,{type:'TOKEN',seat:0,id:'embargo'}); out.push(['embargo set on B', s.game.fx.embargo===1]);
 s=reduce(s,{type:'DRAW',seat:0});
 out.push(['B cannot draw', reduce(s,{type:'DRAW',seat:1})===s]);
 s=reduce(s,{type:'TOKEN',seat:1,id:'immunity'}); s=reduce(s,{type:'STAND',seat:1});
 out.push(['embargo cleared', s.game.fx.embargo===null]);
 s=reduce(s,{type:'TOKEN',seat:0,id:'refund'}); out.push(['refund returns 1', s.game.ps[0].chips===6&&s.game.ps[0].inv===0]);
 s=reduce(s,{type:'STAND',seat:0});
 s=reduce(s,{type:'TOKEN',seat:1,id:'target-tariff',target:0}); out.push(['tariff A pays 2', s.game.ps[0].chips===4&&s.game.ps[0].inv===2]);
 out.push(['one token per turn', reduce(s,{type:'TOKEN',seat:1,id:'general-tariff'})===s]);
 out.push(['2p pool excludes audits', !s.game.ps[0].tokens.some(t=>t.id.includes('audit'))]);
 // round end: Reveal step, then dealer swaps
 s=reduce(s,{type:'STAND',seat:1}); s=reduce(s,{type:'STAND',seat:0}); s=reduce(s,{type:'STAND',seat:1});
 out.push(['reveal step after turn 3', s.game.phase==='preveal']);
 out.push(['no hand entry before Reveal', reduce(s,{type:'HAND',seat:0,fam:'sand',card:2})===s]);
 s=reduce(s,{type:'REVEAL'}); out.push(['hands after Reveal', s.game.phase==='reveal'&&!!s.game.ps[0].hand]);
 { // two Impostors: rolled one at a time (v0.2.48), and the older single roll still works
  let t=reduce(s,{type:'HAND',seat:0,fam:'sand',card:'imp'}); t=reduce(t,{type:'HAND',seat:0,fam:'blood',card:'imp'});
  out.push(['no roll before the cards are locked in', reduce(t,{type:'ROLL',seat:0,fam:'sand',dice:[1,2]})===t]);
  t=reduce(t,{type:'CARDS',seat:0});
  out.push(['cards locked: no card changes', reduce(t,{type:'HAND',seat:0,fam:'sand',card:3})===t]);
  const un=reduce(t,{type:'UNCARDS',seat:0}); out.push(['cards can be changed before rolling', un!==t&&!un.game.ps[0].hand.cards]);
  out.push(['2 imps: blood roll waits for sand', reduce(t,{type:'ROLL',seat:0,fam:'blood',dice:[1,2]})===t]);
  const before=t; t=reduce(t,{type:'ROLL',seat:0,fam:'sand',dice:[3,5]}); let hh=t.game.ps[0].hand;
  out.push(['undo refuses a roll', window.__ks.undoesRoll(before,t)&&!window.__ks.undoesRoll(t,reduce(t,{type:'DIE',seat:0,fam:'sand',i:0}))]);
  out.push(['no change of cards after a roll', reduce(t,{type:'UNCARDS',seat:0})===t]);
  out.push(['2 imps: sand roll sets no values', hh.iv.sand==null&&hh.iv.blood==null&&!hh.dice2]);
  out.push(['2 imps: no blood roll before a sand die is kept', reduce(t,{type:'ROLL',seat:0,fam:'blood',dice:[1,2]})===t]);
  out.push(['2 imps: sand cannot be rerolled', reduce(t,{type:'ROLL',seat:0,fam:'sand',dice:[6,6]})===t]);
  t=reduce(t,{type:'DIE',seat:0,fam:'sand',i:1}); t=reduce(t,{type:'ROLL',seat:0,fam:'blood',dice:[2,6]});
  out.push(['2 imps: sand keeps 5', t.game.ps[0].hand.iv.sand===5]);
  out.push(['2 imps: sand locked after blood roll', reduce(t,{type:'DIE',seat:0,fam:'sand',i:0})===t]);
  out.push(['2 imps: not ready before blood die', !t.game.ps[0].hand.iv.blood]);
  t=reduce(t,{type:'DIE',seat:0,fam:'blood',i:1}); hh=t.game.ps[0].hand;
  out.push(['2 imps: blood keeps 6', hh.iv.blood===6&&evalHand(hh,t.game.fx).label==='5/6, off by 1']);
  const lk=reduce(t,{type:'LOCK',seat:0}); out.push(['2 imps: can lock', lk!==t]);
  out.push(['no Edit My Hand after a roll', reduce(lk,{type:'UNLOCK',seat:0})===lk]);
  const pv=window.__ks.publicView(t); out.push(['cards-locked hand is face up', pv.game.ps[0].hand.sand==='imp'&&pv.game.ps[0].hand.iv.sand===5&&pv.game.ps[1].hand.hidden]);
  let o=reduce(s,{type:'HAND',seat:1,fam:'sand',card:'imp'}); o=reduce(o,{type:'HAND',seat:1,fam:'blood',card:'imp'}); o=reduce(o,{type:'ROLL',seat:1,dice:[4,2]});
  out.push(['old single roll still assigns both', o.game.ps[1].hand.iv.sand===4&&o.game.ps[1].hand.iv.blood===2]);
  let one=reduce(s,{type:'HAND',seat:1,fam:'blood',card:'imp'}); one=reduce(one,{type:'HAND',seat:1,fam:'sand',card:4}); one=reduce(one,{type:'CARDS',seat:1}); one=reduce(one,{type:'ROLL',seat:1,fam:'blood',dice:[1,4]}); one=reduce(one,{type:'DIE',seat:1,fam:'blood',i:1});
  out.push(['one imp with fam still works', one.game.ps[1].hand.iv.blood===4]);
 }
 for(const q of [0,1]){s=reduce(s,{type:'HAND',seat:q,fam:'sand',card:2});s=reduce(s,{type:'HAND',seat:q,fam:'blood',card:q?4:2});s=reduce(s,{type:'LOCK',seat:q})}
 s=reduce(s,{type:'NEXT'}); out.push(['round 2 dealer swaps', s.game.phase==='deal'&&s.game.dealer===0&&s.game.lead===1]);
 // v0.2: 3 to 6 players, sitting out, Prime Sabacc dice, privacy
 const E=SabaccEngine;
 out.push(['2 players: 12 tokens, 3+ players: all 16', E.poolFor(2).length===12&&E.poolFor(3).length===16]);
 let m=reduce(null,{type:'START',players:[{name:'A'},{name:'B'},{name:'C'},{name:'D'}],settings:{startCredits:1000,buyIn:100,chips:4,tokens:2}});
 out.push(['4 players start', m.game.ps.length===4&&m.game.pot===400]);
 for(const q of [0,1,2,3]){m=reduce(m,{type:'DEAL',seat:q,ids:q===0?['prime-sabacc','embargo']:['general-tariff','target-audit','refund']});m=reduce(m,{type:'READY',seat:q})}
 m=reduce(m,{type:'FLIP',result:2}); m=reduce(m,{type:'COIN_OK'});
 out.push(['4 players: order and dealer', m.game.order.join()==='2,3,0,1'&&m.game.dealer===1]);
 m=reduce(m,{type:'DEALT'}); m=reduce(m,{type:'STAND',seat:2}); m=reduce(m,{type:'STAND',seat:3});
 out.push(['prime needs its dice first', reduce(m,{type:'TOKEN',seat:0,id:'prime-sabacc',value:5}).game.fx.prime===5]);
 const pr=reduce(m,{type:'PRIME_ROLL',seat:0,dice:[2,3]});
 out.push(['prime value must be a rolled die', reduce(pr,{type:'TOKEN',seat:0,id:'prime-sabacc',value:5})===pr&&reduce(pr,{type:'TOKEN',seat:0,id:'prime-sabacc',value:3}).game.fx.prime===3]);
 out.push(['prime dice cannot be rerolled', reduce(pr,{type:'PRIME_ROLL',seat:0,dice:[6,6]})===pr]);
 const pv=E.publicView(pr);
 out.push(['public view hides unplayed tokens and dice', pv.game.ps[0].tokens.every(t=>t.id===null)&&!pv.game.ps[0].primeDice]);
 const mv=E.mergeView(pv,E.privateView(pr,0));
 out.push(['own phone sees own tokens', mv.game.ps[0].tokens[0].id==='prime-sabacc'&&mv.game.ps[1].tokens[0].id===null]);
 let x=reduce(null,{type:'START',players:[{name:'A'},{name:'B'},{name:'C'}],settings:{startCredits:300,buyIn:100,chips:1,tokens:1}});
 x.players[2].credits=50; x.game.phase='over'; x.game.over=true;
 x=reduce(x,{type:'NEW_GAME'});
 out.push(['short of buy-in sits out', x.game.ps[2].sitOut&&x.game.ps[2].out&&x.game.pot===200&&x.players[2].credits===50]);
 // Prime Sabacc and Cook the Books together: the one played last wins
 const both=(a,b)=>fx({cook:true,prime:2,primeAt:a,cookAt:b});
 out.push(['prime after cook: prime pair is best', better(H(2,2),H(6,6),both(2,1))&&better(H(2,2),H('sylop','sylop'),both(2,1))]);
 out.push(['prime after cook: rest stays flipped', better(H(6,6),H(5,5),both(2,1))&&better(H(1,1),H('sylop','sylop'),both(2,1))]);
 out.push(['cook after prime: prime flipped too', better(H(6,6),H(2,2),both(1,2))&&better(H(2,2),H('sylop','sylop'),both(1,2))&&better(H(1,1),H(2,2),both(1,2))]);
 out.push(['ladder wording', E.ladder(both(2,1))[0]==='Prime Sabacc (2/2)'&&E.ladder(both(1,2))[0]==='Cheap Sabacc (6/6)'&&E.ladder(fx({cook:true,prime:6,primeAt:1,cookAt:2}))[0]==='Sabacc (5’s)']);
 let pc=reduce(null,{type:'START',names:['A','B'],settings:{startCredits:1000,buyIn:100,chips:6,tokens:2}});
 pc=reduce(pc,{type:'DEAL',seat:0,ids:['cook-the-books','refund']});pc=reduce(pc,{type:'DEAL',seat:1,ids:['prime-sabacc','refund']});
 pc=reduce(pc,{type:'READY',seat:0});pc=reduce(pc,{type:'READY',seat:1});pc=reduce(pc,{type:'FLIP',result:0});pc=reduce(pc,{type:'COIN_OK'});pc=reduce(pc,{type:'DEALT'});
 pc=reduce(pc,{type:'TOKEN',seat:0,id:'cook-the-books'});pc=reduce(pc,{type:'STAND',seat:0});
 pc=reduce(pc,{type:'PRIME_ROLL',seat:1,dice:[3,4]});pc=reduce(pc,{type:'TOKEN',seat:1,id:'prime-sabacc',value:3});
 out.push(['token order is recorded', pc.game.fx.cookAt===1&&pc.game.fx.primeAt===2&&E.primeOnTop(pc.game.fx)&&/best hand/.test(pc.game.events[1].text)]);
 // v0.2.9: a finished game keeps its rounds and the Shift Tokens played, for the Nights History
 let h=reduce(null,{type:'START',names:['A','B'],settings:{startCredits:1000,buyIn:100,chips:1,tokens:2}});
 h=reduce(h,{type:'DEAL',seat:0,ids:['general-tariff','embargo']});h=reduce(h,{type:'DEAL',seat:1,ids:['refund','embargo']});h=reduce(h,{type:'READY',seat:0});h=reduce(h,{type:'READY',seat:1});
 h=reduce(h,{type:'FLIP',result:0});h=reduce(h,{type:'COIN_OK'});h=reduce(h,{type:'DEALT'});
 h=reduce(h,{type:'TOKEN',seat:0,id:'general-tariff'});
 for(let k=0;k<6;k++)h=reduce(h,{type:'STAND',seat:h.game.order[h.game.pos]});
 h=reduce(h,{type:'REVEAL'});
 for(const q of [0,1]){h=reduce(h,{type:'HAND',seat:q,fam:'sand',card:q?6:1});h=reduce(h,{type:'HAND',seat:q,fam:'blood',card:1});h=reduce(h,{type:'LOCK',seat:q})}
 const ng=h.night.games[0];
 out.push(['night keeps the game’s rounds', !!ng&&ng.history.length===1&&ng.history[0].rows.length===2&&ng.credits.length===2]);
 out.push(['round keeps the token played', !!ng&&ng.history[0].tokens.length===1&&ng.history[0].tokens[0].token==='general-tariff'&&ng.history[0].tokens[0].by===0]);
 const step=window.__ks.stepSettings, set=(c,b)=>({startCredits:c,buyIn:b,chips:8,tokens:3}), cr=(c,b,d)=>step(set(c,b),'startCredits',d).startCredits;
 out.push(['starting credits move by one buy-in', cr(1050,350,-1)===700&&cr(1050,350,1)===1400&&cr(700,350,-1)===350]);
 out.push(['starting credits stop at the buy-in', cr(350,350,-1)===350]);
 out.push(['starting credits land on whole buy-ins', cr(1050,375,-1)===750&&cr(1050,375,1)===1125&&cr(400,350,-1)===350]);
 out.push(['starting credits stay within the server limits', cr(100,25,-1)===100&&cr(150,75,-1)===150&&cr(99750,350,1)===99750&&cr(100000,350,1)===100000]);
 const up=step(set(350,350),'buyIn',1), keep=step(set(1050,350),'buyIn',1);
 out.push(['raising the buy-in lifts starting credits only when needed', up.buyIn===375&&up.startCredits===375&&keep.buyIn===375&&keep.startCredits===1050]);
 return out;
}"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page()
        await pg.goto(PAGE)
        for name,ok in await pg.evaluate(JS): print('PASS' if ok else 'FAIL', name)
        await b.close()
asyncio.run(main())
