/* v0.4.37: who has Red Lion Shift, on the server: hosting, joining, Table Top, a claimed night, turning it off, stats and totals,
   merging, restoring, and a database without the new column.  Run: node tests/lion_access.js   (ends with ERRORS []) */
const E=require('../src/engine.js'),L=require('../src/redlion.js'),{createCore,memoryStore}=require('../server/core.js'),{createAdmin}=require('../server/admin.js');
const ERRORS=[],ok=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c||x==null?'':' '+JSON.stringify(x)));if(!c)ERRORS.push(n)};
(async()=>{
 const store=memoryStore(),core=createCore(store,E),admin=createAdmin(store,E,core),G=['shift','redlion','spike'];
 const api=async(op,who,b={})=>{const r=await core.handle({games:G,...b,op,...(who?{pid:who.pid,key:who.key}:{})},{});return Object.assign({status:r.status},r.body)};
 const adm=async(op,b={})=>{const r=await admin.handle({op,...b},{email:'a'});return Object.assign({status:r.status},r.body)};
 const mk=async(name,x={})=>{const r=await api('profile.save',null,{name,colour:'#e0525a',...x});return {pid:r.pid,key:r.key}};
 const [ann,bob,cat,dev,eve,fin]=await Promise.all(['Ann','Bob','Cat','Dev','Eve','Fin'].map(n=>mk(n))),table=await mk('',{kind:'table'});
 const has=async p=>(await api('site.get',p)).access.redlion, rec=async p=>((await store.getProfile(p.pid)).access||{}).redlion;
 const host=(p,x={})=>api('session.create',p,{role:'player',settings:{game:'redlion'},...x}), join=(p,s,role='player')=>api('session.join',p,{code:s.session.code,role});
 const save=async(redlion,set)=>{const s=await adm('settings');return adm('settings.save',{announcement:s.announcement,online:s.online,defaults:s.defaults,play:s.play,...(redlion?{access:{redlion,set}}:{})})};
 const night=(id,game,pids,win=0)=>store.saveNight({id,ref:'r'+id,kind:'online',started_at:'2027-01-01T20:00:00Z',ended_at:'2027-01-01T22:00:00Z',settings:{startCredits:1000,buyIn:100,...(game?{game}:{})},pids,winner:0,
  players:pids.map((pid,i)=>({pid,name:'P'+i,credits:i?900:1100,net:i?-100:100})),games:[{no:1,winners:[win],pot:200,rounds:1,sat:[],credits:[1000,1000],history:[{round:1,how:'close',rows:[{i:0,win:win===0,label:'x',total:1,off:1,did:[]},{i:1,win:win===1,label:'x',total:2,off:2,did:[]}]}]}]});
 // everyone, as it is today
 ok('everyone to start with, guests too',await has()&&await has(ann)&&(await host(ann)).session);
 await night('n1','redlion',[fin.pid,eve.pid]);
 // chosen players
 let r=await save('selected',{[bob.pid]:true});ok('switched to chosen players',r.access.redlion==='selected',r);
 ok('whoever had played it keeps it',(await rec(fin)).by==='played'&&await has(eve)&&await has(bob));
 ok('others and guests no longer have it',!await has()&&!await has(cat)&&!await has(table)&&!await has({pid:bob.pid,key:'wrong'}));
 ok('nothing else is sent to a phone',JSON.stringify((await api('site.get',cat)).access)==='{"redlion":false}'&&!('access' in (await api('profile.get',bob)).profile));
 r=await host(cat);ok('no access: can’t host',r.status===403&&r.code==='invite',r);
 ok('but can host the others',(await host(cat,{settings:{game:'shift'}})).session&&(await host(cat,{settings:{}})).session);
 ok('a Table Screen hosts for its own device’s player only',(await host(table,{role:'table'})).status===403&&(await host(table,{role:'table',owner:cat})).status===403&&(await host(table,{role:'table',owner:{pid:bob.pid,key:'x'}})).status===403&&(await host(table,{role:'table',owner:bob})).session);
 // joining
 const room=await host(bob);
 r=await join(table,room,'table');ok('a Table Screen joins and gets nothing',r.session&&!r.added);
 r=await join(cat,room);ok('joining by code lets a player in',r.added==='redlion'&&await has(cat)&&(await rec(cat)).from==='Bob',r);
 ok('once only',!(await join(cat,room)).added);
 ok('and they can host, and pass it on',(r=await host(cat)).session&&(await join(dev,r)).added==='redlion'&&(await rec(dev)).from==='Cat');
 // taken away
 ok('an admin takes it away',(await adm('player.access',{id:cat.pid,on:false})).ok&&!await has(cat)&&(await host(cat)).status===403);
 r=await api('lobby.start',bob,{sid:room.session.id});ok('a game under way carries on',r.state&&(await api('session.view',cat,{sid:room.session.id})).state);
 r=await join(cat,await host(bob));ok('joining again plays that game and no more',r.session&&!r.added&&!await has(cat));
 ok('a switch to a player in the lobby counts too',await(async()=>{const a=await mk('Gus'),rm=await host(bob);await join(table,rm,'table');const x=await api('lobby.switch',table,{sid:rm.session.id,other:a});return x.added==='redlion'&&await has(a)})());
 await adm('player.access',{id:cat.pid,on:true});ok('and can give it back',await has(cat)&&(await rec(cat)).by==='admin');
 // three choices (v0.4.38)
 const ned=await mk('Ned'),st=(p,state)=>adm('player.access',{id:p.pid,state});
 ok('a new player starts on Unlocks When They Join',(await adm('player',{id:ned.pid})).player.lion===null&&(await adm('player',{id:ned.pid})).lionJoin&&(await adm('players',{q:''})).lionJoin);
 await st(ned,'off');ok('Off: joining adds nothing',!(await join(ned,await host(bob))).added&&!await has(ned)&&(await rec(ned)).on===false);
 await st(ned,'join');ok('Unlocks When They Join: nothing recorded, still hidden',(await store.getProfile(ned.pid)).access===null&&!await has(ned)&&(await host(ned)).status===403);
 ok('and the next join unlocks it',(await join(ned,await host(bob))).added==='redlion'&&await has(ned));
 await st(ned,'join');ok('from On it is hidden again',!await has(ned));await st(ned,'on');ok('On',await has(ned));
 ok('a wrong choice changes nothing',(await st(ned,'toString')).status===400&&await has(ned));
 await save('selected',{[ned.pid]:false});ok('unticked in the list: unlocks when they join, not Off',(await rec(ned))===undefined&&(await join(ned,await host(bob))).added==='redlion');
 await st(ned,'off');await save('selected',{[bob.pid]:true});ok('saving the list leaves Off alone',(await rec(ned)).on===false);
 await save('selected',{[ned.pid]:false});ok('even when it is sent as not ticked',(await rec(ned)).on===false);
 // saving settings
 await save();ok('an older admin page leaves the choice alone',(await adm('settings')).access.redlion==='selected'&&await has(bob));
 r=await save('selected',{[dev.pid]:false});ok('only changed ticks are saved',!await has(dev)&&await has(cat)&&(await rec(cat)).by==='admin');
 ok('a wrong choice is refused',(await save('friends')).status===400);
 // stats, nights and achievement totals
 const hal=await mk('Hal');await night('n2',null,[hal.pid,bob.pid]);
 r=await api('nights.list',hal);ok('More Stats never mentions it to someone who has never had it',!r.others.redlion&&!r.all.byGame.some(g=>g.game==='redlion')&&r.others.spike,Object.keys(r.others));
 ok('and it is there for someone who has it',(await api('nights.list',bob)).others.redlion);
 const tot=async p=>{await api('profile.get',p);return (await api('profile.get',p)).profile.achievements.total};
 ok('9 secrets with it, 8 without',await tot(hal)===8&&await tot(bob)===9,[await tot(hal),await tot(bob)]);
 await adm('player.access',{id:fin.pid,on:false});r=await api('nights.list',fin);ok('turned off after playing: past nights and stats stay',r.nights.length===1&&r.others.redlion.nights===1);
 ok('and so do earned achievements',(await api('profile.get',fin)).profile.achievements.got['pride-leader'].length===1);
 await night('n3',null,[hal.pid,bob.pid]);await night('n4','shift',[hal.pid,bob.pid]);await night('n5','spike',[hal.pid,bob.pid]);{const p=await store.getProfile(hal.pid);await store.updateProfile(hal.pid,{achievements:Object.assign(p.achievements,{t:null})})}
 await api('profile.get',hal);r=(await api('profile.get',hal)).profile.achievements;ok('All-Rounder needs no Red Lion Shift',r.got['all-rounder']&&!r.secrets.length,r);
 // Table Top: linked by code, then a night sent, and a night claimed later
 const ivy=await mk('Ivy'),jo=await mk('Jo');
 const acts=ps=>[{type:'START',variant:'redlion',version:'0.4.37',players:ps,settings:L.DEFAULTS},{type:'FLIP',result:0}];
 const tt=async(owner,guest)=>{const t=await api('tt.open',owner);if(guest){const k=await api('tt.link',owner,{gid:t.gid,seat:1});await api('link.confirm',guest,{code:k.link.code})}
  const x=await api('tt.result',owner,{gid:t.gid,actions:acts([{name:'A',pid:owner.pid},{name:'B',pid:guest?guest.pid:null}])});return {t,x}};
 r=await tt(bob,ivy);ok('a player linked at Table Top is let in when the night is sent',r.x.ok&&await has(ivy)&&(await rec(ivy)).from==='Bob',r.x);
 r=await tt(hal,jo);ok('not from a phone that doesn’t have it, and the night still counts',r.x.ok&&!await has(jo)&&!await has(hal),r.x);
 r=await tt(bob);const c=await api('tt.claim',bob,{gid:r.t.gid,seat:1});await api('claim.confirm',jo,{code:c.code});ok('claiming a night lets a guest in',await has(jo),c);
 // merging, clearing and restoring
 const kit=await mk('Kit'),lou=await mk('Lou');await adm('player.merge',{from:jo.pid,to:kit.pid});ok('merged: the player kept has it',await has(kit));
 await adm('player.merge',{from:lou.pid,to:bob.pid});ok('merging someone without it takes nothing away',await has(bob));
 const all=await adm('players',{q:''}),one=await adm('player',{id:bob.pid});ok('the admin sees who has it',all.players.find(p=>p.id===bob.pid).lion.on&&all.players.find(p=>p.id===hal.pid).lion===null&&one.player.lion.on&&one.lionTo==='selected');
 for(const s of await store.listSessions({live:true}))await adm('game.end',{id:s.id});
 const b=await adm('backup');b.tables.profiles.forEach(p=>{delete p.access});r=await adm('restore',{backup:b,mode:'all',dry:false});ok('an older backup keeps who has it now',r.status===200&&await has(bob)&&!await has(hal),r);
 await save('all');ok('back to everyone',await has()&&await has(hal)&&(await rec(hal))===undefined);
 // before the database has the column
 const s2=memoryStore(),c2=createCore(s2,E),a2=createAdmin(s2,E,c2),ins=s2.insertProfile.bind(s2);s2.insertProfile=async d=>{const p=await ins(d);delete p.access;const raw=s2.getProfile;return p};const gp=s2.getProfile.bind(s2);s2.getProfile=async i=>{const p=await gp(i);if(p)delete p.access;return p};const up=s2.updateProfile.bind(s2);s2.updateProfile=async(i,d)=>{if('access' in d)throw new Error('no column');return up(i,d)};
 const q=async(op,who,x={})=>(await c2.handle({games:G,...x,op,...(who||{})},{})).body,m1=await q('profile.save',null,{name:'A',colour:'#e0525a'}),m2=await q('profile.save',null,{name:'B',colour:'#e0525a'}),w=m=>({pid:m.pid,key:m.key});
 r=await q('session.create',w(m1),{role:'player',settings:{game:'redlion'}});r=await q('session.join',w(m2),{code:r.session.code,role:'player'});ok('without the column everything plays as before',r.session&&!r.added&&(await a2.handle({op:'player',id:m1.pid},{})).body.player.lion===undefined,r);
 console.log('ERRORS',JSON.stringify(ERRORS));
})();
