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
 for(const q of [0,1]){s=reduce(s,{type:'HAND',seat:q,fam:'sand',card:2});s=reduce(s,{type:'HAND',seat:q,fam:'blood',card:q?4:2});s=reduce(s,{type:'LOCK',seat:q})}
 s=reduce(s,{type:'NEXT'}); out.push(['round 2 dealer swaps', s.game.phase==='deal'&&s.game.dealer===0&&s.game.lead===1]);
 return out;
}"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page()
        await pg.goto(PAGE)
        for name,ok in await pg.evaluate(JS): print('PASS' if ok else 'FAIL', name)
        await b.close()
asyncio.run(main())
