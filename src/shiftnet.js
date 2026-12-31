/* ============================================================
   Sabacc Datapad: Coruscant Shift, Red Lion Shift and Corellian
   Spike online, and their stats (v0.4.10, Spike from v0.4.20). Each player has their own phone; the cards
   on the table are real, so a phone only ever takes its own player's
   choices, and nobody else sees them until everyone has locked in.
   ============================================================ */
/* the games this server can run: until it says so, only Kessel Sabacc is offered online */
const siteGames=()=>(net.site&&net.site.games)||[];
const gameOK=v=>!v||v==='kessel'||siteGames().includes(v);
const roomGame=()=>net.view&&net.view.session.settings.game||'kessel';
const nameOf=id=>gameName({variant:id});
/* one deal each to start with, because up to six people take a turn as dealer */
draft.on={shift:Object.assign({},SE.DEFAULTS,{deals:1}),redlion:Object.assign({},LE.DEFAULTS),spike:Object.assign({},KE.DEFAULTS)};
try{useDefaults(JSON.parse(localStorage.getItem(DEF_KEY))||{})}catch(e){}
const touch=k=>{(draft.touched||(draft.touched={}))[k]=true};
const setsFor=(id,s,p)=>(({shift:shiftBody,spike:spikeBody})[id]||lionBody)(s,p);
const setsLine=s=>s.game==='shift'?`${s.betting?'Halcyon Rules, Betting On':'Printed Rules, Betting Off'} · ${fmt(s.startCredits)} starting credits · ${fmt(s.buyIn)} buy-in · ${plural(s.deals,'deal')} each${s.betting?` · ${plural(s.chips,'chip')}`:''}`
 :s.game==='spike'?`${KE.full(s)?`Full Rules, Betting ${s.betting?'On':'Off'}`:'Basic Rules'} · ${fmt(s.startCredits)} starting credits · ${fmt(s.buyIn)} buy-in${KE.sabIn(s)?` + ${fmt(KE.half(s))} Sabacc Pot`:''}`
 :s.game==='redlion'?`${fmt(s.startCredits)} starting credits · ${fmt(s.buyIn)} buy-in · One deal per game`
 :`${fmt(s.startCredits)} starting credits · ${fmt(s.buyIn)} buy-in · ${plural(s.chips,'chip')} · ${plural(s.tokens,'Shift Card')} each`;

/* ---------- who may do what ---------- */
/* this phone is showing someone else's seat, because they are offline and this is the host */
const standIn=seat=>mode==='online'&&!!net.view&&net.view.me.seat!==seat;
const canDeal=()=>{const d=st.game.dealer,me=net.view.me;return me.seat===d||me.role==='table'||(me.host&&isAbsent(d))};
const inDeal=i=>st.game.order.includes(i)&&!st.game.ps[i].fold;
/* an offline player who is holding up a Shift game */
function shNeeds(i){
 const g=st.game,q=g.ps[i],ph=g.phase;if(!q||q.out)return false;
 if(ph==='deal'||ph==='roll')return g.dealer===i;
 if(ph==='spike')return LE.matched(g)?!q.fold&&!q.ready:g.dealer===i;
 if(ENGINES[st.variant].actor(g)!=null)return ENGINES[st.variant].actor(g)===i;
 return ['select','shift','improve','reveal','aim'].includes(ph)&&inDeal(i)&&!q.ready;
}
function shStatus(i){
 const g=st.game,q=g.ps[i],ph=g.phase,on=st.settings.betting,deals=g.dealer===i,act=ENGINES[st.variant].actor(g);
 if(q.sitOut)return 'Sitting Out';if(q.out)return 'Out of Chips';if(q.fold)return foldWord()+'ed';
 const locked=(a,b)=>q.ready?a:b;
 switch(ph){
  case 'coin':return 'Ready';
  case 'deal':return deals?'Dealing':'Waiting';
  case 'roll':return deals?'Rolls the Dice':'Waiting';
  case 'aim':return locked('Ready','Looking');
  case 'select':return locked('Locked In','Choosing Cards');
  case 'bet':return act===i?'Choosing Now':!q.acted?'Waiting':!q.put?'Checked':`In for ${fmt(q.put)}`;
  case 'bet1':case 'bet2':return act===i?'Choosing Now':!q.acted?'Waiting':on&&q.put?`In for ${q.put}`:'Staying In';
  case 'shift':{const n=SE.drawn(q);return n?locked(`Drew ${n}`,`Drawing ${n}`):'Kept All 5'}
  case 'improve':return locked('Locked In','Improving');
  case 'draw':if(!oneDeal(st))return g.tied&&g.tied.includes(i)?'Drawing a Card':'Waiting';
   return act===i?'Choosing Now':g.order.indexOf(i)<g.pos?({add:'Added a Card',swap:'Swapped a Card',stay:'Stayed',gain:isBasic()?'Added a Card':'Drew a Card',trade:isBasic()?'Swapped a Card':'Discarded First',stand:isBasic()?'Stayed':'Stood'})[q.did[g.draw-1]]||'Done':'Waiting';
  case 'spike':return !g.spike?(deals?'Rolls Spike Dice':'Waiting'):LE.matched(g)?locked('Ready','New Cards'):'Keeping Cards';
  case 'reveal':return locked('Locked In','Entering Cards');
  case 'tie':return g.tied.includes(i)?'Drawing a Card':'Waiting';
  case 'result':{const r=g.results.rows.find(x=>x.i===i);return r&&r.win?'Winner':'Lost'}
  default:return '';
 }
}
/* the number of cards a player is holding, once the whole table can see it */
const shCards=q=>oneDeal(st)?q.keep:q.keep==null?(q.out?0:SE.HAND):['bet1','select'].includes(st.game.phase)?SE.HAND:SE.held(q);
const shLive=i=>ENGINES[st.variant].actor(st.game)===i;
const dealTag=i=>st.game.dealer===i&&!['coin','over'].includes(st.game.phase)?'<span class="dtag">Dealer</span>':'';
/* the dealer's button (Dealt, or a roll). On the Table Screen it sits in the dealer's own seat */
function dealBtn(cls){
 const g=st.game;if(!canDeal())return '';
 const [a,l]=g.phase==='deal'?['dealt','Dealt']:g.phase==='roll'?['sh-dice','Roll the Dice']:g.phase==='spike'&&!g.spike?['rl-spike','Roll the Spike Dice']:g.phase==='spike'&&!LE.matched(g)?['rl-table-go',isSpike(st)?(g.draw>=KE.ROUNDS?'Reveal Hands':`Start Round ${g.draw+1}`):`Start Draw ${g.draw+1}`]:[];
 return a&&!(a==='rl-table-go'&&net.view.me.seat!==g.dealer)?`<button class="btn ${cls}" data-a="${a}">${l}</button>`:'';
}
function shSeat(i,big){
 const g=st.game,q=g.ps[i],p=st.players[i],off=isAbsent(i),on=shLive(i),me=net.view.me.seat===i,bet=chipsOn();
 const r=g.results&&g.results.rows.find(x=>x.i===i);
 return `<div class="seatc ${on?'on':''} ${q.out||q.fold?'out':''} ${r&&r.win?'won':''}" style="--oc:${p.colour}">
 <div class="sct">${avatarIc(memberOf(i)||p,'av sm')}<b>${name(i)}${me?' <small>(You)</small>':''}</b><span class="dot ${off?'off':''}"></span></div>
 <div class="scs">${g.dealer===i&&g.phase!=='coin'?'<span class="dmark" aria-label="Dealer">D</span>':''}${esc(shStatus(i))}${off?' · Offline':''}</div>
 <div class="scr">${bet?`<span class="omc"><i></i>${q.chips}</span>`:oneDeal(st)?'':`<span class="scp">Won <em>${q.won}</em></span>`}<span class="sctk"><span class="scp">Cards <em>${q.fold||g.phase==='coin'||g.phase==='deal'?0:shCards(q)}</em></span></span></div>
 ${big?`<div class="scx"><span>${fmt(p.credits)} cr</span></div>`:''}
 ${big&&canProxy()&&off&&shNeeds(i)?`<button class="btn sm" data-a="as" data-i="${i}">Play for ${name(i)}</button>`:''}
 </div>`;
}
/* Corellian Spike with Betting On has a second pot, which only an exact 0 can win */
const twoPots=()=>isSpike(st)&&st.settings.betting,sabNow=()=>st.game.over?st.game.took||st.night.sabacc:st.game.sabacc;
const sabBox=()=>twoPots()?`<div class="mc pot sp"><span class="lb">Sabacc Pot</span><b>${fmt(sabNow())}</b></div>`:'';
/* under the header on each phone: the other players, then the pot */
function shStrip(seat){
 const g=st.game,ids=others(seat);
 return `<div class="strip n${Math.min(ids.length,3)}">${ids.map(i=>shSeat(i,false)).join('')}</div>${g.phase==='coin'?'':`<div class="bar fxtop potbar"><span>${twoPots()?'Game ':''}Pot <b>${fmt(g.pot)} cr</b></span>${twoPots()?`<span>Sabacc Pot <b>${fmt(sabNow())} cr</b></span>`:''}${chipsOn()?`<span>Chips In <b>${g.chipsIn}</b></span>`:''}</div>`}`;
}

/* ---------- the whole table: a phone's Table tab, and the Table Screen ---------- */
const readyLine=()=>{const g=st.game,l=ENGINES[st.variant].live(g);return `${l.filter(i=>g.ps[i].ready).length} of ${l.length} locked in.`};
function shCentre(two){
 const g=st.game,ph=g.phase,t=g.target,lion=oneDeal(st),spk=isSpike(st),E=ENGINES[st.variant],J=foldWord().toLowerCase(),on=st.settings.betting,host=net.view.me.host,big=(x,c)=>`<p class="tbig" ${c?`style="color:${c}"`:''}>${x}</p>`,sub=x=>`<p class="muted">${x}</p>`;
 const d=g.dealer,dn=d==null?'':name(d),btn=two?'':dealBtn('primary'),roll=tumbling(TABLE),aim=t?`<div class="bigdice ${roll&&ph!=='spike'?'rolling':''}">${goldDie(roll&&ph!=='spike'?sgn(SE.GOLD[rnd(6)]):sgn(t.v))}${suitDie(roll&&ph!=='spike'?SE.SUITS[rnd(3)]:t.suit)}</div>`:spk?'<p class="lab">Aim for 0</p>':'';
 switch(ph){
  case 'coin':{const r=g.coin,spin=r!=null&&Date.now()-flipAt<1700;
   return r==null?big('Who Deals?')+'<button class="btn primary big" data-a="flip">Spin for Dealer</button>':`<p class="tbig ${spin?'late':''}" style="color:${col(r)}">${name(r)} Deals First</p><button class="btn primary ${spin?'late':''}" data-a="coin-ok">Start ${lion?'Game':'Deal'} 1</button>`}
  case 'deal':return big(`${dn} Is Dealing`,col(d))+sub(`${lion?'Two':'Five'} cards each, face down.${two?` ${dn} taps Dealt on their seat.`:''}`)+btn;
  case 'roll':return big(`${dn} Rolls for the Target`,col(d))+btn;
  case 'aim':return aim+big(roll?'Rolling…':`Aim for ${sgn(t.v)}`)+sub(readyLine().replace('locked in','ready'));
  case 'select':return aim+big(roll?'Rolling…':'Choosing Cards')+sub(readyLine());
  case 'bet1':case 'bet2':{const a=SE.actor(g);return aim+big(`${name(a)} to Choose`,col(a))+sub(on?(g.bet==null?'Bet or fold.':g.bet?`Match ${plural(g.bet,'chip')} or fold.`:'Stay in or fold.'):'Stay in or fold.')}
  case 'bet':{const a=E.actor(g);return aim+big(`${name(a)} to Choose`,col(a))+sub(g.bet==null?(spk?'Check, bet or junk.':'Bet or fold.'):E.raiseCap(st)?`The bet is ${fmt(g.bet)} credits. Match, raise or ${J}.`:`Match ${fmt(g.bet)} credits or ${J}.`)}
  case 'shift':return aim+big('Sabacc Shift!')+sub(`Discard, then draw the same number of new cards. ${readyLine().replace('locked in','done')}`);
  case 'improve':return aim+big('Improving Hands')+sub(readyLine());
  case 'spike':{const s=g.spike&&!roll?g.spike:roll?[1+rnd(6),1+rnd(6)]:null,hit=g.spike&&!roll&&LE.matched(g);
   return `<p class="lab">${spk?'Aim for 0':`Target ${sgn(t.v)}, ${Suits(t.suit)}`}</p>${s?`<div class="spk ${hit?'hit':''} ${roll?'rolling':''}">${spikeDie(s[0])}${spikeDie(s[1])}</div>`:''}`+big(!s?`${dn} Rolls the Spike Dice`:roll?'Rolling…':hit?(spk?'Sabacc Shift!':'Discard Your Hands!'):'No Match',s?'':col(d))+(hit?sub(`${spk?'Discard every hand. ':''}Everyone is dealt the same number of new cards. ${readyLine().replace('locked in','ready')}`):s&&!roll?sub('Everyone keeps their cards.'):'')+btn}
  case 'draw':if(lion){const a=E.actor(g);return aim+big(`${name(a)} to Choose`,col(a))+sub(spk&&!isBasic()?'Gain, swap, stand or junk.':'Add, swap or stay.')}
  case 'tie':return aim+big('Still a Tie!')+sub(`${g.tied.map(name).join(' and ')} each draw a card. ${spk?'The closest to 0 wins, and plus beats minus.':'The highest card wins.'}`)+(host?highRow(-1):'');
  case 'reveal':return aim+big('The Reveal')+sub(readyLine());
  case 'result':return `${spk?'':aim}<div class="r3">${shRows(g)}</div><button class="btn primary" data-a="next">${g.over?'See Game Result':'Next Deal'}</button>`;
  case 'over':{const w=g.winners,share=Math.floor(g.pot/w.length)+(g.took||0);
   return big(`${w.map(name).join(' and ')} ${w.length>1?'Share':'Wins'} ${g.took?'Both Pots':twoPots()?'the Game Pot':'the Pot'}`,col(w[0]))+sub(`${fmt(share)} credits${w.length>1?' each':''}.${twoPots()&&!g.took?` The Sabacc Pot of ${fmt(sabNow())} carries over.`:''}`)+standings()+
    (host?`<div class="row"><button class="btn" data-a="endnight">End Night</button><button class="btn primary" data-a="newgame" ${st.players.filter((p,i)=>canSit(i)).length>=2?'':'disabled'}>New Game</button></div>`:'')+(two||oneDeal(st)?'':shiftHistoryV(g))}
 }
 return '';
}
const shWhere=()=>{const g=st.game;return isSpike(st)?(g.draw?`Round ${g.draw}/${KE.ROUNDS}`:'Round 1 Next'):isLion(st)?(g.draw?`Draw ${g.draw}/${LE.DRAWS}`:'First Draw Next'):`Deal ${g.round||1}/${g.deals}`};
function shTableV(){
 const g=st.game,v=net.view,host=v.me.host;
 return `<div class="pane scroll tview sh ${cardSet()}">
 <header class="tvh"><div class="tvt"><span class="tl">Game ${g.no} · ${shWhere()}</span><b>Table View</b></div>
 <div class="tvm"><div class="mc pot"><span class="lb">${twoPots()?'Game ':''}Pot</span><b>${fmt(g.pot)}</b></div>${sabBox()}${chipsOn()?`<div class="mc pot"><span class="lb">Chips In</span><b>${g.chipsIn}</b></div>`:''}</div>${host?tools(TABLE,true):`<div class="tools in"><button data-a="menu" aria-label="Menu">${icon('menu')}</button></div>`}</header>
 <div class="tcentre">${shCentre(false)}</div>
 <div class="seats">${st.players.map((p,i)=>g.ps[i].sitOut?'':shSeat(i,true)).join('')}</div>
 </div>`;
}
/* the boxes across each side of the Table Screen */
function shInfo(){
 const g=st.game,box=(l,b,c)=>`<div class="mc ti ${c||''}"><span class="lb">${l}</span><b>${b}</b></div>`;
 return box('Game',g.no)+(isSpike(st)?box('Round',`${g.draw||'–'}<small>/${KE.ROUNDS}</small>`):isLion(st)?box('Draw',`${g.draw||'–'}<small>/${LE.DRAWS}</small>`):box('Deal',`${g.round||1}<small>/${g.deals}</small>`))+(chipsOn()?box('Chips In',g.chipsIn):'')+(g.target?box('Target',sgn(g.target.v)):'');
}
function shTableSeat(i){
 const g=st.game,q=g.ps[i],p=st.players[i],off=isAbsent(i),bet=chipsOn(),lion=oneDeal(st);
 const n=q.fold||q.out||['coin','deal'].includes(g.phase)?0:shCards(q);
 return `<div class="seatc tcard ${shLive(i)?'on':''} ${q.out||q.fold?'out':''}" style="--oc:${p.colour}">
 <div class="tct">
  <div class="tcs tnm"><div class="tcn">${avatarIc(memberOf(i)||p,'av sm')}<b>${name(i)}</b><span class="dot ${off?'off':''}" title="${off?'Offline':'Online'}"></span></div>
   <div class="tcm">${dealTag(i)}<span class="scs">${esc(shStatus(i))}${off?' · Offline':''}</span></div></div>
  ${bet?`<div class="tcs"><span class="lb">Chips</span><b><i class="tchip"></i>${q.chips}</b></div>`:`<div class="tcs"><span class="lb">${lion?'Wins':'Won'}</span><b>${lion?p.wins:q.won}</b></div>`}
  <div class="tcs"><span class="lb">Credits</span><b>${fmt(p.credits)}</b></div>
 </div>
 <div class="tcb"><span class="sctk">${n?icon('back','mb').repeat(n):`<span class="none">${q.fold?foldWord()+'ed':'No Cards'}</span>`}</span></div>
 ${g.dealer===i&&net.view.me.role==='table'?dealBtn('sdealt'):''}${canProxy()&&off&&shNeeds(i)?`<button class="btn sm" data-a="as" data-i="${i}">Play for ${name(i)}</button>`:''}
</div>`;
}

/* ---------- the turn chime and pop-up ---------- */
function shAlert(prev,next){
 const s=net.view.me.seat,g=next.game,pg=prev&&prev.game,lion=oneDeal(next),spk=isSpike(next),bas=spk&&!KE.full(next.settings),J=spk?'junk':'fold',E=ENGINES[next.variant];
 const same=pg&&pg.no===g.no&&pg.round===g.round;
 if(g.target&&!(same&&pg.target)||(g.spike&&!(same&&pg.spike))){if(prev){tumble(TABLE);if(s>=0)tumble(net.as!=null?net.as:s)}}
 if(s<0)return null;
 const key=x=>x&&x.phase?`${x.no}.${x.round}.${x.phase}.${x.draw||0}`:'',fresh=key(g)!==key(pg),deals=g.dealer===s;
 if(E.actor(g)===s&&!(pg&&!fresh&&E.actor(pg)===s))return ['Your Turn',lion&&g.phase==='bet'?(g.bet==null?(spk?'Check, bet or junk.':'Bet or fold.'):E.raiseCap(next)?`Match, raise or ${J}.`:`Match or ${J}.`):spk?`Round ${g.draw} of ${KE.ROUNDS}: ${bas?'Add, swap or stay.':'Choose your move.'}`:lion?`Draw ${g.draw} of ${LE.DRAWS}: Add, swap or stay.`:next.settings.betting?(g.bet==null?'Bet or fold.':SE.raiseCap(next)?'Match, raise or fold.':g.bet?'Match or fold.':'Stay in or fold.'):'Stay in or fold.'];
 if(!fresh)return null;
 if(g.phase==='deal'&&deals)return ['You’re Dealing',`Deal ${lion?'two':'five'} cards to each player, then tap Dealt.`];
 if(g.phase==='roll'&&deals)return ['Roll the Dice','Tap Roll the Dice to set the target.'];
 if(g.phase==='shift'&&inDeal(s)&&!g.ps[s].ready)return ['Sabacc Shift!',`Discard and draw ${plural(SE.drawn(g.ps[s]),'card')}.`];
 if(g.phase==='reveal'&&g.order.includes(s)&&!g.ps[s].fold)return ['Reveal Time','Enter your cards. Nobody sees them until everyone locks in.'];
 return null;
}

/* ---------- More Stats for the other games ---------- */
const SH_STAT_TABS=[['over','Overview'],['wins','Wins'],['rivals','Rivals']];
const statGames=()=>{const o=net.nights&&net.nights.others;return o?GAMES.filter(g=>g.id==='kessel'||o[g.id]):[]};
/* the switch at the top: every game keeps its own numbers, and All puts them together (once the server sends it) */
const SHORT={all:'All',kessel:'Kessel',shift:'Coruscant',redlion:'Red Lion',spike:'Spike'};
const statTabs=()=>{const l=statGames().map(g=>g.id);return l.length>1&&net.nights.all?['all',...l]:l};
const statGame=()=>{const l=statTabs();return l.includes(net.stGame)?net.stGame:l.includes('all')?'all':'kessel'};
function statSwitch(){const l=statTabs(),on=statGame();
 return l.length>1?`<div class="tabs ggame gshort">${l.map(g=>`<button class="${g===on?'on':''}" data-a="st-game" data-g="${g}" aria-pressed="${g===on}" aria-label="${g==='all'?'All Games':nameOf(g)}">${SHORT[g]}</button>`).join('')}</div>`:''}
/* every game together: only what means the same in all of them */
function allStatsV(){
 const x=net.nights.all,tab=net.stTab==='rivals'?'rivals':'over',B=v=>`<b>${v}</b>`,cell=(b,l)=>`<div>${b}<span>${l}</span></div>`;
 const tabs=`<div class="tabs gtabs sttabs">${[['over','Overview'],['rivals','Rivals']].map(([k,l])=>`<button class="${tab===k?'on':''}" data-a="st-tab" data-t="${k}">${l}</button>`).join('')}</div>`;
 const run=(k,l)=>`<div class="skrow"><span>${l}</span><b>${x.streaks[k].best}</b><b class="cur">${x.streaks[k].current}</b></div>`;
 const body=!x.nights?'<p class="muted stnone">No finished nights yet. Your stats fill in once you’ve ended a night, online or on a Table Top phone you’re linked to.</p>'
 :tab==='rivals'?rivalsV(x):`<div class="stats">${cell(B(`${x.nightsWon}/${x.nights}`),'Nights Won')}${cell(B(`${x.gamesWon}/${x.games}`),'Games Won')}${cell(signed(x.creditsNet),'Credits Overall')}
  ${cell(signed(x.averageNet),'Average per Night')}${cell(signed(x.best.net),'Best Night')}${cell(B(fmt(x.biggestPotWon)),'Biggest Pot Won')}</div>
  <div class="stcard"><h4>Wins by Game</h4><div class="bgrow sh"><span></span><em>Nights</em><em>Games</em><em>Credits</em></div>${x.byGame.map(g=>`<button class="bgrow" data-a="st-game" data-g="${g.game}"><span>${nameOf(g.game)}</span>${g.nights?`<b>${g.nightsWon}/${g.nights}</b><b>${g.gamesWon}/${g.games}</b>${signed(g.creditsNet)}`:'<em class="npl">Not Played Yet</em>'}</button>`).join('')}</div>
  <div class="stcard"><h4>Winning Streaks</h4><div class="skrow sh"><span></span><em>Best</em><em>Now</em></div>${run('games','Games in a Row')}${run('nights','Nights in a Row')}</div>`;
 return tabs+`<div class="stbody">${body}</div>`;
}
const rivalsV=x=>x.rivals.length?`<p class="muted small">Your record against each player. Wins in green, losses in red.</p>${x.rivals.map(r=>`<div class="rvrow" style="--oc:${esc(r.colour||'var(--mute)')}"><div class="rvh">${avatarIc(r,'av')}<b>${esc(r.name)}</b><small>${plural(r.met,'night')} together</small></div><div class="rvg">${wl(r.games,'Games')}${wl(r.nights,'Nights')}</div></div>`).join('')}`:'<p class="muted stnone">No other players yet.</p>';
const HOW_NAME={close:'Closest to the Target',suits:'Tie: Most of the Shape',cards:'Tie: Most Cards',high:'Tie: Higher Card',draw:'Tie: Card Draw',fold:'Everyone Else Folded',hand:'Best Hand',junk:'Everyone Else Junked'};
function shStatsV(id){
 const x=net.nights.others[id],spk=id==='spike',lion=spk||id==='redlion',tab=SH_STAT_TABS.some(t=>t[0]===net.stTab)?net.stTab:'over',unit=lion?'game':'deal';
 const tabs=`<div class="tabs gtabs sttabs">${SH_STAT_TABS.map(([k,l])=>`<button class="${tab===k?'on':''}" data-a="st-tab" data-t="${k}">${l}</button>`).join('')}</div>`;
 const cell=(b,l)=>`<div>${b}<span>${l}</span></div>`,B=v=>`<b>${v}</b>`,pct=(a,b)=>b?Math.round(100*a/b)+'%':'–';
 let body;
 if(!x.nights)body=`<p class="muted stnone">No finished ${nameOf(id)} nights yet. Your stats fill in once you’ve ended a night, online or on a Table Top phone you’re linked to.</p>`;
 else if(tab==='over'){const run=(k,l)=>`<div class="skrow"><span>${l}</span><b>${x.streaks[k].best}</b><b class="cur">${x.streaks[k].current}</b></div>`;
  body=`<div class="stats">${cell(B(`${x.nightsWon}/${x.nights}`),'Nights Won')}${cell(B(`${x.gamesWon}/${x.games}`),'Games Won')}${lion?cell(B(x.matches),spk?'Sabacc Shifts':'Spike Matches'):cell(B(`${x.dealsWon}/${x.deals}`),'Deals Won')}
  ${cell(signed(x.creditsNet),'Credits Overall')}${cell(x.best?signed(x.best.net):'–','Best Night')}${cell(B(fmt(x.biggestPotWon)),'Biggest Pot Won')}</div>
  <div class="stcard"><h4>${spk?'Reaching 0':'Hitting the Target'}</h4><div class="stats in ${lion?'two':''}">${cell(B(x.onTarget),spk?'Exactly 0':'On Target')}${cell(B(x.averageOff==null?'–':x.averageOff),spk?'Average Away':'Average Off')}${lion?cell(B(x.revealed),'Hands Revealed'):''}${cell(B(x.folds),spk?'Junked':'Folds')}</div></div>${spk?`<div class="stcard"><h4>Hands and Pots</h4><div class="stats in two">${cell(B(x.bestHand?esc(x.bestHand.hand):'–'),'Best Hand')}${cell(B(x.sabaccPots||0),'Sabacc Pots Won')}</div></div>`:''}
  <div class="stcard"><h4>Winning Streaks</h4><div class="skrow sh"><span></span><em>Best</em><em>Now</em></div>${lion?'':run('deals','Deals in a Row')}${run('games','Games in a Row')}${run('nights','Nights in a Row')}</div>`}
 else if(tab==='wins'){const how=Object.entries(x.how).sort((a,b)=>b[1]-a[1]),top=Math.max(1,...how.map(h=>h[1]));
  body=(how.length?`<div class="stcard"><h4>How You Won</h4><p class="muted small">From ${plural(x.dealsWon,unit)} won.</p>${how.map(([k,n])=>`<div class="hbar how sab"><span>${HOW_NAME[spk&&k==='fold'?'junk':k]||k}</span><i style="--w:${Math.max(4,Math.round(100*n/top))}%"></i><b>${n}</b></div>`).join('')}</div>`:'<p class="muted stnone">No wins yet.</p>')+
   ((x.hands||[]).length?`<div class="stcard"><h4>Your Hands</h4><p class="muted small">Every named hand you’ve revealed, best first.</p>${x.hands.map(h=>`<div class="hbar how sab"><span>${esc(h.hand)}</span><i style="--w:${Math.max(4,Math.round(100*h.count/Math.max(...x.hands.map(z=>z.count))))}%"></i><b>${h.won}/${h.count}</b></div>`).join('')}<p class="muted small">The numbers show games won out of times revealed.</p></div>`:'')+
   (x.targets.length?`<div class="stcard"><h4>Wins by Target</h4><p class="muted small">How often you win at each number on the gold die.</p>${x.targets.map(t=>`<div class="tgrow">${goldDie(sgn(t.v))}<span class="tgb"><i style="--w:${Math.round(100*t.won/t.played)}%"></i></span><b>${t.won}/${t.played}</b><small>${pct(t.won,t.played)}</small></div>`).join('')}</div>`:'')}
 else body=rivalsV(x);
 return tabs+`<div class="stbody">${body}</div>`;
}
/* one saved Shift night: each game opens to show its deals */
function shNightGames(n,P,nm){
 const spk=n.settings.game==='spike',lion=spk||n.settings.game==='redlion';
 return (n.games||[]).map(g=>{const w=(g.winners||[]).map(nm).join(' and ');
  const deals=(g.history||[]).map(d=>`<div class="rnd"><h4>${lion?'':`Deal ${d.round}: `}${d.target?`Target ${sgn(d.target.v)}, ${Suits(d.target.suit)}`:n.settings.betting&&KE.full(n.settings)?`Sabacc Pot ${d.took?`Won: ${fmt(d.took)} cr`:'Carried Over'}`:'Aim for 0'}</h4>${lion&&d.rolls?`<p class="muted small">Spike Dice: ${d.rolls.map(r=>r[0]===r[1]?'Match':'No Match').join(', ')}</p>`:''}<ul class="hands">${d.rows.slice().sort((a,b)=>b.win-a.win).map(r=>`<li class="${r.win?'w':''}">${nm(r.i)}<span class="hl">${r.fold?(spk?'Junked':'Folded'):r.total==null?'':spk?`${r.hand?r.hand+', ':'Total '}${sgn(r.total)}`:`${sgn(r.total)}, ${r.off?`Off by ${r.off}`:'On Target'}`}</span><span class="ho nhc">${r.cards.map(c=>shCard(c)).join('')}</span></li>`).join('')}</ul></div>`).join('');
  const cr=g.credits?`<p class="muted small">After this game: ${g.credits.map((c,i)=>`${esc(P(i).name)} ${fmt(c)} cr`).join(', ')}</p>`:'';
  return `<details class="gcard shcol-${n.settings.colours==='green'?'green':'gold'}"><summary><b>Game ${g.no}</b><span>Won by ${w||'nobody'} · Pot ${fmt(g.pot)} cr${lion?'':` · ${plural(g.rounds,'deal')}`}</span></summary>${deals}${cr}</details>`}).join('');
}

/* ---------- taps ---------- */
function shiftNetHandle(a,el){
 const on=(id,s)=>{const v=el.dataset.v;if(a.endsWith('-step'))stepShift(s,el.dataset.k,+el.dataset.d);else {s[el.dataset.k]=v==='true'?true:v==='false'?false:v;if(s.rules&&s.startCredits<KE.stake(s))s.startCredits=s.buyIn*2}return s};
 switch(a){
 case 'ho-step':case 'ho-set':touch(draft.variant);on(draft.variant,draft.on[draft.variant]);return true;
 case 'lb-step':case 'lb-set':call('lobby.settings',{settings:on(roomGame(),clone(net.view.session.settings))});return false;
 case 'set-open':draft.open=!draft.open;return true;
 case 'st-game':net.stGame=el.dataset.g;return true;
 case 'rl-table-go':dispatch({type:'GO',seat:st.game.dealer});return false;
 }
 return null;
}
