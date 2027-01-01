/* ============================================================
   Sabacc Datapad: the Red Lion Shift screens for Table Top (v0.4.5).
   The rules are in src/redlion.js. The card entry, tie, result and
   history pictures are shared with Coruscant Shift (src/shiftui.js).
   ============================================================ */
/* "Lion Rampant" by Sodacan, CC BY-SA 3.0, recoloured. The credit is at the end of the Guide. */
const LION_ART=`/*LIONART*/`;
const lionBuyIn=()=>{const s=Object.assign({},draft.redlion,{raise:raiseRule('redlion')});return `${fmt(s.buyIn)} buy-in · ${lionBetLead(s)}`};
const lionBetLead=s=>s.betting===undefined?'':s.betting?`Betting On, ${raiseName(s)}`:'Betting Off';
const lionRule=s=>s.betting?`Bet up to ${fmt(LE.betMax({settings:s}))} credits after Draws 1 and 2 · ${raiseName(s)}`:'No bets or folding · Winner takes the pot';
function lionBody(s,p){
 s=p==='lb'?s:Object.assign({},s,{raise:raiseRule('redlion')});
 const x=setBits(s,p),boxes=`<div class="set2 boxed">${x.step('startCredits','Starting Credits',fmt(s.startCredits))}${x.step('buyIn','Buy-In per Game',fmt(s.buyIn))}</div>${x.colours}`;
 const bet=`<h3>Betting</h3>${setTwo(s,'betting',[true,'On'],[false,'Off'],p)}<p class="muted small rl">${lionRule(s)}</p>`;
 /* online, a server from before v0.4.14 has no betting in this game, so the choice is left out */
 if(p==='ho'&&!(net.site&&net.site.play&&'lionRaise' in net.site.play)||p==='lb'&&s.betting===undefined)return setRow(s,boxes);
 return p==='lb'?setRow(s,bet+boxes,lionBetLead(s)):bet+setRow(s,boxes);
}
const lionSummary=()=>`<p class="nb"><b>Red Lion Shift</b><br>${lionBuyIn()}${statNote()}</p>`;

const spikeDie=n=>`<span class="die spd">${icon('v-'+n,'vi')}</span>`;
/* how many cards a player holds: none once they have folded */
const cardsLine=(q,seat)=>{const n=q.fold?0:q.keep;return q.sitOut?'':`<span class="cs"><b data-cards="${seat}">${n}</b> ${n===1?'Card':'Cards'}</span>`};
function lionHead(seat,side){
 const g=st.game,q=g.ps[seat],ph=g.phase;
 const big=ph==='draw'||ph==='spike'||ph==='bet'?`<span class="nwr">Draw ${g.draw}<small>/${LE.DRAWS}</small></span>`:ph==='deal'?'Deal':ph==='roll'||ph==='aim'?'Target':'Reveal';
 return stageHeader(seat,`Game ${g.no}`,big,side,cardsLine(q,seat));
}
const lionMoved={add:'You added a card.',swap:'You swapped a card.',stay:'You stayed.'};
function lionV(seat){
 const g=st.game,q=g.ps[seat],ph=g.phase,act=LE.actor(g),t=g.target;
 if(ph==='coin')return shiftCoinV(seat);
 if(ph==='result')return shiftResultV(seat);
 if(ph==='over')return overV(seat);
 const wait=LE.live(g).filter(i=>!g.ps[i].ready),pane=(side,mid,foot)=>`<div class="pane sh ${cardSet()}">${lionHead(seat,side)}<div class="grow ctr">${mid}</div>${foot||''}</div>`;
 const deals=seat===g.dealer,dealer=s=>obTop('Dealer',deals?'You':name(g.dealer),col(g.dealer),s);
 if(ph==='deal')return pane(dealer('Dealing'),'<p class="muted">Your cards are being dealt.</p>')+shiftDealV(seat);
 if(ph==='roll')return pane(dealer('Rolls the Dice'),deals?'<p class="say">Roll for the Target</p><p class="muted">The gold die is the number to aim for. The silver die is the shape that breaks a tie.</p>':`<p class="say">${name(g.dealer)} Rolls Next</p><p class="muted">Look at your two cards, but keep them hidden.</p>`,
  deals?'<button class="btn primary" data-a="sh-dice">Roll the Dice</button>':'');
 if(ph==='aim'){
  const roll=tumbling(seat),v=sgn(t.v),s=t.suit;
  return pane(obTop('Next','Draw 1','',q.ready?waitFor(wait):`${LE.DRAWS} Draws to Go`),`<div class="bigdice ${roll?'rolling':''}">${goldDie(v)}${suitDie(s)}</div><p class="say">${roll?'Rolling…':`Aim for ${sgn(t.v)}`}</p><p class="muted">${roll?'&nbsp;':q.ready?waitFor(wait):`${Suits(t.suit)} break a tie. The target stays the same all game.`}</p>`,
   `<button class="btn primary" data-a="rl-aimed" ${roll||q.ready?'disabled':''}>${q.ready?'Ready':'I’m Ready'}</button>`)}
 if(q.fold)return pane(targetBox(),`<p class="say">You Folded</p><p class="muted">Put your cards on the discard pile. You’re out until the next game${q.paid?`, and your ${fmt(q.paid)} credits stay in the pot`:''}.</p>${deals&&ph==='spike'?nextLine('Spike Dice'):waitLine('Next Game Soon')}`,deals&&ph==='spike'?(!g.spike?'<button class="btn primary" data-a="rl-spike">Roll the Spike Dice</button>':!tumbling(seat)&&!LE.matched(g)?`<button class="btn primary" data-a="rl-go">Start Draw ${g.draw+1}</button>`:''):'');
 if(ph==='bet')return lionBetV(seat,pane);
 if(ph==='draw'){
  const nx=g.order.slice(g.pos+1).find(i=>!g.ps[i].fold),nxt=nextLine(nx!=null?(nx===seat?'Your Turn':name(nx)):g.draw>=LE.DRAWS?'Reveal':st.settings.betting?'Bet or Fold':'Spike Dice');
  if(act!==seat){const m=q.did[g.draw-1];
   return pane(targetBox(),`<p class="say">${name(act)} Is Choosing</p><p class="muted">${m?`${lionMoved[m]} You have ${plural(q.keep,'card')}.`:'Keep your cards hidden.'}</p>${nxt}`)}
  if(standIn(seat))return pane(targetBox(),`<p class="say">Stay for ${name(seat)}</p><p class="muted">Cards can’t be drawn for someone who is offline.</p>${nxt}`,`<button class="btn primary" data-a="rl-move" data-m="stay">${moveLab('stand','Stay')}</button>`);
  const b=(m,i,l,c)=>`<button class="btn ${c||''}" data-a="rl-move" data-m="${m}">${moveIcon(i)}<span class="bl">${l}</span></button>`;
  return pane(targetBox(),`<p class="say">Add, Swap or Stay?</p><p class="muted">${g.draw===LE.DRAWS?'This is your last draw.':'Take any card from the draw pile, then tap what you did.'}</p>${nxt}`,
   `<div class="row acts mvs">${b('add','gain','Add')}${b('swap','trade','Swap')}${b('stay','stand','Stay','primary')}</div>`);
 }
 if(ph==='spike'){
  const roll=tumbling(seat),done=g.spike&&!roll,hit=done&&LE.matched(g),nxt=nextLine(`Draw ${g.draw+1}`),lab='<p class="lab">Spike Dice</p>';
  if(!g.spike)return pane(targetBox(),`${lab}<p class="say">${deals?'Will the Dice Match?':`${name(g.dealer)} Rolls the Dice`}</p><p class="muted">${g.noBet?'No bet this time, because someone has too few credits. ':''}${deals?'If they do':'If they match'}, everyone discards their hand and is dealt the same number of new cards.</p>${nxt}`,deals?'<button class="btn primary" data-a="rl-spike">Roll the Spike Dice</button>':'');
  const [a,b]=g.spike;
  return pane(targetBox(),`${lab}<div class="spk ${hit?'hit':''} ${roll?'rolling':''}">${spikeDie(a)}${spikeDie(b)}</div>${roll?'<p class="say">Rolling…</p><p class="muted">&nbsp;</p>':hit?`<p class="say flash">Discard Your Hand!</p><p class="muted">Discard every card and take <b>${q.keep} new</b>.${deals?' You deal them.':''}${q.ready?` ${waitFor(wait)}`:''}</p>`:`<p class="say">No Match</p><p class="muted">Keep your ${plural(q.keep,'card')}.</p>`}${roll||hit||!deals?nxt:''}`,
   roll?'':hit?`<button class="btn primary" data-a="rl-go" ${q.ready?'disabled':''}>${q.ready?'Ready':'I’ve Got My New Cards'}</button>`:deals?`<button class="btn primary" data-a="rl-go">Start Draw ${g.draw+1}</button>`:'');
 }
 if(ph==='reveal')return shiftRevealV(seat,wait);
 if(ph==='tie')return pane(targetBox(),`<p class="say flash">Still a Tie!</p><p class="muted">Same ${SE.SUIT_NAME[t.suit]} count, same number of cards and the same card values, so each draws a card. The highest card wins. Draw again if they match.</p>`,highRow(seat));
 return '';
}
/* one bet after Draw 1 and Draw 2, in credits */
function lionBetV(seat,pane){
 const g=st.game,q=g.ps[seat],E=ENGINES[st.variant],sp=isSpike(st),J=foldWord(),act=E.actor(g),U=E.UNIT,cr=n=>`${fmt(n)} credits`,left=E.toCome(g),tb=sp?aimBox():targetBox();
 const nxt=nextLine(left.length?(left[0]===seat?'Your Turn':name(left[0])):'Spike Dice'),have=`You have ${cr(st.players[seat].credits)}.`;
 if(act!==seat)return pane(tb,`<p class="say">${name(act)} Is Choosing</p><p class="muted">${q.acted&&E.owed(g,seat)<1?(q.put?`You’re in for ${cr(q.put)}.`:'You checked.'):g.bet?`The bet is ${cr(g.bet)}.`:'Keep your cards hidden.'}</p>${nxt}`);
 if(standIn(seat)){const chk=sp&&g.bet==null;   /* a check costs them nothing, so it is the safe choice */
  return pane(tb,`<p class="say">${chk?'Check':J} for ${name(seat)}</p><p class="muted">Credits can’t be bet for someone who is offline.</p>${nxt}`,chk?`<button class="btn primary" data-a="rl-check">Check for ${name(seat)}</button>`:`<button class="btn primary" data-a="sh-fold">${J} for ${name(seat)}</button>`)}
 const step=(max,verb)=>{const k=Math.min(max/U,picked(seat,1));return [k*U,`<div class="betbox cr"><button data-a="sh-n" data-n="${k-1}" aria-label="${verb} less" ${k<=1?'disabled':''}>−</button><b>${fmt(k*U)}</b><button data-a="sh-n" data-n="${k+1}" aria-label="${verb} more" ${k>=max/U?'disabled':''}>+</button></div>`]};
 const fold=`<button class="btn" data-a="sh-fold">${J}<small>Out This Game</small></button>`,two=(l,s,mid)=>`<div class="row acts rl3 ${mid?'':'two'}">${fold}${mid||''}<button class="btn primary" data-a="rl-bet">${l}<small>${s}</small></button></div>`;
 const more=E.raiseCap(st),owe=E.owed(g,seat);
 if(g.bet==null){const cap=E.betCap(st),[n,box]=step(cap,'Bet');
  return pane(tb,`<p class="say">${sp?'Check, Bet or Junk?':'Bet or Fold?'}</p><p class="muted">Everyone must match${sp?' a bet':' it'} to stay in. ${cap<E.betMax(st)?`${fmt(cap)} is the most everyone can cover.`:`${fmt(cap)} is the most.`}</p>${box}${nxt}`,two(`Bet ${fmt(n)}`,'Credits',sp?'<button class="btn" data-a="rl-check">Check<small>Bet Nothing</small></button>':''))}
 if(more){const [n,box]=step(more,'Raise by');
  return pane(tb,`<p class="say">Match, Raise or ${J}?</p><p class="muted">The bet is ${cr(g.bet)}. ${more>U?'Raise it by:':`You can raise it to ${fmt(g.bet+n)}, once only.`}</p>${more>U?box:''}${nxt}`,`<div class="row acts rl3">${fold}<button class="btn" data-a="rl-raise">Raise<small>To ${fmt(g.bet+n)}</small></button><button class="btn primary" data-a="rl-bet">Match<small>${fmt(owe)} Credits</small></button></div>`)}
 if(g.raised!=null&&owe<g.bet)return pane(tb,`<p class="say">${name(g.raised)} Raised to ${fmt(g.bet)}</p><p class="muted">Put in ${fmt(owe)} more to match. ${have}</p>${nxt}`,two(`Match ${fmt(owe)}`,'Credits'));
 return pane(tb,`<p class="say">Match ${fmt(g.bet)} Credits or ${J}?</p><p class="muted">${have} ${J} and you lose what you’ve already put in.</p>${nxt}`,two(`Match ${fmt(g.bet)}`,'Credits'));
}
const LION_HOW={suits:t=>`Most ${suitWord(t.suit,2)}.`,cards:()=>'Most cards.',high:()=>'Higher card.',draw:()=>'Won the card draw.'};
function lionHow(R,r,t){
 if(r.fold)return 'Folded.';if(R.how==='fold')return `Everyone else folded. Wins ${fmt(st.game.pot)} credits.`;
 return `${r.off?`Off by ${r.off}.`:'On target.'}${r.suits!=null?` ${r.suits} ${suitWord(t.suit,r.suits)}.`:''}${r.win&&LION_HOW[R.how]?' '+LION_HOW[R.how](t):''}${r.win?` Wins ${fmt(st.game.pot)} credits.`:''}`}

/* ---------- the Guide ---------- */
const LION_CREDIT=`<p class="credit muted small">Lion picture: <a href="https://commons.wikimedia.org/wiki/File:Lion_Rampant.svg" target="_blank" rel="noopener">“Lion Rampant”</a> by Sodacan, Wikimedia Commons, <a href="https://creativecommons.org/licenses/by-sa/3.0" target="_blank" rel="noopener">CC BY-SA 3.0</a>. Recoloured, simplified and placed on a card. The picture is shared under the same licence.</p>`;
function lionGuide(tab){
 if(tab==='cards')return shiftGuide('cards').replace('Coruscant Shift uses','Red Lion Shift uses').replace(/<\/div><\/div>$/,`${gCard(`<span class="spk g">${spikeDie(4)}${spikeDie(4)}</span>`,'Spike Dice','Two matching dice from Corellian Spike, with six symbols each. The dealer rolls them after the first and second draws. The Datapad rolls all the dice for you.')}</div></div>`)+LION_CREDIT;
 return `<div class="guide rulecards shcol-gold">
  ${gCard(goldDie('−5'),'1. The Aim','Get the total of your cards as close as you can to the number on the gold die.'+rx('Example','The target is −5. Cards of −8 and +3 make exactly −5.'))}
  ${gCard(shCard(3,'t'),'2. The Deal','Everyone pays the buy-in and gets two cards, face down. The dealer changes every game, moving to the left.'+rx('Two Players','The dealer can deal the cards in any order.'))}
  ${gCard(suitDie('t'),'3. The Target','The dealer rolls the gold and silver dice. The target stays the same all game.'+rx('Gold Die','The number to aim for.')+rx('Silver Die','The shape that breaks a tie.'))}
  ${gCard(shCard(-4,'s'),'4. Draw','There are three draws. The player to the dealer’s left goes first and the dealer goes last. On your turn, pick one:'+rxi('gain','Add','Draw a card, so you have one more.')+rxi('trade','Swap','Discard a card, then draw a new one.')+rxi('stand','Stay','Keep your cards as they are.'))}
  ${gCard('<span class="tchip g"></span>','5. Bet or Fold','After the first and second draws, before the Spike dice. The player to the dealer’s left goes first:'+rx('Bet','Put in 25 credits or more, up to half the buy-in. It can’t be more than every player still in can afford.')+rx('Match','Put in the same, and stay in.')+((view==='game'&&st&&isLion(st)?st.settings.raise:raiseRule('redlion'))?rx('Raise','Make the bet bigger. Only one raise is allowed each time, and the total can’t go above half the buy-in.'):'')+rx('Fold','Discard your cards. You’re out until the next game, and what you put in stays in the pot.')+rx('Last One In','If everyone else folds, you win the pot without showing your cards.')+rx('Betting Off','Skip this step. Nobody bets or folds.'))}
  ${gCard(`<span class="spk g">${spikeDie(4)}${spikeDie(4)}</span>`,'6. Spike Dice','After the first and second draws, the dealer rolls the two Spike dice.'+rx('A Match','Everyone discards their whole hand and is dealt the same number of new cards.')+rx('No Match','Keep your cards and carry on.')+rx('How Often','A match comes up about once in every six rolls.'))}
  ${gCard(goldDie('0'),'7. The Reveal','After the third draw, everyone still in enters their cards. The closest total wins the pot. Enter one card at a time: Tap its number, then the matching card.')}
  ${gCard(suitDie('s'),'8. A Tie','The Datapad checks these in order:'+rx('First','The most cards with the silver die’s shape. Zeros count as every shape.')+rx('Second','The most cards.')+rx('Third','The higher card, plus or minus. If those match, the next highest, and so on.')+rx('Still a Tie','Each tied player draws a card. The highest wins.'))}</div>${LION_CREDIT}`;
}
