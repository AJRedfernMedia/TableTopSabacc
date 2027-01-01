/* ---------- SOUNDS (v0.4.35) ----------
   Every sound the Datapad makes, and who hears it. Each device keeps its own choice: off, turn (only the "Your Turn" chime) or all.
   A player's phone starts on turn; the Table Screen and the one phone of a Table Top game have no turn of their own, so they are
   off or all, and start off. Sounds start from the same events as the animations (src/motion.js), so an undo or a reload plays nothing.
   Dice and coins are recordings (src/sounds/, Kenney, kenney.nl, CC0); the rest is made here. Muting cuts off what is playing. */
const SND_KEY='sabacc-sound'+(new URLSearchParams(location.search).get('slot')||'');
const Sfx=(()=>{
 const START={phone:'turn',screen:'off',duo:'off'},NAMES={off:'Off',turn:'My Turn Only',all:'All Sounds'};
 let saved={};try{saved=JSON.parse(localStorage.getItem(SND_KEY))||{}}catch(e){}
 const kind=()=>mode!=='online'&&view!=='profile'?'duo':net.view&&net.view.me.role==='table'&&view!=='profile'?'screen':'phone';
 const opts=()=>kind()==='phone'?['off','turn','all']:['off','all'];
 /* the old tick box in Edit Profile, for anyone who had turned the chime off */
 const level=()=>{const k=kind(),v=saved[k];return opts().includes(v)?v:k==='phone'&&net.profile&&net.profile.sound===false?'off':START[k]};
 function set(v){const k=kind();if(!opts().includes(v))return;if(v==='off'&&level()!=='off')saved[k+'On']=level();saved[k]=v;
  try{localStorage.setItem(SND_KEY,JSON.stringify(saved))}catch(e){}if(v!=='all')hush();else load()}
 const toggle=()=>set(level()!=='off'?'off':opts().includes(saved[kind()+'On'])?saved[kind()+'On']:kind()==='phone'?'turn':'all');

 /* ---- the sound system: phones only let it start from a tap ---- */
 let ctx=null,out=null,noise=null,hall=null;const bufs={};
 /* ambient: silent mode wins, and music that is already playing carries on */
 function unlock(){if(ctx){if(ctx.state!=='running')ctx.resume().catch(()=>{});return}
  const A=window.AudioContext||window.webkitAudioContext;if(!A)return;
  try{if(navigator.audioSession)navigator.audioSession.type='ambient'}catch(e){}
  try{ctx=new A();const s=ctx.createBufferSource();s.buffer=ctx.createBuffer(1,1,22050);s.connect(ctx.destination);s.start(0);if(level()==='all')load()}catch(e){ctx=null}}
 /* a limiter, so two sounds at once never crackle */
 const dest=()=>{if(!out){out=ctx.createDynamicsCompressor();out.threshold.value=-6;out.ratio.value=8;out.connect(ctx.destination)}return out};
 const hush=()=>{if(out){out.disconnect();out=null}};
 /* fn(time zero, seconds gone since). The first tap may find the sound system still waking: a late sound is joined part way through, or dropped */
 function play(fn,log){
  if(!ctx)return;const t0=performance.now(),go=()=>{const late=(performance.now()-t0)/1000;if(late<.5&&ctx.state==='running'&&level()==='all'){fn(ctx.currentTime-late);Sfx.log.push(log);if(Sfx.log.length>40)Sfx.log.shift()}};
  try{ctx.state==='running'?go():ctx.resume().then(go).catch(()=>{})}catch(e){console.error(e)}}

 /* ---- recordings: at = when the first hit lands, which is where the animation's first one does ---- */
 const TAKES={dice:{at:.278,g:.85},chips:{at:.538,g:.68},pot:{at:.383,g:.8}};
 const load=()=>ctx&&Object.keys(TAKES).forEach(k=>bufs[k]||(bufs[k]=ctx.decodeAudioData(Uint8Array.from(atob(SAMPLES[k]),c=>c.charCodeAt(0)).buffer).then(b=>{
  const d=b.getChannelData(0);let m=0,i=0;for(const x of d)m=Math.max(m,Math.abs(x));while(Math.abs(d[i])<m*.05)i++;   /* browsers pad an MP3 differently, so find the first hit */
  return {b,skip:Math.max(0,i/b.sampleRate-.004)}})));
 function take(k){if(!ctx)return;load();const t0=performance.now();bufs[k].then(({b,skip})=>{const gone=(performance.now()-t0)/1000;if(gone>.25)return;
  play(z=>{const s=ctx.createBufferSource(),g=ctx.createGain(),t=z-gone+TAKES[k].at,late=Math.max(0,ctx.currentTime-t);s.buffer=b;g.gain.value=TAKES[k].g;s.connect(g).connect(dest());s.start(t+late,skip+late)},k)}).catch(e=>console.error(e))}

 /* ---- made in code ---- */
 const rough=s=>()=>(s=s*16807%2147483647)/1073741823.5-1;
 const hissed=()=>{if(!noise){noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);const d=noise.getChannelData(0),r=rough(7);for(let i=0;i<d.length;i++)d[i]=r()}return noise};
 const room=()=>{if(!hall){const n=ctx.sampleRate*1.3|0,r=rough(99);hall=ctx.createBuffer(2,n,ctx.sampleRate);for(let k=0;k<2;k++){const d=hall.getChannelData(k);let lp=0;for(let i=0;i<n;i++){lp+=(r()-lp)*.35;d[i]=lp*Math.exp(-5.5*i/n)}}}return hall};
 const env=(t,g,a,d)=>{const e=ctx.createGain();e.gain.setValueAtTime(.0001,t);e.gain.linearRampToValueAtTime(g,t+a);e.gain.exponentialRampToValueAtTime(.0001,t+a+d);return e};
 function tone(o,t,f,g,d,{type='sine',a=.003,to=0}={}){const s=ctx.createOscillator();s.type=type;s.frequency.setValueAtTime(f,t);if(to)s.frequency.exponentialRampToValueAtTime(to,t+a+d);s.connect(env(t,g,a,d)).connect(o);s.start(t);s.stop(t+a+d+.05)}
 function hiss(o,t,f,q,g,d,{a=.001,to=0}={}){const s=ctx.createBufferSource(),b=ctx.createBiquadFilter();s.buffer=hissed();b.type='bandpass';b.Q.value=q;b.frequency.setValueAtTime(f,t);if(to)b.frequency.exponentialRampToValueAtTime(to,t+a+d);s.connect(b).connect(env(t,g,a,d)).connect(o);s.start(t,Math.abs(t*7.3)%1.2);s.stop(t+a+d+.05)}
 const body=(o,t,f,g,d,r)=>r.forEach(([m,k,l])=>tone(o,t,f*m,g*k,d*l,{a:.001}));
 const wood=(o,t,f,g,d)=>{body(o,t,f,g,d,[[1,1,1],[3.93,.28,.28],[9.2,.08,.1]]);hiss(o,t,2200,.9,g*.16,.012)};
 const bell=(o,t,f,g,d)=>body(o,t,f,g,d,[[1,1,1],[2,.45,.7],[3.01,.25,.5],[4.18,.14,.35]]);
 const blip=(o,t,f,g,d)=>{tone(o,t,f,g,d,{type:'triangle'});tone(o,t,f*2.005,g*.22,d*.5)};
 /* o is the dry sound, w also rings round the room */
 const MADE={
  shift:[1.41,(o,t,w)=>{hiss(o,t-.34,500,1.2,.3,.1,{a:.32,to:2600});tone(o,t,240,.6,.4,{to:92});hiss(o,t,900,.7,.4,.06);[220,329.6,440,493.9].forEach((f,i)=>bell(w,t+.02+i*.035,f,.17,1.1))}],
  card:[1.18,(o,t)=>{tone(o,t,340,.3,.12,{type:'triangle',a:.03,to:1250});blip(o,t+.17,880,.4,.11);blip(o,t+.2,1318,.22,.12)}],
  win:[.99,(o,t,w)=>[[0,293.7],[.09,329.6],[.18,440],[.29,587.3]].forEach(([d,f],i)=>{wood(o,t+d,f,.34+i*.05,.42);wood(w,t+d,f*2,.1,.3)})],
  pure:[.69,(o,t,w)=>{tone(o,t+.3,196,.35,.6,{a:.004,to:98});[[0,293.7],[.08,440],[.16,493.9],[.3,587.3],[.3,740],[.3,880]].forEach(([d,f])=>{wood(o,t+d,f,.24,.6);bell(w,t+d,f,.11,1.5)});[1174.7,1480,1760,2349,2960].forEach((f,i)=>bell(w,t+.55+i*.065,f,.06,.9))}]};
 const made=(k,at)=>play(z=>{const [g,fn]=MADE[k],o=ctx.createGain(),w=ctx.createGain(),v=ctx.createConvolver(),wet=ctx.createGain();o.gain.value=w.gain.value=g;v.buffer=room();wet.gain.value=.9;
  o.connect(dest());w.connect(dest());w.connect(v).connect(wet).connect(dest());fn(o,Math.max(ctx.currentTime+(k==='shift'?.35:0),z+at),w)},k);

 /* ---- the moments, called as each animation starts ---- */
 const on=()=>level()==='all'&&!document.hidden;
 const mine=i=>kind()!=='phone'||i===net.view.me.seat||i===net.as;   /* a phone only cheers for its own player */
 let rolledAt=0;   /* both halves of the phone roll the same dice */
 return {log:[],kind,level,set,toggle,unlock,opts,names:NAMES,
  /* the "Your Turn" chime, as it has always been */
  chime(){if(level()==='off')return;
   try{if(navigator.vibrate)navigator.vibrate([90,60,90])}catch(e){}
   if(!ctx)return;
   try{if(ctx.state!=='running')ctx.resume().catch(()=>{});const t=ctx.currentTime;Sfx.log.push('turn');
    [[659,0],[880,.16]].forEach(([f,d])=>{const o=ctx.createOscillator(),g=ctx.createGain();o.type='triangle';o.frequency.value=f;
     g.gain.setValueAtTime(0,t+d);g.gain.linearRampToValueAtTime(.22,t+d+.02);g.gain.exponentialRampToValueAtTime(.001,t+d+.35);o.connect(g).connect(ctx.destination);o.start(t+d);o.stop(t+d+.4)})}catch(e){}},
  /* two dice; a matching pair of Spike dice is a Sabacc Shift!, which rings as they knock together */
  dice(){const n=Date.now();if(!on()||n-rolledAt<200)return;rolledAt=n;take('dice');const g=st&&st.game,d=g&&g.spike;if(d&&d[0]===d[1])made('shift',Motion.calm()?.6:MOTION.roll/1000+.11)},
  chips(){if(on())take('chips')},
  card(){if(on())made('card',.1)},
  win(at,pure){const R=st.game&&st.game.results;if(!on()||!R)return;const w=R.rows.filter(r=>r.win&&mine(r.i)).map(r=>r.i);if(w.length)made(w.some(pure)?'pure':'win',at+.1)},
  pot(){if(on()&&st.game.winners.some(mine))take('pot')}};
})();
/* the speaker beside Menu: a cross is off, one wave is my turn only, two waves are everything */
const spk=()=>{const v=Sfx.level();return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor"/><path d="${v==='off'?'M16 9.500l5 5M21 9.500l-5 5':'M15.800 9a4.200 4.200 0 0 1 0 6'+(v==='all'?'M18.600 6.300a8 8 0 0 1 0 11.400':'')}"/></svg>`};
const soundBtn=()=>{const v=Sfx.level();return `<button class="spkb ${v}" data-a="sound" aria-label="${v==='off'?'Turn Sound On':'Mute'}">${spk()}</button>`};
const soundRow=()=>{const v=Sfx.level(),o=Sfx.opts();return `<div class="sndbox"><p class="muted small">${spk()}Sound ${'vibrate' in navigator&&o.length>2?'and Buzz ':''}on This ${Sfx.kind()==='screen'?'Screen':'Phone'}</p><div class="tabs">${o.map(k=>`<button class="${v===k?'on':''}" aria-pressed="${v===k}" data-a="sound-set" data-s="${k}">${o.length<3&&k==='all'?'On':Sfx.names[k]}</button>`).join('')}</div></div>`};
