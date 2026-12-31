/* ============================================================
   Sabacc Datapad: the Red Lion Shift screens for Table Top (v0.4.5).
   The rules are in src/redlion.js. The card entry, tie, result and
   history pictures are shared with Coruscant Shift (src/shiftui.js).
   ============================================================ */
/* "Lion Rampant" by Sodacan, CC BY-SA 3.0, recoloured. The credit is at the end of the Guide. */
const LION_ART=`/*LIONART*/`;
const lionBuyIn=()=>{const s=draft.redlion;return `${fmt(s.buyIn)} buy-in · Winner takes the pot`};
function lionSetV(){
 const s=draft.redlion,x=setBits(s);
 return `<div class="pane page scroll choose"><header class="who"><span class="nm">Red Lion Shift</span></header>
 <p class="nb"><b>How it works:</b> Two cards each, one target and three draws. If the Spike dice match between draws, everyone bins their hand. The closest to the target takes the pot.</p>
 <h3>Game Settings</h3><div class="set2 boxed">${x.step('startCredits','Starting Credits',fmt(s.startCredits))}${x.step('buyIn','Buy-In per Game',fmt(s.buyIn))}</div>
 <p class="muted small">Games are short: One deal each. There is no betting and no folding.</p>
 ${x.colours}
 <div class="row foot"><button class="btn ghost" data-a="play">Back</button><button class="btn primary" data-a="sh-names">Continue</button></div></div>`;
}
const lionSummary=()=>`<p class="nb"><b>Red Lion Shift</b><br>${lionBuyIn()}${net.profile&&ONLINE_OK?'<br>Red Lion Shift nights don’t count towards profile stats yet.':''}</p>`;

const spikeDie=n=>`<span class="die spd">${icon('v-'+n,'vi')}</span>`;
function lionHead(seat,side){
 const g=st.game,q=g.ps[seat],ph=g.phase;
 const big=ph==='draw'||ph==='spike'?`<span class="nwr">Draw ${g.draw}<small>/${LE.DRAWS}</small></span>`:ph==='deal'?'Deal':ph==='roll'||ph==='aim'?'Target':'Reveal';
 return stageHeader(seat,`Game ${g.no}`,big,side,q.sitOut?'':`<span class="cs"><b>${q.keep}</b> ${q.keep===1?'card':'cards'}</span>`);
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
 if(ph==='roll')return pane(dealer('Rolls the dice'),deals?'<p class="say">Roll for the target</p><p class="muted">The gold die is the number to aim for. The silver die is the shape that breaks a tie.</p>':`<p class="say">${name(g.dealer)} rolls next</p><p class="muted">Look at your two cards, but keep them hidden.</p>`,
  deals?'<button class="btn primary" data-a="sh-dice">Roll the Dice</button>':'');
 if(ph==='aim'){
  const roll=tumbling(seat),v=roll?sgn(SE.GOLD[rnd(6)]):sgn(t.v),s=roll?SE.SUITS[rnd(3)]:t.suit;
  return pane(obTop('Next','Draw 1','',q.ready?waitFor(wait):`${LE.DRAWS} draws to go`),`<div class="bigdice ${roll?'rolling':''}">${goldDie(v)}${suitDie(s)}</div><p class="say">${roll?'Rolling…':`Aim for ${sgn(t.v)}`}</p><p class="muted">${roll?'&nbsp;':q.ready?waitFor(wait):`${Suits(t.suit)} break a tie. The target stays the same all game.`}</p>`,
   `<button class="btn primary" data-a="rl-aimed" ${roll||q.ready?'disabled':''}>${q.ready?'Ready':'I’m Ready'}</button>`)}
 if(ph==='draw'){
  const nx=g.order[g.pos+1],side=obTop('Now Playing',act===seat?'You':name(act),col(act),`Next: ${nx!=null?(nx===seat?'You':name(nx)):g.draw<LE.DRAWS?'Spike Dice':'Reveal'}`);
  if(act!==seat){const m=q.did[g.draw-1];
   return pane(side,`${targetLine()}<p class="muted">${m?`${lionMoved[m]} You have ${plural(q.keep,'card')}.`:'Keep your cards hidden.'} ${name(act)} is choosing.</p>`)}
  const b=(m,l,d,c)=>`<button class="btn ${c||''}" data-a="rl-move" data-m="${m}">${l}<small>${d}</small></button>`;
  return pane(side,`${targetLine()}<p class="say">Add, swap or stay?</p><p class="muted">${g.draw===LE.DRAWS?'This is your last draw.':'Take any card from the draw pile, then tap what you did.'}</p>`,
   `<div class="row acts rl3">${b('add','Add','Draw 1')}${b('swap','Swap','Bin 1, draw 1')}${b('stay','Stay','Keep all','primary')}</div>`);
 }
 if(ph==='spike'){
  const roll=tumbling(seat),done=g.spike&&!roll,hit=done&&LE.matched(g),next=`Then: Draw ${g.draw+1}`;
  if(!g.spike)return pane(obTop('Spike Dice',deals?'You roll':`${name(g.dealer)} rolls`,col(g.dealer),next),`${targetLine()}<p class="say">Will the dice match?</p><p class="muted">If they do, everyone bins their hand and is dealt the same number of new cards.</p>`,deals?'<button class="btn primary" data-a="rl-spike">Roll the Spike Dice</button>':'');
  const [a,b]=roll?[1+rnd(6),1+rnd(6)]:g.spike;
  return pane(obTop('Spike Dice',roll?'Rolling':hit?'Match':'No Match',hit?'var(--sand)':done?'var(--good)':'',next),`<div class="spk ${hit?'hit':''} ${roll?'rolling':''}">${spikeDie(a)}${spikeDie(b)}<span class="stg">Target<span class="tline">${goldDie(sgn(t.v))}${suitDie(t.suit)}</span></span></div>${roll?'<p class="say">Rolling…</p><p class="muted">&nbsp;</p>':hit?`<p class="say flash">Bin Your Hand!</p><p class="muted">Discard every card and take <b>${q.keep} new</b>.${deals?' You deal them.':''}${q.ready?` ${waitFor(wait)}`:''}</p>`:`<p class="say">No match</p><p class="muted">Keep your ${plural(q.keep,'card')}.</p>`}`,
   roll?'':hit?`<button class="btn primary" data-a="rl-go" ${q.ready?'disabled':''}>${q.ready?'Ready':'I’ve Got My New Cards'}</button>`:deals?`<button class="btn primary" data-a="rl-go">Start Draw ${g.draw+1}</button>`:'');
 }
 if(ph==='reveal')return shiftRevealV(seat,wait);
 if(ph==='tie')return pane(obTop('Tie','Card Draw','var(--sand)'),`${targetLine()}<p class="say flash">Still a tie!</p><p class="muted">Same ${SE.SUIT_NAME[t.suit]} count, same number of cards and the same card values, so each draws a card. The highest card wins. Draw again if they match.</p>`,highRow(seat));
 return '';
}
const LION_HOW={suits:t=>`Most ${suitWord(t.suit,2)}.`,cards:()=>'Most cards.',high:()=>'Higher card.',draw:()=>'Won the card draw.'};
function lionHow(R,r,t){
 return `${r.off?`Off by ${r.off}.`:'On target.'}${r.suits!=null?` ${r.suits} ${suitWord(t.suit,r.suits)}.`:''}${r.win&&LION_HOW[R.how]?' '+LION_HOW[R.how](t):''}${r.win?` Wins ${fmt(st.game.pot)} credits.`:''}`}

/* ---------- the Guide ---------- */
const LION_CREDIT=`<p class="credit muted small">Lion picture: <a href="https://commons.wikimedia.org/wiki/File:Lion_Rampant.svg" target="_blank" rel="noopener">“Lion Rampant”</a> by Sodacan, Wikimedia Commons, <a href="https://creativecommons.org/licenses/by-sa/3.0" target="_blank" rel="noopener">CC BY-SA 3.0</a>. Recoloured, simplified and placed on a card. The picture is shared under the same licence.</p>`;
function lionGuide(tab){
 if(tab==='cards')return shiftGuide('cards').replace('Coruscant Shift uses','Red Lion Shift uses').replace(/<\/div><\/div>$/,`${gCard(`<span class="spk g">${spikeDie(4)}${spikeDie(4)}</span>`,'Spike Dice','Two matching dice from Corellian Spike, with six symbols each. The dealer rolls them after the first and second draws. The Datapad rolls all the dice for you.')}</div></div>`)+LION_CREDIT;
 return `<div class="guide rulecards shcol-gold">
  ${gCard(goldDie('−5'),'1. The Aim','Get the total of your cards as close as you can to the number on the gold die.'+rx('Example','The target is −5. Cards of −8 and +3 make exactly −5.'))}
  ${gCard(shCard(3,'t'),'2. The Deal','Everyone pays the buy-in and gets two cards, face down. The dealer changes every game, moving to the left.'+rx('Two players','The dealer can deal the cards in any order.'))}
  ${gCard(suitDie('t'),'3. The Target','The dealer rolls the gold and silver dice. The target stays the same all game.'+rx('Gold die','The number to aim for.')+rx('Silver die','The shape that breaks a tie.'))}
  ${gCard(shCard(-4,'s'),'4. Draw','There are three draws. The player to the dealer’s left goes first and the dealer goes last. On your turn, pick one:'+rx('Add','Draw a card, so you have one more.')+rx('Swap','Discard a card, then draw a new one.')+rx('Stay','Keep your cards as they are.'))}
  ${gCard(`<span class="spk g">${spikeDie(4)}${spikeDie(4)}</span>`,'5. Spike Dice','After the first and second draws, the dealer rolls the two Spike dice.'+rx('A match','Everyone bins their whole hand and is dealt the same number of new cards.')+rx('No match','Keep your cards and carry on.')+rx('How often','A match comes up about once in every six rolls.'))}
  ${gCard(goldDie('0'),'6. The Reveal','After the third draw, everyone enters their cards. The closest total wins the pot. Enter one card at a time: Tap its number, then the matching card.')}
  ${gCard(suitDie('s'),'7. A Tie','The Datapad checks these in order:'+rx('First','The most cards with the silver die’s shape. Zeros count as every shape.')+rx('Second','The most cards.')+rx('Third','The higher card, plus or minus. If those match, the next highest, and so on.')+rx('Still a tie','Each tied player draws a card. The highest wins.'))}</div>${LION_CREDIT}`;
}
