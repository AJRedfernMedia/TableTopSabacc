/* ---------- ACHIEVEMENTS: the screens and the unlock animation (v0.4.33) ----------
   net.ach is what the server sent with the profile: undefined before it has been asked, null if it has none to send (an
   older server), and then nothing about achievements is shown. The server decides what is earned; this only shows it.
   An extra (net.ach.extras) is a secret outside every total: its own row if they have it, and no sign of it if not.
   A secret's name, rule and artwork are only ever in net.ach.secrets, once it has been earned. */
const ACH=SabaccAchievements,ACH_HEAD={all:'Every Game',kessel:'Kessel Sabacc',shift:'Coruscant Shift',redlion:'Red Lion Shift',spike:'Corellian Spike',secret:'Secret Achievements'};
/* without access to Red Lion Shift its achievements are left out, unless this player has earned some */
const achLion=()=>lionOn()||ACH.LIST.some(a=>a.group==='redlion'&&((net.ach&&net.ach.got[a.id])||[]).length), achSeen=()=>achLion()?ACH.LIST:ACH.LIST.filter(a=>a.group!=='redlion');
const ACH_COL=['#e7a574','#cfd9de','#efbb45','#7fb2ff','#a8f0ff'];
document.body.insertAdjacentHTML('beforeend',ACH_DEFS);
const ACH_X='Extras aren’t part of your secrets total.';
const achHas=id=>((net.ach.got||{})[id]||[]).length, achExtra=()=>net.ach.extras||[], achSecs=()=>(net.ach.secrets||[]).concat(achExtra()), achSec=id=>achSecs().find(s=>s.id===id);
const achDay=(t,long)=>new Date(t).toLocaleDateString('en-GB',long?{day:'numeric',month:'short',year:'numeric'}:Object.assign({day:'numeric',month:'short'},new Date(t).getFullYear()===new Date().getFullYear()?{}:{year:'numeric'}));
const achList=l=>l.length>1?l.slice(0,-1).join(', ')+' and '+l[l.length-1]:l[0]||'';
const achCard=(a,w)=>a.group==='secret'?medal(a,'on',w):a.levels?medal(a,achHas(a.id)?'on':'lock',w,achHas(a.id)):medal(a,achHas(a.id)?'on':'lock',w);
const achCount=()=>{const n=achSeen().filter(a=>achHas(a.id)).length,s=(net.ach.secrets||[]).length;return {n,s,of:achSeen().length,line:`${n} of ${achSeen().length} earned${s?`, plus ${plural(s,'secret')}`:''}`}};
const achTile=(a,sub,on=true)=>`<button class="ach ${on?'':'off'} ${a.group==='secret'?'sec':''}" data-a="ac-one" data-id="${a.id}">${achCard(a,62)}<b>${esc(a.name)}</b><small>${sub||''}</small></button>`;
/* the newest four, each once, at the level it has reached */
function achLatest(){
 const l=achSeen().filter(a=>achHas(a.id)).map(a=>{const d=net.ach.got[a.id];return {a,t:Date.parse(d[d.length-1]),r:a.levels?d.length:3.5}}).concat(achSecs().map(s=>({a:Object.assign({group:'secret'},s),t:Date.parse(s.at),r:4.5})));
 return l.sort((x,y)=>y.t-x.t||y.r-x.r).slice(0,4);
}
function achPanel(item){
 if(!net.ach)return '';const l=achLatest();
 const star=`<svg viewBox="0 0 200 300" class="pmi" aria-hidden="true"><path d="${ACH_CARD}" fill="none" stroke="currentColor" stroke-width="15" stroke-linejoin="round" transform="translate(7 11) scale(.93)"/><path fill="currentColor" d="M100 88 116 129 160 131 126 159 137 202 100 178 63 202 74 159 40 131 84 129Z"/></svg>`;
 return `<div class="sub achp"><h3>Latest Achievements</h3>${l.length?`<div class="agrid latest">${l.map(x=>achTile(x.a,achDay(x.t))).join('')}</div>`:'<p class="muted">None yet. Win a game or finish a night to earn your first.</p>'}
  <div class="pfmenu">${item('data-a="ac-open"',star,'All Achievements',achCount().line)}</div></div>`;
}
/* All Achievements: one section open at a time, so the page stays short */
function achieveV(){
 if(!net.ach)return profileV();
 const c=achCount(),st2=achSeen().filter(a=>a.levels),lev=st2.reduce((n,a)=>n+achHas(a.id),0),all=st2.reduce((n,a)=>n+a.levels.length,0),op=net.achOpen===undefined?'all':net.achOpen;
 const sub=a=>{const v=net.ach.val[a.id]||0,h=achHas(a.id),next=a.levels&&a.levels[h];return !next||!v||v>=next?'':a.id==='double-up'?`Next: ${next}×`:`${v} of ${next}`};
 const grp=g=>{const sec=g==='secret',l=sec?net.ach.secrets:achSeen().filter(a=>a.group===g),o=op===g,ex=sec&&achExtra().length,got=sec?l.length:l.filter(a=>achHas(a.id)).length,of=sec?net.ach.total:l.length;
  const tiles=()=>sec?l.map(s=>achTile(Object.assign({group:'secret'},s))).join('')+Array.from({length:of-l.length},()=>`<button class="ach sec off" data-a="ac-one" data-id="?">${medal({group:'secret'},'hidden',62)}<b>Secret</b><small></small></button>`).join(''):l.map(a=>achTile(a,sub(a),achHas(a.id)>0)).join('');
  return `<div class="sub fold"><button class="fh" data-a="ac-fold" data-g="${g}" aria-expanded="${o}"><h3>${ACH_HEAD[g]}</h3><small>${got} of ${of}${ex?ex>1?` + ${ex} Extras`:' + Extra':''}</small><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${o?'m6 15 6-6 6 6':'m6 9 6 6 6-6'}"/></svg></button>${o?`<div class="agrid">${tiles()}</div>${ex?`<div class="xtra"><span>Extra</span></div><div class="agrid">${achExtra().map(s=>achTile(Object.assign({group:'secret'},s))).join('')}${ex===1?`<p class="xnote">${ACH_X}</p>`:''}</div>${ex>1?`<p class="xnote">${ACH_X}</p>`:''}`:''}`:''}</div>`};
 return `<div class="pane scroll page achpage"><header class="who"><span class="nm">Achievements</span></header>
  <div class="stats"><div><b>${c.n}/${c.of}</b><span>Earned</span></div><div><b>${lev}/${all}</b><span>Levels Reached</span></div><div><b>${c.s}/${net.ach.total}</b><span>Secrets Found</span></div></div>
  ${Object.keys(ACH_HEAD).filter(g=>g!=='redlion'||achLion()).map(grp).join('')}<div class="row"><button class="btn ghost" data-a="ac-back">Back</button></div></div>${achSheet()}`;
}
function achSheet(){
 const id=net.achSheet;if(!id||!net.ach)return '';
 const wrap=b=>`<div class="ov"><div class="sheet asheet">${b}<button class="btn primary" data-a="ac-x">Close</button></div></div>`,sec=achSec(id),a=ACH.BY[id];
 const when=(t,k,w)=>`<p class="when">Earned on ${new Date(t).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).replace(',','')}, playing ${k==='tabletop'?'at Table Top':'online'}${w&&w.length?` with ${esc(achList(w))}`:''}.</p>`;
 if(sec)return wrap(`${medal(Object.assign({group:'secret'},sec),'on',124)}<h3>${esc(sec.name)}</h3><span class="tier" style="color:#b79cff">${achExtra().includes(sec)?"Extra Secret Achievement":"Secret Achievement"}</span><p>${esc(sec.how)}</p>${when(sec.at,sec.k,sec.w)}`);
 if(!a)return wrap(`${medal({group:'secret'},'hidden',124)}<h3>Secret Achievement</h3><p class="muted">Keep playing to find out what this one is.</p>`);
 const d=net.ach.got[id]||[],n=d.length,v=net.ach.val[id]||0;
 if(!a.levels){const w=(net.ach.who||{})[id]||{};return wrap(`${achCard(a,124)}<h3>${a.name}</h3><span class="tier" style="color:var(--mute)">${ACH_HEAD[a.group]}</span><p>${a.how}</p>${n?when(d[0],w.k,w.w):'<p class="when">Not earned yet.</p>'}`)}
 const now=!v?'':ACH.BEST.includes(id)?`Best so far: ${v}${id==='double-up'?'×':''}`:`${v} so far`;
 return wrap(`${achCard(a,110)}<h3>${a.name}</h3><span class="tier" style="color:${n?ACH_COL[n-1]:'var(--mute)'}">${n?ACH.TIERS[n-1]+' · ':''}${ACH_HEAD[a.group]}</span><p>${a.how}</p>
  <div class="lv">${a.levels.map((x,i)=>`<div class="${i<n?'got':''}" style="--lc:${ACH_COL[i]}"><i></i><b>${a.say(x)}</b><small>${i<n?achDay(d[i],true):i===n?now:''}</small></div>`).join('')}</div>`);
}
/* taps on these screens. Opening a section keeps it under the finger; anything else keeps the page where it was */
function achHandle(a,el){
 const pane=()=>document.querySelector('#app .achpage'),top=pane()?pane().scrollTop:0;
 if(a==='ac-open'){net.achOpen='all';net.achSheet=null;view='achieve';render();return}
 if(a==='ac-back'){view='profile';render();return}
 if(a==='ac-fold'){const g=el.dataset.g,y=el.getBoundingClientRect().top;net.achOpen=net.achOpen===g?null:g;render();
  const b=document.querySelector(`#app .fh[data-g="${g}"]`);pane().scrollTop=top;pane().scrollTop+=b.getBoundingClientRect().top-Math.min(y,innerHeight-120);return}
 net.achSheet=a==='ac-x'?null:el.dataset.id;
 if(view!=='achieve')view=net.achSheet?'achieve':view;
 render();if(pane())pane().scrollTop=top;
}

/* ---------- the moment one is earned ----------
   It sits above the app in its own layer, like the other animations, so a redraw never restarts it. On a phone it fills the
   screen; at Table Top it stays on that player's half. Bigger levels get more. It waits for a tap. Transform and opacity only. */
const Unlock=(()=>{
const KIT={b:{c:'#e39a62',dim:.92,glow:.35,end:2300},s:{c:'#d9e4ea',dim:.92,glow:.45,end:2500},g:{c:'#ffcf5c',dim:.93,glow:.65,end:2900},p:{c:'#6fa8ff',dim:.94,glow:.8,end:3300},d:{c:'#c9f5ff',dim:.94,glow:1,end:4600},one:{c:'#2fd3c0',dim:.93,glow:.7,end:2800},sec:{c:'#9a78ff',dim:.94,glow:.9,end:4400}};
const GC={all:'#2fd3c0',kessel:'#ff9d3c',shift:'#4f9dff',redlion:'#ff525d',spike:'#8fe04a'};
let seed=7;const R=()=>(seed=(seed*16807)%2147483647)/2147483647;
const OUT='cubic-bezier(.16,.8,.3,1)',IO='cubic-bezier(.5,0,.3,1)',BACK='cubic-bezier(.3,1.7,.5,1)';
function play(stage,items,o){
 const W=o.w,cx=stage.clientWidth/2,many=items.length>1,k=items[0].kind,K=Object.assign({},KIT[k]);if(items[0].group)K.c=GC[items[0].group];
 const el=(c,css,h='',p=stage)=>{const e=document.createElement('div');e.className=c;e.style.cssText=css;e.innerHTML=h;p.append(e);return e};
 const an=(e,kf,ms,delay=0,easing=OUT)=>e.animate(kf,{duration:ms,delay,easing,fill:'both'});
 const at=(x,y,w,h)=>`left:${x-w/2}px;top:${y-h/2}px;width:${w}px;height:${h}px;`;
 const cy=o.y,H=W*1.5,sc=W/150;
 const dim=el('av-dim','');an(dim,[{opacity:0},{opacity:K.dim}],350,0,'linear');
 const svgc=(body,css='')=>`<svg viewBox="0 0 200 300" style="width:100%;height:100%;overflow:visible;display:block;${css}">${body}</svg>`;
 const sec=k==='sec',HIT=sec?1900:960;
 const under=el('av-layer',''),cards=el('av-layer',''),over=el('av-layer','');
 const glow=(c,r,op,t,ms,hold=.55)=>{const g=el('','position:absolute;border-radius:50%;'+at(cx,cy,r*2,r*2)+`background:radial-gradient(circle,${c} 0,${c}88 30%,transparent 68%)`,'',under);an(g,[{opacity:0,transform:'scale(.4)'},{opacity:op,transform:'scale(1.1)',offset:.25},{opacity:op*hold,transform:'scale(1)'}],ms,t)};
 const rays=(c,r,op,t,ms,turn=24,n=12,keep=0)=>{const s=360/n;const g=el('av-rays',at(cx,cy,r*2,r*2)+`background:repeating-conic-gradient(${c} 0 ${s*.38}deg,transparent ${s*.38}deg ${s}deg)`,'',under);
  an(g,[{opacity:0,transform:'scale(.3) rotate(0deg)'},{opacity:op,transform:`scale(1) rotate(${turn*.3}deg)`,offset:.3},{opacity:op*keep,transform:`scale(1.06) rotate(${turn}deg)`}],ms,t,'cubic-bezier(.2,.6,.5,1)')};
 const ring=(c,t,to,ms,w=5)=>{const g=el('','position:absolute;'+at(cx,cy,W,H),svgc(`<path d="${ACH_CARD}" fill="none" stroke="${c}" stroke-width="${w}" vector-effect="non-scaling-stroke"/><path d="${ACH_CARD}" fill="none" stroke="${c}" stroke-width="${w*3.2}" opacity=".25" vector-effect="non-scaling-stroke"/>`),under);an(g,[{opacity:0,transform:'scale(.95)'},{opacity:1,transform:'scale(1.05)',offset:.08},{opacity:0,transform:`scale(${to})`}],ms,t,'cubic-bezier(.1,.6,.4,1)')};
 const sparks=(n,cols,t,d0,d1,ms,shape='dot',g=70)=>{for(let i=0;i<n;i++){const a=(i+R()*.8)/n*Math.PI*2,d=(d0+R()*(d1-d0))*sc,z=(shape==='dot'?4+R()*5:7+R()*11)*Math.max(sc,.75),x=Math.cos(a)*d,y=Math.sin(a)*d*1.15,c=cols[i%cols.length],sx=Math.cos(a)*W*.36,sy=Math.sin(a)*H*.36,r=R()*360;
   const e=el('av-'+shape,at(cx,cy,z,shape==='dot'?z:z*1.5)+`background:${c};`+(shape==='dot'?`box-shadow:0 0 ${z}px ${c};`:''),'',under);const m=ms*(.7+R()*.5);
   an(e,[{opacity:0,transform:`translate(${sx}px,${sy}px) rotate(${r}deg) scale(.4)`},{opacity:1,transform:`translate(${x*.72}px,${y*.72}px) rotate(${r+80}deg) scale(1)`,offset:.3},{opacity:.9,transform:`translate(${x*.95}px,${y*.95+g*.3}px) rotate(${r+150}deg) scale(.9)`,offset:.62},{opacity:0,transform:`translate(${x*1.04}px,${y*1.04+g}px) rotate(${r+240}deg) scale(.2)`}],m,t+R()*90,'cubic-bezier(.15,.7,.5,1)')}};
 const flash=(c,op,t,ms)=>{const g=el('','position:absolute;inset:0;background:'+c,'',over);an(g,[{opacity:0},{opacity:op,offset:.18},{opacity:0}],ms,t,'ease-out')};
 const twinkle=(x,y,z,t,ms=620)=>{const g=el('','position:absolute;'+at(x,y,z,z),`<svg viewBox="-10 -10 20 20" style="width:100%;height:100%"><path fill="#fff" d="M0-10Q0 0 10 0 0 0 0 10 0 0-10 0 0 0 0-10Z"/></svg>`,over);an(g,[{opacity:0,transform:'scale(0) rotate(-30deg)'},{opacity:1,transform:'scale(1) rotate(10deg)',offset:.45},{opacity:0,transform:'scale(0) rotate(40deg)'}],ms,t,'ease-in-out')};
 const sweep=(face,t,ms,op=.75,col='#fff')=>{const id='sw'+Math.floor(R()*1e9);const d=document.createElement('div');d.className='av-sw';d.innerHTML=svgc(`<defs><clipPath id="${id}"><path d="${ACH_CARD}"/></clipPath><linearGradient id="${id}g"><stop offset="0" stop-color="${col}" stop-opacity="0"/><stop offset=".5" stop-color="${col}"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs><g clip-path="url(#${id})"><g class="av-b" opacity="0"><path d="M0-40H90L0 340H-90Z" fill="url(#${id}g)"/></g></g>`);face.append(d);
  an(d.querySelector('.av-b'),[{opacity:op,transform:'translate(-110px,0)'},{opacity:op,transform:'translate(310px,0)'}],ms,t,'cubic-bezier(.4,.1,.5,1)').effect.updateTiming({fill:'forwards'})};
 const text=(it,x,y,t,s=1,w=340)=>{const b=el('av-txt',`left:${x-w/2}px;top:${y}px;width:${w}px;--s:${s}`,`<i style="color:${it.kind==='one'?GC[it.group]:it.kind==='sec'?'#b79cff':KIT[it.kind].c}">${it.kick}</i><b>${it.name}</b>${it.how?`<p>${it.how}</p>`:''}`);[...b.children].forEach((e,i)=>an(e,[{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],380,t+i*90))};
 /* the card turns over from what the player had before: the last level, or the locked card */
 const card=(it,x,y,w,t,lift=1.14)=>{const c=el('av-card',at(x,y,w,w*1.5),'',cards),f=el('av-flip','',`<div class="av-face">${it.back}</div><div class="av-face av-front">${it.front}</div>`,c);
  an(c,[{opacity:0,transform:'translateY(26px) scale(.7)'},{opacity:1,transform:'none'}],320,t-810);
  an(f,[{transform:'rotateY(0) scale(1)'},{transform:`rotateY(92deg) scale(${lift})`,offset:.5},{transform:'rotateY(180deg) scale(1)'}],500,t-460,IO);
  const d=f.querySelector('.newdot');if(d){const col=KIT[it.kind].c;an(d,[{transform:'scale(0)'},{transform:'scale(2.3)',offset:.5},{transform:'scale(1)'}],420,t+120,'ease-out')}
  return f.querySelector('.av-front')};
 let front;
 if(!sec)front=card(items[0],cx,cy,W,HIT,{b:1.06,s:1.09,g:1.14,p:1.18,d:1.24,one:1.14}[k]);
 if(k==='b'){glow(K.c,170*sc,K.glow,HIT-60,1200);twinkle(cx+W*.33,cy-H*.37,54*sc,HIT+80,700)}
 if(k==='s'){glow(K.c,180*sc,K.glow,HIT-60,1300);sweep(front,HIT+40,620,.85);twinkle(cx+W*.33,cy-H*.37,40*sc,HIT+480)}
 if(k==='g'){glow(K.c,210*sc,K.glow,HIT-60,1700);rays('#ffcf5c',230*sc,.28,HIT-60,1900,26,12,.25);sweep(front,HIT+20,560,.8,'#fff6d0');sparks(34,['#ffe9a8','#ffcf5c','#ff9d3c','#fff'],HIT-40,110,215,1250)}
 if(k==='p'){glow(K.c,230*sc,K.glow,HIT-60,2100);rays('#6fa8ff',260*sc,.25,HIT-60,2300,30,14,.3);[0,170,340].forEach((d,i)=>ring(['#dbe9ff','#6fa8ff','#3f7bf0'][i],HIT-30+d,2.5+i*.25,1000,4));sweep(front,HIT+20,540,.85,'#e6f0ff');sparks(30,['#fff','#a9ccff','#6fa8ff'],HIT-20,130,240,1300,'dot',30);sweep(front,HIT+900,620,.5,'#cfe2ff')}
 if(k==='d'){flash('#fff',.42,HIT-50,520);glow('#a8f0ff',260*sc,.75,HIT-60,3300,.6);
  const pr=el('av-rays',at(cx,cy,860*sc,860*sc)+'background:conic-gradient('+Array.from({length:18},(_,i)=>{const a=i*20,c=['#8fe9ff','#ffa8e6','#fff3b0','#b0a8ff','#a8ffd8','#fff'][i%6];return `transparent ${a}deg,${c} ${a+5+i%3}deg,transparent ${a+11}deg`}).join(',')+')','',under);
  an(pr,[{opacity:0,transform:'scale(.25) rotate(0)'},{opacity:.62,transform:'scale(1) rotate(14deg)',offset:.16},{opacity:.42,transform:'scale(1.04) rotate(38deg)',offset:.75},{opacity:.3,transform:'scale(1.05) rotate(48deg)'}],3600,HIT-60,'linear');
  [0,200].forEach((d,i)=>ring(['#fff','#ffa8e6'][i],HIT-30+d,3.2,1200,4));sparks(46,['#fff','#a8f0ff','#ffb4e8','#c9d4ff'],HIT-20,120,300,2300,'shard',46);sweep(front,HIT+60,600,.95);sweep(front,HIT+1250,800,.8,'#ffd6f4');
  [[.42,-.42],[-.46,.24],[.5,.16],[-.36,-.5],[.1,.56]].forEach(([x,y],i)=>twinkle(cx+W*x*1.15,cy+H*y,(34+i%2*18)*sc,HIT+500+i*330,760))}
 if(k==='one'){flash(K.c,.42,HIT-40,520);glow(K.c,220*sc,K.glow,HIT-60,1700);rays(K.c,420*sc,.5,HIT-60,1500,18,20,0);sweep(front,HIT+60,600,.7);twinkle(cx,cy+H*.33,46*sc,HIT+420)}
 if(sec){
  const it=items[0],c=el('av-card',at(cx,cy,W,H),'',cards),f=el('av-face av-front2','',it.front,c),b=el('av-hold','','',c),whole=el('av-face','',it.back,b);front=f;
  an(c,[{opacity:0,transform:'scale(.7)'},{opacity:1,transform:'none'}],380,120);
  an(f,[{opacity:0},{opacity:1}],1,HIT,'linear');an(f,[{transform:'scale(1.3)'},{transform:'scale(1)'}],700,HIT);
  const sh=(t,n,x,r)=>{const q=[{transform:'none'}];for(let i=0;i<n;i++)q.push({transform:`translate(${(i%2?-1:1)*x}px,${(i%3-1)*x*.4}px) rotate(${(i%2?-1:1)*r}deg)`});q.push({transform:'none'});b.animate(q,{duration:n*46,delay:t,fill:'none',easing:'linear'})};
  sh(560,6,2.5,1);sh(1000,8,4,1.8);sh(1420,10,6.5,3);
  const cr=[['M100 146L72 112 80 84 52 40',600],['M100 146L134 128 128 96 158 62',1040],['M100 146L66 168 74 204 50 244',1060],['M100 146L138 176 130 214 152 262',1440],['M72 112L40 122 14 150',1460],['M134 128L164 138 188 152',1480],['M74 204L100 232 96 290',1520],['M80 84L106 52 100 8',1540]];
  const s=el('av-sw','',svgc(cr.map(([d])=>`<path d="${d}" class="av-crk" stroke="#8a5cff" stroke-width="15" opacity=".45"/><path d="${d}" class="av-crk" stroke="#fff" stroke-width="4.5"/>`).join('')),b);
  [...s.querySelectorAll('.av-crk')].forEach((p,i)=>{p.setAttribute('pathLength','1');an(p,[{strokeDashoffset:1},{strokeDashoffset:0}],220,cr[i>>1][1])});
  const leak=el('','position:absolute;border-radius:50%;'+at(cx,cy,430*sc,430*sc)+'background:radial-gradient(circle,#b79cff 0,#7a4dff88 35%,transparent 68%)','',under);an(leak,[{opacity:0},{opacity:.25,offset:.4},{opacity:1}],1350,560,'ease-in');
  an(b,[{opacity:1},{opacity:0}],1,HIT,'linear');
  /* the locked card itself breaks into pieces */
  const V=[[43,4],[100,4],[157,4],[177,77],[196,150],[177,223],[157,296],[100,296],[43,296],[23,223],[4,150],[23,77]],mid=V.map(([x,y])=>[100+(x-100)*(.42+R()*.2),146+(y-146)*(.42+R()*.2)]);
  V.forEach((v,i)=>{const n=(i+1)%12;[[[100,146],mid[i],mid[n]],[mid[i],v,V[n],mid[n]]].forEach((poly,q)=>{const mx=poly.reduce((a,p)=>a+p[0],0)/poly.length-100,my=poly.reduce((a,p)=>a+p[1],0)/poly.length-146,L=Math.hypot(mx,my)||1,d=(q?190:120)*(.8+R()*.5)*sc,e=el('av-card',at(cx,cy,W,H)+`clip-path:polygon(${poly.map(p=>`${p[0]/2}% ${p[1]/3}%`).join(',')});transform-origin:${50+mx/2}% ${48.7+my/3}%`,it.back,over);
   e.animate([{opacity:0},{opacity:0}],{duration:HIT,fill:'backwards'});an(e,[{opacity:1,transform:'none'},{opacity:1,transform:`translate(${mx/L*d*.7}px,${my/L*d*.7}px) rotate(${(R()-.5)*160}deg) scale(.9)`,offset:.4},{opacity:0,transform:`translate(${mx/L*d}px,${my/L*d+60*sc}px) rotate(${(R()-.5)*340}deg) scale(.55)`}],1050,HIT,'cubic-bezier(.1,.7,.4,1)').effect.updateTiming({fill:'forwards'})})});
  flash('#e9deff',.5,HIT-40,520);rays('#9a78ff',300*sc,.4,HIT,2200,26,14,.35);[0,190].forEach((d,i)=>ring(['#f0e8ff','#9a78ff'][i],HIT+d,2.9,1100,4));sparks(34,['#fff','#c9b4ff','#8f9dff'],HIT,130,260,1700,'shard',40);sweep(front,HIT+700,760,.7,'#efe6ff');twinkle(cx+W*.4,cy-H*.3,46*sc,HIT+900);twinkle(cx-W*.42,cy+H*.22,38*sc,HIT+1250)}
 const ty=cy+H/2+(o.gap||26);
 if(many){const h=el('av-txt',`left:0;top:${o.head}px;width:100%;--s:1`,`<b>${o.total||items.length} Achievements Earned</b>`);an(h,[{opacity:0},{opacity:1}],300,150,'linear');text(items[0],cx,ty,HIT+160,.9);
  items.slice(1).forEach((it,i)=>{const n=items.length-1,cw=Math.min(92,stage.clientHeight*.118),gapX=Math.min(150,(stage.clientWidth-16)/n),x=cx+(i-(n-1)/2)*gapX,y=o.y2,t=2050+i*420,fr=card(it,x,y,cw,t,1.1);const c=it.kind==='one'?GC[it.group]:KIT[it.kind].c;const g=el('','position:absolute;border-radius:50%;'+at(x,y,230,230)+`background:radial-gradient(circle,${c} 0,${c}66 35%,transparent 68%)`,'',under);an(g,[{opacity:0,transform:'scale(.4)'},{opacity:.6,transform:'scale(1)',offset:.3},{opacity:.25,transform:'scale(1)'}],1000,t-50);sweep(fr,t+40,520,.8);text({...it,how:'',kick:it.kind==='sec'?'Secret':it.kind==='one'?'Unlocked':it.kick.split(' ')[0]},x,y+cw*.75+12,t+120,n>2?.62:.7,gapX-4)})}
 else text(items[0],cx,ty,HIT+(k==='d'?420:sec?320:160),o.ts||1,Math.min(340,stage.clientWidth-24));
 const fin=many?3900:K.end;if(o.more){const m=el('av-txt',`left:0;top:${o.tap-30}px;width:100%;--s:1`,`<p>${o.more}</p>`);an(m,[{opacity:0},{opacity:1}],300,fin-900,'linear')}
 const tap=el('av-tap',`top:${o.tap}px`,'Tap to Continue');an(tap,[{opacity:0},{opacity:1}],400,fin-900,'linear');
 return fin;
}
 /* ---- what to show ---- */
 const T='bsgpd',N=ACH.TIERS,rank=it=>it.kind==='sec'?4.5:it.kind==='one'?3.5:T.indexOf(it.kind)+1;
 const dot=(s,n)=>{let k=0;return s.replace(/<circle cx="[\d.]+" cy="249" r="6\.8"[^>]*\/>/g,m=>++k===n?`<g class="newdot">${m}</g>`:m)};
 function item({id,lv,secret}){
  if(secret){const a=Object.assign({group:'secret'},secret);return {kind:'sec',front:medal(a,'on',100),back:medal(a,'hidden',100),kick:secret.extra?'Extra Secret Found':'Secret Achievement Found',name:esc(a.name),how:esc(a.how)}}
  const a=ACH.BY[id];if(!a)return null;
  if(!a.levels)return {kind:'one',group:a.group,front:medal(a,'on',100),back:medal(a,'lock',100),kick:'Achievement Unlocked',name:a.name,how:a.how};
  lv=Math.min(lv,a.levels.length);return {kind:T[lv-1],front:dot(medal(a,'on',100,lv),lv),back:lv>1?medal(a,'on',100,lv-1):medal(a,'lock',100,0),kick:`${N[lv-1]} Achievement`,name:a.name,how:a.say(a.levels[lv-1])};
 }
 /* each achievement once, at its highest new level, the highest first */
 const items=l=>{const top={};l.forEach(x=>{if(!top[x.id]||top[x.id].lv<x.lv)top[x.id]=x});return Object.values(top).map(item).filter(Boolean).sort((a,b)=>rank(b)-rank(a))};
 let open=[];
 const still=(stage,it,o,total)=>{   /* Reduce Motion: the finished card and its words, with a short fade */
  const t=o.y+o.w*.75+(o.gap||26);
  stage.innerHTML=`<div class="av-dim" style="opacity:.93"></div><div class="av-card" style="left:${stage.clientWidth/2-o.w/2}px;top:${o.y-o.w*.75}px;width:${o.w}px;height:${o.w*1.5}px">${it[0].front}</div><div class="av-txt" style="left:12px;right:12px;top:${t}px;--s:${o.ts||1}"><i style="color:${it[0].kind==='one'?GC[it[0].group]:it[0].kind==='sec'?'#b79cff':KIT[it[0].kind].c}">${it[0].kick}</i><b>${it[0].name}</b><p>${it[0].how}</p>${total>1?`<p>${it.slice(1).map(x=>x.name).join(', ')}${total>it.length?` and ${total-it.length} more`:''}</p>`:''}</div><div class="av-tap" style="top:${o.tap}px">Tap to Continue</div>`;
  stage.animate([{opacity:0},{opacity:1}],{duration:200,fill:'both'});return 200};
 /* seat: whose half at Table Top, or null for the whole screen. from: the screen it belongs to */
 function show(list,{seat=null,from,done}={}){
  let all=items(list);if(!all.length)return done&&done();
  const half=seat!=null&&document.querySelector(`#app section[data-seat="${seat}"]`),s=document.createElement('div');s.className='achv';s.setAttribute('role','button');
  const r=half?half.getBoundingClientRect():{left:0,top:0,width:innerWidth,height:innerHeight};
  s.style.cssText=`left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;if(half&&half.matches('.top'))s.classList.add('top');
  document.body.append(s);const h=r.height,me={s,from,seat};open.push(me);
  const next=()=>{
   const now=half?all.splice(0,1):all.splice(0,4),total=half?1:now.length+all.length;if(!half)all=[];
   s.innerHTML='';s.setAttribute('aria-label',now.map(x=>`${x.kick}: ${x.name}. ${x.how.replace(/[.]$/,'')}.`).join(' ')+' Tap to Continue');
   const o=half?{w:Math.min(104,h*.32),y:h*.295,gap:12,ts:.82,tap:h-26}:now.length>1?{w:Math.min(140,h*.19),y:h*.278,gap:20,head:Math.max(16,h*.058),y2:h*(h<700?.685:.715),tap:h-(h<700?30:40),total,more:total>now.length?`Plus ${total-now.length} more in Your Profile`:''}:{w:Math.min(170,h*.226),y:h*.404,tap:h-65};
   me.t=performance.now();me.fin=(Motion.calm()?still(s,now,o,total):play(s,now,o));me.hit=Motion.calm()?200:now[0].kind==='sec'?2100:1200};
  me.close=()=>{if(me.gone)return;me.gone=true;open=open.filter(x=>x!==me);s.style.pointerEvents='none';s.animate([{opacity:1},{opacity:0}],{duration:180,fill:'both'}).finished.finally(()=>s.remove());if(done)done()};
  me.tap=()=>{if(performance.now()-me.t<me.hit)return;if(half&&all.length)next();else me.close()};
  s.addEventListener('click',me.tap);next();
 }
 /* the table has moved on (the next game has started), so let it finish and then get out of the way */
 const moveOn=f=>open.forEach(x=>{if(f(x))setTimeout(()=>x.close(),Math.max(0,x.fin-(performance.now()-x.t)))});
 return {show,moveOn,get open(){return open.length}};
})();

/* ---------- when to show it ----------
   Called after every redraw. At Game Over and at the end of a night it asks the server what this player has just earned
   (or, at Table Top, uses what came back when the game was sent), then plays it once the pot has been paid out. */
const Ach=(()=>{
 const WAIT={over:1400,final:2000},calm=async()=>{for(let i=0;i<40&&(Motion.running||Motion.waiting());i++)await new Promise(r=>setTimeout(r,120))};   /* lets a close reveal, a knock-out or the pot finish first */
 let key='',pf='',shown=0;
 const over=()=>view==='game'&&st&&(st.screen==='final'||(st.game&&st.game.phase==='over'));
 const games=()=>st.night.games.length, fin=()=>st.screen==='final'?1:0;
 const mark=()=>{const l=(net.ach&&net.ach.news||[]).map(n=>n.id+'.'+n.lv);if(!l.length)return;net.ach.news=[];api('ach.seen',{seen:l},'player').catch(()=>{})};
 const news=()=>(net.ach&&net.ach.news||[]).map(n=>{const s=achSec(n.id);return s?Object.assign({},n,{secret:s}):n});
 async function online(k){
  const sid=net.sid,want=`${sid}:${games()}:${fin()}`;
  for(let i=0;i<5;i++){
   try{const r=await api('profile.get',{},'player');net.ach=r.profile.achievements||null}catch(e){}
   if(key!==k||net.ach===null)return;
   if(net.ach&&net.ach.upTo===want)break;
   await new Promise(r=>setTimeout(r,900))}
  const left=shown+WAIT[fin()?'final':'over']-performance.now();if(left>0)await new Promise(r=>setTimeout(r,left));await calm();
  if(key!==k||!over()||Unlock.open)return;
  if(document.hidden){key='';return}   /* looked at again when the phone is back */
  const l=news();if(l.length)Unlock.show(l,{from:'game',done:mark})}
 function table(k){
  const n=tt.night,a=n.ach;if(!a||a.n!==games()||a.fin!==fin())return;
  n.shown=n.shown||[];
  setTimeout(async()=>{await calm();if(key!==k||!over()||document.hidden){if(document.hidden)key='';return}
   [0,1].forEach(seat=>{const l=(a.seats[seat]||[]).filter(x=>!n.shown.includes(`${seat}:${x.id}.${x.lv}`));if(!l.length)return;
    l.forEach(x=>n.shown.push(`${seat}:${x.id}.${x.lv}`));Unlock.show(l,{seat,from:'game'})});saveTT()},Math.max(0,shown+WAIT[fin()?'final':'over']-performance.now()))}
 function tick(){
  const on=over();
  if(!on){if(key){key='';Unlock.moveOn(x=>x.from==='game')}}
  else if(mode==='online'){const k=`${net.sid}:${games()}:${fin()}`;if(k!==key&&net.view.me.role==='player'&&net.profile&&net.ach!==null){key=k;shown=performance.now();online(k)}}
  else{const a=tt.night.ach,k=`tt:${games()}:${fin()}`;if(k!==key){key=k;shown=performance.now();table(k)}else if(a&&!a.done&&a.n===games()){a.done=true;table(k)}}
  /* anything earned while this phone wasn't looking, such as a claimed night, plays on the Profile screen */
  if(view==='profile'&&net.profile&&!net.pfPage&&net.ach&&net.ach.news.length&&!Unlock.open){const p=net.ach.news.length+':'+net.profile.pid;
   if(p!==pf){pf=p;setTimeout(()=>{if(view==='profile'&&net.ach&&net.ach.news.length&&!Unlock.open)Unlock.show(news(),{from:'profile',done:()=>{pf='';mark()}});else pf=''},500)}}
  else if(view!=='profile'){pf='';Unlock.moveOn(x=>x.from==='profile')}}
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()});
 return {tick,sent(r,n,f){if(r&&r.unlocked){tt.night.ach={n,fin:f,seats:r.unlocked};tick()}}};
})();
