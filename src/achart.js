/* ---------- ACHIEVEMENT CARDS (v0.4.33) ----------
   Every card is drawn here as SVG, from the app's own symbols. medal(a, state, width, level) gives one card:
   a stack (Bronze, Silver, Gold, Platinum or Diamond, with a dot for each level), a one-off (a dark steel
   frame with a gem) or a secret one (Kyber Crystal). A secret's emblem comes from the server (a.art).
   --M, --H and --D are the symbol's metal, highlight and dark colours; --V is the same metal for the card values. */
const {medal,ACH_DEFS,ACH_CARD}=(()=>{
const val=(n,x,y,w,c='var(--V,var(--M))')=>`<svg x="${x-w/2}" y="${y-w/2}" width="${w}" height="${w}" viewBox="0 0 1024 1024" overflow="visible"><use href="#ach-${n}" fill-rule="evenodd" style="fill:${c}"/></svg>`;
const ic=(n,w)=>`<svg x="${-w/2}" y="${-w/2}" width="${w}" height="${w}" viewBox="0 0 512 512"><use href="#i-${n}" style="color:var(--H)"/></svg>`;
const lion='<use href="#ach-lion" width="206" height="276"/>';
const CARD='M31.0,21.6Q34.7,4.0 52.7,4.0L147.3,4.0Q165.3,4.0 169.0,21.6L192.3,132.4Q196.0,150.0 192.3,167.6L169.0,278.4Q165.3,296.0 147.3,296.0L52.7,296.0Q34.7,296.0 31.0,278.4L7.7,167.6Q4.0,150.0 7.7,132.4Z';
const INNER='M43.4,32.8Q45.6,22.0 56.6,22.0L143.4,22.0Q154.4,22.0 156.6,32.8L177.8,139.2Q180.0,150.0 177.8,160.8L156.6,267.2Q154.4,278.0 143.4,278.0L56.6,278.0Q45.6,278.0 43.4,267.2L22.2,160.8Q20.0,150.0 22.2,139.2Z';
const M='fill="var(--M)"',D='fill="var(--D)"',H='fill="var(--H)"';
const S=(w,c='M')=>`fill="none" stroke="var(--${c})" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
const T=(t,y,s,c='M')=>`<text x="0" y="${y}" text-anchor="middle" font-family="Oxanium" font-weight="800" font-size="${s}" fill="var(--${c})">${t}</text>`;
const pol=(r,a)=>[+(r*Math.sin(a*Math.PI/180)).toFixed(2),+(-r*Math.cos(a*Math.PI/180)).toFixed(2)];
const star=(x,y,r,k=.42,n=5)=>`<path ${M} d="M${Array.from({length:2*n},(_,i)=>{const p=pol(i%2?r*k:r,i*180/n);return (x+p[0]).toFixed(1)+' '+(y+p[1]).toFixed(1)}).join('L')}Z"/>`;
const ring=(n,f)=>Array.from({length:n},(_,i)=>f(i*360/n,i)).join('');
/* a small copy of the card shape, h high */
const mini=(x,y,h,rot,body='',f='M')=>`<g transform="translate(${x} ${y}) rotate(${rot}) scale(${h/292}) translate(-100 -150)"><path d="${CARD}" fill="var(--W,var(--${f}))" stroke="var(--D)" stroke-width="16"/>${body}</g>`;
const inCard=(n,w=130)=>`<g transform="translate(100 150)">${val(n,0,0,w,'var(--D)')}</g>`;
const pipDie=(x,y,w,rot,p)=>{const o={tl:[-1,-1],tr:[1,-1],bl:[-1,1],br:[1,1],c:[0,0]};return `<g transform="translate(${x} ${y}) rotate(${rot})"><rect x="${-w/2}" y="${-w/2}" width="${w}" height="${w}" rx="${w*.2}" ${M}/>${p.map(k=>`<circle cx="${o[k][0]*w*.25}" cy="${o[k][1]*w*.25}" r="${w*.1}" ${D}/>`).join('')}</g>`};
const coin=(x,y,rx)=>`<path ${M} stroke="var(--D)" stroke-width="3.5" d="M${x-rx} ${y}v9a${rx} ${rx*.34} 0 0 0 ${2*rx} 0v-9z"/><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${rx*.34}" ${H} stroke="var(--D)" stroke-width="3.5"/>`;
const stack=(x,y,rx,n)=>Array.from({length:n},(_,i)=>coin(x,y-i*11,rx)).join('');
const bust=(x,y,s)=>`<g transform="translate(${x} ${y}) scale(${s})"><circle cy="-17" r="13" ${M}/><path ${M} d="M-24 23C-23 4-13-1 0-1S23 4 24 23Z"/></g>`;
const laurel=[-1,1].map(s=>`<g transform="scale(${s} 1)">${[168,143,118,93,68,43].map((t,i)=>{const p=pol(40,t);return `<ellipse rx="5.6" ry="11.5" transform="translate(${p[0]} ${p[1]}) rotate(${t-22})" ${M}/>`}).join('')}</g>`).join('');
const gem='<path d="M100 105 134 150 100 195 66 150Z" fill="var(--D)"/>';
const G={
'winning-hand':n=>`${laurel}${T(n,n>99?12:16,n>99?30:n>9?39:54)}`,
'night-champion':`<path ${M} d="M-44-24-25-2 0-38 25-2 44-24 35 24H-35Z"/><rect x="-35" y="30" width="70" height="11" rx="3" ${M}/><circle cx="-45" cy="-29" r="6" ${M}/><circle cx="45" cy="-29" r="6" ${M}/><circle cy="-43" r="6.5" ${M}/><path ${D} d="M0-4 9 8 0 20-9 8Z"/>`,
'regular':n=>`<rect x="-39" y="-34" width="78" height="76" rx="9" ${M}/><path ${D} d="M-31-12H31V30a4 4 0 0 1-4 4H-27a4 4 0 0 1-4-4Z"/><path ${S(8)} d="M-19-42v14M19-42v14"/>${T(n,n>99?23:26,n>99?29:39)}`,
'double-up':n=>`${stack(-19,34,22,3)}${stack(22,34,22,6)}<text x="-18" y="-10" text-anchor="middle" font-family="Oxanium" font-weight="800" font-size="31" ${M}>${n}×</text>`,
'old-rivals':`${bust(-27,19,1)}${bust(27,19,1)}<path ${M} stroke="var(--D)" stroke-width="3" d="M7-50-13-19H-1L-7 6 14-27H2Z"/>`,
'full-table':`<path ${M} d="M-15-26H15L30 0 15 26H-15L-30 0Z"/><path ${S(3,'D')} d="M-11-19H11L22 0 11 19H-11L-22 0Z"/>${ring(6,a=>{const p=pol(41,a+0);return `<circle cx="${p[0]}" cy="${p[1]}" r="8" ${M}/>`})}`,
'all-rounder':`<g ${M}><path d="M-4-4H-43A39 39 0 0 1-4-43Z"/><path d="M4-4V-43A39 39 0 0 1 43-4Z"/><path d="M-4 4V43A39 39 0 0 1-43 4Z"/><path d="M4 4H43A39 39 0 0 1 4 43Z"/></g><circle cx="-18" cy="-18" r="8.5" ${D}/><path ${D} d="M18-28 28-10H8Z"/><rect x="-26" y="10" width="16" height="16" ${D}/>${`<path ${D} d="M18 7 27 18 18 29 9 18Z"/>`}`,
'winning-streak':n=>`<path ${M} d="M4-50C8-30 36-18 36 12 36 34 20 47 0 47S-36 34-36 12C-36-4-26-13-21-26-14-20-11-14-10-7-1-18 5-32 4-50Z"/>${T(n,n>9?32:34,n>9?38:48,'D')}`,
'cheap-shot':`${mini(-18,3,80,-10,inCard('dice-6',190))}${mini(18,3,80,10,inCard('dice-6',190),'H')}`,
'double-agent':`${val('imposter',0,0,108)}`,
'prime-time':`${ic('prime-sabacc',104)}${star(0,2,21)}`,
'pure-class':`${val('sylop',0,0,106)}`,
'on-a-roll':`${mini(-27,2,62,-10,gem)}${mini(27,2,62,10,gem)}${mini(0,1,66,0,gem,'H')}`,
'last-chip':`<circle r="40" ${M}/>${ring(6,a=>`<rect x="-7" y="-42" width="14" height="13" ${D} transform="rotate(${a})"/>`)}<circle r="25" ${S(3.5,'D')}/>${T('1',13,36,'D')}`,
'flawless':`<path ${M} d="M-27-34H27L46-9 0 43-46-9Z"/><path ${S(3.5,'D')} d="M-45-9H45M-27-33-16-9 0 41 16-9 27-33M-16-9 0-33 16-9"/>`,
'card-collector':n=>`${[-2,2,-1,1,0].map(i=>`<g transform="translate(0 44) rotate(${i*15})">${mini(0,-46,62,0,i?'':`<text x="100" y="190" text-anchor="middle" font-family="Oxanium" font-weight="800" font-size="112" fill="var(--D)">${n}</text>`,i%2?'H':'M')}</g>`).join('')}`,
'cold-stare':`<path ${M} d="M-50 0C-32-29 32-29 50 0 32 29-32 29-50 0Z"/><circle r="19" ${D}/><circle r="12" ${M}/><path ${D} d="M0-13 4 0 0 13-4 0Z"/><path ${S(6)} d="M-36-29-8-37M36-29 8-37"/>`,
'bullseye':`<circle r="42" ${M}/><circle r="32" ${D}/><circle r="22" ${M}/><circle r="12" ${D}/><path ${S(6)} d="M0 0 38-38"/><path ${M} stroke="var(--D)" stroke-width="2.5" d="M26-38 40-52 42-42 52-40 38-26 28-28Z"/>`,
'suits-you':`<path ${M} d="M0-46 25-4H-25Z"/><circle cx="-24" cy="23" r="20" ${M}/><rect x="6" y="5" width="37" height="37" ${M}/>`,
'clean-sweep':`<path ${S(7)} d="M35-46 2 1"/><path ${M} d="M-9-7 15 10 8 20-16 3Z"/><path ${M} d="M-20 7 5 25C2 38-8 45-20 46L-46 27C-35 25-26 18-20 7Z"/><path ${S(3,'D')} d="M-14 18-27 36M-5 25-15 42"/><g>${star(28,24,11,.3,4)}${star(-22,-26,13,.3,4)}${star(42,2,7,.3,4)}</g>`,
'steady-paw':`<path ${M} d="M0-4C17-4 33 17 31 31 29 44 13 41 0 38-13 41-29 44-31 31-33 17-17-4 0-4Z"/><ellipse cx="-37" cy="-4" rx="9" ry="13" transform="rotate(-22 -37 -4)" ${M}/><ellipse cx="37" cy="-4" rx="9" ry="13" transform="rotate(22 37 -4)" ${M}/><ellipse cx="-14" cy="-27" rx="9.5" ry="14.5" transform="rotate(-7 -14 -27)" ${M}/><ellipse cx="14" cy="-27" rx="9.5" ry="14.5" transform="rotate(7 14 -27)" ${M}/>`,
'on-your-feet':`${pipDie(-17,0,32,-8,['tl','tr','c','bl','br'])}${pipDie(18,0,32,8,['tl','tr','c','bl','br'])}<path ${S(6)} d="M-39-17A43 43 0 0 1 36-24M39 17A43 43 0 0 1-36 24"/><path ${M} d="M43-38V-16L22-20ZM-43 38V16L-22 20Z"/>`,
'lions-share':`${stack(0,38,19,7)}${stack(-33,38,13,2)}${stack(33,38,13,1)}<path ${M} d="M-17-54-9-45 0-57 9-45 17-54 13-37H-13Z"/>`,
'pride-leader':`<g transform="scale(.74) translate(-103 -138)">${lion}</g>`,
'zero-hero':`<path fill-rule="evenodd" ${M} d="M0-45C23-45 34-27 34 0S23 45 0 45-34 27-34 0-23-45 0-45ZM0-31C-14-31-19-18-19 0S-14 31 0 31 19 18 19 0 14-31 0-31Z"/>${star(0,0,14,.42,4)}`,
'know-hands':`<path ${M} d="M-3-25C-15-36-32-37-47-32V31C-32 26-15 28-3 38Z"/><path ${M} d="M3-25C15-36 32-37 47-32V31C32 26 15 28 3 38Z"/>${`<g ${S(4,'D')}><path d="M-38-17c9-2 18-1 26 4M-38-2c9-2 18-1 26 4M-38 13c9-2 18-1 26 4"/></g>`}<path ${D} d="M25-15 35 2 25 19 15 2Z"/>`,
'jackpot':`${coin(-15,-19,15)}${coin(16,-17,15)}${coin(0,-31,15)}<path ${M} stroke="var(--D)" stroke-width="3" d="M-44-9H44C45 16 32 40 20 44H-20C-32 40-45 16-44-9Z"/><path ${S(4,'D')} d="M-37 4H37"/><path ${D} d="M0 12 9 24 0 36-9 24Z"/>`,
'pure-luck':`${mini(-18,3,80,-10,inCard('sylop',150))}${mini(18,3,80,10,inCard('sylop',150),'H')}`
};
const FACE={all:['#136065','#07282c'],kessel:['#7a4a10','#33200a'],shift:['#24508c','#0d2140'],redlion:['#8a1b2a','#380a12'],spike:['#3f6b22','#172b0c'],lock:['#12383c','#0a2529']};
const MET={b:['#ffd9b8','#d98a50','#7d4019'],s:['#ffffff','#b4c3cb','#5f707a'],g:['#fff3c4','#efbb45','#946412'],l:['#45706f','#32595a','#24474a']};
Object.assign(MET,{p:['#d3e6ff','#6fa8ff','#2a58b8'],d:['#ffffff','#a8f0ff','#ff9fe0']});
/* one-offs: a gunmetal frame with an enamel band in the game's colour, a sunburst face and a gem at the foot. [light, mid, deep] */
const ENA={all:['#b6fff3','#2fd3c0','#0b6d66'],kessel:['#ffe2b0','#ff9d3c','#8f4308'],shift:['#d2e8ff','#4f9dff','#153f92'],redlion:['#ffd0cf','#ff525d','#8a0f1e'],spike:['#e6ffc4','#8fe04a','#2f6b12']};
const lg=(id,st,x=[0,0,0,1],u='')=>`<linearGradient id="${id}" ${u} x1="${x[0]}" y1="${x[1]}" x2="${x[2]}" y2="${x[3]}">${st.map(([o,c,q])=>`<stop offset="${o}" stop-color="${c}"${q!=null?` stop-opacity="${q}"`:''}/>`).join('')}</linearGradient>`;
const rg=(id,st,x='cx=".5" cy=".5" r=".5"')=>`<radialGradient id="${id}" ${x}>${st.map(([o,c,q])=>`<stop offset="${o}" stop-color="${c}"${q!=null?` stop-opacity="${q}"`:''}/>`).join('')}</radialGradient>`;
const SHAPE=(x,y)=>`transform="translate(100 150) scale(${x} ${y}) translate(-100 -150)"`;
/* ---- the secret ones: Kyber Crystal, a frame cut into facets between two six-sided outlines ---- */
const Q=`<text x="0" y="31" text-anchor="middle" font-family="Oxanium" font-weight="800" font-size="88" ${M}>?</text>`;
const U='gradientUnits="userSpaceOnUse"';
const O=[[43,4],[157,4],[196,150],[157,296],[43,296],[4,150]],I=[[55,30],[145,30],[172,150],[145,270],[55,270],[28,150]];
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const facets=dim=>{const c=dim?['#4b3f86','#2c2458','#6a5cae','#382e6c','#241c4a']:['#b9a4ff','#5a3fd0','#f1ecff','#7f8dff','#3a2597'];let k=0;
 const t=(...p)=>`<path d="M${p.map(q=>q.map(v=>v.toFixed(1))).join('L')}Z" fill="${c[(k*3+(k>>2))%5]}" stroke="${dim?'#8377c4':'#fff'}" stroke-width=".9" stroke-opacity="${dim?.35:.6}" stroke-linejoin="round" data-k="${k++}"/>`;
 return O.map((o,i)=>{const o2=O[(i+1)%6],a=I[i],b=I[(i+1)%6],long=i%3!==0,m=mix(o,o2,.5),x=mix(a,b,long?.3:.5),y=mix(a,b,.7);
  return long?t(o,a,x)+t(o,x,m)+t(m,x,y)+t(m,y,o2)+t(o2,y,b):t(o,a,x)+t(o,x,o2)+t(o2,x,b)}).join('').replace(/ data-k="\d+"/g,'')};
const IN='M'+I.map(p=>p.join(' ')).join('L')+'Z';
const KYBER=`<style>.kygl *{stroke:var(--G);stroke-width:var(--gw);stroke-linejoin:round;stroke-linecap:round;fill:none}</style>`
+rg('ky-face',[[0,'#3d2b96'],[.45,'#191048'],[1,'#080518']],'cx=".5" cy=".47" r=".7"')+rg('kd-face',[[0,'#211a4a'],[1,'#090617']],'cx=".5" cy=".47" r=".7"')
+rg('ky-glow',[[0,'#a99bff',.75],[.5,'#6f4dff',.28],[1,'#5a35ff',0]])
+lg('ky-sym',[[0,'#ffffff'],[.5,'#f1edff'],[1,'#a9b0ff']],[-10,-50,10,50],U)+lg('kd-sym',[[0,'#a79ae0'],[1,'#5f52a8']],[-10,-40,10,40],U)
+`<clipPath id="kc"><path d="${CARD}"/></clipPath><clipPath id="ky-c"><path d="${IN}"/></clipPath>`;
const kyber=(sym,on)=>{
 const at=`transform="translate(100 146) scale(${on?1.12:1.2})"`;
 const gl=on?`<g class="kygl" ${at} opacity=".13" style="--G:#8f6bff;--gw:22px">${sym}</g><g class="kygl" ${at} opacity=".26" style="--G:#7a6bff;--gw:9px">${sym}</g>`:`<g class="kygl" ${at} opacity=".18" style="--G:#7a5cff;--gw:12px">${sym}</g>`;
 return `${on?`<path d="${CARD}" fill="none" stroke="#7d5cff" stroke-width="16" opacity=".22"/>`:''}<path d="${CARD}" fill="#2a1a70"/><g clip-path="url(#kc)">${facets(!on)}</g><path d="${IN}" fill="url(#${on?'ky':'kd'}-face)" stroke="${on?'#e9e4ff':'#7468b8'}" stroke-width="2" stroke-linejoin="round"/><g clip-path="url(#ky-c)">${on?`<path d="M28 150 55 30 100 146ZM172 150 145 270 100 146Z" fill="#8f86ff" opacity=".13"/><path d="M145 30 172 150 100 146ZM55 270 28 150 100 146Z" fill="#000" opacity=".16"/><circle cx="100" cy="146" r="95" fill="url(#ky-glow)"/>`:''}${gl}</g><g style="--M:url(#${on?'ky':'kd'}-sym);--H:${on?'#cfc8ff':'#7468b8'};--D:${on?'#33218a':'#120c2e'}" ${at}>${sym}</g>`;
};
const XDEF=Object.entries(MET).map(([k,[a,b]])=>lg('sv-'+k,k==='d'?[[0,'#9deeff'],[.45,'#fff'],[1,'#ffb9ea']]:[[0,a],[1,b]],[200,60,800,960],'gradientUnits="userSpaceOnUse"')).join('')+KYBER+`<clipPath id="ac"><path d="${CARD}" ${SHAPE(.9,.935)}/></clipPath>`
+`<clipPath id="ac2"><path d="${CARD}" ${SHAPE(.82,.878)}/></clipPath>`+Object.entries(ENA).map(([k,v])=>rg('ah-'+k,[[0,v[1],.45],[1,v[1],0]])).join('')+lg('ag-gun',[[0,'#dfe8ec'],[.18,'#7d8a91'],[.4,'#3a454b'],[.55,'#93a1a8'],[.75,'#323c42'],[1,'#151b1f']],[0,0,1,1])
+Object.entries(ENA).map(([k,[a,b,c]])=>lg('ae-'+k,[[0,a],[.4,b],[1,c]],[0,0,1,1])+lg('av-'+k,[[0,'#fff'],[.45,a],[1,b]],[200,60,800,960],'gradientUnits="userSpaceOnUse"')+lg('aw-'+k,[[0,'#fff'],[.5,a],[1,b]],[40,0,160,300],'gradientUnits="userSpaceOnUse"')+lg('ay-'+k,[[0,'#fff'],[.45,a],[1,b]],[-22,-48,22,48],'gradientUnits="userSpaceOnUse"')).join('');
const DEFS=`<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${Object.entries(FACE).map(([k,[a,b]])=>`<radialGradient id="af-${k}" cx=".5" cy=".42" r=".7"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`).join('')}${Object.entries(MET).filter(([k])=>k!=='d').map(([k,[a,b,c]])=>`<linearGradient id="am-${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".35" stop-color="${b}"/><stop offset=".55" stop-color="${a}"/><stop offset="1" stop-color="${c}"/></linearGradient><linearGradient id="as-${k}" gradientUnits="userSpaceOnUse" x1="-30" y1="-50" x2="30" y2="50"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`).join('')}<linearGradient id="am-d" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".22" stop-color="#8fe9ff"/><stop offset=".42" stop-color="#fff"/><stop offset=".62" stop-color="#ffa8e6"/><stop offset=".8" stop-color="#fff"/><stop offset="1" stop-color="#8fe9ff"/></linearGradient><linearGradient id="as-d" gradientUnits="userSpaceOnUse" x1="-40" y1="-45" x2="40" y2="45"><stop offset="0" stop-color="#9deeff"/><stop offset=".45" stop-color="#fff"/><stop offset="1" stop-color="#ffb9ea"/></linearGradient>${XDEF}</defs></svg>`;
/* state: on, lock, hidden. lv: levels earned in a stack: Bronze, Silver, Gold, Platinum, Diamond */
const spark=(x,y,r)=>`<path fill="#fff" d="M${x} ${y-r}Q${x} ${y} ${x+r} ${y} ${x} ${y} ${x} ${y+r} ${x} ${y} ${x-r} ${y} ${x} ${y} ${x} ${y-r}Z"/>`;
function medal(a,state='on',w=62,lv=9){
 const open=v=>`<svg class="medal" viewBox="0 0 200 300" width="${w}" height="${w*1.5}" aria-hidden="true" style="${v}">`, sym=G[a.id];
 const art=y=>`<g transform="translate(100 ${y}) scale(1.3)">${typeof sym==='function'?sym(a.levels[Math.max(0,Math.min(lv,a.levels.length)-1)]):sym}</g>`;
 if(!a.levels){
  const face=f=>`<path d="${CARD}" ${SHAPE(.9,.935)} fill="url(#${f})"/>`;
  if(a.group==='secret'){
   return open('overflow:visible')+kyber(state==='on'?a.art:Q,state==='on')+'</svg>'}
  const on=state==='on',g=a.group,[l,c,k]=ENA[g];
  const rays=Array.from({length:20},(_,i)=>{const p=pol(190,i*18-4),q=pol(190,i*18+4);return `<path d="M100 143l${p}L${100+q[0]} ${143+q[1]}Z"/>`}).join('');
  const gemAt=`<path d="M100 233 111 249 100 265 89 249Z" fill="${on?`url(#ae-${g})`:'none'}" stroke="${on?'#fff':'#4b7674'}" stroke-width="${on?1.6:2.4}"/>${on?`<path d="M100 233 104 249 100 265 96 249Z" fill="#fff" opacity=".45"/><path d="M80 249H44M120 249H156" stroke="${c}" stroke-width="2.5" opacity=".8"/>`:''}`;
  if(!on)return open(`--M:#5d8a87;--H:#4b7674;--D:${FACE.lock[1]}`)+`<path d="${CARD}" fill="url(#am-l)"/>${face('af-lock')}<path d="${INNER}" ${SHAPE(.93,.955)} fill="none" stroke="#2b5355" stroke-width="2.5" opacity=".6"/>${art(138)}${gemAt}</svg>`;
  return open(`--M:url(#ay-${g});--V:url(#av-${g});--W:url(#aw-${g});--H:${c};--D:${FACE[g][1]}`)+`<path d="${CARD}" fill="url(#ag-gun)"/><path d="${CARD}" ${SHAPE(.93,.953)} fill="#0a0f12"/><path d="${CARD}" ${SHAPE(.91,.94)} fill="url(#ae-${g})"/><path d="${CARD}" ${SHAPE(.83,.885)} fill="#0006"/><path d="${CARD}" ${SHAPE(.82,.878)} fill="url(#af-${g})"/><g clip-path="url(#ac2)" fill="${c}" opacity=".2">${rays}</g><circle cx="100" cy="143" r="70" fill="url(#ah-${g})"/><g style="--V:#000;--W:#000;--M:#000;--H:#000;--D:#000" opacity=".4" transform="translate(3 6)">${art(138)}</g>${art(138)}${gemAt}</svg>`}
 const N=a.levels.length;lv=Math.min(lv,N);const on=lv>0,t=on?'bsgpd'[lv-1]:'l',f=on?a.group:'lock',hi=on?MET[t][1]:'#4b7674',dia=t==='d';
 const pips=a.levels.map((_,i)=>{const x=(100+(i-(N-1)/2)*18.5).toFixed(1);return i<lv?`<circle cx="${x}" cy="249" r="6.8" fill="${hi}"/>`:`<circle cx="${x}" cy="249" r="5.6" fill="none" stroke="${hi}" stroke-width="2.4"/>`}).join('');
 if(on){
  const c=ENA[a.group][1],rays=Array.from({length:20},(_,i)=>{const p=pol(190,i*18-4),q=pol(190,i*18+4);return `<path d="M100 143l${p}L${100+q[0]} ${143+q[1]}Z"/>`}).join('');
  return open(`--M:url(#as-${t});--V:url(#sv-${t});--H:${hi};--D:${FACE[f][1]}`)+`<path d="${CARD}" fill="url(#am-${t})"/><path d="${CARD}" ${SHAPE(.9,.935)} fill="url(#af-${f})"/><g clip-path="url(#ac)" fill="${c}" opacity=".17">${rays}</g><circle cx="100" cy="143" r="74" fill="url(#ah-${f})" opacity=".8"/><path d="${INNER}" ${SHAPE(.93,.955)} fill="none" stroke="${hi}" stroke-width="${t==='p'||dia?5:2.5}" opacity="${t==='p'||dia?.95:.6}"/><g style="--V:#000;--W:#000;--M:#000;--H:#000;--D:#000" opacity=".42" transform="translate(3 6)">${art(143)}</g>${art(143)}${pips}${dia?spark(160,38,30)+spark(28,214,20):''}</svg>`}
 return open(`--M:${on?`url(#as-${t})`:'#5d8a87'};--H:${hi};--D:${FACE[f][1]}`)+`<path d="${CARD}" fill="url(#am-${t})"/><path d="${CARD}" transform="translate(100 150) scale(.9 .935) translate(-100 -150)" fill="url(#af-${f})"/><path d="${INNER}" transform="translate(100 150) scale(.93 .955) translate(-100 -150)" fill="none" stroke="${on?hi:'#2b5355'}" stroke-width="${t==='p'||dia?5:2.5}" opacity="${t==='p'||dia?.95:.6}"/>${art(143)}${pips}${dia?spark(160,38,30)+spark(28,214,20):''}</svg>`;
}
return {medal,ACH_DEFS:DEFS,ACH_CARD:CARD};
})();
