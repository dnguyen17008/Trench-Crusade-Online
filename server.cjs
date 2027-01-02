const http=require('node:http'),fs=require('node:fs'),path=require('node:path');const R=require('./src/room.cjs');const rooms=new Map();const port=Number(process.env.PORT||3000);
// Serve one matching page, geometry script and rules engine per server run.
const run=require('node:crypto').randomUUID();
const {W,boardHeight}=require('./public/geometry.js');
const catalog=require('./data/index.cjs'),library=require('./data/library.cjs');
require('./data/check.cjs')(catalog,library.armouries,require('./public/glossary.js'));
const {files,images}=require('./data/art.cjs')(catalog.models);
const miniatures=fs.readFileSync(path.join(__dirname,'public','miniatures.js'),'utf8')
  .replace('/*MODEL_IMAGES*/null',()=>JSON.stringify(images));
const companion=fs.readFileSync(path.join(__dirname,'public','companion.js'));
const glossaryScript=fs.readFileSync(path.join(__dirname,'public','glossary.js'),'utf8')
  .replace('/*GLOSSARY_DATA*/null',()=>JSON.stringify(library.glossary).replaceAll('<','\\u003c'));
const geometry=glossaryScript+'\n;\n'+fs.readFileSync(path.join(__dirname,'public','geometry.js'),'utf8');
const builderScripts=['builder.js','builder-ui.js'].map(file=>fs.readFileSync(path.join(__dirname,'public',file),'utf8')).join('\n;\n');
const page=fs.readFileSync(path.join(__dirname,'public','index.html'),'utf8').replaceAll('__SERVER_RUN__',run)
  .replace('/*BUILDER_CATALOG*/null',()=>JSON.stringify({...catalog,portraits:images.portraits,armouries:library.armouries}).replaceAll('<','\\u003c'))
  .replace('/*PRESETS*/[]',()=>JSON.stringify(require('./src/presets.cjs')).replaceAll('<','\\u003c'));
function get(k){
 if(!rooms.has(k)){
   const room=R.newRoom(k.startsWith('sandbox-')?false:k.startsWith('relic-')?'relic':'high');
   room.state.board={width:W,height:boardHeight(room.state),run};
   rooms.set(k,room);
 }
 return rooms.get(k);
}
function asset(res,type,body){
 res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store'});
 res.end(body);
}
const send=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
const broadcast=r=>{for(const res of r.clients)res.write(`data: ${JSON.stringify(r.state)}\n\n`);};
const {privateHost,playtest}=require('./src/online.cjs');
const online=process.argv.includes('--online') ? playtest(privateHost()) : null;
const server=http.createServer((req,res)=>{
 if(online && !online.allow(req,res))return;
 let url;
 try {url=new URL(req.url,'http://localhost');} catch {return send(res,400,{error:'Invalid URL'});}
 const key=url.searchParams.get('room')||'demo';if(!/^[a-zA-Z0-9_-]{1,64}$/.test(key))return send(res,400,{error:'Invalid room'});if(url.pathname==='/events'&&req.method==='GET'){const r=get(key);res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive','X-Accel-Buffering':'no'});r.clients.add(res);res.write(`data: ${JSON.stringify(r.state)}\n\n`);const timer=setInterval(()=>res.write(': heartbeat\n\n'),15000);res.on('close',()=>{clearInterval(timer);r.clients.delete(res);});return;}if(url.pathname==='/command'&&req.method==='POST'){let body='';req.on('data',c=>{body+=c;if(body.length>65536)req.destroy();});req.on('end',()=>{try{const cmd=JSON.parse(body),r=get(key);if(cmd.rev!==r.state.rev)return send(res,409,{error:'Board changed. Retry action.',state:r.state});R.applyCommand(r,cmd);broadcast(r);send(res,200,r.state);}catch(e){send(res,400,{error:e.message});}});return;}if(url.pathname==='/state'&&req.method==='GET')return send(res,200,get(key).state);
 if(req.method==='GET'&&files.has(url.pathname)){
   res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
   return res.end(files.get(url.pathname));
 }
 if(url.pathname==='/builder.js'&&req.method==='GET')return asset(res,'application/javascript',builderScripts);
 if(url.pathname==='/miniatures.js'&&req.method==='GET')return asset(res,'application/javascript',miniatures);
 if(url.pathname==='/companion.js'&&req.method==='GET')return asset(res,'application/javascript',companion);
 if(url.pathname==='/geometry.js'&&req.method==='GET')return asset(res,'application/javascript',geometry);
 if(url.pathname==='/'&&req.method==='GET')return asset(res,'text/html',page);
 send(res,404,{error:'Not found'});});server.listen(port,online?.host ?? '0.0.0.0',()=>console.log(online ? online.invite(server.address().port) : `Trench Tabletop: http://localhost:${server.address().port}/?room=demo`));
