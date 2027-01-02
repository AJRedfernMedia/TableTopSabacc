/* ---------- ACHIEVEMENTS IN THE ADMIN PORTAL (v0.4.34, the gallery v0.4.41) ----------
   tools/build.py puts this, with src/achievements.js and src/achart.js, into admin.html. View only.
   x is what the admin server sends for one player: got (each achievement's dates, one a level) and val (the running totals).
   extras are secrets outside every total, shown under their own heading.
   The secret ones (names, rules and artwork) come from the server too, never from this page. They are shown in full here: only players see them covered. */
const ACHL=SabaccAchievements,ACH_HEADS={all:'Every Game',kessel:'Kessel Sabacc',shift:'Coruscant Shift',redlion:'Red Lion Shift',spike:'Corellian Spike',secret:'Secret Achievements'},ACH_COLS=['#e7a574','#cfd9de','#efbb45','#7fb2ff','#a8f0ff'],ACH_SEC='#b39bff';
document.body.insertAdjacentHTML('beforeend',ACH_DEFS);
const acLv=(x,id)=>((x.got||{})[id]||[]).length, acIn=g=>ACHL.LIST.filter(a=>a.group===g), acSecs=l=>(l||[]).map(s=>Object.assign({group:'secret'},s));
const acMed=(a,l,w)=>a.group==='secret'?medal(a,'on',w):a.levels?medal(a,l?'on':'lock',w,l):medal(a,l?'on':'lock',w);
const acDay=(t,time)=>{const d=new Date(t),n=new Date();return d.toDateString()===n.toDateString()?'Today'+(time?', '+d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}):''):d.toLocaleDateString('en-GB',Object.assign({day:'numeric',month:'short'},d.getFullYear()===n.getFullYear()?{}:{year:'numeric'}))};
const acBar=(f,c)=>`<span class="abar"><i style="width:${Math.round(100*Math.min(1,f))}%;background:${c}"></i></span>`;
const acTier=(a,l)=>l?`<em style="color:${a.levels?ACH_COLS[l-1]:'var(--teal)'}">${a.levels?ACHL.TIERS[l-1]:'Earned'}</em>`:'';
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
  <h4>Latest</h4>${l.length?`<div class="arow">${l.map(({a,l,t})=>{const s=a.group==='secret';return `<div class="at">${acMed(a,l,56)}<b class="${s?'asec':''}">${esc(a.name)}</b><small>${acDay(t)}</small></div>`}).join('')}</div>`:'<p class="muted small" style="margin:0">None yet.</p>'}
  ${near.length?`<h4>Closest to the Next Level</h4>${near.map(({a,l,v,n})=>`<div class="ar">${acMed(a,l,34)}<span class="an"><b>${a.name}</b>${acBar(v/n,ACH_COLS[l])}</span><span class="av">${v} of ${n}<small>for ${ACHL.TIERS[l]}</small></span></div>`).join('')}`:''}
  <button class="btn" style="width:100%;margin-top:12px;min-height:44px" data-a="ac-all">All Achievements</button></div>`;
}
function achPlayerAll(d){
 const x=d.achievements,secs=acSecs(x.secrets),found=secs.filter(s=>acLv(x,s.id)),extras=acSecs(x.extras),extra=extras.filter(s=>acLv(x,s.id));
 const row=a=>{const l=acLv(x,a.id),v=(x.val||{})[a.id]||0,n=a.levels&&a.levels[l];
  return `<div class="ar ${l?'':'off'}">${acMed(a,l,34)}<span class="an"><b>${a.name} ${acTier(a,l)}</b>${n?acBar(v/n,ACH_COLS[l]):`<small>${a.how}</small>`}</span><span class="av">${!a.levels?l?acDay(x.got[a.id][0]):'Not Yet':n?`${v} of ${n}<small>for ${ACHL.TIERS[l]}</small>`:`${v}<small>Top Level</small>`}</span></div>`};
 const srow=s=>{const l=acLv(x,s.id);return `<div class="ar ${l?'':'off dim'}">${acMed(s,1,34)}<span class="an"><b class="asec">${esc(s.name)}</b><small>${esc(s.how)}</small></span><span class="av">${l?acDay(x.got[s.id][0]):'Not Yet'}</span></div>`};
 return `<div class="card stack achall"><div class="row" style="flex-wrap:nowrap"><button class="btn" data-a="ac-all-x">Back</button><h2 style="color:${esc(d.player.colour)};overflow-wrap:anywhere">${esc(d.player.name)}’s Achievements</h2></div>
 ${Object.keys(ACH_HEADS).map(g=>g==='secret'?acFold(g,ACH_HEADS[g],`${found.length} of ${secs.length}${extra.length?extra.length>1?` + ${extra.length} Extras`:' + Extra':''}`,()=>secs.map(srow).join('')+(extras.length?acXtra+extras.map(srow).join(''):''))
  :acFold(g,ACH_HEADS[g],`${acIn(g).filter(a=>acLv(x,a.id)).length} of ${acIn(g).length}`,()=>acIn(g).map(row).join(''))).join('')}</div>`;
}

/* ---- the Achievements page: a gallery of every achievement, with who has each one ---- */
const ACH_CHIPS=[['all','All'],['g-all','Every Game'],['g-kessel','Kessel'],['g-shift','Coruscant'],['g-redlion','Red Lion'],['g-spike','Spike'],['g-secret','Secrets'],['none','Nobody Yet']];
/* a player's initial in their colour; two characters where another player's name starts the same */
const acIni=(p,ps)=>{const c=n=>Array.from(n.replace(/[^\p{L}\p{N}]/gu,'')||n),a=c(p.name),two=ps.some(q=>q.id!==p.id&&(c(q.name)[0]||'').toUpperCase()===(a[0]||'').toUpperCase());
 return `<i class="aini ${two?'two':''}" style="background:${esc(p.colour)}" aria-hidden="true">${esc((a[0]||'?').toUpperCase()+(two?a[1]||'':''))}</i>`};
const acWho=(a,ps)=>ps.filter(p=>acLv(p,a.id)).sort((p,q)=>acLv(q,a.id)-acLv(p,a.id)||((q.val||{})[a.id]||0)-((p.val||{})[a.id]||0)||p.name.localeCompare(q.name));
const acTop=(a,ps)=>Math.max(0,...ps.map(p=>acLv(p,a.id)));
function achV(){
 const d=S.data.ach;if(!d)return S.busy?'<p class="muted">Loading…</p>':'<p class="muted">Achievements can’t be shown just now. Try Reload.</p>';
 if(!d.on)return '<div class="card"><p class="muted" style="margin:0">The server doesn’t have achievements yet.</p></div>';
 const ps=d.players,secs=acSecs(d.secrets),extra=acSecs(d.extras),on=S.achG||'all',has=a=>ps.some(p=>acLv(p,a.id)),num=l=>l.filter(has).length;
 const none=ACHL.LIST.filter(a=>!has(a)),total=ps.reduce((s,p)=>s+ACHL.LIST.concat(secs).filter(a=>acLv(p,a.id)).length,0);
 const cell=a=>{const w=acWho(a,ps),s=a.group==='secret',few=w.length>4?w.slice(0,3):w;
  return `<button class="ac ${w.length||s?'':'off'}" data-a="ac-pick" data-id="${esc(a.id)}" aria-haspopup="dialog" aria-label="${esc(a.name)}: ${w.length?esc(w.map(p=>p.name).join(', ')):'Nobody'}">${acMed(a,acTop(a,ps),62)}<b class="${s?'asec':''}">${esc(a.name)}</b><span class="awh">${w.length?few.map(p=>acIni(p,ps)).join('')+(w.length>few.length?`<small>+${w.length-few.length}</small>`:''):'<small>Nobody</small>'}</span></button>`};
 const sec=(t,l,sum)=>`<section class="asx"><div class="ash"><h2>${t}</h2><span>${sum||`${num(l)} of ${l.length} earned`}</span></div><div class="agal">${l.map(cell).join('')}</div></section>`;
 const group=g=>g==='secret'?sec(ACH_HEADS[g],secs)+(extra.length?sec('Extras',extra,'Not in the Total'):''):sec(ACH_HEADS[g],acIn(g));
 const news=on==='all'?acSort([].concat(...ps.map(p=>acNews(p,d.secrets.concat(d.extras||[])).map(e=>Object.assign(e,{p}))))).slice(0,10):[];
 const day=t=>{const s=acDay(t);return Date.now()-t<26e9?s.replace(/ \d{4}$/,''):s};
 return `<div class="ach"><div class="card astrip"><div><b>${fmt(total)}</b><span>Earned</span></div><div><b>${num(secs)}/${secs.length}</b><span>Secrets Found</span></div><div><b>${none.length}</b><span>Nobody Has Yet</span></div></div>
 <div class="achips" role="group" aria-label="Show">${ACH_CHIPS.map(([k,t])=>`<button data-a="ac-g" data-g="${k}" aria-pressed="${on===k}">${t}</button>`).join('')}</div>
 ${on==='all'?`<section class="asx"><div class="ash"><h2>Latest</h2></div>${news.length?`<div class="anew">${news.map(({a,l,p,t})=>`<button data-a="ac-pick" data-id="${esc(a.id)}" aria-haspopup="dialog" aria-label="${esc(p.name)}: ${esc(a.name)}, ${acDay(t)}">${acMed(a,l,50)}<b style="color:${esc(p.colour)}">${esc(p.name)}</b><small>${day(t)}</small></button>`).join('')}</div>`:'<p class="muted" style="margin:0">None yet.</p>'}</section>`:''}
 ${on==='none'?none.length?sec('Nobody Has Yet',none,String(none.length)):'<p class="muted">Every achievement has been earned by someone.</p>':on==='all'?Object.keys(ACH_HEADS).map(group).join(''):group(on.slice(2))}</div>${achSheet(d,secs,extra)}`;
}
/* one achievement up close: how to earn it, its levels, who has it, and who is on the way */
function achSheet(d,secs,extra){
 const ps=d.players,a=ACHL.LIST.concat(secs,extra).find(x=>x.id===S.achPick);if(!a)return '';
 const s=a.group==='secret',x=extra.includes(a),w=acWho(a,ps),val=p=>(p.val||{})[a.id]||0,near=a.levels?ps.filter(p=>!acLv(p,a.id)&&val(p)).sort((p,q)=>val(q)-val(p)||p.name.localeCompare(q.name)):[];
 const row=p=>{const l=acLv(p,a.id),n=a.levels&&a.levels[l];return `<div class="asr">${acIni(p,ps)}<b style="color:${esc(p.colour)}">${esc(p.name)}</b>${a.levels&&l?acTier(a,l):''}<span>${!a.levels?acDay(p.got[a.id][0]):n?`${val(p)} of ${n}`:val(p)}</span></div>`};
 return `<div class="adim" data-a="ac-x"></div><div class="asheet" role="dialog" aria-modal="true" aria-label="${esc(a.name)}"><button class="aclose" data-a="ac-x" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
 <div class="ahead">${acMed(a,acTop(a,ps),96)}<div><small class="${s?'asec':''}">${x?'Extra, Not in the Total':s?'Secret Achievement':ACH_HEADS[a.group]}</small><h2>${esc(a.name)}</h2><p>${esc(a.how)}</p></div></div>
 ${a.levels?`<div class="alev">${a.levels.map((n,i)=>`<div>${acMed(a,i+1,44)}<b style="color:${ACH_COLS[i]}">${n}</b></div>`).join('')}</div>`:''}
 <div class="ash"><h3>Who Has It</h3><span>${w.length} of ${ps.length} players</span></div>${w.map(row).join('')||'<p class="muted" style="margin:0">Nobody yet.</p>'}
 ${near.length?`<div class="ash"><h3>On the Way to ${ACHL.TIERS[0]}</h3></div>${near.map(row).join('')}`:''}
 ${s?`<p class="muted small" style="margin:14px 0 0">${x?'Players who haven’t earned it see no sign of it.':'Players who haven’t found it still see a covered crystal.'}</p>`:''}</div>`;
}
/* taps. A section stays under the finger when the one above it closes */
function achTap(a,el){
 const g=el.dataset.g;
 if(a==='ac-fold'){const y=el.getBoundingClientRect().top,open=S.achOpen===undefined?'all':S.achOpen;S.achOpen=open===g?null:g;render();
  const b=app.querySelector(`.afh[data-g="${g}"]`);scrollBy(0,b.getBoundingClientRect().top-y);b.focus({preventScroll:true});return}
 if(a==='ac-all'||a==='ac-all-x'){S.sel.ach=a==='ac-all';S.achOpen='all';render();const c=app.querySelector(a==='ac-all'?'.achall':'.achs');if(c)c.scrollIntoView({block:'start'});scrollBy(0,-44);return}
 /* the gallery: redraw, and put the page and its two sideways rows back where they were */
 const rows=['.achips','.anew'],left=rows.map(q=>(app.querySelector(q)||{}).scrollLeft||0),y=scrollY,btns=()=>[...app.querySelectorAll('.ach [data-a=ac-pick]')];
 if(a==='ac-g')S.achG=g;
 if(a==='ac-pick'){S.achPick=el.dataset.id;S.achFrom=btns().indexOf(el)}
 if(a==='ac-x')S.achPick=null;
 render();rows.forEach((q,i)=>{const r=app.querySelector(q);if(r)r.scrollLeft=left[i]});scrollTo(0,y);
 const f=a==='ac-g'?app.querySelector(`.achips [data-g="${g}"]`):a==='ac-pick'?app.querySelector('.aclose'):btns()[S.achFrom];if(f)f.focus({preventScroll:true});
 if(a==='ac-g'&&f){const r=f.parentNode,p=r.getBoundingClientRect(),b=f.getBoundingClientRect();if(b.right>p.right-16)r.scrollLeft+=b.right-p.right+40;else if(b.left<p.left+16)r.scrollLeft-=p.left+40-b.left}
}
document.addEventListener('keydown',e=>{if(!S.achPick)return;if(e.key==='Escape')achTap('ac-x',app);if(e.key==='Tab'){const c=app.querySelector('.aclose');if(c){e.preventDefault();c.focus()}}});
const achReset=()=>{S.achPick=null;S.achG='all';S.achOpen='all'};
