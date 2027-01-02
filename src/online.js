/* ---------- 5. ONLINE PLAY ----------
   Profiles, hosting and joining by symbol code, the lobby, and the
   link to the game server. The server keeps the real game and only
   sends this phone what it is allowed to see. */
const SUPA={url:'https://skfhbqfaubjgervucaqp.supabase.co',key:'sb_publishable_YoB1IMmWe8e-_RItji6w5A_s3QIc6JH'};
const QS=new URLSearchParams(location.search), DEV=QS.get('api'), SLOT=QS.get('slot')||'';
const API=DEV||SUPA.url+'/functions/v1/game';
const SITE='https://ajredfernmedia.github.io/TableTopSabacc/';
const ONLINE_OK=!!DEV||/(^|\.)github\.io$/.test(location.hostname);
const PKEY='kessel-sabacc-profile'+SLOT, SKEY='kessel-sabacc-session'+SLOT, RAISE_KEY='sabacc-shift-raise'+SLOT, DEF_KEY='sabacc-new-games'+SLOT, LION_KEY='sabacc-red-lion'+SLOT, TKEY='kessel-sabacc-table'+SLOT;
const CODE_SYM={S:'sylop',I:'imp'}, KEYPAD=['S','1','2','3','4','5','6','I'];
const loadJSON=k=>{try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}};
const saveJSON=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const net={pend:[],profile:loadJSON(PKEY),table:loadJSON(TKEY),site:null,saved:loadJSON(SKEY),sid:null,view:null,busy:false,timer:0,sb:null,chan:null,live:false,
 as:null,tab:'me',msg:null,alert:null,next:null,code:'',role:'player',hostRole:'player',move:null,moveIn:'',stats:null,pf:null,order:null,drag:null,
 link:null,linkCode:null,claim:null,claimIn:'',seen:new Set(),uchan:null,ulive:false};

/* ---------- talking to the server ---------- */
/* which identity a request uses: the player's profile, or this device's table-screen identity */
const credFor=as=>as==='table'?net.table:net.profile;
const curAs=()=>net.saved&&net.saved.as==='table'?'table':'player';
async function ensureTable(){if(net.table)return net.table;const r=await api('profile.save',{kind:'table'},'none');net.table={pid:r.pid,key:r.key};saveJSON(TKEY,net.table);return net.table}
async function api(op,body={},as){
 const p=(as==='none'?null:credFor(as||curAs()))||{};let r;   /* pid and key always come last so nothing in body can replace them */
 try{r=await fetch(API,{method:'POST',headers:{'content-type':'application/json',apikey:SUPA.key,authorization:'Bearer '+SUPA.key},
  body:JSON.stringify(Object.assign({},body,{op,pid:p.pid,key:p.key,games:['shift','redlion','spike'],extras:true}))})}   /* the games this page can show, and that it knows about extra achievements */
 catch(e){const x=new Error('Can’t reach the game server. Check your internet connection.');x.code='offline';throw x}
 let j={};try{j=await r.json()}catch(e){}
 if(!r.ok){const x=new Error(j.error||'The game server had a problem. Try again.');x.code=j.code;x.status=r.status;throw x}
 if(j.profile&&j.profile.kind!=='table')net.ach=j.profile.achievements||(op==='profile.get'?null:undefined);   /* null: this server has no achievements */
 return j;
}
function flash(text){net.msg=text;flash.n=(flash.n||0)+1;clearTimeout(flash.t);flash.t=setTimeout(()=>{net.msg=null;render()},3800);render()}
function msgV(cls=''){return net.msg?`<button class="msg ${cls}" data-a="msg-x">${esc(net.msg)}</button>`:''}
const loadScript=src=>new Promise((ok,no)=>{if(document.querySelector(`script[src="${src}"]`))return ok();const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=no;document.head.appendChild(s)});
function busy(on){net.busy=on;document.getElementById('app').classList.toggle('busy',on)}

function useView(v){
 if(net.view&&net.view.session.id===v.session.id&&v.session.version<net.view.session.version)return;   /* an older answer arrived late */
 const prev=mode==='online'?st:null,was=net.view;
 net.view=v; net.sid=v.session.id; mode='online'; if(v.added){net.added=net.sid;loadSite()}   /* joining this game let the player into Red Lion Shift */
 net.saved={sid:v.session.id,code:v.session.code,as:v.me.role==='table'&&net.table&&v.me.pid===net.table.pid?'table':'player'}; saveJSON(SKEY,net.saved);
 if(v.session.status==='ended'&&(!v.state||v.state.screen!=='final')){leaveOnline(true);view='title';flash('That game was closed.');return}
 if(v.state){st=v.state;net.pend.forEach(a=>{try{st=rulesOf(st)(st,a)}catch(e){}});if(net.as!=null&&!(v.me.host&&v.absent.includes(net.as)&&proxyNeeded(net.as)))net.as=null;if(view!=='game')view='game';afterChange(prev,st)}
 else{st=null;net.as=null;view='lobby';Motion.members(was,v)}
 subscribe();schedulePoll();render();
}
function leaveOnline(forget){
 clearTimeout(net.timer);unsubscribe();
 if(forget){net.saved=null;saveJSON(SKEY,null)}
 const was=mode==='online';
 net.sid=null;net.view=null;net.as=null;net.tab='me';mode='duo';
 if(was){st=loadLocal();past=[];ui.forEach(u=>Object.assign(u,mkUi()))}
}
async function subscribe(){
 if(DEV||net.chan||!net.sid)return;
 const sid=net.sid;
 try{
  await loadScript('vendor/supabase.js');
  if(!net.sb)net.sb=window.supabase.createClient(SUPA.url,SUPA.key,{auth:{persistSession:false,autoRefreshToken:false}});
  if(net.chan||net.sid!==sid)return;
  net.chan=net.sb.channel('s:'+sid).on('broadcast',{event:'bump'},m=>{if(net.sid===sid&&net.view&&m.payload&&m.payload.v>net.view.session.version)refresh()})
   .subscribe(status=>{net.live=status==='SUBSCRIBED';schedulePoll()});
 }catch(e){net.live=false}
}
function unsubscribe(){if(net.chan){try{net.sb.removeChannel(net.chan)}catch(e){}net.chan=null;net.live=false}}
function schedulePoll(){clearTimeout(net.timer);if(!net.sid)return;net.timer=setTimeout(refresh,document.hidden?30000:net.live?10000:DEV?1000:2500)}
async function refresh(){
 if(!net.sid)return; if(net.busy)return schedulePoll();
 const sid=net.sid;
 try{const v=await api('session.view',{sid});if(net.sid===sid)useView(v)}
 catch(e){if(e.code==='gone'||e.code==='notmember'){leaveOnline(true);view='title';flash(e.code==='gone'?'That game has finished.':'You are no longer in that game.')}
  else if(e.code==='auth')signedOut()}
 finally{schedulePoll()}
}
/* this phone's key no longer works: the profile was moved to another phone or removed by the admin */
function signedOut(){
 if(curAs()==='table'){net.table=null;saveJSON(TKEY,null)}else{net.profile=null;net.pf=null;net.stats=null;saveJSON(PKEY,null);dropSite()}
 leaveOnline(true);view='title';flash('This phone’s profile was moved to another phone or removed. Set up a profile to play again.');
}
/* moves are sent one at a time, in the order they were tapped */
let actQ=Promise.resolve();
function sendAct(a){
 const sid=net.sid;
 const run=async()=>{if(net.sid!==sid)return false;busy(true);
  const done=()=>{const k=net.pend.indexOf(a);if(k>=0)net.pend.splice(k,1)};
  try{const r=await api('game.act',{sid,action:a});done();useView(r);return true}
  catch(e){done();flash(e.message);setTimeout(refresh,0);return false}
  finally{busy(false)}};
 const p=actQ.then(run,run); actQ=p.catch(()=>{}); return p;
}
async function call(op,body,after){
 if(net.busy)return; busy(true);
 try{const r=await api(op,Object.assign({sid:net.sid},body));if(r&&r.session)useView(r);if(after)after(r)}
 catch(e){flash(e.message)}
 finally{busy(false);render()}
}
function onlineUndo(){call('game.undo',{})}
/* the date today in the UK, as YYYY-MM-DD, for announcement show-from and show-until dates */
const ukToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const longDay=d=>{const x=new Date(d+'T12:00:00Z'),f=o=>x.toLocaleDateString('en-GB',Object.assign({timeZone:'UTC'},o));return f({weekday:'long'})+' '+f({day:'numeric',month:'long',year:'numeric'})};   /* Tuesday 5 January 2027 */
const mapOk=u=>/^https:\/\/(maps\.apple(\.com)?|maps\.app\.goo\.gl|goo\.gl\/maps|(www\.|maps\.)?google\.[a-z.]+)(\/|$)/i.test(String(u||''));   /* the admin only saves Apple or Google Maps links */
const isDay=d=>/^\d{4}-\d{2}-\d{2}$/.test(String(d||''));
function siteBanner(){const s=net.site;if(!s)return '';
 if(s.online&&s.online.on===false)return `<p class="banner off">${esc(s.online.message||'Online play is switched off for now.')}</p>`;
 const a=s.announcement;if(!a||!a.on)return '';
 const today=ukToday();if((isDay(a.from)&&today<a.from)||(isDay(a.until)&&today>a.until))return '';   /* only between its show dates */
 const t=a.title||'',n=a.notes||'';
 if(!t&&!n)return a.text?`<p class="banner">${esc(a.text)}</p>`:'';   /* saved before v0.2.79: one line */
 return `<div class="banner ann">${t?`<b class="at">${esc(t)}</b>`:''}${isDay(a.date)?`<span class="ad">${icon('calendar')}${esc(longDay(a.date))}</span>`:''}${a.location?(mapOk(a.map)?`<a class="ad al" href="${esc(a.map)}" target="_blank" rel="noopener noreferrer">${icon('pin')}${esc(a.location)}</a>`:`<span class="ad">${icon('pin')}${esc(a.location)}</span>`):mapOk(a.map)?`<a class="ad al" href="${esc(a.map)}" target="_blank" rel="noopener noreferrer">${icon('pin')}Open in Maps</a>`:''}${n?`<span class="an">${esc(n)}</span>`:''}</div>`}
const onlineOff=()=>!!(net.site&&net.site.online&&net.site.online.on===false);
/* site settings and the announcement. The profile goes with the request, because some announcements are only for some players. */
let siteNo=0;
/* Red Lion Shift can be kept to chosen players (v0.4.37). The server says whether this phone's player has it; the last answer
   is kept for when there's no signal. A server from before this, or a page with no server, shows every game. */
const lionOn=()=>{if(!ONLINE_OK)return true;if(net.site)return !net.site.access||!!net.site.access.redlion;try{return localStorage.getItem(LION_KEY)==='1'}catch(e){return false}};
const canSee=id=>id!=='redlion'||lionOn();
/* what new games start with comes from the admin portal, and is kept on the phone for Table Top without a signal.
   A game whose settings have been changed on this phone keeps those, until the admin portal's own values for it change.
   Even then they stay put while a game is being set up, and the new values are used the next time. */
const atRest=()=>['title','game','lobby'].includes(view);
function useDefaults(d){
 const T=draft.touched||(draft.touched={}),B=draft.base||(draft.base={});draft.site=d;
 for(const k of ['kessel','shift','redlion','spike']){if(!d[k])continue;const j=JSON.stringify(d[k]);
  if(T[k]&&(B[k]===undefined||B[k]===j||!atRest())){if(B[k]===undefined)B[k]=j;continue}
  T[k]=false;B[k]=j;
  if(k==='kessel'){draft.settings=Object.assign({},d.kessel);continue}
  const {dealsTable,...s}=d[k];Object.assign(draft[k],s,dealsTable?{deals:dealsTable}:{});Object.assign(draft.on[k],s)}
}
let siteAt=0;
function loadSite(){
 if(!ONLINE_OK)return Promise.resolve();const n=++siteNo;siteAt=Date.now();
 return api('site.get',{},'player').then(x=>{if(n!==siteNo)return;const same=JSON.stringify(x)===JSON.stringify(net.site);net.site=x;
  if(x.play)try{localStorage.setItem(RAISE_KEY,x.play.shiftRaise?'1':'');localStorage.setItem(RAISE_KEY+'-lion',x.play.lionRaise?'1':'');localStorage.setItem(RAISE_KEY+'-spike',x.play.spikeRaise?'1':'')}catch(e){}
  try{localStorage.setItem(LION_KEY,lionOn()?'1':'')}catch(e){}
  if(!canSee(draft.variant)&&SETUP.includes(view)){draft.variant='kessel';view='choose'}   /* taken away while setting a game up */
  ttSync();const d={kessel:x.defaults,...x.gameDefaults};try{localStorage.setItem(DEF_KEY,JSON.stringify(d))}catch(e){}useDefaults(d);if(!same)siteRender()}).catch(()=>{if(n===siteNo)siteAt=0});   /* try again as soon as anything asks */
}
/* don't redraw under someone who is typing a name: wait until they have finished */
function siteRender(){const e=document.activeElement;
 if(e&&e.matches('#app input,#app textarea'))e.addEventListener('blur',()=>setTimeout(siteRender,400),{once:true});else render()}
/* The Home Screen app has no reload button, so the admin's settings are fetched again when the Datapad comes back to the
   front, when the Home Screen or a setup screen opens, and every minute while a setup screen is showing. A game being
   played keeps the settings it started with. */
const SETUP=['choose','host','shiftset','names'];let siteView=null;
function freshSite(){if(ONLINE_OK&&!document.hidden&&Date.now()-siteAt>1500)loadSite()}
function siteOnView(){if(view===siteView)return;const first=siteView===null;siteView=view;if(first)return;
 if(view==='title'&&draft.site)useDefaults(draft.site);
 if(view==='title'||SETUP.includes(view))freshSite()}
addEventListener('pageshow',e=>{if(e.persisted)freshSite()});addEventListener('online',freshSite);
setInterval(()=>{if(SETUP.includes(view))freshSite()},60000);
/* signed out: the last player's announcement goes at once, then whatever a guest may see is loaded */
function dropSite(){if(net.site)net.site=Object.assign({},net.site,{announcement:null},net.site.access?{access:{redlion:false}}:{});try{localStorage.removeItem(LION_KEY)}catch(e){}loadSite()}
function startOnline(){
 if(!ONLINE_OK)return;
 loadSite();
 const j=(QS.get('join')||'').toUpperCase(), mv=(QS.get('move')||'').toUpperCase(), lk=(QS.get('link')||'').toUpperCase(), cl=(QS.get('claim')||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
 if(mv){net.moveIn=mv.replace(/[^A-Z0-9]/g,'');view='profile';if(net.profile)net.pfPage='devices';render();flash('Code scanned. Tap Use Code to be that player here.');return}
 if(/^[S1-6I]{6}$/.test(lk)){if(net.profile)openLink(lk);else{net.linkCode=lk;net.next='linkc';view='profile';render()}return}
 if(cl.length===8){if(net.profile)openClaim(cl);else{net.claimIn=cl;net.next='claimc';view='profile';render()}return}
 if(/^[S1-6I]{6}$/.test(j)){net.code=j;if(!net.profile){net.next='join';view='profile'}else view='join';render();return}
 if(net.saved&&credFor(net.saved.as))rejoin(true);
 watchLinks(); ttSync();
}
async function rejoin(quiet){
 const sv=net.saved; if(!sv)return;
 busy(true);
 try{const v=await api('session.view',{sid:sv.sid});
  if(v.session.status==='ended'&&quiet){leaveOnline(true);return}
  useView(v)}
 catch(e){if(e.code==='auth'){signedOut();return}if(e.code==='gone'||e.code==='notmember'){leaveOnline(true)}if(!quiet)flash(e.message)}
 finally{busy(false);render()}
}

/* ---------- small pieces ---------- */
const codeIcons=(code,cls='')=>`<span class="code ${cls}" aria-label="Code ${esc(code)}">${[...code].map(c=>icon('v-'+(CODE_SYM[c]||c))).join('')}</span>`;
/* the code on a coloured button: symbols on a dark panel so every colour shows, with the letters underneath */
const codeChip=code=>`<span class="codechip">${codeIcons(code,'ci')}<span class="cct">${esc(code)}</span></span>`;
const avatarIc=(m,cls='av')=>m&&m.avatar?icon(m.avatar,cls):`<span class="${cls} ini">${esc((m&&m.name||'?').slice(0,1).toUpperCase())}</span>`;
const memberOf=i=>net.view&&net.view.members.find(m=>m.seat===i);
const helper=()=>mode==='online'&&net.view&&(net.view.me.host||net.view.me.role==='table');
const isAbsent=i=>mode==='online'&&net.view&&net.view.absent.includes(i);
const helperFor=i=>helper()&&isAbsent(i);
/* playing for an offline player is for the host only, whether the host is a player's phone or the Table Screen */
const canProxy=()=>mode==='online'&&net.view&&net.view.me.host;
const joinLink=code=>{const u=new URL(location.href);u.search='';u.hash='';u.searchParams.set('join',code);if(DEV)u.searchParams.set('api',DEV);return u.toString()};
function settingsV(s,act){
 const stepper=(k,label,val)=>{
  const btn=(d,sign,aria)=>`<button data-a="${act}" data-k="${k}" data-d="${d}" aria-label="${aria}" ${stepSettings(clone(s),k,d)[k]===s[k]?'disabled':''}>${sign}</button>`;
  return `<div><span>${label}</span><span class="step">${btn(-1,'−','Less')}<b>${val}</b>${btn(1,'+','More')}</span></div>`};
 return `<div class="set2 boxed">${stepper('startCredits','Starting Credits',fmt(s.startCredits))}${stepper('buyIn','Buy-In per Game',fmt(s.buyIn))}${stepper('chips','Chips per Game',s.chips)}${stepper('tokens','Shift Cards Each',s.tokens)}</div>`}
/* Starting Credits move to the next whole number of buy-ins and never drop below one buy-in.
   Raising the buy-in past them lifts them with it. A step outside the limits does nothing. */
function stepSettings(s,k,d){
 const [lo,hi,stp]=LIMITS[k];
 if(k==='startCredits'){
  const n=s.startCredits/s.buyIn,v=(d>0?Math.floor(n)+1:Math.ceil(n)-1)*s.buyIn;
  if(v>=Math.max(lo,s.buyIn)&&v<=hi)s.startCredits=v;
 }else s[k]=Math.min(hi,Math.max(lo,s[k]+stp*d));
 if(s.startCredits<s.buyIn)s.startCredits=s.buyIn;
 return s}

/* ---------- what each player is told, with a chime (src/sounds.js) ---------- */
/* the deck check has just handed this player's cards back */
const CLASH_ALERT=['Check Your Cards','There are more of one card than the deck holds.'];
const clashNew=(pg,g,s)=>!!g.clash&&g.clash.some(c=>c.seats.includes(s))&&JSON.stringify(g.clash)!==JSON.stringify(pg&&pg.clash);
function alerts(prev,next){
 const me=net.view&&net.view.me; if(!me||!next||!next.game||(me.seat<0&&!isShift(next)))return;
 const s=me.seat,g=next.game,pg=prev&&prev.game;
 const shA=isShift(next)?shAlert(prev,next):null;
 const turnKey=x=>x&&x.phase==='play'?`${x.no}.${x.round}.${x.turn}.${x.pos}`:'';
 let t=null;
 if(isShift(next))t=shA;
 else if(g.phase==='play'&&activeOf(g)===s&&turnKey(g)!==turnKey(pg))t=['Your Turn',`Round ${g.round}, Turn ${g.turn} of 3`];
 else if(g.phase==='deal'&&g.dealer===s&&!(pg&&pg.phase==='deal'&&pg.no===g.no&&pg.round===g.round))t=['You’re Dealing','Deal a Sand and a Blood card to each player, then tap Dealt.'];
 else if(g.phase==='preveal'&&!(pg&&pg.phase==='preveal'))t=['Reveal Time','All three turns are done.'];
 else if(clashNew(pg,g,s))t=CLASH_ALERT;
 if(!t)return;
 net.alert={title:t[0],text:t[1]};clearTimeout(alerts.t);alerts.t=setTimeout(()=>{net.alert=null;render()},2600);Sfx.chime();
}
function alertV(){const a=net.alert;if(!a)return '';
 return `<button class="yt" data-a="alert-x"><span class="ytw">${esc(a.title)}</span><span class="muted">${esc(a.text)}</span><span class="tap">Tap to Close</span></button>`}

/* ---------- keep the screen awake while playing ---------- */
let wake=null;
async function keepAwake(){
 const want=(view==='game'&&!!st)||view==='lobby';
 if(!want){if(wake){wake.release().catch(()=>{});wake=null}return}
 if(wake||document.hidden||!('wakeLock' in navigator))return;
 try{wake=await navigator.wakeLock.request('screen');wake.addEventListener('release',()=>{wake=null})}catch(e){}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){keepAwake();if(net.sid)refresh();checkLinks();ttSync();freshSite()}else schedulePoll()});

/* ---------- screens before the game ---------- */
function offlineV(){
 return `<div class="pane center"><div class="stack">
 <h2>Online Play Runs on the Website</h2>
 <p class="muted">This copy can’t reach the game server. Open the website on each phone to host or join a game:</p>
 <p class="link">${esc(SITE)}</p>
 <div class="row"><button class="btn ghost" data-a="title">Back</button><button class="btn primary" data-a="copy" data-t="${esc(SITE)}">Copy Link</button></div></div></div>`;
}
/* the same totals, split into Table Top and online */
function splitV(s){const t=s.tableTop||{games:0,gamesWon:0,nights:0,nightsWon:0};
 const o={games:s.games-t.games,gamesWon:s.gamesWon-t.gamesWon,nights:s.nights-t.nights,nightsWon:s.nightsWon-t.nightsWon};
 const row=(k,x)=>`<tr><th>${k}</th><td>${x.gamesWon}/${x.games}</td><td>${x.nightsWon}/${x.nights}</td></tr>`;
 return `<table class="fsplit"><tr><th></th><td>Games Won</td><td>Nights Won</td></tr>${row('Table Top',t)}${row('Online',o)}</table>`}
/* ---------- Nights History ---------- */
const dayOf=t=>t?new Date(t).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'}):'';
const timeOf=t=>t?new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}):'';
const ordinal=n=>n+(n%100>10&&n%100<14?'th':['th','st','nd','rd'][n%10]||'th');
const signed=n=>`<b class="${n<0?'neg':'pos'}">${n<0?'−':'+'}${fmt(Math.abs(n))}</b>`;
const kindName=k=>k==='online'?'Online':'Table Top';
async function openNights(){
 busy(true);
 try{net.nights=await api('nights.list',{},'player');view='nights'}catch(e){flash(e.message)}
 finally{busy(false);render()}
}
/* ---------- My Stats (v0.2.54): four tabs worked out by the server from the Nights History ---------- */
const STAT_TABS=[['over','Overview'],['hands','Hands'],['cards','Shift Cards'],['rivals','Rivals']];
async function openStats(){
 busy(true);
 try{net.nights=await api('nights.list',{},'player');net.stTab=net.stTab||'over';view='stats'}catch(e){flash(e.message)}
 finally{busy(false);render()}
}
const wl=(x,l)=>`<div class="wl"><span>${l}</span><b class="pos">${x.w}</b><i>–</i><b class="neg">${x.l}</b></div>`;
function statsV(){
 const cur=statGame(),other=cur!=='kessel';
 const ins=(net.nights&&net.nights.insights)||{}, tab=STAT_TABS.some(t=>t[0]===net.stTab)?net.stTab:'over';
 const tabs=`<div class="tabs gtabs sttabs">${STAT_TABS.map(([k,l])=>`<button class="${tab===k?'on':''}" data-a="st-tab" data-t="${k}">${l}</button>`).join('')}</div>`;
 const none=t=>`<p class="muted stnone">${t}</p>`;
 let body;
 if(!ins.nights)body=none('No finished nights yet. Your stats fill in once you’ve ended a night, online or on a Table Top phone you’re linked to.');
 else if(tab==='over'){const sk=ins.streaks||{},run=(k,l)=>{const x=sk[k]||{best:0,current:0};return `<div class="skrow"><span>${l}</span><b>${x.best}</b><b class="cur">${x.current}</b></div>`};
  body=`<div class="stats">
  <div><b>${ins.nightsWon}/${ins.nights}</b><span>Nights Won</span></div>
  <div>${signed(ins.averageNet)}<span>Average per Night</span></div>
  <div>${ins.best?signed(ins.best.net):'–'}<span>Best Night</span></div>
  <div><b>${ins.sabaccs}</b><span>Sabaccs Made</span></div>
  <div><b>${ins.pureSabaccs||0}</b><span>Pure Sabaccs</span></div>
  <div><b>${fmt(ins.biggestPotWon)}</b><span>Biggest Pot Won</span></div></div>
  <div class="stcard"><h4>Winning Streaks</h4><div class="skrow sh"><span></span><em>Best</em><em>Now</em></div>${run('rounds','Rounds in a Row')}${run('games','Games in a Row')}${run('nights','Nights in a Row')}</div>
  ${net.stats?`<div class="stcard"><h4>Table Top and Online</h4>${splitV(net.stats)}</div>`:''}
  ${ins.bestHand?`<div class="stcard besth"><h4>Best Hand Ever</h4><b>${esc(ins.bestHand.hand)}</b><small>${esc(dayOf(ins.bestHand.date))}</small></div>`:''}`}
 else if(tab==='hands'){const hs=ins.hands||[],top=Math.max(1,...hs.map(h=>h.count)),tot=hs.reduce((a,h)=>a+h.count,0);
  body=hs.length?`<div class="stcard"><h4>Hands Reached</h4><p class="muted small">From ${plural(tot,'hand')} revealed. Best hands first.</p>
   ${hs.map(h=>`<div class="hbar ${h.sabacc?'sab':''}"><span>${esc(h.hand)}</span><i style="--w:${Math.max(4,Math.round(100*h.count/top))}%"></i><b>${h.count}</b></div>`).join('')}</div>
   ${(ins.bestByNight||[]).length?`<div class="stcard"><h4>Best Hand Each Night</h4>${ins.bestByNight.map(x=>`<button class="bnrow" data-a="nh-night" data-id="${esc(x.id)}"><span>${esc(dayOf(x.date))}</span><b>${esc(x.hand)}</b></button>`).join('')}</div>`:''}`
   :none('No hands revealed yet.')}
 else if(tab==='cards'){const cs=(ins.cards||[]).filter(c=>T[c.id]), sub=net.stCard==='on'?'on':'by';
  const by=cs.filter(c=>c.played).sort((a,b)=>b.played-a.played||b.won-a.won), on=cs.filter(c=>c.onMe).sort((a,b)=>b.onMe-a.onMe);
  const line=(c,n,w)=>`<div class="scrow">${icon(c.id)}<span><b>${esc(T[c.id].name)}</b><small>${plural(n,'time')}</small></span><span class="scwl"><i class="pos"><b>${w}</b>You Won</i><i class="neg"><b>${n-w}</b>You Lost</i></span></div>`;
  const subs=`<div class="tabs sttabs2">${[['by','Played By You'],['on','Played On You']].map(([k,l])=>`<button class="${sub===k?'on':''}" data-a="st-card" data-t="${k}">${l}</button>`).join('')}</div>`;
  const list=sub==='by'?by:on, why=sub==='by'?'Shift Cards you played, most played first. You Won and You Lost show how that round ended for you.':'Shift Cards other players aimed at you. You Won and You Lost show how that round ended for you.';
  body=cs.length?`${subs}<div class="stcard"><p class="muted small">${why}</p>${list.length?list.map(c=>sub==='by'?line(c,c.played,c.won):line(c,c.onMe,c.onMeWon||0)).join(''):`<p class="muted small">${sub==='by'?'You haven’t played any Shift Cards yet.':'Nobody has played a Shift Card on you yet.'}</p>`}</div>`
   :none('No Shift Cards played yet.')}
 else {const rv=ins.rivals||[];
  body=rv.length?`<p class="muted small">Your record against each player. Wins in green, losses in red.</p>${rv.map(r=>`<div class="rvrow" style="--oc:${esc(r.colour||'var(--mute)')}">
   <div class="rvh">${avatarIc(r,'av')}<b>${esc(r.name)}</b><small>${plural(r.met,'night')} together</small></div>
   <div class="rvg">${wl(r.rounds,'Rounds')}${wl(r.games,'Games')}${wl(r.nights,'Nights')}</div></div>`).join('')}`
   :none('No other players yet.')}
 return `<div class="pane scroll page"><header class="who"><span class="nm">More Stats</span></header>${statSwitch()}${cur==='all'?allStatsV():other?shStatsV(cur):`${tabs}<div class="stbody">${body}</div>`}
 <div class="row"><button class="btn ghost" data-a="nh-back">Back</button><button class="btn" data-a="nh-open">Nights History</button></div></div>`;
}
async function openNight(id){
 busy(true);
 try{net.night=(await api('nights.get',{id},'player')).night;view='night'}catch(e){flash(e.message)}
 finally{busy(false);render()}
}
function nightsV(){
 const d=net.nights||{nights:[],insights:{}}, ins=d.insights||{}, list=d.nights||[];
 const fav=ins.favouriteToken&&T[ins.favouriteToken];
 const grid=ins.nights?`<div class="stats">
  <div><b>${ins.nightsWon}/${ins.nights}</b><span>Nights Won</span></div>
  <div>${signed(ins.averageNet)}<span>Average per Night</span></div>
  <div>${ins.best?signed(ins.best.net):'–'}<span>Best Night</span></div>
  <div><b>${ins.bestStreak}</b><span>Best Winning Run</span></div>
  <div><b>${ins.sabaccs}</b><span>Sabaccs Made</span></div>
  <div><b>${fmt(ins.biggestPotWon)}</b><span>Biggest Pot Won</span></div></div>
  ${fav?`<div class="favtk">${icon(ins.favouriteToken)}<span>Favourite Shift Card<b>${esc(fav.name)}</b><small>played ${plural(ins.favouriteCount,'time')}</small></span></div>`:''}`:'';
 const rows=list.map(n=>{const won=n.winner!=null&&n.winner===n.me;
  return `<button class="nrow" data-a="nh-night" data-id="${esc(n.id)}"><span class="nd"><b>${esc(dayOf(n.ended))}</b><small>${nameOf(n.game||'kessel')} · ${kindName(n.kind)} · ${plural(n.games,'game')}</small></span>
  <span class="np">${n.players.map(p=>`<i style="--oc:${p.colour}">${esc(p.name)}</i>`).join('')}</span>
  <span class="nr">${won?'<em>Won</em>':n.place?`<em class="pl">${ordinal(n.place)}</em>`:''}${n.net!=null?signed(n.net):''}</span></button>`}).join('');
 return `<div class="pane scroll page"><header class="who"><span class="nm">Nights History</span></header>
 ${grid&&list.some(n=>n.game&&n.game!=='kessel')?'<h3>Kessel Sabacc</h3>'+grid+'<h3>All Nights</h3>':grid}
 ${list.length?`<div class="nlist">${rows}</div>`:'<p class="muted">No finished nights yet. Nights you play from now on, online or on a Table Top phone you’re linked to, appear here once the night is ended.</p>'}
 <div class="row"><button class="btn ghost" data-a="nh-back">Back</button></div></div>`;
}
function nightV(){
 const n=net.night; if(!n)return '';
 const order=n.players.map((p,i)=>i).sort((a,b)=>n.players[b].credits-n.players[a].credits);
 const P=i=>n.players[i]||{name:'?',colour:COLOURS[0]}, nm=i=>`<b style="color:${P(i).colour}">${esc(P(i).name)}</b>`;
 const st=n.settings||{};
 const stand=order.map(i=>{const p=n.players[i],place=1+n.players.filter(q=>q.credits>p.credits).length;
  return `<div class="srow ${i===n.me?'me':''}"><span class="pl">${ordinal(place)}</span>${avatarIc(p)}<span class="snm" style="color:${p.colour}">${esc(p.name)}${n.winner===i?'<small>Won the Night</small>':''}</span>
  <span class="sw2">${plural(p.wins||0,'Game')} Won</span><span class="sc">${fmt(p.credits)} cr${signed(p.net)}</span></div>`}).join('');
 const sg=st.game?nameOf(st.game):'';
 const games=sg?shNightGames(n,P,nm):(n.games||[]).map(g=>{const w=(g.winners||[]).map(nm).join(' and ');
  const rounds=(g.history||[]).map(r=>{
   const tk=(r.tokens||[]).map(t=>`<li>${icon(t.token,'ti')}${nm(t.by)} played ${esc((T[t.token]||{name:t.token}).name)}${t.target!=null?` on ${nm(t.target)}`:''}</li>`).join('');
   const rows=(r.rows||[]).map(x=>`<li class="${x.win?'w':''}">${nm(x.i)}<span class="hl">${esc(hl(x.label))}</span><span class="ho">${x.win?`Won${x.back?`, ${plural(x.back,'chip')} back`:''}`:`Lost ${plural(x.lost||0,'chip')}`} · ${plural(x.chips,'chip')} left</span></li>`).join('');
   return `<div class="rnd"><h4>Round ${r.round}</h4>${tk?`<ul class="tks">${tk}</ul>`:''}<ul class="hands">${rows}</ul></div>`}).join('');
  const cr=g.credits?`<p class="muted small">After this game: ${g.credits.map((c,i)=>`${esc(P(i).name)} ${fmt(c)} cr`).join(', ')}</p>`:'';
  return `<details class="gcard"><summary><b>Game ${g.no}</b><span>Won by ${w||'nobody'} · Pot ${fmt(g.pot)} cr · ${plural(g.rounds,'round')}</span></summary>
  ${rounds||'<p class="muted small">Round details weren’t kept for this game.</p>'}${cr}</details>`}).join('');
 return `<div class="pane scroll page"><header class="who"><span class="nm">${esc(dayOf(n.ended_at))}</span></header>
 <p class="muted">${sg||nameOf('kessel')} · ${kindName(n.kind)}${n.started_at?` · ${timeOf(n.started_at)} to ${timeOf(n.ended_at)}`:''} · ${plural((n.games||[]).length,'game')}</p>
 <div class="sub"><h3>Final Standings</h3>${stand}
 <p class="muted small">${sg?setsLine(st)+(st.betting?` · ${raiseName(st)}`:''):`${fmt(st.startCredits||0)} starting credits · ${fmt(st.buyIn||0)} buy-in · ${plural(st.chips||0,'chip')} · ${plural(st.tokens||0,'Shift Card')} each`}</p>${n.note?`<p class="muted small">${esc(n.note)}</p>`:''}</div>
 <div class="sub"><h3>Games</h3>${games||'<p class="muted">No games were finished this night.</p>'}</div>
 <div class="row"><button class="btn ghost" data-a="nh-list">Back</button></div></div>`;
}
function profileV(){
 const d=net.pf||(net.pf=Object.assign({name:'',colour:COLOURS[rnd(COLOURS.length)],avatar:null},net.profile||{}));
 const s=net.stats, first=!net.profile;
 const st2=s?`<div class="stats">
  <div><b>${s.games}</b><span>Games</span></div><div><b>${s.gamesWon}</b><span>Games Won</span></div><div><b>${s.games?Math.round(100*s.gamesWon/s.games):0}%</b><span>Win Rate</span></div>
  <div><b>${s.roundsWon}/${s.rounds}</b><span>Rounds Won</span></div><div><b>${s.nightsWon}/${s.nights}</b><span>Nights Won</span></div><div><b class="${s.creditsNet<0?'neg':''}">${s.creditsNet<0?'−':'+'}${fmt(Math.abs(s.creditsNet))}</b><span>Credits Overall</span></div></div>
  ${splitV(s)}`:'';
 const move=net.move?`<div class="movebox"><div class="qr" data-qr="${esc(linkUrl('move',net.move.raw))}" aria-label="QR code for your other device"></div>
  <p class="mcode">${esc(net.move.code)}</p><p class="muted small">Scan it with Scan QR Code on the other device, or enter the code under Profile there. It works once, for ${net.move.mins} minutes.</p></div>`:'';
 const useCode=`<div class="row"><input class="minput" data-mv="1" value="${esc(net.moveIn)}" maxlength="9" placeholder="8-Letter Code" autocomplete="off" autocapitalize="characters"><button class="btn" data-a="pf-redeem" style="flex:.6">Use Code</button></div>
  <button class="btn scanbtn" data-a="scan">${icon('scan')}Scan QR Code</button>`;
 const page=first?'edit':net.pfPage||'hub';
 const back=`<div class="row"><button class="btn ghost" data-a="pf-page" data-p="">Back</button></div>`;
 if(page==='hub'){const p=net.profile;
  const tiles=s?`<div class="stats">
   <div><b>${s.gamesWon}/${s.games}</b><span>Games Won</span></div><div><b>${s.nightsWon}/${s.nights}</b><span>Nights Won</span></div><div><b class="${s.creditsNet<0?'neg':''}">${s.creditsNet<0?'−':'+'}${fmt(Math.abs(s.creditsNet))}</b><span>Credits Overall</span></div></div>`:'<p class="muted">Loading…</p>';
  const item=(a,ic,l,sub,extra='')=>`<button class="pfi ${extra}" ${a}>${ic}<span><b>${l}</b><small>${sub}</small></span><i class="chev">›</i></button>`;
  return `<div class="pane scroll page">
  <header class="who"><span class="nm">Your Profile</span></header>
  <div class="pfcard" style="--oc:${esc(p.colour)}">${avatarIc(p,'av')}<b>${esc(p.name)}</b><button class="btn sm" data-a="pf-page" data-p="edit">Edit Profile</button></div>
  <div class="sub"><h3>Your Stats${siteGames().length?' <small class="lbs">Kessel Sabacc</small>':''}</h3>${tiles}
  <div class="pfmenu">
   ${item('data-a="st-open"',icon('v-sylop','pmi'),'More Stats',siteGames().length?'Every game: Wins, streaks and rivals':'Hands, streaks, Shift Cards and rivals')}
   ${item('data-a="nh-open"',icon('back','pmi'),'Nights History','Every night you’ve finished')}
  </div></div>
  ${achPanel(item)}
  <div class="sub"><h3>Manage Profile</h3>
  <div class="pfmenu">
   ${item('data-a="pf-page" data-p="claim"',icon('scan','pmi'),'Claim a Table Top Game','Add a night you played on someone else’s phone')}
   ${item('data-a="pf-page" data-p="devices"',icon('refresh','pmi'),'Use on Another Device','Device codes and Scan QR Code')}
   ${item('data-a="so-open"',icon('undo','pmi'),'Sign Out of This Device','Move to a new device or sign out','dng')}
  </div></div>
  <div class="row"><button class="btn ghost" data-a="pf-back">Back</button></div>
  </div>${net.so?signOutV():''}${net.swap?swapV():''}`}
 if(page==='claim')return `<div class="pane scroll page"><header class="who"><span class="nm">Claim a Table Top Game</span></header>
  <div class="sub"><p class="muted">Played as a guest on someone else’s phone? Enter the code from their final screen to add that night to your stats.</p>
  <div class="row"><input class="minput" data-cl="1" value="${esc(net.claimIn)}" maxlength="9" placeholder="8-Letter Code" autocomplete="off" autocapitalize="characters"><button class="btn" data-a="pf-claim" style="flex:.6">Claim</button></div></div>${back}</div>`;
 if(page==='devices')return `<div class="pane scroll page"><header class="who"><span class="nm">Use on Another Device</span></header>
  <div class="sub devs"><p class="muted">Be the same player on another phone, or in Safari and the Home Screen app. Every device stays signed in.</p>
   <div class="part"><h4>Add Another Device</h4><p class="muted small">Get a code here, then scan it or enter it on the other device.</p>${move}
   <button class="btn" data-a="pf-share">${net.move?'Get a New Code':'Get a Device Code'}</button></div>
   <div class="part"><h4>Got a Code?</h4><p class="muted small">Enter or scan a code from another device to switch this device to that player.</p>${useCode}</div></div>${back}</div>${net.swap?swapV():''}`;
 return `<div class="pane scroll page">
 <header class="who"><span class="nm">${first?'Set Up Your Profile':'Edit Profile'}</span></header>
 <label class="field"><span>Name</span><input data-pf="name" value="${esc(d.name)}" maxlength="16" placeholder="Your Name" autocomplete="off" enterkeyhint="done"></label>
 <div class="field"><span>Colour</span><div class="swatches">${COLOURS.map(c=>`<button class="sw ${d.colour===c?'on':''}" style="--oc:${c}" data-a="pf-colour" data-c="${c}" aria-label="Colour ${c}"></button>`).join('')}</div></div>
 <div class="field"><span>Badge</span><div class="avnow" style="--oc:${esc(d.colour)}">${avatarIc({name:d.name||'?',avatar:d.avatar},'av')}<small>${d.avatar?`${esc(BADGE_NAME[d.avatar])}. Tap it again to use your initial instead.`:'Your initial. Pick a badge below to use one instead.'}</small></div>
 ${BADGE_GROUPS.map(([g,ids])=>`<div class="avg"><b>${esc(g)}</b><div class="avs">${ids.map(id=>`<button class="avb ${d.avatar===id?'on':''}" data-a="pf-avatar" data-v="${id}" aria-label="${esc(BADGE_NAME[id])}" aria-pressed="${d.avatar===id}">${icon(id)}</button>`).join('')}</div></div>`).join('')}</div>
 ${soundRow()}
 <div class="row"><button class="btn ghost" data-a="${first?'pf-back':'pf-page'}" data-p="">Back</button><button class="btn primary" data-a="pf-save">${first&&net.next?'Save and Continue':'Save'}</button></div>
 ${first?`<div class="sub"><h3>Already Have a Profile?</h3><p class="muted">On a phone, browser or Home Screen app where you’re signed in, open Profile and tap Get a Device Code. Then scan it or enter it here to be the same player, with the same stats.</p>
  ${useCode}</div>`
 :''}
 </div>${net.so?signOutV():''}${net.swap?swapV():''}`;
}
/* a code used on a device that already has a profile: say plainly that this device will become another player */
function swapV(){const p=net.profile;
 return `<div class="ov"><div class="sheet"><h3>Switch This Device?</h3>
  <p class="muted" style="margin:0">This device is signed in as <b style="color:${esc(p.colour)}">${esc(p.name)}</b>. Using this code signs it in as the player the code is for.</p>
  <p class="warn small" style="margin:0">${esc(p.name)}’s profile and stats are kept, but to be ${esc(p.name)} on this device again you’d need a new code. If this code isn’t meant for you, tap Cancel.</p>
  <div class="row"><button class="btn ghost" data-a="swap-x">Cancel</button><button class="btn primary" data-a="pf-redeem" data-ok="1">Switch Player</button></div></div></div>`}
/* Sign Out of This Device: move to a new device (a move code: this device is signed out once it's used),
   or sign out now after typing SIGN OUT. The key lives only on devices, so warn before the last one goes. */
function signOutV(){const so=net.so;
 const warn=`<p class="warn small" style="margin:0">If this is the only device you’re signed in on, signing out means you can’t get back to this profile and its stats yourself. Move to a new device first, add one with Get a Device Code, or ask the organiser for a code.</p>`;
 if(so.step==='move')return `<div class="ov"><div class="sheet center-sheet"><h3>Move to a New Device</h3>
  ${so.code?`<div class="movebox"><div class="qr" data-qr="${esc(linkUrl('move',so.raw))}" aria-label="QR code for your new device"></div><p class="mcode">${esc(so.code)}</p>
  <p class="muted small">On your new device, scan this with the camera or with Scan QR Code under Profile, or enter the code there. When it’s used, this device and any others are signed out. Works once, for ${so.mins} minutes.</p></div>`:'<p class="muted">Getting a code…</p>'}
  <button class="btn primary" data-a="so-close">Done</button></div></div>`;
 if(so.step==='out')return `<div class="ov"><div class="sheet"><h3>Sign Out</h3>${warn}
  <p class="muted small" style="margin:0">Type SIGN OUT to confirm.</p><input class="minput" data-so="1" value="${esc(net.soIn||'')}" maxlength="12" placeholder="SIGN OUT" autocomplete="off" autocapitalize="characters">
  <div class="row"><button class="btn ghost" data-a="so-close">Cancel</button><button class="btn danger" data-a="so-confirm">Sign Out</button></div></div></div>`;
 return `<div class="ov"><div class="sheet"><h3>Sign Out of This Device</h3>
  <p class="muted" style="margin:0">Moving to a new phone or browser? Move your profile there instead of just signing out.</p>
  <button class="btn primary" data-a="so-move">Move to a New Device</button>
  <button class="btn danger" data-a="so-out">Sign Out</button>${warn}
  <button class="btn ghost" data-a="so-close">Cancel</button></div></div>`}
function hostV(){
 const r=net.hostRole,k=draft.variant;
 return `<div class="pane scroll page choose"><header class="who"><span class="nm">Host ${nameOf(k)}</span></header>
 <p class="muted">Everyone else joins with the code you’ll get next.</p>
 <div class="roles"><button class="role ${r==='player'?'on':''}" data-a="hrole" data-r="player">${icon('back','mi')}<b>I’m Playing</b><span>This phone is my seat</span></button>
 <button class="role ${r==='table'?'on':''}" data-a="hrole" data-r="table">${icon('v-sylop','mi')}<b>Table Screen</b><span>Sits in the middle for everyone to see</span></button></div>
 ${k==='kessel'?setRow(draft.settings,settingsV(draft.settings,'step')):setsFor(k,draft.on[k],'ho')}
 <div class="row foot"><button class="btn ghost" data-a="${siteGames().length?'ho-back':'title'}">Back</button><button class="btn primary" data-a="host-go">Create Game</button></div></div>`;
}
function joinV(){
 const c=net.code, r=net.role;
 const slots=Array.from({length:6},(x,i)=>`<span class="slot ${i===c.length?'cur':''}">${c[i]?icon('v-'+(CODE_SYM[c[i]]||c[i])):''}</span>`).join('');
 return `<div class="pane scroll page"><header class="who"><span class="nm">Join a Game</span></header>
 <p class="muted">Enter the 6 symbols shown on the host’s screen, or scan their QR code.</p>
 <button class="btn scanbtn" data-a="scan">${icon('scan')}Scan QR Code</button>
 <div class="slots">${slots}</div><p class="codet">${c?esc(c):'&nbsp;'}</p>
 <div class="keypad">${KEYPAD.map(k=>`<button data-a="key" data-k="${k}" aria-label="${k==='S'?'Sylop':k==='I'?'Impostor':k}" ${c.length>=6?'disabled':''}>${icon('v-'+(CODE_SYM[k]||k))}</button>`).join('')}</div>
 <div class="row"><button class="btn" data-a="key-del" ${c?'':'disabled'}>Delete</button><button class="btn" data-a="key-clear" ${c?'':'disabled'}>Clear</button></div>
 <div class="roles two"><button class="role ${r==='player'?'on':''}" data-a="jrole" data-r="player"><b>I’m Playing</b></button><button class="role ${r==='table'?'on':''}" data-a="jrole" data-r="table"><b>Table Screen</b></button></div>
 <div class="row"><button class="btn ghost" data-a="title">Back</button><button class="btn primary" data-a="join-go" ${c.length===6?'':'disabled'}>Join</button></div></div>`;
}
function lobbyV(){
 const v=net.view,S=v.session,me=v.me,host=me.host;
 const ps=v.members.filter(m=>m.role==='player'), tb=v.members.filter(m=>m.role==='table');
 const order=net.order&&net.order.length===ps.length?net.order.map(pid=>ps.find(m=>m.pid===pid)).filter(Boolean):ps;
 const row=(m,i)=>`<div class="lrow ${net.drag===m.pid?'drag':''}" data-pid="${m.pid}" style="--oc:${m.colour}">
  ${host?`<span class="grip" data-grip="${m.pid}" aria-hidden="true">⋮⋮</span>`:''}<span class="seatno">${i+1}</span>${avatarIc(m)}
  <b>${esc(m.name)}</b>${m.host?'<span class="badge host">Host</span>':''}${m.pid===me.pid?'<span class="badge you">You</span>':''}<span class="dot ${m.online?'':'off'}" aria-label="${m.online?'Online':'Offline'}"></span>
  ${host?`<span class="lact"><button data-a="seat-up" data-pid="${m.pid}" ${i?'':'disabled'} aria-label="Move up">▲</button><button data-a="seat-down" data-pid="${m.pid}" ${i<order.length-1?'':'disabled'} aria-label="Move down">▼</button>${m.pid!==me.pid?`<button data-a="kick" data-pid="${m.pid}" aria-label="Remove ${esc(m.name)}">✕</button>`:''}</span>`:''}</div>`;
 const s=S.settings;
 return `<div class="pane scroll page lobby">
 <header class="who"><span class="nm">${nameOf(roomGame())} <small class="lbs">Lobby</small></span><button class="btn ghost sm" data-a="menu">Menu</button></header>
 <div class="codebox"><div><span class="tl">Game Code</span>${codeIcons(S.code,'big')}<p class="codet">${esc(S.code)}</p>
  <div class="row"><button class="btn sm" data-a="share">Share Link</button><button class="btn sm" data-a="copy" data-t="${esc(joinLink(S.code))}">Copy Link</button></div></div>
  <div class="qr" data-qr="${esc(joinLink(S.code))}" aria-label="QR code to join"></div></div>
 <h3>Players <small>${ps.length}/6 · ${host?'drag or use the arrows to set the seat order':'seat order, set by the host'}</small></h3>
 <div class="lplayers">${order.map(row).join('')||'<p class="muted">No players yet.</p>'}</div>
 ${tb.length?`<p class="muted">${tb.length===1?'1 Table Screen':tb.length+' Table Screens'} connected${tb.some(m=>m.host)?', hosting the game':''}${tb.some(m=>m.pid===me.pid)?' (this device)':''}.</p>`:''}
 ${host?(roomGame()==='kessel'?setRow(s,settingsV(s,'lstep')):setsFor(roomGame(),s,'lb')):setRow(s,'',s.game==='spike'?spikeLead(s):betLead(s),true)}
 ${net.added===S.id?'<div class="addbox"><b>Red Lion Shift Added</b><span>It’s now in Choose Your Game, so you can host it too.</span></div>':''}
 ${me.role==='player'?'<button class="btn ghost" data-a="lrole" data-r="table">Switch This Phone to the Table Screen</button>':ps.length<6?'<button class="btn ghost" data-a="lrole" data-r="player">Join as a Player Instead</button>':''}
 <div class="row"><button class="btn ghost" data-a="leave">Leave</button>${host?`<button class="btn primary" data-a="start" ${ps.length>=2?'':'disabled'}>Start Game</button>`:'<p class="muted wait">Waiting for the host to start…</p>'}</div>
 </div>`;
}

/* ---------- Table Top: counting a two-player night towards profiles ----------
   Player 1 is this phone's profile (unless they play as a guest). Player 2 links
   their profile from their own phone: by scanning a code, by entering it under
   Join a Game, or by confirming a request sent to them as a remembered player.
   The phone keeps the night's moves and sends them after each round; the server
   replays them to count the stats. A guest can claim a finished night later. */
const TTKEY='kessel-sabacc-tt'+SLOT, OPPKEY='kessel-sabacc-opponents'+SLOT;
const freshSet=()=>({gid:null,as:null,seats:[null,null],link:null,from:null,pick:false});
const tt=Object.assign({guest0:false,night:{gid:null,as:null,from:null,log:[],dirty:false},set:freshSet()},loadJSON(TTKEY)||{});
tt.set.link=null;tt.set.pick=false;
let opps=loadJSON(OPPKEY)||[];
const saveTT=()=>saveJSON(TTKEY,{guest0:tt.guest0,night:tt.night,set:Object.assign({},tt.set,{link:null,pick:false})});
const ttMini=p=>p&&{pid:p.pid,name:p.name,colour:p.colour,avatar:p.avatar||null};
const linkUrl=(k,code)=>{const u=new URL(location.href);u.search='';u.hash='';u.searchParams.set(k,code);if(DEV)u.searchParams.set('api',DEV);return u.toString()};
/* Player 1 on this phone: the profile, unless they chose to play as a guest */
const ttMe=()=>ONLINE_OK&&net.profile&&!tt.guest0?net.profile:null;
function setupColour(seat){
 const p0=ttMe(),c0=p0?p0.colour:COLOURS[0];
 if(seat===0)return c0;
 const s=tt.set.seats[1],c=s?s.colour:COLOURS[1];
 return c===c0?COLOURS.find(x=>x!==c0):c;
}
function ttPlayers(){
 const p0=ttMe(),s1=tt.set.seats[1];
 return [p0?Object.assign(ttMini(p0),{colour:setupColour(0)}):{name:(draft.names[0]||'').trim()||'Player 1',colour:setupColour(0)},
  s1?Object.assign(ttMini(s1),{colour:setupColour(1)}):{name:(draft.names[1]||'').trim()||'Player 2',colour:setupColour(1)}];
}
/* called just before START: the night takes over the record the set-up used */
function ttBegin(){
 tt.night={gid:tt.set.gid,as:tt.set.as,from:tt.set.from,log:[],dirty:false};
 clearTimeout(ttPoll.t);tt.set.link=null;
}
const statMark=s=>{const g=s&&s.game;return s?[s.screen==='final'?'n':'',g&&g.results?`r${g.no}.${g.round}`:'',g&&g.over?`g${g.no}`:''].join(''):''};
/* a guest seat on a night this version recorded from the start */
const ttCanClaim=seat=>ONLINE_OK&&seat>=0&&st&&st.players[seat]&&!st.players[seat].pid&&tt.night.log[0]&&tt.night.log[0].type==='START'&&gameOK(st.variant);
const ttCounts=()=>{const a=tt.night.log[0];return !!(a&&a.players&&a.players.some(p=>p.pid))};
/* every Table Top move is kept, so the server can replay the night */
function ttLog(a,prev,next){
 if(a.type==='START')tt.night.log=[a];else tt.night.log.push(a);
 const m=statMark(next); if(m&&m!==statMark(prev))tt.night.dirty=true;
}
function ttUndo(){if(tt.night.log.length>1)tt.night.log.pop()}
async function ttIdentity(x){
 if(!x.as)x.as=net.profile?'player':'table';
 if(x.as==='table')await ensureTable(); else if(!net.profile)throw Object.assign(new Error('Set up your profile first.'),{code:'auth'});
}
/* the server replays a night without the deck check. Any round the check sent back is sent as one clean entry of the
   hands that were scored, with each Impostor's kept roll, so every server version works out the same result */
function ttTidy(log){
 if(!log[0]||!log[0].settings||!log[0].settings.deck)return log;
 const K=ENGINES[log[0].variant],R=K||SabaccEngine,out=[];let s=null,from=0;
 for(const a of log){
  const n=R.reduce(s,a),g=n&&n.game,p=s&&s.game;if(n===s)return log;
  if(p&&p.clash&&!(g&&g.clash)){
   out.length=from;
   if(!g)out.push(a);   /* the night was ended part-way through the check */
   else g.order.filter(i=>!g.ps[i].fold).forEach(seat=>{const q=g.ps[seat],h=q.hand,add=x=>out.push(Object.assign({seat},x));
    if(K)q.cards.forEach(c=>add({type:'CARD',v:c.v,s:c.s}));
    else{const imps=g.results.fx.fraud?[]:['sand','blood'].filter(f=>h[f]==='imp');
     ['sand','blood'].forEach(f=>add({type:'HAND',fam:f,card:h[f]}));if(imps.length)add({type:'CARDS'});
     imps.forEach(f=>{add({type:'ROLL',fam:f,dice:[h.iv[f],h.iv[f]]});add({type:'DIE',fam:f,i:0})})}
    add({type:'LOCK'})});
  }else out.push(a);
  if(g&&g.phase==='reveal'&&!(p&&p.phase==='reveal'))from=out.length;
  s=n}
 return out;
}
async function ttSend(){
 const n=tt.night;
 await ttIdentity(n);
 if(!n.gid){const r=await api('tt.open',n.from?{from:n.from}:{},n.as);n.gid=r.gid;n.from=null;saveTT()}
 const games=st&&st.night?st.night.games.length:0,fin=st&&st.screen==='final'?1:0;
 const r=await api('tt.result',{gid:n.gid,actions:ttTidy(n.log),ach:true},n.as);
 if(tt.night===n)Ach.sent(r,games,fin);
 n.dirty=false;saveTT();
}
async function ttSync(){
 if(!ONLINE_OK||!tt.night.dirty||!ttCounts()||mode!=='duo'||!gameOK(tt.night.log[0].variant))return;
 if(ttSync.run){ttSync.again=true;return}
 ttSync.run=true;
 try{await ttSend()}
 catch(e){
  if(e.code==='seats'||e.code==='replay'){tt.night.dirty=false;saveTT();flash('This night can’t be added to the linked profiles. '+e.message)}
  else if(e.code==='gone'||e.code==='notmember'){tt.night.gid=null;saveTT()}
 }   /* offline: tried again after the next round, or when the app is opened */
 finally{ttSync.run=false;if(ttSync.again){ttSync.again=false;ttSync()}}
}
function rememberOpp(p){if(!p||net.profile&&p.pid===net.profile.pid)return;opps=[ttMini(p)].concat(opps.filter(o=>o.pid!==p.pid)).slice(0,6);saveJSON(OPPKEY,opps)}
async function ttLink(target){
 if(net.busy)return; busy(true);
 const S=tt.set, o=target&&opps.find(x=>x.pid===target);
 try{
  await ttIdentity(S);
  const open=()=>api('tt.open',S.from?{from:S.from}:{},S.as).then(r=>{S.gid=r.gid;S.from=null;if(r.seats[1])S.seats[1]=r.seats[1]});
  if(!S.gid)await open();
  let r;
  try{r=await api('tt.link',{gid:S.gid,seat:1,target:target||undefined},S.as)}
  catch(e){if(e.code!=='gone'&&e.code!=='started'&&e.code!=='notmember')throw e;S.gid=null;await open();r=await api('tt.link',{gid:S.gid,seat:1,target:target||undefined},S.as)}
  S.seats[1]=null;S.link=Object.assign({},r.link,{tname:o?o.name:null});saveTT();ttPoll();
 }catch(e){flash(e.message)}
 finally{busy(false);render()}
}
/* Player 1's phone checks whether Player 2 has confirmed yet */
async function ttPoll(){
 clearTimeout(ttPoll.t);
 const S=tt.set; if(!S.link||view!=='names')return;
 try{const r=await api('tt.status',{gid:S.gid},S.as);
  if(r.seats[1]){S.seats[1]=r.seats[1];S.link=null;rememberOpp(r.seats[1]);saveTT();render();return}
  if(!r.link){S.link=null;render();flash('The link request ended. Try again if you’d like to link a profile.');return}
 }catch(e){}
 ttPoll.t=setTimeout(ttPoll,DEV?600:2000);
}
function ttUnlink(){
 const S=tt.set;
 if(S.gid)api('tt.unlink',{gid:S.gid,seat:1},S.as).catch(()=>{});
 S.seats[1]=null;S.link=null;S.from=null;clearTimeout(ttPoll.t);saveTT();
}
/* New Night from the final screen keeps the same players linked */
function ttNewNight(){
 const a=tt.night.log[0], p1=a&&a.players&&a.players[1];
 tt.set={gid:null,as:tt.night.as,seats:[null,p1&&p1.pid?ttMini(p1):null],link:null,from:p1&&p1.pid?tt.night.gid:null};
 saveTT();
}
function ttFresh(){clearTimeout(ttPoll.t);tt.set=freshSet();saveTT()}
async function ttClaim(seat){
 const u=ui[seat]; u.claim={}; render();
 try{tt.night.dirty=true;await ttSend();
  const r=await api('tt.claim',{gid:tt.night.gid,seat},tt.night.as);
  u.claim={code:r.code,hours:r.expiresInHours};
 }catch(e){u.claim=null;flash(e.message)}
 render();
}
/* on Player 2's own phone: a request sent to them as a remembered player */
async function checkLinks(){
 clearTimeout(checkLinks.t);
 if(!ONLINE_OK||!net.profile||document.hidden){checkLinks.t=0;return}
 if(view==='title'&&!net.busy){
  try{const r=await api('link.pending',{},'player');const k=(r.links||[]).find(x=>!net.seen.has(x.code));
   if(k&&view==='title'){net.link=Object.assign(k,{asked:true});view='linkc';render()}}catch(e){}
 }
 checkLinks.t=setTimeout(checkLinks,DEV?1500:net.ulive?60000:20000);
}
async function watchLinks(){
 checkLinks();
 if(DEV||!net.profile||net.uchan)return;
 try{await loadScript('vendor/supabase.js');
  if(!net.sb)net.sb=window.supabase.createClient(SUPA.url,SUPA.key,{auth:{persistSession:false,autoRefreshToken:false}});
  net.uchan=net.sb.channel('u:'+net.profile.pid).on('broadcast',{event:'link'},()=>checkLinks()).subscribe(s=>{net.ulive=s==='SUBSCRIBED'});
 }catch(e){}
}
async function openLink(code){
 busy(true);
 try{const r=await api('link.view',{code},'player');net.link=r.link;view='linkc'}
 catch(e){view='title';flash(e.message)}
 finally{busy(false);render()}
}
async function openClaim(code){
 busy(true);
 try{const r=await api('claim.view',{code},'player');net.claim=Object.assign(r.claim,{code});view='claimc'}
 catch(e){flash(e.message)}
 finally{busy(false);render()}
}
function linkcV(){
 const k=net.link||{};
 return `<div class="pane center"><div class="stack" style="align-items:center">
 <h2>Link to a Table Top Game</h2>
 <p class="muted">${k.from?esc(k.from)+' is':'A phone is'} setting up a Table Top game and wants to add you as Player ${(k.seat||0)+1}. The night’s results will be added to your stats.</p>
 <div class="ttp solo" style="--oc:${net.profile.colour}">${avatarIc(net.profile)}<b>${esc(net.profile.name)}</b></div>
 <div class="row" style="width:100%"><button class="btn ghost" data-a="lk-no">${k.asked?'Decline':'Cancel'}</button><button class="btn primary" data-a="lk-yes">Confirm</button></div></div></div>`;
}
function claimcV(){
 const c=net.claim||{}, d=c.credits!=null&&c.start!=null?c.credits-c.start:null;
 return `<div class="pane center"><div class="stack" style="align-items:center">
 <h2>Claim This Game</h2>
 <p class="muted">Add ${esc(c.name||'this player')}’s results from ${c.from?esc(c.from)+'’s':'a'} Table Top night to your stats.</p>
 <div class="clsum"><div><b>${plural(c.games||0,'Game')}</b><span>Played</span></div>${c.credits!=null?`<div><b>${fmt(c.credits)}</b><span>Credits</span></div>`:''}${d!=null?`<div><b class="${d<0?'neg':''}">${d<0?'−':'+'}${fmt(Math.abs(d))}</b><span>Overall</span></div>`:''}</div>
 ${c.final?'':'<p class="muted">This night hasn’t finished yet. Only what has been played so far is added.</p>'}
 <div class="row" style="width:100%"><button class="btn ghost" data-a="title">Cancel</button><button class="btn primary" data-a="cl-yes">Add to My Stats</button></div></div></div>`;
}
function claimSheet(seat){
 const c=ui[seat].claim, p=st.players[seat];
 if(!c.code)return `<div class="ov"><div class="sheet tkview"><h3>Claim This Game</h3><p class="muted">Getting a code…</p></div></div>`;
 return `<div class="ov"><div class="sheet tkview"><h3>Claim This Game</h3>
 <div class="ttlink"><div class="qr" data-qr="${esc(linkUrl('claim',c.code))}" aria-label="QR code to claim this night"></div>
 <div class="ttl"><b class="ccode">${esc(c.code.slice(0,4)+'-'+c.code.slice(4))}</b><span class="muted">${esc(p.name)}, scan this with your phone within ${c.hours||24} hours to add this night to your stats, or enter the code under Profile.</span></div></div>
 <button class="btn primary" data-a="close">Done</button></div></div>`;
}

/* ---------- in the game ---------- */
function statusOf(i){
 const g=st.game,q=g.ps[i];
 if(q.sitOut)return 'Sitting Out'; if(q.out)return 'Out of Chips';
 switch(g.phase){
  case 'pick':return q.ready?'Ready':'Choosing Shift Cards';
  case 'coin':return 'Ready';
  case 'deal':return g.dealer===i?'Dealing':'Waiting';
  case 'play':return activeOf(g)===i?'Playing Now':q.last==='stand'?'Stood':q.last==='draw'?'Drew':'Waiting';
  case 'preveal':return q.last==='stand'?'Stood':q.last==='draw'?'Drew':'Done';
  case 'reveal':if(g.results){const r=g.results.rows.find(x=>x.i===i);return r?(r.win?'Won the Round':'Lost the Round'):''}
   return q.hand&&q.hand.locked?'Locked In':q.hand&&q.hand.cards?'Rolling for Impostor':g.clash?'Checking Cards':'Choosing Hand';
  default:return '';
 }
}
/* an offline player who is holding the table up: their pick, their turn, or their hand */
function proxyNeeded(i){const g=st&&st.game,q=g&&g.ps[i];if(!q||q.out)return false;if(isShift(st))return shNeeds(i);
 return (g.phase==='pick'&&!q.ready)||(g.phase==='play'&&activeOf(g)===i)||(g.phase==='reveal'&&!g.results&&!!q.hand&&!q.hand.locked)}
/* a hand locked in for an Impostor roll is face up: Sand and Blood side by side, each Impostor's value as it is chosen */
function impLine(q,sm){const g=st.game,h=q.hand;if(!h||!h.cards||g.results)return '';
 const side=f=>{const imp=h[f]==='imp',v=h.iv&&h.iv[f];
  return `<div style="--fc:var(--${f})"><span class="fl">${f==='sand'?'Sand':'Blood'}</span>${icon('v-'+h[f])}${imp?(v!=null?`<span class="fv">= ${icon("v-"+v)} ${v}</span>`:'<span class="fv wait">Rolling…</span>'):''}</div>`};
 return `<div class="rvc${sm?' sm':''}">${side('sand')}${side('blood')}${handReady(h,g.fx)?`<div class="rvl">${esc(hl(evalHand(h,g.fx).label))}</div>`:''}</div>`}
function seatCard(i,big){
 const g=st.game,q=g.ps[i],p=st.players[i],m=memberOf(i),off=isAbsent(i);
 const on=g.phase==='play'&&activeOf(g)===i, me=net.view.me.seat===i;
 const toks=q.tokens.length?q.tokens.map(t=>t.used?icon(t.id,'mu'):icon('back','mb')).join(''):'';
 const pot=q.inv?(q.inv<=4?'<i></i>'.repeat(q.inv):`<i></i><em>×${q.inv}</em>`):'';
 const r=g.results&&g.results.rows.find(x=>x.i===i);
 const canAct=big&&canProxy()&&off&&proxyNeeded(i);
 /* on the Table Screen, Dealt sits in the dealer's own seat so only they tap it */
 const dealt=big&&net.view.me.role==='table'&&g.phase==='deal'&&g.dealer===i&&helper();
 return `<div class="seatc ${on?'on':''} ${iced(i)?'iced':q.out?'out':''} ${r&&r.win?'won':''}" data-p="${i}" style="--oc:${p.colour}">
 <div class="sct">${avatarIc(m||p,'av sm')}<b>${name(i)}${me?' <small>(You)</small>':''}</b><span class="dot ${off?'off':''}"></span></div>
 <div class="scs">${g.dealer===i&&['deal','play','preveal'].includes(g.phase)?'<span class="dmark" aria-label="Dealer">D</span>':''}${!big&&g.phase==='pick'&&!q.ready&&!q.out&&!q.sitOut?(off?'Offline':'Choosing Cards'):esc(statusOf(i))+(off?' · Offline':'')}</div>
 <div class="scr"><span class="omc"><i></i><span data-chips="${i}">${q.chips}</span></span>${pot?`<span class="scp">Pot ${pot}</span>`:''}<span class="sctk">${toks}</span></div>
 ${big?`<div class="scx"><span><span data-cr="${i}">${fmt(p.credits)}</span> cr</span>${r?`<span class="h">${handIcons(q.hand)}${esc(hl(r.e.label))}</span>`:''}</div>${r?'':impLine(q)}`:''}
 ${dealt?`<button class="btn sdealt" data-a="dealt">Dealt</button>`:''}
 ${canAct?`<button class="btn sm" data-a="as" data-i="${i}">Play for ${name(i)}</button>`:''}
 </div>`;
}
function stripV(seat){
 const g=st.game; if(!g)return '';
 const ids=st.players.map((p,i)=>i).filter(i=>i!==seat&&!g.ps[i].sitOut);
 return `<div class="strip n${Math.min(ids.length,3)}">${ids.map(i=>seatCard(i,false)).join('')}</div>`;
}
function centreOf(g,two){
 if(isShift(st))return shCentre(two);
 const host=net.view.me.host;
 const act=g.phase==='play'?activeOf(g):null, nx=g.phase==='play'?nextActor(g):null;
 let centre='';
 switch(g.phase){
  case 'pick':centre=`<p class="tbig">Choosing Shift Cards</p><p class="muted">${g.ps.filter(q=>q.ready||q.out).length} of ${g.ps.length} ready.</p>`;break;
  case 'coin':{const r=g.coin,spin=r!=null&&Date.now()-flipAt<1700;
   centre=r==null?`<p class="tbig">Who Starts?</p><button class="btn primary big" data-a="flip">Spin to Start</button>`
    :`<p class="tbig ${spin?'late':''}" style="color:${col(r)}">${name(r)} Starts</p><button class="btn primary ${spin?'late':''}" data-a="coin-ok">Start Round ${g.round}</button>`;break}
  case 'deal':centre=`<p class="tbig" style="color:${col(g.dealer)}">${name(g.dealer)} Is Dealing</p><p class="muted">${name(g.lead)} plays first.${two?` ${name(g.dealer)} taps Dealt on their seat.`:''}</p>${helper()&&!two?`<button class="btn primary" data-a="dealt">Dealt</button>`:''}`;break;
  case 'play':centre=`<p class="tbig" style="color:${col(act)}">${name(act)} to Play</p><p class="muted">Turn ${g.turn} of 3 · Next: ${nx==null?'Reveal':name(nx)}</p>`;break;
  case 'preveal':centre=`<p class="tbig">Time to Reveal</p><button class="btn primary revbtn" data-a="reveal">Reveal</button>`;break;
  case 'reveal':centre=g.results?`<div class="res">${resRows(g)}</div><button class="btn primary" data-a="next">${g.over?'See Game Result':'Next Round'}</button>`
   :`<p class="tbig">${g.clash?'Check the Cards':'Showing Hands'}</p>${g.clash?clashV():''}<p class="muted">${g.order.filter(i=>g.ps[i].hand&&g.ps[i].hand.locked).length} of ${g.order.length} locked in.</p>`;break;
  case 'over':{const w=g.winners,share=Math.floor(g.pot/w.length);
   centre=`<p class="tbig" style="color:${col(w[0])}">${w.map(name).join(' and ')} ${w.length>1?'Share':'Wins'} the Pot</p><p class="muted">${fmt(share)} credits${w.length>1?' each':''}.</p>${standings()}
   ${host?`<div class="row"><button class="btn" data-a="endnight">End Night</button><button class="btn primary" data-a="newgame" ${st.players.filter((p,i)=>canPlay(st,i)).length>=2?'':'disabled'}>New Game</button></div>`:''}${historyV(g)}`;break}
 }
 return centre;
}
function tableV(){
 const g=st.game,v=net.view,S=v.session,host=v.me.host,isT=v.me.role==='table';
 if(st.screen==='final')return finalV(-1);
 if(isShift(st))return shTableV();
 const centre=centreOf(g);
 return `<div class="pane scroll tview">
 <header class="tvh"><div class="tvt"><span class="tl">Game ${g.no} · Round ${g.round}${g.phase==='play'?` · Turn ${g.turn}/3`:''}</span><b>${isT?'Table':'Table View'}</b></div>
 <div class="tvm"><div class="mc pot"><span class="lb">Pot</span><b>${fmt(potNow())}</b></div>${isT?`<div class="tvc"><span class="lb">Game Code</span>${codeIcons(S.code,'sm')}</div>`:''}</div>${host?tools(TABLE,true):`<div class="tools in"><button data-a="menu" aria-label="Menu">${icon('menu')}</button>${soundBtn()}</div>`}</header>
 ${fxChips(g.fx)?`<div class="bar">${fxChips(g.fx)}</div>`:''}
 <div class="tcentre">${centre}</div>
 <div class="seats">${st.players.map((p,i)=>g.ps[i].sitOut?'':seatCard(i,true)).join('')}</div>
 </div>`;
}
/* a seat on the Table Screen: name, chips and credits across the top, Shift Cards large underneath */
const turnNo=g=>g.phase==='play'?g.turn:['preveal','reveal','over'].includes(g.phase)?3:0;
function tableSeat(i){
 if(isShift(st))return shTableSeat(i);
 const g=st.game,q=g.ps[i],p=st.players[i],m=memberOf(i),off=isAbsent(i);
 const on=g.phase==='play'&&activeOf(g)===i, dealer=g.dealer===i&&['deal','play','preveal'].includes(g.phase);
 const toks=q.tokens.length?q.tokens.map(t=>t.used?icon(t.id,'mu'):icon('back','mb')).join(''):'<span class="none">No Shift Cards</span>';
 const dealt=net.view.me.role==='table'&&g.phase==='deal'&&g.dealer===i&&helper();
 const canAct=canProxy()&&off&&proxyNeeded(i);
 return `<div class="seatc tcard ${on?'on':''} ${iced(i)?'iced':q.out?'out':''}" data-p="${i}" style="--oc:${p.colour}">${iced(i)?iceV(i):''}
 <div class="tct">
  <div class="tcs tnm"><div class="tcn">${avatarIc(m||p,'av sm')}<b>${name(i)}</b><span class="dot ${off?'off':''}" title="${off?'Offline':'Online'}"></span></div>
   <div class="tcm">${dealer?'<span class="dtag">Dealer</span>':''}<span class="scs">${esc(statusOf(i))}${off?' · Offline':''}</span></div></div>
  <div class="tcs"><span class="lb">Chips</span><b><i class="tchip"></i><span data-chips="${i}">${q.chips}</span></b><span class="tpl"><span>Played</span>${q.inv?(q.inv<=4?'<i class="tchip"></i>'.repeat(q.inv):`<i class="tchip"></i><em>×${q.inv}</em>`):'<em class="none">None</em>'}</span></div>
  <div class="tcs"><span class="lb">Credits</span><b data-cr="${i}">${fmt(p.credits)}</b></div>
 </div>
 <div class="tcb">${impLine(q,true)||`<span class="sctk">${toks}</span>`}</div>
 ${dealt?'<button class="btn sdealt" data-a="dealt">Dealt</button>':''}${canAct?`<button class="btn sm" data-a="as" data-i="${i}">Play for ${name(i)}</button>`:''}
</div>`;
}
/* the Table Screen device: two halves facing the two sides of the table, players split between them in seat order */
const SHAPE_KEY='kessel-sabacc-tshape';
let tshape=(()=>{try{return localStorage.getItem(SHAPE_KEY)==='round'?'round':'rect'}catch(e){return 'rect'}})();
/* round table: angle of each seat on a side, left to right, turning round the centre of the screen */
/* steeper on a landscape tablet, where the half is short and wide; gentler on a portrait one */
const ARC_L={1:[0],2:[52,-52],3:[56,0,-56]}, ARC_P={1:[0],2:[32,-32],3:[42,0,-42]};
function tableTwoV(){
 const g=st.game,v=net.view,S=v.session,host=v.me.host,fin=st.screen==='final'||!g;
 const ids=st.players.map((p,i)=>i).filter(i=>fin||!g.ps[i].sitOut);
 const ARC=innerWidth>=innerHeight?ARC_L:ARC_P;
 const nb=Math.ceil(ids.length/2), sides=[['top',ids.slice(nb)],['bot',ids.slice(0,nb)]];
 const centre=fin?'':centreOf(g,true), sh=!fin&&isShift(st), fx=fin||sh?'':fxChips(g.fx);
 const long=!fin&&(g.phase==='over'||(g.phase==='reveal'&&!!g.results)||g.phase==='result');
 const side=([where,list])=>{
  const tl=where==='bot'?(host?tools(TABLE,true):`<div class="tools in"><button data-a="menu" aria-label="Menu">${icon('menu')}</button>${soundBtn()}</div>`):'';
  const body=fin?finalV(-1):`<div class="tinfo">
   ${sh?shInfo():`<div class="mc ti"><span class="lb">Game</span><b>${g.no}</b></div>
   <div class="mc ti"><span class="lb">Round</span><b>${g.round}</b></div>
   <div class="mc ti ${g.phase==='play'?'now':''}"><span class="lb">Turn</span><b>${turnNo(g)}<small>/3</small></b></div>`}
   <span class="tgap"></span>
   ${sh?sabBox():''}<div class="mc pot"><span class="lb">${sh&&twoPots()?'Game ':''}Pot</span><b>${fmt(potNow())}</b></div>
   <div class="mc ti tjc"><span class="lb">Join Code</span>${codeIcons(S.code)}</div>${tl}</div>
   <div class="tbc ${long?'long':''}">${centre}</div>
   ${fx?`<div class="bar tfx">${fx}</div>`:''}
   ${long?'':`<div class="tseats k${list.length} ${tshape} ${!fin&&(sh?ENGINES[st.variant].actor(g)!=null:g.phase==='play')?'playing':''}">${list.map((i,j)=>tshape==='round'?`<div class="arm ${(ARC[list.length]||[0])[j]?'o':''}" style="--a:${(ARC[list.length]||[0])[j]}deg;--b:${Math.abs((ARC[list.length]||[0])[j])}deg">${tableSeat(i)}</div>`:tableSeat(i)).join('')}</div>`}`;
  return `<div class="tside ${where} ${tshape} ${sh?'sh '+cardSet():''}">${body}${toastV(TABLE)}${fxPopV(TABLE)}</div>`};
 return sides.map(side).join('<div class="tmidl" aria-hidden="true"></div>');
}
function resRows(g){
 return g.results.rows.map(r=>`<div class="${r.win?'win':''}" data-r="${r.i}" style="--oc:${col(r.i)}"><span class="n">${name(r.i)}${r.win?'<span class="badge">Winner</span>':''}</span><span class="h">${handIcons(g.ps[r.i].hand)}${esc(hl(r.e.label))}</span><span class="d">${r.win?(r.back?`Takes back ${plural(r.back,'chip')}.`:'Wins the round.'):`Loses ${plural(r.lost+r.pen,'chip')}.`} ${r.out?'Out of chips.':`${plural(r.chips,'chip')} left.`}</span></div>`).join('');
}
function proxyPickV(seat){
 const g=st.game,p=g.ps[seat];
 return `<div class="pane center"><div class="stack" style="align-items:center"><h2>${name(seat)} Is Offline</h2>
 <p class="muted">${p.ready?`${name(seat)}’s Shift Cards are locked in.`:`You can give ${name(seat)} random Shift Cards so the game can start. Nobody sees which ones until they’re played.`}</p>
 ${p.ready?'':`<button class="btn primary big" data-a="proxy-deal" data-i="${seat}">Random Shift Cards for ${name(seat)}</button>`}</div></div>`;
}
function onlineMenu(seat){
 const v=net.view,me=v.me,u=ui[seat];
 if(u.give)return `<div class="ov"><div class="sheet menu"><h3>Hand Over Host</h3><p class="muted">The new host starts games, sets the seats and can undo.</p>
  ${v.members.filter(m=>m.pid!==me.pid).map(m=>`<button class="btn" style="color:${m.colour}" data-a="give" data-pid="${m.pid}">${esc(m.name)}${m.online?'':' (Offline)'}</button>`).join('')||'<p class="muted">Nobody else is here yet.</p>'}
  <button class="btn primary" data-a="close">Back</button></div></div>`;
 const inGame=!!st, ended=v.session.status==='ended';
 return `<div class="ov"><div class="sheet menu"><div class="mhd"><h3>Menu</h3><span class="ver">Sabacc Datapad v${VERSION}</span></div><p class="muted">Game ${codeIcons(v.session.code,'ci')} ${esc(v.session.code)}</p>
 ${soundRow()}
 <button class="btn" data-a="rules">${roomGame()==='kessel'?'Game Guide &amp; Shift Cards':'Game Guide'}</button>
 ${inGame&&me.role==='player'?`<button class="btn" data-a="view-tab" data-t="${net.tab==='table'?'me':'table'}">${net.tab==='table'?'Back to My Seat':'Show the Whole Table'}</button>`:''}
 ${me.host&&inGame?`<button class="btn" data-a="undo" ${v.canUndo?'':'disabled'}>Undo Last Move</button>`:''}
 ${me.host&&inGame&&!ended?'<button class="btn" data-a="endnight">End Night and Crown the Winner</button>':''}
 ${me.host?'<button class="btn" data-a="give-open">Hand Over Host</button>':!v.session.hostOnline?'<button class="btn" data-a="claim">Host Is Offline: Take Over as Host</button>':''}
 <button class="btn ghost" data-a="leave">${inGame&&me.role==='player'&&!ended?'Leave for Now':'Leave Game'}</button>
 ${me.role==='table'&&inGame?`<p class="muted small" style="margin:4px 0 0">Table Shape</p><div class="tabs"><button class="${tshape==='rect'?'on':''}" data-a="tshape" data-s="rect">Rectangle</button><button class="${tshape==='round'?'on':''}" data-a="tshape" data-s="round">Round</button></div>`:''}
 <button class="btn primary mclose" data-a="close">Close</button></div></div>`;
}
function soloHTML(){
 const page={title:titleV,choose:chooseV,shiftset:shiftSetV,guide:guidePageV,profile:profileV,host:hostV,join:joinV,offline:offlineV,linkc:linkcV,claimc:claimcV,nights:nightsV,night:nightV,stats:statsV,achieve:achieveV}[view];
 const pc=net.profile?net.profile.colour:'var(--sand)';
 if(page)return `<section class="half solo" data-seat="0" style="--pc:${pc}">${page()}${overlays(0)}</section>`;
 if(view==='lobby'&&net.view)return `<section class="half solo" data-seat="0" style="--pc:${pc}">${lobbyV()}${overlays(0)}</section>`;
 if(!st||!net.view)return `<section class="half solo"><div class="pane center"><p class="muted">Loading…</p></div></section>`;
 const me=net.view.me;
 if(layout==='table'&&me.role==='table')return `<section class="half solo tsec two" data-seat="${TABLE}">${tableTwoV()}${overlays(TABLE)}</section>`;
 if(layout==='table')return `<section class="half solo tsec" data-seat="${TABLE}" style="--pc:${pc}">${tableV()}${overlays(TABLE)}${toastV(TABLE)}${fxPopV(TABLE)}</section>${me.seat>=0?tabsV():''}`;
 const seat=net.as!=null?net.as:me.seat;
 const live=st.screen==='game'&&st.game&&(isShift(st)?actorOf()===seat:st.game.phase==='play'&&activeOf(st.game)===seat);
 const banner=net.as!=null?`<div class="proxyb" style="--oc:${col(seat)}"><span>Playing for <b>${name(seat)}</b>, who is offline</span><button class="btn sm" data-a="as-done">Done</button></div>`:'';
 return `${banner}<section class="half solo ${live?'live':''}" data-seat="${seat}" style="--pc:${col(seat)}">${seatHTML(seat)}${alertV()}</section>${me.role==='player'&&net.as==null?tabsV():''}`;
}
function tabsV(){return `<nav class="tabsb"><button class="${net.tab==='me'?'on':''}" data-a="view-tab" data-t="me">My Seat</button><button class="${net.tab==='table'?'on':''}" data-a="view-tab" data-t="table">Table</button></nav>`}

const qrSvg={};
function afterRender(app){
 keepAwake();
 const qrs=[...app.querySelectorAll('[data-qr]')];
 if(qrs.length){const draw=()=>qrs.forEach(el=>{const link=el.dataset.qr;
   try{if(!qrSvg[link]){const q=window.qrcode(0,'M');q.addData(link);q.make();qrSvg[link]=q.createSvgTag({cellSize:4,margin:2,scalable:true})}el.innerHTML=qrSvg[link]}catch(e){}});
  if(window.qrcode)draw();else loadScript('vendor/qrcode.js').then(draw).catch(()=>{});
 }
 if(view==='title')checkLinks.t||checkLinks();
 if(view==='profile'&&net.profile&&(!net.stats||net.ach===undefined)&&!profileV.loading){profileV.loading=true;
  api('profile.get').then(r=>{net.stats=r.profile.stats;   /* the admin may have renamed this player */
   syncProfile(r.profile);render()}).catch(e=>{if(e&&e.code==='auth'){signedOut();render()}}).finally(()=>{profileV.loading=false})}
 /* once per visit, bring the saved name, colour and badge from the server (changed on another copy of the app, or by the admin) */
 if(view==='title'&&net.profile&&!net.synced&&ONLINE_OK){net.synced=true;
  api('profile.get').then(r=>{if(syncProfile(r.profile))render()}).catch(e=>{if(e&&e.code==='auth'){signedOut();render()}})}
}

function syncProfile(p){
 if(!net.profile||!p)return false; let ch=false;
 for(const k of ['name','colour','avatar']){const v=p[k]==null?null:p[k];if((net.profile[k]==null?null:net.profile[k])!==v){net.profile[k]=v;ch=true}}
 if(ch){net.pf=null;saveJSON(PKEY,net.profile)} return ch;
}

/* ---------- Scan QR Code (Join a Game) ----------
   Safari has no built-in QR reader for web pages, so frames from the camera are read with
   vendor/jsQR.js, loaded the first time. The scanner sits outside #app, so re-rendering the
   page never stops the camera. It understands every code link the app makes: join, link,
   claim and move. */
const scan={el:null,stream:null,raf:0};
function closeScanner(){cancelAnimationFrame(scan.raf);if(scan.stream)scan.stream.getTracks().forEach(t=>t.stop());scan.stream=null;if(scan.el)scan.el.remove();scan.el=null}
async function openScanner(){
 if(scan.el)return;
 if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){flash('This browser can’t use the camera here. Type the code instead.');return}
 const el=document.createElement('div');el.className='scanov';
 el.innerHTML=`<div class="scanbox"><video playsinline muted autoplay></video><i class="scanframe"></i></div><p>Point the camera at the QR code on the host’s screen.</p><button class="btn primary" data-x="1">Cancel</button>`;
 el.querySelector('[data-x]').addEventListener('click',closeScanner);
 document.body.appendChild(el);scan.el=el;
 try{
  const [stream]=await Promise.all([navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false}),window.jsQR?null:loadScript('vendor/jsQR.js')]);
  if(!scan.el){stream.getTracks().forEach(t=>t.stop());return}
  scan.stream=stream;const v=el.querySelector('video');v.srcObject=stream;await v.play().catch(()=>{});
  const cv=document.createElement('canvas'),cx=cv.getContext('2d',{willReadFrequently:true});
  const tick=()=>{if(!scan.el)return;
   if(v.readyState>=2&&v.videoWidth&&window.jsQR){const k=Math.min(1,640/Math.max(v.videoWidth,v.videoHeight));cv.width=Math.round(v.videoWidth*k);cv.height=Math.round(v.videoHeight*k);
    cx.drawImage(v,0,0,cv.width,cv.height);const d=cx.getImageData(0,0,cv.width,cv.height);const r=window.jsQR(d.data,d.width,d.height,{inversionAttempts:'dontInvert'});
    if(r&&r.data){closeScanner();scanned(r.data);return}}
   scan.raf=requestAnimationFrame(tick)};
  tick();
 }catch(e){closeScanner();
  flash(e&&e.name==='NotAllowedError'?'Camera access was blocked. Allow the camera for this site in your browser settings, or type the code.':e&&e.name==='NotFoundError'?'No camera was found. Type the code instead.':'The camera couldn’t start. Type the code instead.')}
}
function scanned(text){
 let q=null;try{q=new URL(text).searchParams}catch(e){}
 const get=k=>((q&&q.get(k))||'').toUpperCase();
 const raw=String(text).trim().toUpperCase();
 const j=get('join')||(/^[S1-6I]{6}$/.test(raw)?raw:''), lk=get('link'), cl=get('claim').replace(/[^A-Z0-9]/g,''), mv=get('move');
 if(/^[S1-6I]{6}$/.test(j)){net.code=j;view='join';flash('Code scanned. Check you’re joining as the right role, then tap Join.');return}
 if(/^[S1-6I]{6}$/.test(lk)){if(net.profile)openLink(lk);else{net.linkCode=lk;net.next='linkc';view='profile';render()}return}
 if(cl.length===8){if(net.profile)openClaim(cl);else{net.claimIn=cl;net.next='claimc';view='profile';render()}return}
 if(mv){net.moveIn=mv.replace(/[^A-Z0-9]/g,'');view='profile';if(net.profile)net.pfPage='devices';render();flash('Code scanned. Tap Use Code to be that player here.');return}
 flash('That QR code isn’t a Sabacc game code.');
}

/* ---------- drag to reorder seats in the lobby ---------- */
document.addEventListener('pointerdown',e=>{
 const g=e.target.closest&&e.target.closest('[data-grip]'); if(!g||!net.view||!net.view.me.host)return;
 e.preventDefault(); net.drag=g.dataset.grip; net.order=net.view.members.filter(m=>m.role==='player').map(m=>m.pid); render();
});
document.addEventListener('pointermove',e=>{
 if(!net.drag)return; e.preventDefault();
 const rows=[...document.querySelectorAll('.lrow')]; if(!rows.length)return;
 let k=rows.findIndex(r=>{const b=r.getBoundingClientRect();return e.clientY<b.top+b.height/2}); if(k<0)k=rows.length-1;
 const from=net.order.indexOf(net.drag); if(from<0||k===from)return;
 net.order.splice(from,1); net.order.splice(k,0,net.drag); render();
},{passive:false});
document.addEventListener('pointerup',()=>{if(!net.drag)return;const order=net.order;net.drag=null;call('lobby.order',{order},()=>{net.order=null});render()});

/* ---------- typing ---------- */
function onlineInput(el){
 if(el.dataset.pf==='name'&&net.pf)net.pf.name=el.value;
 if(el.dataset.mv)net.moveIn=el.value.toUpperCase();
 if(el.dataset.cl)net.claimIn=el.value.toUpperCase();
 if(el.dataset.so)net.soIn=el.value;
}

/* ---------- taps ---------- */
function needProfile(next){if(net.profile)return false;net.next=next;net.pf=null;view='profile';return true}
function onlineHandle(a,el,seat,u){
 switch(a){
 case 'go-host':if(!ONLINE_OK){view='offline';break}if(onlineOff()){flash(net.site.online.message);return false}{const go=()=>{draft.variant='kessel';draft.host=true;draft.open=false;view=siteGames().length?'choose':'host';render()};
  if(net.site){go();return false}busy(true);loadSite().finally(()=>{busy(false);if(onlineOff())flash(net.site.online.message);else if(view==='title')go()});return false}   /* which games can be hosted comes with the site settings */
 case 'ho-back':view='choose';break;
 case 'go-join':if(!ONLINE_OK){view='offline';break}if(onlineOff()){flash(net.site.online.message);return false}view='join';break;
 case 'go-profile':if(!ONLINE_OK){view='offline';break}net.pf=null;net.pfPage=null;net.stats=null;net.move=null;view='profile';break;
 case 'rejoin':if(!ONLINE_OK){view='offline';break}rejoin(false);break;
 case 'copy':{const t=el.dataset.t;try{navigator.clipboard.writeText(t).then(()=>flash('Link copied.'),()=>flash(t))}catch(e){flash(t)}return false}
 case 'share':{const link=joinLink(net.view.session.code);
  if(navigator.share)navigator.share({title:nameOf(roomGame()),text:`Join my ${nameOf(roomGame())} game. Code ${net.view.session.code}`,url:link}).catch(()=>{});
  else{try{navigator.clipboard.writeText(link);flash('Link copied.')}catch(e){flash(link)}}return false}
 case 'msg-x':net.msg=null;break;
 case 'alert-x':net.alert=null;break;
 case 'pf-colour':net.pf.colour=el.dataset.c;break;
 case 'pf-avatar':net.pf.avatar=el.dataset.v&&el.dataset.v!==net.pf.avatar?el.dataset.v:null;break;
 case 'pf-page':net.pfPage=el.dataset.p||null;if(!net.pfPage){net.pf=null}break;
 case 'pf-back':net.next=null;view=net.sid?(st?'game':'lobby'):'title';break;
 case 'pf-save':{const d=net.pf,name=(d.name||'').trim();if(!name){flash('Enter your name first.');return false}
  busy(true);api('profile.save',{name,colour:d.colour,avatar:d.avatar}).then(r=>{
   net.profile=Object.assign({},net.profile||{},{pid:r.pid||net.profile.pid,key:r.key||net.profile.key,name:r.profile.name,colour:r.profile.colour,avatar:r.profile.avatar});
   saveJSON(PKEY,net.profile);net.stats=r.profile.stats;loadSite();
   const nx=net.next,ed=net.pfPage==='edit';net.next=null;net.pfPage=null;net.pf=null;view=nx||(ed?'profile':'title');if(!nx)flash('Profile saved.');watchLinks();
   if(nx==='linkc'){view='title';openLink(net.linkCode)}if(nx==='claimc'){view='profile';openClaim(net.claimIn)}
  }).catch(e=>flash(e.message)).finally(()=>{busy(false);render()});return false}
 case 'swap-x':net.swap=false;net.moveIn='';break;
 case 'pf-redeem':{const mc=String(net.moveIn||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(net.profile&&!el.dataset.ok&&mc.length===8){net.swap=true;break}net.swap=false;
  if(net.move&&mc===net.move.raw){flash('That code is for another device. Enter it there.');return false}}
  busy(true);api('profile.redeem',{code:net.moveIn}).then(r=>{net.move=null;
   net.profile={pid:r.pid,key:r.key,name:r.profile.name,colour:r.profile.colour,avatar:r.profile.avatar};saveJSON(PKEY,net.profile);dropSite();
   net.pf=null;net.stats=r.profile.stats;net.moveIn='';const nx=net.next;net.next=null;view=nx||'profile';flash(`Welcome back, ${r.profile.name}.`);watchLinks();
   if(nx==='linkc'){view='title';openLink(net.linkCode)}if(nx==='claimc'){view='profile';openClaim(net.claimIn)}
  }).catch(e=>flash(e.message)).finally(()=>{busy(false);render()});return false;
 case 'so-open':net.so={step:'choose'};net.soIn='';break;
 case 'so-close':net.so=null;net.soIn='';break;
 case 'so-out':net.so={step:'out'};net.soIn='';break;
 case 'so-move':net.so={step:'move'};render();api('profile.move').then(r=>{if(net.so&&net.so.step==='move')net.so=Object.assign(net.so,{raw:r.code,code:r.code.slice(0,4)+'-'+r.code.slice(4),mins:r.expiresInMinutes})})
  .catch(e=>{net.so=null;flash(e.message)}).finally(()=>render());return false;
 case 'so-confirm':if(String(net.soIn||'').trim().toUpperCase()!=='SIGN OUT'){flash('Type SIGN OUT to confirm.');return false}
  net.so=null;net.soIn='';net.move=null;net.profile=null;net.pf=null;net.stats=null;saveJSON(PKEY,null);dropSite();leaveOnline(true);view='title';flash('Signed out of this device.');break;
 case 'pf-share':busy(true);api('profile.share').then(r=>{net.move={raw:r.code,code:r.code.slice(0,4)+'-'+r.code.slice(4),mins:r.expiresInMinutes}})
  .catch(e=>flash(e.message)).finally(()=>{busy(false);render()});return false;
 case 'hrole':net.hostRole=el.dataset.r;break;
 case 'host-go':{if(net.busy)return false;draft.open=false;const as=net.hostRole==='table'?'table':'player';if(as==='player'&&needProfile('host'))break;
  busy(true);(async()=>{if(as==='table')await ensureTable();return api('session.create',{role:as,deck:true,...(as==='table'&&net.profile?{owner:{pid:net.profile.pid,key:net.profile.key}}:{}),settings:draft.variant==='kessel'?clone(draft.settings):Object.assign({game:draft.variant},draft.on[draft.variant])},as)})().then(useView).catch(e=>flash(e.message)).finally(()=>{busy(false);render()});return false}
 case 'scan':openScanner();return false;
 case 'key':if(net.code.length<6)net.code+=el.dataset.k;break;
 case 'key-del':net.code=net.code.slice(0,-1);break;
 case 'key-clear':net.code='';break;
 case 'jrole':net.role=el.dataset.r;break;
 case 'join-go':{if(net.busy)return false;const as=net.role==='table'?'table':'player';if(as==='player'&&needProfile('join'))break;
  busy(true);(async()=>{if(as==='table')await ensureTable();return api('session.join',{code:net.code,role:as},as)})().then(v=>{net.code='';if(v.link){net.link=v.link;view='linkc';return}useView(v)}).catch(e=>flash(e.message)).finally(()=>{busy(false);render()});return false}
 case 'lstep':call('lobby.settings',{settings:stepSettings(clone(net.view.session.settings),el.dataset.k,+el.dataset.d)});return false;
 case 'seat-up':case 'seat-down':{const ids=net.view.members.filter(m=>m.role==='player').map(m=>m.pid),k=ids.indexOf(el.dataset.pid),j=k+(a==='seat-up'?-1:1);
  if(k<0||j<0||j>=ids.length)return false;[ids[k],ids[j]]=[ids[j],ids[k]];call('lobby.order',{order:ids});return false}
 case 'kick':{const m=net.view.members.find(x=>x.pid===el.dataset.pid);ask(seat,`Remove ${m?m.name:'this player'}?`,'They can join again with the code.','Remove',()=>call('lobby.kick',{to:el.dataset.pid}));break}
 case 'lrole':{const to=el.dataset.r==='table'?'table':'player';
  if(to==='player'&&!net.profile){flash('Set up your profile from the start screen first.');return false}
  if(net.busy)return false;busy(true);
  (async()=>{if(to==='table')await ensureTable();const other=credFor(to);return api('lobby.switch',{sid:net.sid,other:{pid:other.pid,key:other.key}})})()
   .then(v=>{net.saved=Object.assign({},net.saved,{as:to});useView(v)}).catch(e=>flash(e.message)).finally(()=>{busy(false);render()});return false}
 case 'start':call('lobby.start',{});return false;
 case 'leave':{const playing=st&&net.view.me.role==='player'&&net.view.session.status==='playing';
  ask(seat,playing?'Leave for Now?':'Leave This Game?',playing?'Your seat stays at the table. Rejoin from the start screen. While you’re away, the host can '+({shift:'keep all five cards or fold for you, then enter your cards at the reveal.',redlion:'Stay for you, then enter your cards at the reveal.',spike:'Stand for you, then enter your cards at the reveal.'}[roomGame()]||'Draw or Stand for you.'):'You can join again with the code while the game is open.',playing?'Leave for Now':'Leave',
   ()=>{const sid=net.sid;if(!playing)api('session.leave',{sid}).catch(()=>{});leaveOnline(!playing);view='title';render()});break}
 case 'leave-done':leaveOnline(true);view='title';break;
 case 'give-open':u.give=true;break;
 case 'give':u.give=false;u.menu=false;call('host.give',{to:el.dataset.pid});return false;
 case 'claim':u.menu=false;call('host.claim',{});return false;
 case 'view-tab':net.tab=el.dataset.t;u.menu=false;break;
 case 'as':net.as=+el.dataset.i;net.tab='me';loadSite();break;
 case 'as-done':net.as=null;break;
 case 'tshape':tshape=el.dataset.s==='round'?'round':'rect';try{localStorage.setItem(SHAPE_KEY,tshape)}catch(e){}u.menu=false;break;
 case 'tt-guest':tt.guest0=!tt.guest0;saveTT();break;
 case 'ac-open':case 'ac-back':case 'ac-fold':case 'ac-one':case 'ac-x':achHandle(a,el);return false;
 case 'nh-open':openNights();return false;
 case 'st-open':openStats();return false;
 case 'st-tab':net.stTab=el.dataset.t;break;
 case 'st-card':net.stCard=el.dataset.t;break;
 case 'nh-night':openNight(el.dataset.id);return false;
 case 'nh-list':view='nights';break;
 case 'nh-back':view='profile';break;
 case 'tt-pick':tt.set.pick=true;break;
 case 'tt-pick-x':tt.set.pick=false;break;
 case 'tt-link':tt.set.pick=false;ttLink(el.dataset.pid||null);return false;
 case 'tt-cancel':case 'tt-unlink':ttUnlink();break;
 case 'tt-claim':ttClaim(seat);return false;
 case 'lk-yes':{const k=net.link;if(!k||net.busy)return false;net.seen.add(k.code);busy(true);
  api('link.confirm',{code:k.code},'player').then(r=>{net.link=null;view='title';flash(`You’re linked as Player ${r.seat+1}${r.from?' in '+r.from+'’s game':''}. The night’s results will go to your stats.`)})
   .catch(e=>{net.link=null;view='title';flash(e.message)}).finally(()=>{busy(false);render()});return false}
 case 'lk-no':{const k=net.link;if(k){net.seen.add(k.code);if(k.asked)api('link.decline',{code:k.code},'player').catch(()=>{})}net.link=null;view='title';break}
 case 'cl-yes':{const c=net.claim;if(!c||net.busy)return false;busy(true);
  api('claim.confirm',{code:c.code},'player').then(()=>{net.claim=null;net.claimIn='';net.stats=null;view='profile';flash('That night has been added to your stats.')})
   .catch(e=>flash(e.message)).finally(()=>{busy(false);render()});return false}
 case 'pf-claim':openClaim(net.claimIn);return false;
 case 'proxy-deal':{const i=+el.dataset.i;(async()=>{if(await sendAct({type:'DEAL',seat:i}))await sendAct({type:'READY',seat:i});net.as=null;render()})();return false}
 default:return false;
 }
}
