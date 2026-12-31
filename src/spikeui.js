/* ============================================================
   Sabacc Datapad: the Corellian Spike screens (v0.4.15). The rules are
   in src/spike.js, and online play is in src/shiftnet.js. Betting, ties, results and history are
   shared with the Shift games (src/redlionui.js and src/shiftui.js).
   ============================================================ */
const spikeSet=()=>Object.assign({},draft.spike,{raise:raiseRule('spike')});
const spikeRule=s=>s.betting?`Two pots · Bet up to ${fmt(KE.half(s))} credits each round · ${raiseName(s)}`:'The printed Galaxy’s Edge rules · Best hand wins the pot';
const isBasic=()=>!!st&&isSpike(st)&&!KE.full(st.settings);
const spikeLead=s=>KE.full(s)?`Full Rules, ${s.betting?`Betting On, ${raiseName(s)}`:'Betting Off'}`:'Basic Rules';
/* p: whose settings these are (sh: Table Top, ho: Host a Game, lb: the lobby) */
function spikeBody(s,p){
 if(p!=='lb')s=Object.assign({},s,{raise:raiseRule('spike')});
 const x=setBits(s,p);
 const rules=`<h3>Rules</h3>${setTwo(s,'rules',['full','Full'],['basic','Basic'],p)}<p class="muted small rl">${KE.full(s)?'Named hands, Junk and three dice rolls':'Closest to 0 wins · Two dice rolls · No betting'}</p>
 ${KE.full(s)?`<h3>Betting</h3>${setTwo(s,'betting',[true,'On'],[false,'Off'],p)}<p class="muted small rl">${spikeRule(s)}</p>`:''}`,boxes=`<div class="set2 boxed">${x.step('startCredits','Starting Credits',fmt(s.startCredits))}${x.step('buyIn','Buy-In per Game',fmt(s.buyIn))}</div>${x.colours}`,note=`${KE.sabIn(s)?`<p class="muted small">Each game also costs ${fmt(KE.half(s))} credits for the Sabacc Pot, so ${fmt(KE.stake(s))} in all.</p>`:''}`;
 return p==='lb'?setRow(s,rules+boxes+note,spikeLead(s)):rules+setRow(s,boxes)+note;
}
const spikeSummary=()=>{const s=spikeSet();return `<p class="nb"><b>Corellian Spike: ${KE.full(s)?'Full':'Basic'} Rules</b><br>${fmt(s.buyIn)} buy-in${KE.sabIn(s)?` + ${fmt(KE.half(s))} Sabacc Pot`:''}${KE.full(s)?` · ${s.betting?`Betting On, ${raiseName(s)}`:'Betting Off'}`:''}${statNote()}</p>`};
const aimBox=()=>obTop('Aim For','0','',st.settings.betting?'Wins Both Pots':isBasic()?'Closest Wins':'Best Hand Wins');
function spikeHead(seat,side){
 const g=st.game,q=g.ps[seat],ph=g.phase;
 const big=['draw','bet','spike'].includes(ph)?`<span class="nwr of3">Round ${g.draw}<small>/${KE.ROUNDS}</small></span>`:ph==='deal'?'Deal':'Reveal';
 return stageHeader(seat,`Game ${g.no}`,big,side,q.sitOut||q.fold?'':`<span class="cs"><b>${q.keep}</b> ${q.keep===1?'Card':'Cards'}</span>`);
}
const spikeMoved=m=>isBasic()?{gain:'You added a card.',trade:'You swapped a card.',stand:'You stayed.'}[m]:{gain:'You drew a card.',trade:'You discarded a card, then drew one.',swap:'You swapped a card.',stand:'You stood.'}[m];
/* small card pictures for the moves, shared by every game: filled cards are kept or taken, dashed cards go.
   gain: the hand grows; swap: draw one and discard one; trade: discard first, then draw; part: add some new cards, discard the rest */
const MV_CROP={gain:[18,16],trade:[3,46],swap:[3,46],stand:[9,33],junk:[9,33],part:[8,36]};
/* beside words, the picture is cropped so it centres with them */
function moveIcon(m,side){
 const c=(x,k,r)=>`<rect class="${k||''}" x="${x}" y="4" width="14" height="20" rx="3" transform="rotate(${r||0} ${x+7} 14)"/>`,plus=x=>`<path d="M${x-3.5} 14h7M${x} 10.5v7"/>`;
 const [x,w]=side?MV_CROP[m]:[];
 return `<svg class="mv${side?' il':''}" ${side?`style="width:${Math.round(w*1.05)}px" viewBox="${x} 1 ${w} 26"`:'viewBox="0 0 52 28"'} aria-hidden="true">${{
  gain:c(19,'f')+plus(26),
  trade:c(4,'d')+'<path d="M8 11l6 6M14 11l-6 6M22 14h8M27 11l3 3-3 3"/>'+c(34,'f')+plus(41),
  swap:c(4)+c(34,'f')+'<path d="M21 10h9M27 7l3 3-3 3M31 18h-9M25 15l-3 3 3 3"/>',
  stand:c(13,'',-8)+c(24,'f',8),
  junk:c(13,'d',-8)+c(24,'d',8)+'<path d="M21 9l10 10M31 9l-10 10"/>',
  part:c(9,'f')+plus(16)+c(29,'d')+'<path d="M33 11l6 6M39 11l-6 6"/>'}[m]}</svg>`;
}
/* a wide button's label: the picture beside the words, with any small text on the same line as them */
const moveLab=(m,l,small)=>`${m?moveIcon(m,1):''}<span class="bl">${l}${small?` <small>${small}</small>`:''}</span>`;
/* a Guide line with the button's picture beside it */
const rxi=(m,b,t)=>`<i class="rx rxi">${moveIcon(m,1)}<span><b>${b}:</b> ${t}</span></i>`;
function spikeV(seat){
 const g=st.game,q=g.ps[seat],ph=g.phase,act=KE.actor(g),deals=seat===g.dealer,last=g.draw>=KE.ROUNDS,after=last?'Reveal':`Round ${g.draw+1}`;
 if(ph==='coin')return shiftCoinV(seat);
 if(ph==='result')return shiftResultV(seat);
 if(ph==='over')return overV(seat);
 const wait=KE.live(g).filter(i=>!g.ps[i].ready),pane=(side,mid,foot)=>`<div class="pane sh ${cardSet()}">${spikeHead(seat,side)}<div class="grow ctr">${mid}</div>${foot||''}</div>`;
 if(ph==='deal')return pane(obTop('Dealer',deals?'You':name(g.dealer),col(g.dealer),'Dealing'),'<p class="muted">Your cards are being dealt.</p>')+shiftDealV(seat);
 if(q.sitOut)return pane(aimBox(),'<p class="say">You’re Sitting Out</p><p class="muted">You didn’t have enough credits for this game.</p>');
 if(q.fold){const mine=deals&&ph==='spike';return pane(aimBox(),`<p class="say">You Junked</p><p class="muted">Put your cards on the discard pile. You’re out until the next game${q.paid?`, and your ${fmt(q.paid)} credits stay in the pot`:''}.</p>${mine?nextLine('Spike Dice'):waitLine('Next Game Soon')}`,mine?(!g.spike?'<button class="btn primary" data-a="rl-spike">Roll the Spike Dice</button>':!tumbling(seat)&&!KE.matched(g)?`<button class="btn primary" data-a="rl-go">${last?'Reveal Hands':`Start ${after}`}</button>`:''):'')}
 if(ph==='bet')return lionBetV(seat,pane);
 if(ph==='draw'){
  const nx=g.order.slice(g.pos+1).find(i=>!g.ps[i].fold),nxt=nextLine(nx!=null?(nx===seat?'Your Turn':name(nx)):st.settings.betting?'Bets':g.draw>KE.lastDice(st.settings)?'Reveal':'Spike Dice');
  if(act!==seat){const m=q.did[g.draw-1];
   return pane(aimBox(),`<p class="say">${name(act)} Is Choosing</p><p class="muted">${m?`${spikeMoved(m)} You have ${plural(q.keep,'card')}.`:'Keep your cards hidden.'}</p>${nxt}`)}
  if(standIn(seat)){const w=isBasic()?'Stay':'Stand';
   return pane(aimBox(),`<p class="say">${w} for ${name(seat)}</p><p class="muted">Cards can’t be drawn for someone who is offline.</p>${nxt}`,`<button class="btn primary" data-a="rl-move" data-m="stand">${moveLab('stand',`${w} for ${name(seat)}`)}</button>`)}
  const v=(m,l)=>`<button class="btn" data-a="rl-move" data-m="${m}">${moveIcon(m)}<span>${l}</span></button>`;
  /* in Basic Rules, a swap is a discard and then a draw, so it shares that picture */
  if(isBasic())return pane(aimBox(),`<p class="say">Choose Your Move</p>${nxt}`,`<div class="row acts mvs">${v('gain','Add')}${v('trade','Swap')}${v('stand','Stay')}</div>`);
  /* both ways to gain show at once, because the choice to discard comes before the draw */
  return pane(aimBox(),`<p class="say">Choose Your Move</p>${nxt}`,
   `<fieldset class="gset"><legend>Gain</legend><div class="row acts mvs">${v('gain','Draw')}${v('trade','Discard First')}</div></fieldset><div class="row acts mvs">${v('swap','Swap')}${v('stand','Stand')}${v('junk','Junk')}</div>`);
 }
 if(ph==='spike'){
  const roll=tumbling(seat),hit=g.spike&&!roll&&KE.matched(g),nxt=nextLine(after),lab='<p class="lab">Spike Dice</p>';
  if(!g.spike)return pane(aimBox(),`${lab}<p class="say">${deals?'Will the Dice Match?':`${name(g.dealer)} Rolls the Dice`}</p><p class="muted">${g.noBet?'No bet this time, because someone has too few credits. ':''}If they match, everyone discards their hand and is dealt the same number of new cards.</p>${nxt}`,deals?'<button class="btn primary" data-a="rl-spike">Roll the Spike Dice</button>':'');
  const [a,b]=g.spike;
  return pane(aimBox(),`${lab}<div class="spk ${hit?'hit':''} ${roll?'rolling':''}">${spikeDie(a)}${spikeDie(b)}</div>${roll?'<p class="say">Rolling…</p><p class="muted">&nbsp;</p>':hit?`<p class="say flash">Sabacc Shift!</p><p class="muted">Discard your whole hand and take <b>${q.keep} new</b>.${deals?' You deal them.':''}${q.ready?` ${waitFor(wait)}`:''}</p>`:`<p class="say">No Match</p><p class="muted">Keep your ${plural(q.keep,'card')}.</p>`}${roll||hit||!deals?nxt:''}`,
   roll?'':hit?`<button class="btn primary" data-a="rl-go" ${q.ready?'disabled':''}>${q.ready?'Ready':'I’ve Got My New Cards'}</button>`:deals?`<button class="btn primary" data-a="rl-go">${last?'Reveal Hands':`Start ${after}`}</button>`:'');
 }
 if(ph==='reveal')return spikeRevealV(seat,wait);
 if(ph==='tie')return pane(aimBox(),'<p class="say flash">Still a Tie!</p><p class="muted">These hands are exactly equal, so each tied player draws a card. The closest to 0 wins, and plus beats minus. Draw again if they match.</p>',highRow(seat));
 return '';
}
/* one card at a time, like the Shift games. The shapes never matter here, so it only asks for the number, then plus or minus */
function spikeRevealV(seat,wait){
 const g=st.game,q=g.ps[seat],n=q.keep,k=q.cards.length,full=k===n,sum=KE.total(q),R=full?KE.rankFor(st.settings,q.cards):null,nm=R&&(R.name||(sum?`${Math.abs(sum)} Away from 0`:'Exactly 0')),pk=full?null:picked(seat,null),head=spikeHead(seat,aimBox());
 if(q.ready)return `<div class="pane sh ${cardSet()}">${head}<div class="grow ctr"><div class="slots">${q.cards.map(c=>shCard(c)).join('')}</div><p class="say">${nm}${R.name?`, Total ${sgn(sum)}`:''}</p><p class="muted">Locked in. ${waitFor(wait)}</p></div>${g.clash&&!q.fix?'':'<button class="btn ghost" data-a="sh-change">Edit My Cards</button>'}</div>`;
 const tally=`<div class="tally"><div class="slots">${Array.from({length:n},(_,i)=>i<k?`<button class="shc ${cardCls(q.cards[i].v)}" data-a="sh-un" data-i="${i}" aria-label="Remove ${sgn(q.cards[i].v)}">${face(q.cards[i])}</button>`:`<span class="shc e ${i===k?'now':''}"></span>`).join('')}</div><span class="ctot"><b><small>Total</small> <em>${sgn(sum)}</em></b><span class="${sum||!k?'':'ok'}">${!k?'&nbsp;':sum?`${Math.abs(sum)} Away`:'On Target'}</span></span></div>`;
 const ask=b=>`<div class="oq"><small>Card ${k+1} of ${n}</small><b>${b}</b></div>`,free=v=>KE.canAdd(q,v);
 const num=v=>`<button class="num ${v?'':'w z'}" data-a="${v?'sh-n':'sh-card'}" data-${v?'n':'v'}="${v}" ${free(v)||free(-v)?'':'disabled'} ${v?'':'aria-label="0, Sylop"'}><span>${v}</span>${v?'':icon('v-sylop')}</button>`;
 const card=v=>`<button class="${cardCls(v)}" data-a="sh-card" data-v="${v}" ${free(v)?'':'disabled'}><span>${sgn(v)}</span></button>`;
 const body=full?`${q.fix?clashV(seat):''}<p class="say">${nm}</p><p class="muted">${!sum&&st.settings.betting?'This can win both pots. ':''}Tap a card to change it.</p>`
  :pk?ask('Plus or Minus?')+`<div class="ckeys c2">${card(pk)}${card(-pk)}<button class="w bk" data-a="sh-nback">${icon('undo')}Back</button></div>`
  :ask('What Number Is It?')+`<div class="ckeys c5">${[1,2,3,4,5,6,7,8,9,10,0].map(num).join('')}</div>`;
 return `<div class="pane sh rv one ${cardSet()}">${head}<div class="grow ${full?'ctr':''}">${tally}${body}</div>${full?'<button class="btn primary" data-a="lock">Lock In Cards</button>':''}</div>`;
}
const bothPots=()=>{const g=st.game;return g.took?`${fmt(g.pot+g.took)} credits from both pots`:`${fmt(g.pot)} credits`};
function spikeHow(R,r){
 if(r.fold)return 'Junked.';if(R.how==='fold')return `Everyone else junked. Wins ${bothPots()}.`;
 return `${r.hand||(r.total?`Off by ${Math.abs(r.total)}`:'Exactly 0')}.${r.win?`${R.how==='draw'?' Won the card draw.':''} Wins ${bothPots()}.`:''}`}

/* ---------- the Guide ---------- */
const hd=l=>`<span class="hds">${l.map(v=>shCard(v)).join('')}</span>`;
const SPIKE_HANDS=[['Pure Sabacc',[0,0],'Two Sylops and nothing else.'],['Full Sabacc',[10,10,-10,-10,0],'Four 10s and a Sylop.'],['Fleet',[2,2,-2,-2,0],'Four of a kind and a Sylop.'],['Yee-Haa',[5,-5,0],'A pair and a Sylop.'],['Rhylet',[2,2,2,-3,-3],'Three of one number and a pair of another, with opposite signs.'],['Squadron',[7,7,-7,-7],'Four of a kind.'],['Gee Whiz',[1,2,3,4,-10],'1, 2, 3 and 4 against a 10.'],['Straight Khyron',[3,-4,-5,6],'Four numbers in a row.'],['Banthas Wild',[3,3,3,-9],'Three of a kind.'],['Rule of Two',[4,-4,9,-9],'Two pairs.'],['Sabacc',[8,-8],'One pair. After that, any other hand that makes 0.'],['Nulrhek',[3,-2],'Any total that isn’t 0. The closest wins, and plus beats minus.']];
function spikeGuide(tab){
 if(tab==='hands')return `<div class="rules cards shcol-gold"><p>Best hand first. Every hand except Nulrhek must total exactly 0. The Datapad names your hand for you.</p>
  <div class="hlist">${SPIKE_HANDS.map(([n,c,t],i)=>`<div><b>${i+1}. ${n}</b>${hd(c)}<span>${t}</span></div>`).join('')}</div>
  <p>A pair, three or four of a kind means the same number, plus or minus. +5 −5 and +3 +3 −6 are both one pair.</p>
  <div class="guide rulecards">${gCard(shCard(2),'Same Hand?','The Datapad checks these in order:'+rx('First','The lower number, so a pair of 2s beats a pair of 9s.')+rx('Second','The most cards.')+rx('Third','The highest total of plus cards, then the highest single plus card.')+rx('Still a Tie','Each tied player draws a card. The closest to 0 wins, and plus beats minus.'))}</div></div>`;
 if(tab==='cards')return `<div class="rules cards shcol-gold"><p>Corellian Spike uses the same 62-card deck as the Shift games: +1 to +10 and −1 to −10 in three shapes, and two zeros.</p><div class="guide">
  ${gCard(`${shCard(7)}${shCard(-4)}`,'Plus and Minus','Gold cards add and silver cards take away. In other decks, green adds and red takes away. Pick your deck’s colours in the settings.')}
  ${gCard(shCard(5,'t'),'Shapes','Circles, triangles and squares don’t matter in this game. Only the numbers count.')}
  ${gCard(shCard(0),'Sylops (Zeros)','There are two. A zero adds nothing to your total, but it makes some of the best hands.')}
  ${gCard(`<span class="spk g">${spikeDie(4)}${spikeDie(4)}</span>`,'Spike Dice','Two matching dice with six symbols each. The Datapad rolls them for you.')}</div></div>`;
const play=view==='game'&&st&&isSpike(st),raise=play?st.settings.raise:raiseRule('spike'),dice=`<span class="spk g">${spikeDie(4)}${spikeDie(4)}</span>`,chip='<span class="tchip g"></span>';
 const aim=gCard(shCard(0),'1. The Aim','Finish three rounds with cards that total as close to 0 as you can.'+rx('Example','+5 and −5 make exactly 0.'));
 const basic=[aim,gCard(shCard(3,'t'),'2. The Deal','Everyone pays the buy-in and gets two cards, face down. The deal moves to the left each game.'),
  gCard(shCard(-4,'s'),'3. Your Turn','The player to the dealer’s left goes first. Pick one:'+rxi('gain','Add','Draw a card, so you have one more.')+rxi('trade','Swap','Discard a card, then draw a new one.')+rxi('stand','Stay','Keep your cards as they are.')),
  gCard(dice,'4. Spike Dice','The dealer rolls both dice after the first and second rounds.'+rx('A Match','Everyone discards their whole hand and is dealt the same number of new cards.')+rx('No Match','Keep your cards and carry on.')),
  gCard(shCard(0),'5. The Reveal','Everyone enters their cards. The total closest to 0 wins the pot.'+rx('A Tie','The most cards wins, then the highest card.')+rx('Still a Tie','Each tied player draws a card. The closest to 0 wins.'))];
 const full=[aim,gCard(shCard(3,'t'),'2. The Deal','Everyone gets two cards, face down. The dealer turns over the top card to start the discard pile. The deal moves to the left each game.'),
  gCard(shCard(-4,'s'),'3. Your Turn','The player to the dealer’s left goes first. Pick one:'+rx('Gain','Take the top card of the draw pile. Choose one way before you draw:')+rxi('gain','Draw','Keep all your cards and draw, so you have one more.')+rxi('trade','Discard First','Discard one of your cards, then draw, so you have the same number.')+rxi('swap','Swap','Take the top card of the discard pile and put one of yours face up in its place.')+rxi('stand','Stand','Keep your cards as they are.')+rxi('junk','Junk','Discard your hand. You’re out until the next game. The last player left wins at once.')),
  gCard(dice,'4. Spike Dice','The dealer rolls both dice at the end of every round, including the last.'+rx('A Match','It’s a Sabacc Shift! Everyone discards their whole hand and is dealt the same number of new cards.')+rx('No Match','Keep your cards and carry on.')),
  gCard(shCard(0),'5. The Reveal','Everyone still in enters their cards. Enter one card at a time: Tap its number, then plus or minus. The Datapad names each hand and finds the winner. See Winning Hands for the order.'),
  gCard(chip,'6. Betting On','After everyone’s turn and before the dice, each player picks one:'+rx('Check','Bet nothing, if nobody has bet yet.')+rx('Bet','Put in 25 credits or more, up to half the buy-in. It can’t be more than every player still in can afford.')+rx('Match','Put in the same, and stay in.')+(raise?rx('Raise','Make the bet bigger. Only one raise is allowed each round, and the total can’t go above half the buy-in.'):'')+rx('Junk','Leave the game. What you put in stays in the pot.')),
  gCard(chip,'7. The Sabacc Pot','With Betting On, everyone also pays into a second pot before each game. The winner takes it too if their hand totals exactly 0. If not, it carries over and grows. If it’s still there at the end of the night, it’s shared equally.')];
 const list=l=>`<div class="guide rulecards shcol-gold">${l.join('')}</div>`;
 return play?list(isBasic()?basic:full):`<h3>Full Rules</h3>${list(full)}<h3>Basic Rules</h3><p class="muted small">A simpler version, chosen in the settings.</p>${list(basic)}`;
}
