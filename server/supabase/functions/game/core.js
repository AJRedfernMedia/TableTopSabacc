/* ============================================================
   Table Top Sabacc: the online game server.
   One function, handle(request), used by:
   - the Supabase edge function (server/supabase/index.ts), with a
     database store, for real games;
   - tools/devserver.js, with an in-memory store, for local tests.
   The server holds the full game state. Phones only ever receive
   what they may see: their own Shift Tokens and hand, plus the
   public parts of everyone else's (masked by the engine).
   ============================================================ */
(function(root){
"use strict";
const ALPHA='S123456I';                  /* Sylop, 1 to 6, Impostor */
const MOVE_ALPHA='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ONLINE_MS=30000, HOST_MS=45000, MOVE_MS=15*60000, SHARE_MS=10*60000, STALE_MS=12*3600000, HISTORY=40, MAX_PLAYERS=6;
const LIMITS={startCredits:[100,100000],buyIn:[25,10000],chips:[1,20],tokens:[1,6]};
const SEATED=new Set(['PICK','DEAL','READY','UNREADY','TOKEN','PRIME_ROLL','DRAW','STAND','HAND','CARDS','UNCARDS','ROLL','DIE','LOCK','UNLOCK']);
const PROXY_OK=new Set(['DEAL','READY','DRAW','STAND','HAND','CARDS','UNCARDS','ROLL','DIE','LOCK','UNLOCK']);
const TABLE_WIDE=new Set(['FLIP','COIN_OK','DEALT','REVEAL','NEXT']);
const HOST_ONLY=new Set(['NEW_GAME','END_NIGHT']);
const SITE_DEFAULTS={announcement:{on:false,text:'',to:'all',pids:[]},online:{on:true,message:'Online play is switched off for maintenance. Table Top still works.'},defaults:{startCredits:1050,buyIn:350,chips:8,tokens:3},play:{proxyDraw:false,shiftRaise:false,lionRaise:false,spikeRaise:false}};

/* the games with their own rules (v0.4.10). A room's game is settings.game; Kessel Sabacc has none, so older pages see no change.
   seated: moves a player makes for themselves. dealer: the dealer's moves, which a helper may make.
   moves: the choices on a turn, and the one that is safe to make for someone who is offline. raise: its One Raise setting. */
const OTHER={
 shift:{name:'Coruscant Shift',raise:'shiftRaise',seated:['KEEP','STAY','RAISE','FOLD','DRAWN','ADD','CHANGE','CARD','UNCARD','LOCK'],dealer:['DEALT','DICE'],
  defaults:{startCredits:1050,buyIn:350,betting:true,raise:false,chips:10,deals:1,colours:'gold'},limits:{chips:[5,20],deals:[1,5]}},
 redlion:{name:'Red Lion Shift',raise:'lionRaise',moves:['add','swap','stay'],safe:'stay',seated:['AIMED','MOVE','STAY','RAISE','FOLD','GO','CHANGE','CARD','UNCARD','LOCK'],dealer:['DEALT','DICE','SPIKE'],
  defaults:{startCredits:1000,buyIn:100,betting:true,raise:false,colours:'gold'},limits:{}},
 spike:{name:'Corellian Spike',raise:'spikeRaise',moves:['gain','trade','swap','stand','junk'],safe:'stand',seated:['MOVE','STAY','RAISE','FOLD','GO','CHANGE','CARD','UNCARD','LOCK'],dealer:['DEALT','SPIKE'],
  defaults:{startCredits:1000,buyIn:100,rules:'full',betting:true,raise:false,colours:'gold'},limits:{}}};
const MOVES=[...new Set(Object.values(OTHER).flatMap(o=>o.moves||[]))], raiseKey=k=>(OTHER[k]||OTHER.shift).raise;
const WIDE=['FLIP','COIN_OK','NEXT'];

class GameError extends Error{constructor(message,status=400,code='bad'){super(message);this.status=status;this.code=code}}
const fail=(m,s,c)=>{throw new GameError(m,s,c)};

function createCore(store,E,opts={}){
 const now=opts.now||(()=>Date.now());
 const need=(k,f)=>root[k]||(typeof require==='function'?require(f):null);
 const RULES=opts.games||{shift:need('ShiftEngine','../src/shift.js'),redlion:need('RedLionEngine','../src/redlion.js'),spike:need('SpikeEngine','../src/spike.js')};
 const gameOf=x=>{const g=x&&x.settings&&x.settings.game;return g&&OTHER[g]&&RULES[g]?g:null};   /* null: Kessel Sabacc */
 /* pages from before v0.4.10 don't say which other games they can show, so they are kept out of those rooms */
 const canShow=(me,game)=>!game||!!(me&&me._games&&me._games.includes(game));
 const mustShow=(me,row)=>{const g=gameOf(row);if(!canShow(me,g))fail(`This is a ${OTHER[g].name} game. Close the Datapad, open it again to update it, then join.`,409,'update')};
 const N=opts.nights||root.SabaccNights||(typeof require==='function'?require('./nights.js'):null);   /* the Nights History */
 /* keeps a finished night for the Nights History; a failure here never stops the game */
 async function keepNight(kind,ref,s,pids,startedAt){
  if(!N||!store.saveNight||!s||s.screen!=='final')return;
  try{await store.saveNight(N.nightRecord(kind,ref,s,pids,startedAt||new Date(now()).toISOString(),new Date(now()).toISOString()))}catch(e){console.error('night',e)}
 }
 /* achievements (v0.4.33), worked out by server/awards.js and saved in profiles.achievements. Until the database has that
    column they are simply off. A failure here never stops the game */
 const A=opts.awards||root.SabaccAwards||(typeof require==='function'?require('./awards.js'):null);
 const achOn=p=>!!(A&&N&&store.nightsFor&&p&&p.kind!=='table'&&p.achievements!==undefined);
 /* whose profile made the Datapad: {pid,since}, only ever in the site settings, and never sent to a page */
 async function creator(){try{return (store.getSettings?(await store.getSettings()).creator:null)||null}catch(e){return null}}
 async function achUpdate(p,rec,final,shown,cr){
  const a=await A.update(p.achievements,p.id,()=>store.nightsFor(p.id,1000),rec,final,shown,cr===undefined?await creator():cr);
  await store.updateProfile(p.id,{achievements:a});p.achievements=a;return a;
 }
 /* after a finished game or night (or undoing one), for everyone playing. Returns what each seat has earned this night */
 async function award(kind,ref,s,pids,startedAt,shown,extras){
  if(!A||!N||!s||!s.night)return [];
  const final=s.screen==='final',t=new Date(now()).toISOString(),cr=await creator(),rec=N.nightRecord(kind,ref,s,pids,startedAt||t,t);
  return Promise.all(pids.map(async pid=>{if(!pid)return null;
   try{const p=await store.getProfile(pid);return achOn(p)?A.fromNight(await achUpdate(p,rec,final,shown,cr),ref,extras):null}catch(e){console.error('achievements',e);return null}}));
 }
 const gamesIn=s=>s&&s.night?s.night.games.length+(s.screen==='final'?.5:0):0;
 const randInt=n=>E.rnd(n);
 const randStr=(alpha,n)=>Array.from({length:n},()=>alpha[randInt(alpha.length)]).join('');
 const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
 const newKey=()=>{const a=new Uint8Array(32);crypto.getRandomValues(a);return hex(a)};
 /* a device code (profile.share) carries this profile's own key, sealed with the code itself (AES-GCM),
    so the other device becomes the same profile and the stats widget's check code stays the same */
 const unhex=h=>new Uint8Array((h.match(/../g)||[]).map(x=>parseInt(x,16)));
 async function boxKey(code){return crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',new TextEncoder().encode('share:'+code)),'AES-GCM',false,['encrypt','decrypt'])}
 async function seal(text,code){const iv=new Uint8Array(12);crypto.getRandomValues(iv);
  return hex(iv)+'.'+hex(new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await boxKey(code),new TextEncoder().encode(text))))}
 async function unseal(box,code){try{const [iv,ct]=String(box).split('.');
  return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unhex(iv)},await boxKey(code),unhex(ct)))}catch(e){return null}}
 async function sha(text){return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(text)))))}

 /* ---------- cleaning what phones send ---------- */
 const badChar=c=>{const n=c.codePointAt(0);return n<32||(n>=127&&n<=159)||(n>=0x200b&&n<=0x200f)||(n>=0x2028&&n<=0x202e)||(n>=0x2060&&n<=0x206f)};
 const cleanName=n=>Array.from(String(n==null?'':n)).filter(c=>!badChar(c)).join('').replace(/\s+/g,' ').trim().slice(0,16);
 const cleanColour=c=>E.COLOURS.includes(c)?c:E.COLOURS[0];
 const cleanAvatar=a=>E.AVATARS.includes(a)?a:null;
 function cleanSettings(x){
  const s={startCredits:1050,buyIn:350,chips:8,tokens:3};
  for(const k in LIMITS){const v=Math.round(Number(x&&x[k]));if(Number.isFinite(v))s[k]=Math.min(LIMITS[k][1],Math.max(LIMITS[k][0],v))}
  if(s.buyIn>s.startCredits)s.buyIn=s.startCredits;
  return s;
 }
 /* any game's settings; without a known game they are Kessel's */
 function cleanAny(x){
  const k=x&&typeof x.game==='string'&&Object.keys(OTHER).includes(x.game)&&RULES[x.game]?x.game:null;
  if(!k)return cleanSettings(x);
  const O=OTHER[k],s=Object.assign({game:k},O.defaults),lim=Object.assign({startCredits:LIMITS.startCredits,buyIn:LIMITS.buyIn},O.limits);
  for(const f in lim){const v=Math.round(Number(x[f]));if(Number.isFinite(v)&&x[f]!=null)s[f]=Math.min(lim[f][1],Math.max(lim[f][0],v))}
  for(const f of ['betting','raise'])if(f in s&&typeof x[f]==='boolean')s[f]=x[f];
  if(['gold','green'].includes(x.colours))s.colours=x.colours;
  if('rules' in s&&['full','basic'].includes(x.rules))s.rules=x.rules;
  if(s.buyIn>s.startCredits)s.buyIn=s.startCredits;
  if(RULES[k].stake)s.startCredits=Math.max(s.startCredits,RULES[k].stake(s));   /* Corellian Spike also needs enough for the Sabacc Pot */
  return s;
 }
 /* v0.4.21: what new games of each of the other games start with, set in the admin portal. Coruscant Shift has
    two numbers of deals, because a Table Top game starts with more of them than one on everybody's phones */
 function gameDefaults(x){
  const out={};
  for(const k in OTHER){if(!RULES[k])continue;const v=x&&typeof x[k]==='object'&&x[k]||{},s=cleanAny(Object.assign({},v,{game:k}));delete s.game;delete s.raise;
   if(k==='shift')s.dealsTable=v.dealsTable==null?2:cleanAny({game:k,deals:v.dealsTable}).deals;out[k]=s}
  return out;
 }
 /* a move in one of the other games: only the fields those games use */
 function cleanOther(a,seat){
  const b={type:String(a&&a.type||'')};
  if(seat!=null)b.seat=seat;
  for(const k of ['n','v','i'])if(Number.isInteger(a[k]))b[k]=a[k];
  if(['c','t','s'].includes(a.s))b.s=a.s;
  if(MOVES.includes(a.m))b.m=a.m;
  return b;
 }
 function cleanAction(a,seat){
  const b={type:String(a&&a.type||'')};
  if(seat!=null)b.seat=seat;
  if(typeof a.id==='string')b.id=a.id;
  if(Number.isInteger(a.target))b.target=a.target;
  if(Number.isInteger(a.value))b.value=a.value;
  if(a.fam==='sand'||a.fam==='blood')b.fam=a.fam;
  if(['sylop','imp',1,2,3,4,5,6].includes(a.card))b.card=a.card;
  if(a.i===0||a.i===1)b.i=a.i;
  return b;
 }
 async function site(){const s=store.getSettings?await store.getSettings():{};return {announcement:Object.assign({},SITE_DEFAULTS.announcement,s.announcement),online:Object.assign({},SITE_DEFAULTS.online,s.online),defaults:cleanSettings(Object.assign({},SITE_DEFAULTS.defaults,s.defaults)),gameDefaults:gameDefaults(s.gameDefaults),play:{proxyDraw:!!(s.play&&s.play.proxyDraw),shiftRaise:!!(s.play&&s.play.shiftRaise),lionRaise:!!(s.play&&s.play.lionRaise),spikeRaise:!!(s.play&&s.play.spikeRaise)},games:Object.keys(OTHER).filter(g=>RULES[g]),access:{redlion:s.access&&s.access.redlion==='selected'?'selected':'all'}}}
 /* who may see and start Red Lion Shift (v0.4.37): everyone, or only the players let in. A profile's access.redlion is
    {on, at, by, from}. Once an admin has turned it off it stays off: joining by code still plays that game, and no more.
    Anyone who joins a game of it, from a player who has it, is let in too. */
 const lionOn=p=>!!(p&&p.access&&p.access.redlion&&p.access.redlion.on);
 const lionOK=async p=>lionOn(p)||(await site()).access.redlion==='all';
 async function letIn(pid,from){
  try{const p=await store.getProfile(pid);if(!p||p.kind==='table'||p.access===undefined||(p.access&&p.access.redlion))return false;
   await store.updateProfile(pid,{access:Object.assign({},p.access,{redlion:{on:true,at:new Date(now()).toISOString(),by:'join',from:from||null}})});
   return (await site()).access.redlion==='selected'}catch(e){console.error('access',e);return false}
 }
 const anyLion=async pids=>{for(const i of pids)if(i&&await lionOK(await store.getProfile(i)))return true;return false};
 async function mustBeOpen(){const x=await site();if(x.online.on===false)fail(x.online.message||SITE_DEFAULTS.online.message,503,'maintenance')}
 const pubProfile=async (p,extras)=>({pid:p.id,kind:p.kind||'player',name:p.name,colour:p.colour,avatar:p.avatar,
  stats:{games:p.games,gamesWon:p.games_won,rounds:p.rounds,roundsWon:p.rounds_won,nights:p.nights,nightsWon:p.nights_won,creditsNet:Number(p.credits_net),
   tableTop:{games:p.tt_games||0,gamesWon:p.tt_games_won||0,rounds:p.tt_rounds||0,roundsWon:p.tt_rounds_won||0,nights:p.tt_nights||0,nightsWon:p.tt_nights_won||0,creditsNet:Number(p.tt_credits_net||0)}},
  achievements:achOn(p)&&p.achievements?A.pub(p.achievements,await lionOK(p),extras===true):undefined});

 /* a profile's main key (secret_hash, also behind the stats widget's check code) or one of the extra device keys
    an admin device code adds (extra_hashes, newest last, at most MAX_KEYS) */
 const MAX_KEYS=8;
 const keyOk=(p,h)=>p.secret_hash===h||(Array.isArray(p.extra_hashes)&&p.extra_hashes.includes(h));
 async function auth(req){
  if(typeof req.pid!=='string'||typeof req.key!=='string')fail('Set up your profile first.',401,'auth');
  const p=await store.getProfile(req.pid);
  if(!p||!keyOk(p,await sha(req.key)))fail('This phone’s profile was not recognised. Set it up again.',401,'auth');
  p._games=Array.isArray(req.games)?req.games.filter(g=>typeof g==='string').slice(0,10):[];   /* for this request only, never saved */
  return p;
 }
 async function loadSession(sid,me){
  if(typeof sid!=='string')fail('That game was not found.',404,'gone');
  const row=await store.getSession(sid);
  if(!row)fail('That game was not found.',404,'gone');
  if(me&&!row.members.some(m=>m.pid===me.id))fail('You are not in this game.',403,'notmember');
  if(me)mustShow(me,row);
  return row;
 }
 const member=(row,pid)=>row.members.find(m=>m.pid===pid);
 const isHost=(row,pid)=>row.host===pid;
 const hostName=row=>{const h=row.members.find(m=>m.pid===row.host);return h?h.name:null};
 const seatOf=(row,pid)=>row.state?row.state.players.findIndex(p=>p.pid===pid):-1;

 /* save with a version check, so two phones acting at once can't overwrite each other */
 async function mutate(sid,me,fn){
  for(let attempt=0;attempt<5;attempt++){
   const row=await loadSession(sid,me);
   const next=E.clone(row);
   const out=await fn(next,row);
   if(out===false)return row;
   next.version=row.version+1;
   if(await store.updateSession(sid,row.version,{status:next.status,host:next.host,settings:next.settings,members:next.members,state:next.state,history:next.history,stat_keys:next.stat_keys,version:next.version})){
    if(store.broadcast)try{await store.broadcast(sid,next.version)}catch(e){} /* tells the other phones to refresh */
    return next;
   }
  }
  fail('The table is busy. Try again.',409,'busy');
 }

 async function view(row,me){
  const pres=await store.presence(row.id), t=now();
  const online=pid=>t-(pres[pid]||0)<ONLINE_MS;
  const st=row.state, mySeat=seatOf(row,me.id), mem=member(row,me.id), host=isHost(row,me.id);
  /* only the host may play for an offline player, so only the host is sent that player's hand */
  let state=null, absent=[];
  const other=gameOf(row);
  if(st&&other){
   absent=st.players.map((p,i)=>online(p.pid)?-1:i).filter(i=>i>=0&&i!==mySeat);
   state=RULES[other].viewFor(st,(mySeat>=0?[mySeat]:[]).concat(host?absent:[]));
  }else if(st){
   state=E.mergeView(E.publicView(st),E.privateView(st,mySeat));
   absent=st.players.map((p,i)=>online(p.pid)?-1:i).filter(i=>i>=0&&i!==mySeat);
   /* the host entering cards for an absent player needs that player's hand, never their tokens */
   const g=st.game;
   if(host&&g&&g.phase==='reveal'&&!g.results)absent.forEach(i=>{if(g.ps[i].hand)state.game.ps[i].hand=E.clone(g.ps[i].hand)});
  }
  return {session:{id:row.id,code:row.code,status:row.status,host:row.host,hostOnline:online(row.host),settings:row.settings,version:row.version},
   me:{pid:me.id,role:mem?mem.role:null,seat:mySeat,host},
   members:row.members.map(m=>({pid:m.pid,name:m.name,colour:m.colour,avatar:m.avatar,role:m.role,seat:seatOf(row,m.pid),online:online(m.pid),host:m.pid===row.host})),
   state,absent,canUndo:host&&row.history.length>0&&!(other?RULES[other]:E).undoesRoll(row.history[row.history.length-1],row.state)};
 }

 /* stats: each round, game and night is counted once, even after an undo */
 function statDeltas(prev,next,keys){
  if(next&&next.variant)return {};   /* the other games never touch the Kessel totals: their stats come from the Nights History */
  const out={}, add=(pid,k,n)=>{if(!pid||!n)return;(out[pid]=out[pid]||{})[k]=(out[pid][k]||0)+n};
  const pg=prev&&prev.game, ng=next&&next.game;
  if(ng&&ng.results){const key=`r${ng.no}.${ng.round}`;
   if(!keys.includes(key)){keys.push(key);ng.results.rows.forEach(r=>{const pid=next.players[r.i].pid;add(pid,'rounds',1);if(r.win)add(pid,'rounds_won',1)})}}
  if(ng&&ng.over){const key=`g${ng.no}`;
   if(!keys.includes(key)){keys.push(key);ng.ps.forEach((q,i)=>{if(q.sitOut)return;const pid=next.players[i].pid;add(pid,'games',1);if(ng.winners.includes(i))add(pid,'games_won',1)})}}
  if(next&&next.screen==='final'&&!keys.includes('n')){keys.push('n');
   const top=Math.max(...next.players.map(p=>p.credits)),lead=next.players.filter(p=>p.credits===top);
   next.players.forEach(p=>{add(p.pid,'nights',1);add(p.pid,'credits_net',p.credits-next.settings.startCredits);if(lead.length===1&&lead[0]===p)add(p.pid,'nights_won',1)})}
  return out;
 }

 /* game codes and Table Top link codes share the same symbols, so neither may use one the other has live */
 async function newCode(){
  for(let i=0;i<20;i++){const c=randStr(ALPHA,6);if(!(await store.findLiveSession(c))&&!(store.findTabletopByLink&&await store.findTabletopByLink(c)))return c}
  fail('Could not make a game code. Try again.',503,'busy');
 }

 /* ---------- Table Top: two players on one phone, counting towards their profiles ----------
    The phone running the night owns a record. A seat gets a profile only when that player
    confirms on their own phone. The phone sends the night's moves; the server replays them
    with the same engine and adds the stats, so each round, game and night counts once. */
 const TT_LINK_MS=10*60000, TT_CLAIM_MS=24*3600000, TT_COPY_MS=STALE_MS, TT_MAX=10000;
 const TT_TYPES=new Set([...SEATED,...TABLE_WIDE,...HOST_ONLY]);
 const iso=t=>new Date(t).toISOString();
 const mini=p=>p?{pid:p.id,name:p.name,colour:p.colour,avatar:p.avatar}:null;
 const linkLive=t=>!!(t&&t.link_code&&t.link_expires&&Date.parse(t.link_expires)>now());
 const ttPatch=t=>({seats:t.seats,start_pids:t.start_pids,claimed:t.claimed,unclaimed:t.unclaimed,stat_keys:t.stat_keys,summary:t.summary,
  link_code:t.link_code,link_seat:t.link_seat,link_target:t.link_target,link_expires:t.link_expires,version:t.version});
 const clearLink=t=>{t.link_code=null;t.link_seat=null;t.link_target=null;t.link_expires=null};
 async function ttLoad(gid,me){
  if(typeof gid!=='string')fail('That Table Top game was not found.',404,'gone');
  const t=await store.getTabletop(gid);
  if(!t)fail('That Table Top game was not found.',404,'gone');
  if(me&&t.owner!==me.id)fail('That Table Top game belongs to another phone.',403,'notmember');
  return t;
 }
 async function ttMutate(gid,me,fn){
  for(let attempt=0;attempt<5;attempt++){
   const t=await ttLoad(gid,me), next=E.clone(t);
   const out=await fn(next,t);
   if(out===false)return t;
   next.version=t.version+1;
   if(await store.updateTabletop(gid,t.version,ttPatch(next)))return next;
  }
  fail('The server is busy. Try again.',409,'busy');
 }
 async function ttSeats(t){return Promise.all((t.seats||[null,null]).map(async pid=>pid?mini(await store.getProfile(pid)):null))}
 async function ttStatus(t){return {gid:t.id,seats:await ttSeats(t),started:!!t.start_pids,link:linkLive(t)?{code:t.link_code,seat:t.link_seat,target:t.link_target}:null}}
 async function linkByCode(code){
  code=String(code||'').toUpperCase();
  if(!/^[S1-6I]{6}$/.test(code))fail('A code is 6 symbols.');
  const t=await store.findTabletopByLink(code);
  if(!linkLive(t))fail('That link code has expired. Ask for a new one.',404,'gone');
  return t;
 }
 async function ownerName(t){const o=await store.getProfile(t.owner);return o&&o.kind==='player'?o.name:null}
 async function linkInfo(t){return {code:t.link_code,seat:t.link_seat,from:await ownerName(t)}}
 const mustPlay=me=>{if(me.kind==='table')fail('Set up your profile first.',401,'auth')};
 /* the extra fields a Table Top move may carry: the random parts the phone filled in */
 function cleanTT(a){
  if(!a||typeof a!=='object'||!TT_TYPES.has(a.type))fail('This game record could not be checked.',422,'replay');
  const b=cleanAction(a,Number.isInteger(a.seat)?a.seat:null);
  if(Number.isInteger(a.result))b.result=a.result;
  if(Array.isArray(a.dice)&&a.dice.length===2&&a.dice.every(d=>Number.isInteger(d)&&d>=1&&d<=6))b.dice=a.dice.slice();
  if(Array.isArray(a.ids))b.ids=a.ids.filter(x=>typeof x==='string'&&E.T[x]).slice(0,30);
  return b;
 }
 function cleanOtherTT(game,a){
  const O=OTHER[game], t=a&&typeof a==='object'?a.type:'';
  if(![...O.seated,...O.dealer,...WIDE,...HOST_ONLY,'HIGH'].includes(t))fail('This game record could not be checked.',422,'replay');
  const b=cleanOther(a,Number.isInteger(a.seat)?a.seat:null);
  for(const k of ['result','a','b'])if(Number.isInteger(a[k]))b[k]=a[k];
  if(['c','t','s'].includes(a.suit))b.suit=a.suit;
  return b;
 }
 const addTo=(a,d)=>{for(const k in d)a[k]=(a[k]||0)+d[k];return a};
 const withTT=d=>{const o={};for(const k in d){o[k]=d[k];o['tt_'+k]=d[k]}return o};
 async function newClaimCode(){return randStr(MOVE_ALPHA,8)}
 const memberFor=(p,role,row)=>{
  if(p.kind==='table'){const n=row?row.members.filter(m=>m.table).length:0;return {pid:p.id,name:n?`Table Screen ${n+1}`:'Table Screen',colour:p.colour,avatar:null,role:'table',table:true}}
  return {pid:p.id,name:p.name,colour:p.colour,avatar:p.avatar,role:role==='table'?'table':'player'}};
 const roleFor=(p,role)=>p.kind==='table'?'table':role==='table'?'table':'player';
 const players=row=>row.members.filter(m=>m.role==='player');
 function freeColour(row,pid,want){
  const used=new Set(players(row).filter(m=>m.pid!==pid).map(m=>m.colour));
  return used.has(want)?(E.COLOURS.find(c=>!used.has(c))||want):want;
 }

 /* a move in one of the other games. The host may stand in for a player who is offline, but never
    chooses for them beyond the safe option: keep all five cards, fold rather than bet (or check, which costs nothing), and stay or stand on a turn */
 async function actOther(game,a0,next,row,me){
  const O=OTHER[game],R=RULES[game],st=row.state,g=st.game,type=String(a0.type||'');
  const seated=O.seated.includes(type),mem=member(row,me.id),host=isHost(row,me.id),mine=seatOf(row,me.id);
  if(!seated&&!O.dealer.includes(type)&&!WIDE.includes(type)&&!HOST_ONLY.has(type)&&type!=='HIGH')fail('Unknown move.');
  const pres=await store.presence(row.id),off=i=>now()-(pres[st.players[i].pid]||0)>=ONLINE_MS,nm=i=>st.players[i].name;
  let seat=null;
  if(seated){
   seat=Number.isInteger(a0.seat)?a0.seat:mine;
   if(seat!==mine){
    if(!st.players[seat])fail('No such player.');
    if(!host)fail('Only the host can play for someone else.',403);
    if(!off(seat))fail(`${nm(seat)} is online, so they need to do this themselves.`,409);
    const q=g&&g.ps[seat];
    if(type==='KEEP'&&a0.n!==R.HAND)fail('Only keeping all five cards is allowed when playing for someone who is offline.',403);
    if(type==='STAY'&&st.settings.betting&&!(game==='spike'&&g&&g.bet==null&&a0.n===0))fail('Only Fold is allowed when playing for someone who is offline.',403);
    if(type==='RAISE')fail('Only Fold is allowed when playing for someone who is offline.',403);
    if(type==='ADD'&&q&&a0.n!==(q.keep?0:1))fail('Cards can’t be added for someone who is offline.',403);
    if(type==='MOVE'&&a0.m!==O.safe)fail(`Only ${O.safe==='stay'||!R.full(st.settings)?'Stay':'Stand'} is allowed when playing for someone who is offline.`,403);
   }else if(mine<0)fail('You are not playing in this game.',403);
  }
  if(HOST_ONLY.has(type)&&!host)fail('Only the host can do that.',403);
  if(O.dealer.includes(type)&&g&&g.dealer!==mine&&g.dealer!=null&&mem.role!=='table'&&!(host&&off(g.dealer)))fail(`${nm(g.dealer)} is the dealer, so they do this.`,403);
  if(type==='HIGH'){seat=a0.seat;if(seat!==mine&&!host)fail('Only the winner or the host can say who won.',403)}
  const ns=R.reduce(st,R.withRandom(st,cleanOther(a0,seat),E.rnd));
  if(ns===st)fail('That move isn’t allowed right now.',409,'rejected');
  next.history=row.history.concat([st]).slice(-HISTORY);
  next.state=ns;
  if(ns.screen==='final')next.status='ended';
 }

 const ops={
  async 'profile.save'(req){
   if(req.kind==='table'){   /* a Table Screen: an identity for the device, not a player, so no profile and no stats */
    const key=newKey(); const p=await store.insertProfile({secret_hash:await sha(key),name:'Table Screen',colour:E.COLOURS[2],avatar:null,kind:'table'});
    return {pid:p.id,key,profile:await pubProfile(p,req.extras)};
   }
   const name=cleanName(req.name); if(!name)fail('Enter a name.');
   const data={name,colour:cleanColour(req.colour),avatar:cleanAvatar(req.avatar)};
   let p=null; try{if(req.pid&&req.key)p=await auth(req)}catch(e){p=null}
   if(p&&p.kind==='table')p=null;
   const same=store.findProfileByName?await store.findProfileByName(name):null;   /* names are unique, so nobody shows up twice in a game */
   if(same&&(!p||same.id!==p.id))fail('That name is already taken. Try adding an initial, like “Sam R”.',409,'name');
   const taken=e=>{if(e&&e.code==='23505')fail('That name is already taken. Try adding an initial, like “Sam R”.',409,'name');throw e};
   if(p){await store.updateProfile(p.id,data).catch(taken);return {profile:await pubProfile(Object.assign(p,data),req.extras)}}
   const key=newKey(); p=await store.insertProfile(Object.assign({secret_hash:await sha(key),kind:'player'},data)).catch(taken);
   return {pid:p.id,key,profile:await pubProfile(p,req.extras)};
  },
  async 'profile.get'(req,me){
   if(achOn(me)&&A.stale(me.achievements))try{await achUpdate(me,null)}catch(e){console.error('achievements',e)}   /* the first time, after a night was deleted, or when a new achievement needs them counted again */
   return {profile:await pubProfile(me,req.extras)};
  },
  /* this player's own phone has shown them these, so they aren't news any more */
  async 'ach.seen'(req,me){
   const seen=new Set((Array.isArray(req.seen)?req.seen:[]).slice(0,200).map(String)),a=me.achievements;
   if(achOn(me)&&a&&seen.size)await store.updateProfile(me.id,{achievements:Object.assign({},a,{news:(a.news||[]).filter(f=>!seen.has(f.id+'.'+f.lv))})});
   return {ok:true};
  },
  /* read-only stats for a Home Screen widget: profile id plus a check code made from the profile's secret
     (first 16 hex of sha('stats:'+secret_hash)), so other players who know the id can't read them; no secrets returned */
  async 'stats.get'(req){
   const p=typeof req.pid==='string'?await store.getProfile(req.pid):null;
   const ok=p&&p.kind!=='table'&&typeof req.check==='string'&&req.check===(await sha('stats:'+p.secret_hash)).slice(0,16);
   if(!ok)fail('That player was not found.',404,'gone');
   const x=await pubProfile(p,req.extras); return {name:x.name,colour:x.colour,stats:x.stats};
  },
  async 'profile.move'(req,me){
   const code=randStr(MOVE_ALPHA,8);
   await store.updateProfile(me.id,{move_hash:await sha(code),move_expires:new Date(now()+MOVE_MS).toISOString()});
   return {code,expiresInMinutes:MOVE_MS/60000};
  },
  /* "Use on Another Device": a one-time code (10 minutes) that signs another device, or Safari and the Home Screen app,
     in as this same profile. This device stays signed in. */
  async 'profile.share'(req,me){
   if(me.kind==='table')fail('A Table Screen has no profile to share.');
   const code=randStr(MOVE_ALPHA,8);
   await store.updateProfile(me.id,{move_hash:await sha(code),move_expires:new Date(now()+SHARE_MS).toISOString(),move_box:await seal(String(req.key),code)});
   return {code,expiresInMinutes:SHARE_MS/60000};
  },
  async 'profile.redeem'(req){
   const code=String(req.code||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
   if(code.length!==8)fail('That code should be 8 letters and numbers.');
   const p=await store.findProfileByMove(await sha(code));
   if(!p||!p.move_expires||Date.parse(p.move_expires)<now())fail('That code has expired or was not recognised.',404,'gone');
   if(p.move_box==='add'){   /* an admin device code: this device gets a key of its own, and the player's other devices stay signed in */
    const key=newKey(), extra=(Array.isArray(p.extra_hashes)?p.extra_hashes:[]).concat(await sha(key)).slice(-MAX_KEYS);
    await store.updateProfile(p.id,{extra_hashes:extra,move_hash:null,move_expires:null,move_box:null});
    return {pid:p.id,key,profile:await pubProfile(p,req.extras),shared:true};
   }
   const shared=p.move_box?await unseal(p.move_box,code):null;   /* null: an admin move code, which gives this profile a new key */
   if(shared){
    await store.updateProfile(p.id,{move_hash:null,move_expires:null,move_box:null});
    if(!keyOk(p,await sha(shared)))fail('That code is out of date. Get a new one on the other device.',404,'gone');
    return {pid:p.id,key:shared,profile:await pubProfile(p,req.extras),shared:true};
   }
   const key=newKey(); await store.updateProfile(p.id,{secret_hash:await sha(key),move_hash:null,move_expires:null,extra_hashes:[]});   /* every other device is signed out */
   return {pid:p.id,key,profile:await pubProfile(p,req.extras)};
  },
  /* who an announcement is for (to, pids) is never sent to phones. One that isn't for everyone is only sent to a phone
     that proves it is one of those players; anyone else, and pages from before v0.3.1, get none. */
  async 'site.get'(req){
   const s=await site(), {to,pids,...ann}=s.announcement, lion=s.access.redlion==='all';
   let me=null; if(((ann.on&&to!=='all')||!lion)&&req.pid&&req.key)try{me=await auth(req)}catch(e){}
   s.access={redlion:lion||lionOn(me)};   /* a phone is only told about itself */
   if(to==='all')return Object.assign(s,{announcement:ann});
   const mine=me&&me.kind!=='table'&&(to==='players'||(Array.isArray(pids)&&pids.includes(me.id)));
   return Object.assign(s,{announcement:mine?ann:{on:false,text:''}});
  },
  /* the scheduled keep-alive job: a small database write every few days, so the free server is never paused for lack of use */
  async 'ping'(){if(store.setSetting)await store.setSetting('keepalive',{at:new Date(now()).toISOString()});return {ok:true}},
  async 'session.create'(req,me){
   await mustBeOpen();
   if(cleanAny(req.settings).game==='redlion'){   /* a Table Screen has no profile, so it says whose device it is */
    let who=me;if(me.kind==='table'&&req.owner&&typeof req.owner==='object')try{who=await auth(req.owner)}catch(e){}
    if(!await lionOK(who))fail('Red Lion Shift is by invitation. Join a friend’s game first, then you can host it too.',403,'invite');
   }
   if(store.expireOld)await store.expireOld(STALE_MS);
   /* deck: the deck check (v0.4.31), only in rooms made by a page that can explain it, so older pages see no change */
   const row={code:await newCode(),status:'lobby',host:me.id,settings:Object.assign(cleanAny(Object.assign({},req.settings,{raise:(await site()).play[raiseKey(req.settings&&req.settings.game)]})),req.deck===true?{deck:true}:{}),members:[memberFor(me,roleFor(me,req.role))],state:null,history:[],stat_keys:[],version:1};
   const saved=await store.insertSession(row);
   await store.touch(saved.id,me.id);
   return view(saved,me);
  },
  async 'session.join'(req,me){
   const code=String(req.code||'').toUpperCase();
   if(!/^[S1-6I]{6}$/.test(code))fail('A game code is 6 symbols.');
   const found=await store.findLiveSession(code);
   if(!found){   /* the same keypad also takes a Table Top link code */
    const t=store.findTabletopByLink?await store.findTabletopByLink(code):null;
    if(linkLive(t)&&me.kind!=='table')return {link:await linkInfo(t)};
    fail('No game with that code is running.',404,'gone');
   }
   mustShow(me,found);
   const role=roleFor(me,req.role);
   if(!found.members.some(m=>m.pid===me.id))await mustBeOpen();
   const row=await mutate(found.id,null,next=>{
    const m=member(next,me.id);
    if(m){if(next.status==='lobby'&&m.role!==role){if(role==='player'&&players(next).length>=MAX_PLAYERS)fail('This game already has 6 players.');m.role=role;if(role==='player')m.colour=freeColour(next,me.id,m.colour);return}return false}
    if(next.status!=='lobby'&&role==='player')fail('This game has already started. You can join as the Table Screen to watch.',409,'started');
    if(role==='player'&&players(next).length>=MAX_PLAYERS)fail('This game already has 6 players.',409,'full');
    const nm=memberFor(me,role,next); if(role==='player')nm.colour=freeColour(next,me.id,nm.colour);
    next.members.push(nm);
   });
   await store.touch(row.id,me.id);
   const added=gameOf(row)==='redlion'&&role==='player'&&row.host!==me.id&&await letIn(me.id,hostName(row));
   return Object.assign(await view(row,me),added?{added:'redlion'}:{});
  },
  async 'session.view'(req,me){const row=await loadSession(req.sid,me);await store.touch(row.id,me.id);return view(row,me)},
  async 'session.leave'(req,me){
   await mutate(req.sid,me,next=>{
    const m=member(next,me.id);
    if(next.status!=='lobby'&&m.role==='player')return false;      /* players stay seated; the host can stand in for them */
    next.members=next.members.filter(x=>x.pid!==me.id);
    if(next.host===me.id){const h=next.members.find(x=>x.role==='player')||next.members[0];if(h)next.host=h.pid;else next.status='ended'}
   });
   return {ok:true};
  },
  async 'lobby.switch'(req,me){
   const other=await auth(req.other||{});
   if(other.id===me.id)fail('Nothing to change.');
   const role=other.kind==='table'?'table':'player';
   const row=await mutate(req.sid,me,next=>{
    if(next.status!=='lobby')fail('The game has already started.',409);
    if(member(next,other.id))fail('That identity is already in this game.');
    if(role==='player'&&players(next).length>=MAX_PLAYERS)fail('This game already has 6 players.');
    const k=next.members.findIndex(m=>m.pid===me.id);
    next.members.splice(k,1);
    const nm=memberFor(other,role,next); if(role==='player')nm.colour=freeColour(next,other.id,nm.colour);
    next.members.splice(k,0,nm);
    if(next.host===me.id)next.host=other.id;
   });
   await store.touch(row.id,other.id);
   const added=gameOf(row)==='redlion'&&role==='player'&&row.host!==other.id&&await letIn(other.id,hostName(row));
   return Object.assign(await view(row,other),added?{added:'redlion'}:{});
  },
  async 'lobby.order'(req,me){
   const row=await mutate(req.sid,me,next=>{
    if(!isHost(next,me.id))fail('Only the host can change the seats.',403);
    if(next.status!=='lobby')fail('The game has already started.',409);
    const order=Array.isArray(req.order)?req.order:[], ps=players(next);
    const sorted=ps.slice().sort((a,b)=>{const ia=order.indexOf(a.pid),ib=order.indexOf(b.pid);return (ia<0?99:ia)-(ib<0?99:ib)});
    next.members=sorted.concat(next.members.filter(m=>m.role!=='player'));
   });
   return view(row,me);
  },
  async 'lobby.kick'(req,me){
   const row=await mutate(req.sid,me,next=>{
    if(!isHost(next,me.id))fail('Only the host can remove players.',403);
    if(next.status!=='lobby')fail('Players can’t be removed once the game has started.',409);
    if(req.to===me.id)fail('You can’t remove yourself.');
    next.members=next.members.filter(m=>m.pid!==req.to);
   });
   return view(row,me);
  },
  async 'lobby.settings'(req,me){
   const row=await mutate(req.sid,me,next=>{
    if(!isHost(next,me.id))fail('Only the host can change the settings.',403);
    if(next.status!=='lobby')fail('The game has already started.',409);
    next.settings=Object.assign(cleanAny(Object.assign({},req.settings,{game:gameOf(next)||undefined,raise:!!next.settings.raise})),next.settings.deck?{deck:true}:{});   /* the game itself is fixed once the room is made */
   });
   return view(row,me);
  },
  async 'lobby.start'(req,me){
   const row=await mutate(req.sid,me,next=>{
    if(!isHost(next,me.id))fail('Only the host can start the game.',403);
    if(next.status!=='lobby')return false;
    const ps=players(next);
    if(ps.length<2)fail('You need at least 2 players.');
    if(ps.length>MAX_PLAYERS)fail('This game is for up to 6 players.');
    const k=gameOf(next), R=k?RULES[k]:E;
    next.state=R.reduce(null,{type:'START',mode:'online',version:R.VERSION,settings:next.settings,players:ps.map(m=>({name:m.name,pid:m.pid,colour:m.colour,avatar:m.avatar}))});
    next.status='playing'; next.history=[];
   });
   return view(row,me);
  },
  async 'game.act'(req,me){
   const a0=req.action||{}, type=String(a0.type||'');
   let deltas=null, was=0;
   const row=await mutate(req.sid,me,async(next,row)=>{
    const st=row.state; if(!st)fail('The game hasn’t started yet.',409);
    was=gamesIn(st);
    const other=gameOf(row);
    if(other){await actOther(other,a0,next,row,me);deltas={};return}
    if(!SEATED.has(type)&&!TABLE_WIDE.has(type)&&!HOST_ONLY.has(type))fail('Unknown move.');
    const mem=member(row,me.id), host=isHost(row,me.id), helper=host||mem.role==='table', mine=seatOf(row,me.id);
    const pres=await store.presence(row.id), off=i=>now()-(pres[st.players[i].pid]||0)>=ONLINE_MS;
    let seat=null;
    if(SEATED.has(type)){
     if(Number.isInteger(a0.seat)&&a0.seat!==mine){
      if(!st.players[a0.seat])fail('No such player.');
      if(!host)fail('Only the host can play for someone else.',403);
      if(!off(a0.seat))fail(`${st.players[a0.seat].name} is online, so they need to do this themselves.`,409);
      if(!PROXY_OK.has(type))fail('Shift Tokens can only be played by their owner.',403);
      if(type==='DRAW'&&!(await site()).play.proxyDraw)fail('Only Stand is allowed when playing for someone who is offline.',403);
      seat=a0.seat;
     }else{if(mine<0)fail('You are not playing in this game.',403);seat=mine}
    }
    if(HOST_ONLY.has(type)&&!host)fail('Only the host can do that.',403);
    if(type==='DEALT'){const g=st.game;if(g&&g.dealer!==mine&&!helper&&!off(g.dealer))fail(`${st.players[g.dealer].name} is dealing this round.`,403)}
    const a=E.withRandom(st,cleanAction(a0,seat));
    const ns=E.reduce(st,a);
    if(ns===st)fail('That move isn’t allowed right now.',409,'rejected');
    next.history=row.history.concat([st]).slice(-HISTORY);
    next.state=ns;
    if(ns.screen==='final')next.status='ended';
    next.stat_keys=row.stat_keys.slice();
    deltas=statDeltas(st,ns,next.stat_keys);
   });
   if(deltas)for(const pid in deltas)await store.addStats(pid,deltas[pid]);
   if(deltas&&row.state&&row.state.screen==='final')await keepNight('online',row.id,row.state,row.state.players.map(p=>p.pid),row.created_at);
   if(row.state&&gamesIn(row.state)!==was)await award('online',row.id,row.state,row.state.players.map(p=>p.pid),row.created_at);
   return view(row,me);
  },
  async 'game.undo'(req,me){
   let was=0;
   const row=await mutate(req.sid,me,(next,row)=>{
    if(!isHost(row,me.id))fail('Only the host can undo.',403);
    was=gamesIn(row.state);
    if(!row.history.length)fail('Nothing to undo.');
    const R=gameOf(row)?RULES[gameOf(row)]:E;
    if(R.undoesRoll&&R.undoesRoll(row.history[row.history.length-1],row.state))fail('A dice roll can’t be undone, so it can’t be rolled again.');
    next.state=row.history[row.history.length-1];next.history=row.history.slice(0,-1);
    next.status=next.state&&next.state.screen==='final'?'ended':'playing';
   });
   if(row.state&&gamesIn(row.state)!==was)await award('online',row.id,row.state,row.state.players.map(p=>p.pid),row.created_at);
   return view(row,me);
  },
  async 'host.claim'(req,me){
   const pres=await store.presence(req.sid);
   const row=await mutate(req.sid,me,next=>{
    if(next.host===me.id)return false;
    if(now()-(pres[next.host]||0)<HOST_MS)fail('The host is still online. Ask them to hand over.',409);
    next.host=me.id;
   });
   return view(row,me);
  },
  async 'host.give'(req,me){
   const row=await mutate(req.sid,me,next=>{
    if(!isHost(next,me.id))fail('Only the host can hand over.',403);
    if(!member(next,req.to))fail('That person is not in this game.');
    next.host=req.to;
   });
   return view(row,me);
  },

  /* ---------- Table Top ---------- */
  /* a record for a new night; with `from`, the players linked on this phone's last night carry over */
  async 'tt.open'(req,me){
   await mustBeOpen();
   let seats=[null,null];
   if(typeof req.from==='string'){
    const old=await store.getTabletop(req.from).catch(()=>null);
    if(old&&old.owner===me.id&&now()-Date.parse(old.created_at)<TT_COPY_MS)seats=(old.start_pids||old.seats||[null,null]).map(p=>typeof p==='string'?p:null);
   }
   const t=await store.insertTabletop({owner:me.id,seats,claimed:{},unclaimed:{},stat_keys:[],version:1});
   return ttStatus(t);
  },
  async 'tt.status'(req,me){return ttStatus(await ttLoad(req.gid,me))},
  async 'tt.link'(req,me){
   await mustBeOpen();
   const seat=req.seat===0?0:1, target=typeof req.target==='string'&&/^[0-9a-f-]{36}$/.test(req.target)?req.target:null;
   let code=null;
   for(let i=0;i<20&&!code;i++){const c=randStr(ALPHA,6);if(!(await store.findLiveSession(c))&&!linkLive(await store.findTabletopByLink(c)))code=c}
   if(!code)fail('Could not make a code. Try again.',503,'busy');
   const t=await ttMutate(req.gid,me,next=>{
    if(next.start_pids)fail('This night has already started, so players can’t be linked now.',409,'started');
    next.seats[seat]=null; next.link_code=code; next.link_seat=seat; next.link_target=target; next.link_expires=iso(now()+TT_LINK_MS);
   });
   if(target&&store.notify)try{await store.notify(target)}catch(e){}   /* tells that player's phone to ask them */
   return Object.assign(await ttStatus(t),{expiresInMinutes:TT_LINK_MS/60000});
  },
  async 'tt.unlink'(req,me){
   const seat=req.seat===0?0:1;
   const t=await ttMutate(req.gid,me,next=>{
    if(next.start_pids)fail('This night has already started.',409,'started');
    next.seats[seat]=null; if(next.link_seat===seat)clearLink(next);
   });
   return ttStatus(t);
  },
  async 'link.view'(req,me){mustPlay(me);return {link:await linkInfo(await linkByCode(req.code))}},
  async 'link.pending'(req,me){
   if(me.kind==='table'||!store.linksFor)return {links:[]};
   const rows=(await store.linksFor(me.id)).filter(linkLive);
   return {links:await Promise.all(rows.map(linkInfo))};
  },
  async 'link.confirm'(req,me){
   mustPlay(me);
   const t0=await linkByCode(req.code); let seat=null;
   if(t0.owner===me.id)fail('This is the phone’s own profile, which plays as Player 1.',409,'self');
   await ttMutate(t0.id,null,next=>{
    if(!linkLive(next)||next.link_code!==t0.link_code)fail('That link code has expired. Ask for a new one.',404,'gone');
    if(next.start_pids)fail('This night has already started.',409,'started');
    seat=next.link_seat;
    if(next.seats.some((p,i)=>p===me.id&&i!==seat))fail('You’re already playing in this game.',409);
    next.seats[seat]=me.id; clearLink(next);
   });
   return {ok:true,seat,from:await ownerName(t0)};
  },
  async 'link.decline'(req,me){
   const t0=await linkByCode(req.code);
   if(t0.link_target!==me.id)fail('That request wasn’t sent to you.',403);
   await ttMutate(t0.id,null,next=>{if(next.link_code!==t0.link_code)return false;clearLink(next)});
   return {ok:true};
  },
  /* the night so far, as the moves the phone made; replayed here to work out the stats */
  async 'tt.result'(req,me){
   const acts=req.actions;
   if(!Array.isArray(acts)||!acts.length||acts.length>TT_MAX)fail('This game record could not be checked.',422,'replay');
   let apply={}, fin=null, now1=null;   /* now1: the night as it stands, for the achievements */
   const t=await ttMutate(req.gid,me,next=>{
    apply={};
    const a0=acts[0];
    if(!a0||a0.type!=='START'||!Array.isArray(a0.players)||a0.players.length!==2)fail('This game record could not be checked.',422,'replay');
    const ps=a0.players.map((p,i)=>({name:cleanName(p&&p.name)||`Player ${i+1}`,pid:p&&typeof p.pid==='string'?p.pid:null,colour:cleanColour(p&&p.colour),avatar:cleanAvatar(p&&p.avatar)}));
    const pids=ps.map(p=>p.pid);
    if(pids[0]&&pids[0]===pids[1])fail('Both players can’t be the same profile.',409,'seats');
    if(next.start_pids){if(pids.some((p,i)=>p!==next.start_pids[i]))fail('This night’s players don’t match the linked profiles.',409,'seats')}
    else{
     /* a seat may hold a profile only if that player confirmed the link, or it is this phone's own profile */
     pids.forEach((p,i)=>{if(p&&p!==next.seats[i]&&!(p===me.id&&me.kind==='player'))fail('This night’s players don’t match the linked profiles.',409,'seats')});
     next.start_pids=pids; next.seats=pids.slice(); clearLink(next);
    }
    let s;
    const k=typeof a0.variant==='string'&&Object.keys(OTHER).includes(a0.variant)&&RULES[a0.variant]?a0.variant:null, R=k?RULES[k]:E;
    if(a0.variant&&a0.variant!=='kessel'&&!k)fail('This game record could not be checked.',422,'replay');
    try{
     s=R.reduce(null,{type:'START',mode:'duo',version:String(a0.version||R.VERSION).slice(0,20),settings:k?cleanAny(Object.assign({},a0.settings,{game:k})):cleanSettings(a0.settings),players:ps.map((p,i)=>Object.assign({},p,{pid:'seat:'+i}))});
     const keys=next.stat_keys.slice(), sum={};
     for(let x=1;x<acts.length;x++){
      const ns=R.reduce(s,k?cleanOtherTT(k,acts[x]):cleanTT(acts[x]));
      if(ns===s)fail('This game record could not be checked.',422,'replay');
      const d=statDeltas(s,ns,keys); for(const pid in d)addTo(sum[pid]=sum[pid]||{},d[pid]);
      s=ns;
     }
     next.stat_keys=keys;
     for(const key in sum){const i=+key.slice(5), pid=pids[i]||next.claimed[i];
      if(pid)addTo(apply[pid]=apply[pid]||{},sum[key]);else next.unclaimed[i]=addTo(next.unclaimed[i]||{},sum[key])}
    }catch(e){if(e instanceof GameError)throw e;fail('This game record could not be checked.',422,'replay')}
    next.summary={players:s.players.map(p=>({name:p.name,credits:p.credits})),start:s.settings.startCredits,games:s.night.games.length,final:s.screen==='final',game:k||'kessel'};
    now1={s,pids:pids.map((p,i)=>p||next.claimed[i]||null)};
    fin=s.screen==='final'?now1:null;
   });
   for(const pid in apply)await store.addStats(pid,withTT(apply[pid]));
   if(t.summary.game==='redlion'&&now1.pids.some(p=>p&&p!==t.owner)&&await anyLion([t.owner,...now1.pids])){const from=await ownerName(t);for(const p of now1.pids)if(p&&p!==t.owner)await letIn(p,from)}
   if(fin)await keepNight('tabletop',t.id,fin.s,fin.pids,t.created_at);
   /* ach: this page shows each player's achievements on their own half. An older page can't, so they wait for that player's own phone */
   const unlocked=gamesIn(now1.s)?await award('tabletop',t.id,now1.s,now1.pids,t.created_at,req.ach===true&&(req.extras===true||'older'),req.extras===true):[];
   return Object.assign({ok:true,counted:Object.keys(apply).length,stat_keys:t.stat_keys.length},req.ach===true?{unlocked}:{});
  },
  /* ---------- Nights History: a player sees the nights they played in ---------- */
  async 'nights.list'(req,me){
   mustPlay(me);
   const all=store.nightsFor?await store.nightsFor(me.id,400):[], rows=all.filter(n=>canShow(me,gameOf(n)));
   /* without access, Red Lion Shift is only mentioned to someone who has played it */
   const lion=await lionOK(me)||rows.some(n=>gameOf(n)==='redlion'), show=g=>canShow(me,g)&&(g!=='redlion'||lion);
   return {nights:rows.slice(0,100).map(n=>N.summary(n,me.id)),insights:N.insights(rows,me.id),
    all:N.allInsights(rows,me.id,['kessel',...Object.keys(OTHER).filter(show)]),   /* every game together */
    others:Object.fromEntries(Object.keys(OTHER).filter(show).map(g=>[g,N.shiftInsights(rows,g,me.id)]))};
  },
  async 'nights.get'(req,me){
   mustPlay(me);
   const n=store.getNight?await store.getNight(String(req.id||'')):null;
   if(!n||!(n.pids||[]).includes(me.id)||!canShow(me,gameOf(n)))fail('That night was not found.',404,'gone');
   return {night:Object.assign({},n,{me:n.players.findIndex(p=>p.pid===me.id),pids:undefined,ref:undefined})};
  },
  /* a one-time code so a guest can add this night to their profile later */
  async 'tt.claim'(req,me){
   const seat=req.seat===0?0:1, t=await ttLoad(req.gid,me);
   if(!t.start_pids)fail('Play the night first.',409);
   if(t.start_pids[seat]||(t.claimed&&t.claimed[seat]))fail('That seat is already linked to a profile.',409);
   const code=await newClaimCode();
   if(store.deleteClaims)await store.deleteClaims(t.id,seat);
   await store.insertClaim({hash:await sha(code),game:t.id,seat,expires:iso(now()+TT_CLAIM_MS)});
   return {code,expiresInHours:TT_CLAIM_MS/3600000};
  },
  async 'claim.view'(req,me){
   mustPlay(me);
   const {t,c}=await claimByCode(req.code), sm=t.summary||{}, p=(sm.players||[])[c.seat]||{};
   return {claim:{seat:c.seat,from:await ownerName(t),name:p.name||`Player ${c.seat+1}`,credits:p.credits,start:sm.start,games:sm.games||0,final:!!sm.final}};
  },
  async 'claim.confirm'(req,me){
   mustPlay(me);
   const {t:t0,c}=await claimByCode(req.code); let add=null;
   await ttMutate(t0.id,null,next=>{
    if(next.claimed[c.seat])fail('That night has already been claimed.',409);
    if((next.start_pids||[]).includes(me.id)||Object.values(next.claimed).includes(me.id))fail('You’re already in this game.',409);
    next.claimed[c.seat]=me.id; add=next.unclaimed[c.seat]||{}; delete next.unclaimed[c.seat];
   });
   await store.deleteClaims(t0.id,c.seat);
   if(Object.keys(add).length)await store.addStats(me.id,withTT(add));
   if(t0.summary&&t0.summary.game==='redlion'&&await anyLion([t0.owner,...(t0.start_pids||[])]))await letIn(me.id,await ownerName(t0));
   if(store.nightByRef)try{const n=await store.nightByRef(t0.id);
    if(n&&n.players[c.seat]){n.players[c.seat].pid=me.id;n.pids=n.players.map(p=>p.pid).filter(Boolean);await store.saveNight(n);
     const p=A&&await store.getProfile(me.id);if(achOn(p)){p.achievements=A.recount(p.achievements);await achUpdate(p,null)}}}catch(e){}   /* a claimed night earns achievements too */
   return {ok:true,added:add};
  }
 };
 async function claimByCode(code){
  code=String(code||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(code.length!==8)fail('That code should be 8 letters and numbers.');
  const c=await store.findClaim(await sha(code));
  if(!c||Date.parse(c.expires)<now())fail('That code has expired or was not recognised.',404,'gone');
  const t=await store.getTabletop(c.game); if(!t)fail('That game was not found.',404,'gone');
  return {t,c};
 }
 const OPEN=new Set(['profile.save','profile.redeem','site.get','ping','stats.get']);

 /* for the admin portal: end a night left open, exactly as the host's End Night would
    (a game in progress is stopped and its buy-ins returned), count the stats and keep the night */
 async function endNight(sid){
  let deltas={};
  const row=await mutate(sid,null,(next,row)=>{
   const st=row.state;
   if(!st)fail('This room never started a game, so there’s no night to save.',409);
   if(st.screen==='final')return false;
   const k=gameOf(row), ns=(k?RULES[k]:E).reduce(st,{type:'END_NIGHT'});
   if(ns===st)fail('That night couldn’t be ended.',409);
   next.history=row.history.concat([st]).slice(-HISTORY); next.state=ns; next.status='ended';
   next.stat_keys=row.stat_keys.slice(); deltas=statDeltas(st,ns,next.stat_keys);
  });
  for(const pid in deltas)await store.addStats(pid,deltas[pid]);
  await keepNight('online',row.id,row.state,row.state.players.map(p=>p.pid),row.created_at);
  await award('online',row.id,row.state,row.state.players.map(p=>p.pid),row.created_at);
  return row;
 }

 /* ---------- too many wrong codes ----------
    Requests that look something up by a code (join, link, claim, move, the stats check) are
    counted when the code is wrong. 5 wrong codes from one profile, or 30 from one internet
    connection (a whole table on the same Wi-Fi), within 10 minutes pause those requests until
    the 10 minutes are up. Only the caller's own signed-in profile is ever counted, so nobody can
    lock out someone else. Without the store methods (older database) nothing is counted. */
 const GUARD=new Set(['session.join','profile.redeem','link.view','link.confirm','link.decline','claim.view','claim.confirm','stats.get']);
 const GUARD_WIN=10*60000, GUARD_ME=5, GUARD_NET=30;
 const guardKeys=(ctx,me)=>[ctx&&typeof ctx.ip==='string'&&ctx.ip?['n:'+ctx.ip.slice(0,64),GUARD_NET]:null,me?['p:'+me.id,GUARD_ME]:null].filter(Boolean);
 async function guardCheck(keys){
  if(!keys.length||!store.codeMisses)return;
  let seen; try{seen=await store.codeMisses(keys.map(k=>k[0]),GUARD_WIN)}catch(e){console.error('guard',e);return}   /* never block play because of the counter */
  for(const [k,limit] of keys){const x=seen[k];if(x&&x.count>=limit){
   const mins=Math.max(1,Math.ceil((x.since+GUARD_WIN-now())/60000));
   fail(`Too many wrong codes. Wait ${mins} minute${mins===1?'':'s'} and try again.`,429,'slow')}}
 }
 async function guardMiss(keys){if(!keys.length||!store.codeMiss)return;try{for(const [k] of keys)await store.codeMiss(k,GUARD_WIN)}catch(e){console.error('guard',e)}}

 async function handle(req,ctx){
  let keys=[];
  try{
   if(!req||typeof req!=='object')fail('Bad request.');
   const fn=ops[req.op]; if(!fn)fail('Unknown request.',404);
   const me=OPEN.has(req.op)?null:await auth(req);
   if(GUARD.has(req.op)){keys=guardKeys(ctx,me);await guardCheck(keys)}
   return {status:200,body:await fn(req,me)};
  }catch(e){
   if(keys.length&&e instanceof GameError&&(e.code==='gone'||(e.code==='bad'&&/code/i.test(e.message))))await guardMiss(keys);
   if(e instanceof GameError)return {status:e.status,body:{error:e.message,code:e.code}};
   console.error(e);
   return {status:500,body:{error:'Something went wrong on the server.',code:'server'}};
  }
 }
 return {handle,endNight,ALPHA,ONLINE_MS,site,creator,cleanSettings,gameDefaults,cleanName,sha,newKey,randStr,MOVE_ALPHA,MOVE_MS};
}

/* ---------- an in-memory store, for local tests ---------- */
function memoryStore(){
 const profiles=new Map(),sessions=new Map(),pres=new Map(),subs=new Set(),settings=new Map(),log=[],tts=new Map(),claims=new Map(),notes=[],nights=new Map(),misses=new Map();
 const id=()=>crypto.randomUUID(), c=o=>JSON.parse(JSON.stringify(o));
 return {
  subs,
  async getProfile(i){return profiles.has(i)?c(profiles.get(i)):null},
  async insertProfile(d){const p=Object.assign({id:id(),kind:'player',created_at:new Date().toISOString(),games:0,games_won:0,rounds:0,rounds_won:0,nights:0,nights_won:0,credits_net:0,move_hash:null,move_expires:null,move_box:null,extra_hashes:[],achievements:null,access:null},d);profiles.set(p.id,p);return c(p)},
  async updateProfile(i,d){Object.assign(profiles.get(i),d)},
  async findProfileByMove(h){for(const p of profiles.values())if(p.move_hash===h)return c(p);return null},
  async findProfileByName(n){const l=String(n).toLowerCase();for(const p of profiles.values())if(p.kind!=='table'&&p.name.toLowerCase()===l)return c(p);return null},
  async addStats(i,d){const p=profiles.get(i);if(p)for(const k in d)p[k]=(p[k]||0)+d[k]},
  async getSession(i){return sessions.has(i)?c(sessions.get(i)):null},
  async findLiveSession(code){for(const s of sessions.values())if(s.code===code&&s.status!=='ended')return c(s);return null},
  async insertSession(r){const s=Object.assign({id:id(),created_at:new Date().toISOString(),updated_at:Date.now()},c(r));sessions.set(s.id,s);return c(s)},
  async updateSession(i,v,patch){const s=sessions.get(i);if(!s||s.version!==v)return false;Object.assign(s,c(patch),{updated_at:Date.now()});return true},
  async expireOld(ms){for(const s of sessions.values())if(s.status!=='ended'&&Date.now()-s.updated_at>ms)s.status='ended'},
  async touch(sid,pid){if(!pres.has(sid))pres.set(sid,{});pres.get(sid)[pid]=Date.now()},
  async presence(sid){return Object.assign({},pres.get(sid)||{})},
  async broadcast(sid,v){subs.forEach(f=>{try{f(sid,v)}catch(e){}})},
  _setSeen(sid,pid,t){if(!pres.has(sid))pres.set(sid,{});pres.get(sid)[pid]=t},
  /* site settings and the admin portal */
  async getSettings(){return c(Object.fromEntries(settings))},
  async setSetting(k,v){settings.set(k,c(v))},
  async listProfiles({q,limit}){const ql=(q||'').toLowerCase();return [...profiles.values()].filter(p=>p.kind!=='table'&&(!ql||p.name.toLowerCase().includes(ql))).sort((a,b)=>a.name.localeCompare(b.name)).slice(0,limit||100).map(c)},
  async countProfiles(){return [...profiles.values()].filter(p=>p.kind!=='table').length},
  async deleteProfile(i){profiles.delete(i);for(const s of sessions.values())if(s.host===i)s.host=null;for(const m of pres.values())delete m[i]},
  async reassignHost(a,b){for(const s of sessions.values())if(s.host===a)s.host=b},
  async lastSeenFor(ids){const out={};for(const m of pres.values())for(const k in m)if(ids.includes(k))out[k]=Math.max(out[k]||0,m[k]);return out},
  async listSessions({live,since,member,limit}){return [...sessions.values()].filter(s=>(!live||s.status!=='ended')&&(!since||Date.parse(s.created_at)>=since)&&(!member||s.members.some(m=>m.pid===member)))
   .sort((a,b)=>b.updated_at-a.updated_at).slice(0,limit||200).map(s=>Object.assign(c(s),{updated_at:new Date(s.updated_at).toISOString()}))},
  async insertLog(e){log.unshift(Object.assign({at:new Date().toISOString()},c(e)))},
  async listLog(n){return c(log.slice(0,n||100))},
  /* Nights History */
  async saveNight(r){const old=[...nights.values()].find(x=>x.ref===r.ref);const n=Object.assign({id:old?old.id:id()},c(r));nights.set(n.id,n);return c(n)},
  async nightByRef(ref){const n=[...nights.values()].find(x=>x.ref===ref);return n?c(n):null},
  async getNight(i){return nights.has(i)?c(nights.get(i)):null},
  async deleteNight(i){nights.delete(i)},
  async deleteSession(i){sessions.delete(i);pres.delete(i)},
  async deleteEnded(ids){const out=[];for(const i of ids){const s=sessions.get(i);if(s&&s.status==='ended'){out.push({id:i,code:s.code});await this.deleteSession(i)}}return out},
  async deleteTabletop(i){tts.delete(i)},
  async recentNights(n){return this.nightsFor(null,n)},
  async nightsFor(pid,n){return [...nights.values()].filter(x=>(pid==null||x.pids.includes(pid))).sort((a,b)=>b.ended_at<a.ended_at?-1:1).slice(0,n||100).map(c)},
  /* Table Top nights */
  async insertTabletop(r){const t=Object.assign({id:id(),start_pids:null,summary:null,link_code:null,link_seat:null,link_target:null,link_expires:null,created_at:new Date().toISOString()},c(r));tts.set(t.id,t);return c(t)},
  async getTabletop(i){return tts.has(i)?c(tts.get(i)):null},
  async updateTabletop(i,v,patch){const t=tts.get(i);if(!t||t.version!==v)return false;Object.assign(t,c(patch));return true},
  async findTabletopByLink(code){let best=null;for(const t of tts.values())if(t.link_code===code&&(!best||t.link_expires>best.link_expires))best=t;return best?c(best):null},
  async linksFor(pid){return [...tts.values()].filter(t=>t.link_target===pid&&t.link_code).map(c)},
  async insertClaim(x){claims.set(x.hash,c(x))},
  async findClaim(h){return claims.has(h)?c(claims.get(h)):null},
  async deleteClaims(g,seat){for(const [h,x] of claims)if(x.game===g&&x.seat===seat)claims.delete(h)},
  async notify(pid){notes.push(pid)},
  /* wrong-code counts */
  async codeMisses(keys,win){const out={};for(const k of keys){const x=misses.get(k);if(x&&Date.now()-x.since<win)out[k]=c(x)}return out},
  async codeMiss(k,win){const x=misses.get(k);if(!x||Date.now()-x.since>=win)misses.set(k,{count:1,since:Date.now()});else x.count++},
  _misses:misses,
  /* the admin portal */
  async dumpTable(t){const m={profiles,sessions,nights,tabletop:tts};return m[t]?[...m[t].values()].map(c):t==='tabletop_claims'?[...claims.values()].map(c):t==='site_settings'?[...settings].map(([key,value])=>({key,value:c(value)})):t==='admin_log'?c(log):[]},
  async sessionsFor(pid){return [...sessions.values()].filter(s=>s.members.some(m=>m.pid===pid)).map(c)},
  async upsertRows(t,rows,key='id'){const m={profiles,sessions,nights,tabletop:tts}[t];if(t==='tabletop_claims'){rows.forEach(r=>claims.set(r.hash,c(r)));return}
   if(!m)throw new Error('Not a restorable table.');rows.forEach(r=>{const x=c(r);if(t==='sessions'&&typeof x.updated_at==='string')x.updated_at=Date.parse(x.updated_at)||Date.now();m.set(x.id,Object.assign(m.get(x.id)||{},x))})},
  async deleteRows(t,keys,key='id'){if(t==='tabletop_claims'){keys.forEach(k=>claims.delete(k));return}const m={profiles,sessions,nights,tabletop:tts}[t];if(!m)throw new Error('Not a restorable table.');keys.forEach(k=>m.delete(k))},
  _notes:notes
 };
}

const api={createCore,memoryStore,GameError};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.SabaccCore=api;
})(typeof globalThis!=='undefined'?globalThis:this);
