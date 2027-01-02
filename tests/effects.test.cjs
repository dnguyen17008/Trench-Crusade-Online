'use strict';
const fixtureRoom=require('./terrain-fixture.cjs');
const test=require('node:test');
const assert=require('node:assert/strict');
const R=require('../src/room.cjs');
const catalog=require('../data/index.cjs');
const {loadCatalog}=require('../data/catalog.cjs');
const {createHooks,memory}=require('../src/effects.cjs');
const hooks=createHooks(catalog);

function fixture(){
  const r=fixtureRoom();
  const {reserve}=R.applyCommand(r,{type:'loadBand',side:'A',presetId:707674});
  const state=r.state;
  state.models=reserve.filter(m=>['a1','a2','b1'].includes(m.id));
  state.reserve=[];state.deploy=null;
  return state;
}

test('only validated executable IDs can be bound and only to approved sources',()=>{
  for(const [group,effects,error] of [['keywords',['tough','tough'],/duplicate/],
    ['keywords',['memento'],/unsupported/],['weapons',['tough'],/invalid source/],
    ['models',['unknown'],/unsupported/],['variants','unknown',/array/],
    ['upgrades',['constructor'],/unsupported/],['battlekit',['unknown'],/unsupported/]]){
    const c=structuredClone(catalog);
    (group==='keywords'?c.keywords.find(k=>k.id==='kw_tough'):c[group][0]).effects=effects;
    assert.throws(()=>loadCatalog(c),error);
  }
  const r=fixtureRoom();
  const before=structuredClone(r.state);
  const draft=structuredClone(require('../src/presets.cjs')[0]);
  draft.units[0].gun.effects=['tough'];
  assert.throws(()=>R.applyCommand(r,{...draft,type:'loadBand',side:'A'}),/server controlled/);
  assert.deepEqual(r.state,before);
  assert.equal(r.history.length,0);
});

test('isolated hook fixtures order all source kinds, retain item identity and separate injury totals',()=>{
  // Test-only definitions never enter the live registry.
  const c=structuredClone(catalog),state=fixture(),actor=state.models.find(m=>m.id==='a1');
  for(const row of [c.variants[0],c.models[0],c.weapons[0],c.upgrades[0]])row.effects=['probe'];
  const add=(ctx,owner,source,modify)=>modify('mod',1);
  const h=createHooks(c,{
    probe:{priority:20,preSuccess:add,preInjury(ctx,owner,source,modify){modify('adjust',-1);}},
    tough:{priority:10,preSuccess:add}
  });
  const pending={mod:-1};
  h.run('preSuccess',[actor,actor],{pending});
  assert.equal(pending.mod,5);
  assert.deepEqual(pending.modifiers.map(m=>m.source.kind),
    ['keyword','variant','model','equipment','equipment','upgrade']);
  const items=pending.modifiers.slice(3,5).map(x=>x.source);
  assert.notEqual(items[0].key,items[1].key);
  memory(actor,items[0],'activation').count=1;
  assert.equal(memory(actor,items[1],'activation').count,undefined);
  const injury={mod:1,adjust:0};
  h.run('preInjury',[actor],{pending:injury});
  assert.deepEqual([injury.mod,injury.adjust],[1,-5]);
  assert.deepEqual(JSON.parse(JSON.stringify(state)),state);
  assert.throws(()=>h.run('unknown',[],{}),/phase/);
});

test('activation, joint and turn expiry leave independent battle state until battle reset',()=>{
  const r=R.newRoom(),state=r.state;
  const [a,b]=state.models;
  a.tough=b.tough=true;
  const [source]=hooks.sources(a);
  R.applyCommand(r,{type:'activate',id:a.id});
  const active=r.state.models[0];
  for(const scope of ['activation','turn','battle'])memory(active,source,scope).count=1;
  assert.throws(()=>hooks.joint(r.state,[a.id,a.id]),/members/);
  assert.throws(()=>hooks.joint(r.state,[a.id,'b1']),/members/);
  hooks.joint(r.state,[a.id,b.id]);
  assert.throws(()=>hooks.joint(r.state,[a.id,b.id]),/Stale/);
  r.state.jointActivation.hits[a.id]=['b1'];
  const ended=R.applyCommand(r,{type:'end',id:a.id});
  assert.equal(ended.jointActivation,undefined);
  assert.deepEqual(Object.keys(ended.models[0].effectState),['turn','battle']);
  const next=R.applyCommand(r,{type:'turn'});
  assert.deepEqual(Object.keys(next.models[0].effectState),['battle']);
  assert.equal(next.models[1].effectState,undefined);
  hooks.reset(next,'battle');
  assert.equal(next.models[0].effectState,undefined);
});

test('deployment choices bind owner, source, option and pending key in order',()=>{
  const state=fixture();
  const h=createHooks(catalog,{ballisticBox:{priority:40},tough:{priority:1,
    postDeployment(ctx,owner,source){ctx.offer(source,['skip','use']);},
    choose(ctx,owner,source){memory(owner,source,'battle').choice=ctx.choice;}
  }});
  state.models.forEach(m=>m.tough=true);
  h.deployment(state);
  const p=state.pending,cmd={type:'chooseEffect',actor:p.rollerSide,key:p.key,choice:'skip'};
  for(const bad of [{choice:'other'},{key:'old'},{actor:p.rollerSide==='A'?'B':'A'}])
    assert.throws(()=>h.choose(state,{...cmd,...bad}));
  state.models[0].tough=false;
  assert.throws(()=>h.choose(state,cmd),/Stale/);
  state.models[0].tough=true;
  state.rev++;
  h.choose(state,cmd);
  assert.equal(state.models[0].effectState.battle[p.source.key].choice,'skip');
  assert.notEqual(state.pending.key,p.key);
  assert.throws(()=>h.choose(state,cmd),/stale/);
});

test('Tough replacement preserves raw injury, elemental aftermath, scoring and grouped Undo',()=>{
  const r=R.newRoom('high'),s=r.state;
  s.deploy=null;s.high.locked={A:true,B:true};
  s.models=['a2','b1'].map((id,i)=>({...s.reserve.find(m=>m.id===id),x:4+i*5,y:3,z:0}));
  s.reserve=[];s.active='b1';
  const [v,m]=s.models;
  m.gun.element='Fire';
  v.armour=0;
  const send=(c,face=6)=>R.applyCommand(r,c,()=>face);
  send({type:'shoot',id:m.id,target:v.id,override:true,actor:'B'},4);
  send({type:'resolveRoll',key:r.state.pending.key,actor:'B'},4);
  const key=r.state.pending.key;
  assert.throws(()=>send({type:'chooseInjurySpend',key,actor:'A'}),/Waiting/);
  send({type:'chooseInjurySpend',key,actor:'B'});
  const hit=send({type:'resolveRoll',key,actor:'B'});
  const victim=hit.models[0],source=hit.lastRoll.replacement;
  assert.equal(hit.lastRoll.result,'Out of action');
  assert.deepEqual([victim.status,victim.blood,victim.toughUsed],['Down',2,true]);
  assert.equal(source.owner,v.id);
  assert.equal(victim.effectState.battle[source.key].used,true);
  assert.deepEqual(hit.scores,s.scores);
  assert.ok(!hit.high.finished);
  send({type:'closeInjury',actor:'B',key});
  const restored=send({type:'requestUndo',confirm:true});
  assert.deepEqual(restored.models,s.models);
  assert.equal(restored.pending,null);
  assert.ok(restored.rev>hit.rev);
});

test('stale source snapshots and client-supplied executable choices cannot commit dice',()=>{
  const r=R.newRoom();
  const send=c=>R.applyCommand(r,c,()=>4);
  r.state.models[0].tough=true;
  send({type:'activate',id:'a1'});
  assert.throws(()=>send({type:'dash',id:'a1',actionMode:'full-auto'}),/mode/);
  const {pending}=send({type:'dash',id:'a1'});
  const roll={type:'resolveRoll',key:pending.key};
  assert.throws(()=>send({...roll,effectId:'tough'}),/server controlled/);
  r.state.models[0].tough=false;
  assert.throws(()=>send(roll),/Stale effect/);
  assert.equal(r.state.lastRoll,null);
});

test('legacy manual Tough corrections clear consumption without altering another model',()=>{
  const r=R.newRoom();
  const edit=(tough,toughUsed)=>{
    const {id,name,m,range,r:radius}=r.state.models[0];
    return R.applyCommand(r,{type:'edit',id,name,m,range,r:radius,tough,toughUsed}).models[0];
  };
  const used=edit(false,true);
  const [source]=hooks.sources(used);
  assert.equal(used.effectState.battle[source.key].used,true);
  edit(false,false);
  const ready=edit(true,false);
  const result=hooks.run('preResult',[ready],{target:ready,result:'Out of action'});
  assert.equal(result.result,'Down');
  assert.equal(r.state.models[1].effectState,undefined);
  hooks.reset(r.state,'battle');
  assert.equal(ready.tough,true);
  assert.equal(ready.toughUsed,false);
  assert.equal(ready.effectState,undefined);
});

test('availability, mode and resolution hooks use the actor and target once each',()=>{
  const [actor,target]=R.newRoom().state.models;
  actor.tough=target.tough=true;
  const order=[];
  const h=createHooks(catalog,{tough:{
    priority:1,
    availability(ctx,m){if(m===ctx.actor)ctx.allowed=false;},
    mode(ctx,m){ctx.modes.push(m.id);},
    postResolution(ctx,m){order.push(m.id);}
  }});
  const ctx={actor,target,allowed:true,modes:[]};
  h.run('availability',[actor,target],ctx);
  assert.equal(ctx.allowed,false);
  h.run('mode',[actor],ctx);
  assert.deepEqual(ctx.modes,[actor.id]);
  h.run('postResolution',[actor,target,actor],ctx);
  assert.deepEqual(order,[actor.id,target.id]);
});

