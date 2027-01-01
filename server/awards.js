/* ============================================================
   Sabacc Datapad: who has earned which achievements (v0.4.33).
   Server only, and pure: it reads finished games and nights (the
   records of server/nights.js) and never touches the database.
   server/core.js calls it after every finished game and night.

   A player's achievements are one object, saved with the profile:
   got    {id:[{a:date, r:night, k:kind, w:[names]}]}, one entry a level
   t      the running totals of every finished night. null means
          "work them out again from the Nights History"
   val    where each stack has got to, for the progress under it
   since  only nights after this count (set when stats are cleared)
   news   what this player's own phone hasn't shown them yet
   upTo   the last game these were worked out for
   ============================================================ */
(function(root){
"use strict";
const need=(k,f)=>root[k]||(typeof require==='function'?require(f):null);
const P=need('SabaccAchievements','../src/achievements.js'), SECRETS=need('SabaccSecrets','./secrets.js'), N=need('SabaccNights','./nights.js');
const SEC=Object.fromEntries(SECRETS.map(s=>[s.id,s])), ALL=P.LIST.concat(SECRETS);
const clone=o=>JSON.parse(JSON.stringify(o));
const LIVE_MIN=6;   /* Flawless and Less Than 12 Parsecs need at least this many starting chips, so a tiny game can't give them away */

/* Foundling is for games finished before Version 1.0, and This Is the Way for games in the month after. When 1.0 is released, set
   this to the moment it went live, such as '2027-06-01T12:00:00Z': that ends the first and starts the second, and everyone who has
   one keeps it. null: 1.0 isn't out yet */
const V1=null;
const early=(t,end=V1)=>!end||Date.parse(t)<Date.parse(end);
const later=(t,{y=0,m=0})=>{const d=new Date(t),day=d.getUTCDate();d.setUTCDate(1);d.setUTCFullYear(d.getUTCFullYear()+y,d.getUTCMonth()+m);d.setUTCDate(Math.min(day,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));return d.getTime()};
const firstMonth=(t,v1=V1)=>!!v1&&!early(t,v1)&&Date.parse(t)<later(v1,{m:1});
const TIMED=['foundling','the-way'];   /* earned in time, so a game or night that runs on past the date never takes one back */
/* goes up when a new achievement needs everyone's saved nights counted again */
const COUNT=3, stale=a=>!(a&&a.t&&a.v>=COUNT);

/* ---------- the running totals ---------- */
const empty=()=>({c:{},b:{},run:0,roll:0,games:[],cards:[],hands:[],riv:{},refs:[]});
const ukDay=t=>new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',day:'numeric',month:'numeric'}).format(new Date(t));
/* adds one night's finished games to t, as seen by player i. final: the night itself has ended too.
   creator: {pid,since}, the profile of whoever made the Datapad, and when It's Working! was switched on */
function fold(t,n,i,final,creator){
 const cr=creator&&creator.pid?n.players.findIndex(p=>p.pid===creator.pid):-1;
 const g0=N.gameOf(n), st=n.settings||{}, add=(k,x=1)=>{t.c[k]=(t.c[k]||0)+x}, best=(k,v)=>{t.b[k]=Math.max(t.b[k]||0,v)}, once=(l,v)=>{if(!l.includes(v))l.push(v)};
 let played=0, pure=0, low=false;
 (n.games||[]).forEach(g=>{
  const hist=g.history||[], mine=hist.map(r=>(r.rows||[]).find(x=>x.i===i)).filter(Boolean);
  const seen=j=>hist.some(r=>(r.rows||[]).some(x=>x.i===j)), sat=j=>g.sat&&g.sat.length?!!g.sat[j]:!seen(j);
  if(g.credits&&g.credits[i]<(st.startCredits||0)/2)low=true;
  if(sat(i))return;
  played++;if(early(n.ended_at))add('foundling');if(firstMonth(n.ended_at))add('the-way');
  if(!t.first)t.first=n.ended_at;else if(Date.parse(n.ended_at)>=later(t.first,{y:1}))add('long-ago');
  if(cr===i&&Date.parse(n.started_at)>=Date.parse(creator.since))add('its-working');
  if(cr>=0&&cr!==i&&!sat(cr)&&(g.winners||[]).includes(i)&&!(g.winners||[]).includes(cr))add('beat-creator');
  const won=(g.winners||[]).includes(i), last=mine[mine.length-1], lastDeal=hist[hist.length-1]||{};
  if(won){add('wins');t.run++;best('streak',t.run);once(t.games,g0);if(n.players.filter((p,j)=>!sat(j)).length===6)add('six')}else t.run=0;
  if(g0==='kessel'){
   let cheap=0;
   hist.forEach(r=>{
    (r.tokens||[]).forEach(k=>{if(k.by===i)once(t.cards,k.token)});
    const me=(r.rows||[]).find(x=>x.i===i);if(!me)return;
    const l=me.label||'', isPure=l==='Pure Sabacc', isCheap=/^Cheap/.test(l);
    if(/Sabacc/.test(l)){t.roll++;best('roll',t.roll)}else t.roll=0;
    if(isPure){pure++;add('pure-class');if(!me.win)add('trap')}
    if(isCheap&&++cheap===2)add('order-66');
    if(me.win){if(/^Prime/.test(l))add('prime');if(isCheap)add('cheap-shot');if(me.sand==='imp'&&me.blood==='imp')add('double-agent')}
   });
   if(won&&mine.length){
    if(mine.slice(0,-1).some(x=>x.chips===1))add('lastchip');
    if(st.chips>=LIVE_MIN){if(mine.every(x=>x.lost===0))add('flawless');if(hist.length<=3)add('parsecs')}
    if(hist.every(r=>Array.isArray(r.tokens)&&!r.tokens.some(k=>k.by===i)))add('do-or-do-not');
   }
   return;
  }
  if(g0==='shift'){
   hist.forEach(r=>{const me=(r.rows||[]).find(x=>x.i===i);if(!me||!me.win)return;
    if(me.off===0)add('bullseye');if(r.how==='fold')add('cold');if(r.how==='suits')add('suits-you')});
   if(won&&hist.length>1&&hist.every(r=>(r.rows||[]).some(x=>x.i===i&&x.win)))add('clean-sweep');
   return;
  }
  if(last&&last.hand==='Pure Sabacc')pure++;
  if(last&&last.hand)once(t.hands,last.hand);
  if(!won)return;
  if((g.matches||0)>=2)add('fun-begins');
  if(g0==='redlion'){
   add('lion');if(st.buyIn)best('share',Math.floor(g.pot/st.buyIn));
   if(last&&(last.did||[]).length&&last.did.every(m=>m==='stay'))add('steady-paw');
   if(g.matches)add('on-your-feet');
  }else{
   if(last&&last.total===0&&lastDeal.how!=='fold')add('zero');
   if(g.sabacc)add('pot');
   if(last&&last.hand==='Pure Sabacc')add('pure-luck');
  }
 });
 if(pure>=2)add('odds');
 if(!final||!played)return t;   /* a night with no finished game doesn't count as one */
 const me=n.players[i], champion=n.winner===i;
 add('nights');if(champion)add('champ');if(champion&&low)add('hope');
 if(st.startCredits>0)best('multiple',Math.floor(me.credits/st.startCredits));
 if(ukDay(n.ended_at)==='4/5'||ukDay(n.ended_at)==='04/05')add('fourth');
 if(ukDay(n.ended_at)==='17/11')add('life-day');
 /* the same player: by profile, or by name for a guest. "Player 2" could be anybody */
 new Set(n.players.filter((p,j)=>j!==i&&(p.pid||(p.name&&!/^Player \d$/.test(p.name)))).map(p=>p.pid||'name:'+p.name.toLowerCase())).forEach(k=>{t.riv[k]=(t.riv[k]||0)+1;best('rival',t.riv[k])});
 return t;
}
/* where each stack gets its number from. Anything not named here is a count under its own id */
const FROM={'regular':t=>t.c.nights,'winning-hand':t=>t.c.wins,'winning-streak':t=>t.b.streak,'night-champion':t=>t.c.champ,'old-rivals':t=>t.b.rival,'full-table':t=>t.c.six,'double-up':t=>t.b.multiple,
 'all-rounder':t=>['kessel','shift','spike'].every(g=>t.games.includes(g))?1:0,'full-circle':t=>['kessel','shift','redlion','spike'].every(g=>t.games.includes(g))?1:0,'master':t=>t.c['beat-creator']>=5?1:0,'on-a-roll':t=>t.b.roll,'card-collector':t=>t.cards.length,'prime-time':t=>t.c.prime,'last-chip':t=>t.c.lastchip,'cold-stare':t=>t.c.cold,
 'pride-leader':t=>t.c.lion,'lions-share':t=>t.b.share,'know-hands':t=>t.hands.length,'zero-hero':t=>t.c.zero,'jackpot':t=>t.c.pot};
const value=(t,id)=>(FROM[id]?FROM[id](t):t.c[id])||0;
const level=(a,v)=>a.levels?a.levels.filter(n=>v>=n).length:v>0?1:0;

/* gives every level the totals have reached, and lists the new ones */
function give(got,t,n,i,fresh){
 ALL.forEach(a=>{const L=level(a,value(t,a.id));
  for(let l=(got[a.id]||[]).length;l<L;l++){
   const e={a:n.ended_at,r:n.ref};
   if(!a.levels){e.k=n.kind;e.w=n.players.filter((p,j)=>j!==i).map(p=>p.name)}
   (got[a.id]=got[a.id]||[]).push(e);fresh.push({id:a.id,lv:l+1});
  }});
}
const seatOf=(n,pid)=>n.players.findIndex(p=>p.pid===pid);
/* old: what is saved now (or null). nights(): that player's finished nights, only asked for when they are needed.
   rec: the night being played or just finished (final), or null to only bring the totals up to date.
   shown: rec's achievements are shown on a shared phone, so they aren't news for the player's own. 'older': by a page that
   can't show an extra one, so that is still news.
   An undone game is worked out again, so whatever it gave goes too. Anything from another night is never taken away. */
async function update(old,pid,nights,rec,final,shown,creator){
 const a=Object.assign({v:COUNT,got:{},t:null,val:{},since:null,news:[],upTo:null},old?clone(old):{}), ref=rec&&rec.ref, back=[], fresh=[], before=a.got;
 if(ref)a.got=Object.fromEntries(Object.entries(before).map(([id,l])=>[id,l.filter(e=>e.r!==ref)]).filter(([,l])=>l.length));
 if(stale(a)||(ref&&a.t.refs.includes(ref))){
  a.t=empty();a.v=COUNT;
  (await nights()).filter(n=>n.ref!==ref&&!(a.since&&Date.parse(n.ended_at)<=Date.parse(a.since))).sort((x,y)=>Date.parse(x.ended_at)-Date.parse(y.ended_at))
   .forEach(n=>{const i=seatOf(n,pid);if(i<0)return;fold(a.t,n,i,true,creator);a.t.refs.push(n.ref);give(a.got,a.t,n,i,back)});
 }
 let now=a.t;
 if(rec){
  const i=seatOf(rec,pid);now=clone(a.t);
  if(i>=0){fold(now,rec,i,final,creator);give(a.got,now,rec,i,fresh);
   if((rec.games||[]).length)TIMED.forEach(id=>{const e=(before[id]||[])[0];if(e&&e.r===ref&&!(a.got[id]||[]).length)a.got[id]=[e]})}
  if(final){a.t=now;a.t.refs.push(ref)}
  a.upTo=`${ref}:${(rec.games||[]).length}:${final?1:0}`;
 }
 P.LIST.forEach(x=>{if(x.levels)a.val[x.id]=value(now,x.id)});
 /* something this night had already given keeps its first date and isn't news again */
 const was=(id,lv)=>{const e=(before[id]||[])[lv-1];return e&&e.r===ref?e:null};
 const isNew=fresh.filter(f=>{const e=was(f.id,f.lv);if(e){a.got[f.id][f.lv-1]=e;return false}return true});
 a.news=(a.news||[]).concat(back,isNew.filter(f=>!shown||(shown==='older'&&isExtra(f.id)))).filter(f=>(a.got[f.id]||[]).length>=f.lv).slice(-120);
 return a;
}

/* ---------- what a phone is sent ----------
   extras: this page can show an extra one. An older page isn't sent it at all, so its totals stay right and the player still
   sees it unlock once their Datapad is up to date */
const isExtra=id=>!!(SEC[id]&&SEC[id].extra);
const secret=(a,id)=>{const s=SEC[id],e=a.got[id][0];return {id,name:s.name,how:s.how,art:s.art,at:e.a,k:e.k,w:e.w,...(s.extra?{extra:true}:{})}};
/* lion: whether this player has Red Lion Shift. Without it, a secret that needs it isn't counted in their total */
function pub(a,lion=true,extras=true){
 if(!a)return null;const got={},who={};
 P.LIST.forEach(x=>{const l=a.got[x.id];if(!l||!l.length)return;got[x.id]=l.map(e=>e.a);if(!x.levels)who[x.id]={k:l[0].k,w:l[0].w}});
 return {got,who,val:a.val||{},secrets:SECRETS.filter(s=>!s.extra&&(a.got[s.id]||[]).length).map(s=>secret(a,s.id)),total:SECRETS.filter(s=>!s.extra&&(lion||!s.lion||(a.got[s.id]||[]).length)).length,
  ...(extras?{extras:SECRETS.filter(s=>s.extra&&(a.got[s.id]||[]).length).map(s=>secret(a,s.id))}:{}),news:(a.news||[]).filter(f=>f&&f.id&&(extras||!isExtra(f.id))),upTo:a.upTo||null};
}
/* everything one night has given so far, for the shared phone at Table Top */
function fromNight(a,ref,extras=true){
 const out=[];ALL.filter(x=>extras||!x.extra).forEach(x=>(a.got[x.id]||[]).forEach((e,l)=>{if(e.r===ref)out.push(Object.assign({id:x.id,lv:l+1},SEC[x.id]?{secret:secret(a,x.id)}:{}))}));return out;
}
/* stats cleared by the admin: nothing earned, and the nights before now no longer count. An extra one stays, as it may be too
   late to earn it again */
const extrasOf=a=>clone(Object.fromEntries(Object.entries((a&&a.got)||{}).filter(([id,l])=>isExtra(id)&&l.length)));
const hasSome=a=>Object.entries((a&&a.got)||{}).some(([id,l])=>!isExtra(id)&&l.length);
const cleared=(now,old)=>({v:COUNT,got:extrasOf(old),t:null,val:{},since:new Date(now).toISOString(),news:[],upTo:null});
/* a deleted night keeps what was earned, and the totals are worked out again the next time */
const recount=a=>a?Object.assign({},a,{t:null}):a;
/* two profiles made into one: each level keeps its earlier date */
function merge(into,from){
 const a=Object.assign(into?clone(into):{v:COUNT,got:{},val:{},since:null,news:[],upTo:null},{t:null});
 Object.entries((from&&from.got)||{}).forEach(([id,l])=>{const m=a.got[id]||[];l.forEach((e,i)=>{if(!m[i]||Date.parse(e.a)<Date.parse(m[i].a))m[i]=clone(e)});a.got[id]=m});
 return a;
}
const api={stale,early,firstMonth,later,hasSome,update,pub,fromNight,cleared,recount,merge,fold,empty,value,ALL};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.SabaccAwards=api;
})(typeof globalThis!=='undefined'?globalThis:this);
