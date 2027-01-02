'use strict';
const fixtureRoom=require('./terrain-fixture.cjs');
const test=require('node:test');
const assert=require('node:assert/strict');
const R=require('../src/room.cjs');
const G=require('../public/geometry.js');
const hooks=require('../src/effects.cjs').createHooks(require('../data/index.cjs'));

function game(){
  const r=R.newRoom('high');
  R.applyCommand(r,{type:'loadBand',side:'B',presetId:703595});
  const s=r.state;
  s.models=['a2','a1','b1','b2'].map((id,i)=>({...s.reserve.find(u=>u.id===id),x:3+i*5,y:3,z:0}));
  s.reserve=[];s.deploy=null;s.high.locked={A:true,B:true};
  const unit=id=>r.state.models.find(m=>m.id===id);
  const send=(cmd,face=4)=>R.applyCommand(r,{actor:'A',...cmd},()=>face);
  const shoot=()=>send({type:'shoot',id:'a2',target:'b1',override:true});
  const choose=mode=>send({type:'chooseCannonMode',key:r.state.pending.key,itemId:r.state.pending.itemId,mode});
  const roll=face=>send({type:'resolveRoll',key:r.state.pending.key},face);
  function injury(face){
    send({type:'chooseInjurySpend',key:r.state.pending.key});
    const result=roll(face);
    send({type:'closeInjury',key:result.injuryReview.key});
    return result.lastRoll;
  }
  send({type:'activate',id:'a2'});
  return {r,unit,send,shoot,choose,roll,injury};
}

test('Memento Mori preserves raw Out and Fire, only on the first eligible result, before VP',()=>{
  const {r,unit,send,shoot,choose,roll,injury}=game();
  unit('a2').gun.element='Fire';
  const before=structuredClone(r.state.models);
  shoot();choose('bursts');roll(4);
  assert.equal(injury(3).result,'Minor hit');
  assert.equal(unit('b1').effectState,undefined);
  const blood=unit('b1').blood;
  shoot();roll(4);
  const saved=injury(6);
  assert.equal(saved.result,'Out of action');
  assert.match(saved.effect,/No effect.*Memento Mori used/);
  assert.equal(saved.replacement.effect,'mementoMori');
  assert.equal(unit('b1').status,'Ready');
  assert.equal(unit('b1').blood,blood+1);
  assert.equal(unit('a1').effectState,undefined);
  assert.equal(G.vp(r.state,'A'),0);
  shoot();roll(4);
  const killed=injury(6);
  assert.equal(killed.replacement,undefined);
  assert.equal(unit('b1').status,'Out');
  assert.equal(G.vp(r.state,'A'),0); // An ordinary ranged kill does not score a diving deed.
  const restored=send({type:'requestUndo',actor:'shared',confirm:true});
  assert.deepEqual(restored.models,before);
  assert.equal(G.vp(restored,'A'),0);
});

test('Memento is per instance, survives turn expiry and resets on a fresh battle',()=>{
  const {r,unit}=game();
  const replace=m=>hooks.run('preResult',[m],{target:m,result:'Out of action',detail:''}).result;
  const a=unit('a1'),b=unit('b1');
  assert.equal(replace(a),'No effect');
  hooks.reset(r.state,'turn');
  assert.equal(replace(a),'Out of action');
  assert.equal(replace(b),'No effect');
  hooks.reset(r.state,'battle');
  assert.equal(replace(a),'No effect');
  assert.equal(replace(b),'No effect');
});

test('catalog Vanga cannot also gain Tough through draft loading or manual edit',()=>{
  const draft=structuredClone(require('../src/presets.cjs')[0]);
  draft.units[0].tough=true;
  assert.throws(()=>R.applyCommand(fixtureRoom(),{type:'loadBand',side:'A',...draft}),/cannot have Tough/);
  const {unit,send}=game();
  const {id,name,m,range,r}=unit('a1');
  assert.throws(()=>send({type:'edit',id,name,m,range,r,tough:true}),/cannot have Tough/);
});

test('prevented diving kill grants neither the High Ground deed nor VP',()=>{
  const {r,unit,send,roll,injury}=game();
  const a=unit('a2'),v=unit('b1');
  a.dive=true;
  v.x=a.x+a.r+v.r+.3;
  send({type:'fight',id:a.id,target:v.id,weapon:0});
  roll(6);
  assert.equal(r.state.pending.diving,true);
  const saved=injury(6);
  assert.equal(saved.replacement.effect,'mementoMori');
  assert.equal(unit('b1').blood,0);
  assert.equal(G.vp(r.state,'A'),0);
  assert.ok(!r.state.scores.A.deeds.includes(2));
  assert.equal(unit('a2').tough,true);
});

test('final Full Auto miss ends immediately, manual final injury also ends on Reload',()=>{
  for(const miss of [true,false]){
    const {r,unit,send,shoot,choose,roll}=game();
    for(let i=0;i<5;i++){
      shoot();
      if(!i)choose('full-auto');
      roll(miss&&i===4?1:4);
      if(r.state.pending)send({type:'manualInjury',key:r.state.pending.key});
    }
    assert.equal(r.state.active,null);
    assert.equal(unit('a2').cannonVolley,undefined);
    assert.equal(r.state.log.some(x=>x.includes('Full Auto · Reload')),!miss);
  }
});

for(const [mode,count] of [['bursts',3],['full-auto',5]])test(mode+' stages every shot and completes after final injury',()=>{
  const {r,unit,send,shoot,choose,roll,injury}=game();
  const original=structuredClone(unit('a2'));
  for(let i=0;i<count;i++){
    shoot();
    if(!i)choose(mode);
    const p=r.state.pending;
    assert.equal(p.cannon.mode,mode);
    assert.equal(p.risky,count===5);
    assert.equal(p.cannon.shots,count);
    roll(4);
    assert.equal(r.state.active,'a2');
    assert.equal(r.state.pending.kind,'injury');
    assert.equal(r.state.pending.adjust,-3);
    assert.equal(r.state.pending.mod,1);
    const review=injury(1);
    assert.equal(review.cannon.mode,mode);
    if(i<count-1){
      assert.equal(unit('a2').volley.length,i+1);
      assert.equal(G.shots(unit('a2')),count);
    }
  }
  assert.equal(r.state.active,count===5?null:'a2');
  assert.equal(unit('a2').cannonVolley,undefined);
  assert.deepEqual(unit('a2').gun,original.gun);
  assert.throws(shoot);
  send({type:'requestUndo',actor:'shared',confirm:true});
  assert.deepEqual(unit('a2'),original);
});

test('mode requires the owner, matching prompt and equipped item, cancel refunds reserved markers',()=>{
  const {r,unit,send,shoot,choose}=game();
  unit('a2').blood=1;
  const depth=r.history.length;
  shoot();
  const {key,itemId}=r.state.pending;
  const cmd={type:'chooseCannonMode',key,itemId,mode:'full-auto'};
  for(const bad of [{actor:'B'},{key:'old'},{itemId:'wrong'},{mode:'other'}])
    assert.throws(()=>send({...cmd,...bad}));
  assert.throws(()=>send({type:'resolveRoll',key}));
  send({type:'cancelRoll',key});
  assert.equal(r.history.length,depth);
  shoot();
  assert.throws(()=>send(cmd));
  choose('full-auto');
  assert.throws(()=>send(cmd));
  const rollKey=r.state.pending.key;
  assert.equal(r.state.pending.stage,'opponentBlood');
  send({type:'chooseBlood',key:rollKey,actor:'B',blood:1});
  send({type:'cancelRoll',key:rollKey});
  assert.equal(unit('a2').blood,1);
  assert.equal(unit('a2').cannonVolley,undefined);
  assert.deepEqual(unit('a2').spent,[]);
  shoot();
  unit('a2').equipment=[];
  assert.throws(()=>choose('bursts'),/item/);
});

test('Risky failure ends Full Auto without Reload, Bursts misses may continue',()=>{
  for(const mode of ['bursts','full-auto']){
    const {r,unit,shoot,choose,roll}=game();
    shoot();choose(mode);roll(1);
    assert.equal(r.state.active,mode==='bursts'?'a2':null);
    assert.equal(!!unit('a2').volley,mode==='bursts');
    assert.ok(!r.state.log.some(x=>x.includes('Reload')));
  }
});

test('stopping early, including after cancelled follow-up, preserves one Undo and applies Reload only in Full Auto',()=>{
  for(const mode of ['bursts','full-auto']){
    const {r,unit,send,shoot,choose,roll}=game();
    const depth=r.history.length;
    shoot();choose(mode);roll(4);
    send({type:'manualInjury',key:r.state.pending.key});
    if(mode==='full-auto')assert.throws(()=>send({type:'dash',id:'a2'}),/Reload/);
    shoot();
    send({type:'cancelRoll',key:r.state.pending.key});
    assert.equal(unit('a2').volley.length,1);
    assert.throws(()=>send({type:'stopShooting',id:'a2',actor:'B'}));
    send({type:'stopShooting',id:'a2'});
    assert.equal(r.state.active,mode==='bursts'?'a2':null);
    assert.equal(r.history.length,depth+1);
    send({type:'requestUndo',actor:'shared',confirm:true});
    assert.deepEqual(unit('a2').spent,[]);
    assert.equal(unit('a2').cannonVolley,undefined);
  }
});
