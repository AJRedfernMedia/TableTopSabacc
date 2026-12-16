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
const DAY=86400000, WEEK=7*DAY, PAUSE_DAYS=7;

function createAdmin(store,E,core){
 const N=root.SabaccNights||(typeof require==='function'?require('./nights.js'):null);   /* the Nights History */
 class AdminError extends Error{constructor(m,status=400){super(m);this.status=status}}
 const fail=(m,s)=>{throw new AdminError(m,s)};
 const str=(x,n=200)=>String(x==null?'':x).slice(0,n);
 const stats=p=>({games:p.games,gamesWon:p.games_won,rounds:p.rounds,roundsWon:p.rounds_won,nights:p.nights,nightsWon:p.nights_won,creditsNet:Number(p.credits_net),
  ttGames:p.tt_games||0,ttGamesWon:p.tt_games_won||0,ttRounds:p.tt_rounds||0,ttRoundsWon:p.tt_rounds_won||0,ttNights:p.tt_nights||0,ttNightsWon:p.tt_nights_won||0,ttCreditsNet:Number(p.tt_credits_net||0)});
 const live=s=>s.status!=='ended';
 const logIt=(admin,action,detail)=>store.insertLog({admin:admin.email||'admin',action,detail:detail||null});
 async function player(id){const p=await store.getProfile(str(id,60));if(!p||p.kind==='table')fail('Player not found.',404);return p}
 async function session(id){const s=await store.getSession(str(id,60));if(!s)fail('Game not found.',404);return s}
 async function inLiveGame(pid){return (await store.listSessions({live:true,member:pid,limit:5})).length>0}
 function summary(s,names){
  const st=s.state,g=st&&st.game;
  const ps=s.members.filter(m=>m.role==='player'),tb=s.members.filter(m=>m.role==='table');
  let where=s.status==='lobby'?'In the lobby':s.status==='ended'?'Ended':'Playing';
  if(st&&st.screen==='final')where='Night over';
  else if(g)where=`Game ${g.no} · Round ${g.round} · ${({pick:'choosing tokens',coin:'spin to start',deal:'dealing',play:`turn ${g.turn}/3`,preveal:'ready to reveal',reveal:g.results?'results':'revealing',over:'game over'})[g.phase]||g.phase}`;
  return {id:s.id,code:s.code,status:s.status,where,created:s.created_at,updated:s.updated_at,hostPid:s.host||null,
   host:s.host?(s.members.find(m=>m.pid===s.host)||{name:names[s.host]||'Unknown'}).name:'Nobody',
   players:ps.map(m=>({pid:m.pid,name:m.name,colour:m.colour,credits:st?((st.players.find(x=>x.pid===m.pid)||{}).credits??null):null})),
   tables:tb.map(m=>({pid:m.pid,name:m.name})),pot:g?g.pot:null,canEndNight:!!(st&&st.screen!=='final')};
 }
 /* what a night added to each player's stats: nights, games, rounds and credits */
 function nightStats(n){
  const out={};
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
   return {players:ps.map(p=>({id:p.id,name:p.name,colour:p.colour,avatar:p.avatar,created:p.created_at||null,lastSeen:seen[p.id]?new Date(seen[p.id]).toISOString():null,stats:stats(p)}))};
  },
  async player(req){
   const p=await player(req.id), seen=await store.lastSeenFor([p.id]);
   const ss=await store.listSessions({member:p.id,limit:20});
   const nights=store.nightsFor&&N?await store.nightsFor(p.id,300):[];
   return {player:{id:p.id,name:p.name,colour:p.colour,avatar:p.avatar,created:p.created_at||null,lastSeen:seen[p.id]?new Date(seen[p.id]).toISOString():null,stats:stats(p),
    moveCodeOut:!!(p.move_expires&&Date.parse(p.move_expires)>Date.now())},games:ss.filter(s=>!(s.state&&s.state.screen==='final')).map(s=>summary(s,{})),
    nights:nights.slice(0,60).map(n=>N.summary(n,p.id)),insights:N.insights(nights,p.id)};
  },
  async 'player.code'(req,admin){
   const p=await player(req.id), code=core.randStr(core.MOVE_ALPHA,8);
   await store.updateProfile(p.id,{move_hash:await core.sha(code),move_expires:new Date(Date.now()+60*60000).toISOString()});
   await logIt(admin,'Issued a move code',{player:p.name});
   return {code:code.slice(0,4)+'-'+code.slice(4),minutes:60};
  },
  async 'player.rename'(req,admin){
   const p=await player(req.id), name=core.cleanName(req.name); if(!name)fail('Enter a name.');
   const same=await store.findProfileByName(name); if(same&&same.id!==p.id)fail('That name is already taken. Try adding an initial, like “Sam R”.',409);
   await store.updateProfile(p.id,{name});
   await logIt(admin,'Renamed a player',{from:p.name,to:name});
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
   await store.reassignHost(a.id,b.id);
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
   for(const p of cp){await store.updateProfile(p.id,ZERO);done.cleared++}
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
   return {games:out};
  },
  async 'game.end'(req,admin){
   const s=await session(req.id); if(!live(s))return {ok:true};
   await bump(s,{status:'ended'});
   await logIt(admin,'Ended a game',{code:s.code});
   return {ok:true};
  },
  /* ends a night left open and adds it to the Nights History, as the host's End Night would */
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
   const next={announcement:{on:!!a.on,text:str(a.text,240).trim()},online:{on:o.on!==false,message:str(o.message,240).trim()},defaults:core.cleanSettings(req.defaults||{}),play:{proxyDraw:!!(req.play&&req.play.proxyDraw)}};
   if(next.announcement.on&&!next.announcement.text)fail('Write the announcement first, or switch it off.');
   for(const k in next)await store.setSetting(k,next[k]);
   await logIt(admin,'Changed site settings',next);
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
