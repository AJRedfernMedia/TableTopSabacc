/* v0.4.33: every achievement's rule (server/awards.js), then saving them: online, undo, Table Top, a claimed seat,
   Clear Data, a deleted night, merging, restoring, and a database without the new column.
   Run: node tests/achievements.js   (ends with ERRORS []) */
const E=require('../src/engine.js'),A=require('../server/awards.js'),P=require('../src/achievements.js'),SECRETS=require('../server/secrets.js'),N=require('../server/nights.js');
const {createCore,memoryStore}=require('../server/core.js'),{createAdmin}=require('../server/admin.js');
const ERRORS=[],tested=new Set(),ok=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c||x==null?'':' '+JSON.stringify(x)));if(!c)ERRORS.push(n)};
const ME='11111111-1111-1111-1111-111111111111',BOB='22222222-2222-2222-2222-222222222222';
let no=0;
/* a night with me in seat 0. games: made by kes(), deal() or spk() */
function night(game,games,o={}){
 const n=o.n||2,cr=o.credits||[1000,1000],ps=Array.from({length:n},(_,i)=>({pid:i===0?ME:i===1?BOB:null,name:['AJ','Bob','Cat','Dee','Eve','Fay'][i],credits:cr[i]??900}));
 const top=Math.max(...ps.map(p=>p.credits)),l=ps.filter(p=>p.credits===top);
 return {kind:'online',ref:'night'+(++no),ended_at:o.at||`2027-02-${String(1+no%27).padStart(2,'0')}T22:00:00Z`,settings:Object.assign(game==='kessel'?{chips:8}:{game},{startCredits:1000,buyIn:100},o.set),players:ps,games,winner:l.length===1?ps.indexOf(l[0]):null,pids:[ME,BOB]};
}
/* Kessel: each round is [my label, did I win, extra for my row, my Shift Cards] */
const kes=(won,rounds,o={})=>({no:1,winners:[won?0:1],pot:200,rounds:rounds.length,sat:o.sat||[],credits:o.cr||[1000,1000],
 history:rounds.map(([label,win,x,cards],k)=>({round:k+1,rows:[...Array(o.n||2)].map((_,i)=>i?{i,label:'1/2, off by 1',win:!win,lost:1,chips:5}:Object.assign({i,label,win,lost:win?0:1,chips:6},x)),tokens:(cards||[]).map(t=>({by:0,token:t,target:null}))}))});
const one=(won,row,o={})=>({no:1,winners:[won?0:1],pot:o.pot||200,sabacc:o.sabacc||0,rounds:1,matches:o.matches||0,sat:[false,false],credits:[1000,1000],history:[{round:1,how:o.how||'close',rows:[Object.assign({i:0,win:won,total:5,did:['swap','stay']},row),{i:1,win:!won,total:3,did:[]}]}]});
const after=(...ns)=>{const t=A.empty();ns.forEach(n=>A.fold(t,n,0,!n.live));return t};
const is=(id,want,...ns)=>{tested.add(id);const v=A.value(after(...ns),id);ok(`${id}: ${want}`,v===want,v)};
const S='Sabacc (3’s)',X='1/2, off by 1',many=(n,f)=>Array.from({length:n},(_,i)=>f(i)),K=(...g)=>night('kessel',g);

ok('37 achievements, 87 levels, 9 secrets, and 6 extras outside them',A.ALL.length===43&&P.LIST.reduce((n,a)=>n+(a.levels?a.levels.length:0),0)===87&&SECRETS.filter(s=>!s.extra).length===P.SECRETS&&SECRETS.filter(s=>s.extra).length===6);
ok('the page list holds no secrets',!P.LIST.some(a=>SECRETS.some(s=>s.id===a.id||s.name===a.name)));
is('regular',2,K(kes(true,[[S,true]])),K(kes(false,[[X,false]])));
is('regular',0,K());is('regular',0,Object.assign(K(kes(true,[[S,true]])),{live:true}));
is('foundling',2,K(kes(false,[[X,false]])),night('spike',[one(false,{})]));is('foundling',0,K(kes(true,[[S,true]],{sat:[true,false]})));is('foundling',1,Object.assign(K(kes(false,[[X,false]])),{live:true}));
ok('foundling: any date counts until 1.0 is out, then only games finished before it',A.early('2030-01-01T00:00:00Z')&&A.early('2027-05-31T23:00:00Z','2027-06-01T12:00:00Z')&&!A.early('2027-06-01T12:00:00Z','2027-06-01T12:00:00Z'));
/* the extras that go by a date or by who made the Datapad */
{const V='2027-06-30T12:00:00Z';ok('the-way: the month after 1.0, and not before 1.0 is out',!A.firstMonth('2027-07-01T00:00:00Z')&&!A.firstMonth('2027-06-30T11:59:00Z',V)&&A.firstMonth(V,V)&&A.firstMonth('2027-07-30T11:59:00Z',V)&&!A.firstMonth('2027-07-30T12:00:00Z',V));
 ok('a year or a month later lands on a real day',A.later('2028-02-29T10:00:00Z',{y:1})===Date.parse('2029-02-28T10:00:00Z')&&A.later('2027-01-31T10:00:00Z',{m:1})===Date.parse('2027-02-28T10:00:00Z')&&A.later('2027-12-15T10:00:00Z',{m:1})===Date.parse('2028-01-15T10:00:00Z'));tested.add('the-way')}
{const g=()=>[kes(false,[[X,false]])],at=(d,o)=>night('kessel',g(),Object.assign({at:d},o));
 is('life-day',1,at('2027-11-17T22:00:00Z'),at('2027-11-16T23:30:00Z'),at('2027-11-18T00:10:00Z'));is('life-day',0,Object.assign(at('2027-11-17T22:00:00Z'),{live:true}));
 is('long-ago',0,at('2027-02-01T22:00:00Z'),at('2028-02-01T21:59:00Z'));is('long-ago',1,at('2027-02-01T22:00:00Z'),at('2028-02-01T22:00:00Z'));is('long-ago',0,night('kessel',[],{at:'2026-01-01T22:00:00Z'}),at('2027-02-01T22:00:00Z'))}
{const cr={pid:BOB,since:'2027-02-01T00:00:00Z'},by=(seat,c,...ns)=>{const t=A.empty();ns.forEach(n=>A.fold(t,Object.assign({started_at:n.ended_at},n),seat,true,c));return t},W=()=>K(kes(true,[[S,true]])),L_=()=>K(kes(false,[[X,false]])),both=K(Object.assign(kes(true,[[S,true]]),{winners:[0,1]})),out=K(kes(true,[[S,true]],{sat:[false,true]}));
 tested.add('master');tested.add('its-working');
 ok('master: five wins over the creator, not four',A.value(by(0,cr,...many(5,W)),'master')===1&&A.value(by(0,cr,...many(4,W),L_()),'master')===0);
 ok('master: a shared win, or one the creator sat out, does not count',A.value(by(0,cr,...many(4,W),both,out),'master')===0);
 ok('master: never the creator, and nobody without one set',A.value(by(1,cr,...many(9,L_)),'master')===0&&A.value(by(0,null,...many(9,W)),'master')===0);
 const late=W(),soon=Object.assign(W(),{ended_at:'2027-01-15T22:00:00Z'});
 ok('its-working: the creator only, from a night begun after it was switched on, win or lose',A.value(by(1,cr,late),'its-working')===1&&A.value(by(0,cr,late),'its-working')===0&&A.value(by(1,cr,soon),'its-working')===0&&A.value(by(1,null,late),'its-working')===0)}
is('winning-hand',3,K(kes(true,[[S,true]]),kes(false,[[X,false]]),kes(true,[[S,true]])),night('shift',[one(true,{})]));
is('winning-hand',0,K(kes(true,[[S,true]],{sat:[true,false]})));
is('winning-streak',3,K(kes(true,[[S,true]]),kes(true,[[S,true]])),night('spike',[one(true,{})]),K(kes(false,[[X,false]]),kes(true,[[S,true]])));
is('night-champion',1,night('kessel',[kes(true,[[S,true]])],{credits:[1100,900]}),night('kessel',[kes(true,[[S,true]])],{credits:[1000,1000]}));
is('old-rivals',3,...many(3,()=>K(kes(true,[[S,true]]))));
{const g=()=>night('kessel',[kes(true,[[S,true]])],{n:3}),a=g(),b=g();a.players[1].pid=b.players[1].pid=null;a.players[1].name=b.players[1].name='Player 2';a.players[2].name='cat';is('old-rivals',2,a,b);b.players[2].name='Zed';is('old-rivals',1,a,b)}
is('full-table',1,night('kessel',[kes(true,[[S,true]],{n:6}),kes(true,[[S,true]],{n:5})],{n:6}),night('kessel',[kes(true,[[S,true]],{n:5})],{n:5}));
is('double-up',3,night('kessel',[kes(true,[[S,true]])],{credits:[3050,0]}),night('kessel',[kes(true,[[S,true]])],{credits:[1999,0]}));
is('all-rounder',0,K(kes(true,[[S,true]])),night('shift',[one(true,{})]),night('redlion',[one(true,{})]),night('spike',[one(false,{})]));
is('all-rounder',1,K(kes(true,[[S,true]])),night('shift',[one(true,{})]),night('spike',[one(true,{})]));
is('full-circle',0,K(kes(true,[[S,true]])),night('shift',[one(true,{})]),night('redlion',[one(false,{})]),night('spike',[one(true,{})]));
is('full-circle',1,K(kes(true,[[S,true]])),night('shift',[one(true,{})]),night('redlion',[one(true,{})]),night('spike',[one(true,{})]));
is('all-rounder',1,K(kes(true,[[S,true]])),night('shift',[one(true,{})]),night('redlion',[one(true,{})]),night('spike',[one(true,{})]));
is('on-a-roll',4,K(kes(true,[[X,false],[S,false],['Cheap Sabacc',true]])),night('spike',[one(true,{hand:'Sabacc'})]),K(kes(true,[['Prime Sabacc',true],['Pure Sabacc',true],[X,false],[S,true]])));
is('card-collector',3,K(kes(true,[[S,true,{},['refund','embargo']],[S,true,{},['refund','immunity']]])));
is('prime-time',1,K(kes(true,[['Prime Sabacc',true],['Prime Sabacc',false],[S,true]])));
is('last-chip',1,K(kes(true,[[X,false,{chips:1}],[S,true,{chips:3}]]),kes(true,[[S,true,{chips:1}]]),kes(false,[[X,false,{chips:1}],[X,false,{chips:0}]])));
is('cheap-shot',1,K(kes(true,[['Cheap Sabacc',true],['Cheap Sabacc',false]])));
is('double-agent',1,K(kes(true,[[S,true,{sand:'imp',blood:'imp'}],[S,false,{sand:'imp',blood:'imp'}],[S,true,{sand:'imp',blood:3}]])));
is('pure-class',1,K(kes(true,[['Pure Sabacc',true]])));
is('flawless',1,K(kes(true,[[S,true],[S,true]]),kes(true,[[X,false],[S,true]]),kes(false,[[S,true]])));
is('flawless',0,night('kessel',[kes(true,[[S,true]])],{set:{chips:5}}));
is('bullseye',1,night('shift',[one(true,{off:0}),one(false,{off:0}),one(true,{off:2})]),night('redlion',[one(true,{off:0})]));
is('cold-stare',1,night('shift',[one(true,{},{how:'fold'}),one(false,{},{how:'fold'})]));
is('suits-you',1,night('shift',[one(true,{off:0},{how:'suits'}),one(true,{})]));
{const d=(a,b)=>{const g=one(true,{});g.history=[a,b].map((w,k)=>({round:k+1,how:'close',rows:[{i:0,win:w},{i:1,win:!w}]}));return g};is('clean-sweep',1,night('shift',[d(true,true),d(true,false),one(true,{})]))}
is('pride-leader',1,night('redlion',[one(true,{}),one(false,{})]));
is('lions-share',4,night('redlion',[one(true,{},{pot:475}),one(false,{},{pot:900})]));
is('steady-paw',1,night('redlion',[one(true,{did:['stay','stay','stay']}),one(true,{did:['stay','add','stay']})]));
is('on-your-feet',1,night('redlion',[one(true,{},{matches:1}),one(false,{},{matches:1}),one(true,{})]));
is('know-hands',2,night('spike',[one(true,{hand:'Fleet'}),one(false,{hand:'Nulrhek'}),one(true,{hand:'Fleet'}),one(false,{hand:null})]));
is('zero-hero',1,night('spike',[one(true,{total:0}),one(false,{total:0}),one(true,{total:-1}),one(true,{total:0},{how:'fold'})]));
is('jackpot',1,night('spike',[one(true,{},{sabacc:50}),one(false,{},{sabacc:50}),one(true,{})]));
is('pure-luck',1,night('spike',[one(true,{hand:'Pure Sabacc',total:0}),one(false,{hand:'Pure Sabacc'})]));
is('trap',1,K(kes(true,[['Pure Sabacc',false],['Pure Sabacc',true]])));
is('order-66',1,K(kes(true,[['Cheap Sabacc',false],[X,false],['Cheap Sabacc',true]]),kes(true,[['Cheap Sabacc',true]])));
is('order-66',0,K(kes(true,[['Cheap Sabacc',true]]),kes(true,[['Cheap Sabacc',true]])));
is('odds',1,K(kes(true,[['Pure Sabacc',true]]),kes(true,[['Pure Sabacc',true]])));is('odds',0,K(kes(true,[['Pure Sabacc',true]])),K(kes(true,[['Pure Sabacc',true]])));
is('do-or-do-not',1,K(kes(true,[[S,true]]),kes(true,[[S,true,{},['refund']]]),kes(false,[[X,false]])));
is('parsecs',1,K(kes(true,many(3,()=>[S,true])),kes(true,many(4,()=>[S,true]))));is('parsecs',0,night('kessel',[kes(true,[[S,true]])],{set:{chips:4}}));
is('fun-begins',2,night('redlion',[one(true,{},{matches:2}),one(true,{},{matches:1})]),night('spike',[one(true,{},{matches:3}),one(false,{},{matches:2})]));
is('hope',1,night('kessel',[kes(false,[[X,false]],{cr:[450,1550]}),kes(true,[[S,true]])],{credits:[1200,800]}),night('kessel',[kes(true,[[S,true]],{cr:[500,1500]})],{credits:[1200,800]}));
is('fourth',1,night('kessel',[kes(true,[[S,true]])],{at:'2027-05-04T22:30:00Z'}));is('fourth',0,night('kessel',[kes(true,[[S,true]])],{at:'2027-05-04T23:30:00Z'}));   /* half past midnight in the UK */
ok('every achievement has a check',A.ALL.every(a=>tested.has(a.id)),A.ALL.filter(a=>!tested.has(a.id)).map(a=>a.id));

/* ---------- saving them ---------- */
(async()=>{
 const store=memoryStore(),core=createCore(store,E),admin=createAdmin(store,E,core),G={shift:require('../src/shift.js'),redlion:require('../src/redlion.js'),spike:require('../src/spike.js')};
 const call=async(op,body,who,c=core)=>c.handle(Object.assign({games:Object.keys(G)},body,{op},who?{pid:who.pid,key:who.key}:{}));
 const adm=async(op,b)=>(await admin.handle(Object.assign({op},b),{email:'test'})).body;
 const mk=async(name,c=core)=>{const r=await call('profile.save',{name,colour:E.COLOURS[0]},null,c);return {pid:r.body.pid,key:r.body.key}};
 const ach=async(who,c=core)=>(await call('profile.get',{},who,c)).body.profile.achievements;
 const raw=async who=>(await store.getProfile(who.pid)).achievements;
 const aj=await mk('AJ'),bob=await mk('Bob'),cat=await mk('Cat');
 ok('a new profile starts empty',JSON.stringify((await ach(aj)).got)==='{}'&&(await ach(aj)).secrets.length===0&&(await ach(aj)).total===9);
 /* online: Red Lion Shift, no betting, Bob always steps aside so AJ wins on the card draw or not; then the same night is undone and replayed */
 const V=async(r)=>{if(r.status!==200)throw new Error(r.body.error);return r.body};
 const room=await V(await call('session.create',{role:'player',settings:{game:'redlion',startCredits:1000,buyIn:100,betting:false}},aj)),sid=room.session.id;
 await V(await call('session.join',{code:room.session.code,role:'player'},bob));await V(await call('lobby.start',{sid},aj));
 const act=async(who,a)=>V(await call('game.act',{sid,action:a},who)),st=async()=>(await V(await call('session.view',{sid},aj))).state,both=[aj,bob];
 async function play(win){   /* seat win gets a hand on the target */
  for(let k=0;k<80;k++){const s=await st(),g=s.game,R=G.redlion;
   if(g.phase==='over')return;
   if(g.phase==='coin')await act(aj,{type:g.coin==null?'FLIP':'COIN_OK'});
   else if(g.phase==='deal')await act(both[g.dealer],{type:'DEALT'});else if(g.phase==='roll')await act(both[g.dealer],{type:'DICE'});
   else if(g.phase==='aim'){for(const w of both)await act(w,{type:'AIMED'})}
   else if(g.phase==='draw')await act(both[R.actor(g)],{type:'MOVE',m:'stay'});
   else if(g.phase==='spike'){if(!g.spike)await act(both[g.dealer],{type:'SPIKE'});else if(R.matched(g)){for(const w of both)await act(w,{type:'GO'})}else await act(aj,{type:'GO'})}
   else if(g.phase==='reveal'){const t=g.target.v;for(const i of [0,1]){const c=i===win?(t===0?[[3,'c'],[-3,'c']]:[[t-Math.sign(t),'c'],[Math.sign(t),'c']]):[[-Math.sign(t||1)*9,'t'],[-Math.sign(t||1)*8,'s']];
     const q=(await call('session.view',{sid},both[i])).body.state.game.ps[i];if(q.ready)await act(both[i],{type:'CHANGE'});for(const x of q.cards)await act(both[i],{type:'UNCARD',i:0});   /* after an undo */
     for(const [v,s2] of c)await act(both[i],{type:'CARD',v,s:s2});await act(both[i],{type:'LOCK'})}}
   else if(g.phase==='tie')await act(both[g.tied[0]],{type:'HIGH',seat:g.tied[0]});
   else if(g.phase==='result')return;
  }}
 await play(0);
 let a=await ach(aj),b=await ach(bob);
 ok('a finished game is awarded at once',a.got['winning-hand']&&a.got['pride-leader']&&a.got['steady-paw']&&!a.got.regular,a.got);
 ok('only the winner gets it',!b.got['winning-hand']&&!b.got['steady-paw'],b.got);
 ok('it is news, and says which game it is up to',a.news.some(n=>n.id==='pride-leader'&&n.lv===1)&&a.upTo===`${sid}:1:0`,[a.news,a.upTo]);
 ok('a one-off says who it was with',a.who['steady-paw'].k==='online'&&a.who['steady-paw'].w.join()==='Bob',a.who);
 const first=a.got['pride-leader'][0];
 await V(await call('game.undo',{sid},aj));
 ok('undoing the game takes it back',!(await ach(aj)).got['winning-hand']&&!(await ach(aj)).news.length,await ach(aj));
 await play(1);ok('entered again, the right player has it',(await ach(bob)).got['winning-hand']&&!(await ach(aj)).got['winning-hand']);
 await V(await call('game.undo',{sid},aj));
 await play(0);
 await act(aj,{type:'NEXT'});await act(aj,{type:'NEW_GAME'});await play(0);
 a=await ach(aj);ok('two games won',a.val['winning-hand']===2&&a.got['winning-hand'].length===1,a.val);
 await V(await call('ach.seen',{seen:a.news.map(n=>n.id+'.'+n.lv)},aj));ok('seen, so no longer news',!(await ach(aj)).news.length);
 await act(aj,{type:'NEXT'});await act(aj,{type:'END_NIGHT'});
 a=await ach(aj);ok('the night itself counts',a.got.regular.length===1&&a.got['night-champion'].length===1&&a.upTo===`${sid}:2:1`,a);
 ok('a game already shown is not news again',a.news.every(n=>['regular','night-champion'].includes(n.id)),a.news);
 await V(await call('game.undo',{sid},aj));ok('undoing End Night takes back the night only',!(await ach(aj)).got.regular&&(await ach(aj)).val['winning-hand']===2,await ach(aj));
 await act(aj,{type:'END_NIGHT'});a=await ach(aj);ok('ended again: counted once',a.val.regular===1&&a.val['winning-hand']===2&&(await raw(aj)).t.refs.length===1,a.val);
 /* secrets: nothing about one is sent until it is earned */
 const won=new Set((a.secrets||[]).map(s=>s.id));   /* the dice are real, so now and then one is earned here */
 ok('no hint of a secret that has not been earned',!SECRETS.some(s=>!won.has(s.id)&&(JSON.stringify(a).includes(s.name)||JSON.stringify(a).includes('"'+s.id+'"'))),[...won]);
 /* back-filled from the Nights History, oldest first */
 const dee=await mk('Dee'),old=(k,g)=>{const n=K(...g);n.ended_at=`2026-12-${k}T22:00:00Z`;n.ref='old'+k;n.players[0].pid=dee.pid;n.players[1].pid=cat.pid;n.pids=[dee.pid,cat.pid];return n};
 await store.saveNight(old(20,[kes(true,[['Pure Sabacc',false],['Pure Sabacc',true]])]));await store.saveNight(old(10,[kes(true,[[S,true],[S,true]])]));
 a=await ach(dee);ok('older nights are added, with their own dates',a.got.regular[0].startsWith('2026-12-10')&&a.got['pure-class'][0].startsWith('2026-12-20')&&a.val['on-a-roll']===4,a.got);
 ok('an earned secret arrives with its name, rule and artwork',a.secrets.map(s=>s.id).sort().join()==='do-or-do-not,odds,parsecs,trap'&&a.secrets.every(s=>s.name&&s.how&&/^</.test(s.art)),a.secrets.map(s=>s.id));
 /* a deleted night keeps what was earned, for both players */
 const gone=(await store.nightsFor(dee.pid,9)).find(n=>n.ref==='old20');await ach(cat);await adm('night.delete',{id:gone.id});
 a=await ach(dee);ok('a deleted night: earned stays, totals drop',a.got['pure-class']&&a.val.regular===1&&a.val['on-a-roll']===2&&(await ach(cat)).val.regular===1,a.val);
 /* merging, then a backup, clearing and restoring */
 const d2=await mk('Dee Two');await store.updateProfile(d2.pid,{achievements:{v:1,got:{regular:[{a:'2026-11-01T00:00:00Z',r:'x'},{a:'2026-12-25T00:00:00Z',r:'y'}]},t:null,val:{},news:[]}});
 await adm('player.merge',{from:d2.pid,to:dee.pid});a=await ach(dee);ok('merged: each level keeps its earlier date',a.got.regular.length===2&&a.got.regular[0].startsWith('2026-11-01')&&a.got['pure-class'],a.got);
 const backup=await adm('backup',{});ok('a backup holds them',!!backup.tables.profiles.find(p=>p.id===dee.pid).achievements.got.regular);
 await adm('cleanup',{clear:[dee.pid,aj.pid]});a=await ach(dee);
 ok('Clear Data clears them, and the older nights do not give them back',!Object.keys(a.got).length&&!a.secrets.length&&!a.val.regular&&(await store.nightsFor(dee.pid,9)).length===1,a);
 await adm('restore',{backup,mode:'missing',dry:false});a=await ach(dee);ok('Bring Back Missing restores them',a.got.regular.length===2&&a.got['pure-class']&&(await ach(aj)).got['pride-leader'],a.got);
 await adm('cleanup',{clear:[dee.pid]});await adm('restore',{backup,mode:'all',dry:false});ok('Restore Everything restores them',(await ach(dee)).got['pure-class']);
 const bare=JSON.parse(JSON.stringify(backup));bare.tables.profiles.forEach(p=>{delete p.achievements});await adm('restore',{backup:bare,mode:'all',dry:false});
 ok('a backup from before achievements: worked out again from its nights',(await ach(dee)).got.regular.length===1&&!(await ach(dee)).got['pure-class'],(await ach(dee)).got);
 await adm('player.delete',{id:dee.pid});ok('a removed player has none left',!(await store.getProfile(dee.pid)));
 /* Table Top: AJ's phone, Bob linked, then a guest who claims the night */
 const tt=async(p1,ach1,end=true)=>{const o=await V(await call('tt.open',{},aj));
  if(p1){const l=await V(await call('tt.link',{gid:o.gid,seat:1},aj));await V(await call('link.confirm',{code:l.link.code},bob))}
  const R=G.spike,log=[];let s=null;const go=x=>{const b=R.withRandom(s,x,E.rnd),n=R.reduce(s,b);if(n!==s){log.push(b);s=n;return true}};
  go({type:'START',variant:'spike',players:[{name:'AJ',pid:aj.pid},p1?{name:'Bob',pid:bob.pid}:{name:'Guest'}],settings:Object.assign({game:'spike'},R.DEFAULTS,{betting:false})});
  go({type:'FLIP'});go({type:'COIN_OK'});go({type:'DEALT'});
  while(s.game.phase==='draw'){const i=R.actor(s.game);go({type:'MOVE',seat:i,m:i?'stand':'junk'})}   /* AJ junks, so Player 2 wins */
  go({type:'NEXT'});const res=await V(await call('tt.result',Object.assign({gid:o.gid,actions:log},ach1?{ach:true,...(ach1==='extras'?{extras:true}:{})}:{}),aj));
  if(end){go({type:'END_NIGHT'})}const fin=end?await V(await call('tt.result',Object.assign({gid:o.gid,actions:log},ach1?{ach:true,...(ach1==='extras'?{extras:true}:{})}:{}),aj)):null;return {gid:o.gid,res,fin,log}};
 const before=(await ach(bob)).val['winning-hand'],T1=await tt(true,true);
 ok('Table Top sends each seat its own',T1.res.unlocked.length===2&&!T1.res.unlocked[0].some(x=>x.id==='winning-hand')&&(await ach(bob)).val['winning-hand']===before+1,T1.res);
 ok('the finished night too',T1.fin.unlocked[0].length+T1.fin.unlocked[1].length>=1&&!(await ach(bob)).news.some(n=>T1.fin.unlocked[1].some(u=>u.id===n.id&&u.lv===n.lv)),T1.fin.unlocked);
 const r1=(await raw(bob)).t;await V(await call('tt.result',{gid:T1.gid,actions:T1.log},aj));ok('sending the same night again changes nothing',JSON.stringify((await raw(bob)).t.c)===JSON.stringify(r1.c));
 const T2=await tt(false,false);ok('an older page is sent nothing new',!('unlocked' in T2.res));
 const eve=await mk('Eve'),cl=await V(await call('tt.claim',{gid:T2.gid,seat:1},aj));ok('a guest has nothing yet',!Object.keys((await ach(eve)).got).length);
 await V(await call('claim.confirm',{code:cl.code},eve));a=await ach(eve);ok('claiming the night earns its achievements',a.got.regular&&a.got['winning-hand']&&a.news.length>=2,a.got);
 /* Foundling, the extra: for everyone who has finished a game, outside the totals, and not sent to an older page */
 const X_='foundling',page=async(p,c=core)=>(await V(await call('profile.get',{extras:true},p,c))).profile.achievements;
 await V(await call('profile.save',{name:'Fay',colour:'#4f9dff'}));const fay=await mk('Fay2'),f0=await page(fay);
 ok('a new player sees no sign of the extra',f0.extras.length===0&&f0.total===9&&!JSON.stringify(f0).toLowerCase().includes(X_),f0);
 const g0=old(21,[kes(false,[[X,false]])]);g0.players[0].pid=fay.pid;g0.players[1].pid=null;g0.pids=[fay.pid];await store.saveNight(g0);
 /* saved totals from before this version (v 1): counted again once, and nothing already shown is news again */
 const o1=await A.update(null,fay.pid,()=>store.nightsFor(fay.pid,9),null);o1.v=1;delete o1.got[X_];delete o1.t.c[X_];o1.news=[];await store.updateProfile(fay.pid,{achievements:o1});
 const f1=await ach(fay);ok('an older page is not told, and its totals are right',!('extras' in f1)&&!f1.news.length&&!f1.secrets.some(s=>s.id===X_)&&f1.total===9&&!JSON.stringify(f1).toLowerCase().includes(X_),f1);
 const f2=await page(fay);ok('a game already played counts, with its own date, and it is the only news',f2.extras.length===1&&f2.extras[0].at.startsWith('2026-12-21')&&f2.news.map(n=>n.id).join()===X_&&f2.total===9&&!f2.secrets.some(s=>s.id===X_),f2);
 const v0=JSON.stringify(await raw(fay));await page(fay);ok('and it is only counted again once',JSON.stringify(await raw(fay))===v0);
 const list=(await adm('achievements',{})),one1=(await adm('player',{id:fay.pid})).achievements;ok('admin: sent apart from the secrets',list.secrets.length===9&&list.extras.length===6&&one1.secrets.length===9&&one1.extras.some(s=>s.id===X_)&&one1.got[X_].length===1);
 await adm('cleanup',{clear:[fay.pid]});const f3=await page(fay);ok('Clear Data keeps the extra and nothing else',f3.extras.length===1&&!Object.keys(f3.got).length&&!f3.news.length,f3);
 /* the creator, set in the site settings only */
 const since=new Date().toISOString();await store.setSetting('creator',{pid:aj.pid,since});
 ok('the creator is never sent to a page',!JSON.stringify(await V(await call('site.get',{},null))).includes(aj.pid)&&!JSON.stringify(await adm('settings',{})).includes('creator'));
 await page(aj);ok('not earned by games from before',!(await page(aj)).extras.some(s=>s.id==='its-working'));
 const t4=await tt(true,'extras');ok('earned at the creator’s next finished game, and told at once',t4.res.unlocked[0].some(x=>x.id==='its-working'&&x.secret.extra)&&!t4.res.unlocked[1].some(x=>x.id==='its-working')&&(await page(aj)).extras.some(s=>s.id==='its-working'),t4.res.unlocked);
 ok('the admin sees it too, without the rule’s profile id',(await adm('player',{id:aj.pid})).achievements.got['its-working'].length===1);
 for(let k=0;k<3;k++)await tt(true,true);ok('four wins over the creator: not yet',!(await page(bob)).extras.some(s=>s.id==='master'),(await raw(bob)).t.c);
 await tt(true,true);ok('the fifth gives it',(await page(bob)).extras.some(s=>s.id==='master')&&!(await page(aj)).extras.some(s=>s.id==='master'),(await raw(bob)).t.c);
 const t3=await tt(false,true),ot=t3.res.unlocked[0];ok('Table Top: an older page that shows achievements is not sent it',!JSON.stringify(t3.res).toLowerCase().includes(X_),ot);
 const aj2=await mk('AJ Two');await adm('player.merge',{from:aj.pid,to:aj2.pid});ok('merging the creator’s profile carries it over',(await store.getSettings()).creator.pid===aj2.pid);await store.setSetting('creator',null);
 /* the live database before migration 009: no column, so nothing is sent and games carry on */
 const s2=memoryStore(),ins=s2.insertProfile,up=s2.updateProfile,strip=p=>{if(p)delete p.achievements;return p},get=s2.getProfile;let wrote=false;
 s2.insertProfile=async d=>strip(await ins(d));s2.getProfile=async i=>strip(await get(i));s2.updateProfile=async(i,d)=>{if('achievements' in d)wrote=true;return up(i,d)};
 const c2=createCore(s2,E),z=await mk('Zed',c2);ok('without the column achievements are off',(await ach(z,c2))===undefined&&(await call('ach.seen',{seen:['x.1']},z,c2)).status===200&&!wrote);
 const ad2=createAdmin(s2,E,c2);await ad2.handle({op:'cleanup',clear:[z.pid]},{email:'t'});ok('Clear Data still works without it',!wrote);
 console.log('ERRORS',JSON.stringify(ERRORS));process.exit(ERRORS.length?1:0);
})().catch(e=>{console.error(e);console.log('ERRORS',JSON.stringify([...ERRORS,String(e)]));process.exit(1)});
