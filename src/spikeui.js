/* ============================================================
   Sabacc Datapad: the Corellian Spike screens for Table Top (v0.4.15).
   The rules are in src/spike.js. Betting, ties, results and history are
   shared with the Shift games (src/redlionui.js and src/shiftui.js).
   ============================================================ */
const spikeSet=()=>Object.assign({},draft.spike,{raise:raiseRule('spike')});
const spikeRule=s=>s.betting?`Bet up to ${fmt(KE.half(s))} credits each round · ${raiseName(s)}`:'No bets or junking · Best hand wins';
function spikeBody(){
 const s=spikeSet(),x=setBits(s,'sh');
 return `<h3>Betting</h3>${setTwo(s,'betting',[true,'On'],[false,'Off'])}<p class="muted small rl">${spikeRule(s)}</p>
 ${setRow(s,`<div class="set2 boxed">${x.step('startCredits','Starting Credits',fmt(s.startCredits))}${x.step('buyIn','Game Pot Buy-In',fmt(s.buyIn))}</div>${x.colours}`)}
 <p class="muted small">Each game also costs ${fmt(KE.half(s))} credits for the Sabacc Pot, so ${fmt(KE.stake(s))} in all.</p>`;
}
const spikeSummary=()=>{const s=spikeSet();return `<p class="nb"><b>Corellian Spike</b><br>${fmt(s.buyIn)} buy-in + ${fmt(KE.half(s))} Sabacc Pot · ${s.betting?`Betting On, ${raiseName(s)}`:'Betting Off'}${statNote()}</p>`};
const aimBox=()=>obTop('Aim For','0','','Wins Both Pots');
function spikeHead(seat,side){
 const g=st.game,q=g.ps[seat],ph=g.phase;
 const big=['draw','bet','spike'].includes(ph)?`<span class="nwr">Round ${g.draw}<small>/${KE.ROUNDS}</small></span>`:ph==='deal'?'Deal':'Reveal';
 return stageHeader(seat,`Game ${g.no}`,big,side,q.sitOut||q.fold?'':`<span class="cs"><b>${q.keep}</b> ${q.keep===1?'Card':'Cards'}</span>`);
}
const spikeMoved={gain:'You gained a card.',trade:'You traded a card.',swap:'You swapped a card.',stand:'You stood.'};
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
  const nx=g.order.slice(g.pos+1).find(i=>!g.ps[i].fold),nxt=nextLine(nx!=null?(nx===seat?'Your Turn':name(nx)):st.settings.betting?'Bets':'Spike Dice');
  if(act!==seat){const m=q.did[g.draw-1];
   return pane(aimBox(),`<p class="say">${name(act)} Is Choosing</p><p class="muted">${m?`${spikeMoved[m]} You have ${plural(q.keep,'card')}.`:'Keep your cards hidden.'}</p>${nxt}`)}
  const b=(m,l,d,c)=>`<button class="btn ${c||''}" data-a="rl-move" data-m="${m}">${l}<small>${d}</small></button>`;
  return pane(aimBox(),`<p class="say">Take Your Turn</p><p class="muted">Pick one, then do it with your cards.</p>${nxt}`,
   `<div class="row acts rl3 four">${b('gain','Gain','Draw 1')}${b('trade','Trade','Discard 1, Then Draw 1')}${b('swap','Swap','Take the Top Discard')}${b('stand','Stand','Keep All','primary')}</div>`);
 }
 if(ph==='spike'){
  const roll=tumbling(seat),hit=g.spike&&!roll&&KE.matched(g),nxt=nextLine(after),lab='<p class="lab">Spike Dice</p>';
  if(!g.spike)return pane(aimBox(),`${lab}<p class="say">${deals?'Will the Dice Match?':`${name(g.dealer)} Rolls the Dice`}</p><p class="muted">${g.noBet?'No bet this time, because someone has too few credits. ':''}If they match, everyone discards their hand and is dealt the same number of new cards.</p>${nxt}`,deals?'<button class="btn primary" data-a="rl-spike">Roll the Spike Dice</button>':'');
  const [a,b]=roll?[1+rnd(6),1+rnd(6)]:g.spike;
  return pane(aimBox(),`${lab}<div class="spk ${hit?'hit':''} ${roll?'rolling':''}">${spikeDie(a)}${spikeDie(b)}</div>${roll?'<p class="say">Rolling…</p><p class="muted">&nbsp;</p>':hit?`<p class="say flash">Sabacc Shift!</p><p class="muted">Discard your whole hand and take <b>${q.keep} new</b>.${deals?' You deal them.':''}${q.ready?` ${waitFor(wait)}`:''}</p>`:`<p class="say">No Match</p><p class="muted">Keep your ${plural(q.keep,'card')}.</p>`}${roll||hit||!deals?nxt:''}`,
   roll?'':hit?`<button class="btn primary" data-a="rl-go" ${q.ready?'disabled':''}>${q.ready?'Ready':'I’ve Got My New Cards'}</button>`:deals?`<button class="btn primary" data-a="rl-go">${last?'Reveal Hands':`Start ${after}`}</button>`:'');
 }
 if(ph==='reveal')return spikeRevealV(seat,wait);
 if(ph==='tie')return pane(aimBox(),'<p class="say flash">Still a Tie!</p><p class="muted">These hands are exactly equal, so each tied player draws a card. The highest card wins. Draw again if they match.</p>',highRow(seat));
 return '';
}
/* one card at a time, like the Shift games. The shapes never matter here, so it only asks for the number, then plus or minus */
function spikeRevealV(seat,wait){
 const g=st.game,q=g.ps[seat],n=q.keep,k=q.cards.length,full=k===n,sum=KE.total(q),R=full?KE.rank(q.cards):null,pk=full?null:picked(seat,null),head=spikeHead(seat,aimBox());
 if(q.ready)return `<div class="pane sh ${cardSet()}">${head}<div class="grow ctr"><div class="slots">${q.cards.map(c=>shCard(c)).join('')}</div><p class="say">${R.name}, Total ${sgn(sum)}</p><p class="muted">Locked in. ${waitFor(wait)}</p></div><button class="btn ghost" data-a="sh-change">Edit My Cards</button></div>`;
 const tally=`<div class="tally"><div class="slots">${Array.from({length:n},(_,i)=>i<k?`<button class="shc ${cardCls(q.cards[i].v)}" data-a="sh-un" data-i="${i}" aria-label="Remove ${sgn(q.cards[i].v)}">${face(q.cards[i])}</button>`:`<span class="shc e ${i===k?'now':''}"></span>`).join('')}</div><span class="ctot"><b><small>Total</small> <em>${sgn(sum)}</em></b><span class="${sum||!k?'':'ok'}">${!k?'&nbsp;':sum?`${Math.abs(sum)} Away`:'Sabacc'}</span></span></div>`;
 const ask=b=>`<div class="oq"><small>Card ${k+1} of ${n}</small><b>${b}</b></div>`,free=v=>KE.canAdd(q,v);
 const num=v=>`<button class="num ${v?'':'w z'}" data-a="${v?'sh-n':'sh-card'}" data-${v?'n':'v'}="${v}" ${free(v)||free(-v)?'':'disabled'} ${v?'':'aria-label="0, Sylop"'}><span>${v}</span>${v?'':icon('v-sylop')}</button>`;
 const card=v=>`<button class="${cardCls(v)}" data-a="sh-card" data-v="${v}" ${free(v)?'':'disabled'}><span>${sgn(v)}</span></button>`;
 const body=full?`<p class="say">${R.name}</p><p class="muted">${sum?'Tap a card to change it.':`A total of 0 can win the Sabacc Pot too. Tap a card to change it.`}</p>`
  :pk?ask('Plus or Minus?')+`<div class="ckeys c2">${card(pk)}${card(-pk)}<button class="w bk" data-a="sh-nback">${icon('undo')}Back</button></div>`
  :ask('What Number Is It?')+`<div class="ckeys c5">${[1,2,3,4,5,6,7,8,9,10,0].map(num).join('')}</div>`;
 return `<div class="pane sh rv one ${cardSet()}">${head}<div class="grow ${full?'ctr':''}">${tally}${body}</div>${full?'<button class="btn primary" data-a="lock">Lock In Cards</button>':''}</div>`;
}
const bothPots=()=>{const g=st.game;return g.took?`${fmt(g.pot+g.took)} credits from both pots`:`${fmt(g.pot)} credits`};
function spikeHow(R,r){
 if(r.fold)return 'Junked.';if(R.how==='fold')return `Everyone else junked. Wins ${bothPots()}.`;
 return `${r.hand}.${r.win?`${R.how==='draw'?' Won the card draw.':''} Wins ${bothPots()}.`:''}`}

/* ---------- the Guide ---------- */
const hd=l=>`<span class="hds">${l.map(v=>shCard(v)).join('')}</span>`;
const SPIKE_HANDS=[['Pure Sabacc',[0,0],'Two Sylops and nothing else.'],['Full Sabacc',[10,10,-10,-10,0],'Four 10s and a Sylop.'],['Fleet',[2,2,-2,-2,0],'Four of a kind and a Sylop.'],['Yee-Haa',[5,-5,0],'A pair and a Sylop.'],['Rhylet',[2,2,2,-3,-3],'Three of a kind and a pair.'],['Squadron',[7,7,-7,-7],'Four of a kind.'],['Gee Whiz',[1,2,3,4,-10],'1, 2, 3 and 4 against a 10.'],['Straight Khyron',[3,-4,-5,6],'Four numbers in a row.'],['Bantha’s Wild',[3,3,3,-9],'Three of a kind.'],['Rule of Two',[4,-4,9,-9],'Two pairs.'],['Sabacc',[8,-8],'One pair. After that, any other hand that makes 0.'],['Nulrhek',[3,-2],'Any total that isn’t 0. The closest wins, and plus beats minus.']];
function spikeGuide(tab){
 if(tab==='hands')return `<div class="rules cards shcol-gold"><p>Best hand first. Every hand except Nulrhek must total exactly 0. The Datapad names your hand for you.</p>
  <div class="hlist">${SPIKE_HANDS.map(([n,c,t],i)=>`<div><b>${i+1}. ${n}</b>${hd(c)}<span>${t}</span></div>`).join('')}</div>
  <p>A pair, three or four of a kind means the same number, plus or minus.</p>
  <div class="guide rulecards">${gCard(shCard(2),'Same Hand?','The Datapad checks these in order:'+rx('First','The lower number, so a pair of 2s beats a pair of 9s.')+rx('Second','The most cards.')+rx('Third','The highest total of plus cards, then the highest single plus card.')+rx('Still a Tie','Each tied player draws a card. The highest wins.'))}</div></div>`;
 if(tab==='cards')return `<div class="rules cards shcol-gold"><p>Corellian Spike uses the same 62-card deck as the Shift games: +1 to +10 and −1 to −10 in three shapes, and two zeros.</p><div class="guide">
  ${gCard(`${shCard(7)}${shCard(-4)}`,'Plus and Minus','Gold cards add and silver cards take away. In other decks, green adds and red takes away. Pick your deck’s colours in the settings.')}
  ${gCard(shCard(5,'t'),'Shapes','Circles, triangles and squares don’t matter in this game. Only the numbers count.')}
  ${gCard(shCard(0),'Sylops (Zeros)','There are two. A zero adds nothing to your total, but it makes some of the best hands.')}
  ${gCard(`<span class="spk g">${spikeDie(4)}${spikeDie(4)}</span>`,'Spike Dice','Two matching dice with six symbols each. The Datapad rolls them for you.')}</div></div>`;
 const raise=view==='game'&&st&&isSpike(st)?st.settings.raise:raiseRule('spike');
 return `<div class="guide rulecards shcol-gold">
  ${gCard(shCard(0),'1. The Aim','Finish three rounds with cards that total as close to 0 as you can.'+rx('Example','+5 and −5 make exactly 0.'))}
  ${gCard('<span class="tchip g"></span>','2. Two Pots','Everyone pays into both before each game.'+rx('Game Pot','The best hand wins it.')+rx('Sabacc Pot','The winner takes this too if their hand totals exactly 0. If not, it carries over and grows.'))}
  ${gCard(shCard(3,'t'),'3. The Deal','Everyone gets two cards, face down. The dealer turns over the top card to start the discard pile. The dealer changes every game, moving to the left.')}
  ${gCard(shCard(-4,'s'),'4. Your Turn','The player to the dealer’s left goes first. Pick one:'+rx('Gain','Draw a card, so you have one more.')+rx('Trade','Discard a card, then draw a new one.')+rx('Swap','Take the top card of the discard pile and put one of yours in its place.')+rx('Stand','Keep your cards as they are.'))}
  ${gCard('<span class="tchip g"></span>','5. Bets','After everyone’s turn, in the same order:'+rx('Check','Bet nothing, if nobody has bet yet.')+rx('Bet','Put in 25 credits or more, up to half the buy-in. It can’t be more than every player still in can afford.')+rx('Match','Put in the same, and stay in.')+(raise?rx('Raise','Make the bet bigger. Only one raise is allowed each round, and the total can’t go above half the buy-in.'):'')+rx('Junk','Discard your hand. You’re out until the next game, and what you put in stays in the pot.')+rx('Last One In','If everyone else junks, you win the Game Pot without showing your cards. The Sabacc Pot carries over.')+rx('Betting Off','Skip this step.'))}
  ${gCard(`<span class="spk g">${spikeDie(4)}${spikeDie(4)}</span>`,'6. Spike Dice','The dealer rolls both dice at the end of every round, including the last.'+rx('A Match','It’s a Sabacc Shift! Everyone discards their whole hand and is dealt the same number of new cards.')+rx('No Match','Keep your cards and carry on.'))}
  ${gCard(shCard(0),'7. The Reveal','After three rounds, everyone still in enters their cards. Enter one card at a time: Tap its number, then plus or minus. The Datapad names each hand and finds the winner.')}
  ${gCard('<span class="tchip g"></span>','8. End of the Night','If nobody has won the last Sabacc Pot, it’s shared equally between the players.')}</div>`;
}
