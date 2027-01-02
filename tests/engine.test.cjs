const fixtureRoom=require('./terrain-fixture.cjs');
const test=require('node:test'),assert=require('node:assert/strict'),E=require('../src/engine.cjs');
const unit=(id,x,y,more={})=>({id,x,y,z:0,r:.5,m:6,range:24,ranged:0,armour:0,bodyHeight:1.5,status:'Ready',side:id==='a'?'A':'B',spent:[],dashReady:false,...more});
const room=(terrain=[],models=[unit('a',2,2),unit('b',20,20)])=>({terrain,models});
const approx=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-6,actual+' != '+expected);
const rng=n=>()=>n;
const dispatch=(s,c,random=rng(4))=>E.apply(s,c,random);
function resolve(s,dice=4,extra={}){dispatch(s,{type:'resolveRoll',key:s.pending.key,...extra},rng(dice));}
test('range measures horizontal base gaps and height',()=>{approx(E.baseRange(unit('a',1,1),unit('b',7,1)),5);approx(E.baseRange(unit('a',1,1,{z:3}),unit('b',7,1)),Math.sqrt(34));});
test('wall blocks LOS; elevated shooter may see over',()=>{let u=unit('a',2,5),v=unit('b',10,5),s=room([{x:5,y:0,w:1,h:10,z:3,opaque:true,kind:'wall'}],[u,v]);assert.equal(E.visibility(u,v,s).visible,false);u.z=6;assert.equal(E.visibility(u,v,s).visible,true);});
test('low cover is partial near target, not distant obstruction',()=>{let u=unit('a',2,5),v=unit('b',10.5,5),t={x:9,y:2,w:1,h:6,z:.85,kind:'cover',opaque:true,cover:true};let s=room([t],[u,v]);let r=E.visibility(u,v,s);assert.equal(r.visible,true);assert.equal(r.cover,true);v.x=13;assert.equal(E.visibility(u,v,s).cover,false);});
test('elevation and range modifiers',()=>{let u=unit('a',2,5,{z:3,ranged:2}),v=unit('b',20,5),s=room([],[u,v]);let r=E.attackInfo(u,v,s);assert.equal(r.high,true);assert.equal(r.long,true);assert.equal(r.mod,2);});
test('movement clipped to allowance',()=>{let u=unit('a',2,2),r=E.planMove(u,[{x:20,y:2}],6,room([],[u]));approx(r.x,8);approx(r.used,6);});
test('waypoints consume full budget, difficult ground halves distance',()=>{let u=unit('a',2,2);let r=E.planMove(u,[{x:5,y:2},{x:5,y:10}],6,room([],[u]));approx(r.x,5);approx(r.y,5);r=E.planMove(u,[{x:20,y:2}],6,room([{x:0,y:0,w:36,h:36,kind:'difficult'}],[u]));approx(r.x,5);approx(r.used,6);});
test('walls stop movement and enemy detours consume extra distance',()=>{let u=unit('a',2,2),r=E.planMove(u,[{x:12,y:2}],10,room([{x:5,y:0,w:1,h:10,z:3,kind:'wall',solid:true}],[u]));assert.ok(r.x<=4.5&&r.x>4.4);let v=unit('b',8,2);r=E.planMove(u,[{x:12,y:2}],10,room([],[u,v]));assert.ok(r.x>10&&r.x<12);approx(r.used,10);assert.ok(r.path.every(p=>E.dist(p,v)>2));});
test('platform elevation: step onto 1 inch; steep change halts for manual climb',()=>{let u=unit('a',2,2);let s=room([{x:4,y:0,w:8,h:10,z:1,kind:'platform'},{x:6,y:0,w:5,h:10,z:3,kind:'platform'}],[u]);let r=E.planMove(u,[{x:10,y:2}],8,s);assert.equal(r.z,1);assert.match(r.reason,/Elevation/);assert.ok(r.x<=5.5+1e-8&&r.x>5.47);});
test('dice keep indices identify actual selected faces',()=>{let rolls=[1,6,3,6];let r=E.roll(2,'success',2,()=>rolls.shift());assert.deepEqual(r.kept,[6,6]);assert.deepEqual(r.keptIndices,[1,3]);rolls=[1,6,3,6];r=E.roll(-2,'success',2,()=>rolls.shift());assert.deepEqual(r.kept,[1,3]);});
test('declaring dash consumes no dice; cancel consumes no action',()=>{let s=E.initial();dispatch(s,{type:'activate',id:'a1'});dispatch(s,{type:'dash',id:'a1',mod:0},()=>{throw Error('Should not roll')});assert.ok(s.pending);assert.equal(s.lastRoll,null);assert.deepEqual(s.models[0].spent,[]);dispatch(s,{type:'cancelRoll',key:s.pending.key});assert.equal(s.pending,null);assert.deepEqual(s.models[0].spent,[]);});
test('failed risky dash immediately ends activation',()=>{let s=E.initial();dispatch(s,{type:'activate',id:'a1'});dispatch(s,{type:'dash',id:'a1'});resolve(s,2);assert.equal(s.active,null);assert.equal(s.models[0].activated,true);assert.equal(s.models[0].dashReady,false);assert.equal(s.lastRoll.result,'Failure');assert.throws(()=>dispatch(s,{type:'move',id:'a1',action:'Move',points:[{x:6,y:7}]}));});
test('successful dash must be completed or skipped; generic risky can fail',()=>{let s=E.initial();dispatch(s,{type:'activate',id:'a1'});dispatch(s,{type:'dash',id:'a1'});resolve(s,4);assert.equal(s.models[0].dashReady,true);assert.throws(()=>dispatch(s,{type:'move',id:'a1',action:'Move',points:[{x:6,y:7}]}));dispatch(s,{type:'move',id:'a1',action:'Dash',points:[{x:6,y:7}]});assert.equal(s.models[0].dashReady,false);dispatch(s,{type:'manualRisky',id:'a1',label:'Climb'});resolve(s,1);assert.equal(s.active,null);});
test('failed normal shot does not end activation; risky shot does',()=>{let s=E.initial();dispatch(s,{type:'activate',id:'a1'});dispatch(s,{type:'shoot',id:'a1',target:'b1',override:true});resolve(s,1);assert.equal(s.active,'a1');dispatch(s,{type:'shoot',id:'a1',target:'b1',override:true,risky:true});resolve(s,1);assert.equal(s.active,null);});
test('critical hit opens separate injury spending and automatically applies results',()=>{let s=E.initial();dispatch(s,{type:'activate',id:'a1'});dispatch(s,{type:'shoot',id:'a1',target:'b1',override:true});resolve(s,6);assert.equal(s.lastRoll.result,'Critical success');assert.equal(s.pending.kind,'injury');assert.equal(s.pending.stage,'injurySpend');assert.equal(s.pending.mod,1);assert.equal(s.models[3].blood,0);assert.throws(()=>resolve(s,4));dispatch(s,{type:'chooseInjurySpend',key:s.pending.key,blood:0});resolve(s,4);assert.equal(s.pending,null);assert.equal(s.lastRoll.result,'Down');assert.equal(s.models[3].status,'Down');assert.equal(s.models[3].blood,1);});
test('cannot roll twice, and unrolled pending action blocks other commands',()=>{let s=E.initial();dispatch(s,{type:'roll',mod:0});let key=s.pending.key;assert.throws(()=>dispatch(s,{type:'activate',id:'a1'}));resolve(s,4);assert.throws(()=>dispatch(s,{type:'resolveRoll',key}));});
test('turn resets actions and activation flags',()=>{let s=E.initial();dispatch(s,{type:'activate',id:'a1'});dispatch(s,{type:'move',action:'Move',id:'a1',points:[{x:6,y:7}]});assert.throws(()=>dispatch(s,{type:'move',action:'Move',id:'a1',points:[{x:8,y:7}]}));dispatch(s,{type:'end',id:'a1'});dispatch(s,{type:'turn'});assert.equal(s.turn,2);assert.equal(s.models[0].activated,false);});
test('opponent blood decision precedes success roll and locks spending; owner chooses blessing',()=>{let s=E.initial(),u=s.models[0];u.blood=3;u.blessing=1;dispatch(s,{type:'activate',id:'a1',actor:'A'});dispatch(s,{type:'dash',id:'a1',actor:'A'});assert.equal(s.pending.stage,'opponentBlood');assert.equal(u.blood,3);assert.throws(()=>resolve(s,4,{actor:'A'}),/current/);assert.throws(()=>dispatch(s,{type:'chooseBlood',key:s.pending.key,blood:2,actor:'A'}),/Waiting/);dispatch(s,{type:'chooseBlood',key:s.pending.key,blood:2,actor:'B'});assert.equal(s.pending.blood,2);assert.equal(u.blood,1);assert.equal(s.lastRoll,null);assert.throws(()=>resolve(s,4,{actor:'B'}),/Waiting/);assert.throws(()=>resolve(s,4,{actor:'A',blood:1}),/own step/);resolve(s,4,{actor:'A',blessing:1});assert.equal(s.lastRoll.mod,-1);assert.equal(s.lastRoll.dice.length,3);assert.equal(u.blood,1);assert.equal(u.blessing,0);});
test('standing up halves movement until next turn; being taken down ends activation',()=>{let s=E.initial(),u=s.models[0];u.status='Down';dispatch(s,{type:'activate',id:u.id});assert.equal(u.status,'Ready');assert.equal(u.halfMove,true);dispatch(s,{type:'move',id:u.id,action:'Move',points:[{x:12,y:7}]});approx(u.x,8);dispatch(s,{type:'status',id:u.id,status:'Down'});assert.equal(s.active,null);assert.equal(u.activated,true);dispatch(s,{type:'turn'});assert.equal(u.halfMove,false);});
test('markers capped at six and cannot spend unavailable markers',()=>{let s=E.initial(),u=s.models[0];u.blood=6;dispatch(s,{type:'blood',id:u.id,delta:1});assert.equal(u.blood,6);dispatch(s,{type:'activate',id:u.id});dispatch(s,{type:'dash',id:u.id});assert.throws(()=>dispatch(s,{type:'chooseBlood',key:s.pending.key,blood:7}));assert.equal(u.blood,6);assert.ok(s.pending);});
const R=require('../src/room.cjs');
function attack(s,blood=0,status='Ready',blessing=0,tough=false){const v=s.models[3];Object.assign(v,{blood,status,blessing,tough});dispatch(s,{type:'activate',id:'a1',actor:'A'});dispatch(s,{type:'shoot',id:'a1',target:'b1',override:true,actor:'A'});resolve(s,4,{actor:'A'});return v;}
test('choose zero blood then roll; canceled penalty restores markers',()=>{let s=E.initial(),u=s.models[0];u.blood=4;dispatch(s,{type:'activate',id:u.id,actor:'A'});dispatch(s,{type:'manualCheck',id:u.id,actor:'A',label:'Other check'});dispatch(s,{type:'chooseBlood',key:s.pending.key,blood:0,actor:'B'});assert.equal(s.pending.stage,'roll');resolve(s,2,{actor:'A'});assert.equal(s.active,u.id);assert.equal(u.blood,4);dispatch(s,{type:'dash',id:u.id,actor:'A'});dispatch(s,{type:'chooseBlood',key:s.pending.key,blood:2,actor:'B'});assert.equal(u.blood,2);dispatch(s,{type:'cancelRoll',key:s.pending.key,actor:'A'});assert.equal(u.blood,4);assert.equal(s.pending,null);assert.ok(!u.spent.includes('Dash'));});
test('ready target Bloodbath costs six, keeps three dice; automatically removes target',()=>{let s=E.initial(),v=attack(s,6);assert.throws(()=>dispatch(s,{type:'chooseInjurySpend',key:s.pending.key,bloodbath:true,blood:1,actor:'A'}));assert.throws(()=>dispatch(s,{type:'chooseInjurySpend',key:s.pending.key,bloodbath:true,actor:'B'}),/Waiting/);dispatch(s,{type:'chooseInjurySpend',key:s.pending.key,bloodbath:true,blood:0,actor:'A'});assert.equal(v.blood,0);assert.equal(s.pending.bathCost,6);resolve(s,4,{actor:'A'});assert.equal(s.lastRoll.keptCount,3);assert.equal(s.lastRoll.modifiedTotal,12);assert.equal(s.lastRoll.bloodbath,true);assert.equal(v.status,'Out');assert.equal(s.pending,null);});
test('Down target Bloodbath costs three; add remaining blood, defender blessing, deadly keeps four',()=>{let s=E.initial(),v=attack(s,5,'Down',3);dispatch(s,{type:'chooseInjurySpend',key:s.pending.key,bloodbath:true,blood:2,deadly:true,actor:'A'});assert.equal(s.pending.stage,'injuryBlessing');assert.equal(v.blood,0);assert.equal(s.pending.bathCost,3);assert.throws(()=>resolve(s,5,{actor:'A'}),/current/);assert.throws(()=>dispatch(s,{type:'chooseInjuryBlessing',key:s.pending.key,blessing:1,actor:'A'}),/Waiting/);dispatch(s,{type:'chooseInjuryBlessing',key:s.pending.key,blessing:3,actor:'B'});resolve(s,3,{actor:'A'});assert.equal(s.lastRoll.mod,-1);assert.equal(s.lastRoll.keptCount,4);assert.equal(s.lastRoll.dice.length,5);assert.equal(v.blessing,0);assert.equal(v.status,'Out');});
test('ordinary injury spends blood for extra dice and automatically adds Down blood twice where applicable',()=>{let s=E.initial(),v=attack(s,3,'Down');dispatch(s,{type:'chooseInjurySpend',key:s.pending.key,blood:1,actor:'A'});resolve(s,4,{actor:'A'});assert.equal(s.lastRoll.dice.length,3);assert.equal(v.status,'Down');assert.equal(v.blood,4);assert.equal(s.pending,null);});
test('Bloodbath unavailable below cost; manual injury refunds committed marker choices',()=>{let s=E.initial(),v=attack(s,2,'Down',2);assert.throws(()=>dispatch(s,{type:'chooseInjurySpend',key:s.pending.key,bloodbath:true,actor:'A'}));dispatch(s,{type:'chooseInjurySpend',key:s.pending.key,blood:1,actor:'A'});dispatch(s,{type:'chooseInjuryBlessing',key:s.pending.key,blessing:1,actor:'B'});dispatch(s,{type:'manualInjury',key:s.pending.key,actor:'A'});assert.equal(v.blood,2);assert.equal(v.blessing,2);assert.equal(s.pending,null);});
test('Tough transforms first Out result into Down, tracks usage',()=>{let s=E.initial(),v=attack(s,0,'Ready',0,true);dispatch(s,{type:'chooseInjurySpend',key:s.pending.key,blood:0,actor:'A'});resolve(s,5,{actor:'A'});assert.equal(v.status,'Down');assert.equal(v.toughUsed,true);assert.equal(v.blood,1);dispatch(s,{type:'shoot',id:'a1',target:'b1',override:true,actor:'A'});resolve(s,4,{actor:'A'});dispatch(s,{type:'chooseInjurySpend',key:s.pending.key,blood:0,actor:'A'});resolve(s,5,{actor:'A'});assert.equal(v.status,'Out');});
test('undo completed attack restores both models, markers, action allowance, and revisions',()=>{let r=R.newRoom(),C=(c,n=4)=>R.applyCommand(r,c,rng(n));r.state.models[0].blood=2;r.state.models[3].blood=6;C({type:'activate',id:'a1',actor:'A'});C({type:'shoot',id:'a1',target:'b1',actor:'A',override:true});C({type:'chooseBlood',key:r.state.pending.key,blood:1,actor:'B'});C({type:'resolveRoll',key:r.state.pending.key,actor:'A'});C({type:'chooseInjurySpend',key:r.state.pending.key,bloodbath:true,blood:0,actor:'A'});C({type:'resolveRoll',key:r.state.pending.key,actor:'A'});assert.equal(r.state.models[3].status,'Out');assert.equal(r.state.undoLabel,'Shoot');let rev=r.state.rev;C({type:'requestUndo',actor:'A'});assert.throws(()=>C({type:'confirmUndo',actor:'A'}));C({type:'confirmUndo',actor:'B'});assert.ok(r.state.rev>rev);assert.equal(r.state.undoSerial,1);assert.equal(r.state.active,'a1');assert.equal(r.state.models[0].blood,2);assert.deepEqual(r.state.models[0].spent,[]);assert.equal(r.state.models[3].blood,6);assert.equal(r.state.models[3].status,'Ready');assert.equal(r.state.pending,null);assert.equal(r.state.lastRoll,null);assert.equal(r.state.undoLabel,'Activate model');});
test('undo movement and Dash restores whole action; decline does not alter state',()=>{let r=R.newRoom(),C=c=>R.applyCommand(r,c,rng(4));C({type:'activate',id:'a1'});C({type:'dash',id:'a1'});C({type:'resolveRoll',key:r.state.pending.key});C({type:'move',id:'a1',action:'Dash',points:[{x:6,y:7}]});assert.equal(r.state.undoLabel,'Dash');C({type:'requestUndo',actor:'A'});C({type:'declineUndo',actor:'B'});assert.equal(r.state.models[0].x,6);C({type:'requestUndo',actor:'shared',confirm:true});assert.equal(r.state.models[0].x,5);assert.equal(r.state.models[0].dashReady,false);assert.deepEqual(r.state.models[0].spent,[]);});
test('undo in opponent decision restores pre-action, stale prompt cannot replay',()=>{let r=R.newRoom(),C=c=>R.applyCommand(r,c,rng(4));r.state.models[0].blood=1;C({type:'activate',id:'a1'});C({type:'dash',id:'a1'});const key=r.state.pending.key;C({type:'requestUndo',actor:'shared',confirm:true});assert.equal(r.state.pending,null);assert.throws(()=>C({type:'chooseBlood',key,blood:1}));C({type:'dash',id:'a1'});assert.notEqual(r.state.pending.key,key);});

const ridgeRoom=require('../src/room.cjs');
test('zone, whole base, seat, cost, kit, undo and early finish',()=>{
 const r=fixtureRoom(),send=c=>ridgeRoom.applyCommand(r,c);
 const put=(id,x,y,actor=id[0].toUpperCase())=>send({type:'deploy',actor,id,x,y});
 assert.equal(r.state.reserve.length,20);
 send({type:'limit',actor:'A',cap:700});
 assert.ok(r.state.reserve.find(m=>m.id==='a2').kit.includes('Auto Cannon'));
 assert.ok(!r.state.reserve.find(m=>m.id==='a3').kit.includes('Auto Cannon'));
 assert.throws(()=>put('a1',2,3,'B'));assert.throws(()=>put('a1',12,3));
 assert.throws(()=>send({type:'turn'}));
 put('a1',3,3);assert.throws(()=>put('a2',3,6));assert.throws(()=>put('b1',24,3));
 put('b1',45,3);assert.throws(()=>put('a2',NaN,3));
 put('a3',3,6);put('b2',45,6);put('a5',3,10);put('b3',45,10);
 put('a4',3,13);put('b4',45,13);
 assert.throws(()=>put('a2',3,17),/limit/);
 send({type:'finishDeployment',actor:'A'});send({type:'finishDeployment',actor:'B'});
 assert.equal(r.state.deploy,null);send({type:'requestUndo',confirm:true});
 assert.equal(r.state.deploy,'B');
});
function legacyRidge(){
 const room=fixtureRoom();
 ridgeRoom.applyCommand(room,{type:'loadBand',side:'B',presetId:'say'});
 room.history.length=0;
 room.state.undoDepth=0;
 room.state.undoLabel=null;
 return room;
}
function ledge(x,z){
 const r=legacyRidge();
 r.state.terrain=[{kind:'platform',x:7,y:7,w:8,h:12,z:3,opaque:true},{kind:'cover',x:5,y:6,w:2,h:1,z:.8,opaque:true}];
 const m=r.state.reserve.find(m=>m.id==='b1');
 Object.assign(r.state,{models:[{...m,x,y:10,z}],deploy:null,active:m.id});
 return c=>ridgeRoom.applyCommand(r,{actor:'B',id:m.id,...c},()=>c.face||4);
}
test('safe ascent from lip, movement through sandbags',()=>{
 const send=ledge(7-32/50.8,0),offer=send({type:'move',action:'Move',points:[{x:10,y:10}]}).pending;
 const s=send({type:'chooseClimb',key:offer.key,choice:'safe'});
 assert.equal(s.models[0].z,3);approx(s.models[0].x,7+32/50.8);
 const t=ledge(6,0)({type:'move',action:'Move',points:[{x:6,y:4}]});
 assert.equal(t.models[0].y,4);
});
test('climb and jump outcomes, including failure landing',()=>{
 for(const up of [true,false])for(const face of [1,5]){
  const send=ledge(up?6:8,up?0:3);
  let p=send({type:'move',method:'risk',action:'Move',points:[{x:up?11:3,y:10}]}).pending;
  if(up)p=send({type:'chooseClimb',key:p.key,choice:'risk'}).pending;
  assert.equal(p.kind,up?'climb':'jump');
  const s=send({type:'resolveRoll',key:p.key,face}),m=s.models[0];
  assert.equal(m.z,up&&face===5?3:0);assert.equal(m.status,!up&&face===1?'Down':'Ready');
  assert.equal(s.active,face===1?null:'b1');
  if(face===5)approx(m.x,up?7+32/50.8:3);
 }
});
test('Dash bonus, opposing blood, nested climb and grouped undo',()=>{
 const send=ledge(6,0);send({type:'blood',delta:1});
 const d=send({type:'dash'}).pending;assert.equal(d.mod,1);
 send({type:'chooseBlood',actor:'A',key:d.key,blood:0});
 send({type:'resolveRoll',key:d.key});
 const move={type:'move',action:'Dash',points:[{x:10,y:10}],method:'risk'};
 const choice=send(move).pending;
 const first=send({type:'chooseClimb',key:choice.key,choice:'risk'}).pending;
 const again=send({type:'cancelRoll',key:first.key}).pending;
 const p=send({type:'chooseClimb',key:again.key,choice:'risk'}).pending;assert.equal(p.stage,'opponentBlood');
 send({type:'chooseBlood',actor:'A',key:p.key,blood:1});
 const s=send({type:'resolveRoll',key:p.key});assert.equal(s.models[0].z,3);
 send({type:'requestUndo'});const t=send({type:'confirmUndo',actor:'A'});
 assert.equal(t.models[0].blood,1);assert.deepEqual(t.models[0].spent,[]);
});

function duel(gap,kit=['Boarding Axe','Boarding Axe']){
 const s=E.initial();
 s.terrain=[];s.active='a';
 s.models=[unit('a',2,5,{kit,melee:2}),unit('b',3+gap,5)];
 return s;
}
const charge={type:'charge',id:'a',actor:'A',target:'b'};
const fight={...charge,type:'fight',weapon:0};
const chargeGeo=require('../public/geometry.js');
test('Low cover and allies permit transit but never a resting base',()=>{
 const a=unit('a',2,5),ally=unit('ally',7,5,{side:'A'});
 const s=room([{x:4,y:4,w:1,h:2,z:.8,kind:'cover'}],[a,ally]);
 for(const x of [4.5,7,9]){
   const p=chargeGeo.previewMove(a,{x,y:5},s,'Move').plan;
   assert.ok(chargeGeo.finalPosition(p,a,s));
   if(x===4.5)approx(p.x,3.5);
   if(x===7)approx(p.x,6);
   if(x===9)approx(p.x,8);
 }
});
test('Manual placement, terrain changes and profile edits cannot invalidate the resting footprint',()=>{
 const s=duel(7),a=s.models[0];
 const t={type:'terrain',name:'Step',x:1,y:4,w:2,h:2,z:1,kind:'platform'};
 assert.throws(()=>dispatch(s,t),/overlap/);
 dispatch(s,{...t,x:4});
 assert.throws(()=>dispatch(s,{type:'place',id:'a',x:4.2,y:5}),/supported/);
 dispatch(s,{type:'place',id:'a',x:4.5,y:5});
 assert.equal(a.z,1);
 assert.throws(()=>dispatch(s,{...a,type:'edit',name:'A',r:.7}),/fit/);
 assert.throws(()=>dispatch(s,{type:'removeTerrain',id:s.terrain[0].id}),/off this terrain/);
 assert.ok(chargeGeo.finalPosition(a,a,s));
});
function crowded(mm=32,target=32,offset=.3){
 const s=duel(7),[a,b]=s.models;
 Object.assign(a,{x:4,y:12,r:mm/50.8});
 Object.assign(b,{x:12,y:12,r:target/50.8});
 s.models.push(unit('ally',12-b.r-32/50.8-.04,12+offset,{side:'A',r:32/50.8}));
 return s;
}
const approach=(s,budget=12)=>chargeGeo.chargePath(...s.models.slice(0,2),s,budget,'safe');
test('Crowded charge clears allies and pays for the approach for mixed base sizes',()=>{
 for(const mm of [32,50,60])for(const target of [32,50,60]){
   const s=crowded(mm,target),[a,b,c]=s.models,p=approach(s);
   assert.ok(chargeGeo.landingLegal(a,b,p,s));
   assert.ok(p.used>E.dist(a,p)+.0001);
   assert.ok(p.path.every(q=>E.dist(q,c)>=a.r+c.r-1e-8));
   const entry=p.path.find(q=>E.dist(q,b)<=a.r+b.r+1+1e-8);
   assert.ok(entry);
   const required=E.dist(a,entry);
   assert.ok(chargeGeo.landingLegal(a,b,approach(s,required),s));
   assert.ok(E.baseRange({...a,...approach(s,required-.01)},b,s)>1);
   const cost=8-a.r-b.r-1;
   assert.ok(E.baseRange({...a,...approach(s,cost)},b,s)>1);
 }
});
test('Clear entry then blocked contact pays radius times angle, including partial arcs',()=>{
 for(const sign of [-1,1]){
   const s=crowded(32,32,sign*1.1),[a,b]=s.models,R=a.r+b.r+1,d=8-R;
   const p=approach(s,d+.1);
   approx(p.used,d+.1);approx(E.dist(p,b),R);
   approx(p.y,12-sign*R*Math.sin(.1/R));
   const full=approach(s),angle=Math.atan2(Math.abs(full.y-12),12-full.x);
   approx(full.used,d+R*angle+1);
   approx(E.dist(approach(s,full.used),b),R-1);
   approx(E.dist(approach(s,full.used-.01),b),R-.99);
 }
});
test('Crowded charge takes the shorter side, switches around a second ally and rejects a sealed gap',()=>{
 const s=crowded(),[a,b,c]=s.models;
 assert.ok(approach(s).y<12);
 s.models.push({...c,id:'second',x:10.5,y:10.6});
 const p=approach(s);
 assert.ok(p.y>12&&chargeGeo.landingLegal(a,b,p,s));
 s.models.push({...c,id:'third',x:10.5,y:13.9});
 assert.equal(chargeGeo.needed(a,b,s,'safe'),null);
 assert.throws(()=>dispatch(s,charge));
});
test('Crowded charge cannot squeeze between terrain and an ally at the board edge',()=>{
 const s=crowded(),[a,b]=s.models;
 for(const m of s.models)m.y-=11.3;
 s.terrain.push({x:9,y:2.2,w:3,h:1,solid:true,z:3,kind:'wall'});
 assert.equal(chargeGeo.needed(a,b,s,'safe'),null);
});
test('Crowded approach charges difficult ground on the straight and curved portions',()=>{
 const s=crowded(32,32,1.1),p=approach(s,5.9);
 s.terrain.push({kind:'difficult',x:0,y:0,w:30,h:30});
 const slow=approach(s,11.8);
 approx(slow.used,11.8);approx(p.x,slow.x);approx(p.y,slow.y);
});
test('Crowded charge preview agrees with roll, rejects wrong seat and stale key, undoes together',()=>{
 const r=ridgeRoom.newRoom();r.state=crowded();
 const p=approach(r.state,7),send=c=>ridgeRoom.applyCommand(r,c,rng(1));
 const {key}=send(charge).pending,roll={type:'resolveRoll',actor:'A',key};
 assert.throws(()=>send({...roll,actor:'B'}));assert.throws(()=>send({...roll,key:'old'}));
 const [m]=send(roll).models;approx(m.x,p.x);approx(m.y,p.y);
 assert.deepEqual(send({type:'requestUndo',confirm:true}).models,crowded().models);
});
test('Charge is one explicit unmodified d6, then Fight is separate; undo restores charge',()=>{
 const r=ridgeRoom.newRoom();r.state=duel(8);
 r.state.models[0].blood=2;
 const p=ridgeRoom.applyCommand(r,charge,()=>assert.fail()).pending;
 assert.equal(p.stage,'roll');
 const roll={type:'resolveRoll',actor:'A',key:p.key};
 assert.throws(()=>ridgeRoom.applyCommand(r,{...roll,actor:'B'}));
 assert.throws(()=>ridgeRoom.applyCommand(r,{...roll,blessing:1}));
 const s=ridgeRoom.applyCommand(r,roll,rng(1));
 assert.deepEqual(s.lastRoll.dice,[1]);approx(s.models[0].x,9);
 assert.equal(s.pending,null);assert.deepEqual(s.models[0].spent,['Charge']);
 assert.throws(()=>ridgeRoom.applyCommand(r,{type:'move',id:'a',action:'Move',points:[{x:10,y:5}]}));
 const restored=ridgeRoom.applyCommand(r,{type:'requestUndo',confirm:true});
 approx(restored.models[0].x,2);assert.equal(restored.lastRoll,null);
});
test('Short charge moves full distance, consumes movement and leaves activation open',()=>{
 const s=duel(10);dispatch(s,charge);resolve(s,1);
 approx(s.models[0].x,9);assert.equal(s.active,'a');
 assert.throws(()=>dispatch(s,fight));assert.throws(()=>dispatch(s,charge));
 const capped=duel(12);capped.models[0].m=8;
 dispatch(capped,charge);resolve(capped,6);
 assert.equal(capped.lastRoll.result,'12″ charge');approx(capped.models[0].x,14);
});
test('Charge checks engagement, range, intervening enemy, sight, Move and Assault',()=>{
 for(const d of [1,13.1])assert.throws(()=>dispatch(duel(d),charge));
 const s=duel(8);s.models.push(unit('c',5,5));assert.throws(()=>dispatch(s,charge),/screens/);
 s.models.pop();s.terrain.push({x:4,y:4,w:1,h:3,z:4,opaque:true,kind:'wall'});
 assert.throws(()=>dispatch(s,charge),/LOS/);s.terrain=[];
 s.models[0].spent=['Move'];assert.throws(()=>dispatch(s,charge));
 s.models[0].spent=['Shoot'];assert.throws(()=>dispatch(s,charge));
 s.models[0].kit.push('Submachine Gun');dispatch(s,charge);assert.equal(s.pending.count,1);
});
test('Already engaged: blood, critical vs Down, injury and second weapon',()=>{
 const s=duel(.5);s.models[0].blood=1;s.models[1].status='Down';
 dispatch(s,fight);assert.equal(s.pending.stage,'opponentBlood');
 const spend={type:'chooseBlood',actor:'B',key:s.pending.key,blood:1};
 assert.throws(()=>dispatch(s,{...spend,actor:'A'}));dispatch(s,spend);
 resolve(s,6);assert.equal(s.lastRoll.mod,1);assert.equal(s.pending.mod,2);
 assert.equal(s.pending.stage,'injurySpend');
 dispatch(s,{type:'chooseInjurySpend',key:s.pending.key,blood:0});resolve(s,1);
 assert.throws(()=>dispatch(s,fight));
 dispatch(s,{...fight,weapon:1});assert.equal(s.pending.mod,1);
 resolve(s,1);assert.throws(()=>dispatch(s,{...fight,weapon:1}));
 assert.throws(()=>dispatch(duel(.5,['Blunderbuss']),fight));
});
test('Charge across a ledge: roll distance before climb, no free reroll',()=>{
 const s=duel(7);s.cap=1000;s.models[1].z=3;
 s.terrain=[{kind:'platform',x:9,y:3,w:6,h:5,z:3,opaque:true}];
 dispatch(s,{...charge,method:'risk'});resolve(s,6);
 assert.equal(s.pending.kind,'climb');assert.throws(()=>dispatch(s,{type:'cancelRoll',key:s.pending.key}));
 resolve(s,4);assert.equal(s.models[0].z,3);confirmLanding(s);dispatch(s,fight);
});
test('Move pauses at ledge, checks actor and remaining allowance, then waits for a fresh destination',()=>{
 const send=ledge(6,0);
 const s=send({type:'move',action:'Move',points:[{x:8,y:10},{x:8,y:12}]});
 const p=s.pending,choice={type:'chooseClimb',key:p.key,choice:'risk'};
 assert.equal(p.stage,'ledge');assert.equal(s.lastRoll,null);
 assert.ok(s.models[0].x<=7-32/50.8&&s.models[0].x>6.34);
 assert.throws(()=>send({...choice,actor:'A'}));assert.throws(()=>send({...choice,choice:'safe'}));
 assert.throws(()=>send({type:'resolveRoll',key:p.key}));
 const roll=send(choice).pending;assert.throws(()=>send(choice));
 const t=send({type:'resolveRoll',key:roll.key});
 approx(t.models[0].x,7+32/50.8);approx(t.models[0].y,10);
 assert.ok(t.resume.remaining>2.6&&t.resume.remaining<2.7);
 assert.throws(()=>send({type:'continueMove',actor:'A',points:[{x:10,y:10}]}));
 assert.throws(()=>send({type:'end'}));
 const next=send({type:'continueMove',points:[{x:14,y:10}]});
 approx(next.models[0].x,7+32/50.8+t.resume.remaining);assert.equal(next.resume,undefined);
 assert.throws(()=>send({type:'continueMove',points:[{x:14,y:10}]}));
 assert.deepEqual(t.models[0].spent,['Move']);
});
test('Insufficient climb allowance leaves only Stop and Undo',()=>{
 const send=ledge(2,0),s=send({type:'move',action:'Move',points:[{x:10,y:10}]});
 const key=s.pending.key;assert.equal(s.pending.riskyEnd,null);
 assert.throws(()=>send({type:'chooseClimb',key,choice:'risk'}));
 const t=send({type:'chooseClimb',key,choice:'stop'});
 assert.equal(t.active,'b1');assert.equal(t.pending,null);assert.deepEqual(t.models[0].spent,['Move']);
 approx(t.models[0].x,s.models[0].x);
});
test('Failed Dash climb stays at approach point, grouped undo restores original position',()=>{
 const send=ledge(6,0),d=send({type:'dash'}).pending;
 send({type:'resolveRoll',key:d.key});
 const s=send({type:'move',action:'Dash',points:[{x:10,y:10}]});
 const p=send({type:'chooseClimb',key:s.pending.key,choice:'risk'}).pending;
 const t=send({type:'resolveRoll',key:p.key,face:1});
 approx(t.models[0].x,s.models[0].x);assert.equal(t.models[0].z,0);assert.equal(t.active,null);
 send({type:'requestUndo'});const original=send({type:'confirmUndo',actor:'A'});
 approx(original.models[0].x,6);assert.equal(original.active,'b1');assert.equal(original.undoDepth,0);
});

test('Pass through an ally, never stop on one, including a corner route',()=>{
 const a=unit('a',2,4),friend=unit('x',4,4,{side:'A'}),s=room([],[a,friend]);
 const walk=(x,y)=>E.planMove(a,[{x,y}],6,s);
 approx(walk(9,4).x,8);approx(walk(5,4).x,5);
 assert.ok(walk(4,4).x<=3.001);
 const r=E.planMove(a,[{x:4,y:4},{x:4,y:15}],6,s);
 approx(r.y,8);approx(r.used,6);
});
test('Sheer ground blocks the blind spot and does not grant partial cover',()=>{
 const a=unit('a',7,5,{z:3}),b=unit('b',10.5,5),t={x:1,y:1,w:9,h:9,kind:'platform',opaque:true,z:3},s=room([t],[a,b]);
 assert.equal(E.visibility(a,b,s).visible,false);a.x=9.5;
 assert.equal(E.visibility(a,b,s).visible,true);assert.equal(E.visibility(a,b,s).cover,false);
});
test('Defended obstacle requires an intervening obstacle, including melee',()=>{
 const a=unit('a',5,5),b=unit('b',6.9,5),t={x:6,y:4,w:.4,h:2,z:.9,kind:'cover',opaque:true},s=room([t],[a,b]);
 assert.equal(E.combat(a,b,s).cover,true);t.x=7.4;
 assert.equal(E.combat(a,b,s).cover,false);t.x=6;t.y=5.5;
 assert.equal(E.combat(a,b,s).cover,false);
});
const leave={type:'disengage',id:'a',actor:'A',x:2,y:11};
test('Free strike controlled by opponent, Down interrupts retreat and Undo returns both',()=>{
 const r=ridgeRoom.newRoom();r.state=duel(.5);
 const send=(c,n=4)=>ridgeRoom.applyCommand(r,c,rng(n));
 const key=send(leave).pending.key;
 assert.throws(()=>send({type:'freeStrike',actor:'A',key,weapon:0}));
 const hit=send({type:'freeStrike',actor:'B',key,weapon:0}).pending;
 const injury=send({type:'resolveRoll',key:hit.key,actor:'B'}).pending;
 send({type:'chooseInjurySpend',key:injury.key,actor:'B'});
 const s=send({type:'resolveRoll',key:injury.key,actor:'B'});
 assert.equal(s.active,null);assert.equal(s.models[0].status,'Down');approx(s.models[0].y,5);
 assert.equal(s.retreat,undefined);assert.equal(s.undoDepth,1);
 const before=send({type:'requestUndo',confirm:true});assert.equal(before.active,'a');assert.equal(before.models[0].status,'Ready');
});
test('Two enemies each decide, miss and pass let retreat finish, Move consumed',()=>{
 const s=duel(.5);s.models.push(unit('c',2,3.5));
 dispatch(s,leave);dispatch(s,{type:'freeStrike',actor:'B',weapon:0,key:s.pending.key});resolve(s,1);
 assert.equal(s.pending.id,'c');dispatch(s,{type:'freeStrike',key:s.pending.key,skip:true});
 approx(s.models[0].y,11);assert.equal(s.pending,null);assert.throws(()=>dispatch(s,{type:'move',id:'a',action:'Move',points:[{x:4,y:11}]}));
});
test('A charge into existing melee ends by target, outside the other enemy bubble',()=>{
 const s=duel(5);s.models.push(unit('c',9.5,5));
 dispatch(s,charge);resolve(s);assert.deepEqual(E.engagedWith(s.models[0],s).map(x=>x.id),['b']);
});
function confirmLanding(s){
 assert.equal(s.pending.stage,'landing');
 const {x,y}=s.models.find(m=>m.id===s.pending.id);
 dispatch(s,{type:'placeCharge',key:s.pending.key,x,y});
}
test('Wall contact permits descent, dive lands in melee on both outcomes with sustained bonus',()=>{
 for(const gap of [0,2])for(const face of [1,4]){
   const s=duel(gap);s.cap=1000;s.models[0].z=3;
   s.terrain=[{x:0,y:0,w:2.5,h:10,z:3,kind:'platform',opaque:true}];
   dispatch(s,charge);resolve(s);
   if(gap){assert.equal(s.pending.kind,'dive');resolve(s,face);}
   confirmLanding(s);
   assert.equal(s.pending,null);assert.equal(E.engagedWith(s.models[0],s).length,1);
   assert.ok(E.valid(s.models[0],s.models[0],s));
   if(gap&&face===1){assert.equal(s.models[0].status,'Down');assert.equal(s.active,null);}
   else {dispatch(s,fight);assert.equal(s.pending.mod,gap?3:2);resolve(s,1);
     dispatch(s,{...fight,weapon:1});assert.equal(s.pending.mod,gap?2:1);}
 }
});
test('Special actions validate model, apply healing and cannot be repeated',()=>{
 const s=duel(4),a=s.models[0];a.abilities=['Laying On Hands'];a.blood=3;
 const c={type:'special',name:'Laying On Hands',id:'a',target:'a'};
 assert.throws(()=>dispatch(s,{...c,name:'Puppet Master'}));dispatch(s,c);
 dispatch(s,{type:'chooseBlood',key:s.pending.key,blood:0});resolve(s,6);
 assert.equal(a.blood,0);assert.throws(()=>dispatch(s,c));
});
test('Scenario sizes and synchronized deed toggle with VP undo',()=>{
 const r=fixtureRoom();
 assert.equal(r.state.terrain.filter(t=>t.kind==='platform'&&t.w===8&&t.h===10&&t.z===3).length,5);
 const mm=id=>Math.round(r.state.reserve.find(m=>m.id===id).r*50.8);
 assert.deepEqual(['a1','a2','a5','b4'].map(mm),[32,60,25,40]);
 r.state.deploy=null;const send=c=>ridgeRoom.applyCommand(r,c);
 const c={type:'score',side:'B',actor:'B',deed:2};
 assert.throws(()=>send({...c,actor:'A'}));send(c);send(c);
 assert.deepEqual(r.state.scores.B.deeds,[]);
 assert.deepEqual(send({type:'requestUndo',confirm:true}).scores.B.deeds,[2]);
});
test('Hotseat: raised corner disengage selects a legal exit and prompts Free Strike',()=>{
 const r=legacyRidge(),s=r.state;
 s.deploy=null;s.active='b1';
 s.models=['b1','a1'].map((id,i)=>({...s.reserve.find(m=>m.id===id),x:27.3-i*1.3,y:19.7,z:3}));
 const send=c=>ridgeRoom.applyCommand(r,{...c,actor:'shared'});
 const exits=E.exits(s.models[0],s);assert.ok(exits.length>0);
 const ask=send({id:'b1',type:'disengage',exit:0}).pending;
 assert.equal(ask.stage,'strikeChoice');
 const after=send({type:'freeStrike',key:ask.key,skip:true});
 approx(after.models[0].x,exits[0].x);approx(after.models[0].y,exits[0].y);
 assert.equal(after.models[0].z,3);assert.equal(E.engagedWith(after.models[0],after).length,0);
});
test('Walk alongside, around, and along the top edge without a climb or drop',()=>{
 const send=ledge(6.3,0);
 const a=send({type:'move',action:'Move',points:[{x:6.99,y:14}]});
 assert.equal(a.pending,null);approx(a.models[0].y,14);assert.equal(a.models[0].z,0);
 const b=ledge(6.3,0)({type:'move',action:'Move',points:[{x:8,y:6.3}]});
 assert.equal(b.pending,null);approx(b.models[0].x,8);approx(b.models[0].y,6.3);
 const t=ledge(7.7,3)({type:'move',action:'Move',points:[{x:7.05,y:14}]});
 assert.equal(t.models[0].z,3);approx(t.models[0].y,14);
});
test('0.35-inch contact tolerance only applies near wall',()=>{
 for(const gap of [.2,.34,.4]){
   const send=ledge(7-32/50.8-gap,0);
   const p=send({type:'move',action:'Move',points:[{x:10,y:10}]}).pending;
   assert.equal(!!p.safeEnd,gap<.35);
   if(p.safeEnd){const s=send({type:'chooseClimb',key:p.key,choice:'safe'});approx(s.models[0].x,7+32/50.8);assert.equal(s.resume,undefined);}
 }
});
test('Dash climb waits for the new destination and remains a single undo',()=>{
 const send=ledge(6.3,0),dash=send({type:'dash'}).pending;
 send({type:'resolveRoll',key:dash.key});
 const p=send({type:'move',action:'Dash',points:[{x:13,y:10}]}).pending;
 const roll=send({type:'chooseClimb',key:p.key,choice:'risk'}).pending;
 const top=send({type:'resolveRoll',key:roll.key});
 approx(top.resume.remaining,3);assert.equal(top.resume.action,'Dash');
 const end=send({type:'continueMove',points:[{x:7.7,y:17}]});
 approx(E.dist(top.models[0],end.models[0]),3);assert.equal(end.undoDepth,1);
 assert.deepEqual(end.models[0].spent,['Dash']);assert.equal(end.models[0].dashReady,false);
 send({type:'requestUndo'});const before=send({type:'confirmUndo',actor:'A'});
 approx(before.models[0].x,6.3);assert.equal(before.resume,undefined);
});
test('Charge threshold uses actual melee reach, including half movement and uphill costs',()=>{
 const s=duel(13);assert.equal(E.needed(...s.models,s,'safe'),6);
 dispatch(s,charge);resolve(s,5);approx(s.models[0].x,13);assert.equal(E.engagedWith(s.models[0],s).length,0);
 const half=duel(11);half.models[0].halfMove=true;assert.throws(()=>dispatch(half,charge),/Unreachable/);
 const up=duel(7);up.cap=1000;up.models[1].z=3;
 up.terrain=[{x:9,y:3,w:6,h:5,z:3,kind:'platform',opaque:true}];
 assert.throws(()=>dispatch(up,charge),/cannot reach/);
 dispatch(up,{...charge,method:'risk'});assert.equal(up.pending.kind,'charge');
});

test('Front rank snaps flush on both sides and slides along occupied lines',()=>{
 const r=fixtureRoom();
 for(const [id,x] of [['a1',6],['b1',42],['a2',6.1],['b4',41.95],['a5',6],['b2',42]]){
   const s=ridgeRoom.applyCommand(r,{type:'deploy',actor:'shared',id,x,y:17});
   const m=s.models.at(-1);
   approx(m.side==='A'?m.x+m.r:m.x-m.r,m.side==='A'?6:42);
   assert.ok(E.valid(m,m,s));
 }
 const before=ridgeRoom.applyCommand(r,{type:'requestUndo',confirm:true});
 assert.equal(before.models.length,5);assert.equal(before.deploy,'B');
});
test('Jump Down immediately asks for blood and a risky roll, then preserves horizontal distance',()=>{
 const send=ledge(8,3);
 send({type:'blood',delta:1});
 const ask=send({type:'jumpDown',action:'Move',edge:'West'}).pending;
 assert.equal(ask.stage,'opponentBlood');assert.equal(ask.kind,'jump');
 assert.throws(()=>send({type:'chooseBlood',key:ask.key,blood:1}));
 send({type:'chooseBlood',actor:'A',key:ask.key,blood:1});
 const s=send({type:'resolveRoll',key:ask.key,face:4});
 const m=s.models[0];assert.equal(m.z,0);approx(m.x,7-m.r);
 approx(s.resume.remaining,6-(1-m.r));assert.equal(s.lastRoll.mod,-1);
 const t=send({type:'continueMove',points:[{x:0,y:10}]});
 approx(m.x-t.models[0].x,s.resume.remaining);assert.deepEqual(t.models[0].spent,['Move']);
});
test('Jump Down during Dash costs zero at the edge, failure lands Down and ends activation',()=>{
 for(const face of [1,5]){
   const send=ledge(7+32/50.8,3),dash=send({type:'dash'}).pending;
   send({type:'resolveRoll',key:dash.key});
   const jump=send({type:'jumpDown',action:'Dash'}).pending;
   assert.equal(jump.stage,'roll');assert.equal(jump.kind,'jump');
   const s=send({type:'resolveRoll',key:jump.key,face});
   assert.equal(s.models[0].z,0);assert.equal(s.models[0].dashReady,false);
   if(face===1){assert.equal(s.active,null);assert.equal(s.models[0].status,'Down');}
   else{approx(s.resume.remaining,6);send({type:'finishMove'});}
   send({type:'requestUndo'});const t=send({type:'confirmUndo',actor:'A'});
   assert.equal(t.models[0].z,3);assert.deepEqual(t.models[0].spent,[]);
 }
});
test('Jump Down rejects flat ground, invalid seats and stale edges',()=>{
 assert.throws(()=>ledge(6,0)({type:'jumpDown',action:'Move'}));
 const send=ledge(8,3);
 assert.throws(()=>send({type:'jumpDown',action:'Move',actor:'A'}));
 assert.throws(()=>send({type:'jumpDown',action:'Move',edge:'East'}));
 const jump=send({type:'jumpDown',action:'Move'}).pending;
 send({type:'cancelRoll',key:jump.key});assert.throws(()=>send({type:'resolveRoll',key:jump.key}));
});

test('Dash to the rim with 1″ left offers a free risky descent, including a failed landing',()=>{
 for(const face of [1,4]){
   const send=ledge(7+32/50.8+5,3);
   send({type:'resolveRoll',key:send({type:'dash'}).pending.key});
   const p=send({type:'move',action:'Dash',points:[{x:7,y:10}]}).pending;
   assert.equal(p.up,false);assert.ok(Math.abs(p.remaining-1)<.03);
   assert.equal(p.safeEnd,null);assert.equal(p.riskyEnd.z,0);
   const jump=send({type:'chooseClimb',key:p.key,choice:'risk'}).pending;
   assert.equal(jump.kind,'jump');assert.ok(jump.risky);
   const s=send({type:'resolveRoll',key:jump.key,face});
   assert.equal(s.models[0].z,0);
   if(face===1){assert.equal(s.models[0].status,'Down');assert.equal(s.active,null);}
   else {approx(s.resume.remaining,p.remaining);assert.equal(s.resume.action,'Dash');}
 }
});
function crown(x,y,z){
 const s=fixtureRoom().state;
 s.models=['a5','b1'].map((id,i)=>({...s.reserve.find(m=>m.id===id),...(i?{x:21.55,y:21.3,z:3}:{x,y,z})}));
 s.deploy=null;s.active='a5';return s;
}
test('Crown charge is available in both directions even with a slightly overhanging base',()=>{
 for(const [id,target] of [['a5','b1'],['b1','a5']]){
   const s=crown(20.32,23.5,3);s.active=id;
   dispatch(s,{id,target,type:'charge',method:'safe'});resolve(s);
   assert.ok(require('../public/geometry').engagedWith(s.models[0],s).length);
 }
});
test('Trung Trac can Dash past an occupied landing, take either ascent, then charge Dr Doom',()=>{
 for(const choice of ['safe','risk']){
   const s=crown(19.5,21.3,0),id='a5';
   dispatch(s,{type:'dash',id});resolve(s);
   dispatch(s,{type:'move',id,action:'Dash',points:[{x:22,y:22}]});
   const p=s.pending;assert.ok(p.safeEnd&&p.riskyEnd);approx(p.remaining,8);
   dispatch(s,{type:'chooseClimb',choice,key:p.key});if(choice==='risk')resolve(s);
   approx(s.resume.remaining,choice==='safe'?p.safeLeft:p.riskLeft);
   dispatch(s,{type:'finishMove',id});
   assert.deepEqual(s.models[0].spent,['Dash']);
   dispatch(s,{type:'charge',id,target:'b1',method:'safe'});resolve(s);
   assert.ok(require('../public/geometry').engagedWith(s.models[0],s).length);
 }
});
test('Automatic Pistol can stop or take one more legal shot after a miss or injury',()=>{
 const shoot={...charge,type:'shoot'};
 for(const stop of [true,false]){
   const s=duel(4,['Automatic Pistol']);
   dispatch(s,shoot);resolve(s,stop?1:4);
   if(!stop){
     dispatch(s,{type:'chooseInjurySpend',key:s.pending.key});resolve(s,2);
     s.models.push(unit('c',7,14));
     assert.throws(()=>dispatch(s,{...shoot,target:'c'}),/6″/);
     dispatch(s,shoot);resolve(s,1);
   }else dispatch(s,{type:'stopShooting',id:'a'});
   assert.throws(()=>dispatch(s,shoot),/No shots/);
 }
});
test('Sacrificial Blade adds 2 to injury total before armour without extra injury dice',()=>{
 const s=duel(.2,['Sacrificial Blade']);s.models[1].armour=1;
 dispatch(s,fight);resolve(s);assert.equal(s.pending.adjust,1);
 dispatch(s,{type:'chooseInjurySpend',key:s.pending.key});resolve(s,3);
 assert.equal(s.lastRoll.modifiedTotal,7);assert.equal(s.lastRoll.dice.length,2);
});
test('Saved roster is seat-specific, validated, undoable and locked after first placement',()=>{
 const r=fixtureRoom(),send=c=>ridgeRoom.applyCommand(r,c);
 const m={name:'Scout',role:'Infantry',gear:[],abilities:[],m:7,base:32,height:36,cost:100,armour:1,melee:1,ranged:2,dashBonus:1,blades:[],
   gun:{name:'Twin',shots:2,range:12,assault:true,bonus:1}};
 const load={type:'loadBand',name:'Scouts',side:'B',units:[m]};
 assert.throws(()=>send({...load,actor:'A'}),/Waiting/);
 assert.throws(()=>send({...load,units:[{...m,m:999}]}));
 const s=send({...load,actor:'B'});
 assert.equal(s.reserve.find(u=>u.id==='b1').gun.shots,2);
 assert.deepEqual(send({type:'requestUndo',confirm:true}).names,{A:'Pacific Rim',B:'Blood & Execute'});
 send(load);send({type:'deploy',id:'a1',x:2,y:6});assert.throws(()=>send(load),/first placement/);
});
test('Crown north rim jump asks for opponent blood and restores the full Dash on undo',()=>{
 const r=fixtureRoom(),s=r.state=crown(19.51,21.3,0),id=s.active='b1';
 Object.assign(s.models[1],{x:25.37,y:23.3,blood:1});
 const send=c=>ridgeRoom.applyCommand(r,{id,...c},rng(4));
 const dash=send({type:'dash'}).pending;
 send({type:'chooseBlood',actor:'A',key:dash.key,blood:0});
 send({type:'resolveRoll',key:dash.key});
 const p=send({type:'move',action:'Dash',points:[{x:21.8,y:19}]}).pending;
 assert.equal(p.up,false);assert.ok(p.remaining<2&&p.remaining>1);
 const j=send({type:'chooseClimb',key:p.key,choice:'risk'}).pending;
 assert.equal(j.stage,'opponentBlood');
 assert.throws(()=>send({type:'chooseBlood',actor:'B',key:j.key,blood:1}),/Waiting/);
 send({type:'chooseBlood',actor:'A',key:j.key,blood:1});
 send({type:'resolveRoll',key:j.key});
 const restored=send({type:'requestUndo',confirm:true}).models[1];
 assert.equal(restored.blood,1);assert.equal(restored.z,3);assert.deepEqual(restored.spent,[]);
});
test('Custom Automatic weapon can switch to a nearby target but another action closes the volley',()=>{
 const s=duel(4),shoot={...charge,type:'shoot'};
 s.models[0].gun={shots:3,assault:true,bonus:1};
 s.models.push(unit('c',7,9));
 dispatch(s,shoot);resolve(s,1);dispatch(s,{...shoot,target:'c'});resolve(s,4);
 assert.equal(s.pending.adjust,1);
 dispatch(s,{type:'manualInjury',key:s.pending.key});
 dispatch(s,{type:'move',id:'a',action:'Move',points:[{x:2,y:6}]});
 assert.throws(()=>dispatch(s,shoot),/No shots/);
});
test('East watch: slide 3″ along a wall and spend the last 3″ climbing, fail at the chosen approach',()=>{
 for(const face of [1,4]){
   const r=fixtureRoom(),s=r.state;
   const m={...s.reserve.find(m=>m.id==='b1'),x:35,y:13+32/50.8,z:0};
   s.models=[m];s.deploy=null;s.active=m.id;
   const send=(c,n=4)=>ridgeRoom.applyCommand(r,{id:m.id,...c},rng(n));
   const d=send({type:'dash'}).pending;send({type:'resolveRoll',key:d.key});
   const points=[{x:38,y:m.y},{x:38,y:11}];
   const preview=E.placement(m,points,6,s);
   assert.ok(preview.ascent);assert.equal(preview.safe,null);
   const p=send({type:'move',action:'Dash',planTop:true,points}).pending;
   assert.equal(p.safeEnd,null);
   assert.throws(()=>send({type:'chooseClimb',key:p.key,choice:'safe'}));
   const roll=send({type:'chooseClimb',key:p.key,choice:'risk'}).pending;
   const after=send({type:'resolveRoll',key:roll.key},face);
   const end=after.models[0];approx(end.x,38);assert.ok(!after.resume);
   assert.equal(end.z,face===1?0:3);
   if(face===1){assert.equal(after.active,null);assert.ok(end.y>13);}
   else approx(end.y,preview.y);
 }
});
test('Planned climb retains unspent distance, checks Blood, and cannot bypass the roll',()=>{
 const s=crown(19.5,25,0),id='a5';
 const u=s.models[0];u.blood=1;
 const points=[{x:21,y:25}],plan=E.previewMove(u,points[0],s,'Move');
 dispatch(s,{type:'move',id,action:'Move',points,planTop:true,ascent:'risk'});
 assert.equal(s.pending.stage,'opponentBlood');
 assert.throws(()=>resolve(s));
 dispatch(s,{type:'chooseBlood',key:s.pending.key,actor:'B',blood:1});
 resolve(s,5);approx(u.x,21);approx(u.y,25);assert.equal(u.z,3);
 approx(s.resume.remaining,plan.plan.remaining);
 assert.ok(s.resume.remaining>1);
});

test('Crown corner: Doom lands clear of the corner, can choose a custom spot and undo the whole charge',()=>{
 const r=fixtureRoom(),s=r.state;
 s.deploy=null;s.active='b1';
 s.models=['b1','a5'].map((id,i)=>({...s.reserve.find(m=>m.id===id),x:i?19.37:20.63,y:i?19.65:19.64,z:i?0:3}));
 const send=c=>ridgeRoom.applyCommand(r,{actor:'B',...c},rng(4));
 const die=send({type:'charge',id:'b1',target:'a5'}).pending;
 const dive=send({type:'resolveRoll',key:die.key}).pending;
 assert.equal(dive.kind,'dive');
 const after=send({type:'resolveRoll',key:dive.key}),[a,b]=after.models;
 assert.equal(a.z,0);assert.ok(E.landingLegal(a,b,a,after));assert.equal(after.pending.stage,'landing');
 assert.throws(()=>send({type:'fight',id:a.id,target:b.id}));
 const place={type:'placeCharge',key:after.pending.key,x:18.07,y:20.1,z:3};
 assert.throws(()=>send({...place,actor:'A'}),/Waiting/);
 assert.throws(()=>send({...place,key:'old'}),/matching/);
 for(const [x,y] of [[21,20],[19.37,19.65],[17,20],[21.03,18.35],[19.8,21]])
   assert.throws(()=>send({...place,x,y}),/open space/);
 const done=send(place);assert.equal(done.pending,null);
 const [doom,foe]=done.models;
 approx(doom.x,place.x);approx(doom.y,place.y);assert.equal(doom.z,0);
 assert.equal(E.combat(doom,foe,done).fight,'');assert.equal(doom.dive,true);assert.equal(done.undoDepth,1);
 const undo=send({type:'requestUndo',actor:'shared',confirm:true});
 assert.equal(undo.models[0].z,3);assert.equal(undo.pending,null);assert.deepEqual(undo.models[0].spent,[]);
});
test('Landing uses edge-to-edge reach and excludes other enemies and occupied bases',()=>{
 const s=duel(2),[a,b]=s.models;
 const q={x:b.x,y:b.y+2};
 assert.ok(E.landingLegal(a,b,q,s));
 assert.ok(!E.landingLegal(a,b,{...q,y:q.y+.01},s));
 s.models.push(unit('c',q.x+1.5,q.y));assert.ok(!E.landingLegal(a,b,q,s));
 Object.assign(s.models.at(-1),{side:'A',x:q.x});assert.ok(!E.landingLegal(a,b,q,s));
});
test('Failed charge climb stays below without placement, a successful safe ascent allows placement',()=>{
 for(const method of ['risk','safe']){
   const s=duel(4);s.cap=1000;s.models[1].z=3;
   s.terrain=[{kind:'platform',x:6,y:3,w:6,h:5,z:3,opaque:true}];
   dispatch(s,{...charge,method});resolve(s,6);
   if(method==='risk'){
     resolve(s,1);assert.equal(s.pending,null);assert.equal(s.active,null);assert.equal(s.models[0].z,0);
   }else{confirmLanding(s);assert.equal(s.models[0].z,3);}
 }
});

function doomAtWestEdge(){
 const r=legacyRidge(),s=r.state;
 s.deploy=null;s.active='b1';
 s.models=['b1','a1'].map((id,i)=>({...s.reserve.find(m=>m.id===id),x:i?21.55:20.32,y:22.8,z:3}));
 return r;
}
test('Doom can slide both ways inside his starting engagement and leave an overhanging position',()=>{
 for(const y of [20,25.6]){
   const r=doomAtWestEdge(),s=r.state,[doom,vanga]=s.models;
   const q={x:20.4,y};
   const p=E.previewMove(doom,q,s,'Disengage');
   assert.ok(p.legal);assert.equal(p.model.z,3);assert.ok(E.supported(p.model,doom,s));
   assert.ok(p.plan.used<=6);assert.ok(E.baseRange(p.model,vanga,s)>1);
   const ask=ridgeRoom.applyCommand(r,{type:'disengage',id:'b1',...q}).pending;
   assert.equal(ask.stage,'strikeChoice');
   const done=ridgeRoom.applyCommand(r,{type:'freeStrike',key:ask.key,skip:true});
   approx(done.models[0].x,p.model.x);approx(done.models[0].y,y);
 }
});
test('Retreat can peel sideways around a touching base but cannot move straight through it or another bubble',()=>{
 const s=duel(0),[a,b]=s.models;
 const p=E.retreatPlan(a,{x:2.5,y:8},s);
 approx(p.x,2.5);approx(p.y,8);assert.ok(p.used>Math.hypot(.5,3));
 assert.ok(!E.previewMove(a,{x:6,y:5},s,'Disengage').legal);
 s.models.push(unit('c',2,8));
 assert.ok(!E.previewMove(a,{x:2,y:10},s,'Disengage').legal);
});
test('6″ retreat descent resolves strikes first, Down keeps Doom on top and undo restores both',()=>{
 for(const skip of [true,false]){
   const r=doomAtWestEdge(),s=r.state,doom=s.models[0];
   const send=c=>ridgeRoom.applyCommand(r,c,rng(5));
   const p=E.previewMove(doom,{x:17,y:22.8},s,'Disengage');
   assert.equal(p.plan.retreatEdge.up,false);assert.equal(p.model.z,0);approx(p.plan.retreatEdge.safeLeft,0);
   const ask=send({type:'disengage',id:doom.id,x:17,y:22.8}).pending;
   assert.equal(r.state.models[0].z,3);
   send({type:'freeStrike',key:ask.key,weapon:0,skip});
   if(skip){
     assert.equal(r.state.pending.stage,'ledge');
     send({type:'chooseClimb',key:r.state.pending.key,choice:'safe'});
     assert.equal(r.state.models[0].z,0);approx(r.state.models[0].x,20-doom.r);
     assert.deepEqual(r.state.models[0].spent,['Retreat']);
   }else{
     send({type:'resolveRoll',key:r.state.pending.key});
     send({type:'chooseInjurySpend',key:r.state.pending.key});
     send({type:'resolveRoll',key:r.state.pending.key});
     assert.equal(r.state.models[0].status,'Down');assert.equal(r.state.models[0].z,3);
     assert.equal(r.state.active,null);
   }
   const before=send({type:'requestUndo',confirm:true});
   assert.equal(before.models[0].z,3);assert.deepEqual(before.models[0].spent,[]);
 }
});
test('No free descent from half movement, a blocked landing or a distant edge',()=>{
 const s=doomAtWestEdge().state,[u,v]=s.models;
 u.halfMove=true;assert.equal(E.retreatDrops(u,s).length,0);u.halfMove=false;
 s.models.push(unit('guard',19,22.8,{side:'A'}));assert.equal(E.retreatDrops(u,s).length,0);
 s.models.pop();u.x+=1;v.x+=1;assert.equal(E.retreatDrops(u,s).length,0);
});
test('Six-inch corridors on both axes and ground-only deployment around the outer platforms',()=>{
 const r=fixtureRoom(),s=r.state;
 const blocks=s.terrain.filter(t=>t.kind==='platform'),c=blocks.find(t=>t.name==='Crown');
 for(const t of blocks.filter(t=>t!==c)){
   approx(Math.max(t.x-c.x-c.w,c.x-t.x-t.w),6);
   approx(Math.max(t.y-c.y-c.h,c.y-t.y-t.h),6);
 }
 for(const [id,x,y] of [['a1',6,2],['b1',42,2],['a3',6,39],['b3',42,39]]){
   const next=ridgeRoom.applyCommand(r,{type:'deploy',id,x,y});
   const u=next.models.at(-1);assert.equal(E.surface(u,next),0);assert.ok(E.supported(u,u,next));
 }
});

test('48″ battlefield centers the Crown, protects deployment strips and constrains the outer boundary',()=>{
 const s=fixtureRoom().state;
 assert.deepEqual([E.W,E.H],[48,48]);
 const c=s.terrain.find(t=>t.name==='Crown');
 assert.deepEqual([c.x+c.w/2,c.y+c.h/2],[24,24]);
 for(const t of s.terrain){
   assert.ok(t.x>=6&&t.x+t.w<=42&&t.y>=3&&t.y+t.h<=45);
 }
 const a=unit('a',47,47);
 assert.ok(E.valid(a,a,s));
 assert.ok(!E.valid({x:47.6,y:47},a,s));
 assert.ok(!E.valid({x:47,y:47.6},a,s));
});

test('Named tray rolls record their purpose without spending model markers',()=>{
 for(const mode of ['raw','success']){
   const s=E.initial(),before=structuredClone(s.models);
   assert.throws(()=>dispatch(s,{type:'roll',mode,count:2,label:'x'.repeat(61)}));
   dispatch(s,{type:'roll',mode,count:2,label:' Reinforcements '});
   assert.equal(s.pending.stage,'roll');
   resolve(s);
   assert.match(s.lastRoll.title,/ · Reinforcements$/);
   assert.ok(s.log.some(line=>line.includes('Reinforcements')));
   assert.deepEqual(s.models,before);
 }
});

test('Custom attack dice apply once per chosen weapon and risky failure ends shooting',()=>{
 const s=duel(4);
 Object.assign(s.models[0],{gun:{name:'Test',hit:2,risky:true,shots:1},blood:0});
 dispatch(s,{...fight,type:'shoot',risky:false});
 assert.equal(s.pending.mod,2);
 assert.equal(s.pending.risky,true);
 resolve(s,1);
 assert.ok(!s.active);
 const t=duel(.5);
 t.models[0].blades=[{name:'First',hit:1},{name:'Second',hit:-1}];
 dispatch(t,{...fight,weapon:1});
 assert.equal(t.pending.mod,1);
});
test('Special bonus requires an equipped action and respects staged rolls',()=>{
 const r=ridgeRoom.newRoom('high');
 const model={name:'Medic',role:'Medic',gear:[],abilities:['Laying On Hands'],focus:'Laying On Hands',
   m:6,base:32,height:40,cost:60,armour:0,melee:0,ranged:0,dashBonus:0,blades:[]};
 const load=u=>ridgeRoom.applyCommand(r,{type:'loadBand',side:'A',actor:'A',units:[u],name:'Medics'});
 assert.throws(()=>load({...model,focus:'Loudspeakers'}),/equipped/);
 assert.throws(()=>load({...model,blades:[{name:'Test',hit:4,bonus:0}]}),/numbers/);
 const medic=load(model).reserve.find(x=>x.id==='a1');
 const s=duel(4);
 Object.assign(s.models[0],medic,{id:'a',x:2,y:5,blood:2});
 dispatch(s,{type:'special',name:medic.focus,id:'a',target:'a',actor:'A'});
 assert.equal(s.pending.mod,1);
 assert.equal(s.pending.stage,'opponentBlood');
 dispatch(s,{type:'chooseBlood',actor:'B',key:s.pending.key,blood:0});
 resolve(s,4);
 assert.equal(s.models[0].blood,1);
});

test('Companion keeps repeated profiles separate, signed stats, campaign notes and free units',()=>{
 const parse=require('../public/companion.js');
 const m={'model-id':'md_a','model-name':'Scout',name:'Twin','stat-move':'6"/Infantry',
   'stat-melee':'-1','stat-ranged':'+1','stat-armour':'-2',cost:{ducats:0,glory:7},
   keywords:[{'keyword-name':'TOUGH'}],injuries:[{'injury-name':'Old wound'}],
   equipment:[{'equipment-name':'Rifle','equipment-type':'ranged weapon','equipment-id':'eq_r'}]};
 const src={'warband-name':'Trial',models:[m,{...m,'stat-ranged':'+2'}]};
 const {band,sizes,weapons}=parse(src);
 assert.equal(sizes.size,1);
 assert.equal(weapons.get('eq_r').units.length,2);
 const r=ridgeRoom.newRoom('high');
 const models=ridgeRoom.applyCommand(r,{type:'loadBand',side:'A',actor:'A',...band}).reserve.filter(m=>m.side==='A');
 assert.deepEqual(models.map(u=>[u.id,u.ranged]),[['a1',1],['a2',2]]);
 assert.equal(models[0].armour,2);
 assert.equal(models[0].glory,7);
 assert.ok(models[0].tough);
 assert.match(models[0].notes,/Old wound/);
 for(const models of [[],Array(25).fill(m),[{...m,'stat-melee':'3x'}],[{...m,cost:{ducats:-1}}]])
   assert.throws(()=>parse({...src,models}));
});

test('Companion preserves long types, independent duplicates and external IDs through loadBand',()=>{
 const parse=require('../public/companion.js');
 const role='Anchorite Shrine '.padEnd(128,'x'),id='md_anchoriteshrine_saintmethodius';
 const model={'model-id':id,'model-name':role,'stat-move':'6"/Infantry','stat-melee':2,
   'stat-ranged':0,'stat-armour':-3,cost:{ducats:150}};
 const source={'warband-name':'Trial',models:[{...model,name:'Gipsy Danger'},{...model,name:'Cherno Alpha'},
   {...model,'model-id':'md_'+ 'x'.repeat(125),'model-name':'Nun'.padEnd(49,'x')}]};
 const {band,sizes}=parse(source);
 assert.equal(sizes.size,2);
 assert.equal(sizes.get(id).units.length,2);
 assert.equal(band.units[2].name,source.models[2]['model-name']);
 const load=units=>ridgeRoom.applyCommand(ridgeRoom.newRoom('high'),{type:'loadBand',side:'B',actor:'B',...band,units});
 const [a,b,c]=load(band.units).reserve.filter(m=>m.side==='B');
 assert.deepEqual([a.role,b.role,a.modelId,b.modelId],[role,role,id,id]);
 assert.deepEqual([a.name,b.name],['Gipsy Danger','Cherno Alpha']);
 assert.notEqual(a.id,b.id);
 assert.equal(c.modelId,source.models[2]['model-id']);
 for(const [field,raw,value,error] of [
   ['role','model-name','x'.repeat(129),/model type/],
   ['role','model-name','Type\nBreak',/model type/],
   ['name','name','x'.repeat(49),/custom model name/],
   ['name','name','Bad\rName',/custom model name/],
   ['modelId','model-id','x'.repeat(129),/external ID/],
   ['modelId','model-id','bad\nid',/external ID/],
   ['modelId','model-id','<id>',/external ID/]
 ]){
   assert.throws(()=>parse({...source,models:[{...source.models[0],[raw]:value}]}),error);
   assert.throws(()=>load([{...band.units[0],[field]:value}]),error);
 }
 assert.throws(()=>parse({...source,models:[model,{...model,'model-name':'Conflict'}]}),/Conflicting names/);
});

test('Companion Cleric ability survives comma-separated draft edits without admitting arbitrary commas',()=>{
 const parse=require('../public/companion.js');
 const model={'model-id':'md_trenchcleric','model-name':'Trench Cleric','stat-move':'6"',
   'stat-melee':1,'stat-ranged':1,'stat-armour':0,cost:{ducats:77}};
 const convert=ability=>parse({'warband-name':'Trial',models:[{...model,abilities:
   [ability,'No Retreat'].map(name=>({'ability-name':name}))}]});
 const abilities=convert('Onward, Christian Soldiers!').band.units[0].abilities;
 assert.deepEqual(parse.companionAbilities(abilities.join(', ')),['Onward, Christian Soldiers!','No Retreat']);
 assert.throws(()=>convert('Bad, Item'),/comma/);
});

test('Every playtest preset loads on either seat with original cost and independent profiles',()=>{
 const presets=require('../src/presets.cjs');
 for(const side of ['A','B'])for(const [i,preset] of presets.entries()){
   const r=ridgeRoom.newRoom('high');
   const load={type:'loadBand',side,actor:side,...preset};
   const s=ridgeRoom.applyCommand(r,load);
   const units=s.reserve.filter(m=>m.side===side);
   assert.equal(s.names[side],preset.name);
   assert.equal(units.length,[9,9,7,11][i]);
   assert.equal(units.reduce((n,u)=>n+u.cost,0),[999,995,1000,999][i]);
   assert.ok(units.every(u=>u.dashBonus===Number(i===1)));
   if(i===1){
     const originals=require('../data/bands.json').slice(i*9,i*9+9);
     units.forEach((m,k)=>assert.deepEqual([...m.kit].sort(),[...originals[k].kit].sort()));
   }else if(i===2){
     assert.equal(units[1].range,48);
     assert.equal(units[2].gun.name,units[2].blades[0].name);
     assert.ok(units.slice(4).every(m=>m.tough));
     assert.ok(units.slice(5).every(m=>m.notes.includes('Additional Arm')));
   }
 }
});
test('Pacific Rim and OP deploy all sixteen models at the default cap',()=>{
 const r=ridgeRoom.newRoom('high'), presets=require('../src/presets.cjs');
 const send=c=>ridgeRoom.applyCommand(r,c);
 for(const [side,preset] of [['A',presets[0]],['B',presets[2]]])
   send({type:'loadBand',side,actor:side,...preset});
 for(let i=1;i<=9;i++)for(const actor of i<=7?['A','B']:['A'])
   send({type:'deploy',actor,id:actor.toLowerCase()+i,x:actor==='A'?3:45,y:i*4-2});
 assert.equal(r.state.deploy,null);
 assert.equal(r.state.models.length,16);
});

test('Mastery binds once, respects seats and Negate, and adds Blood even on No effect',()=>{
 for(const element of ['Gas','Fire','Shrapnel'])for(const negate of [false,true]){
   const s=duel(5),[a,b]=s.models;
   s.active=null;
   Object.assign(a,{abilities:['Mastery of the Elements'],gun:{name:'Rifle',shots:1},blood:0,blessing:0});
   Object.assign(b,{blood:0,armour:3,abilities:negate?['Negate '+element]:[]});
   dispatch(s,{type:'activate',id:'a'});
   const pick={type:'chooseElement',key:s.pending.key,element,actor:'A'};
   assert.throws(()=>dispatch(s,{...pick,actor:'B'}));
   assert.throws(()=>dispatch(s,{...pick,element:'Other'}));
   assert.throws(()=>dispatch(s,{type:'end',id:'a'}));
   dispatch(s,pick);
   dispatch(s,{type:'shoot',id:'a',target:'b'});resolve(s);
   assert.equal(b.blood,0);
   dispatch(s,{type:'chooseInjurySpend',key:s.pending.key});resolve(s,1);
   assert.equal(s.lastRoll.result,'No effect');
   assert.equal(b.blood,negate?0:1);
   dispatch(s,{type:'end',id:'a'});dispatch(s,{type:'turn'});dispatch(s,{type:'activate',id:'a'});
   assert.equal(a.element,element);assert.equal(s.pending,null);
 }
});
test('Trample stages two opposed rolls, ignores armour but retains Artificial Life, and undoes together',()=>{
 const room=R.newRoom(),s=room.state=duel(1),[a,b]=s.models;
 Object.assign(a,{abilities:['Trample'],blood:2,blessing:0});
 Object.assign(b,{armour:3,blood:0,abilities:['Artificial Life'],tough:true});
 const send=(c,n=4)=>R.applyCommand(room,c,rng(n));
 const start={type:'special',id:'a',name:'Trample',target:'b'};
 assert.throws(()=>send(start));
 b.status='Down';send(start);
 const roll=()=>{
   const key=room.state.pending.key;
   assert.equal(room.state.pending.stage,'opponentBlood');
   send({type:'chooseBlood',actor:'B',key,blood:1});
   assert.throws(()=>send({type:'resolveRoll',actor:'B',key}));
   send({type:'resolveRoll',actor:'A',key});
 };
 roll();assert.equal(room.state.pending.kind,'trample');
 assert.throws(()=>send({type:'cancelRoll',key:room.state.pending.key}));
 roll();
 const p=room.state.pending;
 assert.equal(p.kind,'injury');assert.equal(p.adjust,0);assert.equal(p.mod,0);
 send({type:'chooseInjurySpend',key:p.key});send({type:'resolveRoll',key:p.key},5);
 assert.equal(room.state.models[1].tough,false);
 assert.equal(room.state.models[1].status,'Down');
 send({type:'requestUndo',confirm:true});
 assert.equal(room.state.models[0].blood,2);
 assert.ok(room.state.models[1].tough);
 send(start);send({type:'chooseBlood',actor:'B',key:room.state.pending.key,blood:0});
 send({type:'resolveRoll',key:room.state.pending.key},1);
 assert.equal(room.state.active,'a');assert.equal(room.state.pending,null);
 assert.throws(()=>send(start));
});
test('Artificial Life rolls three and retains two lowest on normal ranged injury',()=>{
 const s=duel(3),v=s.models[1];
 Object.assign(v,{abilities:['Artificial Life'],blood:0});
 dispatch(s,{type:'shoot',id:'a',target:'b'});resolve(s);
 assert.equal(s.pending.mod,-1);
 dispatch(s,{type:'chooseInjurySpend',key:s.pending.key});
 const dice=[6,2,1];
 dispatch(s,{type:'resolveRoll',key:s.pending.key},()=>dice.shift());
 assert.equal(s.lastRoll.total,3);
});
test('Instrument includes bearer and 4 inch boundary, excludes enemies and Out, no stacking',()=>{
 for(const [side,gap,status,self,expected] of [['A',4,'Ready',false,1],['A',4.01,'Ready',false,0],['B',3,'Ready',false,0],['A',2,'Out',false,0],['A',9,'Ready',true,1],['A',3,'Ready',true,1]]){
   const s=duel(gap,['Musical Instrument']);
   if(!self)s.models[0].kit=[];
   Object.assign(s.models[1],{side,status,kit:['Musical Instrument']});
   dispatch(s,{type:'dash',id:'a'});assert.equal(s.pending.mod,expected);
 }
});
test('Medi-Kit needs a wounded friend within one inch and heals exactly one or ends activation',()=>{
 for(const self of [true,false])for(const pass of [true,false]){
   const s=duel(1.01,['Medi-Kit']),[a,b]=s.models;
   const use={type:'special',id:'a',name:'Medi-Kit',target:'b'};
   Object.assign(a,{blood:2,blessing:0});b.blood=2;
   assert.throws(()=>dispatch(s,use));b.side='A';assert.throws(()=>dispatch(s,use));b.x=4;
   if(self)use.target='a';
   dispatch(s,use);dispatch(s,{type:'chooseBlood',key:s.pending.key,actor:'B',blood:0});
   resolve(s,pass?4:1);
   if(pass)dispatch(s,{type:'chooseRecovery',choice:'remove',key:s.pending.key});
   assert.equal((self?a:b).blood,pass?1:2);
   assert.equal(s.active,pass?'a':null);
   assert.throws(()=>dispatch(s,use));
 }
});
test('Heavy blocks both directions even on miss or override, Strong frees exactly one melee hand',()=>{
 const shoot={type:'shoot',id:'a',target:'b',override:true};
 for(const action of ['Move','Dash']){
   const s=duel(5),a=s.models[0];
   a.gun={heavy:true,shots:1};a.spent=[action];
   assert.throws(()=>dispatch(s,shoot),/Heavy/);
   a.spent=[];dispatch(s,shoot);resolve(s,1);
   assert.throws(()=>dispatch(s,{type:action.toLowerCase(),id:'a',action,points:[{x:2,y:6}]}),/Heavy/);
   for(const keyword of ['Strong','Negate Heavy']){
     a.abilities=[keyword];a.spent=[action];dispatch(s,shoot);resolve(s,1);
   }
 }
 const r=R.newRoom('high'),m=structuredClone(require('../src/presets.cjs')[2].units[2]);
 const load=()=>R.applyCommand(r,{type:'loadBand',name:'Test',side:'A',units:[m]});
 m.blades.push({name:'Club',bonus:0});
 load();m.abilities=[];assert.throws(load,/hands/);
 m.abilities=['Strong'];m.blades[1].twoHanded=true;assert.throws(load,/hands/);
});

test('Distinct elemental keywords resolve once each, helmets negate Shrapnel and manual injury adds nothing',()=>{
 for(const [element,headgear,manual,blood] of [['Gas',false,false,1],['Shrapnel',false,false,2],['Shrapnel',true,false,1],['Fire',false,true,0]]){
   const s=duel(5),[a,b]=s.models;
   Object.assign(a,{gun:{shots:1,element},element:'Gas'});
   Object.assign(b,{blood:0,armour:3,kit:headgear?['Combat Helmet']:[]});
   dispatch(s,{type:'shoot',id:'a',target:'b'});resolve(s);
   const key=s.pending.key;
   if(manual)dispatch(s,{type:'manualInjury',key});
   else{dispatch(s,{type:'chooseInjurySpend',key});resolve(s,1);}
   assert.equal(b.blood,blood);
 }
});
test('Trample cannot reach past 1 inch and a missed follow-up leaves the target alone',()=>{
 const s=duel(1.01),[a,b]=s.models;
 a.abilities=['Trample'];b.status='Down';b.blood=1;
 const use={type:'special',name:'Trample',id:'a',target:'b'};
 assert.throws(()=>dispatch(s,use));
 b.x=4;dispatch(s,use);resolve(s,4);resolve(s,1);
 assert.equal(s.pending,null);assert.equal(b.blood,1);assert.equal(s.active,'a');
});

test('Only the rolling seat closes a shared injury review without adding an undo step',()=>{
 const r=R.newRoom(),send=c=>R.applyCommand(r,c,rng(4));
 send({type:'activate',actor:'A',id:'a1'});
 send({type:'shoot',actor:'A',id:'a1',target:'b1',override:true});
 for(const type of ['resolveRoll','chooseInjurySpend','resolveRoll'])
   send({type,actor:'A',key:r.state.pending.key});
 const {injuryReview,rev,undoDepth,lastRoll}=r.state;
 assert.deepEqual(injuryReview,{key:lastRoll.key,side:'A'});
 const close={type:'closeInjury',key:lastRoll.key,actor:'A'};
 assert.throws(()=>send({...close,actor:'B'}),/roller/);
 assert.throws(()=>send({...close,key:'stale'}),/matching/);
 assert.throws(()=>send({type:'end',actor:'A',id:'a1'}),/roller/);
 send(close);
 assert.equal(r.state.rev,rev+1);
 assert.equal(r.state.undoDepth,undoDepth);
 assert.deepEqual(r.state.lastRoll,lastRoll);
 assert.throws(()=>send(close));
 send({type:'requestUndo',actor:'A'});send({type:'confirmUndo',actor:'B'});
 assert.equal(r.state.models[3].status,'Ready');
 assert.ok(!r.state.injuryReview);
});

test('A tray roll declared by one seat is read-only for the other',()=>{
 const s=E.initial();
 dispatch(s,{type:'roll',mode:'raw',count:2,actor:'B'});
 const key=s.pending.key;
 assert.equal(s.pending.rollerSide,'B');
 for(const type of ['cancelRoll','resolveRoll'])assert.throws(()=>dispatch(s,{type,key,actor:'A'}));
 dispatch(s,{type:'resolveRoll',key,actor:'B'});
 assert.equal(s.lastRoll.dice.length,2);
});
