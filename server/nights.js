/* ============================================================
   Table Top Sabacc: the Nights History.
   When a night ends (online or Table Top), the server keeps a record
   of it: the players and their final credits, and every game with its
   rounds, hands and Shift Cards. Used by the `game` function (players
   see their own nights) and the `admin` function (any player's nights
   and stats). tools/build.py copies this file beside both functions.
   ============================================================ */
(function(root){
"use strict";

/* the record kept for one finished night */
function nightRecord(kind,ref,s,pids,startedAt,endedAt){
 const start=s.settings.startCredits, top=Math.max(...s.players.map(p=>p.credits));
 const lead=s.players.map((p,i)=>p.credits===top?i:-1).filter(i=>i>=0);
 const players=s.players.map((p,i)=>({pid:pids[i]||null,name:p.name,colour:p.colour,avatar:p.avatar||null,credits:p.credits,net:p.credits-start,wins:p.wins||0,played:p.played||0}));
 return {kind,ref,started_at:startedAt,ended_at:endedAt,settings:s.settings,players,games:(s.night&&s.night.games)||[],
  winner:lead.length===1?lead[0]:null,note:s.ended||null,pids:players.map(p=>p.pid).filter(Boolean)};
}

/* which game a night was: only Kessel nights (no game in their settings) count in the Kessel stats */
const gameOf=n=>(n&&n.settings&&n.settings.game)||'kessel';
const placeOf=(n,i)=>1+n.players.filter(p=>p.credits>n.players[i].credits).length;

/* one line in a list of nights, seen by player `pid` (or by the admin, with no pid) */
function summary(n,pid){
 const me=pid?n.players.findIndex(p=>p.pid===pid):-1;
 return {id:n.id,kind:n.kind,game:gameOf(n),started:n.started_at,ended:n.ended_at,games:(n.games||[]).length,winner:n.winner,me,
  place:me<0?null:placeOf(n,me),net:me<0?null:n.players[me].net,
  players:n.players.map(p=>({name:p.name,colour:p.colour,avatar:p.avatar,credits:p.credits,net:p.net,wins:p.wins}))};
}

/* stats worked out from a player's nights */
function insights(nights,pid){
 const mine=nights.filter(n=>gameOf(n)==='kessel').map(n=>({n,i:n.players.findIndex(p=>p.pid===pid)})).filter(x=>x.i>=0);
 const out={nights:mine.length,nightsWon:0,best:null,worst:null,averageNet:0,tokensPlayed:0,favouriteToken:null,favouriteCount:0,
  sabaccs:0,pureSabaccs:0,handsRevealed:0,biggestPotWon:0,bestStreak:0};
 if(!mine.length)return out;
 const tokens={}; let total=0, streak=0;
 mine.slice().sort((a,b)=>Date.parse(a.n.ended_at)-Date.parse(b.n.ended_at)).forEach(({n,i})=>{
  const net=n.players[i].net; total+=net;
  if(n.winner===i){out.nightsWon++;streak++;out.bestStreak=Math.max(out.bestStreak,streak)}else streak=0;
  if(!out.best||net>out.best.net)out.best={id:n.id,net,date:n.ended_at};
  if(!out.worst||net<out.worst.net)out.worst={id:n.id,net,date:n.ended_at};
  (n.games||[]).forEach(g=>{
   if((g.winners||[]).includes(i))out.biggestPotWon=Math.max(out.biggestPotWon,Math.floor(g.pot/g.winners.length));
   (g.history||[]).forEach(r=>{
    (r.rows||[]).forEach(row=>{if(row.i!==i)return;out.handsRevealed++;
     if(/Sabacc/.test(row.label||''))out.sabaccs++;if(row.label==='Pure Sabacc')out.pureSabaccs++});
    (r.tokens||[]).forEach(t=>{if(t.by!==i)return;out.tokensPlayed++;tokens[t.token]=(tokens[t.token]||0)+1});
   });
  });
 });
 out.averageNet=Math.round(total/mine.length);
 Object.assign(out,more(mine));
 const fav=Object.entries(tokens).sort((a,b)=>b[1]-a[1])[0];
 if(fav){out.favouriteToken=fav[0];out.favouriteCount=fav[1]}
 return out;
}


/* v0.2.54: the My Stats screen. A hand's type, best first, ignoring the
   effects of that round (Cook the Books flips the ladder only for one round) */
function handType(label){
 label=label||'';
 if(label==='Pure Sabacc')return{t:'Pure Sabacc',r:0};
 if(label==='Prime Sabacc')return{t:'Prime Sabacc',r:1};
 if(label==='Cheap Sabacc')return{t:'Cheap Sabacc',r:7};
 let m=/^Sabacc \((\d)/.exec(label); if(m)return{t:`Sabacc (${m[1]}\u2019s)`,r:1+(+m[1])};
 m=/off by (\d+)/.exec(label); if(m)return{t:`Off by ${m[1]}`,r:10+(+m[1])};
 return null;
}
const runs=()=>({best:0,current:0});
const step=(x,won)=>{x.current=won?x.current+1:0;x.best=Math.max(x.best,x.current)};
function more(mine){
 const streaks={rounds:runs(),games:runs(),nights:runs()};
 const counts={}, played={}, onMe={}, wonWith={}, wonOn={}, rivals={}; let best=null; const byNight=[];
 const rival=(n,j)=>{const p=n.players[j],k=p.pid||('name:'+(p.name||'').toLowerCase());
  const r=rivals[k]||(rivals[k]={name:p.name,colour:p.colour,avatar:p.avatar||null,linked:!!p.pid,met:0,last:0,rounds:{w:0,l:0},games:{w:0,l:0},nights:{w:0,l:0}});
  const t=Date.parse(n.ended_at)||0; if(t>=r.last){r.last=t;r.name=p.name;r.colour=p.colour;r.avatar=p.avatar||null} return r};
 mine.slice().sort((a,b)=>Date.parse(a.n.ended_at)-Date.parse(b.n.ended_at)).forEach(({n,i})=>{
  const others=n.players.map((p,j)=>j).filter(j=>j!==i);
  others.forEach(j=>{const r=rival(n,j);r.met++;
   if(n.players[i].credits>n.players[j].credits)r.nights.w++;else if(n.players[i].credits<n.players[j].credits)r.nights.l++});
  step(streaks.nights,n.winner===i);
  let nightBest=null;
  (n.games||[]).forEach(g=>{
   const inGame=(g.history||[]).some(r=>(r.rows||[]).some(x=>x.i===i));
   if(!inGame)return;
   const w=g.winners||[]; step(streaks.games,w.includes(i));
   others.forEach(j=>{const sat=(g.sat||[])[j]||!(g.history||[]).some(r=>(r.rows||[]).some(x=>x.i===j));if(sat)return;
    const r=rival(n,j);if(w.includes(i)&&!w.includes(j))r.games.w++;else if(w.includes(j)&&!w.includes(i))r.games.l++});
   (g.history||[]).forEach(r=>{
    const rows=r.rows||[], me=rows.find(x=>x.i===i); if(!me)return;
    step(streaks.rounds,!!me.win);
    rows.forEach(x=>{if(x.i===i)return;const o=rival(n,x.i);if(me.win&&!x.win)o.rounds.w++;else if(x.win&&!me.win)o.rounds.l++});
    const h=handType(me.label); if(h){counts[h.t]=counts[h.t]||{n:0,r:h.r};counts[h.t].n++;
     if(!nightBest||h.r<nightBest.r)nightBest=h; if(!best||h.r<best.r)best={t:h.t,r:h.r,date:n.ended_at,id:n.id}}
    (r.tokens||[]).forEach(t=>{if(t.by===i){played[t.token]=(played[t.token]||0)+1;if(me.win)wonWith[t.token]=(wonWith[t.token]||0)+1}
     if(t.target===i&&t.by!==i){onMe[t.token]=(onMe[t.token]||0)+1;if(me.win)wonOn[t.token]=(wonOn[t.token]||0)+1}});
   });
  });
  if(nightBest)byNight.push({id:n.id,date:n.ended_at,hand:nightBest.t,r:nightBest.r});
 });
 const hands=Object.entries(counts).sort((a,b)=>a[1].r-b[1].r).map(([t,v])=>({hand:t,count:v.n,sabacc:v.r<10}));
 const cards=Object.keys(played).concat(Object.keys(onMe)).filter((k,x,a)=>a.indexOf(k)===x)
  .map(id=>({id,played:played[id]||0,won:wonWith[id]||0,onMe:onMe[id]||0,onMeWon:wonOn[id]||0})).sort((a,b)=>b.played-a.played||b.onMe-a.onMe);
 const rv=Object.values(rivals).sort((a,b)=>b.met-a.met||b.last-a.last).slice(0,30).map(({last,...r})=>r);
 return {streaks,hands,bestHand:best&&{hand:best.t,date:best.date,id:best.id},bestByNight:byNight.reverse().slice(0,12).map(({r,...x})=>x),cards,rivals:rv};
}

/* v0.4.10: the same idea for Coruscant Shift and Red Lion Shift, always kept apart from the Kessel numbers.
   In Red Lion Shift and Corellian Spike one game is one deal, so its deals are not counted separately.
   Corellian Spike has no target: exactly 0 counts as on target, and its named hands and Sabacc Pots are counted. */
function shiftInsights(nights,game,pid){
 const mine=nights.filter(n=>game==='all'||gameOf(n)===game).map(n=>({n,i:n.players.findIndex(p=>p.pid===pid)})).filter(x=>x.i>=0)
  .sort((a,b)=>Date.parse(a.n.ended_at)-Date.parse(b.n.ended_at));
 const out={nights:mine.length,nightsWon:0,creditsNet:0,averageNet:0,best:null,games:0,gamesWon:0,deals:0,dealsWon:0,onTarget:0,revealed:0,averageOff:null,folds:0,matches:0,biggestPotWon:0,
  streaks:{deals:runs(),games:runs(),nights:runs()},how:{},targets:[],rivals:[],hands:[],bestHand:null,sabaccPots:0};
 const hands={},tg={},rivals={};let offs=0;
 mine.forEach(({n,i})=>{
  const net=n.players[i].net,others=n.players.map((p,j)=>j).filter(j=>j!==i),t=Date.parse(n.ended_at)||0;
  const rival=j=>{const p=n.players[j],k=p.pid||('name:'+(p.name||'').toLowerCase()),r=rivals[k]||(rivals[k]={name:p.name,colour:p.colour,avatar:p.avatar||null,linked:!!p.pid,met:0,last:0,games:{w:0,l:0},nights:{w:0,l:0}});
   if(t>=r.last){r.last=t;r.name=p.name;r.colour=p.colour;r.avatar=p.avatar||null}return r};
  out.creditsNet+=net;if(n.winner===i)out.nightsWon++;step(out.streaks.nights,n.winner===i);
  if(!out.best||net>out.best.net)out.best={id:n.id,net,date:n.ended_at};
  others.forEach(j=>{const r=rival(j);r.met++;if(n.players[i].credits>n.players[j].credits)r.nights.w++;else if(n.players[i].credits<n.players[j].credits)r.nights.l++});
  (n.games||[]).forEach(g=>{
   const seen=j=>(g.history||[]).some(d=>(d.rows||[]).some(x=>x.i===j)),sat=(g.sat&&g.sat.length)?g.sat:n.players.map((p,j)=>!seen(j));if(sat[i])return;   /* old Kessel records don't say who sat out */
   const w=g.winners||[],won=w.includes(i);out.games++;if(won){out.gamesWon++;out.biggestPotWon=Math.max(out.biggestPotWon,Math.floor(g.pot/w.length)+(g.sabacc||0));if(g.sabacc)out.sabaccPots++}
   step(out.streaks.games,won);out.matches+=g.matches||0;
   others.forEach(j=>{if(sat[j])return;const r=rival(j);if(won&&!w.includes(j))r.games.w++;else if(w.includes(j)&&!won)r.games.l++});
   (g.history||[]).forEach(d=>{
    const me=(d.rows||[]).find(x=>x.i===i);if(!me)return;
    out.deals++;step(out.streaks.deals,!!me.win);if(me.fold)out.folds++;
    if(me.win){out.dealsWon++;out.how[d.how]=(out.how[d.how]||0)+1}
    const off=me.off!=null?me.off:game==='spike'&&me.total!=null?Math.abs(me.total):null;
    if(off!=null){out.revealed++;offs+=off;if(!off)out.onTarget++}
    if(me.hand){const h=hands[me.hand]||(hands[me.hand]={hand:me.hand,r:me.rank,count:0,won:0});h.count++;if(me.win)h.won++;
     if(!out.bestHand||me.rank<out.bestHand.r)out.bestHand={hand:me.hand,r:me.rank,date:n.ended_at,id:n.id}}
    const v=d.target&&d.target.v;if(v!=null){const x=tg[v]||(tg[v]={v,played:0,won:0});x.played++;if(me.win)x.won++}
   });
  });
 });
 if(mine.length)out.averageNet=Math.round(out.creditsNet/mine.length);
 if(out.revealed)out.averageOff=Math.round(10*offs/out.revealed)/10;
 out.hands=Object.values(hands).sort((a,b)=>a.r-b.r);
 out.targets=Object.values(tg).sort((a,b)=>b.v-a.v);
 out.rivals=Object.values(rivals).sort((a,b)=>b.met-a.met||b.last-a.last).slice(0,30).map(({last,...r})=>r);
 return out;
}

/* v0.4.21: every game together, with only the numbers that mean the same in each of them, and a line per game */
function allInsights(nights,pid,games){
 const x=shiftInsights(nights,'all',pid),out={};
 for(const k of ['nights','nightsWon','games','gamesWon','creditsNet','averageNet','best','biggestPotWon','rivals'])out[k]=x[k];
 out.streaks={games:x.streaks.games,nights:x.streaks.nights};
 out.byGame=games.map(g=>{const y=shiftInsights(nights,g,pid);return {game:g,nights:y.nights,nightsWon:y.nightsWon,games:y.games,gamesWon:y.gamesWon,creditsNet:y.creditsNet}});
 return out;
}

const api={allInsights,nightRecord,summary,insights,shiftInsights,gameOf,placeOf,handType};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.SabaccNights=api;
})(typeof globalThis!=='undefined'?globalThis:this);
