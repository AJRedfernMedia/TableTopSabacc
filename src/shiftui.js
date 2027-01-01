/* ============================================================
   Sabacc Datapad: Choose Your Game, and the Coruscant Shift screens
   for Table Top (v0.4.0). The rules are in src/shift.js.
   ============================================================ */
const SE=ShiftEngine, LE=RedLionEngine, KE=SpikeEngine;
/* the games with their own rules (Kessel uses engine.js): isShift is true for any of them, isLion for Red Lion Shift alone, isSpike for Corellian Spike.
   oneDeal: one deal is a whole game, and bets are credits (Red Lion Shift and Corellian Spike) */
const ENGINES={shift:SE,redlion:LE,spike:KE}, isShift=s=>!!s&&!!ENGINES[s.variant], isLion=s=>!!s&&s.variant==='redlion', isSpike=s=>!!s&&s.variant==='spike', oneDeal=s=>isLion(s)||isSpike(s);
const foldWord=()=>isSpike(st)?'Junk':'Fold', canSit=i=>isSpike(st)?KE.canPlay(st,i):canPlay(st,i);
const actorOf=()=>{const i=ENGINES[st.variant].actor(st.game);return i==null?-1:i};
/* the gold and silver dice, corner-on so each shows three sides (AJ's choice, v0.4.3) */
const SHIFT_DICE=`<svg viewBox="0 0 96 76" width="96" height="76" class="sdice" aria-hidden="true"><g transform="matrix(0.2192 0.1257 -0.2192 0.1257 28.000 21.303)"><rect x="-47" y="-47" width="94" height="94" rx="9" fill="#ffe3a1" stroke="#ffe3a1" stroke-width="5"/><text y="17" text-anchor="middle" font-family="var(--disp)" font-weight="800" font-size="52" fill="#17130c">0</text></g><g transform="matrix(0.2192 -0.1257 0.0000 0.2539 38.960 40.286)"><rect x="-47" y="-47" width="94" height="94" rx="9" fill="#b97f24" stroke="#b97f24" stroke-width="5"/><text y="17" text-anchor="middle" font-family="var(--disp)" font-weight="800" font-size="52" fill="#17130c">−5</text></g><g transform="matrix(0.2192 0.1257 0.0000 0.2539 17.040 40.286)"><rect x="-47" y="-47" width="94" height="94" rx="9" fill="#ecb955" stroke="#ecb955" stroke-width="5"/><text y="17" text-anchor="middle" font-family="var(--disp)" font-weight="800" font-size="52" fill="#17130c">+5</text></g><g transform="matrix(0.2192 0.1257 -0.2192 0.1257 66.000 30.303)"><rect x="-47" y="-47" width="94" height="94" rx="9" fill="#f8fbfc" stroke="#f8fbfc" stroke-width="5"/><g fill="#17130c"><path d="M0-27 27 21H-27Z"/></g></g><g transform="matrix(0.2192 -0.1257 0.0000 0.2539 76.960 49.286)"><rect x="-47" y="-47" width="94" height="94" rx="9" fill="#8697a0" stroke="#8697a0" stroke-width="5"/><g fill="#17130c"><rect x="-22" y="-22" width="44" height="44"/></g></g><g transform="matrix(0.2192 0.1257 0.0000 0.2539 55.040 49.286)"><rect x="-47" y="-47" width="94" height="94" rx="9" fill="#ccd6db" stroke="#ccd6db" stroke-width="5"/><g fill="#17130c"><circle r="24"/></g></g></svg>`;
/* two matching Spike dice, corner-on like the Shift dice */
const SPIKE_DICE=(()=>{const f=(m,c,v)=>`<g transform="matrix(${m})"><rect x="-47" y="-47" width="94" height="94" rx="9" fill="${c}" stroke="${c}" stroke-width="5"/><use href="#i-v-${v}" x="-34" y="-34" width="68" height="68" color="#17130c"/></g>`,d=(x,y,a,b)=>f(`0.2192 0.1257 -0.2192 0.1257 ${x} ${y}`,'#fffaf0',4)+f(`0.2192 -0.1257 0 0.2539 ${x+10.96} ${y+18.983}`,'#c9bd9f',a)+f(`0.2192 0.1257 0 0.2539 ${x-10.96} ${y+18.983}`,'#eaddbd',b);return `<svg viewBox="0 0 96 76" width="96" height="76" class="sdice" aria-hidden="true">${d(28,21.303,2,5)}${d(66,30.303,2,5)}</svg>`})();
/* the games on Choose Your Game, by category. Kessel stays first and is always the one already picked */
const GAMES=[
 {id:'kessel',cat:'Kessel',name:'Kessel Sabacc',text:'Match your Sand and Blood cards. The last player with chips wins.',tags:['Kessel Deck','Shift Cards'],
  art:()=>LOGO},
 {id:'shift',cat:'Shift',name:'Coruscant Shift',text:'The dice set a target. Keep the cards that get you closest to it.',tags:['62-Card Deck','Betting On or Off'],
  art:()=>SHIFT_DICE},
 {id:'redlion',cat:'Shift',name:'Red Lion Shift',text:'Coruscant Shift with extra dice that can swap your whole hand.',tags:['62-Card Deck','Extra Dice'],
  art:()=>LION_ART},
 {id:'spike',cat:'Spike',name:'Corellian Spike',text:'Get your cards as close to zero as you can. Matching dice change every hand.',tags:['62-Card Deck','Two Pots'],
  art:()=>SPIKE_DICE}];
/* the game row on the Guide and More Stats: each game's picture over a short name (AJ's choice, v0.4.27) */
const SHORT={all:'All',kessel:'Kessel',shift:'Coruscant',redlion:'Red Lion',spike:'Spike'};
const ALL_ART='<svg viewBox="0 0 24 24" class="allg" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/></svg>';
const gameTiles=(ids,on,act)=>`<div class="gtiles${ids.length>4?' five':''}">${ids.map(id=>{const g=GAMES.find(x=>x.id===id);return `<button class="${id===on?'on':''}" data-a="${act}" data-g="${id}" aria-pressed="${id===on}" aria-label="${g?g.name:'All Games'}"><span class="ga">${g?g.art():ALL_ART}</span><span class="gn">${SHORT[id]}</span></button>`}).join('')}</div>`;
const gameName=s=>(GAMES.find(g=>g.id===(s&&s.variant||'kessel'))||GAMES[0]).name;
draft.variant='kessel';draft.shift=Object.assign({},SE.DEFAULTS);draft.redlion=Object.assign({},LE.DEFAULTS);draft.spike=Object.assign({},KE.DEFAULTS);

/* ---------- pictures ---------- */
const sgn=n=>n>0?'+'+n:n<0?'−'+-n:'0';
const suitSvg=s=>`<svg viewBox="0 0 40 40" aria-hidden="true">${s==='c'?'<circle cx="20" cy="20" r="15"/>':s==='t'?'<path d="M20 5 36 33H4Z"/>':'<rect x="7" y="7" width="26" height="26"/>'}</svg>`;
const goldDie=t=>`<span class="dd g">${t}</span>`, suitDie=s=>`<span class="dd s">${suitSvg(s)}</span>`;
const suitWord=(s,n)=>SE.SUIT_NAME[s]+(n===1?'':'s');
const Suits=s=>{const w=suitWord(s,2);return w[0].toUpperCase()+w.slice(1)};
const cardCls=v=>v>0?'p':v<0?'m':'z';
/* a card's face: its number over its shape, or the Sylop symbol on a zero */
const face=c=>c.s?sgn(c.v)+suitSvg(c.s):c.v===0?'0'+icon('v-sylop'):sgn(c.v);
const shCard=(v,s)=>{const c=typeof v==='object'?v:{v,s:s||null};return `<span class="shc ${cardCls(c.v)}">${face(c)}</span>`};
const cardSay=c=>c.v===0?'zero':`${sgn(c.v)} ${SE.SUIT_NAME[c.s]}`;
const cardSet=()=>'shcol-'+(st&&st.settings.colours==='green'?'green':'gold');
/* the target stays in the top-right box once play starts, so what comes next is a line in the middle */
function targetBox(){const t=st.game.target;return `<span class="nw"><em>Target</em><span class="tline l">${goldDie(sgn(t.v))}${suitDie(t.suit)}</span></span>`}
const nextLine=x=>x?`<p class="then">Next: <b>${x}</b></p>`:'',waitLine=x=>`<p class="then">${x}</p>`;

/* ---------- Choose Your Game, and the Coruscant Shift settings ---------- */
function chooseV(){
 const list=GAMES.filter(g=>canSee(g.id)&&(!draft.host||gameOK(g.id))),cats=[...new Set(list.map(g=>g.cat))];
 return `<div class="pane page scroll choose"><header class="who"><span class="nm">Choose Your Game</span></header>
 ${cats.map(c=>`<section class="gcat"><h3>${c}</h3>${list.filter(g=>g.cat===c).map(g=>`<button class="vc ${draft.variant===g.id?'on':''}" data-a="game" data-g="${g.id}" aria-pressed="${draft.variant===g.id}"><span class="art">${g.art()}</span><span class="vt"><b>${g.name}</b><span>${g.text}</span><span class="tags">${g.tags.map(t=>`<i>${t}</i>`).join('')}</span></span></button>`).join('')}</section>`).join('')}
 <div class="row foot"><button class="btn ghost" data-a="title">Back</button><button class="btn primary" data-a="game-ok">Continue</button></div></div>`;
}
const SHIFT_LIMITS={chips:[5,20],deals:[1,5]};
function stepShift(s,k,d){
 if(k==='startCredits'||k==='buyIn'){const was=s.startCredits;stepSettings(s,k,d);
  if(s.rules&&s.startCredits<KE.stake(s))s.startCredits=k==='buyIn'?s.buyIn*2:was;   /* Corellian Spike also needs enough for the Sabacc Pot */
  return s}
 const [lo,hi]=SHIFT_LIMITS[k];s[k]=Math.min(hi,Math.max(lo,s[k]+d));return s}
const setTwo=(s,k,a,b,p='sh')=>`<div class="tabs">${[a,b].map(([v,l])=>`<button class="${s[k]===v?'on':''}" data-a="${p}-set" data-k="${k}" data-v="${v}" aria-pressed="${s[k]===v}">${l}</button>`).join('')}</div>`;
/* the plus/minus rows and card colours, the same for every game with its own settings page. p: whose settings the taps
   change (sh: Table Top, ho: Host a Game, lb: the lobby) */
const setBits=(s,p='sh')=>({
 step:(k,label,val)=>{const b=(d,t,aria)=>`<button data-a="${p}-step" data-k="${k}" data-d="${d}" aria-label="${aria}: ${label}" ${stepShift(clone(s),k,d)[k]===s[k]?'disabled':''}>${t}</button>`;
  return `<div><span>${label}</span><span class="step">${b(-1,'−','Less')}<b>${val}</b>${b(1,'+','More')}</span></div>`},
 colours:`<h3>Card Colours</h3>${setTwo(s,'colours',['gold','Gold and Silver'],['green','Green and Red'],p)}
 <p class="muted small">${s.colours==='gold'?'Gold cards are plus and silver cards are minus.':'Green cards are plus and red cards are minus.'}</p>`});
/* the betting rule comes from the admin portal (v0.4.10). It is kept on the phone, so Table Top has it without a signal;
   a night keeps the rule it started with */
const raiseRule=id=>{const k={redlion:'lion',spike:'spike'}[id];if(net.site&&net.site.play)return !!net.site.play[(k||'shift')+'Raise'];try{return localStorage.getItem(RAISE_KEY+(k?'-'+k:''))==='1'}catch(e){return false}};
const raiseName=s=>s.raise?'One Raise':s.rules?'Match or Junk':'Match or Fold';
/* the settings people rarely change sit in one closed row that sums them up, and opens when tapped */
const cardWord=s=>s.colours==='gold'?'Gold and silver cards':'Green and red cards';
const shSum=(s,lead)=>[[lead,`${fmt(s.startCredits)} credits`,`${fmt(s.buyIn)} buy-in`],s.tokens!=null?[plural(s.chips,'chip'),`${plural(s.tokens,'Shift Card')} each`]:[s.deals!=null?`${plural(s.deals,'deal')} each`:'One deal per game',s.betting&&s.chips?plural(s.chips,'chip'):'',cardWord(s)]].map(l=>l.filter(Boolean).join(' · ')).join('<br>');
const setRow=(s,body,lead,fixed)=>fixed?`<div class="setrow"><span><b>Game Settings</b><small>${shSum(s,lead)}</small></span></div>`
 :`<button class="setrow ${draft.open?'open':''}" data-a="set-open" aria-expanded="${!!draft.open}"><span><b>Game Settings</b>${draft.open?'':`<small>${shSum(s,lead)}</small>`}</span><i aria-hidden="true">›</i></button>${draft.open?`<div class="setin">${body}</div>`:''}`;
const ruleLine=s=>s.betting?`Halcyon Rules · ${raiseName(s)} · Most chips wins the pot`:'Printed Rules · Most deals won takes the pot';
function shiftBody(s,p){
 s=p==='lb'?s:Object.assign({},s,{raise:raiseRule()});
 const on=s.betting,{step,colours}=setBits(s,p);
 const bet=`<h3>Betting</h3>${setTwo(s,'betting',[true,'On'],[false,'Off'],p)}<p class="muted small rl">${ruleLine(s)}</p>`;
 const boxes=`<div class="set2 boxed">${step('startCredits','Starting Credits',fmt(s.startCredits))}${step('buyIn','Buy-In per Game',fmt(s.buyIn))}${step('deals','Deals Each',s.deals)}${on?step('chips','Chips per Game',s.chips):''}</div>${colours}`;
 return p==='lb'?setRow(s,bet+boxes,betLead(s)):bet+setRow(s,boxes);
}
const betLead=s=>s.betting===undefined?'':s.betting?`Betting On, ${raiseName(s)}`:'Betting Off';
function shiftSetV(){
 const v=draft.variant;
 return `<div class="pane page scroll choose"><header class="who"><span class="nm">${nameOf(v)}</span></header>
 ${v==='spike'?spikeBody(draft.spike,'sh'):v==='redlion'?lionBody(draft.redlion,'sh'):shiftBody(draft.shift,'sh')}
 <div class="row foot"><button class="btn ghost" data-a="play">Back</button><button class="btn primary" data-a="sh-names">Continue</button></div></div>`;
}
const statNote=()=>net.profile&&ONLINE_OK&&!gameOK(draft.variant)?`<br>${nameOf(draft.variant)} nights don’t count towards profile stats yet.`:'';
const shiftSummary=()=>{const s=draft.shift;return `<p class="nb"><b>Coruscant Shift: ${s.betting?'Halcyon Rules':'Printed Rules'}</b><br>${fmt(s.buyIn)} buy-in · ${plural(s.deals,'deal')} each${s.betting?` · ${plural(s.chips,'chip')} · ${raiseName({raise:raiseRule()})}`:''}${statNote()}</p>`};

/* ---------- in the game ---------- */
const stage=()=>{const g=st.game;return `${g.no}.${g.round}.${g.phase}.${g.draw||0}`};
/* the number a player has picked but not yet locked in; it clears itself on the next step */
const picked=(seat,def)=>{const u=ui[seat];return u.shk===stage()&&u.shn!=null?u.shn:def};
const setPick=(seat,n)=>{const u=ui[seat];u.shk=stage();u.shn=n};
function shHead(seat,side){
 if(isLion(st))return lionHead(seat,side);if(isSpike(st))return spikeHead(seat,side);
 const g=st.game,q=g.ps[seat],on=st.settings.betting;
 return stageHeader(seat,`Game ${g.no}`,`<span class="nwr">Deal ${g.round}<small>/${g.deals}</small></span>`,side,q.sitOut?'':on?`<span class="cs"><b data-chips="${seat}">${q.chips}</b> ${q.chips===1?'Chip':'Chips'} Left</span>`:`<span class="cs"><b>${q.won}</b> Won</span>`);
}
/* Coruscant Shift bets chips. Red Lion Shift bets credits, straight into the pot */
const chipsOn=()=>st.settings.betting&&!oneDeal(st);
const waitFor=l=>`Waiting for ${l.map(name).join(', ')}${st.game.clash?' to check their cards':''}.`;
const numKeys=(list,sel,off)=>`<div class="keep" style="--n:${list.length}">${list.map(n=>`<button class="${n===sel?'on':''}" data-a="sh-n" data-n="${n}" aria-pressed="${n===sel}" ${off&&off(n)?'disabled':''}>${n}</button>`).join('')}</div>`;
const upTo=n=>Array.from({length:n+1},(_,i)=>i);
function shiftV(seat){
 const g=st.game,q=g.ps[seat],on=st.settings.betting,ph=g.phase,act=SE.actor(g);
 if(ph==='coin')return shiftCoinV(seat);
 if(ph==='result')return shiftResultV(seat);
 if(ph==='over')return overV(seat);
 const wait=SE.live(g).filter(i=>!g.ps[i].ready), pane=(side,mid,foot,cls)=>`<div class="pane sh ${cardSet()}">${shHead(seat,side)}<div class="grow ${cls==null?'ctr':cls}">${mid}</div>${foot||''}</div>`;
 const dealer=obTop('Dealer',seat===g.dealer?'You':name(g.dealer),col(g.dealer),ph==='deal'?'Dealing':'Rolls the Dice');
 if(iced(seat))return pane(g.target?targetBox():dealer,iceV(seat,true),'','icy');
 if(q.out)return pane(g.target?targetBox():dealer,`<p class="muted">You’re out of chips, so you sit out the rest of this game.</p>`);
 if(ph==='deal')return pane(dealer,'<p class="muted">Your cards are being dealt.</p>')+shiftDealV(seat);
 if(ph==='roll')return pane(dealer,seat===g.dealer?'<p class="say">Roll for the Target</p><p class="muted">The gold die is the number to aim for. The silver die is the shape that breaks a tie.</p>':`<p class="say">${name(g.dealer)} Rolls Next</p><p class="muted">Look at your five cards, but keep them hidden.</p>`,
  seat===g.dealer?'<button class="btn primary" data-a="sh-dice">Roll the Dice</button>':'');
 if(q.fold)return pane(targetBox(),`<p class="say">You Folded</p><p class="muted">Put all your cards on the discard pile.</p>${waitLine('Next Deal Soon')}`);
 const t=g.target,tb=targetBox();
 if(ph==='select'){
  const roll=tumbling(seat);
  if(roll||!standIn(seat)&&ui[seat].saw!==`${g.no}.${g.round}`){
   const v=sgn(t.v),s=t.suit;
   return pane(dealer,`<div class="bigdice ${roll?'rolling':''}">${goldDie(v)}${suitDie(s)}</div><p class="say">${roll?'Rolling…':`Aim for ${sgn(t.v)}`}</p><p class="muted">${roll?'&nbsp;':`${Suits(t.suit)} break a tie. Look at your five cards.`}</p>`,
    `<button class="btn primary" data-a="sh-saw" ${roll?'disabled':''}>Choose My Cards</button>`)}
  if(q.ready)return pane(tb,`<p class="say">Locked In: Keeping ${q.keep}</p><p class="muted">${SE.drawn(q)?`You draw ${plural(SE.drawn(q),'card')} in the Sabacc Shift.`:'You keep all five, so you draw no cards.'}</p>${waitLine(waitFor(wait))}`,'<button class="btn ghost" data-a="sh-change">Change</button>');
  if(standIn(seat))return pane(tb,`<p class="say">Keep All Five for ${name(seat)}</p><p class="muted">Leave ${name(seat)}’s cards face down. Only ${name(seat)} can choose which to swap.</p>`,`<button class="btn primary" data-a="sh-keepall">${moveLab('stand','Keep All 5')}</button>`);
  const n=picked(seat,null);
  return pane(tb,`<p class="say">How Many Cards Are You Keeping?</p>${numKeys(upTo(SE.HAND),n)}<p class="hint">Put them face down. Once kept, a card can’t go back.</p>${nextLine(on?'Bet or Fold':'Stay or Fold')}`,
   `<button class="btn primary" data-a="sh-keep" ${n==null?'disabled':''}>${n==null?'Pick a Number':n===SE.HAND?moveLab('stand','Keep All 5'):moveLab('trade',`Keep ${n}, Draw ${SE.HAND-n}`)}</button>`,'');
 }
 if(ph==='bet1'||ph==='bet2'){
  const left=SE.toCome(g),after=ph==='bet1'?'Sabacc Shift':on?'Reveal':'Improve';
  const nxt=nextLine(left.length?(left[0]===seat?'Your Turn':name(left[0])):after);
  const kept=ph==='bet1'?`You kept ${plural(q.keep,'card')}.`:on?`You have ${plural(SE.held(q),'card')}.`:`You drew ${plural(SE.drawn(q),'new card')}.`;
  if(act!==seat){const done=q.acted&&SE.owed(g,seat)<1;
   return pane(tb,`<p class="say">${name(act)} Is Choosing</p><p class="muted">${done?(on?'You’re in.':'You’re staying in.'):kept}</p>${nxt}`)}
  /* only the card moves have pictures: a bet stays as words and numbers */
  const btns=(a,l,small)=>{const p=l==='Stay In';return `<div class="row acts"><button class="btn" data-a="sh-fold">${moveLab(p&&'junk','Fold')}</button><button class="btn primary" data-a="sh-stay">${moveLab(p&&'stand',l,small)}</button></div>`};
  if(standIn(seat))return pane(tb,`<p class="say">${on?'Fold':'Stay In or Fold'} for ${name(seat)}</p><p class="muted">${on?'Chips can’t be bet for someone who is offline.':kept}</p>${nxt}`,on?`<button class="btn primary" data-a="sh-fold">Fold for ${name(seat)}</button>`:btns('','Stay In'));
  if(!on)return pane(tb,`<p class="say">Stay In or Fold?</p><p class="muted">${kept}${ph==='bet1'&&SE.drawn(q)?` Stay in to draw ${SE.drawn(q)} more.`:''}</p>${nxt}`,btns('','Stay In'));
  const more=SE.raiseCap(st),owe=SE.owed(g,seat);
  if(g.bet&&more){const n=Math.min(more,picked(seat,1));
   return pane(tb,`<p class="say">Match, Raise or Fold?</p><p class="muted">The bet is ${plural(g.bet,'chip')}, and ${SE.MAX_BET} is the most. Raise it by:</p><div class="betbox"><button data-a="sh-n" data-n="${n-1}" aria-label="Raise by less" ${n<=1?'disabled':''}>−</button><b>${n}</b><button data-a="sh-n" data-n="${n+1}" aria-label="Raise by more" ${n>=more?'disabled':''}>+</button></div>${nxt}`,
    `<div class="row acts rl3"><button class="btn" data-a="sh-fold">Fold<small>Out This Deal</small></button><button class="btn" data-a="sh-raise">Raise<small>To ${plural(g.bet+n,'Chip')}</small></button><button class="btn primary" data-a="sh-stay">Match<small>${plural(owe,'Chip')}</small></button></div>`)}
  if(g.raised!=null&&owe<g.bet)return pane(tb,`<p class="say">${name(g.raised)} Raised to ${g.bet}</p><p class="muted">Put in ${plural(owe,'more chip')} to match, or fold and lose what you’ve put in.</p>${nxt}`,btns('',`Match ${owe}`,owe===1?'Chip':'Chips'));
  if(g.bet!=null)return pane(tb,`<p class="say">${g.bet?`Match ${plural(g.bet,'Chip')} or Fold?`:'Stay In or Fold?'}</p><p class="muted">${g.bet?`${st.settings.raise&&g.raised==null&&g.bet>=SE.MAX_BET?`${SE.MAX_BET} chips is the most, so it can’t be raised.`:kept} Fold and you lose the chips you’ve already put in.`:'There are no chips left to bet with.'}</p>${nxt}`,btns('',g.bet?`Match ${g.bet}`:'Stay In',g.bet?(g.bet===1?'Chip':'Chips'):''));
  const cap=SE.betCap(g),n=Math.min(cap,picked(seat,1));
  if(!cap)return pane(tb,`<p class="say">Stay In or Fold?</p><p class="muted">Someone has no chips left, so there is no bet this time.</p>${nxt}`,btns('','Stay In'));
  return pane(tb,`<p class="say">Bet or Fold?</p><div class="betbox"><button data-a="sh-n" data-n="${n-1}" aria-label="Bet less" ${n<=1?'disabled':''}>−</button><b>${n}</b><button data-a="sh-n" data-n="${n+1}" aria-label="Bet more" ${n>=cap?'disabled':''}>+</button></div>${nxt}`,btns('',`Bet ${n}`,n===1?'Chip':'Chips'));
 }
 if(ph==='shift'){
  const n=SE.drawn(q);
  if(q.ready)return pane(tb,`<p class="say">${n?`You Drew ${plural(n,'New Card')}`:'You Kept All Five'}</p><p class="muted">Look, but keep them hidden. ${waitFor(wait)}</p>`);
  return pane(tb,`<p class="say flash">Sabacc Shift!</p><p class="muted">Discard the ${plural(n,'card')} you didn’t keep, then draw <b>${n} new</b>.</p>${nextLine(on?'Improve':'Stay or Fold')}`,`<button class="btn primary" data-a="sh-drawn">${moveLab('trade',`I’ve Drawn ${n}`)}</button>`);
 }
 if(ph==='improve'){
  const d=SE.drawn(q);
  if(q.ready)return pane(tb,`<p class="say">Locked In: ${plural(SE.held(q),'Card')}</p><p class="muted">${on?'Bet or fold comes next.':'The reveal comes next.'}</p>${waitLine(waitFor(wait))}`,d?'<button class="btn ghost" data-a="sh-change">Change</button>':'');
  if(standIn(seat))return pane(tb,`<p class="say">Finish the Hand for ${name(seat)}</p><p class="muted">${q.keep?'Discard all the new cards.':'Add one new card, then discard the rest.'}</p>`,`<button class="btn primary" data-a="sh-addmin">${q.keep?moveLab('stand','Add None'):moveLab(d>1?'part':'gain','Add 1')}</button>`);
  const n=picked(seat,null);
  return pane(tb,`<p class="say">How Many New Cards Are You Adding?</p>${numKeys(upTo(d),n,k=>!q.keep&&!k)}<p class="hint">${q.keep?'Add any that help, then discard the rest.':'You kept none, so add at least one. Discard the rest.'}</p>${nextLine(on?'Bet or Fold':'Reveal')}`,
   `<button class="btn primary" data-a="sh-add" ${n==null?'disabled':''}>${n==null?'Pick a Number':n?moveLab(d>n?'part':'gain',`Add ${n}, Discard ${d-n}`):moveLab('stand','Add None')}</button>`,'');
 }
 if(ph==='reveal')return shiftRevealV(seat,wait);
 if(ph==='draw')return shiftTieV(seat,pane);
 return '';
}
function shiftCoinV(seat){
 const g=st.game,r=g.coin,h=coinV(seat);
 /* the same spinning arrow as Kessel Sabacc, but it picks the first dealer */
 return h.replace('Who Starts?','Who Deals?').replace(/<div class="ob">[\s\S]*?<\/div><div class="tools/,`<div class="ob">${oneDeal(st)?obTop(gameName(st),'Ready','','Spin Next'):obTop('Coruscant Shift',st.settings.betting?'Halcyon':'Printed','',`${plural(g.deals,'Deal')}`)}</div><div class="tools`)
  .replace('whoever starts.','the first dealer.').replace('Spin to Start','Spin for Dealer').replace('You Start!','You Deal First!').replace(' Starts</p>',' Deals First</p>').replace('Start Round 1',oneDeal(st)?'Start Game 1':'Start Deal 1');
}
function shiftDealV(seat){
 const g=st.game,d=g.dealer,me=d===seat,lion=oneDeal(st),n=lion?'two':'five';
 return `<div class="dealov"><div class="dealcard" style="--tc:${col(d)}"><span class="fan ${lion?'f2':''}">${'<i></i>'.repeat(lion?2:5)}</span><span class="tw">${lion?`Game ${g.no}`:`Deal ${g.round} of ${g.deals}`}</span><b>${me?'Dealer':name(d)+' Deals'}</b><span class="tx">${me?`Shuffle, then deal ${n} cards to each player, face down.${isSpike(st)&&!isBasic()?' Turn over the top card to start the discard pile.':''}`:`${lion?'Two':'Five'} cards each. Keep yours hidden.`}${chipsOn()?' 1 chip each goes in.':''}</span>${me?'<button class="btn primary" data-a="dealt">Dealt</button>':''}</div></div>`;
}
function shiftRevealV(seat,wait){
 const g=st.game,q=g.ps[seat],n=SE.held(q),t=g.target,sum=SE.total(q),off=Math.abs(sum-t.v),full=q.cards.length===n;
 const head=shHead(seat,targetBox());
 if(q.ready)return `<div class="pane sh ${cardSet()}">${head}<div class="grow ctr"><div class="slots">${q.cards.map(c=>shCard(c)).join('')}</div><p class="say">${sgn(sum)}, ${off?`Off by ${off}`:'On Target'}</p><p class="muted">Locked in. ${waitFor(wait)}</p></div>${g.clash&&!q.fix?'':'<button class="btn ghost" data-a="sh-change">Edit My Cards</button>'}</div>`;
 /* one card at a time (AJ's choice, v0.4.6): its number, then the matching card from six. A zero needs one tap */
 const k=q.cards.length,free=v=>v?SE.SUITS.some(x=>SE.canAdd(q,v,x)||SE.canAdd(q,-v,x)):SE.canAdd(q,0),pk=full?null:picked(seat,null);
 const tally=`<div class="tally"><div class="slots">${Array.from({length:n},(_,i)=>i<k?`<button class="shc ${cardCls(q.cards[i].v)}" data-a="sh-un" data-i="${i}" aria-label="Remove ${cardSay(q.cards[i])}">${face(q.cards[i])}</button>`:`<span class="shc e ${i===k?'now':''}"></span>`).join('')}</div><span class="ctot"><b><small>Total</small> <em>${sgn(sum)}</em></b><span class="${off||!k?'':'ok'}">${!k?'&nbsp;':off?`${off} Away`:'On Target'}</span></span></div>`;
 const ask=(b,small)=>`<div class="oq">${small?`<small>${small}</small>`:''}<b>${b}</b></div>`,num=v=>`<button class="num ${v?'':'w z'}" data-a="${v?'sh-n':'sh-card'}" data-${v?'n':'v'}="${v}" ${free(v)?'':'disabled'} ${v?'':'aria-label="0, Sylop"'}><span>${v}</span>${v?'':icon('v-sylop')}</button>`;
 const card=(v,x)=>`<button class="${cardCls(v)}" data-a="sh-card" data-v="${v}" data-s="${x}" ${SE.canAdd(q,v,x)?'':'disabled'} aria-label="${cardSay({v,s:x})}"><span>${sgn(v)}</span>${suitSvg(x)}</button>`;
 const body=full?q.fix?clashV(seat)+'<p class="muted">Tap a card to change it.</p>':`<div class="oq"><b>All Cards In</b><small>Tap One to Change It</small></div>`
  :pk?ask('Which Card Is It?',`Card ${k+1} of ${n}`)+`<div class="ckeys c3">${[pk,-pk].map(v=>SE.SUITS.map(x=>card(v,x)).join('')).join('')}<button class="w bk" data-a="sh-nback">${icon('undo')}Back</button></div>`
  :ask('What Number Is It?',`Card ${k+1} of ${n}`)+`<div class="ckeys c5">${[1,2,3,4,5,6,7,8,9,10,0].map(num).join('')}</div>`;
 return `<div class="pane sh rv one ${cardSet()}">${head}<div class="grow ${full?'ctr':''}">${tally}${body}</div>${full?'<button class="btn primary" data-a="lock">Lock In Cards</button>':''}</div>`;
}
function shiftTieV(seat,pane){
 const g=st.game,t=g.target,q0=g.ps[g.tied[0]];
 return pane(targetBox(),`<p class="say flash">Still a Tie!</p><p class="muted">${g.tied.map(name).join(' and ')} have ${plural(q0.suits,SE.SUIT_NAME[t.suit])} each, so each draws a card. The highest card wins. Draw again if they match.</p>`,
  highRow(seat));
}
/* online, each phone can say its own player won, and the host can say it for anyone */
const highRow=seat=>`<div class="row acts">${st.game.tied.filter(i=>mode!=='online'||net.view.me.host||(i===seat&&!standIn(seat))).map(i=>`<button class="btn hiw" style="border-color:${col(i)};color:${col(i)}" data-a="sh-high" data-i="${i}">${i===seat?'I Won':name(i)+' Won'}</button>`).join('')}</div>`;
const howText=(R,r,t)=>{
 if(isLion(st))return lionHow(R,r,t);if(isSpike(st))return spikeHow(R,r);
 if(r.fold)return 'Folded.';
 const took=R.took==null?'Wins the deal.':`Wins ${plural(R.took,'chip')}.`;
 if(R.how==='fold')return `Everyone else folded. ${took}`;
 const off=r.off?`Off by ${r.off}.`:'On target.',su=r.suits!=null?` ${r.suits} ${suitWord(t.suit,r.suits)}.`:'';
 return `${off}${su}${r.win?`${R.how==='draw'?' Highest card.':''} ${took}`:''}`};
/* the winner comes first, except on the Table Screen, where the order would give the result away before the cards turn over */
const shRows=(g,seats)=>(seats?g.results.rows:g.results.rows.slice().sort((a,b)=>b.win-a.win)).map(r=>`<div class="${r.win?'win':''}" data-r="${r.i}" style="--oc:${col(r.i)}"><span class="n"><span class="nn">${name(r.i)}</span>${r.win?'<span class="badge">Winner</span>':''}</span><span class="hr">${r.cards.map(c=>shCard(c)).join('')}</span><span class="v">${r.total==null?'':sgn(r.total)}</span><span class="d">${howText(g.results,r,g.target)}</span></div>`).join('');
function shiftResultV(seat){
 const g=st.game,R=g.results,me=R.rows.find(r=>r.i===seat);
 return `<div class="pane sh ${cardSet()}">${shHead(seat,me?obTop(oneDeal(st)?'This Game':'This Deal',me.win?'You Won':me.fold?(isSpike(st)?'Junked':'You Folded'):'You Lost',me.win?'var(--good)':'var(--blood)',isSpike(st)?(g.took?'Both Pots Won':st.settings.betting?'Game Pot Only':''):`Target ${sgn(g.target.v)}`):obTop(oneDeal(st)?'This Game':'This Deal','Sat Out'))}
 <div class="grow"><div class="r3">${shRows(g)}</div></div>
 <button class="btn primary" data-a="next">${g.over?'See Game Result':'Next Deal'}</button></div>`;
}
function shiftSplashV(seat){
 const R=st.game.results,r=R&&R.rows.find(x=>x.i===seat);if(!r)return '';
 return `<button class="splash ${r.win?'w':'l'}" data-a="splash-x"><span class="sres">${r.win?'Winner':r.fold?foldWord()+'ed':'Loser'}</span>${r.total==null?'':`<span class="hand">${isSpike(st)?`${r.hand?r.hand+', ':''}Total ${sgn(r.total)}`:`${sgn(r.total)}, ${r.off?`Off by ${r.off}`:'On Target'}`}</span>`}<span class="muted">${r.win?(oneDeal(st)?`You win ${isSpike(st)?bothPots():`${fmt(st.game.pot)} credits`}.`:R.took==null?'You win the deal.':`You win ${plural(R.took,'chip')}.`):`${name(R.rows.find(x=>x.win).i)} wins ${isSpike(st)&&st.game.took?'both pots':oneDeal(st)?'the pot':'the deal'}.`}</span><span class="tap">Tap to See the ${oneDeal(st)?'Cards':'Deal'}</span></button>`;
}
function shiftHistoryV(g){
 if(!g.history.length)return '';
 return `<div class="rh ${cardSet()}"><h3 class="rht">${oneDeal(st)?'This Game':'Deal History'}</h3>${g.history.map(h=>{const w=h.rows.find(r=>r.win);
  return `<div class="rhr hw" style="--wc:${col(w.i)}"><span class="rn">${oneDeal(st)?`G${g.no}`:`D${h.round}`}</span><div><span class="muted small">${h.target?`Target ${sgn(h.target.v)}, ${Suits(h.target.suit)}`:st.settings.betting?`Sabacc Pot ${h.took?'Won':'Carried Over'}`:'Aim for 0'}${h.rolls?`. ${(n=>isSpike(st)?n?plural(n,'Sabacc Shift'):'No Sabacc Shift':['No Spike Match','1 Spike Match','2 Spike Matches','3 Spike Matches'][n])(h.rolls.filter(r=>r[0]===r[1]).length)}`:''}</span>${h.rows.slice().sort((a,b)=>b.win-a.win).map(r=>`<span class="rhp sh2 ${r.win?'w':''}" style="--oc:${col(r.i)}"><b>${name(r.i)}</b><span class="lbl">${r.fold?foldWord()+'ed':r.total==null?`Everyone Else ${foldWord()}ed`:isSpike(st)?`${r.hand?r.hand+', ':'Total '}${sgn(r.total)}`:`${sgn(r.total)}, ${r.off?`Off by ${r.off}`:'On Target'}`}</span><em class="${r.win?'gain':''}"><b>${r.win?(oneDeal(st)?`+${fmt(g.pot+(g.took||0))}`:h.took==null?'Won':`+${h.took}`):''}</b></em></span>`).join('')}</div></div>`}).join('')}</div>`;
}
function shiftMid(){
 const g=st.game,on=chipsOn(),lion=oneDeal(st),sp=isSpike(st)&&st.settings.betting,lb=on?'Chips':lion?'Cards':'Won',v=i=>on?g.ps[i].chips:lion?(g.ps[i].fold?0:g.ps[i].keep):g.ps[i].won;
 const row=c=>`<div class="pots ${c} ${on||sp?'':'off'}"><div class="mc pot" aria-label="${sp?'Game ':''}Pot ${fmt(potNow())} credits"><span class="lb">${sp?'Game ':''}Pot</span><b>${fmt(potNow())}</b></div>${on?`<div class="mc pot sp"><span class="lb">Chips In</span><b>${g.chipsIn}</b></div>`:sp?`<div class="mc pot sp"><span class="lb">Sabacc Pot</span><b>${fmt(sabNow())}</b></div>`:''}${st.players.map((p,i)=>`<div class="mc pl ${g.ps[i].fold?'gone':''}" data-p="${i}" style="--oc:${col(i)}"><b>${name(i)}</b><span class="bt">${lb}<b ${lion&&!on?`data-cards="${i}"`:''}>${v(i)}</b></span></div>`).join('')}</div>`;
 return `<div class="mid" aria-label="Pot and ${on?'chips':lion?'cards':'deals won'}">${row('flip')}<span class="split"></span>${row('')}</div>`;
}

/* ---------- the Guide ---------- */
const SHIFT_TABS=[['play','How to Play'],['cards','Cards and Dice']];
const rx=(b,t)=>`<i class="rx"><b>${b}:</b> ${t}</i>`, gCard=(art,h,body)=>`<div><span class="gic">${art}</span><b>${h}</b><span>${body}</span></div>`;
function shiftGuide(tab){
 const card=gCard;
 if(tab==='cards')return `<div class="rules cards shcol-gold"><p>Coruscant Shift uses a 62-card deck: Three shapes, each with cards from +1 to +10 and −1 to −10, and two zeros.</p>
  <div class="guide">${card(`${shCard(7,'c')}${shCard(-4,'s')}`,'Plus and Minus','Gold cards add and silver cards take away. In other decks, green adds and red takes away. Pick your deck’s colours in the settings.')}
  ${card(`${shCard(5,'c')}${shCard(-5,'c')}`,'Circles','20 cards: +1 to +10 and −1 to −10.')}
  ${card(`${shCard(5,'t')}${shCard(-5,'t')}`,'Triangles','20 cards: +1 to +10 and −1 to −10.')}
  ${card(`${shCard(5,'s')}${shCard(-5,'s')}`,'Squares','20 cards: +1 to +10 and −1 to −10.')}
  ${card(`${shCard(10,'t')}${shCard(-9,'t')}`,'Finding the Shape',rx('Gold and Silver Decks','Low cards show a plain shape. Some high cards have a decorated emblem, so look for the small black shape inside it.')+rx('Green and Red Decks','The shape is repeated to match the number. Three triangles on a green card is +3.'))}
  ${card(shCard(0),'Sylops (Zeros)','There are two. A zero adds nothing to your total, but it counts as every shape when there’s a tie.')}
  ${card(goldDie('+5'),'Gold Die','The number to aim for: 0, +5, −5, +10 or −10. There are two sides with 0, so it comes up more often.')}
  ${card(suitDie('t'),'Silver Die','The shape that breaks a tie: Circle, triangle or square.')}</div></div>`;
 return `<div class="guide rulecards shcol-gold">
  ${card(goldDie('+5'),'1. The Aim','Get your cards as close as you can to the number on the gold die.'+rx('Example','The target is +5. Cards of +7 and −2 make exactly +5.'))}
  ${card(shCard(3,'t'),'2. The Deal','The dealer gives everyone five cards, then rolls both dice. The dealer changes every time.'+rx('Betting On','Everyone puts in 1 chip to play.'))}
  ${card(shCard(5,'s'),'3. Select','Put the cards you want to keep face down, then tell the Datapad how many. Nobody sees which ones.'+rxi('stand','Keep All 5','You draw no cards.')+rxi('trade','Keep Fewer','You’ll swap the rest for new cards.')+rx('Be Careful','Once you keep a card, you can’t take it back.'))}
  ${card(suitDie('c'),'4. First Choice',rx('Betting On','The first player bets 1 to 3 chips. '+((view==='game'&&st&&st.variant==='shift'?st.settings.raise:raiseRule())?'Everyone else matches it, raises it or folds. Only one raise is allowed in each betting step, and everyone still in must match it or fold. The bet can never go above 3 chips each, so a bet of 3 can’t be raised.':'Everyone else matches it or folds. Nobody can raise.')+' If you fold, you’re out until the next deal and lose the chips you put in.')+rx('Betting Off','Choose one:')+rxi('stand','Stay In','Carry on with this deal.')+rxi('junk','Fold','You’re out until the next deal.'))}
  ${card(shCard(-4,'c'),'5. Sabacc Shift','Discard the cards you didn’t keep, then draw the same number of new ones.'+rxi('trade','I’ve Drawn','Tap this once you have your new cards.'))}
  ${card(shCard(2,'t'),'6. Improve','You need at least one card in the end. Look at your new cards, then choose:'+rxi('gain','Add Them All','Every new card helps.')+rxi('part','Add Some','Keep the ones that help and discard the rest.')+rxi('stand','Add None','Discard all the new cards.'))}
  ${card(suitDie('s'),'7. Second Choice',rx('Betting On','Bet or fold again after you improve.')+rx('Betting Off','Stay in or fold after you draw, before you improve.'))}
  ${card(goldDie('0'),'8. The Reveal','Everyone enters their cards and the closest total wins. Enter one card at a time: Tap its number, then the matching card.'+rx('A Tie','The most cards with the silver die’s shape wins. Zeros count as every shape. The Datapad counts them for you.')+rx('Still a Tie','Each tied player draws a card. The highest wins.'))}
  ${card(goldDie('+10'),'9. Winning','The game ends when everyone has dealt the set number of times.'+rx('Betting On (Halcyon Rules)','The most chips wins the credits pot.')+rx('Betting Off (Printed Rules)','The most deals won wins the credits pot.'))}</div>`;
}

/* ---------- taps ---------- */
function shiftHandle(a,el,seat,u){
 const n=el.dataset.n!=null?+el.dataset.n:null, go=x=>{dispatch(Object.assign({seat},x));return false};
 switch(a){
 case 'game':draft.variant=el.dataset.g;return true;
 case 'game-ok':draft.open=false;if(draft.host){view='host';return true}ttFresh();view=draft.variant==='kessel'?'names':'shiftset';return true;
 case 'sh-step':touch(draft.variant);stepShift(draft[draft.variant],el.dataset.k,+el.dataset.d);return true;
 case 'sh-set':{touch(draft.variant);const v=el.dataset.v;const s=draft[draft.variant];s[el.dataset.k]=v==='true'?true:v==='false'?false:v;if(s.rules&&s.startCredits<KE.stake(s))s.startCredits=s.buyIn*2;return true}
 case 'sh-names':view='names';return true;
 case 'gg':u.gg=el.dataset.g;u.tab='play';return true;
 case 'sh-dice':if(dispatch({type:'DICE'})&&mode!=='online'){tumble(0);tumble(1)}return false;   /* online, every phone rolls when the answer arrives (shAlert) */
 case 'sh-saw':u.saw=`${st.game.no}.${st.game.round}`;return true;
 case 'sh-n':setPick(seat,n);return true;
 case 'sh-keep':return go({type:'KEEP',n:picked(seat,null)});
 case 'sh-keepall':return go({type:'KEEP',n:SE.HAND});
 case 'sh-addmin':return go({type:'ADD',n:st.game.ps[seat].keep?0:1});
 case 'sh-raise':return go({type:'RAISE',n:Math.min(SE.raiseCap(st),picked(seat,1))});
 case 'sh-add':return go({type:'ADD',n:picked(seat,null)});
 case 'sh-change':return go({type:'CHANGE'});
 case 'sh-drawn':return go({type:'DRAWN'});
 case 'sh-fold':return go({type:'FOLD'});
 case 'sh-stay':return go({type:'STAY',n:Math.min(SE.betCap(st.game),picked(seat,1))});
 case 'sh-nback':u.shn=null;return true;
 case 'sh-card':u.shn=null;return go({type:'CARD',v:+el.dataset.v,s:el.dataset.s||null});
 case 'sh-un':return go({type:'UNCARD',i:+el.dataset.i});
 case 'rl-aimed':return go({type:'AIMED'});
 case 'rl-move':return go({type:'MOVE',m:el.dataset.m});
 case 'rl-bet':return go({type:'STAY',n:Math.min(ENGINES[st.variant].betCap(st),picked(seat,1)*LE.UNIT)});
 case 'rl-check':return go({type:'STAY',n:0});
 case 'rl-raise':return go({type:'RAISE',n:Math.min(ENGINES[st.variant].raiseCap(st),picked(seat,1)*LE.UNIT)});
 case 'rl-spike':if(dispatch({type:'SPIKE'})&&mode!=='online'){tumble(0);tumble(1)}return false;
 case 'rl-go':return go({type:'GO'});
 case 'sh-high':dispatch({type:'HIGH',seat:+el.dataset.i});return false;
 }
 return null;
}
