/* Checks the server side of Table Top linking against the in-memory store:
   link and confirm, replaying a night, stats counted once, remembered-player
   requests, a new night carrying the links over, and claiming a guest seat.
   Run: node tests/tabletop_core.js   (prints ERRORS [] when everything passes) */
const E=require('../src/engine.js');
const {createCore,memoryStore}=require('../server/core.js');
const {createAdmin}=require('../server/admin.js');
const store=memoryStore(), core=createCore(store,E), admin=createAdmin(store,E,core), boss={email:'test'};
const adm=(op,b)=>admin.handle(Object.assign({op},b||{}),boss);
const ERRORS=[], ok=(name,cond,extra)=>{console.log((cond?'PASS ':'FAIL ')+name+(extra!=null?' '+JSON.stringify(extra):''));if(!cond)ERRORS.push(name)};
async function call(op,body,who){const r=await core.handle(Object.assign({},body,{op},who?{pid:who.pid,key:who.key}:{}));return r}
async function mk(name){const r=await call('profile.save',{name,colour:E.COLOURS[0]});return {pid:r.body.pid,key:r.body.key}}
async function stats(who){return (await call('profile.get',{},who)).body.profile.stats}

/* plays a whole night on one "phone", logging each move the way the page does */
function playNight(players,games=1){
 const log=[];let s=null;
 const go=a=>{const b=E.withRandom(s,a),n=E.reduce(s,b);if(n===s)return false;log.push(b);s=n;return true};
 go({type:'START',players,version:E.VERSION,settings:{startCredits:1000,buyIn:100,chips:4,tokens:2}});
 let played=0, guard=0;
 while(guard++<5000){
  const g=s.game; if(s.screen==='final')break;
  if(g.phase==='pick'){g.ps.forEach((q,i)=>{if(!q.ready&&!q.out){go({type:'DEAL',seat:i});go({type:'READY',seat:i})}});continue}
  if(g.phase==='coin'){g.coin==null?go({type:'FLIP'}):go({type:'COIN_OK'});continue}
  if(g.phase==='deal'){go({type:'DEALT'});continue}
  if(g.phase==='play'){const i=E.activeOf(g);if(!go({type:'DRAW',seat:i}))go({type:'STAND',seat:i});continue}
  if(g.phase==='preveal'){go({type:'REVEAL'});continue}
  if(g.phase==='reveal'){
   if(g.results){go({type:'NEXT'});continue}
   g.order.forEach(i=>{const h=s.game.ps[i].hand;if(!h||h.locked)return;go({type:'HAND',seat:i,fam:'sand',card:1+((i+guard)%6)});go({type:'HAND',seat:i,fam:'blood',card:1+((i*3+guard)%6)});go({type:'LOCK',seat:i})});continue}
  if(g.phase==='over'){played++;if(played>=games||!go({type:'NEW_GAME'}))go({type:'END_NIGHT'});continue}
  break;
 }
 return {log,s};
}

(async()=>{
 const aj=await mk('AJ'), sam=await mk('Sam'), jo=await mk('Jo');
 // the phone (AJ's) opens a night and asks for Player 2
 const o=await call('tt.open',{},aj); ok('open',o.status===200&&o.body.gid,o.body);
 const gid=o.body.gid;
 const l=await call('tt.link',{gid,seat:1},aj); ok('link code',l.status===200&&/^[S1-6I]{6}$/.test(l.body.link.code),l.body);
 const code=l.body.link.code;
 ok('join keypad recognises a link code',(await call('session.join',{code},sam)).body.link?.from==='AJ');
 ok('AJ cannot be Player 2 too',(await call('link.confirm',{code},aj)).status===409);
 const c=await call('link.confirm',{code},sam); ok('Sam confirms',c.status===200&&c.body.seat===1,c.body);
 const stt=await call('tt.status',{gid},aj); ok('seat shows Sam',stt.body.seats[1]&&stt.body.seats[1].name==='Sam'&&!stt.body.link);
 ok('code used up',(await call('link.confirm',{code},jo)).status===404);
 ok('other phones cannot read the night',(await call('tt.status',{gid},jo)).status===403);
 // a night: AJ (this phone's profile) against Sam
 const night=playNight([{name:'AJ',pid:aj.pid,colour:E.COLOURS[0]},{name:'Sam',pid:sam.pid,colour:E.COLOURS[1]}],2);
 ok('night finished',night.s.screen==='final',night.log.length);
 const half=night.log.slice(0,Math.floor(night.log.length/2));
 let r=await call('tt.result',{gid,actions:half},aj); ok('half the night counts',r.status===200,r.body);
 r=await call('tt.result',{gid,actions:night.log},aj); ok('whole night counts',r.status===200,r.body);
 r=await call('tt.result',{gid,actions:night.log},aj); ok('sending again changes nothing',r.status===200);
 const sa=await stats(aj), ss=await stats(sam);
 const games=night.s.night.games.length;
 ok('AJ games counted once',sa.games===games&&sa.tableTop.games===games&&sa.nights===1,sa);
 ok('Sam games counted once',ss.games===games&&ss.tableTop.nights===1,ss);
 ok('credits match',sa.creditsNet===night.s.players[0].credits-1000&&ss.creditsNet===night.s.players[1].credits-1000);
 // tampering: a profile nobody linked
 const fake=JSON.parse(JSON.stringify(night.log)); fake[0].players[1].pid=jo.pid;
 ok('unlinked profile refused',(await call('tt.result',{gid,actions:fake},aj)).status===409);
 const bad=night.log.slice(); bad.splice(5,0,{type:'NEXT'});
 ok('impossible move refused',(await call('tt.result',{gid,actions:bad},aj)).status===422);
 ok('linking after the start refused',(await call('tt.link',{gid,seat:1},aj)).status===409);
 // new night on the same phone: links carry over
 const o2=await call('tt.open',{from:gid},aj); ok('new night keeps Sam',o2.body.seats[1]&&o2.body.seats[1].pid===sam.pid,o2.body.seats);
 // remembered player: a request sent straight to Jo
 const o3=await call('tt.open',{},aj), gid3=o3.body.gid;
 const l3=await call('tt.link',{gid:gid3,seat:1,target:jo.pid},aj);
 ok('Jo was nudged',store._notes.includes(jo.pid));
 const pend=await call('link.pending',{},jo); ok('Jo sees the request',pend.body.links.length===1&&pend.body.links[0].from==='AJ',pend.body);
 ok('Sam sees nothing',(await call('link.pending',{},sam)).body.links.length===0);
 ok('Sam cannot decline it',(await call('link.decline',{code:l3.body.link.code},sam)).status===403);
 ok('Jo declines',(await call('link.decline',{code:l3.body.link.code},jo)).status===200&&(await call('link.pending',{},jo)).body.links.length===0);
 // guest night, then Jo claims Player 2
 const before=await stats(aj);
 const o4=await call('tt.open',{},aj), gid4=o4.body.gid;
 const n4=playNight([{name:'AJ',pid:aj.pid},{name:'Guest'}],1);
 ok('guest night sent',(await call('tt.result',{gid:gid4,actions:n4.log},aj)).status===200);
 ok('AJ counted',(await stats(aj)).nights===before.nights+1);
 ok('AJ cannot claim his own seat',(await call('tt.claim',{gid:gid4,seat:0},aj)).status===409);
 const cl=await call('tt.claim',{gid:gid4,seat:1},aj); ok('claim code',cl.status===200&&cl.body.code.length===8,cl.body);
 const cv=await call('claim.view',{code:cl.body.code},jo); ok('claim shows the night',cv.body.claim&&cv.body.claim.name==='Guest'&&cv.body.claim.from==='AJ',cv.body);
 ok('AJ cannot claim it',(await call('claim.confirm',{code:cl.body.code},aj)).status===409);
 const cc=await call('claim.confirm',{code:cl.body.code},jo); ok('Jo claims',cc.status===200,cc.body);
 const sj=await stats(jo); ok('Jo has the night',sj.nights===1&&sj.tableTop.games===n4.s.night.games.length&&sj.creditsNet===n4.s.players[1].credits-1000,sj);
 ok('claim works once',(await call('claim.confirm',{code:cl.body.code},sam)).status===404);
 // Nights History
 const ns=await call('nights.list',{},sam); ok('Sam has his night in his history',ns.body.nights.length===1,ns.body.nights.length);
 const one=ns.body.nights[0]; ok('summary has players and place',one.players.length===2&&one.place>=1&&one.kind==='tabletop');
 const det=await call('nights.get',{id:one.id},sam); const g1=det.body.night&&det.body.night.games[0];
 ok('night has games with rounds and hands',!!g1&&g1.history.length>=1&&g1.history[0].rows.length===2&&'tokens' in g1.history[0],g1&&Object.keys(g1));
 ok('other players cannot open it',(await call('nights.get',{id:one.id},jo)).status===404);
 const jn=await call('nights.list',{},jo); ok('claimed guest night shows for Jo',jn.body.nights.length===1&&jn.body.nights[0].me===1,jn.body.nights.map(n=>n.me));
 ok('insights add up',ns.body.insights.nights===1&&ns.body.insights.handsRevealed>0,ns.body.insights);
 // an online night is kept too
 const cr=await call('session.create',{settings:{startCredits:1000,buyIn:100,chips:3,tokens:2}},aj); const sid=cr.body.session.id;
 await call('session.join',{code:cr.body.session.code},sam); await call('lobby.start',{sid},aj);
 const who=[aj,sam]; let v=(await call('session.view',{sid},aj)).body, guard=0;
 const act=async(w,a)=>{const r=await call('game.act',{sid,action:a},w);if(r.status===200)v=r.body;return r.status===200};
 while(guard++<800){const st=v.state, g=st.game; if(st.screen==='final')break;
  if(g.phase==='pick'){for(const i of [0,1])if(!g.ps[i].ready){await act(who[i],{type:'DEAL',seat:i});await act(who[i],{type:'READY',seat:i})}continue}
  if(g.phase==='coin'){await act(aj,{type:g.coin==null?'FLIP':'COIN_OK'});continue}
  if(g.phase==='deal'){await act(aj,{type:'DEALT'});continue}
  if(g.phase==='play'){const i=E.activeOf(g);if(!await act(who[i],{type:'DRAW',seat:i}))await act(who[i],{type:'STAND',seat:i});continue}
  if(g.phase==='preveal'){await act(aj,{type:'REVEAL'});continue}
  if(g.phase==='reveal'){if(g.results){await act(aj,{type:'NEXT'});continue}
   for(const i of g.order){await act(who[i],{type:'HAND',seat:i,fam:'sand',card:1+(i+guard)%6});await act(who[i],{type:'HAND',seat:i,fam:'blood',card:1+(i*3+guard)%6});await act(who[i],{type:'LOCK',seat:i})}continue}
  if(g.phase==='over'){await act(aj,{type:'END_NIGHT'});continue}}
 const on=await call('nights.list',{},sam); ok('online night kept',on.body.nights.length===2&&on.body.nights.some(n=>n.kind==='online'),on.body.nights.map(n=>n.kind));
 // admin: end a night left open, then delete it
 const cr2=await call('session.create',{settings:{startCredits:1000,buyIn:100,chips:3,tokens:2}},aj); const sid2=cr2.body.session.id;
 await call('session.join',{code:cr2.body.session.code},sam); await call('lobby.start',{sid:sid2},aj);
 const nBefore=(await stats(sam)).nights;
 const rooms=(await adm('player',{id:sam.pid})).body.games; ok('open room listed for Sam',rooms.some(r=>r.id===sid2&&r.canEndNight),rooms.map(r=>r.code));
 ok('room without a game cannot be ended',(await adm('game.endnight',{id:(await call('session.create',{},jo)).body.session.id})).status===409);
 const en=await adm('game.endnight',{id:sid2}); ok('admin ends the night',en.status===200,en.body);
 ok('the night counts for Sam',(await stats(sam)).nights===nBefore+1);
 const after=(await adm('player',{id:sam.pid})).body; const kept=after.nights.find(n=>n.kind==='online'&&n.games===0);
 ok('ended room leaves the rooms list and joins the history',!after.games.some(r=>r.id===sid2)&&!!kept);
 ok('deleting the night removes the room too',(await adm('night.delete',{id:kept.id})).status===200&&!(await store.getSession(sid2))&&(await stats(sam)).nights===nBefore);
 const pg=await core.handle({op:'ping'}); ok('keep-alive ping',pg.status===200&&!!(await store.getSettings()).keepalive);
 // stats.get: read-only, by profile id, no key, nothing secret
 {const check=(await core.sha('stats:'+await core.sha(aj.key))).slice(0,16);
  ok('stats.get needs the check code',(await core.handle({op:'stats.get',pid:aj.pid})).status===404&&(await core.handle({op:'stats.get',pid:aj.pid,check:'0000000000000000'})).status===404);
  const g=await core.handle({op:'stats.get',pid:aj.pid,check}), b=g.body;
  ok('stats.get reads stats without a key',g.status===200&&b.name==='AJ'&&JSON.stringify(b.stats)===JSON.stringify(await stats(aj)),b);
  ok('stats.get gives no key or hash',!JSON.stringify(b).includes(aj.key)&&!('secret_hash' in b)&&!('pid' in b));
  ok('stats.get unknown player',(await core.handle({op:'stats.get',pid:'nope'})).status===404);}
 // v0.2.20: too many wrong codes
 {const tryJoin=(who,ip,code)=>core.handle({op:'session.join',code:code||'SSSSSS',role:'player',pid:who.pid,key:who.key},{ip});
  const kim=await mk('Kim'), lee=await mk('Lee');
  for(let k=0;k<5;k++)await tryJoin(kim,'10.0.0.1');
  const r=await tryJoin(kim,'10.0.0.1');
  ok('6th wrong code in 10 minutes is paused',r.status===429&&r.body.code==='slow'&&/Wait/.test(r.body.error),r.body);
  ok('another player on the same Wi-Fi is not locked out',(await tryJoin(lee,'10.0.0.1')).status===404);
  for(let k=0;k<30;k++)await tryJoin(await mk('Net'+k),'10.0.0.9');
  ok('30 wrong codes from one connection pause it',(await tryJoin(lee,'10.0.0.9')).status===429);
  ok('a different connection is fine',(await tryJoin(lee,'10.0.0.2')).status===404);
  store._misses.forEach(x=>{x.since-=11*60000});
  ok('the pause ends after 10 minutes',(await tryJoin(kim,'10.0.0.1')).status===404);
  const fakes=[];for(let k=0;k<8;k++)fakes.push(await core.handle({op:'stats.get',pid:aj.pid,check:'0000000000000000'},{ip:'10.0.0.50'}));
  const check=(await core.sha('stats:'+await core.sha(aj.key))).slice(0,16);
  ok('wrong stats checks never lock out the real widget',(await core.handle({op:'stats.get',pid:aj.pid,check},{ip:'10.0.0.60'})).status===200);
  ok('a good code is not counted',!store._misses.has('p:'+lee.pid)||store._misses.get('p:'+lee.pid).count<5);}
 // v0.2.20: backup and clearing data
 {const b=await adm('backup');
  ok('backup holds every table',b.status===200&&Array.isArray(b.body.tables.profiles)&&b.body.tables.profiles.length>0&&'nights' in b.body.tables&&!('admins' in b.body.tables),Object.keys(b.body.tables||{}));
  const t1=await mk('Test One'), t2=await mk('Test Two');
  await store.addStats(t1.pid,{games:3,games_won:1});
  const bad=await adm('cleanup',{clear:[t1.pid],remove:[t1.pid]}); ok('clear and remove the same player is refused',bad.status===400);
  ok('cleanup needs someone',(await adm('cleanup',{})).status===400);
  const ajBefore=await stats(aj);
  const c=await adm('cleanup',{clear:[t1.pid],remove:[t2.pid],nights:false,rooms:true});
  ok('cleanup runs',c.status===200&&c.body.cleared===1&&c.body.removed===1,c.body);
  ok('cleared player keeps the profile with zero stats',(await stats(t1)).games===0&&(await call('profile.get',{},t1)).status===200);
  ok('removed player is gone',(await call('profile.get',{},t2)).status===401);
  ok('players left on Keep are not touched',JSON.stringify(await stats(aj))===JSON.stringify(ajBefore));
  const log=(await adm('log')).body.entries; ok('cleanup is in the admin log',log.some(e=>e.action==='Cleared data'));}
 {// v0.2.26: ending their open games
  const t3=await mk('Test Three'), t4=await mk('Test Four');
  const room=(await call('session.create',{settings:{},role:'player'},t3)).body;
  await call('session.join',{code:room.session.code,role:'player'},t4);
  ok('open game blocks cleanup without the option',(await adm('cleanup',{remove:[t3.pid]})).status===409);
  const c=await adm('cleanup',{remove:[t3.pid],live:true,rooms:true});
  ok('live option ends the open game, then removes',c.status===200&&c.body.ended===1&&c.body.removed===1,c.body);
  ok('the ended room is gone or ended for the other player',!(await store.getSession(room.sid||room.session.id))||(await store.getSession(room.sid||room.session.id)).status==='ended');}
 // v0.2.27: restore from a backup
 {for(const s of (await store.listSessions({live:true,limit:50})))await adm('game.end',{id:s.id});
  const r1=await mk('Restore One'), r2=await mk('Restore Two');
  await store.addStats(r1.pid,{games:4,games_won:2}); await store.addStats(r2.pid,{games:3});
  const ajBefore=await stats(aj);
  const bk=(await adm('backup')).body;
  ok('restore refuses a file that is not a backup',(await adm('restore',{backup:{hello:1}})).status===400);
  await adm('cleanup',{clear:[r1.pid],remove:[r2.pid]});
  const dry=await adm('restore',{backup:bk,mode:'missing'});
  ok('preview lists what would come back',dry.status===200&&dry.body.dry&&dry.body.players.add.includes('Restore Two')&&dry.body.players.stats.includes('Restore One'),dry.body);
  ok('preview changes nothing',(await call('profile.get',{},r2)).status===401&&(await stats(r1)).games===0);
  const go=await adm('restore',{backup:bk,mode:'missing',dry:false});
  ok('bring back missing restores the removed player',go.status===200&&(await call('profile.get',{},r2)).status===200&&(await stats(r2)).games===3,go.body);
  ok('bring back missing restores cleared stats',(await stats(r1)).games===4&&(await stats(r1)).gamesWon===2);
  ok('bring back missing leaves others alone',JSON.stringify(await stats(aj))===JSON.stringify(ajBefore));
  const extra=await mk('After Backup');
  const all=await adm('restore',{backup:bk,mode:'all',dry:false});
  ok('restore everything removes players added since',all.status===200&&all.body.players.remove.includes('After Backup')&&(await call('profile.get',{},extra)).status===401,all.body);
  ok('restore everything keeps backed-up players signed in',(await call('profile.get',{},aj)).status===200&&(await call('profile.get',{},r1)).status===200);
  const room=(await call('session.create',{settings:{},role:'player'},aj)).body;
  ok('restore waits while a game is open',(await adm('restore',{backup:bk,mode:'missing'})).status===409);
  await adm('game.end',{id:room.session.id});
  ok('restore is in the admin log',(await adm('log')).body.entries.some(e=>/backup/.test(e.action)&&/Brought back|Restored/.test(e.action)));}
 // v0.2.32: Use on Another Device. The code signs another device in as the same profile, with the same key
 {const ks=await call('profile.save',{name:'Quinn Share',colour:E.COLOURS[1]}); if(ks.status!==200)console.log('save',ks.body); const kim={pid:ks.body.pid,key:ks.body.key}; const before=(await call('profile.get',{},kim)).body.profile;
  const sh=await call('profile.share',{},kim); ok('share gives a code',sh.status===200&&/^[A-Z0-9]{8}$/.test(sh.body.code)&&sh.body.expiresInMinutes===10,sh.body);
  const rd=await core.handle({op:'profile.redeem',code:sh.body.code.slice(0,4)+'-'+sh.body.code.slice(4)},{ip:'9.9.9.1'});
  ok('redeem gives the same profile and key',rd.status===200&&rd.body.pid===kim.pid&&rd.body.key===kim.key&&rd.body.shared===true,rd.body.pid);
  ok('the first device is still signed in',(await call('profile.get',{},kim)).status===200);
  const again=await core.handle({op:'profile.redeem',code:sh.body.code},{ip:'9.9.9.2'});
  ok('a device code works once',again.status===404,again.body);
  const chk=(await core.sha('stats:'+(await store.getProfile(kim.pid)).secret_hash)).slice(0,16);
  const w=await core.handle({op:'stats.get',pid:kim.pid,check:chk},{ip:'9.9.9.3'}); ok('the widget check code still works',w.status===200,w.body);
  const sh2=await call('profile.share',{},kim); const m=await adm('player.code',{id:kim.pid});
  const code2=String(m.body.code||'').replace(/[^A-Z0-9]/g,'');
  const rd2=await core.handle({op:'profile.redeem',code:code2},{ip:'9.9.9.4'});
  ok('an admin move code still gives a new key',rd2.status===200&&rd2.body.key!==kim.key&&!rd2.body.shared,{status:rd2.status,m:m.body});
  const old=await call('profile.share',{},kim); ok('the old key is signed out after an admin move',old.status===401);
  const t=await call('profile.share',{},{pid:rd2.body.pid,key:rd2.body.key}); ok('share works with the new key',t.status===200);
  ok('share needs a signed-in profile',(await call('profile.share',{})).status===401);}
 // v0.2.36: admin device code adds a device; the player's other devices and the widget check stay valid
 {const ns=await call('profile.save',{name:'Rory Device',colour:E.COLOURS[2]}); const rory={pid:ns.body.pid,key:ns.body.key};
  const chk0=(await core.sha('stats:'+(await store.getProfile(rory.pid)).secret_hash)).slice(0,16);
  const dc=await adm('player.devicecode',{id:rory.pid}); ok('admin device code issued',dc.status===200&&dc.body.kind==='device',dc.body);
  const rd=await core.handle({op:'profile.redeem',code:dc.body.code},{ip:'9.9.8.1'});
  ok('device code signs in as the same player',rd.status===200&&rd.body.pid===rory.pid&&rd.body.key!==rory.key,rd.body.pid);
  const dev2={pid:rory.pid,key:rd.body.key};
  ok('the first device stays signed in',(await call('profile.get',{},rory)).status===200);
  ok('the new device is signed in',(await call('profile.get',{},dev2)).status===200);
  const chk1=(await core.sha('stats:'+(await store.getProfile(rory.pid)).secret_hash)).slice(0,16);
  ok('widget check code unchanged',chk0===chk1);
  const sh=await call('profile.share',{},dev2); const rd3=await core.handle({op:'profile.redeem',code:sh.body.code},{ip:'9.9.8.2'});
  ok('a device code from the added device works too',rd3.status===200&&rd3.body.key===dev2.key,rd3.body);
  ok('device code works once',(await core.handle({op:'profile.redeem',code:dc.body.code},{ip:'9.9.8.3'})).status===404);
  const mv=await adm('player.code',{id:rory.pid}); const rd4=await core.handle({op:'profile.redeem',code:mv.body.code},{ip:'9.9.8.4'});
  ok('move code signs every other device out',rd4.status===200&&(await call('profile.get',{},rory)).status===401&&(await call('profile.get',{},dev2)).status===401);
  ok('the moved device works',(await call('profile.get',{},{pid:rory.pid,key:rd4.body.key})).status===200);
  const log=await adm('log'); ok('device code in admin log',JSON.stringify(log.body).includes('Issued a device code'));}
 console.log('ERRORS',JSON.stringify(ERRORS));
})();
