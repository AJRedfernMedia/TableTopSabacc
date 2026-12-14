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
const ONLINE_MS=30000, HOST_MS=45000, MOVE_MS=15*60000, STALE_MS=12*3600000, HISTORY=40, MAX_PLAYERS=6;
const LIMITS={startCredits:[100,100000],buyIn:[25,10000],chips:[1,20],tokens:[1,6]};
const SEATED=new Set(['PICK','DEAL','READY','UNREADY','TOKEN','PRIME_ROLL','DRAW','STAND','HAND','ROLL','DIE','LOCK','UNLOCK']);
const PROXY_OK=new Set(['DEAL','READY','DRAW','STAND','HAND','ROLL','DIE','LOCK','UNLOCK']);
const TABLE_WIDE=new Set(['FLIP','COIN_OK','DEALT','REVEAL','NEXT']);
const HOST_ONLY=new Set(['NEW_GAME','END_NIGHT']);
const SITE_DEFAULTS={announcement:{on:false,text:''},online:{on:true,message:'Online play is switched off for maintenance. Table Top still works.'},defaults:{startCredits:1050,buyIn:350,chips:8,tokens:3},play:{proxyDraw:false}};

class GameError extends Error{constructor(message,status=400,code='bad'){super(message);this.status=status;this.code=code}}
const fail=(m,s,c)=>{throw new GameError(m,s,c)};

function createCore(store,E,opts={}){
 const now=opts.now||(()=>Date.now());
 const randInt=n=>E.rnd(n);
 const randStr=(alpha,n)=>Array.from({length:n},()=>alpha[randInt(alpha.length)]).join('');
 const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
 const newKey=()=>{const a=new Uint8Array(32);crypto.getRandomValues(a);return hex(a)};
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
 async function site(){const s=store.getSettings?await store.getSettings():{};return {announcement:Object.assign({},SITE_DEFAULTS.announcement,s.announcement),online:Object.assign({},SITE_DEFAULTS.online,s.online),defaults:cleanSettings(Object.assign({},SITE_DEFAULTS.defaults,s.defaults)),play:{proxyDraw:!!(s.play&&s.play.proxyDraw)}}}
 async function mustBeOpen(){const x=await site();if(x.online.on===false)fail(x.online.message||SITE_DEFAULTS.online.message,503,'maintenance')}
 const pubProfile=p=>({pid:p.id,kind:p.kind||'player',name:p.name,colour:p.colour,avatar:p.avatar,
  stats:{games:p.games,gamesWon:p.games_won,rounds:p.rounds,roundsWon:p.rounds_won,nights:p.nights,nightsWon:p.nights_won,creditsNet:Number(p.credits_net)}});

 async function auth(req){
  if(typeof req.pid!=='string'||typeof req.key!=='string')fail('Set up your profile first.',401,'auth');
  const p=await store.getProfile(req.pid);
  if(!p||p.secret_hash!==await sha(req.key))fail('This phone’s profile was not recognised. Set it up again.',401,'auth');
  return p;
 }
 async function loadSession(sid,me){
  if(typeof sid!=='string')fail('That game was not found.',404,'gone');
  const row=await store.getSession(sid);
  if(!row)fail('That game was not found.',404,'gone');
  if(me&&!row.members.some(m=>m.pid===me.id))fail('You are not in this game.',403,'notmember');
  return row;
 }
 const member=(row,pid)=>row.members.find(m=>m.pid===pid);
 const isHost=(row,pid)=>row.host===pid;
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
  if(st){
   state=E.mergeView(E.publicView(st),E.privateView(st,mySeat));
   absent=st.players.map((p,i)=>online(p.pid)?-1:i).filter(i=>i>=0&&i!==mySeat);
   /* the host entering cards for an absent player needs that player's hand, never their tokens */
   const g=st.game;
   if(host&&g&&g.phase==='reveal'&&!g.results)absent.forEach(i=>{if(g.ps[i].hand)state.game.ps[i].hand=E.clone(g.ps[i].hand)});
  }
  return {session:{id:row.id,code:row.code,status:row.status,host:row.host,hostOnline:online(row.host),settings:row.settings,version:row.version},
   me:{pid:me.id,role:mem?mem.role:null,seat:mySeat,host},
   members:row.members.map(m=>({pid:m.pid,name:m.name,colour:m.colour,avatar:m.avatar,role:m.role,seat:seatOf(row,m.pid),online:online(m.pid),host:m.pid===row.host})),
   state,absent,canUndo:host&&row.history.length>0};
 }

 /* stats: each round, game and night is counted once, even after an undo */
 function statDeltas(prev,next,keys){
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

 async function newCode(){
  for(let i=0;i<20;i++){const c=randStr(ALPHA,6);if(!(await store.findLiveSession(c)))return c}
  fail('Could not make a game code. Try again.',503,'busy');
 }
 const memberFor=(p,role,row)=>{
  if(p.kind==='table'){const n=row?row.members.filter(m=>m.table).length:0;return {pid:p.id,name:n?`Table Screen ${n+1}`:'Table Screen',colour:p.colour,avatar:null,role:'table',table:true}}
  return {pid:p.id,name:p.name,colour:p.colour,avatar:p.avatar,role:role==='table'?'table':'player'}};
 const roleFor=(p,role)=>p.kind==='table'?'table':role==='table'?'table':'player';
 const players=row=>row.members.filter(m=>m.role==='player');
 function freeColour(row,pid,want){
  const used=new Set(players(row).filter(m=>m.pid!==pid).map(m=>m.colour));
  return used.has(want)?(E.COLOURS.find(c=>!used.has(c))||want):want;
 }

 const ops={
  async 'profile.save'(req){
   if(req.kind==='table'){   /* a Table Screen: an identity for the device, not a player, so no profile and no stats */
    const key=newKey(); const p=await store.insertProfile({secret_hash:await sha(key),name:'Table Screen',colour:E.COLOURS[2],avatar:null,kind:'table'});
    return {pid:p.id,key,profile:pubProfile(p)};
   }
   const name=cleanName(req.name); if(!name)fail('Enter a name.');
   const data={name,colour:cleanColour(req.colour),avatar:cleanAvatar(req.avatar)};
   let p=null; try{if(req.pid&&req.key)p=await auth(req)}catch(e){p=null}
   if(p&&p.kind==='table')p=null;
   const same=store.findProfileByName?await store.findProfileByName(name):null;   /* names are unique, so nobody shows up twice in a game */
   if(same&&(!p||same.id!==p.id))fail('That name is already taken. Try adding an initial, like “Sam R”.',409,'name');
   const taken=e=>{if(e&&e.code==='23505')fail('That name is already taken. Try adding an initial, like “Sam R”.',409,'name');throw e};
   if(p){await store.updateProfile(p.id,data).catch(taken);return {profile:pubProfile(Object.assign(p,data))}}
   const key=newKey(); p=await store.insertProfile(Object.assign({secret_hash:await sha(key),kind:'player'},data)).catch(taken);
   return {pid:p.id,key,profile:pubProfile(p)};
  },
  async 'profile.get'(req,me){return {profile:pubProfile(me)}},
  async 'profile.move'(req,me){
   const code=randStr(MOVE_ALPHA,8);
   await store.updateProfile(me.id,{move_hash:await sha(code),move_expires:new Date(now()+MOVE_MS).toISOString()});
   return {code,expiresInMinutes:MOVE_MS/60000};
  },
  async 'profile.redeem'(req){
   const code=String(req.code||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
   if(code.length!==8)fail('That code should be 8 letters and numbers.');
   const p=await store.findProfileByMove(await sha(code));
   if(!p||!p.move_expires||Date.parse(p.move_expires)<now())fail('That code has expired or was not recognised.',404,'gone');
   const key=newKey(); await store.updateProfile(p.id,{secret_hash:await sha(key),move_hash:null,move_expires:null});
   return {pid:p.id,key,profile:pubProfile(p)};
  },
  async 'site.get'(){return site()},
  async 'session.create'(req,me){
   await mustBeOpen();
   if(store.expireOld)await store.expireOld(STALE_MS);
   const row={code:await newCode(),status:'lobby',host:me.id,settings:cleanSettings(req.settings),members:[memberFor(me,roleFor(me,req.role))],state:null,history:[],stat_keys:[],version:1};
   const saved=await store.insertSession(row);
   await store.touch(saved.id,me.id);
   return view(saved,me);
  },
  async 'session.join'(req,me){
   const code=String(req.code||'').toUpperCase();
   if(!/^[S1-6I]{6}$/.test(code))fail('A game code is 6 symbols.');
   const found=await store.findLiveSession(code);
   if(!found)fail('No game with that code is running.',404,'gone');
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
   return view(row,me);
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
   return view(row,other);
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
    next.settings=cleanSettings(req.settings);
   });
   return view(row,me);
  },
  async 'lobby.start'(req,me){
   const row=await mutate(req.sid,me,next=>{
    if(!isHost(next,me.id))fail('Only the host can start the game.',403);
    if(next.status!=='lobby')return false;
    const ps=players(next);
    if(ps.length<2)fail('You need at least 2 players.');
    if(ps.length>MAX_PLAYERS)fail('Kessel Sabacc is for up to 6 players.');
    next.state=E.reduce(null,{type:'START',mode:'online',version:E.VERSION,settings:next.settings,players:ps.map(m=>({name:m.name,pid:m.pid,colour:m.colour,avatar:m.avatar}))});
    next.status='playing'; next.history=[];
   });
   return view(row,me);
  },
  async 'game.act'(req,me){
   const a0=req.action||{}, type=String(a0.type||'');
   if(!SEATED.has(type)&&!TABLE_WIDE.has(type)&&!HOST_ONLY.has(type))fail('Unknown move.');
   let deltas=null;
   const row=await mutate(req.sid,me,async(next,row)=>{
    const st=row.state; if(!st)fail('The game hasn’t started yet.',409);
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
   return view(row,me);
  },
  async 'game.undo'(req,me){
   const row=await mutate(req.sid,me,(next,row)=>{
    if(!isHost(row,me.id))fail('Only the host can undo.',403);
    if(!row.history.length)fail('Nothing to undo.');
    next.state=row.history[row.history.length-1];next.history=row.history.slice(0,-1);
    next.status=next.state&&next.state.screen==='final'?'ended':'playing';
   });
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
  }
 };
 const OPEN=new Set(['profile.save','profile.redeem','site.get']);

 async function handle(req){
  try{
   if(!req||typeof req!=='object')fail('Bad request.');
   const fn=ops[req.op]; if(!fn)fail('Unknown request.',404);
   const me=OPEN.has(req.op)?null:await auth(req);
   return {status:200,body:await fn(req,me)};
  }catch(e){
   if(e instanceof GameError)return {status:e.status,body:{error:e.message,code:e.code}};
   console.error(e);
   return {status:500,body:{error:'Something went wrong on the server.',code:'server'}};
  }
 }
 return {handle,ALPHA,ONLINE_MS,site,cleanSettings,cleanName,sha,newKey,randStr,MOVE_ALPHA,MOVE_MS};
}

/* ---------- an in-memory store, for local tests ---------- */
function memoryStore(){
 const profiles=new Map(),sessions=new Map(),pres=new Map(),subs=new Set(),settings=new Map(),log=[];
 const id=()=>crypto.randomUUID(), c=o=>JSON.parse(JSON.stringify(o));
 return {
  subs,
  async getProfile(i){return profiles.has(i)?c(profiles.get(i)):null},
  async insertProfile(d){const p=Object.assign({id:id(),kind:'player',created_at:new Date().toISOString(),games:0,games_won:0,rounds:0,rounds_won:0,nights:0,nights_won:0,credits_net:0,move_hash:null,move_expires:null},d);profiles.set(p.id,p);return c(p)},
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
  async listLog(n){return c(log.slice(0,n||100))}
 };
}

const api={createCore,memoryStore,GameError};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.SabaccCore=api;
})(typeof globalThis!=='undefined'?globalThis:this);
