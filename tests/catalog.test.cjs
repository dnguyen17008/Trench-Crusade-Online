'use strict';
const fixtureRoom=require('./terrain-fixture.cjs');

const test=require('node:test');
const assert=require('node:assert/strict');
const catalog=require('../data/index.cjs');
const {loadCatalog,createRoster,VERSION}=require('../data/catalog.cjs');
const {resolveRoster}=require('../data/resolve.cjs');
const R=require('../src/room.cjs');

test('default reserves match explicit presets on both maps, without retired Tanz units',()=>{
  for(const scenario of ['relic','high']){
    const room=R.newRoom(scenario);
    const defaults=structuredClone(room.state.reserve);
    assert.equal(defaults.length,20);
    for(const [side,presetId] of [['A','703595'],['B','709601']]){
      const s=R.applyCommand(room,{type:'loadBand',side,actor:side,presetId});
      assert.deepEqual(s.reserve.filter(u=>u.side===side),defaults.filter(u=>u.side===side));
    }
    assert.deepEqual(defaults.slice(0,7).map(m=>m.name),['Vanga','Gipsy Danger','Cherno Alpha',
      require('../data/bands.json').find(m=>m.role==='Castigator').name,'Trưng Trắc','Trưng Nhị','Bà Triệu']);
  }
});

for(const side of ['A','B'])for(const cap of [700,1000])for(const [presetId,total,count] of [[709601,999,11],[703595,999,9],[707674,968,11]]){
  test('resolve '+presetId+' on '+side+' under '+cap+'D',()=>{
    const room=R.newRoom('high'),send=c=>R.applyCommand(room,c);
    send({type:'limit',actor:'A',cap});
    const load={type:'loadBand',side,actor:side,presetId};
    assert.throws(()=>send({...load,actor:side==='A'?'B':'A'}),/Waiting/);
    const s=send(load),units=s.reserve.filter(u=>u.side===side);
    assert.equal(units.length,count);
    assert.equal(units.reduce((v,u)=>v+u.cost,0),total);
    assert.ok(units.every(u=>u.dashBonus===0));
    assert.equal(s.cap,cap);
    const items=units.flatMap(u=>u.equipment);
    assert.equal(new Set(items.map(e=>e.instanceId)).size,items.length);
    if(presetId===703595){
      assert.deepEqual(units.map(u=>u.armour),[3,3,3,2,2,2,2,0,0]);
      assert.deepEqual(units.map(u=>Math.round(u.r*50.8)),[32,60,60,32,25,25,25,25,25]);
      assert.deepEqual(units.map(u=>Math.round(u.bodyHeight*25.4)),[40,100,100,40,36,36,36,36,36]);
      assert.equal(units[1].ranged,1);
      assert.equal(units[2].ranged,0);
      assert.equal(units[1].gun.shots,3);
      assert.deepEqual(units[0].blades.map(w=>w.name),['Bayonet','Polearm']);
    }else if(presetId===709601){
      const [,communicant,sniper,first,second,,,hound]=units;
      for(const m of [communicant,hound]){
        assert.equal(Math.round(m.r*50.8),40);
        assert.equal(Math.round(m.bodyHeight*25.4),50);
        assert.equal(m.blades[0].bonus,0);
      }
      assert.equal(communicant.tough,true);
      assert.deepEqual([sniper.gun.range,sniper.gun.shots],[48,1]);
      assert.deepEqual([first.armour,second.armour],[3,3]);
      assert.notEqual(first.equipment,second.equipment);
      assert.ok(!hound.abilities.includes('Agile'));
      assert.equal(units[0].kit.filter(k=>k==='Automatic Pistol').length,2);
    }else{
      assert.deepEqual(units[0].upgrades,['up_gunsblazing']);
      assert.equal(units[0].kit.filter(k=>k==='Automatic Pistol').length,2);
      assert.deepEqual(units[5].blades.map(w=>w.name),['Trench Club','Trench Club']);
      assert.equal(Math.round(units[2].bodyHeight*25.4),50);
      assert.notEqual(units[1].gun,units[3].gun);
      assert.notEqual(units[1].equipment,units[3].equipment);
    }
    // Place all affordable units on a clear strip. The other seat finishes early.
    const other=side==='A'?'B':'A';
    const placeOther=()=>send({type:'deploy',actor:other,id:other.toLowerCase()+'1',x:side==='A'?45:3,y:2});
    if(side==='B')placeOther();
    for(const [i,u] of units.entries()){
      if(room.state.deploy!==side)break;
      const cmd={type:'deploy',actor:side,id:u.id,x:side==='A'?3:45,y:2+i*3};
      const spent=room.state.models.filter(m=>m.side===side).reduce((n,m)=>n+m.cost,0);
      if(spent+u.cost>cap){assert.throws(()=>send(cmd),/limit/);continue;}
      send(cmd);
      if(i===0&&side==='A')placeOther();
      if(room.state.deploy===other)send({type:'finishDeployment',actor:other});
    }
    const spent=room.state.models.filter(m=>m.side===side).reduce((n,m)=>n+m.cost,0);
    assert.equal(room.state.deploy,null);
    assert.ok(cap===1000?spent===total:spent<=700&&spent>500);
  });
}

test('preset resolution rejects bad keys and never replaces a renamed or edited v1 draft',()=>{
  for(const presetId of ['missing','md_yeoman',['703595']])assert.throws(()=>resolveRoster({presetId}),/preset/);
  const draft=resolveRoster({presetId:'707674'});
  assert.equal(resolveRoster({presetId:703595}).name,'Pacific Rim');
  assert.equal(resolveRoster({presetId:'tanz'}).name,'Pacific Rim');
  draft.name='Tanz';
  draft.units[0].gear=[];
  const s=R.applyCommand(fixtureRoom(),{type:'loadBand',side:'A',...draft});
  assert.equal(s.names.A,'Tanz');
  assert.equal(s.reserve.find(m=>m.id==='a1').equipment,undefined);
  assert.equal(s.reserve.find(m=>m.id==='a1').name,'The Good');
  assert.equal(resolveRoster({presetId:707674}).units[0].gear.length,3);
});

test('mounted bayonet requires the scoped SMG and invalid edits leave the reserve intact',()=>{
  const room=R.newRoom('high');
  const before=structuredClone(room.state);
  const draft=resolveRoster({presetId:'tanz'});
  const copy=resolveRoster(draft);
  copy.units[0].gun.name='Rifle';
  assert.equal(draft.units[0].gun.name,'Submachine Gun');
  assert.throws(()=>R.applyCommand(room,{type:'loadBand',side:'A',...copy}),/two hands/);
  assert.deepEqual(room.state,before);
  const both=R.applyCommand(room,{type:'loadBand',side:'B',...draft});
  const [a,b]=both.reserve.filter(m=>m.catalogUnit===draft.units[0].catalogUnit);
  assert.notEqual(a.equipment[0].instanceId,b.equipment[0].instanceId);
  assert.notEqual(a.gun,b.gun);
  const restored=R.applyCommand(room,{type:'requestUndo',confirm:true});
  assert.deepEqual(restored.reserve,before.reserve);
  assert.ok(restored.rev>both.rev);
});

test('catalog v1 covers current rosters and both compatibility presets',()=>{
  const c=loadCatalog(require('../data/library.cjs').assemble([]).catalog);
  assert.equal(c.version,VERSION);
  assert.deepEqual([c.models.length,c.weapons.length+c.battlekit.length,c.abilities.length,c.keywords.length,c.upgrades.length],
    [14,41,52,15,3]);
  assert.deepEqual(c.abilities.filter(a=>a.status==='excluded').map(a=>a.id),['ab_demineengineer','ab_setmineengineer']);
  assert.equal(c.abilities.find(a=>a.id==='ab_trenchmole').status,'optional');
  for(const [external,count,cost] of [['709601',11,999],['707674',11,968],['703595',9,999],['pacific7',7,997]]){
    const id=c.external.find(m=>m.external===external).id;
    const {units}=createRoster(c,id);
    assert.equal(units.length,count);
    assert.equal(units.reduce((sum,u)=>sum+u.ducats,0),cost);
    assert.equal(units.reduce((sum,u)=>sum+u.glory,0),0);
    const items=units.flatMap(u=>u.equipment);
    assert.equal(new Set(items.map(e=>e.instanceId)).size,items.length);
  }
  const tanz=createRoster(c,'tanz');
  const shrine=tanz.units.find(u=>u.name==='Gipsy Danger');
  assert.equal(shrine.overrides.ranged,1);
  assert.equal(c.models.find(t=>t.id===shrine.template).ranged,0);
  assert.ok(shrine.equipment.some(i=>i.id==='eq_holydieselengine'));
  const heavy=c.models.find(t=>t.id==='md_mechanisedheavyinfantry');
  assert.deepEqual([heavy.baseMm,heavy.heightMm],[40,50]);
  const cannon=c.weapons.find(w=>w.id==='eq_autocannon');
  assert.deepEqual(cannon.profiles.map(p=>[p.id,p.shots,p.rangeIn]),[['bursts',3,48],['full-auto',5,48]]);
});

test('public fixtures and builder choices reach every base definition',()=>{
  const c=loadCatalog(require('../data/library.cjs').assemble([]).catalog);
  const units=c.presets.flatMap(p=>p.units);
  const items=[...c.weapons,...c.battlekit];
  function covers(rows,ids){
    assert.deepEqual(new Set(ids),new Set(rows.map(x=>x.id)));
  }
  covers(c.models,units.map(u=>u.template));
  covers(items,[...units.flatMap(u=>u.equipment.map(i=>i.id)),'eq_machinegun','eq_pistolrevolver','eq_molotovcocktail']);
  covers(c.upgrades,units.flatMap(u=>u.upgrades));
  covers(c.abilities,[...c.variants,...c.models,...items].flatMap(x=>x.abilities));
  covers(c.keywords,[...c.models,...items].flatMap(x=>x.keywords));
});

test('loading is pure, definitions are deeply frozen and roster copies are isolated',()=>{
  const input=structuredClone(catalog);
  const c=loadCatalog(input);
  assert.deepEqual(input,catalog);
  input.weapons[0].profiles[0].shots=9;
  assert.equal(c.weapons[0].profiles[0].shots,2);
  assert.throws(()=>c.weapons[0].profiles[0].traits.push('heavy'),TypeError);
  assert.throws(()=>{c.presets[0].units[0].overrides.armour=0;},TypeError);
  const a=createRoster(c,'blood'), b=createRoster(c,'blood');
  const [first,second]=a.units[0].equipment;
  assert.equal(first.id,'eq_automaticpistol');
  assert.equal(second.id,first.id);
  assert.notEqual(first.instanceId,second.instanceId);
  first.id='changed';
  assert.equal(second.id,'eq_automaticpistol');
  const engineers=a.units.filter(u=>u.template==='md_combatengineer');
  engineers[0].overrides.armour=0;
  assert.equal(engineers[1].overrides.armour,-2);
  a.units[0].upgrades.pop();
  assert.deepEqual(b.units[0].upgrades,['up_gunsblazing']);
  assert.deepEqual(b,createRoster(c,'blood'));
  assert.throws(()=>createRoster(c,'missing'),/unknown ID/);
});

const invalid=[
  ['version',c=>c.version=2,/unsupported catalog version/],
  ['missing module',c=>delete c.models,/models/],
  ['duplicate definition',c=>c.weapons.push(c.weapons[0]),/duplicate ID/],
  ['duplicate mapping',c=>c.external.push(c.external[0]),/duplicate ID/],
  ['missing mapping',c=>c.external.pop(),/missing external/],
  ['dangling mapping',c=>c.external[0].id='missing',/unknown/],
  ['effect',c=>c.abilities[0].effects=['script'],/unsupported effect ID script/],
  ['trait',c=>c.weapons[0].profiles[0].traits.push('script'),/unknown or duplicate trait/],
  ['duplicate mode',c=>c.weapons[0].profiles[1].id='shoot',/duplicate ID/],
  ['profile range',c=>c.weapons[0].profiles[0].rangeIn=-1,/rangeIn/],
  ['size',c=>c.models[0].baseMm=1.5,/baseMm/],
  ['unknown source',c=>c.models[0].source='missing',/unknown source/],
  ['wrong reference kind',c=>c.variants[0].faction=c.models[0].id,/unknown factions/],
  ['unknown keyword',c=>c.models[0].keywords.push('missing'),/unknown keywords/],
  ['unknown ability',c=>c.battlekit[0].abilities.push('missing'),/unknown abilities/],
  ['wrong variant',c=>c.presets[0].variant='methodius',/variant mismatch/],
  ['duplicate unit',c=>c.presets[0].units.push(c.presets[0].units[0]),/duplicate ID/],
  ['missing gear',c=>c.presets[0].units[0].equipment[0].id='missing',/unknown weapons/],
  ['quantity',c=>c.presets[0].units[0].equipment[0].quantity=0,/quantity/],
  ['unknown upgrade',c=>c.presets[0].units[0].upgrades=['missing'],/unknown upgrades/],
  ['battle state',c=>c.presets[0].units[0].overrides.blood=2,/blood: unsupported/]
];
for(const [name,mutate,error] of invalid) test('catalog rejects '+name,()=>{
  const copy=structuredClone(catalog);
  mutate(copy);
  assert.throws(()=>loadCatalog(copy),error);
});

test('every weapon mode and manual armoury weapon has a positive inch range',()=>{
  const b=require('../public/builder.js')(catalog);
  for(const item of b.items.filter(x=>['ranged','melee','grenade'].includes(x.category))){
    for(const p of item.manual?[item]:item.profiles)assert.ok(Number.isFinite(p.rangeIn)&&p.rangeIn>0,item.id);
  }
  assert.equal(b.defs.get('eq_gascenser').areaOnly,true);
});
