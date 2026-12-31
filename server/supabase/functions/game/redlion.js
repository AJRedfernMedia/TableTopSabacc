/* ============================================================
   Sabacc Datapad: the Red Lion Shift rules (v0.4.5, Table Top).
   AJ's pub version of Coruscant Shift, always its own game. Kept apart
   from engine.js and shift.js; it borrows only shift.js's card helpers.
   reduce(state, action) is pure, and random values (who deals first,
   the Shift dice, the Spike dice) arrive inside the action.

   One game is one deal: Two cards each, the target roll, then three
   draws (add, swap or stay). The dealer rolls the two Spike dice after
   the first and second draws. If they match, every hand is binned and
   the same number of cards is dealt again. The target never changes.
   With Betting On there is also one bet after each of the first two draws, before the Spike dice: The
   first player bets credits or folds, and everyone else matches or folds. Bets go into the pot. With
   Betting Off nobody bets or folds. The winner takes the pot.
   ============================================================ */
(function(root){
"use strict";
const S=typeof module!=='undefined'&&module.exports?require('./shift.js'):root.ShiftEngine;
const VERSION='0.1.0', DEAL=2, DRAWS=3, MOVES=['add','swap','stay'];
const {GOLD,SUITS,total,canAdd,ofSuit,owed,toCome}=S, UNIT=25;
const clone=o=>o==null?o:JSON.parse(JSON.stringify(o));
const isN=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi;
const canPlay=(s,i)=>s.players[i].credits>=s.settings.buyIn&&!s.players[i].left;
const live=g=>g.order.filter(i=>!g.ps[i].fold);
const actor=g=>g.phase==='draw'||g.phase==='bet'?g.order[g.pos]:null;
/* bets go up in 25s, to half the buy-in (at least 25). Nobody is asked for more than the poorest player still in can cover */
const betMax=s=>Math.max(UNIT,Math.floor(s.settings.buyIn/2/UNIT)*UNIT);
const units=n=>Math.max(0,Math.floor(n/UNIT)*UNIT);
const betCap=s=>Math.min(betMax(s),...live(s.game).map(i=>units(s.players[i].credits)));
/* the most a bet can go up by, when the admin portal allows One Raise */
const raiseCap=s=>{const g=s.game;return s.settings.betting&&s.settings.raise&&g.bet&&g.raised==null?units(Math.min(betMax(s)-g.bet,...live(g).map(i=>s.players[i].credits-owed(g,i)))):0};
/* a hand's card numbers, biggest first, plus or minus alike: the last tie-break compares these in turn */
const values=cards=>cards.map(c=>Math.abs(c.v)).sort((a,b)=>b-a);
const higher=(a,b)=>{for(let i=0;i<Math.max(a.length,b.length);i++){const d=(a[i]||0)-(b[i]||0);if(d)return d}return 0};
const dealerFrom=(s,from,inn)=>{const n=inn.length;for(let k=1;k<=n;k++){const i=(from+k)%n;if(inn[i])return i}return from};
function newGame(s,last){
 const st=s.settings,inn=s.players.map((p,i)=>canPlay(s,i)),n=inn.filter(Boolean).length;
 s.players.forEach((p,i)=>{if(inn[i])p.credits-=st.buyIn});
 /* q.keep is the number of cards in the hand (the same name as shift.js, so both games share the card entry screen) */
 s.game={no:s.night.games.length+1,n,pot:st.buyIn*n,coin:null,dealer:null,round:1,phase:'coin',order:[],pos:0,draw:0,
  target:null,spike:null,rolls:[],tied:null,events:[],results:null,winners:null,over:false,history:[],
  bet:null,raised:null,noBet:false,
  ps:s.players.map((p,i)=>({out:!inn[i],sitOut:!inn[i],fold:false,acted:false,put:0,paid:0,keep:0,did:[],ready:false,cards:[],suits:null}))};
 if(last!=null)deal(s,dealerFrom(s,last,inn));   /* the deal moves to the left each game; only the first is spun for */
}
function deal(s,d){
 const g=s.game,n=g.ps.length;g.dealer=d;g.phase='deal';g.order=[];
 for(let k=1;k<=n;k++){const i=(d+k)%n;if(!g.ps[i].out)g.order.push(i)}
 g.order.forEach(i=>g.ps[i].keep=DEAL);
}
const first=g=>g.order.indexOf(live(g)[0]);
function startDraw(g){g.phase='draw';g.draw++;g.pos=first(g);g.spike=null;g.order.forEach(i=>g.ps[i].ready=false)}
function startBet(s){
 const g=s.game;g.bet=null;g.raised=null;g.noBet=!betCap(s);if(g.noBet){g.phase='spike';return}   /* someone has no credits left to bet, so it goes straight to the dice */
 g.phase='bet';g.pos=first(g);g.ps.forEach(q=>{q.put=0;q.acted=false})}
function nextBet(s){
 const g=s.game,l=live(g);if(l.length===1)return award(s,l[0],'fold');
 const n=toCome(g)[0];if(n==null)g.phase='spike';else g.pos=g.order.indexOf(n)}
function pay(s,i,n){s.players[i].credits-=n;s.game.pot+=n;s.game.ps[i].paid+=n}
const matched=g=>!!g.spike&&g.spike[0]===g.spike[1];
const allReady=g=>live(g).every(i=>g.ps[i].ready);
function score(s){
 const g=s.game,off=i=>Math.abs(total(g.ps[i])-g.target.v),pick=(l,f)=>{const m=Math.max(...l.map(f));return l.filter(i=>f(i)===m)};
 let l=pick(live(g),i=>-off(i));if(l.length===1)return award(s,l[0],'close');
 l.forEach(i=>g.ps[i].suits=ofSuit(g.ps[i].cards,g.target.suit));
 l=pick(l,i=>g.ps[i].suits);if(l.length===1)return award(s,l[0],'suits');
 l=pick(l,i=>g.ps[i].keep);if(l.length===1)return award(s,l[0],'cards');
 const v=i=>values(g.ps[i].cards),top=l.reduce((a,i)=>higher(v(i),v(a))>0?i:a);l=l.filter(i=>!higher(v(i),v(top)));
 if(l.length===1)return award(s,l[0],'high');
 g.phase='tie';g.tied=l;
}
/* how: 'fold' (everyone else folded), 'close' (nearest the target), 'suits' (most of the target shape), 'cards' (most cards), 'high' (higher cards), 'draw' (the card draw) */
function award(s,w,how){
 const g=s.game;
 const rows=g.order.map(i=>{const q=g.ps[i],t=total(q);const seen=how!=='fold'&&!q.fold;return {i,win:i===w,fold:!!q.fold,cards:clone(q.cards),n:q.keep,total:seen?t:null,off:seen?Math.abs(t-g.target.v):null,suits:q.suits,did:q.did.slice(),paid:q.paid||0}});
 g.results={rows,how};g.phase='result';g.winners=[w];g.over=true;
 s.players[w].credits+=g.pot;s.players[w].wins++;g.order.forEach(i=>s.players[i].played=(s.players[i].played||0)+1);
 g.history.push({round:1,dealer:g.dealer,target:clone(g.target),how,rolls:clone(g.rolls),rows:clone(rows)});
 s.night.games.push({no:g.no,winners:[w],pot:g.pot,rounds:1,matches:g.rolls.filter(r=>r[0]===r[1]).length,history:clone(g.history),credits:s.players.map(p=>p.credits),sat:g.ps.map(q=>!!q.sitOut)});
}
function reduce(s0,a){
 const s=clone(s0),g=s&&s.game;
 if(a.type==='START'){
  const n={v:3,variant:'redlion',version:VERSION,mode:a.mode||'duo',screen:'game',settings:clone(a.settings),
   players:a.players.map(p=>({name:p.name,pid:p.pid||null,credits:a.settings.startCredits,colour:p.colour,avatar:p.avatar||null,wins:0,played:0})),night:{games:[]},game:null,ended:null};
  newGame(n);return n}
 if(!s)return s0;
 if(a.type==='END_NIGHT'){
  if(s.screen==='final')return s0;let note=null;
  if(g&&!g.over){s.players.forEach((p,i)=>{if(!g.ps[i].sitOut)p.credits+=s.settings.buyIn+(g.ps[i].paid||0)});note=`Game ${g.no} was stopped early, so its buy-ins${s.settings.betting?' and bets':''} were returned.`}
  s.game=null;s.screen='final';s.ended=note;return s}
 if(!g)return s0;
 const q=g.ps[a.seat],mine=!!q&&g.order.includes(a.seat)&&!q.fold,ph=g.phase;
 switch(a.type){
 case 'FLIP':if(ph!=='coin'||g.coin!=null||!g.ps[a.result]||g.ps[a.result].out)return s0;g.coin=a.result;return s;
 case 'COIN_OK':if(ph!=='coin'||g.coin==null)return s0;deal(s,g.coin);return s;
 case 'DEALT':if(ph!=='deal')return s0;g.phase='roll';return s;
 case 'DICE':if(ph!=='roll'||!GOLD.includes(a.v)||!SUITS.includes(a.suit))return s0;g.target={v:a.v,suit:a.suit};g.phase='aim';return s;
 case 'AIMED':if(ph!=='aim'||!mine||q.ready)return s0;q.ready=true;if(allReady(g))startDraw(g);return s;   /* everyone has seen the target */
 case 'MOVE':
  if(ph!=='draw'||actor(g)!==a.seat||!MOVES.includes(a.m))return s0;
  q.did.push(a.m);if(a.m==='add')q.keep++;
  do g.pos++;while(g.pos<g.order.length&&g.ps[g.order[g.pos]].fold);
  if(g.pos>=g.order.length){g.pos=0;g.order.forEach(i=>g.ps[i].ready=false);if(g.draw>=DRAWS)g.phase='reveal';else if(s.settings.betting)startBet(s);else g.phase='spike'}
  return s;
 case 'STAY':{   /* the first bet, or matching it */
  if(ph!=='bet'||actor(g)!==a.seat)return s0;
  if(g.bet==null){if(!isN(a.n,UNIT,betCap(s))||a.n%UNIT)return s0;g.bet=a.n}
  pay(s,a.seat,owed(g,a.seat));q.put=g.bet;q.acted=true;nextBet(s);return s}
 case 'RAISE':   /* a.n is how much more than the bet */
  if(ph!=='bet'||actor(g)!==a.seat||!isN(a.n,UNIT,raiseCap(s))||a.n%UNIT)return s0;
  pay(s,a.seat,owed(g,a.seat)+a.n);g.bet+=a.n;g.raised=a.seat;q.put=g.bet;q.acted=true;nextBet(s);return s;
 case 'FOLD':if(ph!=='bet'||actor(g)!==a.seat)return s0;q.fold=true;nextBet(s);return s;
 case 'SPIKE':if(ph!=='spike'||g.spike||!isN(a.a,1,6)||!isN(a.b,1,6))return s0;g.spike=[a.a,a.b];g.rolls.push([a.a,a.b]);return s;
 /* no match: one tap moves on. A match: everyone taps once they have their new cards */
 case 'GO':if(ph!=='spike'||!g.spike||!(mine||(q&&a.seat===g.dealer&&!matched(g)))||q.ready)return s0;q.ready=true;if(!matched(g)||allReady(g))startDraw(g);return s;
 case 'CHANGE':if(ph!=='reveal'||!mine||!q.ready||S.shut(g,q))return s0;q.ready=false;return s;
 case 'CARD':if(ph!=='reveal'||!mine||q.ready||!isN(a.v,-10,10)||q.cards.length>=q.keep||!canAdd(q,a.v,a.s))return s0;
  q.cards.push(a.v===0?{v:0,s:null}:{v:a.v,s:a.s});return s;
 case 'UNCARD':if(ph!=='reveal'||!mine||q.ready||!isN(a.i,0,q.cards.length-1))return s0;q.cards.splice(a.i,1);return s;
 case 'LOCK':if(ph!=='reveal'||!mine||q.ready||q.cards.length!==q.keep)return s0;q.ready=true;if(allReady(g)&&!S.deckStop(s,live(g),true))score(s);return s;
 case 'HIGH':if(ph!=='tie'||!g.tied.includes(a.seat))return s0;award(s,a.seat,'draw');return s;
 case 'NEXT':if(ph!=='result')return s0;g.phase='over';return s;
 case 'NEW_GAME':if(ph!=='over'||s.players.filter((p,i)=>canPlay(s,i)).length<2)return s0;newGame(s,g.dealer);return s;
 }
 return s0;
}
function withRandom(s,a,rnd){
 const g=s&&s.game,b=Object.assign({},a);
 if(a.type==='FLIP'&&g){const l=g.ps.map((p,i)=>i).filter(i=>!g.ps[i].out);b.result=l[rnd(l.length)]}
 if(a.type==='DICE'){b.v=GOLD[rnd(6)];b.suit=SUITS[rnd(3)]}
 if(a.type==='SPIKE'){b.a=1+rnd(6);b.b=1+rnd(6)}
 return b;
}
/* undo never takes back dice, so neither the target nor the Spike dice can be rolled again */
function undoesRoll(prev,cur){const a=cur&&cur.game,b=prev&&prev.game;return S.undoesCheck(a,b)||!!(a&&b&&a.no===b.no&&((a.target&&!b.target)||a.rolls.length>b.rolls.length))}
/* what one phone may see online: the number of cards in every hand is public, but cards stay hidden until everyone locks in */
function viewFor(s,seats){
 const v=clone(s),g=v&&v.game;if(g&&g.phase==='reveal')g.ps.forEach((q,i)=>{if(!seats.includes(i))q.cards=[]});
 return v}
const api={VERSION,DEAL,DRAWS,MOVES,UNIT,betMax,betCap,raiseCap,owed,toCome,live,actor,matched,values,reduce,withRandom,undoesRoll,viewFor,DEFAULTS:{startCredits:1000,buyIn:100,betting:true,raise:false,colours:'gold'}};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.RedLionEngine=api;
})(typeof globalThis!=='undefined'?globalThis:this);
