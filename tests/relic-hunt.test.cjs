const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../src/room.cjs'),G=require('../public/geometry.js');
const undo={type:'requestUndo',confirm:true};
function fixture(index=2){
 const r=R.newRoom('relic'),s=r.state,rel=s.relicHunt.relics[index];
 const a=s.reserve.find(m=>m.side==='A'),b=s.reserve.find(m=>m.side==='B');
 s.models=[{...a,x:rel.x,y:rel.y,z:rel.z},{...b,x:rel.x+3,y:rel.y,z:0}];
 s.deploy=null;s.reserve=[];s.active=a.id;
 const send=(c,face=4)=>R.applyCommand(r,c,()=>face);
 const claim=(id=a.id,relic=rel.id,actor='A')=>send({type:'claimRelic',actor,id,relic});
 const resolve=(face,actor='A')=>send({type:'resolveRoll',actor,key:r.state.pending.key},face);
 return {r,a,b,rel,send,claim,resolve};
}
test('Relic map has 48 x 48 board, 12-inch deployment strips, six fixed objectives, correct depth and height',()=>{
 const r=R.newRoom('high');
 R.applyCommand(r,{type:'scenario',scenario:'relic-hunt'});
 let s=r.state;
 assert.equal(G.W,48);assert.equal(G.boardHeight(s),48);assert.equal(G.zone(s),12);
 assert.ok(!s.high);assert.equal(s.relicHunt.relics.length,6);
 assert.equal(s.relicHunt.relics[4].z,-3);
 assert.ok(s.terrain.some(t=>t.material==='megalith'&&t.z>12&&t.solid));
 assert.ok(s.terrain.some(t=>t.material==='earth'&&t.z===2));
 assert.ok(s.terrain.some(t=>t.material==='earth'&&t.z===5));
 assert.equal(s.terrain.filter(t=>t.bridge).length,8);
 assert.ok(s.terrain.every(t=>t.vertices.length>=3&&t.x>=-1e-7&&t.y>=-1e-7&&t.x+t.w<=48+1e-7&&t.y+t.h<=48+1e-7));
 const m=s.reserve[0],q=G.deploymentSpot(m,s,{x:12,y:12});assert.ok(q.x+m.r<=12+1e-8);
 R.applyCommand(r,undo);assert.ok(r.state.high);assert.equal(G.boardHeight(r.state),36);
});
test('Rotated shape collision uses its true footprint, and solid tall buildings cannot be climbed',()=>{
 const s=R.newRoom('relic').state;
 const diamond=s.terrain.find(t=>t.name==='Northern bastion west');
 assert.equal(G.inside({x:diamond.x+.01,y:diamond.y+.01},diamond),false);
 assert.equal(G.surface({x:diamond.x+diamond.w/2,y:diamond.y+diamond.h/2},s),6);
 const wall=s.terrain.find(t=>t.name==='Monolithic L-shaped tower west');
 const p={x:wall.x+1,y:wall.y+wall.h-1,z:0},m={...s.reserve[0],r:60/50.8,bodyHeight:100/25.4};
 assert.equal(G.surface(p,s),0);assert.equal(G.valid(p,m,s),false);
});
test('60mm bases may stand on every bridge and traverse the narrow deck with radius overhang',()=>{
 const s=R.newRoom('relic').state,m={...s.reserve[0],r:60/50.8,bodyHeight:100/25.4,m:6};
 for(const t of s.terrain.filter(t=>t.bridge)){
   const [a,b,c,d]=t.vertices;
   const point={x:(a.x+c.x)/2,y:(a.y+c.y)/2,z:6};
   assert.ok(G.finalPosition(point,m,s),t.name);
   if(t.name==='Middle span west'){
     const start={x:(a.x+d.x)/2,y:(a.y+d.y)/2,z:6},end={x:(b.x+c.x)/2,y:(b.y+c.y)/2};
     const plan=G.planMove({...m,...start},[end],20,s);
     assert.ok(G.dist(plan,end)<.01);assert.equal(plan.z,6);
   }
 }
});
test('Pit is below grade: shared movement exposes descent and landing; ground occludes below-grade sight',()=>{
 const s=R.newRoom('relic').state,m={...s.reserve[0],r:60/50.8,bodyHeight:100/25.4,m:6,x:24,y:3.8,z:0};
 const target={x:24,y:9},risk=G.planMove(m,[target],6,s,'risk');
 assert.equal(risk.z,-3);assert.equal(risk.crossing.up,false);assert.equal(risk.crossing.price,0);
 const offer=G.planMove(m,[target],6,s,'safe',true);assert.equal(offer.ledge.up,false);
 const pit={...m,id:'inPit',bodyHeight:1.5,x:24,y:15,z:-3},ground={...m,id:'outside',bodyHeight:1.5,x:12,y:15,z:0};
 assert.equal(G.visibility(pit,ground,s).visible,false);
});
test('Relic claim is checked, side-specific, undoable, globally once per turn, and reusable next turn',()=>{
 const {r,a,b,rel,send,claim,resolve}=fixture();
 assert.throws(()=>claim(a.id,rel.id,'B'));
 assert.throws(()=>claim(a.id,'relic5'));
 claim();assert.equal(r.state.pending.kind,'relic');assert.equal(r.state.pending.risky,false);
 assert.throws(()=>resolve(4,'B'));assert.throws(()=>send({type:'resolveRoll',key:'stale',actor:'A'}));
 resolve(1);assert.equal(r.state.scores.A.points,0);assert.equal(r.state.relicHunt.relics.find(x=>x.id===rel.id).claimedTurn,0);
 assert.throws(()=>claim());send(undo);
 claim();resolve(4);assert.equal(r.state.scores.A.points,1);assert.equal(r.state.relicHunt.relics.find(x=>x.id===rel.id).claimedTurn,1);
 r.state.active=b.id;Object.assign(r.state.models[1],{x:rel.x,y:rel.y,z:rel.z});
 assert.throws(()=>claim(b.id,rel.id,'B'));
 send(undo);assert.equal(r.state.scores.A.points,0);assert.equal(r.state.relicHunt.relics.find(x=>x.id===rel.id).claimedTurn,0);
 claim();resolve(4);r.state.active=null;send({type:'turn'});
 assert.equal(r.state.turn,2);assert.equal(r.state.relicHunt.relics.find(x=>x.id===rel.id).claimedTurn,1);
});
test('Turns 4 and 5 award two VP and final turn result can be undone',()=>{
 const {r,send,claim,resolve}=fixture(5);
 r.state.active=null;
 for(let i=1;i<=3;i++)send({type:'turn'});
 r.state.active=r.state.models[0].id;claim();resolve(4);assert.equal(r.state.scores.A.points,2);
 r.state.active=null;send({type:'turn'});assert.equal(r.state.turn,5);
 r.state.active=r.state.models[0].id;claim();resolve(4);assert.equal(r.state.scores.A.points,4);
 r.state.active=null;send({type:'turn'});assert.equal(r.state.relicHunt.finished.winner,'A');
 assert.throws(()=>send({type:'turn'}));send(undo);assert.equal(r.state.relicHunt.finished,null);
});
test('A 60 mm base has a connected ground-level passage through the chapel doors and past both original pillars',()=>{
 const s=R.newRoom('relic').state,m={...s.reserve[0],r:60/50.8,bodyHeight:100/25.4,m:6};
 // Search supported centre positions at 0.1″ intervals; the actual movement
 // solver also validates each step so a grid route cannot jump through a wall.
 const queue=[[240,324]],prev=new Map([['240,324',null]]);
 let goal;
 for(let i=0;i<queue.length;i++){
   const [x,y]=queue[i];
   if(y>443){goal=[x,y];break;}
   for(const [a,b] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]){
     const key=a+','+b;
     if(a<205||a>275||b<320||b>455||prev.has(key))continue;
     const to={x:a/10,y:b/10,z:0};
     if(!G.finalPosition(to,m,s))continue;
     const plan=G.planMove({...m,x:x/10,y:y/10,z:0},[to],.1,s);
     if(G.dist(plan,to)>.001||plan.z!==0)continue;
     prev.set(key,[x,y]);queue.push([a,b]);
   }
 }
 assert.ok(goal,'60 mm passage must connect both chapel doors');
});
test('Diagonal pairs expire even if unclaimed, preserving VP and undo history',()=>{
 const {r,a,send,claim,resolve}=fixture(0);
 const relics=()=>r.state.relicHunt.relics;
 const numbers=()=>relics().map(x=>x.number);
 assert.deepEqual(relics().map(x=>[x.id,Math.sign(x.x-24),Math.sign(x.y-24)]),[
   ['relic1',-1,-1],['relic2',1,1],['relic3',1,-1],['relic4',-1,1],['relic5',0,-1],['relic6',0,1]]);
 claim();resolve(4);send({type:'end',actor:'A',id:a.id});
 send({type:'turn'});assert.deepEqual(numbers(),[3,4,5,6]);
 assert.equal(r.state.scores.A.points,1);
 send({type:'activate',actor:'A',id:a.id});assert.throws(()=>claim(),/unclaimed relic/);
 send(undo);send({type:'turn'});assert.deepEqual(numbers(),[5,6]);
 send(undo);assert.deepEqual(numbers(),[3,4,5,6]);
 send(undo);assert.deepEqual(numbers(),[1,2,3,4,5,6]);
 assert.equal(relics()[0].claimedTurn,1);
});
