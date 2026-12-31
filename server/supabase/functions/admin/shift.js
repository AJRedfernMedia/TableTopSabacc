/* ============================================================
   Sabacc Datapad: the Coruscant Shift rules (v0.4.0, Table Top).
   Kept apart from engine.js so Kessel Sabacc never changes. Same
   approach: reduce(state, action) is pure, and random values (who
   deals first, the two dice) arrive inside the action.

   One game, two sets of rules (settings.betting):
   true   Halcyon rules: chips, 1 to play each deal, and a bet or fold
          after Select and again after Improve. Most chips wins.
          settings.raise: false, later players only match or fold;
          true, one player may raise in each betting step. The bet,
          raise included, is never more than MAX_BET chips each.
   false  Printed rules: no chips. Stay in or fold after Select, and
          again after the Shift but before Improve. Most deals won wins.
   ============================================================ */
(function(root){
"use strict";
const VERSION='0.3.1';
const HAND=5, MAX_BET=3;
const GOLD=[0,0,5,-5,10,-10];   /* the gold die */
const SUITS=['c','t','s'];      /* the silver die: circle, triangle, square */
const SUIT_NAME={c:'circle',t:'triangle',s:'square'};
const clone=o=>o==null?o:JSON.parse(JSON.stringify(o));
const isN=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi;
const canPlay=(s,i)=>s.players[i].credits>=s.settings.buyIn&&!s.players[i].left;
/* still holding cards this deal, in turn order (the dealer goes last) */
const live=g=>g.order.filter(i=>!g.ps[i].fold);
const actor=g=>g.phase==='bet1'||g.phase==='bet2'?g.order[g.pos]:null;
const drawn=q=>HAND-q.keep;             /* cards discarded in the Sabacc Shift, and so drawn again */
const held=q=>q.keep+(q.add||0);        /* cards in the final selection */
/* nobody can be asked for more than the poorest player still in can cover, so there are no side pots */
const betCap=g=>Math.min(MAX_BET,...live(g).map(i=>g.ps[i].chips));
/* chips the player still has to put in to match this step's bet, and the most anyone could raise it by */
const owed=(g,i)=>(g.bet||0)-(g.ps[i].put||0);
const raiseCap=s=>{const g=s.game;return s.settings.betting&&s.settings.raise&&g.bet&&!g.raised?Math.max(0,Math.min(MAX_BET-g.bet,...live(g).map(i=>g.ps[i].chips-owed(g,i)))):0};
/* everyone who still has to choose in this betting step after the player whose turn it is, in order.
   After a raise, that includes players who had matched the smaller bet */
const toCome=g=>{const n=g.order.length,l=[];for(let k=1;k<n;k++){const i=g.order[(g.pos+k)%n],q=g.ps[i];if(!q.fold&&(!q.acted||owed(g,i)>0))l.push(i)}return l};
/* a card is {v,s}: its number and its shape. The two zeros have no shape (s is null) and count as every one */
const val=c=>typeof c==='number'?c:c.v;   /* v0.4.0 nights saved the number alone */
const total=q=>q.cards.reduce((a,c)=>a+val(c),0);
const ofSuit=(cards,s)=>cards.filter(c=>c.v===0||c.s===s).length;
const canAdd=(q,v,s)=>v===0?q.cards.filter(c=>c.v===0).length<2:SUITS.includes(s)&&!q.cards.some(c=>c.v===v&&c.s===s);
/* v0.4.31, the deck check (settings.deck), shared by all three 62-card games. It waits until everyone has locked in, so
   nobody learns what another player holds while they are still choosing. g.clash lists each card entered more often than
   the deck holds it. Everyone who entered one gets their cards back (q.fix) and the rest stay locked. Folded hands are never entered.
   shapes: false where the shapes aren't entered (Corellian Spike), so it counts three of each number */
function deckStop(s,players,shapes){
 const g=s.game,by={},again=!!g.clash;g.ps.forEach(q=>{delete q.fix});
 if(s.settings.deck)players.forEach(i=>g.ps[i].cards.forEach(c=>{const x=shapes&&c.v?c.s:null,k=c.v+(x||'');(by[k]=by[k]||{v:c.v,s:x,n:0,max:c.v===0?2:shapes?1:3,again,seats:[]}).n++;if(!by[k].seats.includes(i))by[k].seats.push(i)}));
 const l=Object.values(by).filter(c=>c.n>c.max);
 if(!l.length){delete g.clash;return false}
 g.clash=l;new Set(l.flatMap(c=>c.seats)).forEach(i=>{g.ps[i].fix=true;g.ps[i].ready=false});return true;
}
/* undo never goes back past a deck check, and a hand it left locked stays locked */
const undoesCheck=(a,b)=>!!(a&&a.clash&&!(b&&b.clash)), shut=(g,q)=>!!g.clash&&!q.fix;
function nextSeat(g,from){const n=g.ps.length;for(let k=1;k<=n;k++){const i=(from+k)%n;if(!g.ps[i].out)return i}return from}
function newGame(s){
 const st=s.settings,inGame=s.players.map((p,i)=>canPlay(s,i)),n=inGame.filter(Boolean).length;
 s.players.forEach((p,i)=>{if(inGame[i])p.credits-=st.buyIn});
 s.game={no:s.night.games.length+1,n,pot:st.buyIn*n,coin:null,dealer:null,round:0,deals:n*st.deals,phase:'coin',order:[],pos:0,
  target:null,bet:null,chipsIn:0,tied:null,events:[],results:null,winners:null,over:false,history:[],
  ps:s.players.map((p,i)=>({chips:inGame[i]&&st.betting?st.chips:0,won:0,out:!inGame[i],sitOut:!inGame[i]}))};
}
function newDeal(s,dealer){
 const g=s.game,on=s.settings.betting;
 g.round++;g.dealer=dealer;g.phase='deal';g.pos=0;g.target=null;g.bet=null;g.chipsIn=0;g.tied=null;g.results=null;
 const n=g.ps.length;g.order=[];for(let k=1;k<=n;k++){const i=(dealer+k)%n;if(!g.ps[i].out)g.order.push(i)}
 g.ps.forEach(q=>{q.fold=false;q.keep=null;q.add=null;q.ready=false;q.cards=[];q.suits=null});
 if(on)g.order.forEach(i=>{g.ps[i].chips--;g.chipsIn++});
}
/* moves on to a phase, passing over any step nobody has anything to do in */
function enter(s,ph){
 const g=s.game,on=s.settings.betting;g.phase=ph;g.pos=0;g.bet=null;
 if(ph==='bet1'||ph==='bet2'){g.raised=null;g.ps.forEach(q=>{q.put=0;q.acted=false});while(g.ps[g.order[g.pos]].fold)g.pos++;return}
 live(g).forEach(i=>{const q=g.ps[i];q.ready=(ph==='shift'||ph==='improve')&&drawn(q)===0;if(ph==='improve'&&q.ready)q.add=0});
 if((ph==='shift'||ph==='improve')&&live(g).every(i=>g.ps[i].ready))enter(s,after(ph,on));
}
const after=(ph,on)=>({select:'bet1',bet1:'shift',shift:on?'improve':'bet2',improve:on?'bet2':'reveal',bet2:on?'reveal':'improve'})[ph];
function allReady(s){const g=s.game;if(live(g).every(i=>g.ps[i].ready))enter(s,after(g.phase,s.settings.betting))}
function nextTurn(s){
 const g=s.game,l=live(g);
 if(l.length===1){award(s,l[0],'fold');return}
 const next=toCome(g)[0];
 if(next==null)enter(s,after(g.phase,s.settings.betting));else g.pos=g.order.indexOf(next);
}
function score(s){
 const g=s.game,l=live(g),d=i=>Math.abs(total(g.ps[i])-g.target.v),best=Math.min(...l.map(d)),t=l.filter(i=>d(i)===best);
 if(t.length===1){award(s,t[0],'close');return}
 t.forEach(i=>g.ps[i].suits=ofSuit(g.ps[i].cards,g.target.suit));
 const most=Math.max(...t.map(i=>g.ps[i].suits)),u=t.filter(i=>g.ps[i].suits===most);
 if(u.length===1)award(s,u[0],'suits');else{g.phase='draw';g.tied=u}
}
/* how: 'fold' (everyone else folded), 'close' (nearest the target), 'suits' (most of the target suit) or 'draw' (the card draw) */
function award(s,w,how){
 const g=s.game,on=s.settings.betting,took=g.chipsIn;
 if(on)g.ps[w].chips+=took;g.ps[w].won++;g.chipsIn=0;
 const rows=g.order.map(i=>{const q=g.ps[i],shown=how!=='fold'&&!q.fold;
  return {i,win:i===w,fold:!!q.fold,cards:shown?q.cards.slice():[],total:shown?total(q):null,off:shown?Math.abs(total(q)-g.target.v):null,suits:q.suits,chips:q.chips,won:q.won}});
 g.results={rows,how,took:on?took:null};g.phase='result';
 g.history.push({round:g.round,dealer:g.dealer,target:clone(g.target),how,took:g.results.took,rows:clone(rows)});
 if(on)g.ps.forEach(q=>{if(!q.sitOut&&q.chips<1)q.out=true});
 if(g.round>=g.deals||g.ps.filter(q=>!q.out).length<2)finish(s);
}
function finish(s){
 const g=s.game,on=s.settings.betting,inn=g.ps.map((q,i)=>i).filter(i=>!g.ps[i].sitOut),v=i=>on?g.ps[i].chips:g.ps[i].won;
 const top=Math.max(...inn.map(v)),w=inn.filter(i=>v(i)===top),share=Math.floor(g.pot/w.length);
 w.forEach(i=>{s.players[i].credits+=share;s.players[i].wins++});
 inn.forEach(i=>s.players[i].played=(s.players[i].played||0)+1);
 g.winners=w;g.over=true;
 s.night.games.push({no:g.no,winners:w.slice(),pot:g.pot,rounds:g.round,history:clone(g.history),credits:s.players.map(p=>p.credits),sat:g.ps.map(q=>!!q.sitOut)});
}
function reduce(s0,a){
 const s=clone(s0),g=s&&s.game;
 if(a.type==='START'){
  const n={v:3,variant:'shift',version:VERSION,mode:a.mode||'duo',screen:'game',settings:clone(a.settings),
   players:a.players.map(p=>({name:p.name,pid:p.pid||null,credits:a.settings.startCredits,colour:p.colour,avatar:p.avatar||null,wins:0,played:0})),night:{games:[]},game:null,ended:null};
  newGame(n);return n}
 if(!s)return s0;
 if(a.type==='END_NIGHT'){
  if(s.screen==='final')return s0;let note=null;
  if(g&&!g.over){s.players.forEach((p,i)=>{if(!g.ps[i].sitOut)p.credits+=s.settings.buyIn});note=`Game ${g.no} was stopped early, so its buy-ins were returned.`}
  s.game=null;s.screen='final';s.ended=note;return s}
 if(!g)return s0;
 const on=s.settings.betting,q=g.ps[a.seat],mine=!!q&&g.order.includes(a.seat)&&!q.fold,ph=g.phase;
 switch(a.type){
 case 'FLIP':if(ph!=='coin'||g.coin!=null||!g.ps[a.result]||g.ps[a.result].out)return s0;g.coin=a.result;return s;
 case 'COIN_OK':if(ph!=='coin'||g.coin==null)return s0;newDeal(s,g.coin);return s;
 case 'DEALT':if(ph!=='deal')return s0;g.phase='roll';return s;
 case 'DICE':if(ph!=='roll'||!GOLD.includes(a.v)||!SUITS.includes(a.suit))return s0;g.target={v:a.v,suit:a.suit};enter(s,'select');return s;
 case 'KEEP':if(ph!=='select'||!mine||q.ready||!isN(a.n,0,HAND))return s0;q.keep=a.n;q.ready=true;allReady(s);return s;
 case 'STAY':
  if(actor(g)!==a.seat||!mine)return s0;
  if(on){
   if(g.bet==null){const cap=betCap(g);if(!isN(a.n,cap?1:0,cap))return s0;g.bet=a.n}
   const n=owed(g,a.seat);q.chips-=n;g.chipsIn+=n;q.put=g.bet}
  q.acted=true;nextTurn(s);return s;
 /* a.n is how much more than the bet: the raiser matches it first, and everyone else still in must answer */
 case 'RAISE':{
  if(actor(g)!==a.seat||!mine||!isN(a.n,1,raiseCap(s)))return s0;
  const n=owed(g,a.seat)+a.n;g.bet+=a.n;g.raised=a.seat;q.chips-=n;g.chipsIn+=n;q.put=g.bet;q.acted=true;nextTurn(s);return s}
 case 'FOLD':if(actor(g)!==a.seat||!mine)return s0;q.fold=true;nextTurn(s);return s;
 case 'DRAWN':if(ph!=='shift'||!mine||q.ready)return s0;q.ready=true;allReady(s);return s;
 /* the final selection needs at least one card: an empty one would always match a target of 0 */
 case 'ADD':if(ph!=='improve'||!mine||q.ready||!isN(a.n,q.keep?0:1,drawn(q)))return s0;q.add=a.n;q.ready=true;allReady(s);return s;
 case 'CHANGE':if(!['select','improve','reveal'].includes(ph)||!mine||!q.ready||(ph==='improve'&&!drawn(q))||shut(g,q))return s0;q.ready=false;return s;
 case 'CARD':
  if(ph!=='reveal'||!mine||q.ready||!isN(a.v,-10,10)||q.cards.length>=held(q)||!canAdd(q,a.v,a.s))return s0;   /* one of each card in the deck, and two zeros */
  q.cards.push(a.v===0?{v:0,s:null}:{v:a.v,s:a.s});return s;
 case 'UNCARD':if(ph!=='reveal'||!mine||q.ready||!isN(a.i,0,q.cards.length-1))return s0;q.cards.splice(a.i,1);return s;
 case 'LOCK':if(ph!=='reveal'||!mine||q.ready||q.cards.length!==held(q))return s0;q.ready=true;if(live(g).every(i=>g.ps[i].ready)&&!deckStop(s,live(g),true))score(s);return s;
 case 'HIGH':if(ph!=='draw'||!g.tied.includes(a.seat))return s0;award(s,a.seat,'draw');return s;
 case 'NEXT':if(ph!=='result')return s0;if(g.over){g.phase='over';return s}newDeal(s,nextSeat(g,g.dealer));return s;
 case 'NEW_GAME':if(ph!=='over'||s.players.filter((p,i)=>canPlay(s,i)).length<2)return s0;newGame(s);return s;
 }
 return s0;
}
function withRandom(s,a,rnd){
 const g=s&&s.game,b=Object.assign({},a);
 if(a.type==='FLIP'&&g){const l=g.ps.map((p,i)=>i).filter(i=>!g.ps[i].out);b.result=l[rnd(l.length)]}
 if(a.type==='DICE'){b.v=GOLD[rnd(6)];b.suit=SUITS[rnd(3)]}
 return b;
}
/* undo never takes back the dice, so a target can't be rolled again */
function undoesRoll(prev,cur){const a=cur&&cur.game,b=prev&&prev.game;return undoesCheck(a,b)||!!(a&&a.target&&b&&b.no===a.no&&b.round===a.round&&!b.target)}
/* what one phone may see online: everything on the table, but never another player's hidden choices.
   seats: the seats whose own details this phone is shown (its player, and for the host anyone who is offline) */
function viewFor(s,seats){
 const v=clone(s),g=v&&v.game;if(!g)return v;
 g.ps.forEach((q,i)=>{if(seats.includes(i))return;
  if(g.phase==='select')q.keep=null;if(g.phase==='improve')q.add=null;if(g.phase==='reveal')q.cards=[]});
 return v}
/* a v0.4.0 night left open at the reveal has cards with no shapes, so those hands are entered again */
function upgrade(s){
 const g=s.game;if(g&&(g.phase==='suits'||(g.phase==='reveal'&&g.ps.some(q=>q.cards&&q.cards.some(c=>typeof c==='number'))))){
  g.phase='reveal';g.tied=null;g.ps.forEach(q=>{q.cards=[];q.suits=null;q.ready=false})}
 /* a night left open part-way through a bet before v0.4.10 */
 if(g&&s.variant==='shift'&&(g.phase==='bet1'||g.phase==='bet2')&&g.raised===undefined){g.raised=null;g.order.forEach((i,k)=>{const q=g.ps[i];q.acted=k<g.pos;q.put=q.acted?g.bet||0:0})}
 return s}
const api={VERSION,deckStop,undoesCheck,shut,HAND,MAX_BET,GOLD,SUITS,SUIT_NAME,live,actor,drawn,held,betCap,owed,raiseCap,toCome,total,canAdd,ofSuit,upgrade,reduce,withRandom,undoesRoll,viewFor,DEFAULTS:{startCredits:1050,buyIn:350,betting:true,raise:false,chips:10,deals:2,colours:'gold'}};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.ShiftEngine=api;
})(typeof globalThis!=='undefined'?globalThis:this);
