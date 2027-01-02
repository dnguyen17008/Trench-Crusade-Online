'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {assemble,readPacks,armouries}=require('../data/library.cjs');
const {loadCatalog}=require('../data/catalog.cjs');
const check=require('../data/check.cjs'),catalog=require('../data/index.cjs'),glossary=require('../public/glossary.js');
const packs=readPacks(path.join(__dirname,'../examples/library'));

test('Live library resolves prices, variants, glossary and offer keys',()=>{
  check(catalog,armouries,glossary);
  for(const [edit,reason] of [
    [b=>delete b.recruitment.md_lieutenant,/recruitment/],
    [b=>b.offers.push(b.offers[0]),/duplicate/],
    [b=>b.offers[0].range=10,/rangeIn/],
    [b=>b.offers[0].variant='missing',/variant/]
  ]){
    const b=structuredClone(armouries);edit(b);
    assert.throws(()=>check(catalog,b,glossary),reason);
  }
});
test('Packs cannot overwrite prices, IDs or use unknown sections',()=>{
  assert.throws(()=>assemble([...packs,...packs]),/duplicate price/);
  assert.throws(()=>assemble([['oops.json',{guns:[]}]]),/oops.json/);
  const input=assemble(packs).catalog;
  input.models.push(input.models.at(-1));
  assert.throws(()=>loadCatalog(input),/duplicate/);
});
test('Fresh process loads a new faction, keyword, price and rifle without any preset',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'library-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  for(const name of ['src','public','data'])fs.cpSync(path.join(__dirname,'..',name),path.join(dir,name),
    {recursive:true,filter:file=>!['packs','catalog-review','assets'].includes(path.basename(file))});
  fs.cpSync(path.join(__dirname,'../examples/library'),path.join(dir,'data/packs'),{recursive:true});
  require('node:child_process').execFileSync(process.execPath,['-e',`
    const assert=require('node:assert/strict'),R=require('./src/room.cjs');
    const c=require('./data/index.cjs'),g=require('./public/glossary.js');
    require('./data/check.cjs')(c,require('./data/library.cjs').armouries,g);
    assert.equal(g.lookup('kw_demo_scout').name,'DEMO SCOUT');
    const builder={name:'Test',version:2,variant:'demo_patrol',faction:'demo_union',
      units:[{name:'Ranger',template:'md_demo_ranger',equipment:[{id:'eq_boltactionrifle',quantity:1}],upgrades:[]}]};
    const r=R.newRoom('high');
    R.applyCommand(r,{type:'loadBand',side:'A',builder});
    R.applyCommand(r,{type:'deploy',id:'a1',x:3,y:6});
    const m=r.state.models[0];
    assert.deepEqual([m.modelId,m.gun.range,m.cost],['md_demo_ranger',24,55]);
  `],{cwd:dir});
});
test('Artwork requires a known ID and a PNG signature',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'art-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const art=require('../data/art.cjs'),dir=path.join(root,'miniatures');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir,'md_demo.png'),'bad');
  assert.throws(()=>art([],root),/Unexpected/);
  assert.throws(()=>art([{id:'md_demo'}],root),/PNG/);
});
