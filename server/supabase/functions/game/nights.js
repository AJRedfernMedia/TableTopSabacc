/* ============================================================
   Table Top Sabacc: the Nights History.
   When a night ends (online or Table Top), the server keeps a record
   of it: the players and their final credits, and every game with its
   rounds, hands and Shift Tokens. Used by the `game` function (players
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

const placeOf=(n,i)=>1+n.players.filter(p=>p.credits>n.players[i].credits).length;

/* one line in a list of nights, seen by player `pid` (or by the admin, with no pid) */
function summary(n,pid){
 const me=pid?n.players.findIndex(p=>p.pid===pid):-1;
 return {id:n.id,kind:n.kind,started:n.started_at,ended:n.ended_at,games:(n.games||[]).length,winner:n.winner,me,
  place:me<0?null:placeOf(n,me),net:me<0?null:n.players[me].net,
  players:n.players.map(p=>({name:p.name,colour:p.colour,avatar:p.avatar,credits:p.credits,net:p.net,wins:p.wins}))};
}

/* stats worked out from a player's nights */
function insights(nights,pid){
 const mine=nights.map(n=>({n,i:n.players.findIndex(p=>p.pid===pid)})).filter(x=>x.i>=0);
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
 const fav=Object.entries(tokens).sort((a,b)=>b[1]-a[1])[0];
 if(fav){out.favouriteToken=fav[0];out.favouriteCount=fav[1]}
 return out;
}

const api={nightRecord,summary,insights,placeOf};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.SabaccNights=api;
})(typeof globalThis!=='undefined'?globalThis:this);
