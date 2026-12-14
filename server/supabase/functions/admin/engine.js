/* Table Top Sabacc: the game engine (see src/engine.js). The admin function only needs its colours, badges and random numbers. */
(function(root){
"use strict";
const VERSION='0.2.1';
const TOKEN_IDS=['free-draw','refund','extra-refund','embezzlement','major-fraud','cook-the-books','mark-down','prime-sabacc','general-tariff','target-tariff','general-audit','target-audit','exhaustion','direct-transaction','embargo','immunity'];
const COLOURS=['#e8b964','#e0525a','#38cbbb','#a796ff','#8fd3ff','#b9d65c','#ff9f5a','#f27fd0'];
const AVATARS=TOKEN_IDS.slice();
const clone=o=>o==null?o:JSON.parse(JSON.stringify(o));
const rnd=n=>{try{const a=new Uint32Array(1),lim=Math.floor(4294967296/n)*n;do{crypto.getRandomValues(a)}while(a[0]>=lim);return a[0]%n}catch(e){return Math.floor(Math.random()*n)}};
root.SabaccEngine={VERSION,COLOURS,AVATARS,clone,rnd};
})(globalThis);
