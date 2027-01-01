/* ---------- MOTION: the animations (v0.4.28) ----------
   render() replaces the whole screen on every change, so an animation can't live on an element. Each one is a track: a way to
   find its element, its steps and the time it started. After every render a track finds the new element and carries on from
   where it was, so nothing replays and nothing is cut off. Things that fly (dice, coins, sparks) sit in their own layer above #app.
   Animations start from an event (a roll, a bet, a result), once, and never hold up a tap: a tap on that seat's half ends them.
   With Reduce Motion on, each one is a short fade. */
const MOTION={roll:890,        /* how long a pair of dice takes to land */
 logoFirst:30000,logoEvery:60000,   /* the Home Screen cards shuffle after this long, then this often, while nobody touches the screen */
 slow:1};
const Motion=(()=>{
 const OUT='cubic-bezier(.2,.8,.2,1)',BACK='cubic-bezier(.3,1.5,.5,1)',IO='cubic-bezier(.45,.05,.4,1)';
 const now=()=>performance.now(),app=()=>document.getElementById('app'),one=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
 const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
 let T=[],Q=[],layer=null,raf=0,logoT=0;
 const S=(seat,sel='')=>`#app section[data-seat="${seat}"] ${sel}`;
 const F=(seat,sel,i=0)=>()=>{const l=all(S(seat,sel));return l[i<0?l.length+i:i]||null};
 const seats=()=>all('#app section[data-seat]').map(s=>+s.dataset.seat);
 /* the Table Screen draws everything twice, once for each side of the table */
 const sides=seat=>one(S(seat,'.tside'))?['.tside.top ','.tside.bot ']:[''];
 const bigTable=()=>layout==='table'&&!!one('#app.two');

 /* ---- tracks ---- */
 const end=x=>{if(x.dead)return;x.dead=true;clearTimeout(x.t);if(x.an)try{x.an.cancel()}catch(e){}if(x.el&&x.off)x.off(x.el);if(x.own)x.own.remove()};
 const sweep=()=>{T=T.filter(x=>!x.dead)};
 const at=(x,t)=>Math.max(0,Math.min(1,(t-x.t0-x.delay)/x.ms));
 function attach(x){
  if(x.guard&&!x.guard())return end(x);
  const el=x.find();if(el===x.el)return;x.el=el;x.an=null;if(!el)return;
  if(x.on)x.on(el);
  if(x.tick)x.tick(el,at(x,now()));
  if(x.kf){x.an=el.animate(x.kf,{duration:x.ms,delay:x.delay,easing:x.easing,fill:'both'});x.an.currentTime=now()-x.t0}
 }
 function track(seat,find,kf,ms,o={}){
  const k=MOTION.slow,x=Object.assign({seat,find:typeof find==='function'?find:()=>find,kf,easing:OUT},o,{ms:ms*k,delay:(o.delay||0)*k,t0:now()});
  x.t=setTimeout(()=>{end(x);sweep()},x.delay+x.ms+(o.hold||0)*k);T.push(x);attach(x);
  if(x.tick&&!raf)raf=requestAnimationFrame(frame);return x;
 }
 function frame(){raf=0;let on=false;const t=now();T.forEach(x=>{if(x.dead||!x.tick)return;on=true;if(x.el)x.tick(x.el,at(x,t))});if(on)raf=requestAnimationFrame(frame)}
 const stop=f=>{T.forEach(x=>{if(!f||f(x))end(x)});sweep()};
 const fade=(seat,find,ms=200,delay=0)=>track(seat,find,[{opacity:0},{opacity:1}],ms,{delay,easing:'linear'});
 const bump=(seat,find,s,delay=0)=>track(seat,find,[{scale:1},{scale:s},{scale:1}],260,{delay});
 /* a number that runs from one value to another, then goes back to being plain text */
 const unit=el=>/ cr$/.test(el.dataset.v)?' cr':'';
 const count=(seat,find,a,b,ms,delay=0,f=fmt)=>track(seat,find,null,ms,{delay,on:el=>{if(el.dataset.v==null)el.dataset.v=el.textContent;el.textContent=f(a)+unit(el)},
  tick:(el,p)=>{const e=1-(1-p)**3;el.textContent=p>=1?el.dataset.v:f(Math.round((a+(b-a)*e)/5)*5)+unit(el)},off:el=>{el.textContent=el.dataset.v}});

 /* ---- the layer above the screen ---- */
 const upside=el=>!!el.closest('.half.top,.tside.top,.flip');
 function pos(el){
  if(!el)return null;const r=el.getBoundingClientRect();if(!r.width||r.right<0||r.bottom<0||r.left>innerWidth||r.top>innerHeight)return null;
  const z=app().style.transform?new DOMMatrix(getComputedStyle(app()).transform).a:1;
  return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width/z,h:r.height/z,z,rot:upside(el)?180:0};
 }
 /* something else is open on top (a menu, the Your Turn screen), so leave that half alone */
 const covered=el=>{const s=el&&el.closest('section'),o=s&&[...s.querySelectorAll('.ov,.yt')];return !!o&&o.some(x=>!x.contains(el))};
 function add(p,cls,css,html=''){
  if(!layer){layer=document.createElement('div');layer.id='motion';layer.setAttribute('aria-hidden','true');document.body.append(layer)}
  const w=document.createElement('div');w.className='mw';w.style.cssText=`left:${p.x}px;top:${p.y}px;transform:rotate(${p.rot}deg) scale(${p.z})`;
  w.innerHTML=`<div class="${cls}" style="${css}">${html}</div>`;layer.append(w);return w;
 }
 const loose=(seat,p,cls,css,kf,ms,o={},html)=>{const w=add(p,cls,css,html);return track(seat,w.firstChild,kf,ms,Object.assign({own:w},o))};
 /* from a to b in a small arc, up being up for whoever sits on that side */
 function flight(a,b,{arc=30,grow=.4}={}){
  const turn=b.rot?-1:1,X=(b.x-a.x)*turn/b.z,Y=(b.y-a.y)*turn/b.z;
  return Array.from({length:11},(_,i)=>{const t=i/10,h=Math.sin(Math.PI*t);return {transform:`translate(${X*t-X}px,${Y*t-Y-h*arc}px) scale(${1+grow*h})`}});
 }
 const coin=(seat,a,b,ms,o={})=>{const f=flight(a,b,o);f[0].opacity=0;f[1].opacity=1;return loose(seat,b,'coin1','',f,ms,{delay:o.delay||0,easing:IO})};

 /* ---- 1. dice that land ----
    Each die is a solid cube. It rolls edge over edge along its path (L, R, U or D, a quarter turn each) and topples flat on its
    result, which is only put on the cube at the start of the last quarter turn, while that side is out of sight. */
 const PAIR=[{path:[...'RRURR'],yaw:-34,hop:46},{path:[...'LLULL'],yaw:38,hop:46,delay:110}];
 const ROW=[{path:[...'RRRRR'],yaw:-20,hop:26},{path:[...'LLLL'],yaw:24,hop:26,delay:110}];
 const DICE=':is(.bigdice.rolling .dd,.spk.rolling .die,.die.tumble)';
 const facesOf=el=>el.matches('.dd.g')?['0','+5','−5','+10','−10']:el.matches('.dd.s')?['c','t','s'].map(suitSvg):[1,2,3,4,5,6].map(n=>icon('v-'+n,'vi'));
 function cube(seat,find,{path,yaw,hop,delay=0}){
  const el=find(),c=pos(el);if(!c||covered(el))return;
  const s=el.offsetWidth,real=el.innerHTML,cs=getComputedStyle(el),N=path.length,V={R:[1,0],L:[-1,0],U:[0,-1],D:[0,1]};c.z*=c.w/s;
  const svg=el.querySelector('svg'),sw=svg?getComputedStyle(svg):null;
  const face=`position:absolute;left:${-s/2}px;top:${-s/2}px;width:${s}px;height:${s}px;box-sizing:border-box;display:grid;place-items:center;backface-visibility:hidden;-webkit-backface-visibility:hidden;background:${cs.background};border:${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor};color:${cs.color};font:${cs.font};border-radius:${cs.borderTopLeftRadius};box-shadow:${cs.boxShadow};padding:${cs.padding}`.replace(/"/g,"'");
  const g=8,k=s-g,core=`position:absolute;left:${-k/2}px;top:${-k/2}px;width:${k}px;height:${k}px;backface-visibility:hidden;-webkit-backface-visibility:hidden;background:${el.matches('.g')?'#b98330':el.matches('.s')?'#8f9da4':'#c9bea3'}`;
  const turn=['','rotateY(90deg)','rotateY(180deg)','rotateY(-90deg)','rotateX(90deg)','rotateX(-90deg)'],nor=[[0,0,1],[1,0,0],[0,0,-1],[-1,0,0],[0,-1,0],[0,1,0]];
  const norm=h=>{const d=document.createElement('i');d.innerHTML=h;return d.innerHTML},pool=facesOf(el).filter(f=>norm(f)!==real),spare=pool.slice();
  while(pool.length<6)pool.push(spare[rnd(spare.length)]);pool.sort(()=>Math.random()-.5);
  const w=add(c,'cubew',`perspective:${s*7}px`,`<div class="shw" style="left:${-s*.75}px;top:${-s*.75}px;width:${s*1.5}px;height:${s*1.5}px"></div><div class="cube">${turn.map(t=>`<div style="${core};transform:${t} translateZ(${k/2}px)"></div>`).join('')}${turn.map((t,i)=>`<div class="fc" style="${face};transform:${t} translateZ(${s/2}px)"><span>${pool[i]}</span><i class="sh" style="inset:-${cs.borderTopWidth};border-radius:${cs.borderTopLeftRadius}"></i></div>`).join('')}</div>`);
  if(sw)w.style.setProperty('--sv',sw.width),w.style.setProperty('--sf',el.matches('.dd')?'#17130c':'currentColor');
  /* each quarter turn takes a little longer than the last; the final one hangs on its edge and then drops */
  const dur=path.map((_,i)=>80+130*(i/(N-1))**1.6),land=dur.reduce((a,b)=>a+b),total=land+110,K=[],L=nor.map(()=>[]),H=[];
  const ax=(d,deg)=>{const [x,y]=V[d];return new DOMMatrix().rotateAxisAngle(-y,x,0,deg)};
  const rest=[];let m=new DOMMatrix();for(let i=N-1;i>=0;i--){rest[i]=m;m=ax(path[i],-90).multiply(m)}
  const left=path.map((_,i)=>path.slice(i+1).reduce((p,d)=>[p[0]+V[d][0]*s,p[1]+V[d][1]*s],[0,0])),n=Math.round(total/16);
  for(let q=0;q<=n;q++){
   const t=q/n*total;let i=0,u=t;while(i<N-1&&u>dur[i])u-=dur[i++];u=Math.min(1,u/dur[i]);
   const e=2*u-1,p=1+i/(N-1)*.9,v=(1+Math.sign(e)*Math.abs(e)**p)/2,A=v*Math.PI/2,[dx,dy]=V[path[i]],R=s/Math.SQRT2;
   let along=s/2-R*Math.cos(A+Math.PI/4),h=R*Math.sin(A+Math.PI/4)-s/2,deg=(v-1)*90;
   if(t>land){const b=Math.sin((t-land)/110*Math.PI)*5;deg=b;h=s/2*Math.sin(b*Math.PI/180);along=s}
   const f=t/land;h+=f<.42?hop*Math.cos(f/.42*Math.PI/2):f<.68?hop*.22*Math.sin((f-.42)/.26*Math.PI):0;
   const z=Math.max(0,1-f),x=-left[i][0]-dx*(s-along),y=-left[i][1]-dy*(s-along),tilt=26*Math.min(1,z*4);
   const O=new DOMMatrix().rotate(0,0,yaw*z).multiply(ax(path[i],deg)).multiply(rest[i]);
   K.push({transform:new DOMMatrix().translate(x,y,0).rotateAxisAngle(1,0,0,tilt).translate(0,0,h-s/2).multiply(O).toString()});
   H.push({transform:`translate(${x+h*.35+3*z}px,${y+h*.55+5*z}px) scale(${1+h/s*.35})`,opacity:Math.max(.15,.75-h/s*.5)*Math.min(1,z*5)});
   nor.forEach((d,j)=>{const P=O.transformPoint(new DOMPoint(...d,0)),l=P.x*-.35+P.y*-.45+P.z*.82;L[j].push({opacity:z?Math.max(0,Math.min(.72,.62-.62*l))*Math.min(1,z*6):0})});
  }
  const o={easing:'linear',delay,hold:600,dice:true,guard:()=>w.isConnected&&!!find()},fs=[...w.querySelectorAll('.fc')];   /* tumble() takes them away once the real dice are drawn */
  fs.forEach((x,j)=>track(seat,x.querySelector('.sh'),L[j],total,o));track(seat,w.querySelector('.shw'),H,total,o);
  track(seat,w.querySelector('.cube'),K,total,Object.assign({own:w},o));
  track(seat,fs[0].querySelector('span'),null,1,{delay:delay+land-dur[N-1],guard:()=>w.isConnected,off:x=>{x.innerHTML=real}});
 }
 function roll({seat}){
  const l=all(S(seat,DICE));
  l.forEach((el,i)=>cube(seat,F(seat,DICE,i),(el.matches('.tumble')?ROW:PAIR)[i%2]));
 }
 /* the dice have landed and the real ones are on the screen */
 function landed({seat}){
  if(!one(S(seat,':is(.bigdice,.spk)')))return;
  /* 2. Sabacc Shift!: matching Spike dice knock together, a ring bursts out, then the words snap in */
  const hit=one(S(seat,'.spk.hit')),words=d=>[`${d}.grow>.say`,`${d}.tbig`],small=d=>[`${d}.grow>.muted`,`${d}.grow>.then`,`${d}:is(.tbc,.tcentre)>.muted`];
  sides(seat).forEach(d=>{
   if(!hit||calm()){[...words(d),...small(d)].forEach(s=>fade(seat,F(seat,s),180));return}
   const spk=F(seat,d+'.spk'),a=F(seat,d+'.spk .die',0),b=F(seat,d+'.spk .die',1);
   if(covered(spk()))return;
   const knock=k=>[{transform:'none'},{transform:`translateX(${-7*k}px) rotate(${-5*k}deg)`,offset:.35},{transform:`translateX(${6*k}px)`,offset:.6},{transform:'none'}];
   track(seat,a,knock(1),320);track(seat,b,knock(-1),320);
   track(seat,spk,null,180,{on:e=>e.classList.remove('hit'),off:e=>e.classList.add('hit')});
   const A=pos(a()),B=pos(b());if(A&&B){const w=Math.abs(B.x-A.x)/A.z+A.w+14,h=A.h+14,c=Object.assign({},A,{x:(A.x+B.x)/2});
    [180,290].forEach(t=>loose(seat,c,'ring',`width:${w}px;height:${h}px;margin:${-h/2}px 0 0 ${-w/2}px`,[{transform:'scale(1)',opacity:0},{transform:'scale(1)',opacity:.9,offset:.01},{transform:'scale(1.75,2)',opacity:0}],520,{delay:t}))}
   words(d).forEach(s=>track(seat,F(seat,s),[{transform:'scale(1.7)',opacity:0},{transform:'scale(1)',opacity:1}],280,{delay:180,easing:BACK}));
   small(d).forEach(s=>fade(seat,F(seat,s),220,380));
  });
 }

 /* ---- 3. chips fly to the pot ----
    The button that was tapped has gone by the time they leave, so they start from what that player is paying with and is still on the
    screen: their chip counter or their credits (data-chips, data-cr). That number drops as they leave and the pot goes up as they land.
    kind: chips or credits into the shared pot; none for a Kessel chip, which goes to the player's own places. */
 const LIFT=150,FLY=450;
 function pay({i,from,to,n,kind,had,has}){
  if(calm())return;
  const what=kind==='credits'?'cr':'chips',text=kind==='credits'?fmt:String,part=()=>`.mc.pot${kind==='chips'?'.sp':':not(.sp)'} b`;
  const go=(seat,sel,at)=>{
   const el=at(),b=pos(el);if(!b||covered(el))return;
   const src=sel&&(()=>one(`${sel} [data-${what}="${i}"]`)),s=src&&src(),a=pos(s)||pos(sel&&one(`${sel} .seatc[data-p="${i}"] .sct .av`)),late=a?LIFT:0;
   if(s&&a){track(seat,src,null,LIFT,{on:e=>{e.dataset.v=e.textContent;e.textContent=text(had)},off:e=>{e.textContent=e.dataset.v}});
    if(what==='chips'&&s.closest('.cs')){const pips=()=>{const e=src();return e&&e.closest('.tb').querySelector('.pips i')&&e.closest('.tb').querySelector('.pips')};   /* the row of chips above the number */
     track(seat,pips,null,LIFT,{on:e=>{if(!e.querySelector('.go'))e.insertAdjacentHTML('beforeend','<i class="go"></i>'.repeat(Math.max(0,had-has)))},off:e=>e.querySelectorAll('.go').forEach(x=>x.remove())})}
    bump(seat,src,1.25)}
   if(!kind){
    if(a)coin(seat,a,b,FLY,{arc:26,grow:.5,delay:late});
    if(el.matches('i'))track(seat,at,null,late+FLY,{on:e=>e.classList.add('e'),off:e=>e.classList.remove('e')});
    track(seat,()=>one(`${sel} .hd .tb [data-inpot] b`),null,late+FLY,{on:e=>{if(e.closest('.hd').querySelector(`[data-chips="${i}"]`)){e.dataset.v=e.textContent;e.textContent=String(from)}},off:e=>{if(e.dataset.v!=null)e.textContent=e.dataset.v}});   /* "in Pot" goes up when it lands */
    return bump(seat,at,el.matches('i')?1.6:1.15,late+FLY)}
   if(a)[0,70,140].slice(0,kind==='chips'?Math.min(n,3):3).forEach(d=>coin(seat,a,b,430,{delay:late+d}));
   count(seat,at,from,to,180,late+430,kind==='chips'?x=>String(Math.min(to,Math.max(from,x))):fmt);bump(seat,at,1.3,late+430)};
  /* Table Top: the chip flies on the half that paid, and the other half's copy of the pot changes with it */
  if(layout==='duo')return (i===LAYOUTS.duo[0].seat?['.flip',':not(.flip)']:[':not(.flip)','.flip']).forEach((r,k)=>
   go(i,k?null:S(i),kind?()=>one(`#app .pots${r} ${part()}`):()=>one(`#app .potrow${r} [data-p="${i}"] .mp i:nth-child(${to})`)));
  seats().forEach(seat=>{
   if(bigTable())return sides(seat).forEach(d=>{const own=one(S(seat,`${d}.tcard[data-p="${i}"]`));
    if(kind)go(seat,own?S(seat,d+'.tseats'):null,kind==='chips'?F(seat,d+'.tinfo .cin b'):F(seat,`${d}.tinfo .mc.pot:not(.sp)>b`));
    else if(own)go(seat,S(seat,d+'.tseats'),F(seat,`${d}.tcard[data-p="${i}"] .tpl .tchip`,-1))});
   if(!kind)return go(seat,S(seat),seat===i?F(seat,'.hd .tb [data-inpot]'):F(seat,`.seatc[data-p="${i}"] .scp i`,-1));
   go(seat,S(seat),layout==='table'?F(seat,kind==='chips'?'.tvm .mc.pot:last-child b':'.tvm .mc.pot b'):F(seat,kind==='chips'?'.potbar span:last-child b':'.potbar span b'))});
 }

 /* ---- folding: that player's cards gather, shrink and turn into the word, and their box dims ---- */
 const held=new Map();   /* where the cards on the Table Screen were, taken just before the screen changes */
 function hold(i){held.clear();if(bigTable())seats().forEach(seat=>sides(seat).forEach(d=>held.set(seat+d,all(S(seat,`${d}.tcard[data-p="${i}"] .tcb .mb`)).map(pos).filter(Boolean))))}
 const pop=(seat,find,delay)=>track(seat,find,[{transform:'scale(.6)',opacity:0},{transform:'scale(1.12)',opacity:1,offset:.6},{transform:'scale(1)',opacity:1}],300,{delay,easing:'ease-out'});
 const dim=(seat,find)=>track(seat,find,[{opacity:1},{opacity:1,offset:.45},{opacity:.5}],1000,{easing:'linear'});
 const fly=(seat,a,cls,w,h,kf,ms,delay)=>loose(seat,a,cls,`width:${w}px;height:${h}px;margin:${-h/2}px 0 0 ${-w/2}px`,kf,ms,{delay,easing:IO},icon('back'));
 const fewer=(seat,find,n)=>track(seat,find,null,260,{delay:120,on:e=>{e.dataset.v=e.textContent;e.textContent=n},tick:(e,p)=>{e.textContent=p>=1?e.dataset.v:Math.ceil(n*(1-p))},off:e=>{e.textContent=e.dataset.v}});
 function fold({i,n}){
  if(calm())return;
  seats().forEach(seat=>{
   if(bigTable())return sides(seat).forEach(d=>{
    const me=`${d}.tcard[data-p="${i}"]`,word=F(seat,me+' .tcb .none'),b=pos(word()),from=held.get(seat+d)||[];if(!b||covered(word()))return;
    const k=b.rot?-1:1,m=(from.length-1)/2;dim(seat,F(seat,me));
    from.forEach((a,j)=>{const X=(b.x-a.x)*k/a.z,Y=(b.y-a.y)*k/a.z,up=a.h*.35;
     fly(seat,a,'fcard',a.w,a.h,[{transform:'none',opacity:1},{transform:`translateY(${-up}px) rotate(${(j-m)*10}deg)`,opacity:1,offset:.28},{transform:`translate(${X+(j-m)*5}px,${Y-up}px) rotate(${(j-m)*7}deg)`,opacity:1,offset:.6},{transform:`translate(${X}px,${Y}px) scale(.25)`,opacity:.9,offset:.97},{transform:`translate(${X}px,${Y}px) scale(.2)`,opacity:0}],760,j*50)});
    if(from.length)pop(seat,word,720)});
   const duo=layout==='duo',row=duo?(seat===LAYOUTS.duo[0].seat?'.flip':':not(.flip)'):'',mid=`#app .pots${row} .pl[data-p="${i}"]`,strip=`.seatc[data-p="${i}"]`;
   const src=duo?()=>one(mid+' [data-cards]'):seat===i?F(seat,`.hd .tb [data-cards="${i}"]`):F(seat,strip+' .sctk em');
   if(src())fewer(seat,src,n);
   if(duo)dim(seat,()=>one(mid));else if(seat!==i){dim(seat,F(seat,strip));pop(seat,F(seat,strip+' .scs'),120)}
   if(seat!==i)return;
   /* their own half or phone: from their number of cards to the word. Coruscant Shift shows no number, so there the cards open out where the word will be */
   const end=S(seat,'.splash .sres'),word=()=>one(end)||one(S(seat,'.grow>.say')),b=pos(word());if(!b||covered(word())&&!one(end))return;
   const a=pos(src())||b,k=b.rot?-1:1,X=(b.x-a.x)*k/b.z,Y=(b.y-a.y)*k/b.z,m=(n-1)/2,gap=Math.min(40,150/Math.max(1,n));
   for(let j=0;j<n;j++)fly(seat,a,'cback',34,44,[{transform:'scale(.35)',opacity:0},{transform:`translate(${X*.12+(j-m)*16}px,${Y*.12}px) scale(.8) rotate(${(j-m)*14}deg)`,opacity:1,offset:.15},{transform:`translate(${X+(j-m)*gap}px,${Y}px) scale(1.5) rotate(${(j-m)*10}deg)`,opacity:1,offset:.62},{transform:`translate(${X}px,${Y}px) scale(1.5)`,opacity:1,offset:.8},{transform:`translate(${X}px,${Y}px) scale(.5)`,opacity:0}],880,130+j*Math.min(60,180/n));
   const t=880+Math.min(60,180/n)*n;pop(seat,word,t);['.splash .muted','.splash .tap','.grow>.muted','.grow>.then'].forEach(s=>{if(one(S(seat,s)))fade(seat,F(seat,s),220,t+220)});
  })}

 /* ---- knocked out: carbonite rises over that player's seat on the Table Screen and over their own phone ---- */
 function freeze({i}){
  seats().forEach(seat=>sides(seat).forEach(d=>{
   const big=bigTable(),ice=big?F(seat,`${d}.tcard[data-p="${i}"] .ice`):seat===i?F(seat,'.ice.pg'):null;
   if(!ice){const s=F(seat,`.seatc[data-p="${i}"]`);if(s())fade(seat,s,600);return}
   const b=pos(ice());if(!b||covered(ice()))return;
   if(calm())return fade(seat,ice,300);
   const W=b.w,H=b.h,T=1500,t0=250,ease='cubic-bezier(.35,0,.5,1)',h=big?10:26,n=big?12:20,z=big?H*.55:130,at=y=>`translateY(${y}px)`,box=(w,h)=>`width:${w}px;height:${h}px;margin:${-h/2}px 0 0 ${-w/2}px`;
   track(seat,ice,[{clipPath:'inset(100% 0 0 0)'},{clipPath:'inset(0 0 0 0)'}],T,{delay:t0,easing:ease});
   loose(seat,b,'frost',box(W,h),[{transform:at(H/2),opacity:0},{transform:at(H/2),opacity:1,offset:.01},{transform:at(-H/2),opacity:1,offset:.95},{transform:at(-H/2),opacity:0}],T+60,{delay:t0,easing:ease});
   for(let k=0;k<n;k++){const x=((k*.618)%1-.5)*W*.95,y=H/2-H*Math.min(1,k/n*1.05);
    loose(seat,b,'puff',box(z,z),[{transform:`translate(${x}px,${y}px) scale(.3)`,opacity:0},{opacity:.85,offset:.25},{transform:`translate(${x*1.06}px,${y-H*.22}px) scale(1.3)`,opacity:0}],900,{delay:t0+k/n*T,easing:'ease-out'})}
   track(seat,ice,[{filter:'brightness(1)'},{filter:'brightness(1.5)',offset:.3},{filter:'brightness(1)'}],500,{delay:t0+T});
  }))}

 /* ---- close reveals: a pause before the winner when the best two hands are level or one apart. Returns those two seats ----
    Kessel hands are often one apart, so there they have to be level: both Sabacc, or both off by the same amount */
 const HOLD=1400;
 function contest(s){
  const g=s&&s.game,R=g&&g.results;if(!R||R.how==='fold'||R.how==='draw')return null;
  const sh=isShift(s),l=R.rows.filter(r=>sh?!r.fold&&r.total!=null:r.e);if(l.length<2)return null;
  const far=r=>!sh?r.e.diff:isSpike(s)?Math.abs(r.total):r.off,top=l.sort((a,b)=>!!b.win-!!a.win||far(a)-far(b)),[a,b]=top;
  const near=!sh?!a.e.pure&&!b.e.pure&&a.e.sab===b.e.sab&&a.e.diff===b.e.diff:(!isSpike(s)||a.hand===b.hand)&&Math.abs(far(a)-far(b))<=1;
  return near?[a.i,b.i]:null}
 const wait=s=>!calm()&&contest(s)?HOLD:0;

 /* ---- 4. a winner screen worth winning ---- */
 const spread=el=>{if(el.querySelector('.lt'))return;el.innerHTML=el.textContent.split(' ').map(w=>`<span class="lw">${[...w].map(c=>`<span class="lt">${esc(c)}</span>`).join('')}</span>`).join(' ')};
 function best(seat){const g=st.game,r=g.results&&g.results.rows.find(x=>x.i===seat);if(!r||!r.win)return false;
  return isSpike(st)?!!r.hand&&!['Sabacc','Nulrhek'].includes(r.hand):isShift(st)?!r.fold&&r.total!=null&&r.off===0:/^(Pure|Prime)/.test(r.e&&r.e.label||'')}
 function splash(){
  seats().forEach(seat=>{
   const sp=F(seat,'.splash'),el=sp();if(!el)return;
   if(calm())return fade(seat,sp,200);
   const W=wait(st),won=el.matches('.w'),sub=[F(seat,'.splash .muted'),F(seat,'.splash .tap')];
   if(W){   /* too close to call: both halves look the same until the pause ends */
    const c=pos(one(S(seat,'.splash .sres')));
    if(won)track(seat,sp,null,W,{on:e=>e.classList.replace('w','l'),off:e=>e.classList.replace('l','w')});
    track(seat,F(seat,'.splash .hand'),[{transform:'scale(1)'},{transform:'scale(1.3)',offset:.12},{transform:'scale(1.08)',offset:.35},{transform:'scale(1.36)',offset:.5},{transform:'scale(1.1)',offset:.85},{transform:'scale(1)'}],W,{easing:'ease-in-out'});
    if(c)loose(seat,c,'gg','font-size:44px',[{opacity:0,transform:'translate(-50%,-50%) scale(.8)'},{opacity:1,transform:'translate(-50%,-50%) scale(1)',offset:.15},{opacity:1,transform:'translate(-50%,-50%) scale(1.06)',offset:.9},{opacity:0,transform:'translate(-50%,-50%) scale(1.2)'}],W,{easing:'linear'},contest(st).includes(seat)?'So Close…':'It’s Close…');
    if(!won){pop(seat,F(seat,'.splash .sres'),W);return sub.forEach(f=>fade(seat,f,250,W+300))}}
   if(!won)return fade(seat,sp,350);
   const big=best(seat),t0=W+(big?400:0),L=i=>()=>{const t=one(S(seat,'.splash .sres'));if(!t)return null;spread(t);return t.querySelectorAll('.lt')[i]||null};
   if(!W)fade(seat,sp,160);sub.forEach(f=>fade(seat,f,250,W+(big?800:480)));
   L(0)();const n=el.querySelectorAll('.lt').length;
   for(let i=0;i<n;i++)track(seat,L(i),[{transform:'translateY(.45em) scale(.7)',opacity:0},{transform:'none',opacity:1}],320,{delay:t0+i*45,easing:BACK});
   if(W&&!big)return;
   if(!big){track(seat,F(seat,'.splash .hand'),[{transform:'scale(.8)',opacity:0},{transform:'scale(1)',opacity:1}],220,{delay:320+(n-1)*45,easing:BACK});return}
   if(el.querySelector('.hi'))[0,1].forEach(i=>track(seat,F(seat,'.splash .hi svg',i),[{transform:`translate(${i?26:-26}px,0) scale(2) rotateY(180deg)`,opacity:0},{transform:'scale(2) rotateY(0)',opacity:1,offset:.7},{transform:'scale(1)'}],560,{easing:'ease-out'}));
   else track(seat,F(seat,'.splash .hand'),[{transform:'scale(1.6)',opacity:0},{transform:'scale(1)',opacity:1}],400,{easing:BACK});
   const c=pos(one(S(seat,'.splash .sres')));if(c)for(let i=0;i<14;i++){const a=i/14*Math.PI*2,r=i%2?150:118;
    loose(seat,c,'shard','background:'+(i%2?'#e0525a':'#e8b964'),[{transform:'rotate(45deg) scale(.4)',opacity:0},{opacity:1,offset:.02},{opacity:1,offset:.5},{transform:`translate(${Math.cos(a)*r*1.15}px,${Math.sin(a)*r*.75}px) rotate(225deg) scale(1)`,opacity:0}],750,{delay:W+400})}
   for(let i=0;i<n;i++)track(seat,L(i),[{filter:'brightness(1)'},{filter:'brightness(1.7)'},{filter:'brightness(1)'}],340,{delay:t0+320+n*45+i*40});
  });
  const big=bigTable()&&cards();Sfx.win(big||wait(st)/1000,best);
 }

 /* ---- 5. cards turn over on the Table Screen's results, the winner's last ---- */
 function cards(){
  let shown=0;const seat=TABLE,ROW=':is(.r3,.res)>div';
  sides(seat).forEach(d=>{
   const rows=all(S(seat,d+ROW));if(!rows.length)return;
   if(calm())return fade(seat,F(seat,d+':is(.r3,.res)'),200);
   const CARD=':is(.shc,.hi svg)',two=wait(st)?contest(st):null,pair=two&&two.map(x=>rows.findIndex(r=>+r.dataset.r===x)),late=i=>pair?pair.includes(i):rows[i].matches('.win'),
    order=rows.map((r,i)=>i).sort((a,b)=>late(a)-late(b)||a-b),turns=order.filter(i=>rows[i].querySelector(CARD)),gap=Math.min(300,950/Math.max(1,turns.length));
   let t=250;const more=pair?HOLD+150:0,done=250+gap*turns.length+200+more,stop1=250+gap*(turns.length-1)+150,end1=order[order.length-1];shown=done/1000;   /* the closest two turn over last, in seat order, so the last isn't always the winner */
   if(pair){order.slice(0,-1).forEach(i=>track(seat,()=>all(S(seat,d+ROW))[i]||null,[{opacity:1},{opacity:.3,offset:.15},{opacity:.3,offset:.9},{opacity:1}],HOLD,{delay:stop1,easing:'linear'}));
    const last=()=>all(S(seat,d+ROW))[end1]||null,glow=(a,b)=>`0 0 ${a}px ${b}px #e8b964`,c=pos(last().querySelector('.d'));
    track(seat,last,[{boxShadow:'0 0 0 0 #e8b96400',transform:'none'},{boxShadow:glow(26,3)+'aa',transform:'scale(1.03)',offset:.12},{boxShadow:glow(6,0)+'55',transform:'scale(1.01)',offset:.4},{boxShadow:glow(34,4)+'cc',transform:'scale(1.045)',offset:.55},{boxShadow:glow(8,0)+'66',transform:'scale(1.015)',offset:.85},{boxShadow:'0 0 0 0 #e8b96400',transform:'none'}],HOLD,{delay:stop1,easing:'ease-in-out'});
    if(c)loose(seat,c,'gg',`font-size:${Math.max(13,Math.min(20,c.h*.95))}px`,[{opacity:0},{opacity:1,offset:.15},{opacity:1,offset:.9},{opacity:0}],HOLD,{delay:stop1,easing:'linear'},'One Hand to Go…')}
   order.forEach(i=>{const cs=[...rows[i].querySelectorAll(CARD)],win=rows[i].matches('.win'),R=s=>()=>{const r=all(S(seat,d+ROW))[i];return r&&(s?r.querySelector(s):r)};
    if(win){track(seat,R(),null,done,{on:e=>e.classList.remove('win'),off:e=>e.classList.add('win')});
     track(seat,R('.badge'),[{transform:'scale(.8)',opacity:0},{transform:'scale(1)',opacity:1}],260,{delay:done,easing:BACK});
     track(seat,R(),[{boxShadow:'0 0 0 0 #e8b96400'},{boxShadow:'0 0 28px 2px #e8b96499'},{boxShadow:'0 0 0 0 #e8b96400'}],600,{delay:done})}
    if(!cs.length)return;if(pair&&i===end1)t+=more;
    const step=Math.min(60,gap/2/cs.length);
    cs.forEach((c,j)=>{const at=t+j*step,p=pos(c);if(!p)return;
     loose(seat,p,'cback',`width:${p.w}px;height:${p.h}px;margin:${-p.h/2}px 0 0 ${-p.w/2}px`,[{transform:'perspective(200px) rotateY(0)'},{transform:'perspective(200px) rotateY(90deg)'}],110,{delay:at,easing:'ease-in'},icon('back'));
     track(seat,()=>{const r=R()();return r&&r.querySelectorAll(CARD)[j]||null},[{transform:'perspective(200px) rotateY(-90deg)'},{transform:'perspective(200px) rotateY(0)'}],130,{delay:at+110})});
    ['.v','.d'].forEach(s=>fade(seat,R(s),160,pair&&late(i)&&s==='.d'?done:t+gap*.7));   /* who loses what would give it away */track(seat,R('.h'),[{color:'#0000'},{color:'var(--ink)'}],160,{delay:t+gap*.7});
    t+=gap});
  });
  return shown;   /* seconds until the winner is known */
 }

 /* ---- 6. the turn travels round the table ---- */
 function turn({a,b}){
  const seat=TABLE;if(!bigTable()||calm())return;
  const A=pos(one(S(seat,`.tcard[data-p="${a}"]`))),B=pos(one(S(seat,`.tcard[data-p="${b}"]`)));if(!A||!B||all(S(seat,'.ov')).length)return;
  const cx=innerWidth/2,cy=innerHeight/2,a0=Math.atan2(A.y-cy,A.x-cx),r0=Math.hypot(A.x-cx,A.y-cy),r1=Math.hypot(B.x-cx,B.y-cy);let a1=Math.atan2(B.y-cy,B.x-cx);while(a1>=a0)a1-=2*Math.PI;
  const path=Array.from({length:17},(_,i)=>{const t=i/16,n=a0+(a1-a0)*t,r=r0+(r1-r0)*t;return `translate(${cx+Math.cos(n)*r}px,${cy+Math.sin(n)*r}px)`}),O={x:0,y:0,z:1,rot:0};
  sides(seat).forEach(d=>[`${d}.tbig`,`${d}.tbc>.muted`].forEach(s=>track(seat,F(seat,s),[{opacity:0},{opacity:0,offset:.6},{opacity:1}],620)));
  for(let i=0;i<5;i++)loose(seat,O,'comet',`--oc:${col(i>2?a:b)}`,path.map((t,k)=>({transform:`${t} scale(${1.5-i*.22})`,opacity:k||!i?1-i*.19:0})),480,{delay:i*22,easing:'cubic-bezier(.5,0,.4,1)'});
  const seatEl=F(seat,`.tcard[data-p="${b}"]`);
  track(seat,seatEl,null,480,{on:e=>e.classList.remove('on'),off:e=>e.classList.add('on')});bump(seat,seatEl,1.06,480);
 }

 /* ---- 7. a played Shift Card leaves that player's seat face down, grows and turns over ---- */
 function toast({by}){
  seats().forEach(seat=>sides(seat).forEach(d=>{
   const t=F(seat,d+'.toast:not(.fxpop)'),el=t();if(!el)return;
   if(calm())return fade(seat,t,200);
   const b=pos(el);if(!b||covered(el))return;
   const row=upside(el)?'.potrow.flip':'.potrow:not(.flip)';
   const src=layout==='duo'?one(`#app ${row} [data-p="${by}"] .mt`):one(S(seat,`[data-p="${by}"] :is(.sctk,.tcb)`))||one(S(seat,'.tray'));
   const a=pos(src)||Object.assign({},b,{y:b.y+b.h*b.z*(b.rot?-1:1)}),f=flight(a,b,{arc:0,grow:0});
   loose(seat,b,'tback',`width:${b.w}px;height:${b.h}px;margin:${-b.h/2}px 0 0 ${-b.w/2}px;--tc:${col(by)}`,
    [{transform:f[0].transform.replace(/ scale.*/,'')+' perspective(700px) rotateY(0) scale(.1)',opacity:.4},{opacity:1,offset:.3},{transform:'translate(0,0) perspective(700px) rotateY(90deg) scale(.95)',opacity:1}],290,{easing:'cubic-bezier(.4,0,.6,1)'},icon('back'));
   track(seat,t,[{transform:'translate(-50%,-50%) perspective(700px) rotateY(-90deg) scale(.95)'},{transform:'translate(-50%,-50%) perspective(700px) rotateY(0) scale(1)'}],220,{delay:290,easing:BACK});
  }));
 }

 /* ---- 8. the pot pays out at Game Over ---- */
 function over(){
  const g=st.game,w=g.winners,share=Math.floor(g.pot/w.length)+(g.took||0);
  seats().forEach(seat=>{
   if(calm())return fade(seat,F(seat,'.big-win'),200);
   /* a pot goes down to what stays in it: nothing, or for a Sabacc Pot nobody won, all of it, so that one does not move */
   const empty=at=>{const el=at();if(el&&!covered(el))count(seat,at,g.pot,0,560,60)},
    emptySab=at=>{const el=at();if(g.took&&el&&!covered(el))count(seat,at,g.took,0,560,60)};
   /* the credits leave every pot that was won, by turns */
   const go=(from,at,i)=>{const el=at(),a=from.map(pos).filter(Boolean),b=pos(el);if(!b||covered(el))return;const to=st.players[i].credits;
    if(a.length)for(let k=0;k<9;k++){const c=a[k%a.length];coin(seat,Object.assign({},c,{x:c.x+(k%3-1)*9}),b,420,{delay:k*55,arc:-14+(k%3)*16})}
    count(seat,at,to-share,to,500,380)};
   if(layout==='table')return sides(seat).forEach(d=>{const box=bigTable()?'.tinfo':'.tvm',pot=F(seat,`${d}${box} .mc.pot:not(.sp)>b`),sab=F(seat,`${d}${box} .mc.pot.sp>b`);
    w.forEach(i=>go(g.took?[pot(),sab()]:[pot()],F(seat,`${d}tr[data-p="${i}"] .cv`),i));empty(pot);emptySab(sab)});
   if(layout==='duo'){const row=seat===LAYOUTS.duo[0].seat?'.flip':':not(.flip)',pot=()=>one(`#app .mid>${row} .mc.pot:not(.sp) b`),sab=()=>g.took?one(`#app .mid>${row} .mc.pot.sp b`):null;
    if(w.includes(seat))go([pot(),sab()],F(seat,'.crn'),seat);empty(pot);emptySab(sab)}
   else if(w.includes(seat))go([one(S(seat,'.ob .nxl'))],F(seat,'.crn'),seat);
   if(w.includes(seat))track(seat,F(seat,'.pb'),[{boxShadow:'0 0 0 0 #e8b96400'},{boxShadow:'0 0 20px 1px #e8b964aa'},{boxShadow:'0 0 0 0 #e8b96400'}],700,{delay:380});
  });
 }

 /* ---- 9. players arrive in the Lobby ---- */
 function arrive({pid}){
  const seat=seats()[0],row=()=>all('#app .lrow').find(r=>r.dataset.pid===pid)||null,r=row();if(!r)return;
  if(calm())return fade(seat,row,200);
  const h=r.offsetHeight+'px';
  track(seat,row,[{height:0,minHeight:0,paddingBlock:0,opacity:0,transform:'translateX(60px)'},{opacity:0,transform:'translateX(60px)',offset:.35},{height:h,minHeight:h,opacity:1,transform:'none'}],320,{on:e=>{e.style.overflow='hidden';e.style.boxSizing='border-box'},off:e=>{e.style.overflow=e.style.boxSizing=''}});
  track(seat,()=>{const x=row();return x&&x.querySelector('.av')},[{transform:'scale(0) rotate(-40deg)'},{transform:'scale(1.35)',offset:.6},{transform:'none'}],280,{delay:320});
 }

 /* ---- 10. the end of the night ---- */
 function night(){
  const top=Math.max(...st.players.map(p=>p.credits)),sole=st.players.filter(p=>p.credits===top).length===1,   /* no shower for a draw */
   lead=i=>i<0||i===TABLE||st.players[i]&&st.players[i].credits===top;
  seats().forEach(seat=>sides(seat).forEach(d=>{
   if(calm())return fade(seat,F(seat,d+'.st'),200);
   const n=all(S(seat,d+'.st tr')).length,step=Math.min(150,500/n);if(!n)return;
   for(let i=0;i<n;i++)track(seat,F(seat,d+'.st tr',i),[{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],240,{delay:(n-1-i)*step});
   track(seat,F(seat,d+'.big-win'),[{transform:'scale(.8)',opacity:0},{transform:'none',opacity:1}],320,{delay:n*step,easing:BACK});
   if(!sole||!lead(seat))return;
   const box=one(d?S(seat,d):S(seat)).getBoundingClientRect(),up=d.includes('top')||one(S(seat)).matches('.top'),c=st.players.map(p=>p.colour),z=1;
   const p={x:up?box.right:box.left,y:up?box.bottom:box.top,z,rot:up?180:0};
   for(let i=0;i<26;i++){const x=box.width*(.03+i/27)+rnd(12),y=Math.min(box.height*.8,250+rnd(140));
    loose(seat,p,'bit','background:'+c[i%c.length],[{transform:`translate(${x}px,0) rotate(0) rotateX(0)`,opacity:0},{opacity:1,offset:.02},{opacity:1,offset:.6},{transform:`translate(${x+rnd(50)-25}px,${y}px) rotate(${rnd(360)-180}deg) rotateX(${360+rnd(360)}deg)`,opacity:0}],800+rnd(250),{delay:n*step+rnd(130),easing:'cubic-bezier(.3,.2,.7,.9)'})}
  }));
 }

 /* ---- 11. the logo: it fans out when the app opens, then the two cards shuffle now and then ----
    Only transforms on the two cards inside the picture, so the logo keeps its size and place. */
 const half=k=>()=>one(`#app .home .logo use[href="#ks-${k}"]`),pivot=k=>el=>{el.style.transformOrigin=k==='sand'?'72px 71px':'128px 71px'};
 const inFront=k=>{const u=half(k)();if(!u)return;const g=u.parentNode,s=g.parentNode;if(s.lastElementChild!==g)s.append(g)};
 function open(){
  if(view!=='title'||calm())return;
  track(null,half('sand'),[{transform:'translate(28px,0) rotate(7deg)'},{transform:'none'}],420,{delay:200,easing:BACK,on:pivot('sand')});
  track(null,half('blood'),[{transform:'translate(-28px,0) rotate(-7deg)'},{transform:'none'}],420,{delay:200,easing:BACK,on:pivot('blood')});
  ['.home h1','.home .stack>.muted'].forEach(s=>track(null,()=>one('#app '+s),[{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],260,{delay:430}));
 }
 /* the cards part, Sand passes over Blood, they part again on the far sides, then Blood passes back over Sand */
 function shuffle(){
  if(view!=='title'||calm()||document.hidden||one('#app .ov,.recapov,.scanov'))return;
  const go=(x,d,y)=>[{transform:'none',easing:'ease-out'},{transform:`translate(${-16*d}px,0) rotate(${-3*d}deg)`,offset:.16,easing:'ease-in-out'},{transform:`translate(${28*d}px,${y}px) rotate(${7*d}deg)`,offset:.32,easing:'ease-in-out'},{transform:`translate(${72*d}px,0) rotate(${17*d}deg)`,offset:.48,easing:'ease-in-out'},
   {transform:`translate(${28*d}px,${-y}px) rotate(${7*d}deg)`,offset:.66,easing:'ease-in-out'},{transform:`translate(${-9*d}px,0) rotate(${-2*d}deg)`,offset:.86,easing:'ease-in-out'},{transform:'none'}];
  track(null,half('sand'),go(0,1,5),1500,{easing:'linear',logo:true,on:pivot('sand'),tick:(el,p)=>inFront(p>.16&&p<.48?'sand':'blood'),off:()=>inFront('blood')});
  track(null,half('blood'),go(0,-1,-5),1500,{easing:'linear',logo:true,on:pivot('blood')});
 }
 const idle=ms=>{clearTimeout(logoT);logoT=0;if(view!=='title'||document.hidden)return;logoT=setTimeout(()=>{shuffle();idle(MOTION.logoEvery)},ms)};
 const touch=()=>{if(view!=='title')return;stop(x=>x.logo);idle(MOTION.logoFirst)};   /* someone is there: start counting again */
 ['pointerdown','keydown'].forEach(t=>document.addEventListener(t,touch,true));

 /* ---- what happened between two states ---- */
 const PH={kessel:['pick','coin','deal','play','preveal','reveal','over'],shift:['coin','deal','roll','select','bet1','shift','improve','bet2','reveal','draw','result','over'],printed:['coin','deal','roll','select','bet1','shift','bet2','improve','reveal','draw','result','over'],other:['coin','deal','roll','aim','draw','bet','spike','reveal','tie','result','over']};
 function where(s){const g=s.game;if(!isShift(s))return [g.no,g.round,PH.kessel.indexOf(g.phase),g.turn||0,g.pos||0];
  const pot=[g.pot+(g.chipsIn||0),g.pos||0,g.ps.filter(q=>q.acted||q.ready).length];
  if(!oneDeal(s))return [g.no,g.round||0,PH[s.settings.betting?'shift':'printed'].indexOf(g.phase),...pot];
  return [g.no,['reveal','tie','result','over'].includes(g.phase)?99:g.draw||0,PH.other.indexOf(g.phase),...pot]}
 const back=(a,b)=>{const A=where(a),B=where(b);for(let i=0;i<A.length;i++)if(A[i]!==B[i])return B[i]<A[i];return false};
 const actor=s=>isShift(s)?ENGINES[s.variant].actor(s.game):s.game.phase==='play'?activeOf(s.game):null;
 function change(prev,next){
  if(!prev||!next||document.hidden)return;
  if(next.screen==='final'){if(prev.screen!=='final')Q.push([night]);return}
  const p=prev.game,g=next.game;if(!p||!g||back(prev,next))return;   /* an undo doesn't play anything */
  const same=p.no===g.no&&p.round===g.round,ev=same&&g.events&&p.events&&g.events.length>p.events.length;
  if(g.results&&!(same&&p.results))Q.push([splash]);
  if(g.phase==='over'&&p.phase!=='over')Q.push([over]);
  if(same&&isShift(next))g.ps.forEach((q,i)=>{if(!q.fold||p.ps[i].fold)return;const o=p.ps[i];hold(i);
   Q.push([fold,{i,n:(oneDeal(next)?o.keep:o.keep==null||['select','bet1'].includes(p.phase)?ENGINES.shift.HAND:ENGINES.shift.held(o))||1}])});
  if(p.no===g.no&&p.results&&!g.results)p.results.rows.forEach(r=>{const q=g.ps[r.i];if(q&&q.out&&!q.sitOut)Q.push([freeze,{i:r.i}])});
  if(ev)Q.push([toast,{by:g.events[g.events.length-1].by}]);
  else if(same&&!isShift(next)){if(p.phase==='play')g.ps.forEach((q,i)=>{const o=p.ps[i].inv||0;if((q.inv||0)>o)Q.push([pay,{i,from:o,to:q.inv,n:q.inv-o,had:p.ps[i].chips,has:q.chips}])})}
  else if(same&&['bet','bet1','bet2'].includes(p.phase)&&!g.results){const by=actor(prev);
   if((g.chipsIn||0)>(p.chipsIn||0))Q.push([pay,{i:by,from:p.chipsIn,to:g.chipsIn,n:g.chipsIn-p.chipsIn,kind:'chips',had:p.ps[by].chips,has:g.ps[by].chips}]);
   else if(oneDeal(next)&&g.pot>p.pot)Q.push([pay,{i:by,from:p.pot,to:g.pot,n:3,kind:'credits',had:prev.players[by].credits,has:next.players[by].credits}])}
  const a=actor(prev),b=actor(next);if(same&&a!=null&&b!=null&&a!==b)Q.push([turn,{a,b}]);
 }
 function members(was,v){   /* the Lobby: who is here now that wasn't a moment ago */
  if(!was||was.session.id!==v.session.id||document.hidden)return;const old=new Set(was.members.filter(m=>m.role==='player').map(m=>m.pid));
  v.members.filter(m=>m.role==='player'&&!old.has(m.pid)&&m.pid!==v.me.pid).forEach(m=>Q.push([arrive,{pid:m.pid}]));
 }
 const SOUND=new Map([[roll,Sfx.dice],[pay,Sfx.chips],[toast,Sfx.card],[over,Sfx.pot]]);
 /* after every render: running animations find their new elements, then anything new starts */
 function after(){
  T.forEach(x=>{if(!x.dead)attach(x)});sweep();
  const q=Q;Q=[];if(!document.hidden)q.forEach(([f,a])=>{try{f(a||{})}catch(e){console.error(e)}});
  /* their sounds: once each, however many seats show it (the winner's comes from splash, which knows when it is revealed) */
  new Set(q.map(([f])=>SOUND.get(f))).forEach(s=>s&&s());
  if(view!=='title'){clearTimeout(logoT);logoT=0}else if(!logoT)idle(MOTION.logoFirst);
 }
 document.addEventListener('visibilitychange',()=>{Q=[];if(document.hidden){stop();clearTimeout(logoT);logoT=0}else idle(MOTION.logoFirst)});
 window.addEventListener('resize',()=>stop(x=>x.own||x.dice));
 /* a tap on something live ends what is still playing on that half (online there is only one) */
 document.addEventListener('click',e=>{const el=e.target.closest&&e.target.closest('#app [data-a]');if(!el||el.disabled)return;
  const sec=el.closest('[data-seat]'),seat=sec?+sec.dataset.seat:0;
  stop(x=>x.seat==null||x.seat===seat);if(tumbling(seat)){ui[seat].rollUntil=0;setTimeout(render,0)}},true);
 return {hold:wait,calm,change,members,after,stop,shuffle,queue:(f,a)=>Q.push([{roll,landed,open}[f],a||{}]),waiting:()=>Q.length>0,rolled:seat=>stop(x=>x.dice&&x.seat===seat),get running(){return T.length}};
})();
