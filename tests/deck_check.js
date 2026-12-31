/* The deck check in all four games (v0.4.31). Run: node tests/deck_check.js (ends with ERRORS []) */
const E=require('../src/engine.js'),SH=require('../src/shift.js'),RL=require('../src/redlion.js'),SP=require('../src/spike.js');
const {createCore,memoryStore}=require('../server/core.js'),bad=[];
const ok=(n,c)=>{console.log(c?'PASS':'FAIL',n);if(!c)bad.push(n)},C=x=>JSON.parse(JSON.stringify(x));
/* ---------- Kessel ---------- */
const act=(s,...l)=>l.reduce((x,a)=>{const n=E.reduce(x,a);if(n===x)throw Error('refused '+JSON.stringify(a));return n},s),no=(s,a)=>E.reduce(s,a)===s;
const kes=(n,deck=true)=>{const s=E.reduce(null,{type:'START',names:'ABCDEF'.slice(0,n).split(''),settings:{startCredits:1000,buyIn:100,chips:8,tokens:0,deck}});
 let t=s;for(let i=0;i<n;i++)t=act(t,{type:'READY',seat:i});t=act(t,{type:'FLIP',result:0},{type:'COIN_OK'});return rnd(t)};
const rnd=t=>{t=act(t,{type:'DEALT'});while(t.game.phase==='play')t=act(t,{type:'STAND',seat:E.activeOf(t.game)});return act(t,{type:'REVEAL'})};
const H=(seat,s,b)=>[{type:'HAND',seat,fam:'sand',card:s},{type:'HAND',seat,fam:'blood',card:b}],L=seat=>({type:'LOCK',seat}),full=(i,s,b)=>[...H(i,s,b),L(i)];
let s=act(kes(2),...full(0,'sylop',3),...full(1,'sylop',4));
ok('two Sand Sylops: nothing scored, both hands handed back',!s.game.results&&s.game.clash.length===1&&s.game.clash[0].max===1&&s.game.ps.every(p=>p.hand.fix&&!p.hand.locked));
ok('undo can’t go back past the check',E.undoesRoll(kes(2),s));
let t=act(s,L(0),L(1));ok('locking the same cards again is still stopped',!t.game.results&&t.game.clash[0].again);
t=act(s,L(0),{type:'HAND',seat:1,fam:'sand',card:2},L(1));ok('one corrected: the round is scored',t.game.results&&!t.game.clash&&t.game.results.rows.find(r=>r.win).i===0);
ok('a Sand and a Blood Sylop are both fine',!!act(kes(2),...full(0,'sylop',3),...full(1,3,'sylop')).game.results);
ok('Pure Sabacc for one player is fine',!!act(kes(2),...full(0,'sylop','sylop'),...full(1,3,3)).game.results);
t=act(t,{type:'NEXT'});t=act(rnd(t),...full(0,2,3),...full(1,'sylop',3));ok('the same Sylop again next round is fine',!!t.game.results);
ok('without the setting nothing changes',!!act(kes(2,false),...full(0,'sylop',3),...full(1,'sylop',4)).game.results);
t=act(kes(4),...[0,1,2].flatMap(i=>full(i,5,i+1)));ok('three of a number are fine, four are not',!!act(t,...full(3,4,1)).game.results&&act(t,...full(3,5,1)).game.clash[0].n===4);
t=act(kes(3),...full(0,'sylop',1),...full(1,'sylop',2),...full(2,4,4));ok('players not involved stay locked',t.game.ps[2].hand.locked&&no(t,{type:'UNLOCK',seat:2})&&no(t,...H(2,1,1)));
const v=E.publicView(t);ok('other phones never see the hands, only the card in question',v.game.ps.every(p=>p.hand.hidden&&!p.hand.sand&&!p.hand.keep)&&v.game.clash[0].card==='sylop');
/* an Impostor roll is kept, never made again */
const imp=(i,f,o,d)=>[...H(i,f==='sand'?'imp':o,f==='sand'?o:'imp'),{type:'CARDS',seat:i},{type:'ROLL',seat:i,fam:f,dice:d},{type:'DIE',seat:i,fam:f,i:0},L(i)];
s=act(kes(2),...imp(0,'blood','sylop',[5,6]),...full(1,'sylop',4));
ok('Impostor: the value stays, with no new roll or die',s.game.ps[0].hand.iv.blood===5&&no(s,{type:'CARDS',seat:9})&&no(act(s,{type:'CARDS',seat:0}),{type:'ROLL',seat:0,fam:'blood',dice:[1,1]})&&no(s,{type:'DIE',seat:0,i:1}));
t=act(s,{type:'HAND',seat:0,fam:'sand',card:3});ok('changing the other card keeps the roll',t.game.ps[0].hand.iv.blood===5&&!!act(t,L(0),L(1)).game.results);
t=act(s,{type:'HAND',seat:0,fam:'blood',card:3},{type:'HAND',seat:0,fam:'blood',card:'imp'});ok('taking the Impostor out and back can’t earn a new roll',t.game.ps[0].hand.iv.blood===5);
t=act(s,{type:'HAND',seat:0,fam:'sand',card:'imp'});ok('a newly entered Impostor needs its own roll',no(t,L(0)));
t=act(t,{type:'CARDS',seat:0},{type:'ROLL',seat:0,fam:'sand',dice:[2,4]},{type:'DIE',seat:0,fam:'sand',i:1},L(0),L(1));ok('and only that one is rolled',t.game.results.rows.find(r=>r.i===0).e.a===4&&t.game.results.rows.find(r=>r.i===0).e.b===5);
s=act(kes(4),...[0,1,2,3].flatMap(i=>imp(i,'sand',i+1,[i+1,6])));ok('four Sand Impostors are stopped',s.game.clash[0].card==='imp');
t=act(s,{type:'HAND',seat:3,fam:'sand',card:6},L(0),L(1),L(2),L(3));ok('fixed by one change, everyone else’s rolls kept',!!t.game.results&&t.game.results.rows.find(r=>r.i===1).e.a===2);
/* ---------- the 62-card games ---------- */
const other=(R,set,cards)=>{let x=R.reduce(null,{type:'START',players:cards.map((_,i)=>({name:'P'+i,colour:'#fff'})),settings:{...R.DEFAULTS,...set}});
 x.game.phase='reveal';x.game.order=cards.map((_,i)=>i);x.game.dealer=0;x.game.round=1;x.game.target={v:0,suit:'c'};x.game.draw=3;
 x.game.ps.forEach((q,i)=>Object.assign(q,{keep:cards[i].length,add:0,ready:false,cards:[],fold:false}));return enter(R,x,cards)};
const enter=(R,x,cards)=>{cards.forEach((l,i)=>{l.forEach(c=>{const n=R.reduce(x,{type:'CARD',seat:i,v:c[0],s:c[1]});if(n===x)throw Error('card refused');x=n});x=R.reduce(x,{type:'LOCK',seat:i})});return x};
for(const [n,R] of [['Coruscant Shift',SH],['Red Lion Shift',RL]]){
 let x=other(R,{deck:true},[[[5,'c'],[1,'t']],[[5,'c'],[2,'t']],[[3,'s'],[2,'c']]]);
 ok(`${n}: the same card twice is stopped`,x.game.phase==='reveal'&&x.game.clash[0].max===1&&x.game.ps[0].fix&&!x.game.ps[1].ready&&x.game.ps[2].ready);
 ok(`${n}: the third player can’t reopen`,R.reduce(x,{type:'CHANGE',seat:2})===x);
 let y=[{type:'UNCARD',seat:1,i:0},{type:'CARD',seat:1,v:5,s:'t'},{type:'LOCK',seat:1},{type:'LOCK',seat:0}].reduce(R.reduce,x);ok(`${n}: corrected, then scored`,y.game.phase==='result'&&!y.game.clash);
 ok(`${n}: same number, other shape or sign, is fine`,other(R,{deck:true},[[[5,'c'],[1,'t']],[[5,'t'],[-5,'c']]]).game.phase==='result');
 ok(`${n}: two zeros are fine, three are not`,!other(R,{deck:true},[[[0],[1,'t']],[[0],[2,'t']]]).game.clash&&other(R,{deck:true},[[[0],[0]],[[0],[2,'t']]]).game.clash[0].n===3);
 ok(`${n}: off without the setting`,!other(R,{},[[[5,'c']],[[5,'c']]]).game.clash);
 const hid=R.viewFor(x,[0]);ok(`${n}: cards stay hidden during the check`,!hid.game.ps[1].cards.length&&hid.game.ps[0].cards.length===2);
}
{const z=(...l)=>other(SP,{deck:true},l.map(h=>h.map(c=>[c])));
 ok('Corellian Spike: three of a number across hands are fine, four are not',!z([4,4],[4,1]).game.clash&&z([4,4],[4,4]).game.clash[0].n===4);
 ok('Corellian Spike: plus and minus are counted apart',!z([4,4,4],[-4,-4,-4]).game.clash);
 ok('Corellian Spike: three Sylops are stopped',z([0,0],[0,1]).game.clash[0].max===2)}
{let x=other(SH,{deck:true},[[[5,'c']],[[6,'c']]]);x=SH.reduce(x,{type:'NEXT'});ok('Coruscant Shift: a new deal starts afresh',!x.game.clash&&x.game.ps.every(q=>!q.cards.length))}
/* ---------- online: only rooms made by a page that knows the check ---------- */
(async()=>{
 const core=createCore(memoryStore(),E),call=async(op,b,w)=>(await core.handle({...b,op,...(w||{})})).body;
 const r0=await call('profile.save',{name:'Ann',colour:E.COLOURS[0]}),me={pid:r0.pid,key:r0.key,games:['shift','redlion','spike']};
 for(const deck of [true,undefined]){
  let r=await call('session.create',{role:'player',deck,settings:{deck:true}},me);ok('a room '+(deck?'with':'without')+' the check',!!r.session.settings.deck===!!deck);
  r=await call('lobby.settings',{sid:r.session.id,settings:{chips:5}},me);ok('changing the settings keeps that',!!r.session.settings.deck===!!deck&&r.session.settings.chips===5);
 }
})().catch(e=>bad.push(String(e&&e.message||e))).finally(()=>{console.log('ERRORS',JSON.stringify(bad));process.exit(bad.length?1:0)});
