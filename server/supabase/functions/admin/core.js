/* Table Top Sabacc: the parts of server/core.js the admin function uses (site settings, name cleaning, hashing, codes). */
(function(root){
"use strict";
const MOVE_ALPHA='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ONLINE_MS=30000, MOVE_MS=15*60000;
const LIMITS={startCredits:[100,100000],buyIn:[25,10000],chips:[1,20],tokens:[1,6]};
const SITE_DEFAULTS={announcement:{on:false,text:''},online:{on:true,message:'Online play is switched off for maintenance. Table Top still works.'},defaults:{startCredits:1050,buyIn:350,chips:8,tokens:3},play:{proxyDraw:false}};
function createCore(store,E){
 const randStr=(alpha,n)=>Array.from({length:n},()=>alpha[E.rnd(alpha.length)]).join('');
 const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
 const newKey=()=>{const a=new Uint8Array(32);crypto.getRandomValues(a);return hex(a)};
 async function sha(text){return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(text)))))}
 const badChar=c=>{const n=c.codePointAt(0);return n<32||(n>=127&&n<=159)||(n>=0x200b&&n<=0x200f)||(n>=0x2028&&n<=0x202e)||(n>=0x2060&&n<=0x206f)};
 const cleanName=n=>Array.from(String(n==null?'':n)).filter(c=>!badChar(c)).join('').replace(/\s+/g,' ').trim().slice(0,16);
 function cleanSettings(x){
  const s={startCredits:1050,buyIn:350,chips:8,tokens:3};
  for(const k in LIMITS){const v=Math.round(Number(x&&x[k]));if(Number.isFinite(v))s[k]=Math.min(LIMITS[k][1],Math.max(LIMITS[k][0],v))}
  if(s.buyIn>s.startCredits)s.buyIn=s.startCredits;
  return s;
 }
 async function site(){const s=store.getSettings?await store.getSettings():{};return {announcement:Object.assign({},SITE_DEFAULTS.announcement,s.announcement),online:Object.assign({},SITE_DEFAULTS.online,s.online),defaults:cleanSettings(Object.assign({},SITE_DEFAULTS.defaults,s.defaults)),play:{proxyDraw:!!(s.play&&s.play.proxyDraw)}}}
 return {ONLINE_MS,site,cleanSettings,cleanName,sha,newKey,randStr,MOVE_ALPHA,MOVE_MS};
}
root.SabaccCore={createCore};
})(globalThis);
