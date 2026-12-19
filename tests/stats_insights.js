// v0.2.54: checks the My Stats figures worked out by server/nights.js from made-up nights.
const N=require('../server/nights.js');
const ERR=[];const ok=(n,c,x)=>{if(!c)ERR.push(n+' '+JSON.stringify(x||''))};
const me='11111111-1111-1111-1111-111111111111',bob='22222222-2222-2222-2222-222222222222';
const P=(pid,name,credits)=>({pid,name,colour:'#fff',credits,net:credits-1000});
const row=(i,label,win)=>({i,label,win});
const night=(id,day,players,winner,games)=>({id,kind:'online',ended_at:`2026-12-${day}T22:00:00Z`,players,winner,games});
const n1=night('a',10,[P(me,'AJ',1400),P(bob,'Bob',600),P(null,'Cat',1000)],0,[
 {winners:[0],pot:700,history:[
  {round:1,rows:[row(0,'Pure Sabacc',true),row(1,'Sabacc (3’s)',false),row(2,'2/5, off by 3',false)],tokens:[{by:0,token:'refund',target:null},{by:1,token:'target-tariff',target:0}]},
  {round:2,rows:[row(0,'1/2, off by 1',false),row(1,'Cheap Sabacc',true)],tokens:[]},
  {round:3,rows:[row(0,'Prime Sabacc',true),row(1,'4/6, off by 2',false)],tokens:[{by:0,token:'refund',target:null}]}]}]);
const n2=night('b',12,[P(me,'AJ',900),P(bob,'Bobby',1100)],1,[
 {winners:[1],pot:700,history:[{round:1,rows:[row(0,'Sabacc (2’s)',false),row(1,'Prime Sabacc',true)],tokens:[{by:0,token:'embargo',target:1}]}]}]);
const ins=N.insights([n2,n1],me);
ok('old fields kept',ins.nights===2&&ins.nightsWon===1&&ins.tokensPlayed===3&&ins.favouriteToken==='refund',ins);
ok('round streak',ins.streaks.rounds.best===1&&ins.streaks.rounds.current===0,ins.streaks);
ok('night streak',ins.streaks.nights.best===1&&ins.streaks.nights.current===0,ins.streaks);
ok('game streak',ins.streaks.games.best===1&&ins.streaks.games.current===0,ins.streaks);
ok('hand order',ins.hands.map(h=>h.hand).join('|')==='Pure Sabacc|Prime Sabacc|Sabacc (2’s)|Off by 1',ins.hands);
ok('best hand',ins.bestHand.hand==='Pure Sabacc'&&ins.bestHand.id==='a',ins.bestHand);
ok('best by night newest first',ins.bestByNight[0].id==='b'&&ins.bestByNight[0].hand==='Sabacc (2’s)'&&ins.bestByNight[1].hand==='Pure Sabacc',ins.bestByNight);
const refund=ins.cards.find(c=>c.id==='refund'),tt=ins.cards.find(c=>c.id==='target-tariff');
ok('cards played',refund.played===2&&refund.won===2&&ins.cards[0].id==='refund',ins.cards);
ok('cards on me',tt.onMe===1&&tt.played===0&&tt.onMeWon===1,tt);
const b=ins.rivals.find(r=>r.name==='Bobby'),c=ins.rivals.find(r=>r.name==='Cat');
ok('rival merged by profile, latest name',b&&b.met===2&&ins.rivals[0]===b,ins.rivals);
ok('rival rounds',b.rounds.w===2&&b.rounds.l===2,b);
ok('rival games',b.games.w===1&&b.games.l===1,b);
ok('rival nights',b.nights.w===1&&b.nights.l===1,b);
ok('unlinked rival',c&&!c.linked&&c.rounds.w===1&&c.games.w===1&&c.nights.w===1,c);
ok('no profile ids sent',!JSON.stringify(ins.rivals).includes(bob),ins.rivals);
ok('empty',N.insights([],me).nights===0);
console.log('ERRORS',JSON.stringify(ERR));
