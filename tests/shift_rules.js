/* Coruscant Shift rule checks. Run: node tests/shift_rules.js (ends with ERRORS []) */
const S=require('../src/shift.js'),R=S.reduce,bad=[];
const ok=(n,c)=>{console.log(c?'PASS':'FAIL',n);if(!c)bad.push(n)};
const start=(o={},n=2)=>{let s=R(null,{type:'START',players:Array.from({length:n},(_,i)=>({name:'P'+i,colour:'#fff'})),settings:{...S.DEFAULTS,...o}});
 s=R(s,{type:'FLIP',result:0});return R(s,{type:'COIN_OK'})};
const roll=(s,v=5,suit='c')=>R(R(s,{type:'DEALT'}),{type:'DICE',v,suit});
const act=(s,...l)=>l.reduce((x,a)=>{const n=R(x,a);if(n===x)throw Error('refused '+JSON.stringify(a)+' in '+x.game.phase);return n},s);
const keep=(seat,n)=>({type:'KEEP',seat,n}),stay=(seat,n)=>({type:'STAY',seat,n}),fold=seat=>({type:'FOLD',seat}),drawn=seat=>({type:'DRAWN',seat}),add=(seat,n)=>({type:'ADD',seat,n});
/* cards as '5c', '-2t' or 0; a plain number takes the next free shape */
const hand=(seat,...v)=>{const had=[];return [...v.map(x=>{const n=parseInt(x),s=n?(typeof x==='string'?x.slice(-1):['s','t','c'].find(k=>!had.includes(n+k))):null;had.push(n+s);return {type:'CARD',seat,v:n,s}}),{type:'LOCK',seat}]};
const no=(s,a)=>R(s,a)===s;
// ---- Halcyon (betting on)
let s=start();
ok('1 chip each to play',s.game.chipsIn===2&&s.game.ps.every(p=>p.chips===9)&&s.game.pot===700);
ok('player after the dealer goes first',s.game.dealer===0&&s.game.order.join()==='1,0');
ok('dice wait for the deal',no(s,{type:'DICE',v:5,suit:'c'}));
s=roll(s);ok('target set',s.game.target.v===5&&s.game.phase==='select');
ok('undo refuses the dice',S.undoesRoll(R(start(),{type:'DEALT'}),s)&&!S.undoesRoll(s,R(s,keep(0,2))));
ok('0 to 5 kept only',no(s,keep(0,6))&&no(s,keep(0,-1))&&no(s,keep(0,1.5)));
s=act(s,keep(0,2));ok('can change before both lock',!R(s,{type:'CHANGE',seat:0}).game.ps[0].ready);
s=act(s,keep(1,3));ok('first bet',s.game.phase==='bet1'&&S.actor(s.game)===1);
ok('bets are 1 to 3 and in turn',no(s,stay(1,0))&&no(s,stay(1,4))&&no(s,stay(0,1))&&no(s,fold(0)));
s=act(s,stay(1,2),stay(0));ok('second player matches',s.game.chipsIn===6&&s.game.ps.every(p=>p.chips===7)&&s.game.phase==='shift');
s=act(s,drawn(0),drawn(1));ok('Halcyon: improve before the second bet',s.game.phase==='improve');
ok('cannot add more than drawn',no(s,add(0,4))&&no(s,add(1,3)));
s=act(s,add(0,1),add(1,0));ok('second bet after improve',s.game.phase==='bet2');
s=act(s,stay(1,1),stay(0));ok('reveal',s.game.phase==='reveal'&&s.game.chipsIn===8);
ok('cannot lock without every card',no(s,{type:'LOCK',seat:0}));
let t=act(s,...hand(0,7,-2,0),...hand(1,10,-3,-1));
ok('closest to the target wins the chips',t.game.results.how==='close'&&t.game.ps[0].chips===14&&t.game.ps[1].chips===6&&t.game.results.rows.find(r=>r.i===1).off===1);
t=act(t,{type:'NEXT'});ok('dealer moves on, 1 chip again',t.game.dealer===1&&t.game.round===2&&t.game.ps[0].chips===13&&t.game.chipsIn===2);
let u;
u=act(s,...hand(0,'4s',0,0),...hand(1,'6c','1c','-1c'));ok('equal distance either side: most of the suit wins',u.game.results.how==='suits'&&u.game.results.rows.find(r=>r.win).i===1&&u.game.results.rows.find(r=>r.win).suits===3);
ok('zeros count as the suit',u.game.results.rows.find(r=>r.i===0).suits===2);
u=act(s,...hand(0,'4s',0,0),...hand(1,'6c','1c','-1t'));ok('then a card draw',u.game.phase==='draw'&&u.game.tied.length===2);
u=act(u,{type:'HIGH',seat:0});ok('card draw winner',u.game.results.how==='draw'&&u.game.ps[0].chips===14);
ok('each card once, and it needs a shape',(()=>{const x=act(s,{type:'CARD',seat:0,v:4,s:'c'});return no(x,{type:'CARD',seat:0,v:4,s:'c'})&&no(x,{type:'CARD',seat:0,v:4})&&!no(x,{type:'CARD',seat:0,v:-4,s:'c'})})());
ok('a v0.4.0 reveal with no shapes is entered again',(()=>{const x=JSON.parse(JSON.stringify(s));x.game.phase='suits';x.game.ps[0].cards=[1,2];const y=S.upgrade(x);return y.game.phase==='reveal'&&!y.game.ps[0].cards.length})());
ok('two zeros at most',(()=>{let x=s;x=act(x,{type:'CARD',seat:0,v:0},{type:'CARD',seat:0,v:0});return no(x,{type:'CARD',seat:0,v:0})})());
// folding
t=act(roll(start()),keep(0,1),keep(1,1),fold(1));ok('last player in wins without a reveal',t.game.phase==='result'&&t.game.results.how==='fold'&&t.game.ps[0].chips===11&&t.game.ps[1].chips===9);
// keeping all five skips the shift
t=act(roll(start()),keep(0,5),keep(1,5),stay(1,1),stay(0));ok('all five kept: straight to the second bet',t.game.phase==='bet2');
t=act(roll(start()),keep(0,0),keep(1,5),stay(1,1),stay(0),drawn(0));ok('at least one card at the reveal',no(t,add(0,0))&&t.game.ps[1].ready&&R(t,add(0,1)).game.phase==='bet2');
// bets never beat the poorest player
t=roll(start({chips:3}));t=act(t,keep(0,5),keep(1,5));ok('bet capped by chips left',S.betCap(t.game)===2&&no(t,stay(1,3)));
t=act(t,stay(1,2),stay(0));ok('no chips left: stay in for nothing',S.betCap(t.game)===0&&no(t,stay(1,1)));t=act(t,stay(1,0),stay(0));
t=act(t,...hand(0,1,1,1,2,0),...hand(1,9,9,9,8,8));ok('out of chips ends the game early',t.game.over&&t.game.winners.join()==='0'&&t.players[0].credits===1400&&t.players[1].credits===700);
// ---- One raise per betting step (the admin portal's setting)
const up=(seat,n)=>({type:'RAISE',seat,n});
t=act(roll(start({},3)),keep(0,3),keep(1,3),keep(2,3),stay(1,1));ok('no raising unless the setting is on',no(t,up(2,1)));
t=act(roll(start({raise:true},3)),keep(0,3),keep(1,3),keep(2,3));ok('the first bet is not a raise',no(t,up(1,1)));
t=act(t,stay(1,1));ok('a bet of 1 can go up by 1 or 2, never past 3 in total',S.raiseCap(t)===2&&no(t,up(2,0))&&no(t,up(2,3)));
{const b=act(roll(start({raise:true},3)),keep(0,3),keep(1,3),keep(2,3));const two=act(b,stay(1,2)),three=act(b,stay(1,3));ok('a bet of 2 can only go up by 1',S.raiseCap(two)===1&&no(two,up(2,2))&&act(two,up(2,1)).game.bet===3);ok('a bet of 3 cannot be raised',S.raiseCap(three)===0&&no(three,up(2,1)))}
t=act(t,up(2,2));ok('raise takes the match and the extra',t.game.bet===3&&t.game.ps[2].chips===6&&S.actor(t.game)===0);
ok('one raise only',no(t,up(0,1)));t=act(t,stay(0));ok('the first bettor answers the raise',t.game.phase==='bet1'&&S.actor(t.game)===1&&S.owed(t.game,1)===2);
let f2=act(t,fold(1));ok('folding to a raise loses the first bet',f2.game.phase==='shift'&&f2.game.ps[1].chips===8);
t=act(t,stay(1));ok('everyone matches, then on to the Shift',t.game.phase==='shift'&&t.game.chipsIn===12&&t.game.ps.every(q=>q.chips===6));
t=roll(start({raise:true,chips:4},3));t.game.ps[0].chips=2;t=act(t,keep(0,3),keep(1,3),keep(2,3),stay(1,1));ok('a raise never beats the poorest player',S.raiseCap(t)===1&&no(t,up(2,2)));
t=act(roll(start({raise:true})),keep(0,3),keep(1,3),stay(1,1),up(0,1),fold(1));ok('two players: folding to a raise ends the deal',t.game.phase==='result'&&t.game.ps[0].won===1);
// ---- Printed (betting off)
s=roll(start({betting:false}),0,'t');ok('printed: no chips',s.game.chipsIn===0);
s=act(s,keep(0,2),keep(1,2),stay(1),stay(0),drawn(0),drawn(1));ok('printed: second choice before improve',s.game.phase==='bet2');
s=act(s,stay(1),stay(0));ok('printed: improve last',s.game.phase==='improve');s=act(s,add(0,0),add(1,1));
s=act(s,...hand(0,5,-5),...hand(1,2,3,-4));ok('printed: win counts',s.game.ps[0].won===1&&s.game.results.took===null&&!s.game.over);
// whole games: 2 deals each = 4 deals, all credits accounted for; random play for 2 to 6 players
let games=0;for(let k=0;k<400;k++){const n=2+k%5,on=k%2===0;let x=start({betting:on,raise:k%4===0,deals:1+k%3},n),steps=0;const rnd=m=>Math.floor(Math.random()*m);
 while(x.game.phase!=='over'&&steps++<3000){const g=x.game,ph=g.phase,L=S.live(g);let a;
  if(ph==='deal')a={type:'DEALT'};else if(ph==='roll')a=S.withRandom(x,{type:'DICE'},rnd);else if(ph==='result')a={type:'NEXT'};else if(ph==='draw')a={type:'HIGH',seat:g.tied[0]};
  else if(ph==='bet1'||ph==='bet2'){const i=S.actor(g);a=S.raiseCap(x)&&!rnd(2)?{type:'RAISE',seat:i,n:1+rnd(S.raiseCap(x))}:rnd(6)?stay(i,g.bet==null?Math.min(S.betCap(g),1+rnd(3)):undefined):fold(i)}
  else{const i=L.find(i=>!g.ps[i].ready),q=g.ps[i];
   a=ph==='select'?keep(i,rnd(6)):ph==='shift'?drawn(i):ph==='improve'?add(i,q.keep?rnd(S.drawn(q)+1):1):q.cards.length<S.held(q)?{type:'CARD',seat:i,v:rnd(21)-10,s:S.SUITS[rnd(3)]}:{type:'LOCK',seat:i}}
  x=R(x,a);
  if((x.game.bet||0)>3||x.game.ps.some(q=>(q.put||0)>3)){bad.push('more than 3 chips in one step');break}
  if(on&&x.game.chipsIn+x.game.ps.reduce((m,p)=>m+p.chips,0)!==n*10){bad.push('chips lost');break}}
 if(x.game.phase!=='over')bad.push('stuck '+x.game.phase);else{games++;const c=x.players.reduce((m,p)=>m+p.credits,0);if(c>n*1050||c<n*1050-n)bad.push('credits '+c);if(!on&&x.game.round!==x.game.deals)bad.push('deals')}}
ok('400 random games finish with every chip and credit accounted for',games===400);
let e=R(start(),{type:'END_NIGHT'});ok('stopping early returns the buy-ins',e.screen==='final'&&e.players.every(p=>p.credits===1050));
console.log('ERRORS',JSON.stringify(bad));process.exit(bad.length?1:0);
