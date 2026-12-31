/* ============================================================
   Table Top Sabacc: the game engine.
   Pure rules, no screen code. The same file runs in the browser
   (Table Top and the online client), in Node (local tests and the
   dev server) and in the Supabase edge function (the online game).
   reduce(state, action) never makes random choices itself: spins,
   dice and token deals arrive inside the action, so the server can
   roll them and every device replays the same result.
   ============================================================ */
(function(root){
"use strict";
const VERSION='0.2.12';   /* the rules engine's own version: 0.2.11 locks the cards in before an Impostor roll, 0.2.12 checks the deck */
/* ---------- 1. RULES DATA ---------- */
const TOKENS=[
 ['free-draw','Free Draw','Avoid the draw fee this turn.'],
 ['refund','Refund','Retrieve 2 chips in play.'],
 ['extra-refund','Extra Refund','Retrieve 3 chips in play.'],
 ['embezzlement','Embezzlement','Move 1 chip from each other player’s pot into your pot.'],
 ['major-fraud','Major Fraud','Set the Impostor value to 6 until the next reveal.'],
 ['cook-the-books','Cook the Books','Invert the Sabacc rankings until the next reveal.'],
 ['mark-down','Mark Down','Set the Sylop value to 0 until the next reveal.'],
 ['prime-sabacc','Prime Sabacc','Roll 2 dice. Choose one of the rolled values as the new best Sabacc.'],
 ['general-tariff','General Tariff','Tax each other player 1 chip.'],
 ['target-tariff','Target Tariff','Choose a player and tax them 2 chips.'],
 ['general-audit','General Audit','Tax each other player in Stand 2 chips.'],
 ['target-audit','Target Audit','Choose a player in Stand and tax them 3 chips.'],
 ['exhaustion','Exhaustion','Choose a player. They must discard their hand and draw a new one.'],
 ['direct-transaction','Direct Transaction','Choose a player and swap hands with them.'],
 ['embargo','Embargo','The next player must Stand.'],
 ['immunity','Immunity','Prevent Shift Card effects from affecting you until the next reveal.']
].map(([id,name,desc])=>({id,name,desc}));
const T=Object.fromEntries(TOKENS.map(t=>[t.id,t]));
const EXCLUDE_2P=new Set(['extra-refund','embezzlement','general-audit','target-audit']);
const TARGETED=new Set(['target-tariff','target-audit','exhaustion','direct-transaction']);
const COLOURS=['#e8b964','#e0525a','#38cbbb','#a796ff','#8fd3ff','#b9d65c','#ff9f5a','#f27fd0'];
/* profile badges: the Shift Card symbols, then faction emblems (traced, see tools/badges.py; sprite ids i-b-*) */
const BADGES=[['b-republic','Galactic Republic','Governments and Armies'],['b-new-republic','New Republic','Governments and Armies'],['b-empire','Galactic Empire','Governments and Armies'],['b-first-order','First Order','Governments and Armies'],['b-rebel-alliance','Rebel Alliance','Governments and Armies'],['b-resistance','Resistance','Governments and Armies'],['b-separatists','Separatists','Governments and Armies'],['b-trade-federation','Trade Federation','Governments and Armies'],['b-jedi-order','Jedi Order','Force and Warriors'],['b-sith','Sith','Force and Warriors'],['b-sith-eternal','Sith Eternal','Force and Warriors'],['b-inquisitorius','Inquisitorius','Force and Warriors'],['b-nightsisters','Nightsisters','Force and Warriors'],['b-mandalorian','Mandalorian','Force and Warriors'],['b-mandalorian-protectors','Mandalorian Protectors','Force and Warriors'],['b-death-watch','Death Watch','Force and Warriors'],['b-hutt-cartel','Hutt Cartel','Underworld'],['b-crimson-dawn','Crimson Dawn','Underworld'],['b-pyke-syndicate','Pyke Syndicate','Underworld'],['b-black-sun','Black Sun','Underworld'],['b-guavian-death-gang','Guavian Death Gang','Underworld'],['b-kanjiklub','Kanjiklub','Underworld'],['b-zann-consortium','Zann Consortium','Underworld'],['b-bounty-hunters-guild','Bounty Hunters\' Guild','Underworld']].map(([id,name,group])=>({id,name,group}));
const AVATARS=TOKENS.map(t=>t.id).concat(BADGES.map(b=>b.id));
const BADGE_GROUPS=[['Shift Cards',TOKENS.map(t=>t.id)]].concat([...new Set(BADGES.map(b=>b.group))].map(g=>[g,BADGES.filter(b=>b.group===g).map(b=>b.id)]));
const BADGE_NAME=Object.fromEntries(TOKENS.map(t=>[t.id,t.name]).concat(BADGES.map(b=>[b.id,b.name])));
const poolFor=n=>TOKENS.filter(t=>n>2||!EXCLUDE_2P.has(t.id)).map(t=>t.id);

/* ---------- helpers ---------- */
const clone=o=>o==null?o:JSON.parse(JSON.stringify(o));
const rnd=n=>{try{const a=new Uint32Array(1),lim=Math.floor(4294967296/n)*n;do{crypto.getRandomValues(a)}while(a[0]>=lim);return a[0]%n}catch(e){return Math.floor(Math.random()*n)}};
const die=()=>rnd(6)+1;
const shuffled=list=>{const a=list.slice();for(let i=a.length-1;i>0;i--){const j=rnd(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
const plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
const cmp=(a,b)=>{for(let i=0;i<a.length;i++){if(a[i]!==b[i])return a[i]-b[i]}return 0};

/* ---------- 2. ENGINE ---------- */
const fx0=()=>({cook:false,markdown:false,fraud:false,prime:null,immune:[],embargo:null,free:null,primeAt:null,cookAt:null});
const hand0=()=>({sand:null,blood:null,dice:null,iv:{sand:null,blood:null},locked:false});
const activeOf=g=>g.order[g.pos];
function orderFrom(g,lead){const n=g.ps.length,o=[];for(let k=0;k<n;k++){const i=(lead+k)%n;if(!g.ps[i].out)o.push(i)}return o}
/* the dealer sits just before the first player, so it moves clockwise each round */
function dealerFor(g){const n=g.ps.length;for(let k=1;k<=n;k++){const i=(g.lead-k+n*2)%n;if(!g.ps[i].out)return i}return g.lead}
function nextLead(g){const n=g.ps.length;for(let k=1;k<=n;k++){const i=(g.lead+k)%n;if(!g.ps[i].out)return i}return g.lead}
function nextActor(g){if(g.pos+1<g.order.length)return g.order[g.pos+1];if(g.turn<3)return g.order[0];return null}
const canPlay=(s,i)=>s.players[i].credits>=s.settings.buyIn&&!s.players[i].left;
function newGame(s){
 const st=s.settings,inGame=s.players.map((p,i)=>canPlay(s,i)),n=inGame.filter(Boolean).length;
 s.players.forEach((p,i)=>{if(inGame[i])p.credits-=st.buyIn});
 const g={no:s.night.games.length+1,n,pot:st.buyIn*n,coin:null,starter:null,lead:null,round:1,turn:1,order:[],pos:0,phase:'pick',
  ps:s.players.map((p,i)=>({chips:inGame[i]?st.chips:0,inv:0,tokens:[],picked:[],ready:!inGame[i],out:!inGame[i],sitOut:!inGame[i],last:null,played:false,hand:null})),
  fx:fx0(),events:[],results:null,winners:null,over:false,history:[]};
 s.game=g;
}
function tokenBlock(s,seat,id){
 const g=s.game,me=g.ps[seat],opp=g.order.filter(i=>i!==seat);
 if((id==='refund'||id==='extra-refund')&&me.inv<1)return 'You need at least 1 chip in your pot this round to use a refund.';
 if(id==='free-draw'&&g.fx.embargo===seat)return 'You are under Embargo and must Stand, so a free draw won’t help.';
 if(id==='target-audit'&&!opp.some(i=>g.ps[i].last==='stand'))return 'No opponent is currently in Stand.';
 if(id==='general-audit'&&!opp.some(i=>g.ps[i].last==='stand'))return 'No opponent is currently in Stand.';
 if(id==='embezzlement'&&!opp.some(i=>g.ps[i].inv>0))return 'No other player has chips in their pot yet.';
 return '';
}
function advance(g){
 const me=g.ps[activeOf(g)];
 if(g.fx.free===activeOf(g))g.fx.free=null;
 if(g.fx.embargo===activeOf(g))g.fx.embargo=null;
 me.played=false;
 g.pos++;
 if(g.pos>=g.order.length){g.pos=0;g.turn++;
  if(g.turn>3){g.turn=3;g.phase='preveal'}}
}
function cardVal(h,f,fx){return h[f]==='imp'?(fx.fraud?6:h.iv[f]):h[f]}
function handReady(h,fx){if(h.sand==null||h.blood==null)return false;return ['sand','blood'].every(f=>h[f]!=='imp'||fx.fraud||h.iv[f]!=null)}
function pairName(v,fx){if(v===(fx.prime??1))return 'Prime Sabacc';if(v===6)return 'Cheap Sabacc';return `Sabacc (${v}’s)`}
function evalHand(h,fx){
 const sy=h.sand==='sylop',by=h.blood==='sylop';
 if(sy&&by)return{pure:true,sab:true,a:0,b:0,diff:0,label:'Pure Sabacc'};
 let a=sy?null:cardVal(h,'sand',fx),b=by?null:cardVal(h,'blood',fx);
 if(sy)a=fx.markdown?0:b; if(by)b=fx.markdown?0:a;
 const sab=a===b,diff=Math.abs(a-b);
 const label=sab?pairName(a,fx):`${a}/${b}, off by ${diff}`;
 return{pure:false,sab,a,b,diff,label};
}
/* Sabacc ladder, best first: Pure (Sylop+Sylop), Prime (1/1, or the
   value chosen with the Prime Sabacc token), then 2's to 5's, then Cheap
   (6/6). Cook the Books turns the whole Sabacc ladder upside down, so
   Cheap Sabacc becomes the best hand. Non-Sabacc hands always rank below. */
/* When both Prime Sabacc and Cook the Books are active, the one played
   last wins. Prime played last: its pair is the best hand and the rest of
   the ladder stays flipped. Cook played last: the whole ladder flips,
   Prime included. */
const primeOnTop=fx=>!!(fx.cook&&fx.prime!=null&&(fx.primeAt||0)>(fx.cookAt||0));
function rankKey(e,fx){
 if(e.sab){
  if(primeOnTop(fx)&&!e.pure&&e.a===fx.prime)return[0,-1,0];
  let r=e.pure?0:e.a===(fx.prime??1)?1:1+e.a;if(fx.cook)r=100-r;return[0,r,0]}
 return[1,e.diff,e.a+e.b];
}
/* every Sabacc, best first, under the active effects (for the wording on screen) */
function ladder(fx){
 const list=[{pure:true,sab:true,a:0,b:0,diff:0,label:'Pure Sabacc'}].concat([1,2,3,4,5,6].map(v=>({pure:false,sab:true,a:v,b:v,diff:0,
  label:v===(fx.prime??1)?`Prime Sabacc (${v}/${v})`:v===6?'Cheap Sabacc (6/6)':`Sabacc (${v}’s)`})));
 return list.sort((x,y)=>cmp(rankKey(x,fx),rankKey(y,fx))).map(x=>x.label);
}
/* v0.4.31, the deck check (settings.deck): each suit has 22 cards, three each of 1 to 6, three Impostors and one Sylop.
   It waits until everyone has locked in, so nobody learns what another player holds while they are still choosing.
   g.clash lists each card entered too often. Everyone who entered one gets their hand back (h.fix) and the rest stay
   locked. h.keep holds Impostor rolls already made: an Impostor that is still there keeps its value, never a new roll. */
const SUIT_MAX={sylop:1}, suitMax=c=>SUIT_MAX[c]||3;
function deckClash(g){
 const l=[];
 for(const fam of ['sand','blood']){const by={};
  g.order.forEach(i=>{const c=g.ps[i].hand[fam];(by[c]=by[c]||[]).push(i)});
  for(const c of ['sylop',1,2,3,4,5,6,'imp'])if(by[c]&&by[c].length>suitMax(c))l.push({fam,card:c,n:by[c].length,max:suitMax(c),seats:by[c]})}
 return l;
}
function deckStop(s){
 const g=s.game,l=s.settings.deck?deckClash(g):[],again=!!g.clash;
 g.order.forEach(i=>{delete g.ps[i].hand.fix});
 if(!l.length){delete g.clash;return false}
 g.clash=l.map(c=>Object.assign(c,{again}));
 new Set(l.flatMap(c=>c.seats)).forEach(i=>{const h=g.ps[i].hand;
  h.keep=Object.assign({},h.keep);['sand','blood'].forEach(f=>{if(h[f]==='imp'&&h.iv[f]!=null)h.keep[f]=h.iv[f]});
  h.fix=true;h.locked=false;h.cards=false;h.dice=h.dice2=null;h.pk=h.pk2=null;h.split=false});
 return true;
}
const kept=(h,f)=>!!h.keep&&h.keep[f]!=null;
/* the Impostors in a hand that still need a roll */
const toRoll=h=>['sand','blood'].filter(f=>h[f]==='imp'&&!kept(h,f));
function score(s){
 const g=s.game,fx=g.fx;
 const rows=g.order.map(i=>{const e=evalHand(g.ps[i].hand,fx);return{i,e,k:rankKey(e,fx)}});
 let best=rows[0].k;rows.forEach(r=>{if(cmp(r.k,best)<0)best=r.k});
 rows.forEach(r=>{const p=g.ps[r.i];r.win=cmp(r.k,best)===0;
  if(r.win){r.back=p.inv;p.chips+=p.inv;r.lost=0;r.pen=0}
  else{r.back=0;r.lost=p.inv;r.pen=Math.min(r.e.sab?1:r.e.diff,p.chips);p.chips-=r.pen}
  p.inv=0;r.chips=p.chips;if(p.chips<=0){p.out=true;r.out=true}});
 g.results={rows,fx:clone(fx)};
 /* the Shift Cards played this round go with the round's results, for the Nights History */
 const played=g.events.slice(g.evFrom||0).map(e=>({by:e.by,token:e.token,target:e.target}));g.evFrom=g.events.length;
 (g.history=g.history||[]).push({round:g.round,rows:rows.map(r=>({i:r.i,sand:g.ps[r.i].hand.sand,blood:g.ps[r.i].hand.blood,label:r.e.label,win:r.win,back:r.back,pot:r.lost,pen:r.pen,lost:r.lost+r.pen,chips:r.chips})),tokens:played});
 const alive=g.ps.map((p,i)=>i).filter(i=>!g.ps[i].out);
 if(alive.length<=1)finishGame(s,alive.length?alive:rows.filter(r=>r.win).map(r=>r.i));
}
function finishGame(s,w){
 const g=s.game,share=Math.floor(g.pot/w.length);
 w.forEach(i=>{s.players[i].credits+=share;s.players[i].wins++});
 g.ps.forEach((q,i)=>{if(!q.sitOut)s.players[i].played=(s.players[i].played||0)+1});
 g.winners=w;g.over=true;
 /* each finished game keeps its rounds, so a night can be looked back on later */
 s.night.games.push({no:g.no,winners:w.slice(),pot:g.pot,rounds:g.round,history:clone(g.history||[]),credits:s.players.map(p=>p.credits),sat:g.ps.map(q=>!!q.sitOut)});
}
function reduce(s0,a){
 const s=clone(s0),g=s&&s.game,P=i=>s.players[i].name;
 switch(a.type){
 case 'START':
  {const n={v:2,version:a.version||VERSION,mode:a.mode||'duo',screen:'game',settings:a.settings,
   players:(a.players||a.names.map(nm=>({name:nm}))).map((p,i)=>({name:p.name,pid:p.pid||null,credits:a.settings.startCredits,colour:p.colour||COLOURS[i%COLOURS.length],avatar:p.avatar||null,wins:0,played:0})),
   night:{games:[]},game:null,ended:null};
   newGame(n);return n;}
 case 'FLIP': if(!g||g.phase!=='coin'||g.coin!=null||!g.ps[a.result]||g.ps[a.result].out)return s0; g.coin=a.result; return s;
 case 'COIN_OK': if(!g||g.phase!=='coin'||g.coin==null)return s0;
  g.starter=g.lead=g.coin; g.order=orderFrom(g,g.lead); g.dealer=dealerFor(g); g.phase='deal'; return s;
 case 'DEALT': if(!g||g.phase!=='deal')return s0; g.phase='play'; return s;
 case 'REVEAL': if(!g||g.phase!=='preveal')return s0; g.phase='reveal'; g.ps.forEach(p=>{if(!p.out)p.hand=hand0()}); return s;
 case 'PICK':{ if(!g||g.phase!=='pick')return s0; const p=g.ps[a.seat]; if(!p||p.ready||p.out)return s0;
  const k=p.picked.indexOf(a.id);
  if(k>=0)p.picked.splice(k,1);
  else if(p.picked.length<s.settings.tokens&&poolFor(g.n||g.ps.length).includes(a.id))p.picked.push(a.id);
  else return s0; return s;}
 case 'DEAL':{ if(!g||g.phase!=='pick')return s0; const p=g.ps[a.seat]; if(!p||p.ready||p.out)return s0;
  p.picked=a.ids.filter(id=>poolFor(g.n||g.ps.length).includes(id)).slice(0,s.settings.tokens); return s;}
 case 'READY':{ if(!g||g.phase!=='pick')return s0; const p=g.ps[a.seat];
  if(!p||p.out||p.picked.length!==s.settings.tokens)return s0; p.ready=true;
  if(g.ps.every(q=>q.ready||q.out)){g.ps.forEach(q=>{q.tokens=q.picked.map(id=>({id,used:false}))});g.phase='coin'}
  return s;}
 case 'UNREADY':{ if(!g||g.phase!=='pick'||!g.ps[a.seat]||g.ps[a.seat].out)return s0; g.ps[a.seat].ready=false; return s;}
 case 'PRIME_ROLL':{ /* the Prime Sabacc token's two dice: rolled before the value is chosen */
  if(!g||g.phase!=='play'||activeOf(g)!==a.seat)return s0; const me=g.ps[a.seat];
  if(me.played||!me.tokens.some(t=>t.id==='prime-sabacc'&&!t.used)||me.primeDice)return s0;
  if(!Array.isArray(a.dice)||a.dice.length!==2||!a.dice.every(d=>d>=1&&d<=6))return s0;
  me.primeDice=a.dice.slice(); return s;}
 case 'TOKEN':{
  if(!g||g.phase!=='play'||activeOf(g)!==a.seat||typeof a.id!=='string')return s0;
  const me=g.ps[a.seat]; if(me.played)return s0;
  const tk=me.tokens.find(t=>t.id===a.id&&!t.used); if(!tk||tokenBlock(s,a.seat,a.id))return s0;
  const opp=g.order.filter(i=>i!==a.seat), imm=i=>g.fx.immune.includes(i), nm=P(a.seat);
  if(TARGETED.has(a.id)&&!opp.includes(a.target))return s0;
  if(a.id==='target-audit'&&g.ps[a.target].last!=='stand')return s0;
  if(a.id==='prime-sabacc'&&!(a.value>=1&&a.value<=6&&(!me.primeDice||me.primeDice.includes(a.value))))return s0;
  const tax=(i,n)=>{const k=Math.min(n,g.ps[i].chips);g.ps[i].chips-=k;g.ps[i].inv+=k;return k};
  const shield=[]; let txt='';
  switch(a.id){
   case 'free-draw': g.fx.free=a.seat; txt=`${nm}’s draw this turn is free.`; break;
   case 'refund': case 'extra-refund':{const k=Math.min(a.id==='refund'?2:3,me.inv);me.inv-=k;me.chips+=k;txt=`${nm} takes ${plural(k,'chip')} back from their pot.`;break}
   case 'embezzlement':{let k=0;opp.forEach(i=>{if(imm(i)){shield.push(i);return}if(g.ps[i].inv>0){g.ps[i].inv--;me.inv++;k++}});txt=`${nm} moves ${plural(k,'chip')} from other pots into their own.`;break}
   case 'general-tariff':{const hit=[];opp.forEach(i=>{if(imm(i)){shield.push(i);return}hit.push(`${P(i)} pays ${tax(i,1)}`)});txt=hit.length?`Tariff: ${hit.join(', ')}.`:'No one was taxed.';break}
   case 'target-tariff': if(imm(a.target))shield.push(a.target);else txt=`${P(a.target)} is taxed ${plural(tax(a.target,2),'chip')}.`; break;
   case 'general-audit':{const hit=[];opp.forEach(i=>{if(g.ps[i].last!=='stand')return;if(imm(i)){shield.push(i);return}hit.push(`${P(i)} pays ${tax(i,2)}`)});txt=hit.length?`Audit: ${hit.join(', ')}.`:'No one in Stand was taxed.';break}
   case 'target-audit': if(imm(a.target))shield.push(a.target);else txt=`${P(a.target)} is audited for ${plural(tax(a.target,3),'chip')}.`; break;
   case 'major-fraud': g.fx.fraud=true; txt='Impostors are worth 6 until the next reveal.'; break;
   case 'cook-the-books': g.fx.cook=true; g.fx.cookAt=g.events.length+1;
    txt=g.fx.prime!=null?`Sabacc rankings are inverted until the next reveal, Prime Sabacc included: ${ladder(g.fx)[0]} is now the best hand.`:`Sabacc rankings are inverted until the next reveal: ${ladder(g.fx)[0]} is now the best hand.`; break;
   case 'mark-down': g.fx.markdown=true; txt='Sylops are worth 0 until the next reveal, so only Sylop + Sylop makes Sabacc.'; break;
   case 'prime-sabacc': g.fx.prime=a.value; g.fx.primeAt=g.events.length+1;
    txt=g.fx.cook?`${a.value}/${a.value} is now Prime Sabacc. It was played after Cook the Books, so it is the best hand until the next reveal.`:`${a.value}/${a.value} is now Prime Sabacc, second only to Pure Sabacc, until the next reveal.`; break;
   case 'exhaustion': if(imm(a.target))shield.push(a.target);else txt=`${P(a.target)} must discard their hand and draw a new one.`; break;
   case 'direct-transaction': if(imm(a.target))shield.push(a.target);else txt=`${nm} and ${P(a.target)} swap hands now.`; break;
   case 'embargo':{const nx=nextActor(g); if(nx==null){txt='No turns left this round, so the Embargo has no effect.';break}
    if(imm(nx))shield.push(nx);else{g.fx.embargo=nx;txt=`${P(nx)} must Stand on their next turn.`}break}
   case 'immunity': if(!g.fx.immune.includes(a.seat))g.fx.immune.push(a.seat); txt=`${nm} is immune to Shift Cards until the next reveal.`; break;
  }
  if(shield.length)txt=(txt?txt+' ':'')+`${shield.map(P).join(' and ')} ${shield.length>1?'are':'is'} protected by Immunity.`;
  tk.used=true; me.played=true; delete me.primeDice;
  g.events.push({n:g.events.length+1,by:a.seat,token:a.id,target:a.target??null,text:txt});
  return s;}
 case 'DRAW':{
  if(!g||g.phase!=='play'||activeOf(g)!==a.seat)return s0;
  const me=g.ps[a.seat],free=g.fx.free===a.seat;
  if(g.fx.embargo===a.seat||(!free&&me.chips<1))return s0;
  if(!free){me.chips--;me.inv++}
  me.last='draw'; advance(g); return s;}
 case 'STAND':{
  if(!g||g.phase!=='play'||activeOf(g)!==a.seat)return s0;
  g.ps[a.seat].last='stand'; advance(g); return s;}
 case 'HAND':{
  if(!g||g.phase!=='reveal'||g.results||!g.ps[a.seat])return s0; const h=g.ps[a.seat].hand; if(!h||h.locked)return s0;
  if(h.cards||!['sand','blood'].includes(a.fam)||!['sylop','imp',1,2,3,4,5,6].includes(a.card))return s0;
  h[a.fam]=a.card; h.iv={sand:null,blood:null}; h.pk=null; h.pk2=null;
  if(h.fix){h.dice=h.dice2=null;h.split=false;['sand','blood'].forEach(f=>{if(h[f]==='imp'&&kept(h,f))h.iv[f]=h.keep[f]});return s}
  if(h.sand!=='imp'&&h.blood!=='imp')h.dice=null;
  if(h.sand!=='imp'||h.blood!=='imp')h.dice2=null;
  else if(h.dice&&!h.split){h.iv.sand=h.dice[0];h.iv.blood=h.dice[1]}
  return s;}
 case 'ROLL':{
  if(!g||g.phase!=='reveal'||g.results||!g.ps[a.seat])return s0; const h=g.ps[a.seat].hand; if(!h||h.locked)return s0;
  const imps=toRoll(h); if(!imps.length||g.fx.fraud)return s0;
  if(!Array.isArray(a.dice)||a.dice.length!==2||!a.dice.every(d=>d>=1&&d<=6))return s0;
  /* v0.2.50: a ROLL with fam (from pages since v0.2.48) needs the cards locked in first (CARDS),
     so the cards can't be changed to roll again */
  if(a.fam&&!h.cards)return s0;
  /* two Impostors, one at a time: roll for Sand and keep a die, then roll for Blood and keep a die.
     A ROLL without fam is the older single roll (Sand takes the first die, Blood the second),
     kept so pages from before v0.2.48 still work against this engine. */
  if(a.fam&&imps.length===2){
   if(a.fam==='sand'){if(h.dice)return s0;h.dice=a.dice.slice();h.split=true;return s}
   if(h.dice2||!h.split||h.iv.sand==null)return s0; h.dice2=a.dice.slice(); return s}
  if(h.dice)return s0;
  h.dice=a.dice.slice(); if(imps.length===2){h.split=false;h.iv.sand=a.dice[0];h.iv.blood=a.dice[1]} return s;}
 case 'DIE':{
  if(!g||g.phase!=='reveal'||g.results||!g.ps[a.seat])return s0; const h=g.ps[a.seat].hand; if(!h||h.locked||!h.dice||(a.i!==0&&a.i!==1))return s0;
  const imps=toRoll(h);
  if(a.fam&&imps.length===2&&h.split){
   if(a.fam==='sand'){if(h.dice2)return s0;h.iv.sand=h.dice[a.i];h.pk=a.i;return s}
   if(!h.dice2)return s0; h.iv.blood=h.dice2[a.i]; h.pk2=a.i; return s}
  if(imps.length!==1)return s0;
  h.iv[imps[0]]=h.dice[a.i]; h.pk=a.i; return s;}
 case 'CARDS':{ /* lock in the two cards before any Impostor is rolled */
  if(!g||g.phase!=='reveal'||g.results||!g.ps[a.seat])return s0; const h=g.ps[a.seat].hand;
  if(!h||h.locked||h.cards||h.sand==null||h.blood==null)return s0; h.cards=true; return s;}
 case 'UNCARDS':{ /* change the cards again, only while nothing has been rolled */
  if(!g||g.phase!=='reveal'||g.results||!g.ps[a.seat])return s0; const h=g.ps[a.seat].hand;
  if(!h||h.locked||!h.cards||h.dice)return s0; h.cards=false; return s;}
 case 'LOCK':{
  if(!g||g.phase!=='reveal'||g.results||!g.ps[a.seat])return s0; const h=g.ps[a.seat].hand; if(!h||h.locked||!handReady(h,g.fx))return s0;
  h.locked=true; if(g.order.every(i=>g.ps[i].hand.locked)&&!deckStop(s))score(s); return s;}
 case 'UNLOCK':{
  if(!g||g.phase!=='reveal'||g.results||!g.ps[a.seat]||!g.ps[a.seat].hand||!g.ps[a.seat].hand.locked||g.ps[a.seat].hand.cards||(g.clash&&!g.ps[a.seat].hand.fix))return s0; g.ps[a.seat].hand.locked=false; return s;}
 case 'NEXT':{
  if(!g||g.phase!=='reveal'||!g.results)return s0;
  if(g.over){g.phase='over';return s}
  g.round++;g.turn=1;g.pos=0;g.lead=nextLead(g);g.order=orderFrom(g,g.lead);g.fx=fx0();g.results=null;
  g.ps.forEach(p=>{p.last=null;p.played=false;p.hand=null;p.inv=0;delete p.primeDice});
  g.dealer=dealerFor(g); g.phase='deal'; return s;}
 case 'NEW_GAME':{
  if(!s||!(s.screen==='game'&&g&&g.phase==='over'))return s0;
  if(s.players.filter((p,i)=>canPlay(s,i)).length<2)return s0;
  newGame(s);return s;}
 case 'END_NIGHT':{
  if(!s||s.screen==='final')return s0;
  let note=null;
  if(g&&!g.over){s.players.forEach(p=>p.credits+=s.settings.buyIn);note=`Game ${g.no} was stopped early, so its buy-ins were returned.`}
  s.game=null;s.screen='final';s.ended=note;return s;}
 }
 return s0;
}

/* ---------- views for online play ----------
   publicView: what every device may see. Other players' unplayed tokens,
   token picks and cards stay hidden until they are played or revealed.
   privateView: the extra parts only that seat's own phone receives. */
function publicView(s){
 const v=clone(s); const g=v&&v.game; if(!g)return v;
 g.ps.forEach(p=>{
  p.pickedN=p.picked.length; p.picked=[];
  p.tokens=p.tokens.map(t=>t.used?t:{id:null,used:false});
  delete p.primeDice;
  /* a hand whose cards are locked in (it holds an Impostor) is shown face up, rolls and all */
  if(p.hand&&!g.results&&!p.hand.cards)p.hand={locked:!!p.hand.locked,hidden:true};
 });
 return v;
}
function privateView(s,seat){
 const g=s&&s.game; if(!g||seat==null||!g.ps[seat])return null; const p=g.ps[seat];
 return {seat,picked:p.picked.slice(),tokens:clone(p.tokens),hand:clone(p.hand),primeDice:p.primeDice?p.primeDice.slice():null};
}
function mergeView(pub,priv){
 const v=clone(pub);
 if(priv&&v&&v.game&&v.game.ps[priv.seat]){const p=v.game.ps[priv.seat];p.picked=priv.picked;p.pickedN=priv.picked.length;p.tokens=priv.tokens;p.hand=priv.hand;if(priv.primeDice)p.primeDice=priv.primeDice}
 return v;
}
/* true when going back from cur to prev would take back a dice roll (an Impostor or the Prime Sabacc
   token), which would let the player roll again; undo refuses those steps. It never goes back past a deck check either */
function undoesRoll(prev,cur){
 const a=cur&&cur.game,b=prev&&prev.game; if(!a||!a.ps)return false;
 if(a.clash&&!(b&&b.clash))return true;
 return a.ps.some((p,i)=>{const o=b&&b.ps&&b.ps[i],h=p.hand,oh=o&&o.hand;
  if(p.primeDice&&!(o&&o.primeDice))return true;
  return !!h&&(!!(h.dice&&!(oh&&oh.dice))||!!(h.dice2&&!(oh&&oh.dice2)))});
}
/* fills in the random parts of an action (used by the server, and by Table Top on one device) */
function withRandom(s,a){
 const g=s&&s.game,b=Object.assign({},a);
 if(a.type==='FLIP'&&g){const live=g.ps.map((p,i)=>i).filter(i=>!g.ps[i].out);b.result=live[rnd(live.length)]}
 if(a.type==='ROLL'||a.type==='PRIME_ROLL')b.dice=[die(),die()];
 if(a.type==='DEAL'&&g)b.ids=shuffled(poolFor(g.n||g.ps.length));
 return b;
}
const api={VERSION,TOKENS,T,EXCLUDE_2P,TARGETED,COLOURS,AVATARS,BADGES,BADGE_GROUPS,BADGE_NAME,poolFor,clone,plural,cmp,rnd,die,shuffled,
 fx0,hand0,activeOf,orderFrom,dealerFor,nextLead,nextActor,canPlay,tokenBlock,cardVal,handReady,pairName,evalHand,rankKey,primeOnTop,ladder,
 toRoll,deckClash,reduce,publicView,privateView,mergeView,withRandom,undoesRoll};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.SabaccEngine=api;
})(typeof globalThis!=='undefined'?globalThis:this);
