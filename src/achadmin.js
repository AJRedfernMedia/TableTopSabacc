/* ---------- ACHIEVEMENTS IN THE ADMIN PORTAL (v0.4.34) ----------
   tools/build.py puts this, with src/achievements.js and src/achart.js, into admin.html. View only.
   x is what the admin server sends for one player: got (each achievement's dates, one a level) and val (the running totals).
   extras are secrets outside every total, shown under their own heading.
   The secret ones (names, rules and artwork) come from the server too, never from this page, and stay covered until tapped. */
const ACHL=SabaccAchievements,ACH_HEADS={all:'Every Game',kessel:'Kessel Sabacc',shift:'Coruscant Shift',redlion:'Red Lion Shift',spike:'Corellian Spike',secret:'Secret Achievements'},ACH_COLS=['#e7a574','#cfd9de','#efbb45','#7fb2ff','#a8f0ff'],ACH_SEC='#b39bff';
document.body.insertAdjacentHTML('beforeend',ACH_DEFS);
const acLv=(x,id)=>((x.got||{})[id]||[]).length, acIn=g=>ACHL.LIST.filter(a=>a.group===g), acSecs=l=>(l||[]).map(s=>Object.assign({group:'secret'},s));
const acMed=(a,l,w)=>a.group==='secret'?medal(a,'on',w):a.levels?medal(a,l?'on':'lock',w,l):medal(a,l?'on':'lock',w), acHid=w=>medal({group:'secret'},'hidden',w);
const acDay=(t,time)=>{const d=new Date(t),n=new Date();return d.toDateString()===n.toDateString()?'Today'+(time?', '+d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}):''):d.toLocaleDateString('en-GB',Object.assign({day:'numeric',month:'short'},d.getFullYear()===n.getFullYear()?{}:{year:'numeric'}))};
const acBar=(f,c)=>`<span class="abar"><i style="width:${Math.round(100*Math.min(1,f))}%;background:${c}"></i></span>`;
const acTier=(a,l)=>l?`<em style="color:${a.levels?ACH_COLS[l-1]:'var(--teal)'}">${a.levels?ACHL.TIERS[l-1]:'Earned'}</em>`:'';
const acShown=id=>!!(S.achShow||{})[id];
/* one section, in the same card as the settings pages; opening one closes the last */
const acFold=(k,name,sum,body)=>{const o=(S.achOpen===undefined?'all':S.achOpen)===k;return `<div class="card afold"><button class="afh" data-a="ac-fold" data-g="${k}" aria-expanded="${o}"><h2>${name}</h2><span class="muted small">${sum}</span><svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${o?'m6 15 6-6 6 6':'m6 9 6 6 6-6'}"/></svg></button>${o?`<div class="afb">${body()}</div>`:''}</div>`};
/* everything earned, newest first: each achievement once for each player, at its highest level */
const acNews=(x,secs)=>ACHL.LIST.concat(acSecs(secs)).filter(a=>acLv(x,a.id)).map(a=>{const d=x.got[a.id];return {a,l:d.length,t:Date.parse(d[d.length-1]),r:a.levels?d.length:a.group==='secret'?4.5:3.5}});
const acSort=l=>l.sort((p,q)=>q.t-p.t||q.r-p.r);
const acCount=x=>({n:ACHL.LIST.filter(a=>acLv(x,a.id)).length,of:ACHL.LIST.length,l:ACHL.LIST.reduce((s,a)=>s+(a.levels?acLv(x,a.id):0),0),all:ACHL.LIST.reduce((s,a)=>s+(a.levels?a.levels.length:0),0)});
const acXtra='<div class="axtra"><span>Extra, Not in the Total</span></div>';
const acFound=(x,secs)=>(secs||[]).filter(s=>acLv(x,s.id)).length;

/* ---- one player's page ---- */
function achPlayer(d){
 const x=d.achievements;if(!x)return '';const secs=x.secrets,c=acCount(x),l=acSort(acNews(x,secs.concat(x.extras||[]))).slice(0,4);
 const near=ACHL.LIST.filter(a=>a.levels&&acLv(x,a.id)<a.levels.length&&(x.val||{})[a.id]).map(a=>({a,l:acLv(x,a.id),v:x.val[a.id],n:a.levels[acLv(x,a.id)]})).sort((p,q)=>q.v/q.n-p.v/p.n).slice(0,3);
 return `<h3>Achievements</h3><div class="dbox achs"><div class="rates"><div><b>${c.n}/${c.of}</b><span>Earned</span></div><div><b>${c.l}/${c.all}</b><span>Levels Reached</span></div><div><b>${acFound(x,secs)}/${secs.length}</b><span>Secrets Found</span></div></div>
  <h4>Latest</h4>${l.length?`<div class="arow">${l.map(({a,l,t})=>{const s=a.group==='secret';return `<div class="at">${s&&!acShown(a.id)?`<button data-a="ac-show" data-id="${esc(a.id)}" aria-label="Show this secret achievement">${acHid(56)}<b class="asec">Secret</b></button>`:`${acMed(a,l,56)}<b class="${s?'asec':''}">${esc(a.name)}</b>`}<small>${acDay(t)}</small></div>`}).join('')}</div>`:'<p class="muted small" style="margin:0">None yet.</p>'}
  ${near.length?`<h4>Closest to the Next Level</h4>${near.map(({a,l,v,n})=>`<div class="ar">${acMed(a,l,34)}<span class="an"><b>${a.name}</b>${acBar(v/n,ACH_COLS[l])}</span><span class="av">${v} of ${n}<small>for ${ACHL.TIERS[l]}</small></span></div>`).join('')}`:''}
  <button class="btn" style="width:100%;margin-top:12px;min-height:44px" data-a="ac-all">All Achievements</button></div>`;
}
function achPlayerAll(d){
 const x=d.achievements,secs=acSecs(x.secrets),found=secs.filter(s=>acLv(x,s.id)),extra=acSecs(x.extras).filter(s=>acLv(x,s.id));
 const row=a=>{const l=acLv(x,a.id),v=(x.val||{})[a.id]||0,n=a.levels&&a.levels[l];
  return `<div class="ar ${l?'':'off'}">${acMed(a,l,34)}<span class="an"><b>${a.name} ${acTier(a,l)}</b>${n?acBar(v/n,ACH_COLS[l]):`<small>${a.how}</small>`}</span><span class="av">${!a.levels?l?acDay(x.got[a.id][0]):'Not Yet':n?`${v} of ${n}<small>for ${ACHL.TIERS[l]}</small>`:`${v}<small>Top Level</small>`}</span></div>`};
 const srow=s=>{const o=acShown(s.id),t=`<span class="av">${acDay(x.got[s.id][0])}</span>`;return o?`<div class="ar">${acMed(s,1,34)}<span class="an"><b class="asec">${esc(s.name)}</b><small>${esc(s.how)}</small></span>${t}</div>`:`<button class="ar" data-a="ac-show" data-id="${esc(s.id)}">${acHid(34)}<span class="an"><b class="asec">Secret Achievement</b><small>Tap to Show</small></span>${t}</button>`};
 return `<div class="card stack achall"><div class="row" style="flex-wrap:nowrap"><button class="btn" data-a="ac-all-x">Back</button><h2 style="color:${esc(d.player.colour)};overflow-wrap:anywhere">${esc(d.player.name)}’s Achievements</h2></div>
 ${Object.keys(ACH_HEADS).map(g=>g==='secret'?acFold(g,ACH_HEADS[g],`${found.length} of ${secs.length}${extra.length?extra.length>1?` + ${extra.length} Extras`:' + Extra':''}`,()=>found.map(srow).join('')+(secs.length>found.length?`<p class="muted small" style="margin:8px 0 4px">${found.length?`${secs.length-found.length} not found yet.`:'None found yet.'}</p>`:'')+(extra.length?acXtra+extra.map(srow).join(''):''))
  :acFold(g,ACH_HEADS[g],`${acIn(g).filter(a=>acLv(x,a.id)).length} of ${acIn(g).length}`,()=>acIn(g).map(row).join(''))).join('')}</div>`;
}

/* ---- the Achievements page: every player together ---- */
function achV(){
 const d=S.data.ach;if(!d)return S.busy?'<p class="muted">Loading…</p>':'<p class="muted">Achievements can’t be shown just now. Try Reload.</p>';
 if(!d.on)return '<div class="card"><p class="muted" style="margin:0">The server doesn’t have achievements yet.</p></div>';
 const ps=d.players,secs=acSecs(d.secrets),extra=acSecs(d.extras),P=ps.length,has=id=>ps.filter(p=>acLv(p,id)),every=ACHL.LIST.concat(secs);
 const none=ACHL.LIST.filter(a=>!has(a.id).length),found=secs.filter(s=>has(s.id).length);
 const rec=acSort([].concat(...ps.map(p=>acNews(p,d.secrets.concat(d.extras||[])).map(e=>Object.assign(e,{p}))))).slice(0,6);
 const who=a=>`<div class="awho">${has(a.id).sort((p,q)=>acLv(q,a.id)-acLv(p,a.id)||((q.val||{})[a.id]||0)-((p.val||{})[a.id]||0)||p.name.localeCompare(q.name)).map(p=>`<div><b style="color:${esc(p.colour)}">${esc(p.name)}</b>${a.levels?acTier(a,acLv(p,a.id)):''}<span>${a.levels?(p.val||{})[a.id]||0:acDay(p.got[a.id][0])}</span></div>`).join('')}</div>`;
 const row=a=>{const n=has(a.id).length,top=Math.max(0,...ps.map(p=>acLv(p,a.id))),s=a.group==='secret',hid=s&&!acShown(a.id),o=!hid&&n&&S.achPick===a.id;
  return `<button class="ar ${n||s?'':'off'}" data-a="${hid?'ac-show':'ac-pick'}" data-id="${esc(a.id)}" ${hid||n?'':'disabled'} ${hid||!n?'':`aria-expanded="${!!o}"`}>${hid?acHid(34):acMed(a,top,34)}<span class="an">${s?`<b class="asec">${hid?'Secret Achievement':esc(a.name)}</b><small>${hid?'Tap to Show':esc(a.how)}</small>`:`<b>${a.name}</b>${acBar(P?n/P:0,'var(--teal)')}`}</span><span class="av">${n?`${n} of ${P}<small>${a.levels?`Best: ${ACHL.TIERS[top-1]}`:'players'}</small>`:'Nobody'}</span></button>${o?who(a):''}`};
 const tile=(b,t)=>`<div class="card stat"><b>${b}</b><span>${t}</span></div>`;
 return `<div class="grid ag">${tile(`${ps.filter(p=>every.some(a=>acLv(p,a.id))).length} of ${P}`,'Players with Achievements')}${tile(fmt(ps.reduce((s,p)=>s+every.filter(a=>acLv(p,a.id)).length,0)),'Earned in Total')}${tile(none.length,'Not Earned by Anyone')}${tile(`${found.length} of ${secs.length}`,'Secrets Found')}</div>
 <div class="asplit"><div class="stack"><div class="card"><h2 style="margin-bottom:4px">Latest</h2>${rec.length?rec.map(({a,l,t,p})=>{const s=a.group==='secret',hid=s&&!acShown(a.id),tag=hid?'button':'div';
   return `<${tag} class="ar" ${hid?`data-a="ac-show" data-id="${esc(a.id)}"`:''}>${hid?acHid(34):acMed(a,l,34)}<span class="an"><b style="color:${esc(p.colour)}">${esc(p.name)}</b><small>${hid?'Secret: Tap to Show':esc(a.name)+(a.levels?' · '+ACHL.TIERS[l-1]:'')}</small></span><span class="av"><small>${acDay(t,true)}</small></span></${tag}>`}).join(''):'<p class="muted" style="margin:0">None yet.</p>'}</div>
  ${none.length?acFold('none','Not Earned by Anyone',none.length,()=>none.map(a=>`<div class="ar off">${acMed(a,0,34)}<span class="an"><b>${a.name}</b><small>${ACH_HEADS[a.group]}: ${a.how}</small></span></div>`).join('')):''}</div>
 <div class="stack">${Object.keys(ACH_HEADS).map(g=>{const l=g==='secret'?secs:acIn(g);return acFold(g,ACH_HEADS[g],`${l.filter(a=>has(a.id).length).length} of ${l.length} earned`,()=>l.map(row).join('')+(g==='secret'&&extra.length?acXtra+extra.map(row).join(''):''))}).join('')}</div></div>`;
}
/* taps. A section stays under the finger when the one above it closes */
function achTap(a,el){
 const g=el.dataset.g,id=el.dataset.id;
 if(a==='ac-fold'){const y=el.getBoundingClientRect().top,open=S.achOpen===undefined?'all':S.achOpen;S.achOpen=open===g?null:g;render();
  const b=app.querySelector(`.afh[data-g="${g}"]`);scrollBy(0,b.getBoundingClientRect().top-y);b.focus({preventScroll:true});return}
 if(a==='ac-show')S.achShow=Object.assign({},S.achShow,{[id]:true});
 if(a==='ac-pick')S.achPick=S.achPick===id?null:id;
 if(a==='ac-all'||a==='ac-all-x'){S.sel.ach=a==='ac-all';S.achOpen='all';render();const c=app.querySelector(a==='ac-all'?'.achall':'.achs');if(c)c.scrollIntoView({block:'start'});scrollBy(0,-44);return}
 const y=scrollY;render();scrollTo(0,y);
}
const achReset=()=>{S.achShow={};S.achPick=null;S.achOpen='all'};
