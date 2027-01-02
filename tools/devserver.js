/* Local test server: serves the site and runs the online game server
   in memory, so several browser tabs can play a game together.
   Run:  node tools/devserver.js [port]
   Open: http://localhost:8787/?api=/api */
const http=require('http'),fs=require('fs'),path=require('path');
const E=require('../src/engine.js');
const {createCore,memoryStore}=require('../server/core.js');
const AW=require('../server/awards.js');
const {createAdmin}=require('../server/admin.js');
const ROOT=path.join(__dirname,'..'), PORT=+process.argv[2]||8787;
const store=memoryStore(), core=createCore(store,E), admin=createAdmin(store,E,core);
/* the admin API here skips sign-in: a stand-in admin, for local tests only */
const DEV_ADMIN={id:'dev',email:'dev@localhost'};
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript','.svg':'image/svg+xml','.json':'application/json','.png':'image/png'};
http.createServer((req,res)=>{
 if(req.method==='POST'&&req.url.startsWith('/api')){
  let body='';req.on('data',c=>{body+=c;if(body.length>1e6)req.destroy()});
  req.on('end',async()=>{let out;try{out=await core.handle(JSON.parse(body||'{}'),{ip:req.socket.remoteAddress||''})}catch(e){out={status:400,body:{error:'Bad JSON'}}}
   res.writeHead(out.status,{'content-type':'application/json'});res.end(JSON.stringify(out.body))});
  return;
 }
 if(req.method==='POST'&&req.url.startsWith('/admin-api')){
  let body='';req.on('data',c=>{body+=c;if(body.length>1e6)req.destroy()});
  req.on('end',async()=>{let out;try{out=await admin.handle(JSON.parse(body||'{}'),DEV_ADMIN)}catch(e){out={status:400,body:{error:'Bad JSON'}}}
   res.writeHead(out.status,{'content-type':'application/json'});res.end(JSON.stringify(out.body))});
  return;
 }
 if(req.method==='POST'&&req.url==='/__night'){ /* tests: add a made-up finished night */
  let body='';req.on('data',c=>body+=c);req.on('end',async()=>{const n=JSON.parse(body);await store.saveNight(n);
   for(const pid of n.pids||[]){const p=await store.getProfile(pid);if(p&&p.achievements)await store.updateProfile(pid,{achievements:AW.recount(p.achievements)})}   /* counted again at the next look */
   res.end('ok')});return;
 }
 if(req.method==='POST'&&req.url==='/__room'){ /* tests: add a made-up game room */
  let body='';req.on('data',c=>body+=c);req.on('end',async()=>{const s=await store.insertSession(JSON.parse(body));res.end(s.id)});return;
 }
 if(req.method==='POST'&&req.url==='/__seen'){ /* tests: mark a player as away */
  let body='';req.on('data',c=>body+=c);req.on('end',()=>{const b=JSON.parse(body);store._setSeen(b.sid,b.pid,Date.now()-b.ago);res.end('ok')});return;
 }
 const url=decodeURIComponent(req.url.split('?')[0]);
 const file=path.normalize(path.join(ROOT,url==='/'?'index.html':url));
 if(!file.startsWith(ROOT)){res.writeHead(403);return res.end()}
 fs.readFile(file,(err,data)=>{if(err){res.writeHead(404);return res.end('Not found')}
  res.writeHead(200,{'content-type':TYPES[path.extname(file)]||'application/octet-stream','cache-control':'no-store'});res.end(data)});
}).listen(PORT,()=>console.log(`Dev server on http://localhost:${PORT}/?api=/api`));
