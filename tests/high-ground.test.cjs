const fixtureRoom=require('./terrain-fixture.cjs');
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../src/room.cjs'),G=require('../public/geometry.js');
function game(second='hill3'){
 const r=R.newRoom('high'),s=r.state;
 s.models=['a5','b1','a1','b4'].map((id,i)=>({...s.reserve.find(m=>m.id===id),x:i%2?45:3,y:i*5+4,z:0}));
 s.deploy=null;s.reserve=[];
 const send=(c,face=4)=>R.applyCommand(r,c,()=>face);
 send({type:'priority',side:'A',objective:'hill1'});
 send({type:'priority',side:'B',objective:second});
 return {r,send};
}
const undo={type:'requestUndo',confirm:true};
test('Wide layout, side strips, deployment limits and priced objectives',()=>{
 const r=R.newRoom('high'),send=c=>R.applyCommand(r,c);
 assert.throws(()=>send({type:'scenario',scenario:'five-heights'}),/known scenario/);
 send({type:'scenario'});assert.ok(r.state.relicHunt);
 send({type:'scenario'});
 assert.deepEqual(r.state.terrain.filter(t=>t.objective).map(t=>[t.x+t.w/2,t.y+t.h/2,t.z]),
 [[16,10,3],[32,10,3],[24,18,3],[16,26,3],[32,26,3]]);
 send({type:'deploy',id:'a1',x:10,y:10});send({type:'deploy',id:'b1',x:38,y:10});
 const [a,b]=r.state.models;
 assert.ok(Math.abs(b.x-b.r-a.x-a.r-28)<.02);
 assert.throws(()=>send({type:'scenario'}));
 const p=G.planMove({...a,x:24,y:14},[{x:24,y:18}],6,r.state);
 assert.equal(p.z,0);assert.ok(p.used<2&&p.reason.includes('need 6'));
});
test('Priority locks are private, undoable and side specific',()=>{
 const {r,send}=game();
 send(undo);assert.deepEqual(r.secrets,{A:'hill1'});
 assert.throws(()=>send({type:'turn'}));
 for(const [side,actor,objective] of [['B','A','hill2'],['A','A','hill3'],['B','B','bags6']])
   assert.throws(()=>send({type:'priority',side,actor,objective}));
 send({type:'priority',side:'B',objective:'hill1'});
 assert.deepEqual(r.state.high,{locked:{A:true,B:true},rounds:[],finished:null});
 assert.equal(r.state.secrets,undefined);
});
test('Nearby majority, sole occupant, tie and Out exclusion',()=>{
 const {r}=game(),[a,b,c,d]=r.state.models,owner=()=>G.objectiveControl(r.state)[0].owner;
 Object.assign(b,{x:19.4,y:10});Object.assign(d,{x:19.4,y:8});
 assert.equal(owner(),'B');
 Object.assign(a,{x:15,y:10,z:3});assert.equal(owner(),'A');
 Object.assign(b,{x:17,y:10,z:3});assert.equal(owner(),'B');
 d.status='Out';assert.equal(owner(),null);
 b.status='Out';assert.equal(owner(),'A');
});
test('Control scores each turn, both priorities and eligible deeds once at the end',()=>{
 const {r,send}=game();
 Object.assign(r.state.models[0],{x:16,y:10,z:3});
 Object.assign(r.state.models[2],{x:24,y:18,z:3});
 for(const deed of [0,5])send({type:'score',side:'A',deed});
 for(let i=1;i<=4;i++){send({type:'turn'});assert.equal(G.vp(r.state,'A'),4*i);}
 send({type:'turn'});assert.equal(G.vp(r.state,'A'),27);
 assert.equal(r.state.high.finished.winner,'A');assert.equal(r.state.high.reveal.B,'hill3');
 assert.throws(()=>send({type:'turn'}));
 send(undo);assert.equal(r.state.high.reveal,undefined);assert.equal(G.vp(r.state,'A'),16);
 send({type:'turn'});assert.equal(G.vp(r.state,'A'),27);
});
test('Coincident priorities award both bonuses to the final holder',()=>{
 const {r,send}=game('hill1');
 Object.assign(r.state.models[1],{x:16,y:10,z:3});
 for(let i=0;i<5;i++)send({type:'turn'});
 assert.equal(G.vp(r.state,'B'),16);
});
test('Flee and elimination end play immediately, a scoreless game draws',()=>{
 const {r,send}=game();
 send({type:'flee',side:'A'});assert.equal(r.state.high.finished.winner,'B');send(undo);
 for(const id of ['b1','b4'])send({type:'status',id,status:'Out'});
 assert.equal(r.state.high.finished.winner,'A');send(undo);
 for(let i=0;i<5;i++)send({type:'turn'});
 assert.equal(r.state.high.finished.winner,null);
});
test('Diving melee kill scores immediately and records the deed, undo reverses both',()=>{
 const {r,send}=game(),[a,,,d]=r.state.models;
 r.state.active=a.id;a.dive=true;
 Object.assign(d,{x:a.x+a.r+d.r+.3,y:a.y,tough:false,armour:0});
 send({type:'fight',id:a.id,target:d.id,weapon:0});
 for(const type of ['resolveRoll','chooseInjurySpend','resolveRoll'])send({type,key:r.state.pending.key},6);
 assert.equal(G.vp(r.state,'A'),1);assert.ok(r.state.scores.A.deeds.includes(2));
 send(undo);assert.equal(G.vp(r.state,'A'),0);assert.deepEqual(r.state.scores.A.deeds,[]);
});

// Retain the original multi-level and ladder regression scenarios off the live map.
function legacy(s){
 const terrain=s.terrain.filter(t=>t.objective),middle=18;
 for(const t of terrain)t.z=6;
 // Paired staging terraces share a face with each objective. Leave the outer faces exposed.
 for(const [x,y] of [[18.5,8],[25.5,8],[17.5,16],[26.5,16],[18.5,24],[25.5,24]]){
   terrain.push({id:'terrace'+terrain.length,name:'Terrace',kind:'platform',x,y,w:4,h:4,z:3,opaque:true,cover:true});
 }
 // Keep the two cross-board lanes and the central 3″ slots open.
 // Rotate each position 180° for the opposite deployment.
 function pair(name,kind,x,y,w,h){
   for(const [a,b] of [[x,y],[G.W-x-w,2*middle-y-h]])
     terrain.push({id:(kind==='cover'?'bags':'post')+terrain.length,name,kind,
       x:a,y:b,w,h,lookout:kind==='platform',z:kind==='cover'?.8:3,opaque:true,cover:true});
 }
 // Block oblique shots into a staging area while leaving a route on either side.
 pair('Lookout','platform',10,15.5,3,3);
 // Face incoming east/west fire. Thin front-line banks leave 3″ to the hills.
 pair('Sandbags','cover',10,3,.5,3);
 pair('Sandbags','cover',10,22.25,.5,3);
 pair('Sandbags','cover',19,3,.75,1.5);
 s.terrain=terrain;
 return s;
}
function atLedge(x,z){
 const {r,send}=game(),m=r.state.models[0];
 legacy(r.state);
 Object.assign(m,{x,y:10,z,r:.5,m:6});
 r.state.active=m.id;
 const act=(c,face)=>send({id:m.id,key:r.state.pending?.key,...c},face);
 return {r,act};
}
test('Legacy layout: every objective has a priced adjoining terrace, with no free step in either direction',()=>{
 const s=legacy(R.newRoom('high').state);
 for(const t of s.terrain.filter(t=>t.objective)){
   const y=t.y+2.5,top=t.x+2.5;
   const terrace=s.terrain.find(v=>v.z===3&&y>v.y&&y<v.y+v.h&&(v.x+v.w===t.x||v.x===t.x+t.w));
   assert.ok(terrace);
   const sign=terrace.x<t.x?-1:1;
   for(const up of [true,false]){
     const start={...s.reserve[0],r:.5,x:top+sign*(up?3:2),y,z:up?3:6};
     const goal={x:up?top:terrace.x+2,y};
     const plan=G.planMove(start,[goal],6,s,'safe',true);
     assert.equal(plan.ledge.up,up);
     const safe=G.planMove(start,[goal],6,s,'safe');
     assert.equal(safe.used,6);assert.equal(safe.z,up?6:3);
     assert.ok(G.supported(safe,start,s));
   }
 }
});
test('Downward Climb costs 3 on a pass, fails above, and cancels without losing the jump option',()=>{
 for(const face of [1,5]){
   const {r,act}=atLedge(18,6);
   act({type:'move',action:'Move',points:[{x:20,y:10}]});
   const choice={type:'chooseClimb',choice:'climbDown'};
   assert.throws(()=>act({...choice,actor:'B'}));
   act(choice);act({type:'cancelRoll'});
   assert.equal(r.state.pending.riskLeft,6);
   act(choice);assert.equal(r.state.pending.kind,'climb');
   act({type:'resolveRoll'},face);
   assert.equal(r.state.models[0].z,face===5?3:6);
   assert.equal(r.state.models[0].status,'Ready');
   if(face===5)assert.equal(r.state.resume.remaining,3);
   else assert.equal(r.state.active,null);
   act(undo);assert.equal(r.state.models[0].z,6);assert.equal(r.state.pending,null);
 }
});
test('Disengage can climb after reactions, stop, or fail a jump onto a terrace',()=>{
 for(const choice of ['risk','stop','safe','climbDown']){
   const up=choice==='safe';
   const {r,act}=atLedge(up?19:18,up?3:6);
   Object.assign(r.state.models[1],{x:up?20.25:16.75,y:10,z:up?3:6,r:.5});
   act({type:'disengage',x:up?16:20,y:10});
   assert.equal(r.state.pending.stage,'strikeChoice');
   act({type:'freeStrike',skip:true});
   assert.equal(r.state.pending.stage,'ledge');
   act({type:'chooseClimb',choice});
   if(r.state.pending)act({type:'resolveRoll'},choice==='risk'?1:5);
   assert.equal(r.state.models[0].z,up||choice==='stop'?6:3);
   assert.equal(r.state.models[0].status,choice==='risk'?'Down':'Ready');
   if(choice==='climbDown')assert.equal(r.state.resume.remaining,3);
   act(undo);assert.deepEqual(r.state.models[0].spent,[]);
 }
});
test('Near-edge placement stays tangent on ground, top and rounded corner',()=>{
 const s=R.newRoom('high').state;
 for(const [x,y,z,dx,dy] of [[11,10,0,13.48,10],[16,10,3,13.52,10],[12,6,0,13.4,7.4]]){
   const m={...s.reserve[0],x,y,z,r:.5};
   const p=G.placement(m,[{x:dx,y:dy}],6,s);
   assert.equal(p.z,z);assert.ok(!p.ledge&&G.supported(p,m,s));
   assert.ok(Math.abs((z?p.x-13.5:G.rectDist(p,s.terrain[0]))-.5)<.003);
 }
});
test('Mid-Dash terrace ascent and checked descent share one checkpoint',()=>{
 const {r,act}=atLedge(19,3);
 // Include the Castigator to allow free Dash direction in this routing fixture.
 r.state.models.push({...R.newRoom('high').state.reserve.find(m=>m.id==='a4'),x:3,y:3,z:0});
 act({type:'dash'});act({type:'resolveRoll'},5);
 act({type:'move',action:'Dash',points:[{x:16,y:10}]});
 act({type:'chooseClimb',choice:'risk'});act({type:'resolveRoll'},5);
 assert.equal(r.state.models[0].z,6);assert.equal(r.state.resume.remaining,3);
 act({type:'continueMove',points:[{x:20,y:10}]});
 assert.equal(r.state.pending.safeEnd,null);
 act({type:'chooseClimb',choice:'climbDown'});act({type:'resolveRoll'},5);
 assert.equal(r.state.models[0].z,3);assert.equal(r.state.resume,undefined);
 act(undo);assert.deepEqual(r.state.models[0].spent,[]);
});

test('Doom can spend a full Dash descending onto a terrace needing 0.25″ of alignment',()=>{
 const {r,send}=game(),doom=r.state.models[1];
 legacy(r.state);
 r.state.active=doom.id;
 Object.assign(doom,{x:21.5+doom.r,y:16.39,z:6});
 const act=c=>send({actor:'B',id:doom.id,key:r.state.pending?.key,...c},5);
 act({type:'dash'});act({type:'resolveRoll'});
 const roll=r.state.lastRoll.key;
 act({type:'move',action:'Dash',points:[{x:19,y:16.39}]});
 assert.equal(r.state.pending.remaining,6);
 assert.equal(r.state.pending.safeEnd.z,3);
 assert.ok(Math.abs(r.state.pending.safeEnd.y-16.64)<.001);
 act({type:'chooseClimb',choice:'safe'});
 const m=r.state.models[1];
 assert.equal(m.z,3);assert.ok(G.supported(m,m,r.state));
 assert.equal(r.state.lastRoll.key,roll);assert.ok(!r.state.resume&&!m.dashReady);
 send(undo);assert.equal(r.state.models[1].z,6);
 const s=r.state,u=s.models[1];
 Object.assign(s.models[0],{x:20.85,y:16.64,z:3});
 assert.equal(G.planMove(u,[{x:19,y:16.39}],6,s,'safe').crossing,null);
});
test('Sample heights preserve base sizes and apply to both maps',()=>{
 for(const map of [true,'high']){
   const s=fixtureRoom(map).state;
   for(const m of s.reserve){
     const base=Math.round(m.r*50.8);
     if(['a2','a3'].includes(m.id))assert.equal(base,60);
     assert.equal(Math.round(m.bodyHeight*25.4),({25:36,32:40,40:50,50:70,60:100})[base]);
   }
 }
});
test('Vanga skirts the terrace corner when charging Doom without paying for a climb',()=>{
 const {r,send}=game(),s=r.state;
 legacy(s);
 const a=s.models.find(m=>m.id==='a1'),b=s.models.find(m=>m.id==='b1');
 Object.assign(a,{x:24.8,y:12.5,z:0});Object.assign(b,{x:30,y:13.5,z:0});s.active=a.id;
 assert.ok(G.visibility(a,b,s).visible);
 const plan=G.chargePath(a,b,s,7,'safe');
 assert.equal(plan.crossing,null);
 assert.ok(plan.used>G.dist(a,plan));
 assert.ok(plan.path.every(q=>q.z===0&&G.supported(q,a,s)));
 send({type:'charge',id:a.id,target:b.id});
 send({type:'resolveRoll',key:r.state.pending.key},1);
 assert.equal(r.state.pending,null);
 const end=r.state.models.find(m=>m.id===a.id);
 assert.equal(end.z,0);assert.equal(G.combat(end,b,r.state).fight,'');
 send(undo);assert.equal(r.state.models.find(m=>m.id===a.id).x,a.x);
});

test('High Ground sandbags leave broad, unambiguous routes around raised terrain',()=>{
 const s=R.newRoom('high').state;
 const platforms=s.terrain.filter(t=>t.kind==='platform');
 const bags=s.terrain.filter(t=>t.kind==='cover');
 const gap=(a,b)=>Math.hypot(
   Math.max(0,a.x-(b.x+b.w),b.x-(a.x+a.w)),
   Math.max(0,a.y-(b.y+b.h),b.y-(a.y+a.h)));
 assert.equal(bags.length,12);
 assert.deepEqual(platforms.filter(t=>t.objective).map(t=>[t.x+t.w/2,t.y+t.h/2,t.z]),
   [[16,10,3],[32,10,3],[24,18,3],[16,26,3],[32,26,3]]);
 for(const bag of bags){

   assert.ok(bag.name==="Ammo"||bag.x>=10&&bag.x+bag.w<=38,'sandbag stays outside deployment strips');
   assert.ok(platforms.every(t=>gap(bag,t)>=3),'sandbag leaves 3-inch platform clearance');
 }
 for(let i=0;i<bags.length;i++)
   for(let j=i+1;j<bags.length;j++)
     assert.ok(gap(bags[i],bags[j])===0||gap(bags[i],bags[j])>=3,'separate barricades leave wide lanes');
});

test('High Ground keeps 3″ between separate pieces and mirrors each position',()=>{
 const {terrain}=R.newRoom('high').state;
 for(const [i,t] of terrain.entries()){
   assert.ok(terrain.some(v=>v.x===48-t.x-t.w&&v.y===36-t.y-t.h&&
     v.w===t.w&&v.h===t.h&&v.kind===t.kind&&v.z===t.z));
   assert.ok(Math.min(t.x,48-t.x-t.w,t.y,36-t.y-t.h)>=3);
   for(const v of terrain.slice(0,i)){
     const dx=Math.max(t.x-v.x-v.w,v.x-t.x-t.w),dy=Math.max(t.y-v.y-v.h,v.y-t.y-t.h);
     const gap=Math.hypot(Math.max(0,dx),Math.max(0,dy));
     // Only joined sandbag corners can touch.
     const joined=(dx===0&&dy<0||dy===0&&dx<0)&&
       (t.kind==='cover'&&v.kind==='cover');
     assert.ok(joined||gap>=3,t.id+' / '+v.id+' gap '+gap);
   }
 }
});

test('25, 32 and 60 mm bases can traverse both cross lanes, trench approaches and redoubt flanks',()=>{
 const s=R.newRoom('high').state;
 for(const profile of [s.reserve[3],s.reserve[0],s.reserve[1]]){
   for(const [x,y,X,Y] of [[8,14,40,14],[8,22,40,22],[20,4,20,14],[28,22,28,32],
     [19.75,14,19.75,22],[28.25,14,28.25,22]]){
     const m={...profile,x,y,z:0},goal={x:X,y:Y},distance=G.dist(m,goal);
     const plan=G.planMove(m,[goal],distance,s,'safe',true);
     assert.ok(G.dist(plan,goal)<.001&&plan.z===0&&!plan.ledge&&!plan.crossing);
     assert.ok(Math.abs(plan.used-distance)<.001);
     assert.ok(s.terrain.filter(t=>t.kind==='cover').every(t=>!G.hitsRect(m,goal,t)));
   }
 }
});

test('Flank banks protect nearby infantry, redoubts block incoming fire and open lanes retain LOS',()=>{
 const s=R.newRoom('high').state;
 for(const flip of [false,true]){
   const model=(x,y,side)=>({...s.reserve[0],id:side,side,x:flip?48-x:x,y:flip?36-y:y,z:0});
   const sight=(x,y,X,Y)=>G.visibility(model(x,y,'B'),model(X,Y,'A'),s);
   for(const [x,y] of [[9.37,4.5],[9.37,22.75],[21.37,6]]){
     const shot=sight(x+12,y,x,y);
     assert.ok(shot.visible&&shot.cover);
   }
   for(const y of [14,22]){
     const open=sight(20,y,9,y);
     assert.ok(open.visible&&!open.cover);
   }
   assert.equal(sight(20,17,8,17).visible,false);
   assert.ok(sight(16,14,8,14).visible);
 }
});

test('Lookout ladder round trip uses exactly one 6″ Move without rolls',()=>{
 const {r,act}=atLedge(9.5,0),m=r.state.models[0];
 m.y=17;
 act({type:'move',action:'Move',points:[{x:11.5,y:17}]});
 assert.ok(r.state.pending.lookout);
 act({type:'chooseClimb',choice:'safe'});
 assert.equal(r.state.models[0].z,3);
 assert.equal(r.state.resume.remaining,3);
 act({type:'continueMove',points:[{x:8,y:17}]});
 act({type:'chooseClimb',choice:'safe'});
 assert.equal(r.state.models[0].z,0);
 assert.ok(!r.state.resume&&!r.state.pending);
});

test('A lookout Dash can still jump for free and land Down on failure',()=>{
 for(const face of [1,5]){
   const {r,act}=atLedge(10.5,3);
   r.state.models[0].y=17;
   act({type:'dash'});act({type:'resolveRoll'},5);
   act({type:'move',action:'Dash',points:[{x:8,y:17}]});
   act({type:'chooseClimb',choice:'risk'});
   assert.equal(r.state.pending.kind,'jump');
   act({type:'resolveRoll'},face);
   assert.equal(r.state.models[0].z,0);
   assert.equal(r.state.models[0].status,face===1?'Down':'Ready');
   if(face===5)assert.equal(r.state.resume.remaining,6);
 }
});

test('Lookout disengagement offers the ladder after free strikes',()=>{
 const {r,act}=atLedge(10.5,3);
 r.state.models[0].y=17;
 Object.assign(r.state.models[1],{x:11.75,y:17,z:3,r:.5});
 act({type:'disengage',x:8,y:17});
 act({type:'freeStrike',skip:true});
 assert.ok(r.state.pending.lookout);
 act({type:'chooseClimb',choice:'safe'});
 assert.equal(r.state.resume.remaining,3);
 assert.equal(r.state.models[0].z,0);
});

test('Lookout charges can use the ladder either way or dive down',()=>{
 for(const up of [true,false]){
   const {r}=atLedge(up?9.5:10.5,up?0:3),[a,b]=r.state.models;
   a.y=17;
   Object.assign(b,{x:up?12:8,y:17,z:up?3:0,r:.5});
   const route=method=>G.chargePath(a,b,r.state,6,method).crossing;
   assert.equal(route('safe').price,3);
   assert.equal(route('safe').risky,false);
   if(!up)assert.ok(route('risk').dive);
 }
});

test('Every current raised piece is a single 3″ climb with room for an Anchorite',()=>{
 const s=R.newRoom('high').state,platforms=s.terrain.filter(t=>t.kind==='platform');
 assert.equal(platforms.length,11);
 for(const t of platforms){
   assert.equal(t.z,3);
   assert.ok(!t.lookout);
   const m={...s.reserve.find(v=>v.id==='a2'),x:t.x+t.w/2,y:t.y-60/50.8,z:0};
   const goal={x:m.x,y:t.y+t.h/2};
   for(const method of ['safe','risk']){
     const c=G.planMove(m,[goal],6,s,method).crossing;
     assert.equal(c.price,method==='safe'?6:3);
     assert.equal(c.landing.z,3);
     assert.ok(G.supported(c.landing,m,s));
   }
 }
});

test('Deployment snaps both sides onto supported roofs and keeps drafts consistent with server placement',()=>{
 const r=R.newRoom('high');
 for(const [id,x,y] of [['a1',3.1,8],['b1',44.9,28]]){
   const s=r.state,m=s.reserve.find(v=>v.id===id),spot=G.deploymentSpot(m,s,{x,y});
   assert.equal(spot.z,3);assert.ok(G.finalPosition(spot,m,s));
   const placed=R.applyCommand(r,{type:'deploy',id,x,y,z:99}).models.at(-1);
   assert.deepEqual({x:placed.x,y:placed.y,z:placed.z},spot);
 }
});
test('Manual place requires a clear footprint and matching surface, with grouped undo',()=>{
 const r=R.newRoom('high'),s=r.state;
 s.deploy=null;s.models=s.reserve.slice(0,2).map((m,i)=>({...m,x:2+i*3,y:2,z:0}));s.reserve=[];
 R.applyCommand(r,{type:'priority',side:'A',objective:'hill1'});
 R.applyCommand(r,{type:'priority',side:'B',objective:'hill2'});
 const depth=r.history.length;
 const [m,other]=s.models,place={type:'place',actor:'A',id:m.id};
 for(const p of [{x:5,y:8,z:0},{x:3.1,y:8},{x:2.9,y:8},{x:5,y:2},{x:5.5,y:15.5},{x:1,y:36},{x:5,y:8,actor:'B'}]){
   assert.throws(()=>R.applyCommand(r,{...place,...p}));
   assert.equal(r.history.length,depth);
 }
 const snap=G.placementSnap({x:other.x-other.r-m.r+.15,y:2},m,s);
 assert.ok(Math.abs(G.dist(snap,other)-m.r-other.r)<1e-8);
 assert.equal(G.placementSnap(other,m,s),null);
 const placed=R.applyCommand(r,{...place,x:5,y:8}).models[0];
 assert.equal(placed.z,3);assert.deepEqual(placed.spent,m.spent);
 assert.deepEqual(R.applyCommand(r,{type:'requestUndo',confirm:true}).models[0],m);
});
test('Deployment ruins leave ground for Anchorites and equivalent shooting lanes',()=>{
 const r=R.newRoom('high'),s=r.state;
 R.applyCommand(r,{type:'deploy',id:'a2',x:5,y:8});
 const deployed=r.state.models[0];
 assert.equal(deployed.z,3);
 assert.ok(G.finalPosition(deployed,deployed,r.state));
 const rotate=m=>({...m,x:48-m.x,y:36-m.y});
 for(const profile of [s.reserve[0],s.reserve[3],deployed]){
   for(const y of [4,8,12,14,18,22,26,32]){
     const a={...profile,id:'left',x:8.5,y,z:0};
     for(const Y of [4,9,14,18,22,27,32]){
       const b={...profile,id:'right',x:39.5,y:Y,z:0};
       assert.deepEqual(G.visibility(a,b,s),G.visibility(rotate(a),rotate(b),s));
     }
   }
 }
});

test('One-inch ammunition crates screen nearby 25 mm infantry in both deployments',()=>{
 const s=R.newRoom('high').state,m=s.reserve.find(v=>Math.round(v.r*50.8)===25);
 for(const t of s.terrain.filter(v=>v.name==='Ammo')){
   const dir=t.x<24?1:-1,y=t.y+.5,x=t.x+.5;
   const shot=G.visibility({...m,id:'a',x:x+dir*5,y,z:0},{...m,id:'b',x:x-dir*(.5+m.r),y,z:0},s);
   assert.ok(shot.visible&&shot.cover);
 }
});
