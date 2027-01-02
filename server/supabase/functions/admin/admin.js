/* ============================================================
   Table Top Sabacc: the admin server.
   handle(request, admin) runs one admin request. The caller has
   already proved who the admin is: the Supabase edge function
   (server/supabase/functions/admin) checks the sign-in, the
   authenticator code (aal2) and the admins list first; the local
   dev server passes a stand-in admin for tests.
   Every change is written to the admin log.
   ============================================================ */
(function(root){
"use strict";
const DAY=86400000, WEEK=7*DAY, PAUSE_DAYS=7, SETUP_DAYS=7;
/* a player made by an admin has no device yet: its secret_hash is this marker plus random letters, which no key can match, until a invite code is used */
const UNSET='unset:';

function createAdmin(store,E,core){
 const N=root.SabaccNights||(typeof require==='function'?require('./nights.js'):null);   /* the Nights History */
 const A=root.SabaccAwards||(typeof require==='function'?require('./awards.js'):null);   /* achievements (v0.4.33) */
 const hasAch=p=>!!(A&&p&&p.achievements!==undefined);   /* only once the database has the column */
 /* for the admin portal, which is view only: every achievement's dates, one a level, and the running totals. A player whose
    totals have not been worked out yet (they have not opened the Datapad since) is counted here, and nothing is saved */
 const SECS=(root.SabaccSecrets||(typeof require==='function'?require('./secrets.js'):[])), secrets=(extra=false)=>(SECS.LIST||SECS).filter(s=>!!s.extra===extra).map(s=>({id:s.id,name:s.name,how:s.how,art:s.art}));
 async function achOf(p,cr){
  let a=p.achievements;if(A.stale(a)&&store.nightsFor)a=await A.update(a||null,p.id,()=>store.nightsFor(p.id,1000),null,false,false,cr===undefined?await core.creator():cr);
  return {got:Object.fromEntries(Object.entries((a&&a.got)||{}).filter(([,l])=>l.length).map(([id,l])=>[id,l.map(e=>e.a)])),val:(a&&a.val)||{}};
 }
 /* Red Lion Shift (v0.4.37): what is saved about a player's access. null: never had it; undefined: the database can't hold it yet */
 const lionOf=p=>p.access===undefined?undefined:(p.access&&p.access.redlion)||null;
 const setLion=(p,on,by)=>store.updateProfile(p.id,{access:Object.assign({},p.access,{redlion:{on,at:new Date().toISOString(),by}})});
 const clearLion=p=>{const a=Object.assign({},p.access);delete a.redlion;return store.updateProfile(p.id,{access:Object.keys(a).length?a:null})};   /* nothing recorded: it unlocks when they join a game of it */
 const LION={on:'On',join:'Unlocks When They Join',off:'Off'}, lionState=p=>lionOf(p)?lionOf(p).on?'on':'off':'join';
 class AdminError extends Error{constructor(m,status=400){super(m);this.status=status}}
 const fail=(m,s)=>{throw new AdminError(m,s)};
 const str=(x,n=200)=>String(x==null?'':x).slice(0,n);
 const stats=p=>({games:p.games,gamesWon:p.games_won,rounds:p.rounds,roundsWon:p.rounds_won,nights:p.nights,nightsWon:p.nights_won,creditsNet:Number(p.credits_net),
  ttGames:p.tt_games||0,ttGamesWon:p.tt_games_won||0,ttRounds:p.tt_rounds||0,ttRoundsWon:p.tt_rounds_won||0,ttNights:p.tt_nights||0,ttNightsWon:p.tt_nights_won||0,ttCreditsNet:Number(p.tt_credits_net||0)});
 const live=s=>s.status!=='ended';
 const logIt=(admin,action,detail)=>store.insertLog({admin:admin.email||'admin',action,detail:detail||null});
 const isSetUp=p=>!String(p.secret_hash||'').startsWith(UNSET);
 /* a invite code keeps a copy in move_box ('show:' + code) so the admin can view the invite again. The game server can't open it as a
    shared key, so it treats it like any admin move code: the profile gets a new key when it is used. */
 const SHOW='show:';
 const codeOut=p=>{if(!(p.move_expires&&Date.parse(p.move_expires)>Date.now()))return null;const b=String(p.move_box||'');
  if(b.startsWith(SHOW)){const c=b.slice(SHOW.length);return {until:p.move_expires,kind:'handover',code:c.slice(0,4)+'-'+c.slice(4),minutes:SETUP_DAYS*24*60}}
  return {until:p.move_expires,kind:b==='add'?'device':isSetUp(p)?'move':'handover'}};   /* an invite from before v0.2.75 has no copy: it can be cancelled, not viewed */
 async function player(id){const p=await store.getProfile(str(id,60));if(!p||p.kind==='table')fail('Player not found.',404);return p}
 async function session(id){const s=await store.getSession(str(id,60));if(!s)fail('Game not found.',404);return s}
 async function inLiveGame(pid){return (await store.listSessions({live:true,member:pid,limit:5})).length>0}
 function summary(s,names){
  const st=s.state,g=st&&st.game;
  const ps=s.members.filter(m=>m.role==='player'),tb=s.members.filter(m=>m.role==='table');
  let where=s.status==='lobby'?'In the lobby':s.status==='ended'?'Ended':'Playing';
  if(st&&st.screen==='final')where='Night over';
  else if(g&&st.variant)where=`Game ${g.no}${st.variant==='shift'?` · Deal ${g.round}`:g.draw?` · Draw ${g.draw}`:''} · ${({coin:'spin for dealer',deal:'dealing',roll:'rolling for the target',aim:'target rolled',select:'choosing cards',bet1:'first choice',shift:'Sabacc Shift',improve:'improving',bet2:'second choice',draw:st.variant==='shift'?'card draw':'drawing',spike:'Spike dice',tie:'card draw',reveal:'revealing',result:'results',over:'game over'})[g.phase]||g.phase}`;
  else if(g)where=`Game ${g.no} · Round ${g.round} · ${({pick:'choosing tokens',coin:'spin to start',deal:'dealing',play:`turn ${g.turn}/3`,preveal:'ready to reveal',reveal:g.results?'results':'revealing',over:'game over'})[g.phase]||g.phase}`;
  return {id:s.id,code:s.code,status:s.status,game:N.gameOf(s),where,created:s.created_at,updated:s.updated_at,hostPid:s.host||null,
   host:s.host?(s.members.find(m=>m.pid===s.host)||{name:names[s.host]||'Unknown'}).name:'Nobody',
   players:ps.map(m=>({pid:m.pid,name:m.name,colour:m.colour,credits:st?((st.players.find(x=>x.pid===m.pid)||{}).credits??null):null})),
   tables:tb.map(m=>({pid:m.pid,name:m.name})),pot:g?g.pot:null,canEndNight:!!(st&&st.screen!=='final')};
 }
 /* what a night added to each player's stats: nights, games, rounds and credits */
 function nightStats(n){
  const out={};
  if(N.gameOf(n)!=='kessel')return out;   /* Shift nights never counted towards the profile totals */
  (n.players||[]).forEach((p,i)=>{if(!p.pid)return;
   const d={nights:1,nights_won:n.winner===i?1:0,credits_net:p.net||0,games:p.played||0,games_won:p.wins||0,rounds:0,rounds_won:0};
   (n.games||[]).forEach(g=>(g.history||[]).forEach(r=>(r.rows||[]).forEach(x=>{if(x.i===i){d.rounds++;if(x.win)d.rounds_won++}})));
   const o=Object.assign({},d); if(n.kind==='tabletop')for(const k in d)o['tt_'+k]=d[k];
   out[p.pid]=o});
  return out;
 }
 async function bump(s,patch){
  const ok=await store.updateSession(s.id,s.version,Object.assign({},patch,{version:s.version+1}));
  if(!ok)fail('That game changed while you were looking. Refresh and try again.',409);
  if(store.broadcast)try{await store.broadcast(s.id,s.version+1)}catch(e){}
 }

 /* removes a night, and takes what it added off each player's stats (never below zero) */
 async function dropNight(n){
   const take=nightStats(n);
   for(const pid in take){const p=await store.getProfile(pid);if(!p)continue;const patch={};
    for(const k in take[pid])patch[k]=k.endsWith('credits_net')?Number(p[k]||0)-take[pid][k]:Math.max(0,Number(p[k]||0)-take[pid][k]);
    await store.updateProfile(pid,patch)}
   await store.deleteNight(n.id);
   /* what anyone earned that night stays; their totals are counted again without it */
   for(const pid of n.pids||[]){const p=await store.getProfile(pid);if(hasAch(p)&&p.achievements)await store.updateProfile(pid,{achievements:A.recount(p.achievements)})}
   /* the room or Table Top record it came from goes too, so nothing is left behind */
   if(n.kind==='online'&&store.deleteSession){const s=await store.getSession(n.ref);if(s&&s.status==='ended')await store.deleteSession(n.ref)}
   if(n.kind==='tabletop'&&store.deleteTabletop)await store.deleteTabletop(n.ref);
 }
 const BACKUP=['profiles','sessions','presence','nights','tabletop','tabletop_claims','site_settings','admin_log'];
 const ZERO={games:0,games_won:0,rounds:0,rounds_won:0,nights:0,nights_won:0,credits_net:0,tt_games:0,tt_games_won:0,tt_rounds:0,tt_rounds_won:0,tt_nights:0,tt_nights_won:0,tt_credits_net:0};

 const ops={
  async me(req,admin){return {email:admin.email||null}},

  /* ---------- server and usage ---------- */
  async overview(){
   const now=Date.now(), since=now-8*WEEK;
   const recent=await store.listSessions({since,limit:2000});
   const liveNow=(await store.listSessions({live:true,limit:500}));
   const weekStart=t=>{const d=new Date(t);d.setUTCHours(0,0,0,0);d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.getTime()};
   const thisWeek=weekStart(now), weeks=[];
   for(let k=7;k>=0;k--){const from=thisWeek-k*WEEK,to=from+WEEK;
    const ss=recent.filter(s=>{const t=Date.parse(s.created_at);return t>=from&&t<to&&s.state});
    const ids=new Set();ss.forEach(s=>s.members.forEach(m=>{if(m.role==='player')ids.add(m.pid)}));
    weeks.push({week:new Date(from).toISOString().slice(0,10),games:ss.length,players:ids.size,nights:ss.filter(s=>s.state&&s.state.screen==='final').length})}
   const last=recent.reduce((m,s)=>Math.max(m,Date.parse(s.updated_at)||0),0);
   const set=store.getSettings?await store.getSettings():{}, ka=(set.keepalive&&Date.parse(set.keepalive.at))||0, quiet=Math.max(last,ka);
   return {players:await store.countProfiles(),liveGames:liveNow.filter(s=>s.status==='playing').length,lobbies:liveNow.filter(s=>s.status==='lobby').length,
    weeks,lastActivity:last?new Date(last).toISOString():null,
    pause:{days:PAUSE_DAYS,daysLeft:quiet?Math.max(0,Math.round((quiet+PAUSE_DAYS*DAY-now)/DAY)):null,keepAlive:ka?new Date(ka).toISOString():null}};
  },
  async export(){
   const ps=await store.listProfiles({limit:5000}), seen=await store.lastSeenFor(ps.map(p=>p.id));
   return {rows:ps.map(p=>Object.assign({name:p.name,created:p.created_at||'',lastSeen:seen[p.id]?new Date(seen[p.id]).toISOString():''},stats(p)))};
  },

  /* ---------- player support ---------- */
  async players(req){
   const ps=await store.listProfiles({q:str(req.q,40),limit:200}), seen=await store.lastSeenFor(ps.map(p=>p.id));
   return {players:ps.map(p=>({id:p.id,name:p.name,colour:p.colour,avatar:p.avatar,setUp:isSetUp(p),created:p.created_at||null,lastSeen:seen[p.id]?new Date(seen[p.id]).toISOString():null,stats:stats(p),lion:lionOf(p)})),lionJoin:true};
  },
  async achievements(){   /* every player's, for the Achievements page */
   const ps=(await store.listProfiles({limit:5000})).filter(p=>p.kind!=='table'), on=!!A&&(!ps.length||ps.some(hasAch)), players=[], cr=on?await core.creator():null;
   if(on)for(let i=0;i<ps.length;i+=10)players.push(...await Promise.all(ps.slice(i,i+10).map(async p=>Object.assign({id:p.id,name:p.name,colour:p.colour},await achOf(p,cr)))));
   return {on,players,secrets:on?secrets():[],extras:on?secrets(true):[]};
  },
  async player(req){
   const p=await player(req.id), seen=await store.lastSeenFor([p.id]);
   const ss=await store.listSessions({member:p.id,limit:20});
   const nights=store.nightsFor&&N?await store.nightsFor(p.id,300):[];
   return {player:{id:p.id,name:p.name,colour:p.colour,avatar:p.avatar,created:p.created_at||null,lastSeen:seen[p.id]?new Date(seen[p.id]).toISOString():null,stats:stats(p),
    moveCodeOut:!!codeOut(p),code:codeOut(p),setUp:isSetUp(p),lion:lionOf(p)},lionTo:(await core.site()).access.redlion,lionJoin:true,games:ss.filter(s=>!(s.state&&s.state.screen==='final')).map(s=>summary(s,{})),
    achievements:hasAch(p)?Object.assign(await achOf(p),{secrets:secrets(),extras:secrets(true)}):undefined,nights:nights.slice(0,60).map(n=>N.summary(n,p.id)),insights:N.insights(nights,p.id),others:{shift:N.shiftInsights(nights,'shift',p.id),redlion:N.shiftInsights(nights,'redlion',p.id),spike:N.shiftInsights(nights,'spike',p.id)}};
  },
  async 'player.code'(req,admin){   /* a move code; for a player nobody has set up yet it is the invite code and lasts SETUP_DAYS */
   const p=await player(req.id), code=core.randStr(core.MOVE_ALPHA,8), setUp=isSetUp(p), minutes=setUp?60:SETUP_DAYS*24*60;
   const until=new Date(Date.now()+minutes*60000).toISOString();
   await store.updateProfile(p.id,{move_hash:await core.sha(code),move_expires:until,move_box:setUp?null:SHOW+code});
   await logIt(admin,setUp?'Issued a move code':'Issued an invite code',{player:p.name});
   return {code:code.slice(0,4)+'-'+code.slice(4),minutes,until,kind:setUp?'move':'handover'};
  },
  async 'player.codecancel'(req,admin){   /* the code stops working at once */
   const p=await player(req.id);
   await store.updateProfile(p.id,{move_hash:null,move_expires:null,move_box:null});
   await logIt(admin,'Cancelled a code',{player:p.name});
   return {ok:true};
  },
  async 'player.create'(req,admin){   /* a player for someone else, handed over later with a invite code */
   const name=core.cleanName(req.name); if(!name)fail('Enter a name.');
   const same=await store.findProfileByName(name); if(same)fail('That name is already taken. Try adding an initial, like “Sam R”.',409);
   const colour=E.COLOURS.includes(req.colour)?req.colour:E.COLOURS[0], avatar=E.AVATARS.includes(req.avatar)?req.avatar:null;
   const p=await store.insertProfile({name,colour,avatar,kind:'player',secret_hash:UNSET+core.newKey()}).catch(e=>{if(e&&e.code==='23505')fail('That name is already taken. Try adding an initial, like “Sam R”.',409);throw e});
   await logIt(admin,'Created a player',{player:name});
   return {id:p.id};
  },
  /* a device code: adds another device for this player; their other devices stay signed in (see profile.redeem) */
  async 'player.devicecode'(req,admin){
   const p=await player(req.id), code=core.randStr(core.MOVE_ALPHA,8);
   await store.updateProfile(p.id,{move_hash:await core.sha(code),move_expires:new Date(Date.now()+60*60000).toISOString(),move_box:'add'});
   await logIt(admin,'Issued a device code',{player:p.name});
   return {code:code.slice(0,4)+'-'+code.slice(4),minutes:60,kind:'device'};
  },
  async 'player.rename'(req,admin){
   const p=await player(req.id), name=core.cleanName(req.name); if(!name)fail('Enter a name.');
   const same=await store.findProfileByName(name); if(same&&same.id!==p.id)fail('That name is already taken. Try adding an initial, like “Sam R”.',409);
   await store.updateProfile(p.id,{name});
   await logIt(admin,'Renamed a player',{from:p.name,to:name});
   return {ok:true};
  },
  async 'player.access'(req,admin){   /* Red Lion Shift: on, off, or unlocks when they join. An admin page from before v0.4.38 sends only on or off */
   const p=await player(req.id), to=req.state===undefined?(req.on===true?'on':'off'):req.state;
   if(!Object.prototype.hasOwnProperty.call(LION,to))fail('Choose On, Unlocks When They Join or Off.');
   if(p.access===undefined)fail('Game access needs the newer database.',409);
   if(to!==lionState(p)){await (to==='join'?clearLion(p):setLion(p,to==='on','admin'));await logIt(admin,'Changed Red Lion Shift access',{player:p.name,to:LION[to]})}
   return {ok:true};
  },
  async 'player.reset'(req,admin){
   const p=await player(req.id);
   await store.updateProfile(p.id,{games:0,games_won:0,rounds:0,rounds_won:0,nights:0,nights_won:0,credits_net:0,tt_games:0,tt_games_won:0,tt_rounds:0,tt_rounds_won:0,tt_nights:0,tt_nights_won:0,tt_credits_net:0});
   await logIt(admin,'Reset a player’s stats',{player:p.name,before:stats(p)});
   return {ok:true};
  },
  async 'player.delete'(req,admin){
   const p=await player(req.id);
   if(await inLiveGame(p.id))fail(`${p.name} is in a game that is still open. End it first.`,409);
   await store.deleteProfile(p.id);
   await logIt(admin,'Deleted a player',{player:p.name,stats:stats(p)});
   return {ok:true};
  },
  async 'player.merge'(req,admin){
   const a=await player(req.from), b=await player(req.to);
   if(a.id===b.id)fail('Choose two different players.');
   if(await inLiveGame(a.id))fail(`${a.name} is in a game that is still open. End it first.`,409);
   const s=stats(a);
   await store.addStats(b.id,{games:s.games,games_won:s.gamesWon,rounds:s.rounds,rounds_won:s.roundsWon,nights:s.nights,nights_won:s.nightsWon,credits_net:s.creditsNet,
    tt_games:s.ttGames,tt_games_won:s.ttGamesWon,tt_rounds:s.ttRounds,tt_rounds_won:s.ttRoundsWon,tt_nights:s.ttNights,tt_nights_won:s.ttNightsWon,tt_credits_net:s.ttCreditsNet});
   if(hasAch(b)&&a.achievements)await store.updateProfile(b.id,{achievements:A.merge(b.achievements,a.achievements)});
   if(lionOf(a)&&!(lionOf(b)&&lionOf(b).on)&&(lionOf(a).on||!lionOf(b)))await store.updateProfile(b.id,{access:Object.assign({},b.access,{redlion:lionOf(a)})});   /* either one had it */
   await store.reassignHost(a.id,b.id);
   const ann=(await core.site()).announcement;   /* an announcement chosen for the old profile follows to the new one */
   if(ann.pids.includes(a.id))await store.setSetting('announcement',Object.assign({},ann,{pids:[...new Set(ann.pids.map(x=>x===a.id?b.id:x))]}));
   const cr=await core.creator();if(cr&&cr.pid===a.id)await store.setSetting('creator',Object.assign({},cr,{pid:b.id}));
   await store.deleteProfile(a.id);
   await logIt(admin,'Merged two players',{from:a.name,into:b.name,moved:s});
   return {ok:true};
  },

  /* removes a night, and takes what it added off each player's stats (never below zero) */
  async 'night.delete'(req,admin){
   const n=await store.getNight(str(req.id,60)); if(!n)fail('Night not found.',404);
   await dropNight(n);
   await logIt(admin,'Deleted a night',{date:n.ended_at,kind:n.kind,players:n.players.map(p=>p.name).join(', ')});
   return {ok:true};
  },
  /* every finished night, online and Table Top, newest first (Games, Finished Nights) */
  async nights(){
   const rows=store.recentNights&&N?await store.recentNights(100):[];
   return {nights:rows.map(n=>Object.assign(N.summary(n),{note:n.note||null}))};
  },
  /* one night from the Nights History, in full */
  async night(req){const n=await store.getNight(str(req.id,60));if(!n)fail('Night not found.',404);return {night:Object.assign({},n,{me:-1})}},

  /* ---------- backup and clearing test data ---------- */
  /* everything needed to rebuild the game server's data, as one JSON file (the admins list is left out) */
  async backup(req,admin){
   if(!store.dumpTable)fail('Backups need the newer server.',409);
   const tables={};
   for(const t of BACKUP)tables[t]=await store.dumpTable(t);
   await logIt(admin,'Downloaded a backup',{rows:Object.fromEntries(BACKUP.map(t=>[t,tables[t].length]))});
   return {app:'Table Top Sabacc',kind:'backup',version:1,at:new Date().toISOString(),tables};
  },
  /* clear: stats back to zero (the profile stays, so the phone and any widget keep working);
     remove: the profile is deleted; nights: also delete every Nights History night with any of them
     (taken off everyone's stats, as Delete Night does); rooms: also delete their finished online rooms */
  async cleanup(req,admin){
   const ids=x=>Array.isArray(x)?[...new Set(x.map(v=>str(v,60)))].slice(0,500):[];
   const clear=ids(req.clear), remove=ids(req.remove);
   if(!clear.length&&!remove.length)fail('Choose at least one player to clear or remove.');
   if(clear.some(i=>remove.includes(i)))fail('A player can be cleared or removed, not both.');
   const cp=[],rp=[];
   for(const i of clear)cp.push(await player(i));
   for(const i of remove)rp.push(await player(i));
   const all=cp.concat(rp), done={cleared:0,removed:0,nights:0,rooms:0,ended:0};
   /* live: first close every game still open that any of them is in (as Close Room does: no night is saved) */
   if(req.live){const seen=new Set();
    for(const p of all)for(const s0 of await store.listSessions({live:true,member:p.id,limit:50})){if(seen.has(s0.id))continue;seen.add(s0.id);
     const s=await store.getSession(s0.id);if(s&&live(s)){await bump(s,{status:'ended'});done.ended++}}}
   const busy=[];for(const p of all)if(await inLiveGame(p.id))busy.push(p.name);
   if(busy.length)fail(`${busy.join(', ')} ${busy.length===1?'is':'are'} in a game that is still open. Tick “Also end their open games”, or end it first.`,409);
   if(req.nights&&store.nightsFor){const seen=new Set();
    for(const p of all)for(const n of await store.nightsFor(p.id,1000)){if(seen.has(n.id))continue;seen.add(n.id);await dropNight(n);done.nights++}}
   if(req.rooms&&store.sessionsFor&&store.deleteSession){const seen=new Set();
    for(const p of all)for(const s of await store.sessionsFor(p.id)){if(seen.has(s.id)||s.status!=='ended')continue;seen.add(s.id);await store.deleteSession(s.id);done.rooms++}}
   for(const p of cp){await store.updateProfile(p.id,Object.assign({},ZERO,hasAch(p)?{achievements:A.cleared(Date.now(),p.achievements)}:{}));done.cleared++}
   for(const p of rp){await store.deleteProfile(p.id);done.removed++}
   await logIt(admin,'Cleared data',{cleared:cp.map(p=>p.name).join(', ')||null,removed:rp.map(p=>p.name).join(', ')||null,ended:done.ended,nights:done.nights,rooms:done.rooms});
   return done;
  },


  /* ---------- game control ---------- */
  async games(req){
   const ss=await store.listSessions({live:req.which!=='recent',since:req.which==='recent'?Date.now()-35*DAY:null,limit:100});
   const now=Date.now(), out=[];
   for(const s of ss){const pres=await store.presence(s.id);const x=summary(s,{});
    x.players.forEach(m=>{m.online=now-(pres[m.pid]||0)<core.ONLINE_MS});x.tables.forEach(m=>{m.online=now-(pres[m.pid]||0)<core.ONLINE_MS});out.push(x)}
   return {games:out,canDelete:!!store.deleteEnded};
  },
  async 'game.end'(req,admin){
   const s=await session(req.id); if(!live(s))return {ok:true};
   await bump(s,{status:'ended'});
   await logIt(admin,'Ended a game',{code:s.code});
   return {ok:true};
  },
  /* deletes game rooms that have ended (v0.4.43). Stats, achievements and the Nights History are kept elsewhere, so none of them change.
     A room that is open, or was opened again meanwhile, is never touched: the database itself checks it has ended */
  async 'game.delete'(req,admin){
   if(!store.deleteEnded)fail('Deleting games needs the newer server.',409);
   const ids=[...new Set((Array.isArray(req.ids)?req.ids:[]).map(x=>str(x,60)))];
   if(!ids.length)fail('Choose at least one ended game to delete.');
   if(ids.length>200)fail('Choose up to 200 games at a time.');
   const gone=await store.deleteEnded(ids);
   if(gone.length)await logIt(admin,gone.length===1?'Deleted an ended game':'Deleted ended games',{games:gone.length,codes:gone.map(s=>s.code).join(', ')});
   return {deleted:gone.length,kept:ids.length-gone.length};
  },
  /* ends a night left open and adds it to the Nights History, as the host's End Night would */
  /* restore from a backup file. mode 'missing' (Bring Back Missing): adds back players, rooms, Table Top records
     and nights that are gone, and stats that were cleared to zero; nothing already there is changed.
     mode 'all' (Restore Everything): the server is made to match the backup exactly (newer data is lost).
     dry: work out what would change and change nothing. Never while a game is open. */
  async restore(req,admin){
   if(!store.upsertRows||!store.deleteRows||!store.dumpTable)fail('Restore needs the newer server.',409);
   const b=req.backup, T=b&&b.tables;
   if(!b||b.app!=='Table Top Sabacc'||b.kind!=='backup'||!T||typeof T!=='object')fail('That file isn’t a Table Top Sabacc backup.');
   const rows=t=>(Array.isArray(T[t])?T[t]:[]).filter(r=>r&&typeof r==='object');
   const okId=r=>typeof r.id==='string'&&/^[0-9a-f-]{36}$/.test(r.id);
   const B={profiles:rows('profiles').filter(okId),nights:rows('nights').filter(okId),sessions:rows('sessions').filter(okId),tabletop:rows('tabletop').filter(okId),
    claims:rows('tabletop_claims').filter(r=>typeof r.hash==='string'),settings:rows('site_settings').filter(r=>typeof r.key==='string'&&r.key!=='keepalive')};
   const mode=req.mode==='all'?'all':'missing', dry=req.dry!==false;
   if((await store.listSessions({live:true,limit:5})).length)fail('A game or lobby is still open. Close it first (Games, Close Room), then restore.',409);
   const cur={profiles:await store.dumpTable('profiles'),nights:await store.dumpTable('nights'),sessions:await store.dumpTable('sessions'),tabletop:await store.dumpTable('tabletop')};
   const ids=a=>new Set(a.map(r=>r.id)), has={profiles:ids(cur.profiles),nights:ids(cur.nights),sessions:ids(cur.sessions),tabletop:ids(cur.tabletop)};
   const refs=new Set(cur.nights.map(n=>n.ref));
   const pName=new Map(cur.profiles.filter(p=>p.kind!=='table').map(p=>[String(p.name).toLowerCase(),p.id]));
   const STATS=Object.keys(ZERO), zero=p=>STATS.every(k=>!Number(p[k]||0)), out={mode,dry,at:b.at||null,players:{add:[],stats:[],update:0,remove:[]},nights:{add:0,remove:0},rooms:{add:0,remove:0},tabletop:{add:0,remove:0},skipped:[],settings:false};
   const ended=s=>Object.assign({},s,{status:'ended'});
   if(mode==='missing'){
    const curById=new Map(cur.profiles.map(p=>[p.id,p]));
    const addP=[],statsP=[];
    for(const p of B.profiles){const c=curById.get(p.id);
     if(!c){const other=p.kind!=='table'&&pName.get(String(p.name).toLowerCase());if(other&&other!==p.id){out.skipped.push(`${p.name}: that name is now used by another player`);continue}
      addP.push(p);if(p.kind!=='table')out.players.add.push(p.name)}
     else if(c.kind!=='table'&&zero(c)&&!zero(p)){statsP.push(p);out.players.stats.push(p.name)}}
    const present=new Set([...has.profiles,...addP.map(p=>p.id)]), fresh=new Set(addP.map(p=>p.id).concat(statsP.map(p=>p.id)));
    const addN=B.nights.filter(n=>!has.nights.has(n.id)&&!refs.has(n.ref));
    const addS=B.sessions.filter(s=>!has.sessions.has(s.id)).map(s=>Object.assign(ended(s),{host:s.host&&present.has(s.host)?s.host:null}));
    const addT=B.tabletop.filter(t=>!has.tabletop.has(t.id)&&present.has(t.owner));
    out.nights.add=addN.length;out.rooms.add=addS.length;out.tabletop.add=addT.length;
    /* achievements that were cleared, for a player who had some in the backup */
    const some=p=>!!A&&A.hasSome(p.achievements), achP=B.profiles.filter(p=>{const c=curById.get(p.id);return c&&hasAch(c)&&some(p)&&!some(c)});
    achP.forEach(p=>{if(!out.players.stats.includes(p.name))out.players.stats.push(p.name)});
    if(!dry){
     for(const p of achP)await store.updateProfile(p.id,{achievements:p.achievements});
     for(const p of addP)try{await store.upsertRows('profiles',[p])}catch(e){out.skipped.push(`${p.name}: ${e&&e.message||'could not be added'}`)}
     for(const p of statsP){const patch={};STATS.forEach(k=>patch[k]=p[k]||0);await store.updateProfile(p.id,patch)}
     if(addS.length)await store.upsertRows('sessions',addS);
     if(addT.length)await store.upsertRows('tabletop',addT);
     /* a night brought back also adds its stats back to players whose stats weren't restored from the file */
     for(const n of addN){await store.upsertRows('nights',[n]);const give=nightStats(n);
      for(const pid in give)if(has.profiles.has(pid)&&!fresh.has(pid))await store.addStats(pid,give[pid]);
      for(const pid of n.pids||[]){const p=curById.get(pid);if(p&&hasAch(p)&&p.achievements&&!fresh.has(pid)&&!achP.some(x=>x.id===pid))await store.updateProfile(pid,{achievements:A.recount(p.achievements)})}}
    }
   }else{
    const keep=t=>new Set(B[t].map(r=>r.id));
    const gone=(t,k)=>cur[t].filter(r=>!k.has(r.id)).map(r=>r.id);
    const kp=keep('profiles'),kn=keep('nights'),ks=keep('sessions'),kt=keep('tabletop');
    const rmS=gone('sessions',ks),rmN=gone('nights',kn),rmT=gone('tabletop',kt),rmP=cur.profiles.filter(p=>!kp.has(p.id));
    out.players.remove=rmP.filter(p=>p.kind!=='table').map(p=>p.name);
    out.players.add=B.profiles.filter(p=>!has.profiles.has(p.id)&&p.kind!=='table').map(p=>p.name);
    out.players.update=B.profiles.filter(p=>has.profiles.has(p.id)).length;
    out.nights.add=B.nights.filter(n=>!has.nights.has(n.id)).length;out.nights.remove=rmN.length;
    out.rooms.add=B.sessions.filter(s=>!has.sessions.has(s.id)).length;out.rooms.remove=rmS.length;
    out.tabletop.add=B.tabletop.filter(t=>!has.tabletop.has(t.id)).length;out.tabletop.remove=rmT.length;out.settings=B.settings.length>0;
    if(!dry){
     await store.deleteRows('sessions',rmS);await store.deleteRows('nights',rmN);await store.deleteRows('tabletop',rmT);
     await store.deleteRows('profiles',rmP.map(p=>p.id));
     const curP=cur.profiles, col=cur.profiles.some(hasAch);   /* a backup from before achievements: they are worked out again from the nights it holds */
     await store.upsertRows('profiles',B.profiles.map(p=>{const q=Object.assign({},p);if(col)q.achievements=p.achievements||null;else delete q.achievements;
      if(!curP.some(c=>c.access!==undefined))delete q.access;else if(p.access===undefined)q.access=(curP.find(c=>c.id===p.id)||{}).access||null;   /* a backup from before game access: what each player has now is kept */
      return q}));
     await store.upsertRows('sessions',B.sessions.map(ended));
     await store.upsertRows('tabletop',B.tabletop.filter(t=>kp.has(t.owner)));
     if(store.dumpTable){const cc=(await store.dumpTable('tabletop_claims')).map(c=>c.hash);await store.deleteRows('tabletop_claims',cc,'hash')}
     if(B.claims.length)await store.upsertRows('tabletop_claims',B.claims,'hash');
     await store.upsertRows('nights',B.nights);
     for(const x of B.settings)await store.setSetting(x.key,x.value);
    }
   }
   if(!dry)await logIt(admin,mode==='all'?'Restored everything from a backup':'Brought back missing data from a backup',
    {backup:b.at||null,players:out.players.add.length,stats:out.players.stats.length,removed:out.players.remove.length,nights:out.nights.add,skipped:out.skipped.length});
   return out;
  },
  async 'game.endnight'(req,admin){
   const s=await session(req.id);
   await core.endNight(s.id);
   await logIt(admin,'Ended a night',{code:s.code});
   return {ok:true};
  },
  async 'game.host'(req,admin){
   const s=await session(req.id), m=s.members.find(x=>x.pid===req.to);
   if(!m)fail('That person is not in this game.');
   await bump(s,{host:m.pid});
   await logIt(admin,'Changed a game’s host',{code:s.code,host:m.name});
   return {ok:true};
  },
  async 'game.remove'(req,admin){
   const s=await session(req.id), m=s.members.find(x=>x.pid===req.pid);
   if(!m)fail('That person is not in this game.');
   if(s.status!=='lobby'&&m.role==='player')fail('Players can’t be removed once the game has started. The host or Table Screen can play for them, or you can end the game.',409);
   const members=s.members.filter(x=>x.pid!==m.pid);
   const host=s.host===m.pid?((members.find(x=>x.role==='player')||members[0]||{}).pid||null):s.host;
   await bump(s,{members,host});
   await logIt(admin,'Removed someone from a game',{code:s.code,name:m.name});
   return {ok:true};
  },

  /* ---------- site settings ---------- */
  async settings(){return core.site()},
  async 'settings.save'(req,admin){
   const a=req.announcement||{}, o=req.online||{};
   const day=x=>/^\d{4}-\d{2}-\d{2}$/.test(String(x||''))?String(x):'';
   const ann={on:!!a.on,title:str(a.title,60).trim(),date:day(a.date),notes:str(a.notes,300).replace(/\r/g,'').trim(),location:str(a.location,80).trim(),map:str(a.map,500).trim(),from:day(a.from),until:day(a.until)};
   if(a.title==null&&a.text!=null)ann.title=str(a.text,60).trim();   /* an older admin page */
   /* who sees it: everyone, players with a profile, or chosen players. An older admin page doesn't send this, so what is saved is kept. */
   const was=(await core.site()).announcement;
   if(a.to==null){ann.to=was.to;ann.pids=was.pids}
   else{
    if(!['all','players','selected'].includes(a.to))fail('Choose who the announcement is for.');
    ann.to=a.to;ann.pids=[];
    if(a.to==='selected'){
     for(const id of new Set((Array.isArray(a.pids)?a.pids:[]).slice(0,200).map(x=>str(x,60)))){const p=await store.getProfile(id);if(p&&p.kind!=='table')ann.pids.push(p.id)}
     if(ann.on&&!ann.pids.length)fail('Choose at least one player to show the announcement to.');
    }
   }
   /* a map link is optional, and only Apple Maps or Google Maps addresses are kept */
   if(ann.map){let u=null;try{u=new URL(ann.map)}catch(e){}
    const okHost=u&&u.protocol==='https:'&&(/^maps\.apple(\.com)?$/i.test(u.hostname)||/^(maps\.|www\.)?google\.[a-z.]+$/i.test(u.hostname)&&(u.hostname.startsWith('maps.')||u.pathname.startsWith('/maps'))||/^maps\.app\.goo\.gl$/i.test(u.hostname)||(/^goo\.gl$/i.test(u.hostname)&&u.pathname.startsWith('/maps')));
    if(!okHost)fail('The map link should be an Apple Maps or Google Maps link starting with https://.');ann.map=u.toString()}
   if(ann.from&&ann.until&&ann.until<ann.from)fail('Show Until must be on or after Show From.');
   /* text: one line for pages from before v0.2.79, which show only this */
   const longDay=d=>{const x=new Date(d+'T12:00:00Z'),f=o=>x.toLocaleDateString('en-GB',Object.assign({timeZone:'UTC'},o));return f({weekday:'long'})+' '+f({day:'numeric',month:'long',year:'numeric'})};   /* Tuesday 5 January 2027 */
   ann.text=str([ann.title,ann.date?longDay(ann.date):''].filter(Boolean).join(': ')||ann.notes,240);
   const cur=await core.site(),rule=cur.play,keep=k=>req.play&&k in req.play?!!req.play[k]:rule[k];   /* an older admin page leaves the betting rules it doesn't know as they are */
   const next={announcement:ann,online:{on:o.on!==false,message:str(o.message,240).trim()},defaults:core.cleanSettings(req.defaults||{}),gameDefaults:core.gameDefaults(Object.assign({},cur.gameDefaults,req.gameDefaults)),play:{proxyDraw:!!(req.play&&req.play.proxyDraw),shiftRaise:keep('shiftRaise'),lionRaise:keep('lionRaise'),spikeRaise:keep('spikeRaise')}};
   if(next.announcement.on&&!next.announcement.title&&!next.announcement.notes)fail('Give the announcement a title, or switch it off.');
   /* who can see Red Lion Shift, and only the players whose tick was changed, so someone let in meanwhile keeps it */
   const x=req.access;let ticks=[];
   if(x){
    if(!['all','selected'].includes(x.redlion))fail('Choose who can see Red Lion Shift.');
    next.access={redlion:x.redlion};
    for(const id of Object.keys(x.set||{}).slice(0,500)){const p=await store.getProfile(str(id,60));if(p&&p.kind!=='table'&&p.access!==undefined)ticks.push([p,x.set[id]===true])}
   }
   for(const k in next)await store.setSetting(k,next[k]);
   for(const [p,on] of ticks){if(on)await setLion(p,true,'admin');else if(lionState(p)==='on')await clearLion(p)}   /* unticked: it unlocks when they join. Only a player's own page sets Off */
   if(x&&x.redlion==='selected'&&cur.access.redlion==='all'&&store.recentNights){   /* whoever has already played it keeps it */
    const ids=new Set((await store.recentNights(1000)).filter(n=>N.gameOf(n)==='redlion').flatMap(n=>n.pids||[]));
    for(const id of ids){const p=await store.getProfile(id);if(p&&p.kind!=='table'&&p.access!==undefined&&!lionOf(p))await setLion(p,true,'played')}
   }
   await logIt(admin,'Changed site settings',Object.assign({},next,ticks.length?{redLionShift:ticks.map(([p,on])=>`${p.name}: ${on?LION.on:LION.join}`).join(', ')}:{}));
   return core.site();
  },
  async log(){return {entries:await store.listLog(150)}}
 };

 async function handle(req,admin){
  try{
   if(!admin)fail('Not signed in.',401);
   const fn=ops[req&&req.op]; if(!fn)fail('Unknown request.',404);
   return {status:200,body:await fn(req,admin)};
  }catch(e){
   if(e instanceof AdminError||(e&&e.constructor&&e.constructor.name==='GameError'))return {status:e.status,body:{error:e.message}};   /* GameError: from the server core */
   console.error(e);
   return {status:500,body:{error:'Something went wrong on the server.'}};
  }
 }
 return {handle};
}

const api={createAdmin};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.SabaccAdmin=api;
})(typeof globalThis!=='undefined'?globalThis:this);
