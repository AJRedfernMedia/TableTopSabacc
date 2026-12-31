/* The online server with Coruscant Shift, Red Lion Shift and Corellian Spike: rooms, privacy, offline players, Table Top results, and
   that Kessel stats, the widget and pages from before v0.4.10 are untouched. Run: node tests/shift_online_core.js (ends with ERRORS []) */
const E=require('../src/engine.js'),S=require('../src/shift.js'),L=require('../src/redlion.js'),K=require('../src/spike.js'),EN={shift:S,redlion:L,spike:K};
const {createCore,memoryStore}=require('../server/core.js'),{createAdmin}=require('../server/admin.js');
const store=memoryStore(),core=createCore(store,E),admin=createAdmin(store,E,core),boss={email:'test'},bad=[],G=['shift','redlion','spike'];
const ok=(c,t)=>{console.log(c?'PASS':'FAIL',t);if(!c)bad.push(t)};
const raw=async(who,op,b={})=>core.handle(Object.assign({},b,{op,pid:who&&who.pid,key:who&&who.key}),{ip:'1'});
const call=async(who,op,b={})=>{const r=await raw(who,op,Object.assign({games:G},b));if(r.status!==200)throw new Error(op+': '+r.body.error);return r.body};
const code=async(who,op,b)=>{const r=await raw(who,op,Object.assign({games:G},b));return r.body.code||'ok'};
const mk=async n=>{const r=await call(null,'profile.save',{name:n,colour:E.COLOURS[0]});return {pid:r.pid,key:r.key,name:n}};
const CARDS=[];for(const s of S.SUITS)for(let v=1;v<=10;v++)CARDS.push({v,s},{v:-v,s});
/* plays one whole room with any number of players, each through their own phone; checks nothing private is sent out */
async function play(game,settings,ps){
 const host=ps[0];let v=await call(host,'session.create',{settings:Object.assign({game},settings)});const sid=v.session.id;
 for(const p of ps.slice(1))await call(p,'session.join',{code:v.session.code});
 v=await call(host,'lobby.start',{sid});
 const act=(p,a)=>call(p,'game.act',{sid,action:a}),view=async p=>(await call(p,'session.view',{sid})).state;let leaks=0,steps=0;
 while(steps++<900){
  const views=await Promise.all(ps.map(view)),g=views[0].game;
  views.forEach((w,i)=>w.game.ps.forEach((q,j)=>{if(i===j||q.sitOut)return;
   if(g.phase==='select'&&q.ready&&q.keep!=null)leaks++;if(g.phase==='improve'&&q.ready&&q.add!=null&&S.drawn(views[j].game.ps[j]))leaks++;if(g.phase==='reveal'&&q.cards.length)leaks++}));
  if(g.phase==='over')break;
  const d=ps[g.dealer],R=EN[game],mine=i=>views[i].game.ps[i];
  if(g.phase==='coin'){await act(host,{type:g.coin==null?'FLIP':'COIN_OK'});continue}
  if(g.phase==='deal'){await act(d,{type:'DEALT'});continue}
  if(g.phase==='roll'){await act(d,{type:'DICE'});continue}
  if(g.phase==='result'){await act(ps[1],{type:'NEXT'});continue}
  if(g.phase==='draw'&&g.tied||g.phase==='tie'){await act(ps[g.tied[0]],{type:'HIGH',seat:g.tied[0]});continue}
  if(g.phase==='spike'){if(!g.spike)await act(d,{type:'SPIKE'});else if(R.matched(g)){for(const i of R.live(g))if(!mine(i).ready)await act(ps[i],{type:'GO'})}else await act(d,{type:'GO'});continue}
  const a=R.actor(g);
  if(a!=null){await act(ps[a],g.phase==='bet'?(a===2&&g.draw===2?{type:'FOLD'}:{type:'STAY',n:game==='spike'&&g.bet==null&&g.draw===1?0:25}):game==='spike'?{type:'MOVE',m:settings.rules==='basic'?['gain','trade','stand'][(a+g.draw)%3]:a===4&&g.draw===3?'junk':['gain','trade','swap','stand'][(a+g.draw)%4]}:game==='redlion'?{type:'MOVE',m:['add','swap','stay'][(a+g.draw)%3]}:(a===2&&g.round===1)?{type:'FOLD'}:{type:'STAY',n:Math.min(1,S.betCap(g))});continue}
  for(const i of g.order){const q=mine(i);if(q.fold||q.ready)continue;
   if(g.phase==='select')await act(ps[i],{type:'KEEP',n:i%5+1});
   else if(g.phase==='aim')await act(ps[i],{type:'AIMED'});
   else if(g.phase==='shift')await act(ps[i],{type:'DRAWN'});
   else if(g.phase==='improve')await act(ps[i],{type:'ADD',n:q.keep?0:1});
   else if(g.phase==='reveal'){const n=S.held(q);for(let k=0;k<n;k++){const c=CARDS[(i*7+k*3+g.round)%60];await act(ps[i],{type:'CARD',v:c.v,s:c.s})}await act(ps[i],{type:'LOCK'})}}
 }
 return {sid,leaks,steps,state:await view(host),act,view};
}
(async()=>{
 const ps=[];for(const n of ['Ann','Bob','Cat','Dee','Eve','Fin'])ps.push(await mk(n));
 for(const [game,set,n] of [['shift',{betting:true,chips:10,deals:1},3],['shift',{betting:false,deals:1},6],['redlion',{},6],['redlion',{betting:false},2],['spike',{},6],['spike',{betting:false},3],['spike',{rules:'basic'},2]]){
  const r=await play(game,set,ps.slice(0,n));
  ok(r.state.game.phase==='over'&&r.state.variant===game&&r.state.players.length===n,`${game}, ${n} players${set.betting===false?', Betting Off':''}: a whole game plays online`);
  ok(!r.leaks,'  no hidden choices or cards reach another phone');
  ok((r.state.night.sabacc||0)+r.state.players.reduce((a,p)=>a+p.credits,0)+(r.state.game.pot-r.state.game.winners.length*Math.floor(r.state.game.pot/r.state.game.winners.length))===n*r.state.settings.startCredits,'  credits add up');
  ok(await code(ps[1],'game.act',{sid:r.sid,action:{type:'NEW_GAME'}})==='bad','  only the host starts the next game');
  await r.act(ps[0],{type:'END_NIGHT'});
 }
 /* the profile totals behind the widget stay at zero; the Shift numbers are apart */
 const me=(await call(ps[0],'profile.get')).profile.stats;ok(me.games===0&&me.nights===0&&me.creditsNet===0&&me.tableTop.games===0,'Shift nights leave the profile totals and the widget alone');
 let nl=await call(ps[0],'nights.list');
 ok(nl.nights.length===7&&nl.insights.nights===0&&nl.others.shift.nights===2&&nl.others.redlion.nights===2&&nl.others.spike.nights===3&&nl.others.spike.games===3&&nl.others.shift.games===2,'Shift stats are kept by game, apart from Kessel');
 ok(nl.others.shift.dealsWon<=nl.others.shift.deals&&nl.others.shift.deals===9&&nl.others.shift.rivals.length===5,'deals and rivals are counted');
 /* pages from before v0.4.10 */
 const old=await raw(ps[0],'nights.list');ok(old.body.nights.length===0&&!Object.keys(old.body.others).length,'an older page is not sent Shift nights');
 let v=await call(ps[0],'session.create',{settings:{game:'shift'}});
 const j=await raw(ps[1],'session.join',{code:v.session.code});ok(j.status===409&&j.body.code==='update'&&/Coruscant Shift/.test(j.body.error),'an older page is told to update instead of joining: '+j.body.error);
 ok((await call(ps[0],'session.view',{sid:v.session.id})).members.length===1,'  and is not added to the room');
 const k=await raw(ps[0],'session.create',{settings:{startCredits:1050,buyIn:350,chips:8,tokens:3}});ok(k.status===200&&!('game' in k.body.session.settings),'an older page can still host Kessel');
 ok((await raw(ps[1],'session.join',{code:k.body.session.code})).status===200,'  and another can join it');
 v=await call(ps[0],'lobby.settings',{sid:v.session.id,settings:{game:'redlion',deals:3,chips:99,betting:false}});
 ok(v.session.settings.game==='shift'&&v.session.settings.deals===3&&v.session.settings.chips===20&&v.session.settings.betting===false,'settings are checked, and the game can’t change in the lobby');
 /* an offline player: safe choices only, and only by the host */
 {const p3=ps.slice(0,3);let w=await call(p3[0],'session.create',{settings:{game:'shift',betting:true}});const sid=w.session.id;for(const p of p3.slice(1))await call(p,'session.join',{code:w.session.code});
  await call(p3[0],'lobby.start',{sid});const a=(p,x)=>code(p,'game.act',{sid,action:x});
  await a(p3[0],{type:'FLIP'});await a(p3[0],{type:'COIN_OK'});let g=(await call(p3[0],'session.view',{sid})).state.game;
  const d=g.dealer,nd=[0,1,2].find(i=>i!==d);
  ok(await a(p3[nd],{type:'DEALT'})==='bad','only the dealer says the cards are dealt');
  await a(p3[d],{type:'DEALT'});await a(p3[d],{type:'DICE'});
  ok(await a(p3[0],{type:'KEEP',seat:2,n:5})==='bad','the host can’t play for someone who is online');
  store._setSeen(sid,p3[2].pid,Date.now()-60000);
  ok(await a(p3[1],{type:'KEEP',seat:2,n:5})==='bad','other players can’t stand in');
  ok(await a(p3[0],{type:'KEEP',seat:2,n:2})==='bad'&&await a(p3[0],{type:'KEEP',seat:2,n:5})==='ok','the host can only keep all five for them');
  await a(p3[0],{type:'KEEP',n:3});await a(p3[1],{type:'KEEP',n:3});
  for(let n=0;n<3;n++){g=(await call(p3[0],'session.view',{sid})).state.game;const t=S.actor(g);if(t==null)break;if(t===2){ok(await a(p3[0],{type:'STAY',seat:2,n:1})==='bad'&&await a(p3[0],{type:'FOLD',seat:2})==='ok','the host can fold for them, never bet')}else await a(p3[t],{type:'STAY',n:1})}
  ok((await call(p3[0],'session.view',{sid})).state.game.phase==='shift','the deal carries on without them');
  const eg=await admin.handle({op:'game.endnight',id:sid},boss);ok(eg.status===200,'the admin can end a Shift night'+(eg.status===200?'':': '+eg.body.error));
 }
 /* One Raise: the server never lets a step cost more than 3 chips each */
 {const r0=await admin.handle({op:'settings.save',play:{shiftRaise:true}},boss);ok(r0.status===200,'One Raise is switched on in the admin portal');
  const p2=ps.slice(0,2);let w=await call(p2[0],'session.create',{settings:{game:'shift',betting:true}});const sid=w.session.id;await call(p2[1],'session.join',{code:w.session.code});await call(p2[0],'lobby.start',{sid});
  const a=(p,x)=>code(p,'game.act',{sid,action:x}),g=async()=>(await call(p2[0],'session.view',{sid})).state.game;
  await a(p2[0],{type:'FLIP'});await a(p2[0],{type:'COIN_OK'});const d=(await g()).dealer,o=1-d;await a(p2[d],{type:'DEALT'});await a(p2[d],{type:'DICE'});for(const p of p2)await a(p,{type:'KEEP',n:5});
  await a(p2[o],{type:'STAY',n:1});ok(await a(p2[d],{type:'RAISE',n:3})!=='ok'&&(await g()).bet===1,'  a bet of 1 can’t be raised past 3 in total');
  await a(p2[d],{type:'RAISE',n:2});ok((await g()).bet===3,'  but can be raised to 3');await a(p2[o],{type:'STAY'});
  await a(p2[o],{type:'STAY',n:3});ok(await a(p2[d],{type:'RAISE',n:1})!=='ok'&&(await g()).bet===3,'  and a bet of 3 can’t be raised')}
 /* each game keeps its own raise setting, and an older admin page leaves the one it doesn't know alone */
 {const mk=async game=>(await call(ps[0],'session.create',{settings:{game,betting:true}})).session.settings.raise;
  await admin.handle({op:'settings.save',play:{shiftRaise:false,lionRaise:true}},boss);ok(await mk('redlion')===true&&await mk('shift')===false,'One Raise is set for each game on its own');
  await admin.handle({op:'settings.save',play:{shiftRaise:true}},boss);ok((await core.site()).play.lionRaise===true,'  an older admin page keeps it');
  const p2=ps.slice(0,2);let w=await call(p2[0],'session.create',{settings:{game:'redlion'}});const sid=w.session.id;await call(p2[1],'session.join',{code:w.session.code});await call(p2[0],'lobby.start',{sid});
  const a=(p,x)=>code(p,'game.act',{sid,action:x}),g=async()=>(await call(p2[0],'session.view',{sid})).state.game;
  await a(p2[0],{type:'FLIP'});await a(p2[0],{type:'COIN_OK'});const d=(await g()).dealer,o=1-d;await a(p2[d],{type:'DEALT'});await a(p2[d],{type:'DICE'});for(const p of p2)await a(p,{type:'AIMED'});await a(p2[o],{type:'MOVE',m:'stay'});await a(p2[d],{type:'MOVE',m:'stay'});
  await a(p2[o],{type:'STAY',n:25});ok(await a(p2[d],{type:'RAISE',n:50})!=='ok'&&await a(p2[d],{type:'RAISE',n:25})==='ok'&&(await g()).bet===50,'  a Red Lion bet can be raised to half the buy-in and no more');
  await a(p2[o],{type:'FOLD'});ok((await g()).phase==='result','  folding to the raise ends the game')}
 /* Corellian Spike: its settings, what the host may do for someone offline, and One Raise */
 {let w=await call(ps[0],'session.create',{settings:{game:'spike',startCredits:100,buyIn:100,rules:'nonsense'}});ok(w.session.settings.rules==='full'&&w.session.settings.startCredits===150,'Corellian Spike always starts with enough for both pots');
  w=await call(ps[0],'lobby.settings',{sid:w.session.id,settings:{rules:'basic',startCredits:100,buyIn:100}});ok(w.session.settings.rules==='basic'&&w.session.settings.startCredits===100,'  Basic Rules only need the buy-in');
  const v14=await raw(ps[1],'session.join',{code:w.session.code,games:['shift','redlion']});ok(v14.status===409&&v14.body.code==='update'&&/Corellian Spike/.test(v14.body.error),'  a page that can’t show it is told to update');
  const nl14=(await raw(ps[0],'nights.list',{games:['shift','redlion']})).body;ok(!nl14.others.spike&&!nl14.nights.some(n=>n.game==='spike'),'  and is not sent its nights');
  await admin.handle({op:'settings.save',gameDefaults:{spike:{buyIn:1000,startCredits:500,rules:'odd',betting:'x'},shift:{chips:99,deals:0,dealsTable:9}}},boss);let gd=(await core.site()).gameDefaults;
  ok(gd.spike.buyIn<=gd.spike.startCredits&&gd.spike.rules==='full'&&gd.spike.betting===true&&gd.shift.chips===20&&gd.shift.deals===1&&gd.shift.dealsTable===5&&gd.redlion.buyIn===100&&!('raise' in gd.shift),'new game defaults are kept within the games\u2019 limits '+JSON.stringify(gd));
  const gs=JSON.stringify(gd);await admin.handle({op:'settings.save',play:{}},boss);ok(JSON.stringify((await core.site()).gameDefaults)===gs,'an older admin page leaves them alone');
  await admin.handle({op:'settings.save',gameDefaults:{spike:{},shift:{}}},boss);
  await admin.handle({op:'settings.save',play:{spikeRaise:true}},boss);await admin.handle({op:'settings.save',play:{shiftRaise:false}},boss);
  const p3=ps.slice(0,3);w=await call(p3[0],'session.create',{settings:{game:'spike'}});const sid=w.session.id;ok(w.session.settings.raise===true&&(await core.site()).play.spikeRaise===true,'  it has its own One Raise setting, kept by an older admin page');
  for(const p of p3.slice(1))await call(p,'session.join',{code:w.session.code});await call(p3[0],'lobby.start',{sid});
  const a=(p,x)=>code(p,'game.act',{sid,action:x}),g=async()=>(await call(p3[0],'session.view',{sid})).state.game;
  await a(p3[0],{type:'FLIP'});await a(p3[0],{type:'COIN_OK'});await a(p3[(await g()).dealer],{type:'DEALT'});store._setSeen(sid,p3[2].pid,Date.now()-60000);
  for(let n=0;n<3;n++){const t=K.actor(await g());if(t===2)ok(await a(p3[0],{type:'MOVE',seat:2,m:'junk'})==='bad'&&await a(p3[0],{type:'MOVE',seat:2,m:'gain'})==='bad'&&await a(p3[0],{type:'MOVE',seat:2,m:'stand'})==='ok','  the host can only Stand for someone offline');else await a(p3[t],{type:'MOVE',m:'swap'})}
  let bet=false;for(let n=0;n<5;n++){const x=await g();if(x.phase!=='bet')break;const t=K.actor(x);
   if(t===2){if(x.bet==null)ok(await a(p3[0],{type:'STAY',seat:2,n:25})==='bad'&&await a(p3[0],{type:'STAY',seat:2,n:0})==='ok','  and check, but not bet');else ok(await a(p3[0],{type:'STAY',seat:2})==='bad'&&await a(p3[0],{type:'FOLD',seat:2})==='ok','  and junk rather than match a bet')}
   else if(x.bet==null){await a(p3[t],{type:'STAY',n:25});bet=true}else if(x.raised==null)ok(await a(p3[t],{type:'RAISE',n:50})!=='ok'&&await a(p3[t],{type:'RAISE',n:25})==='ok','  a bet can be raised once, to half the buy-in');else await a(p3[t],{type:'STAY'})}
  ok(bet&&(await g()).phase==='spike','  the round carries on to the dice')}
 /* Table Top nights, replayed from the phone's moves */
 for(const game of G){
  const R=EN[game],log=[{type:'START',variant:game,settings:Object.assign({},R.DEFAULTS),players:[{name:'Ann',pid:ps[0].pid,colour:E.COLOURS[0]},{name:'Guest',colour:E.COLOURS[1]}]}];
  let s=R.reduce(null,log[0]);const go=a=>{const x=R.withRandom(s,a,n=>Math.floor(Math.random()*n)),n=R.reduce(s,x);if(n===s)throw new Error('stuck '+JSON.stringify(a)+s.game.phase);log.push(x);s=n};
  while(s.game.phase!=='over'){const g=s.game,a=R.actor(g);
   if(g.phase==='coin')go({type:g.coin==null?'FLIP':'COIN_OK'});else if(g.phase==='deal')go({type:'DEALT'});else if(g.phase==='roll')go({type:'DICE'});else if(g.phase==='result')go({type:'NEXT'});
   else if(a!=null)go(g.phase==='bet'?{type:'STAY',seat:a,n:25}:game==='shift'?{type:'STAY',seat:a,n:Math.min(1,S.betCap(g))}:{type:'MOVE',seat:a,m:game==='spike'?'swap':'stay'});
   else if(g.tied)go({type:'HIGH',seat:g.tied[0]});else if(g.phase==='spike'&&!g.spike)go({type:'SPIKE'});
   else{const i=g.order.find(x=>!g.ps[x].ready),q=g.ps[i];
    if(g.phase==='select')go({type:'KEEP',seat:i,n:5});else if(g.phase==='aim')go({type:'AIMED',seat:i});else if(g.phase==='spike')go({type:'GO',seat:i});
    else if(q.cards.length<S.held(q)){const c=CARDS[(i*20+q.cards.length)%60];go({type:'CARD',seat:i,v:c.v,s:c.s})}else go({type:'LOCK',seat:i})}}
  go({type:'END_NIGHT'});
  const t=await call(ps[0],'tt.open'),r=await call(ps[0],'tt.result',{gid:t.gid,actions:JSON.parse(JSON.stringify(log))});ok(r.ok,`${game}: a Table Top night is replayed and kept`);
  const cl=await call(ps[0],'tt.claim',{gid:t.gid,seat:1});await call(ps[5],'claim.confirm',{code:cl.code});
  const nn=(await call(ps[5],'nights.list')).nights.filter(n=>n.kind==='tabletop'&&n.game===game);ok(nn.length===1,'  and a guest can claim it');
  const cheat=JSON.parse(JSON.stringify(log));cheat.splice(3,1);const t2=await call(ps[0],'tt.open');ok(await code(ps[0],'tt.result',{gid:t2.gid,actions:cheat})==='replay','  a record that doesn’t add up is refused');
 }
 const tot=(await call(ps[0],'profile.get')).profile.stats;ok(tot.games===0&&tot.tableTop.nights===0,'Table Top Shift nights leave the profile totals alone too');
 /* deleting a Shift night in the admin portal takes nothing off the Kessel totals */
 await store.addStats(ps[0].pid,{games:5,games_won:2,nights:3});nl=await call(ps[0],'nights.list');
 const del=await admin.handle({op:'night.delete',id:nl.nights[0].id},boss);const after=(await call(ps[0],'profile.get')).profile.stats;
 ok(del.status===200&&after.games===5&&after.nights===3&&(await call(ps[0],'nights.list')).nights.length===nl.nights.length-1,'deleting a Shift night leaves Kessel totals alone');
 console.log('ERRORS',JSON.stringify(bad));
})().catch(e=>{console.log(e);console.log('ERRORS',JSON.stringify([String(e)]))});
