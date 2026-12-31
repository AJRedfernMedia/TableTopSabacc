/* ============================================================
   Sabacc Datapad: the Corellian Spike rules (v0.4.15, Table Top).
   Kept apart from the other games; it borrows only shift.js's betting helpers.
   reduce(state, action) is pure, and random values (who deals first,
   the Spike dice) arrive inside the action.

   One game is one deal: Two cards each, then three rounds.
   settings.rules:
   full   The printed Galaxy's Edge sheet. Each round is a turn (gain, trade [the sheet's Gain, discarding first],
          swap, stand or junk) and the dice. If the dice match, everyone still in
          replaces their whole hand with the same number of cards. The best
          named hand wins. With Betting On there is also a bet before the dice,
          and a Sabacc Pot that only a winning hand of exactly zero takes. It
          carries over until then. Betting Off plays the sheet exactly.
   basic  AJ's version: Gain, trade or stand, dice after the first two rounds
          only, and no named hands or bets. Closest to zero wins, then most
          cards, then the highest card.
   ============================================================ */
(function(root){
"use strict";
const S=typeof module!=='undefined'&&module.exports?require('./shift.js'):root.ShiftEngine;
const VERSION='0.1.0', DEAL=2, ROUNDS=3, MOVES=['gain','trade','swap','stand','junk'], BASIC=['gain','trade','stand'], UNIT=25;
const {total,owed,toCome}=S;
const clone=o=>o==null?o:JSON.parse(JSON.stringify(o));
const isN=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi;
const units=n=>Math.max(0,Math.floor(n/UNIT)*UNIT);
/* half the buy-in, in 25s: what each player puts in the Sabacc Pot, and the most anyone can bet in a round */
const half=st=>Math.max(UNIT,units(st.buyIn/2)), betMax=s=>half(s.settings);
const full=st=>st.rules!=='basic', sabIn=st=>full(st)&&st.betting?half(st):0, stake=st=>st.buyIn+sabIn(st);
const canPlay=(s,i)=>s.players[i].credits>=stake(s.settings)&&!s.players[i].left;
const live=g=>g.order.filter(i=>!g.ps[i].fold);
const actor=g=>g.phase==='draw'||g.phase==='bet'?g.order[g.pos]:null;
/* nobody is asked for more than the poorest player still in can cover, so there are no side pots */
const betCap=s=>Math.min(betMax(s),...live(s.game).map(i=>units(s.players[i].credits)));
const raiseCap=s=>{const g=s.game;return s.settings.betting&&s.settings.raise&&g.bet&&g.raised==null?units(Math.min(betMax(s)-g.bet,...live(g).map(i=>s.players[i].credits-owed(g,i)))):0};
/* any deck has three of each number, plus and minus, and two Sylops. The shapes never matter in this game */
const canAdd=(q,v)=>isN(v,-10,10)&&q.cards.filter(c=>c.v===v).length<(v?3:2);

/* ---------- hands ----------
   In order, best first. A pair, three or four of a kind means the same number, plus or minus */
const HANDS=['Pure Sabacc','Full Sabacc','Fleet','Yee-Haa','Rhylet','Squadron','Gee Whiz','Straight Khyron','Banthas Wild','Rule of Two','Sabacc','Sabacc','Nulrhek'];
function rank(cards){
 const v=cards.map(c=>c.v),t=v.reduce((a,b)=>a+b,0),z=v.filter(x=>!x).length,n={};
 v.forEach(x=>{if(x)n[Math.abs(x)]=(n[Math.abs(x)]||0)+1});
 const nums=Object.keys(n).map(Number).sort((a,b)=>a-b),of=k=>nums.filter(x=>n[x]>=k),low=l=>l.map(x=>-x);
 const pos=v.filter(x=>x>0),rest=[v.length,pos.reduce((a,b)=>a+b,0),Math.max(0,...pos)];
 const is=(r,tie)=>({r,name:HANDS[r-1],total:t,tie:(tie||[]).concat(rest)});
 if(t)return is(13,[-Math.abs(t),t>0?1:0]);
 const run=nums.find(x=>n[x+1]&&n[x+2]&&n[x+3]),two=of(2),three=of(3),four=of(4);
 if(z===2&&v.length===2)return is(1);
 if(z&&four.length)return four[0]===10?is(2):is(3,low(four));
 if(z&&two.length)return is(4,low(two.slice(0,1)));
 /* Rhylet: three cards of one sign and a pair of the other. Any other three and pair is Banthas Wild */
 if(three.length&&two.length>1&&three.some(x=>[1,-1].some(k=>v.filter(y=>y===k*x).length===3)))return is(5,low(three));
 if(four.length)return is(6,low(four));
 if(v.length===5&&nums.join()==='1,2,3,4,10')return is(7);
 if(run)return is(8,[-run]);
 if(three.length)return is(9,low(three));
 if(two.length>1)return is(10,low(two));
 if(two.length)return is(11,low(two));
 return is(12);
}
/* above 0 if a beats b, 0 if only a card draw can split them */
function better(a,b){if(a.r!==b.r)return b.r-a.r;for(let i=0;i<a.tie.length;i++)if(a.tie[i]!==b.tie[i])return a.tie[i]-b.tie[i];return 0}

/* Basic Rules: closest to zero, then most cards, then the highest card (plus or minus alike), then the next highest */
function rankBasic(cards){const v=cards.map(c=>c.v),t=v.reduce((a,b)=>a+b,0);return {r:1,name:null,total:t,tie:[-Math.abs(t),v.length].concat(v.map(Math.abs).sort((a,b)=>b-a))}}
const rankFor=(st,cards)=>(full(st)?rank:rankBasic)(cards);
const lastDice=st=>full(st)?ROUNDS:ROUNDS-1;
const dealerFrom=(s,from,inn)=>{const n=inn.length;for(let k=1;k<=n;k++){const i=(from+k)%n;if(inn[i])return i}return from};
function newGame(s,last){
 const st=s.settings,inn=s.players.map((p,i)=>canPlay(s,i)),n=inn.filter(Boolean).length,sab=sabIn(st);
 s.players.forEach((p,i)=>{if(inn[i])p.credits-=st.buyIn+sab});
 s.game={no:s.night.games.length+1,n,pot:st.buyIn*n,sabacc:(s.night.sabacc||0)+sab*n,carried:s.night.sabacc||0,took:0,coin:null,dealer:null,round:1,phase:'coin',order:[],pos:0,draw:0,
  spike:null,rolls:[],tied:null,events:[],results:null,winners:null,over:false,history:[],bet:null,raised:null,noBet:false,
  ps:s.players.map((p,i)=>({out:!inn[i],sitOut:!inn[i],fold:false,acted:false,put:0,paid:0,keep:0,did:[],ready:false,cards:[]}))};
 if(last!=null)deal(s,dealerFrom(s,last,inn));
}
function deal(s,d){
 const g=s.game,n=g.ps.length;g.dealer=d;g.phase='deal';g.order=[];
 for(let k=1;k<=n;k++){const i=(d+k)%n;if(!g.ps[i].out)g.order.push(i)}
 g.order.forEach(i=>g.ps[i].keep=DEAL);
}
const first=g=>g.order.indexOf(live(g)[0]);
const unready=g=>g.order.forEach(i=>g.ps[i].ready=false);
function startDraw(g){g.phase='draw';g.draw++;g.pos=first(g);g.spike=null;unready(g)}
function toDice(g){g.phase='spike';g.spike=null;unready(g)}
function startBet(s){
 const g=s.game;g.bet=null;g.raised=null;g.noBet=!betCap(s);if(g.noBet)return toDice(g);
 g.phase='bet';g.pos=first(g);g.ps.forEach(q=>{q.put=0;q.acted=false})}
function nextBet(s){
 const g=s.game,l=live(g);if(l.length===1)return award(s,l[0],'fold');
 const n=toCome(g)[0];if(n==null)toDice(g);else g.pos=g.order.indexOf(n)}
function afterDraw(s){const g=s.game;g.pos=0;if(s.settings.betting)startBet(s);else if(g.draw>lastDice(s.settings)){g.phase='reveal';unready(g)}else toDice(g)}
function afterDice(g){if(g.draw>=ROUNDS){g.phase='reveal';unready(g)}else startDraw(g)}
function pay(s,i,n){s.players[i].credits-=n;s.game.pot+=n;s.game.ps[i].paid+=n}
const matched=g=>!!g.spike&&g.spike[0]===g.spike[1];
const allReady=g=>live(g).every(i=>g.ps[i].ready);
function score(s){
 const g=s.game,h=i=>rankFor(s.settings,g.ps[i].cards);let top=live(g)[0];
 live(g).forEach(i=>{if(better(h(i),h(top))>0)top=i});
 const l=live(g).filter(i=>!better(h(i),h(top)));
 if(l.length===1)return award(s,l[0],'hand');
 g.phase='tie';g.tied=l;
}
/* how: 'fold' (everyone else junked), 'hand' (the best hand), 'draw' (the card draw) */
function award(s,w,how){
 const g=s.game,seen=q=>how!=='fold'&&!q.fold;
 const rows=g.order.map(i=>{const q=g.ps[i],k=seen(q)?rankFor(s.settings,q.cards):null;return {i,win:i===w,fold:!!q.fold,cards:clone(q.cards),n:q.keep,total:k?k.total:null,rank:k&&k.name?k.r:null,hand:k?k.name:null,did:q.did.slice(),paid:q.paid}});
 g.took=how!=='fold'&&total(g.ps[w])===0?g.sabacc:0;s.night.sabacc=g.sabacc-g.took;
 g.results={rows,how,took:g.took};g.phase='result';g.winners=[w];g.over=true;
 s.players[w].credits+=g.pot+g.took;s.players[w].wins++;g.order.forEach(i=>s.players[i].played=(s.players[i].played||0)+1);
 g.history.push({round:1,dealer:g.dealer,how,rolls:clone(g.rolls),took:g.took,rows:clone(rows)});
 s.night.games.push({no:g.no,winners:[w],pot:g.pot,sabacc:g.took,rounds:1,matches:g.rolls.filter(r=>r[0]===r[1]).length,history:clone(g.history),credits:s.players.map(p=>p.credits),sat:g.ps.map(q=>!!q.sitOut)});
}
const cr=n=>Number(n).toLocaleString('en-GB');
function endNight(s){
 const g=s.game,notes=[];let left=s.night.sabacc||0;
 if(g&&!g.over){const st=s.settings;s.players.forEach((p,i)=>{if(!g.ps[i].sitOut)p.credits+=stake(st)+g.ps[i].paid});
  notes.push(`Game ${g.no} was stopped early, so its buy-ins${st.betting?' and bets':''} were returned.`)}
 if(left){const n=s.players.length,each=Math.floor(left/n);s.players.forEach((p,i)=>p.credits+=each+(i<left-each*n?1:0));
  notes.push(`Nobody won the last Sabacc Pot, so its ${cr(left)} credits were shared equally.`)}
 s.night.sabacc=0;s.game=null;s.screen='final';s.ended=notes.join(' ')||null;return s;
}
function reduce(s0,a){
 const s=clone(s0),g=s&&s.game;
 if(a.type==='START'){
  const n={v:3,variant:'spike',version:VERSION,mode:a.mode||'duo',screen:'game',settings:clone(a.settings),
   players:a.players.map(p=>({name:p.name,pid:p.pid||null,credits:a.settings.startCredits,colour:p.colour,avatar:p.avatar||null,wins:0,played:0})),night:{games:[],sabacc:0},game:null,ended:null};
  if(!full(n.settings))n.settings.betting=false;   /* Basic Rules never bet */
  newGame(n);return n}
 if(!s)return s0;
 if(a.type==='END_NIGHT')return s.screen==='final'?s0:endNight(s);
 if(!g)return s0;
 const q=g.ps[a.seat],mine=!!q&&g.order.includes(a.seat)&&!q.fold,ph=g.phase;
 switch(a.type){
 case 'FLIP':if(ph!=='coin'||g.coin!=null||!g.ps[a.result]||g.ps[a.result].out)return s0;g.coin=a.result;return s;
 case 'COIN_OK':if(ph!=='coin'||g.coin==null)return s0;deal(s,g.coin);return s;
 case 'DEALT':if(ph!=='deal')return s0;startDraw(g);return s;
 case 'MOVE':
  if(ph!=='draw'||actor(g)!==a.seat||!(full(s.settings)?MOVES:BASIC).includes(a.m))return s0;
  q.did.push(a.m);if(a.m==='gain')q.keep++;
  if(a.m==='junk'){q.fold=true;if(live(g).length===1){award(s,live(g)[0],'fold');return s}}
  do g.pos++;while(g.pos<g.order.length&&g.ps[g.order[g.pos]].fold);
  if(g.pos>=g.order.length)afterDraw(s);
  return s;
 case 'STAY':{   /* the first bet, or matching it. With no bet yet, a.n of 0 is a check */
  if(ph!=='bet'||actor(g)!==a.seat)return s0;
  if(g.bet==null){if(a.n!==0&&(!isN(a.n,UNIT,betCap(s))||a.n%UNIT))return s0;if(a.n)g.bet=a.n}
  if(g.bet){pay(s,a.seat,owed(g,a.seat));q.put=g.bet}q.acted=true;nextBet(s);return s}
 case 'RAISE':
  if(ph!=='bet'||actor(g)!==a.seat||!isN(a.n,UNIT,raiseCap(s))||a.n%UNIT)return s0;
  pay(s,a.seat,owed(g,a.seat)+a.n);g.bet+=a.n;g.raised=a.seat;q.put=g.bet;q.acted=true;nextBet(s);return s;
 case 'FOLD':if(ph!=='bet'||actor(g)!==a.seat)return s0;q.fold=true;nextBet(s);return s;
 case 'SPIKE':if(ph!=='spike'||g.spike||!isN(a.a,1,6)||!isN(a.b,1,6))return s0;g.spike=[a.a,a.b];g.rolls.push([a.a,a.b]);return s;
 case 'GO':if(ph!=='spike'||!g.spike||!(mine||(q&&a.seat===g.dealer&&!matched(g)))||q.ready)return s0;q.ready=true;if(!matched(g)||allReady(g))afterDice(g);return s;
 case 'CHANGE':if(ph!=='reveal'||!mine||!q.ready||S.shut(g,q))return s0;q.ready=false;return s;
 case 'CARD':if(ph!=='reveal'||!mine||q.ready||q.cards.length>=q.keep||!canAdd(q,a.v))return s0;q.cards.push({v:a.v,s:null});return s;
 case 'UNCARD':if(ph!=='reveal'||!mine||q.ready||!isN(a.i,0,q.cards.length-1))return s0;q.cards.splice(a.i,1);return s;
 case 'LOCK':if(ph!=='reveal'||!mine||q.ready||q.cards.length!==q.keep)return s0;q.ready=true;if(allReady(g)&&!S.deckStop(s,live(g),false))score(s);return s;
 case 'HIGH':if(ph!=='tie'||!g.tied.includes(a.seat))return s0;award(s,a.seat,'draw');return s;
 case 'NEXT':if(ph!=='result')return s0;g.phase='over';return s;
 case 'NEW_GAME':if(ph!=='over'||s.players.filter((p,i)=>canPlay(s,i)).length<2)return s0;newGame(s,g.dealer);return s;
 }
 return s0;
}
function withRandom(s,a,rnd){
 const g=s&&s.game,b=Object.assign({},a);
 if(a.type==='FLIP'&&g){const l=g.ps.map((p,i)=>i).filter(i=>!g.ps[i].out);b.result=l[rnd(l.length)]}
 if(a.type==='SPIKE'){b.a=1+rnd(6);b.b=1+rnd(6)}
 return b;
}
/* undo never takes back dice */
function undoesRoll(prev,cur){const a=cur&&cur.game,b=prev&&prev.game;return S.undoesCheck(a,b)||!!(a&&b&&a.no===b.no&&a.rolls.length>b.rolls.length)}
function viewFor(s,seats){
 const v=clone(s),g=v&&v.game;if(g&&g.phase==='reveal')g.ps.forEach((q,i)=>{if(!seats.includes(i))q.cards=[]});
 return v}
const api={VERSION,DEAL,ROUNDS,MOVES,UNIT,HANDS,full,sabIn,lastDice,rankFor,half,stake,betMax,betCap,raiseCap,owed,toCome,live,actor,matched,total,rank,better,canAdd,canPlay,reduce,withRandom,undoesRoll,viewFor,DEFAULTS:{startCredits:1000,buyIn:100,rules:'full',betting:true,raise:false,colours:'gold'}};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.SpikeEngine=api;
})(typeof globalThis!=='undefined'?globalThis:this);
