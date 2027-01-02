'use strict';
const fixtureRoom=require('./terrain-fixture.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict');
const G=require('../public/geometry.js'),R=require('../src/room.cjs');

// Level ground, catalog bases, Pacific Rim on A and Red Brigade on B. No marker spend by default.
function field(...ids){
  const r=R.newRoom('high');
  R.applyCommand(r,{type:'loadBand',side:'B',presetId:709601});
  const s=()=>r.state,p=()=>s().pending,m=id=>s().models.find(v=>v.id===id);
  const models=ids.map((id,i)=>({...s().reserve.find(v=>v.id===id),x:8+i*4,y:8,z:0}));
  Object.assign(s(),{models,deploy:null,high:null,terrain:[],reserve:[],active:ids[0]});
  const send=(type,args={},die=4)=>R.applyCommand(r,{type,key:p()?.key,id:s().active,actor:ids[0][0].toUpperCase(),...args},()=>die);
  const roll=(die=4,actor)=>send('resolveRoll',actor?{actor}:{},die);
  const special=(name,target)=>send('special',{name,target});
  const advance=(args={route:0})=>send('supportMove',{id:p()?.id,...args});
  const undo=()=>send('requestUndo',{actor:'shared',confirm:true});
  return {s,p,m,send,roll,special,advance,undo};
}
test('Hold Your Fire checks sight, readiness and next activation, then hands Fireteam choice to opponent',()=>{
  const {s,m,p,special,send,undo}=field('b1','a5','a6','b9');
  const hold=id=>special('Hold Your Fire!',id);
  m('a5').fireteamPartner='a6';m('a6').fireteamPartner='a5';
  assert.throws(()=>hold('b9'));
  m('a5').activated=true;assert.throws(()=>hold('a5'));m('a5').activated=false;
  s().terrain=[{kind:'wall',x:10,y:5,w:1,h:8,z:5,opaque:true,solid:true}];
  assert.throws(()=>hold('a5'));s().terrain=[];
  hold('a5');assert.ok(m('b1').activated);assert.equal(s().active,null);
  const cmd={actor:'A',id:'a5',joint:true};
  assert.throws(()=>send('end'));assert.throws(()=>send('activate',{...cmd,id:'a6'}));
  assert.throws(()=>send('activate',{...cmd,key:'old'}));
  assert.throws(()=>send('activate',{...cmd,actor:'B'}));
  send('activate',cmd);assert.deepEqual(s().jointActivation.members,['a5','a6']);
  undo();assert.equal(p().stage,'forcedActivation');
  send('activate',{...cmd,joint:false});assert.equal(s().jointActivation,undefined);
  undo();undo();assert.equal(s().active,'b1');assert.ok(!m('b1').activated);
});
test('Cleric aura respects faction, exact edge, overlap and loss of last source',()=>{
  const {m,s}=field('b9','a2','b10');
  const f=m('b9'),v=m('a2'),c=m('b10');
  c.x=f.x+8+f.r+c.r;
  const fear=()=>G.fearPenalty(f,v,s());
  assert.equal(fear(),false);assert.equal(G.onward(c,s()),true);
  s().models.push({...c,id:'b12',status:'Down'});
  c.status='Out';assert.equal(fear(),false);
  m('b12').x+=.001;assert.equal(fear(),true);
  c.status='Ready';f.combatKeywords=[];assert.equal(fear(),true);
  assert.equal(G.onward(v,s()),false);
});
test('God is With Us supports self or a friendly at 6 inches, never above six, and failure ends activation',()=>{
  const {m,s,special,roll,undo,send}=field('b10','b9','a1');
  const use=id=>special('God is With Us!',id);
  const ally=m('b9');ally.x=8+6+ally.r+m('b10').r;
  assert.throws(()=>use('a1'));ally.x+=.001;assert.throws(()=>use('b9'));ally.x-=.001;
  ally.blessing=6;assert.throws(()=>use('b9'));ally.blessing=5;
  use('b9');assert.throws(()=>roll(6,'A'));roll(6);assert.equal(m('b9').blessing,6);
  assert.throws(()=>use('b10'));undo();
  use('b10');send('cancelRoll');use('b10');roll(4);assert.equal(m('b10').blessing,1);
  undo();use('b10');roll(1);assert.equal(s().active,null);assert.equal(m('b10').blessing,0);
});
test('Orthodoxy stands multiple allies at 8 inches, leaves others Down and restores with Undo',()=>{
  const {m,s,special,roll,undo,p}=field('a4','a5','a6','a7','b1');
  for(const v of s().models.slice(1))v.status='Down';
  m('a6').x=8+8+m('a4').r+m('a6').r;m('a7').x=m('a6').x+.001;
  m('b1').x=6;
  special('Enforced Orthodoxy');assert.equal(p().mod,1);roll();
  assert.deepEqual(s().models.map(v=>v.status),['Ready','Ready','Ready','Down','Down']);
  undo();special('Enforced Orthodoxy');roll(1);assert.equal(s().active,null);assert.equal(m('a6').status,'Down');
});
test('Only an in-play Castigator or Methodius Shrine exempts non-Elite Pilgrims, regardless of distance',()=>{
  const {s,m,send,roll,p,advance,undo}=field('a5','b9','a2','a4','a1');
  const c=m('a4');c.x=44;c.status='Down';
  assert.equal(G.directedDash(m('a5'),s()),false);
  c.status='Out';assert.equal(G.directedDash(m('a5'),s()),true);
  assert.equal(G.directedDash(m('a1'),s()),false);assert.equal(G.directedDash(m('a2'),s()),false);
  assert.equal(G.directedDash({...m('a2'),variant:'other'},s()),true);
  send('dash');roll();assert.equal(p().stage,'supportMove');assert.equal(p().routes[0].target,'b9');
  assert.throws(()=>advance({skip:true}));assert.throws(()=>advance({route:9}));
  advance();assert.ok(m('a5').x>8);assert.ok(G.baseRange(m('a5'),m('b9'),s())>1);
  undo();m('b9').status='Out';send('dash');roll();assert.equal(p(),null);assert.ok(m('a5').dashReady);
});
test('Loudspeakers snapshots range, prompts owner, skips individually and charges nearest visible enemy',()=>{
  const {s,m,p,special,roll,advance,undo}=field('a1','a5','b9','b7','a7');
  special('Loudspeakers');assert.equal(p().mod,2);roll();
  assert.equal(p().id,'a1');assert.throws(()=>advance({actor:'B',skip:true}));
  const key=p().key;advance({skip:true});
  assert.equal(p().id,'a5');assert.deepEqual(p().routes.map(r=>r.target),['b9']);
  assert.throws(()=>advance({route:0,key}));advance();assert.equal(p(),null);
  assert.ok(m('a5').spent.includes('Charge'));assert.equal(s().active,'a1');
  assert.ok(G.baseRange(m('a5'),m('b9'),s())<=1);
  undo();assert.equal(m('a5').x,12);special('Loudspeakers');roll(1);
  assert.equal(s().active,null);assert.equal(p(),null);
});
test('Unseen enemy allows normal three-inch advances and terrain checks without spending a friendly activation',()=>{
  const {m,s,special,p,roll,advance}=field('a1','a5','b9');
  s().terrain=[{kind:'wall',x:14,y:1,w:1,h:18,z:6,solid:true,opaque:true},
    {kind:'platform',x:9,y:7,w:3-m('a5').r,h:5,z:3,opaque:true}];
  special('Loudspeakers');roll();assert.ok(p().free);
  advance({x:1,y:8});assert.equal(m('a1').x,5);
  advance({x:10,y:8,risk:true});assert.equal(p().kind,'climb');
  roll(1);assert.equal(s().active,'a1');assert.ok(!m('a5').activated);
});
test('Whip uses a real weapon, optionally reduces injury dice and consumes banked dice on the next morale roll',()=>{
  const {m,s,send,roll,p,undo}=field('a4','a5','a1','b9');
  m('a5').x=10;
  const whip=()=>send('fight',{weapon:0,target:'a5'});
  assert.throws(whip);
  const caster=m('a4'),club=require('../data/weapons.json').find(w=>w.id==='eq_trenchclub');
  caster.profiles[club.id]=club;caster.equipment.push({id:club.id,instanceId:'club'});
  s().whipDice={A:1};whip();roll();assert.ok(p().whip);
  const base=p().mod;send('chooseInjurySpend',{temper:true});assert.equal(p().mod,base-1);
  roll(6);send('closeInjury',{key:s().injuryReview.key});
  assert.equal(m('a5').status,'Out');assert.equal(s().whipDice.A,2);
  send('end');assert.throws(()=>send('morale',{side:'A',actor:'B'}));
  send('morale',{side:'A'});assert.equal(p().mod,3);
  send('cancelRoll');assert.equal(s().whipDice.A,2);
  send('morale',{side:'A'});roll();assert.equal(s().whipDice.A,undefined);
  undo();assert.equal(s().whipDice.A,2);
  m('a1').status='Down';assert.equal(G.morale('A',s()).leader,0);
});

test('Loudspeakers permits either equidistant target and uses the closest visible target at each move',()=>{
  const {m,s,special,roll,p,advance}=field('a1','a5','b9','b11');
  Object.assign(m('b11'),{x:12,y:12});
  special('Loudspeakers');roll();
  assert.deepEqual(p().routes.map(q=>q.target),['b11']);
  advance({skip:true});assert.deepEqual(p().routes.map(q=>q.target),['b9','b11']);
  advance({route:1});assert.ok(m('a5').y>8);
  assert.equal(s().active,'a1');
});
test('Whip cannot reduce injury against enemies and a nonlethal friendly strike banks nothing',()=>{
  const {m,s,send,roll,p}=field('a4','a5','b9');
  const club=require('../data/weapons.json').find(w=>w.id==='eq_trenchclub');
  m('a4').profiles[club.id]=club;
  m('a4').equipment.push({id:club.id,instanceId:'club'});
  m('a5').x=10;m('b9').x=6;
  send('fight',{weapon:0,target:'b9'});roll();
  assert.throws(()=>send('chooseInjurySpend',{temper:true}));
  send('requestUndo',{actor:'shared',confirm:true});
  send('fight',{weapon:0,target:'a5'});roll();
  const base=p().mod;send('chooseInjurySpend');assert.equal(p().mod,base);
  roll(1);assert.equal(G.morale('A',s()).whip,0);
});
test('Standing Leaders never stack, empty Orthodoxy is harmless and friendly Fanfare expires with last bearer',()=>{
  const {s,m,send,special,roll}=field('a4','a1','b9');
  s().models.push({...m('a1'),id:'extra',y:11});
  assert.equal(G.morale('A',s()).leader,1);
  special('Enforced Orthodoxy');roll();assert.equal(s().active,'a4');
  assert.throws(()=>special('Enforced Orthodoxy'));
  send('end');send('status',{id:'a4',status:'Out'});
  assert.equal(G.music(m('a1'),s()),false);
  assert.equal(G.pathExempt(m('a1'),s()),false);
});

test('Turn start compares Ready only with the rounded-up half of each roster',()=>{
  for(const [size,ready,due] of [[9,5,false],[9,4,true],[11,6,false],[11,5,true],[8,4,false],[8,3,true]]){
    const {s,m,p,send}=field('a1','b9');
    s().active=null;
    s().models=Array.from({length:size},(_,i)=>({...m('a1'),id:'a'+(i+1),activated:true,
      status:i<ready?'Ready':i===ready?'Down':'Out'})).concat(m('b9'));
    send('turn');
    assert.equal(!!p(),due);
    if(due){assert.equal(p().rollerSide,'A');assert.ok(p().required);assert.equal(p().mod,1);}
  }
});
test('Both warbands must roll before activation, with a single Undo checkpoint for the turn',()=>{
  const {s,m,p,send,roll,undo}=field('a1','a4','a5','b1','b9','b7');
  s().active=null;s().whipDice={A:2,B:1};
  for(const id of ['a1','b1'])m(id).status='Down';
  for(const id of ['a5','b7'])m(id).status='Out';
  send('turn');const key=p().key;
  assert.equal(p().mod,2);
  assert.throws(()=>send('cancelRoll'));
  assert.throws(()=>send('activate',{id:'a4'}));
  assert.throws(()=>roll(4,'B'));
  roll(1,'A');assert.equal(p().rollerSide,'B');assert.equal(p().mod,1);
  assert.throws(()=>send('resolveRoll',{actor:'B',key}));
  roll(6,'B');assert.equal(p(),null);assert.deepEqual(s().whipDice,{});
  assert.equal(s().turn,2);
  send('turn');assert.equal(p().rollerSide,'A');undo();
  assert.equal(s().turn,2);assert.equal(p(),null);undo();
  assert.equal(s().turn,1);assert.deepEqual(s().whipDice,{A:2,B:1});
});

test('Partial deployment counts only deployed models and fixes that total for the battle',()=>{
  for(const map of [true,'high']){
    const r=fixtureRoom(map),send=c=>R.applyCommand(r,c,()=>4);
    send({type:'deploy',id:'a1',x:3,y:3});
    send({type:'deploy',id:'b1',x:45,y:3});
    send({type:'finishDeployment'});
    send({type:'finishDeployment'});
    assert.deepEqual(r.state.deployedCount,{A:1,B:1});
    if(map==='high'){
      assert.equal(r.state.pending,null);
      send({type:'priority',side:'A',objective:'hill1'});
      assert.equal(r.state.pending,null);
      send({type:'priority',side:'B',objective:'hill2'});
    }
    assert.equal(r.state.pending,null);
    send({type:'turn'});
    assert.equal(r.state.pending,null);
    send({type:'status',id:'b1',status:'Down'});
    send({type:'turn'});
    assert.equal(r.state.pending.rollerSide,'B');
    assert.equal(r.state.pending.required,true);
    assert.deepEqual(r.state.deployedCount,{A:1,B:1});
  }
});
