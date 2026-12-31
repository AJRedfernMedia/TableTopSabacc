/* Red Lion Shift rule checks. Run: node tests/redlion_rules.js (ends with ERRORS []) */
const L=require('../src/redlion.js'),S=require('../src/shift.js'),R=L.reduce,bad=[];
const ok=(n,c)=>{console.log(c?'PASS':'FAIL',n);if(!c)bad.push(n)};
const act=(s,...l)=>l.reduce((x,a)=>{const n=R(x,a);if(n===x)throw Error('refused '+JSON.stringify(a)+' in '+x.game.phase);return n},s);
const no=(s,a)=>R(s,a)===s;
const start=(o={},n=2)=>act(R(null,{type:'START',players:Array.from({length:n},(_,i)=>({name:'P'+i,colour:'#fff'})),settings:{...L.DEFAULTS,betting:false,...o}}),{type:'FLIP',result:0},{type:'COIN_OK'});
const each=(s,type)=>s.game.order.reduce((x,seat)=>act(x,{type,seat}),s);
const roll=(s,v=5,suit='c')=>each(act(s,{type:'DEALT'},{type:'DICE',v,suit}),'AIMED');
const mv=(seat,m)=>({type:'MOVE',seat,m}),spike=(a,b)=>({type:'SPIKE',a,b});
const round=(s,...m)=>s.game.order.reduce((x,seat,k)=>act(x,mv(seat,m[k])),s);   // moves in turn order: seat 1, then the dealer (0)
/* a whole game up to the reveal; m[seat] = moves */
const play=(m,v,suit)=>{let s=roll(start(),v,suit);for(let d=0;d<3;d++){s=act(s,mv(1,m[1][d]),mv(0,m[0][d]));if(d<2)s=act(s,spike(1,2),{type:'GO',seat:0})}return s};
const hand=(seat,...v)=>[...v.map(x=>({type:'CARD',seat,v:parseInt(x),s:x?x.slice(-1):null})),{type:'LOCK',seat}];
const won=s=>s.game.results.rows.find(r=>r.win).i;
const ST=['stay','stay','stay'];
let s=start();
ok('two cards each, buy-in in the pot',s.game.ps.every(q=>q.keep===2)&&s.game.pot===200&&s.players[0].credits===900);
ok('player after the dealer goes first',s.game.order.join()==='1,0');
ok('dice wait for the deal',no(s,{type:'DICE',v:5,suit:'c'}));
const before=act(s,{type:'DEALT'});s=roll(s,-5,'t');
ok('target set, then draw 1',s.game.target.v===-5&&s.game.phase==='draw'&&s.game.draw===1);
ok('undo refuses the Shift dice',L.undoesRoll(before,act(before,{type:'DICE',v:0,suit:'s'})));
ok('only the player whose turn it is moves',no(s,mv(0,'add'))&&no(s,mv(1,'fold')));
ok('no Spike dice before everyone has drawn',no(s,spike(2,2)));
s=round(s,'add','swap');ok('add gives a card, swap does not',s.game.ps[1].keep===3&&s.game.ps[0].keep===2&&s.game.phase==='spike');
let t=act(s,spike(3,4));ok('no match: hands stay',!L.matched(t.game)&&t.game.ps[1].keep===3);
ok('undo refuses the Spike dice',L.undoesRoll(s,t)&&no(t,spike(1,1)));
t=act(s,spike(4,4));ok('match: same number of new cards',L.matched(t.game)&&t.game.ps[1].keep===3&&t.game.ps[0].keep===2);
t=act(t,{type:'GO',seat:0});ok('waits for both players',t.game.phase==='spike');t=act(t,{type:'GO',seat:1});
ok('draw 2, same target',t.game.phase==='draw'&&t.game.draw===2&&t.game.target.v===-5&&!t.game.spike);
t=act(round(t,'add','stay'),spike(6,1),{type:'GO',seat:0});ok('draw 3',t.game.draw===3);
t=round(t,'add','add');ok('no Spike dice after the last draw, five cards at most',t.game.phase==='reveal'&&t.game.rolls.length===2&&t.game.ps[1].keep===5&&t.game.ps[0].keep===3);
ok('every card is needed',no(t,{type:'LOCK',seat:0}));
s=play([ST,ST],5,'c');
t=act(s,...hand(0,'7s','-2t'),...hand(1,'3s','1s'));ok('closest to the target wins the pot, not closest to 0',won(t)===0&&t.game.results.how==='close'&&t.players[0].credits===1100&&t.players[1].credits===900&&t.game.over);
t=act(s,...hand(0,'4s','2t'),...hand(1,'3c','1t'));ok('tie either side: most of the target shape',won(t)===1&&t.game.results.how==='suits');
t=act(s,...hand(0,0,'6t'),...hand(1,'3s','1t'));ok('a zero counts as the shape',won(t)===0&&t.game.results.how==='suits');
t=act(play([['stay','stay','add'],ST],5,'c'),...hand(0,'1s','2s','2t'),...hand(1,'9t','-4t'));ok('then the most cards',won(t)===0&&t.game.results.how==='cards');
t=act(s,...hand(0,'3s','2t'),...hand(1,'9s','-4t'));ok('then the higher card',won(t)===1&&t.game.results.how==='high');
t=act(s,...hand(0,'-9s','10t'),...hand(1,'10s','-1t'));ok('level on the best card: the next one decides, and -9 beats 1',won(t)===0&&t.game.results.how==='high');
t=act(play([ST,ST],0,'c'),...hand(0,'-6s','6t'),...hand(1,'6s','-6t'));ok('then a card draw',t.game.phase==='tie'&&no(act(t,{type:'HIGH',seat:0}),{type:'HIGH',seat:1}));
t=act(t,{type:'HIGH',seat:1});ok('card draw winner takes the pot',won(t)===1&&t.players[1].credits===1100);
t=act(t,{type:'NEXT'},{type:'NEW_GAME'});ok('next game: dealer moves on with no spin',t.game.no===2&&t.game.phase==='deal'&&t.game.dealer===1&&t.game.order.join()==='0,1');
t=R(t,{type:'END_NIGHT'});ok('stopping early returns the buy-ins',t.screen==='final'&&t.players.reduce((a,p)=>a+p.credits,0)===2000);
ok('each card once',(()=>{const x=act(s,{type:'CARD',seat:0,v:4,s:'c'});return no(x,{type:'CARD',seat:0,v:4,s:'c'})&&no(x,{type:'CARD',seat:0,v:3})})());
// random nights for 2 to 6 players: they finish, and the credits always add up
const U=n=>25*(1+Math.floor(n));
function bet(x,rnd){const g=x.game,seat=L.actor(g),c=L.raiseCap(x);if(!rnd(6))return {type:'FOLD',seat};if(c&&!rnd(3))return {type:'RAISE',seat,n:U(rnd(c/25))};return {type:'STAY',seat,n:g.bet==null?U(rnd(L.betCap(x)/25)):undefined}}
/* betting: three players, seat 1 first and the dealer (0) last */
{const F=seat=>({type:'FOLD',seat}),B=(seat,n)=>({type:'STAY',seat,n}),UP=(seat,n)=>({type:'RAISE',seat,n}),d1=(o={},n=3)=>{const x=roll(start({betting:true,...o},n));return round(x,...x.game.order.map(()=>'stay'))};
 let b=d1();ok('Betting On: a bet comes before the Spike dice',b.game.phase==='bet'&&L.actor(b.game)===1&&no(b,spike(1,2)));
 ok('bets are 25 to half the buy-in, in 25s',no(b,B(1,0))&&no(b,B(1,30))&&no(b,B(1,75))&&no(b,B(1))&&!no(b,B(1,50))&&no(b,B(2,25)));
 ok('half of an odd buy-in rounds down to a 25',L.betMax({settings:{buyIn:125}})===50&&L.betMax({settings:{buyIn:25}})===25);
 let m=act(b,B(1,50),B(2),B(0));ok('everyone matches: straight into the pot, then the dice',m.game.phase==='spike'&&m.game.pot===450&&m.players.every(p=>p.credits===850));
 ok('no raise with Match or Fold',no(act(b,B(1,25)),UP(2,25)));
 let f=act(b,B(1,25),F(2),B(0));ok('a folded player is out of the game',f.game.phase==='spike'&&f.game.pot===350&&L.live(f.game).join()==='1,0');
 f=act(f,spike(4,4));ok('a match only needs the players still in',no(f,{type:'GO',seat:2}));f=act(f,{type:'GO',seat:1},{type:'GO',seat:0});
 ok('draws skip a folded player',(()=>{const x=act(f,mv(1,'add'));return L.actor(x.game)===0&&no(x,mv(2,'add'))})());
 f=act(f,mv(1,'stay'),mv(0,'stay'));ok('a second bet after Draw 2',f.game.phase==='bet'&&f.game.bet==null&&L.actor(f.game)===1);
 let g3=act(f,B(1,25),B(0),spike(1,2),{type:'GO',seat:0},mv(1,'stay'),mv(0,'stay'));ok('no bet after Draw 3',g3.game.phase==='reveal'&&no(g3,{type:'LOCK',seat:2}));
 g3=act(g3,...hand(1,'3s','2t'),...hand(0,'9s','8s'));ok('the folded player is shown as folded, with no total',won(g3)===1&&g3.game.results.rows.find(r=>r.i===2).fold&&g3.game.results.rows.find(r=>r.i===2).total===null&&g3.players[1].credits===1250);
 let l=act(f,F(1));ok('last player in wins the pot at once',l.game.phase==='result'&&won(l)===0&&l.game.results.how==='fold'&&l.players[0].credits===900-25+350&&l.game.results.rows.every(r=>r.total===null));
 let fd=act(b,B(1,25),B(2),F(0));ok('a dealer who folded still rolls and moves on',act(fd,spike(1,2),{type:'GO',seat:0}).game.draw===2&&act(fd,spike(3,3)).game.phase==='spike');
 let r=act(d1({raise:true}),B(1,25));ok('One Raise: up to half the buy-in in total',L.raiseCap(r)===25&&no(r,UP(2,50)));
 r=act(r,UP(2,25));ok('only one raise',no(r,UP(0,25))&&L.raiseCap(r)===0);r=act(r,B(0),B(1));ok('everyone answers the raise',r.game.phase==='spike'&&r.game.pot===450);
 let p=d1({startCredits:125});ok('capped by the poorest player',L.betCap(p)===25&&no(p,B(1,50)));
 let q=d1({startCredits:110});ok('no bet when someone has under 25',q.game.phase==='spike'&&q.game.noBet);
 let e=R(act(b,B(1,50),F(2)),{type:'END_NIGHT'});ok('stopping early returns buy-ins and bets',e.players.every(x=>x.credits===1000));
 ok('Betting Off, and games saved before v0.4.14: no bets',round(roll(start()),'stay','stay').game.phase==='spike'&&round(roll(start({betting:undefined})),'stay','stay').game.phase==='spike');}
let games=0,match=0,spikes=0;const rnd=m=>Math.floor(Math.random()*m);
for(let k=0;k<200;k++){const n=2+k%5;let x=start({startCredits:300,betting:k%4>0,raise:k%4>1},n),steps=0;
 while(steps++<4000){const g=x.game,ph=g.phase,i=L.live(g).find(i=>!g.ps[i].ready);let a;
  if(ph==='over'){games++;if(x.players.filter(p=>p.credits>=100).length<2||x.game.no>=8)break;a={type:'NEW_GAME'}}
  else a=ph==='deal'?{type:'DEALT'}:ph==='roll'?L.withRandom(x,{type:'DICE'},rnd):ph==='aim'?{type:'AIMED',seat:i}:ph==='draw'?mv(L.actor(g),L.MOVES[rnd(3)]):ph==='bet'?bet(x,rnd):ph==='spike'?(g.spike?{type:'GO',seat:i}:L.withRandom(x,{type:'SPIKE'},rnd)):ph==='tie'?{type:'HIGH',seat:g.tied[0]}:ph==='result'?{type:'NEXT'}:g.ps[i].cards.length<g.ps[i].keep?{type:'CARD',seat:i,v:rnd(21)-10,s:S.SUITS[rnd(3)]}:{type:'LOCK',seat:i};
  const y=R(x,a);if(y===x&&a.type!=='CARD'){bad.push('stuck '+ph);break}
  if(a.type==='SPIKE'){spikes++;if(L.matched(y.game))match++}
  x=y;const sum=x.players.reduce((q,p)=>q+p.credits,0)+(x.game.over?0:x.game.pot);if(sum!==300*n){bad.push('credits '+sum);break}}
 if(x.game.phase!=='over')bad.push('did not finish')}
ok(`${games} random games finish with credits intact`,!bad.length);ok(`Spike dice match about 1 in 6 (${(match/spikes).toFixed(3)})`,Math.abs(match/spikes-1/6)<.05);
console.log('ERRORS',JSON.stringify(bad));
