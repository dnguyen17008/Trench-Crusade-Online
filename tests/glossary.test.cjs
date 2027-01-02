'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const G=require('../public/geometry'),catalog=require('../data/index.cjs'),rows=require('../data/library.cjs').glossary;
const glossary=G.glossary;
const browserGlossary=records=>{
 const context={};
 vm.runInNewContext(fs.readFileSync(require.resolve('../public/glossary.js'),'utf8')
   .replace('/*GLOSSARY_DATA*/null',()=>JSON.stringify(records)),context);
 return context.RuleGlossary;
};
test('Every scoped keyword, ability, upgrade and weapon trait has a glossary record',()=>{
 for(const def of [...catalog.keywords,...catalog.abilities,...catalog.upgrades])assert.equal(glossary.lookup(def.id)?.id,def.id);
 for(const item of [...catalog.weapons,...catalog.battlekit])
   for(const profile of item.profiles)for(const trait of profile.traits)assert.ok(glossary.lookup(trait),trait);
 for(const row of glossary.entries)for(const id of row.variantIds)assert.ok(catalog.variants.some(v=>v.id===id));
 assert.equal(glossary.entries.length,rows.length);
 assert.equal(glossary.lookup('  tough  '),glossary.lookup('kw_tough'));
 assert.equal(glossary.lookup('ignoreArmour'),glossary.lookup('Ignore Armour'));
 assert.equal(glossary.lookup('unknown-rule'),undefined);
 assert.ok(glossary.search('orthodoxy').some(e=>e.id==='ab_enforcedorthodoxy'));
 assert.ok(glossary.variant('red').some(e=>e.id==='ref_wear_and_tear'));
 assert.ok(!glossary.variant('methodius').some(e=>e.id==='ref_wear_and_tear'));
 assert.deepEqual(glossary.variant(undefined),[]);
 assert.ok(Object.isFrozen(glossary.lookup('TOUGH')));
});
test('Legacy special actions retain their exact configuration and reference the shared glossary',()=>{
 const expected={'Hold Your Fire!':[0,false],'God is With Us!':[0,true],Fortify:[0,true],'Grind To Dust':[0,false],'Trample':[0,false],'Medi-Kit':[0,true],'Puppet Master':[0,true],'Laying On Hands':[0,false],'Enforced Orthodoxy':[1,true],Loudspeakers:[2,true]};
 assert.deepEqual(Object.fromEntries(Object.entries(G.specials).map(([name,s])=>[name,[s.mod,s.risky]])),expected);
 for(const [name,s] of Object.entries(G.specials))assert.equal(s.text,glossary.text(name,!['Enforced Orthodoxy','Loudspeakers'].includes(name)));
 for(const [name,text] of Object.entries(G.traits))assert.equal(text,glossary.text(name,true));
 assert.notEqual(glossary.text('Musical Instrument'),glossary.text('Musical Instrument',true));
});
test('JSON edits change browser descriptions, not executable action settings; invalid records fail fast',()=>{
 const modified=structuredClone(rows);
 modified.find(r=>r.id==='kw_tough').description='New local description.';
 const browser=browserGlossary(modified);
 assert.equal(browser.text('TOUGH'),'New local description.');
 assert.notEqual(glossary.text('TOUGH'),browser.text('TOUGH'));
 assert.throws(()=>browserGlossary([...rows,rows[0]]),/Duplicate glossary ID/);
 assert.throws(()=>browserGlossary([...rows,{...rows[0],id:'ref_duplicate'}]),/Duplicate glossary name/);
 assert.throws(()=>browserGlossary([{...rows[0],description:''}]),/Invalid glossary/);
 assert.throws(()=>browserGlossary([{...rows[0],id:undefined}]),/Invalid glossary/);
});

test('Reviewed summaries carry a PDF page reference; partial variant notes retain their status',()=>{
 for(const row of glossary.entries.filter(x=>x.review==='reviewed'))
   assert.match(row.reviewSource,/Digital Rulebook v1\.1, p/);
 const fireteam=glossary.lookup('Fireteam');
 assert.equal(fireteam.review,'project-approved');
 assert.match(fireteam.reviewNote,/project ruling/);
 assert.equal(glossary.lookup('Full Auto').review,'project-approved');
 const heavy=glossary.lookup('Heavy');
 assert.match(heavy.description,/Charge or Retreat/);
 assert.equal(G.traits.Heavy,'Move or Dash prevents firing this weapon. Firing prevents Move and Dash until activation ends.');
 assert.throws(()=>browserGlossary([{...rows[0],review:'reviewed',reviewSource:undefined}]),/Invalid glossary/);
});

test('project rulings preserve deferred mines and single equipment grants',()=>{
 const byReview=status=>require('../data/glossary.json').filter(x=>x.review===status);
 assert.equal(byReview('reviewed').length,55);
 assert.equal(byReview('project-approved').length,59);
 assert.deepEqual(byReview('legacy-unverified').map(x=>x.id),['ab_demineengineer','ab_setmineengineer']);
 assert.equal(glossary.lookup('kw_limitedpotential').review,'project-planned');
 for(const [kit,ids] of Object.entries({eq_atonementbell:['ab_channelledsorrow'],eq_sniperrifle:['ab_bullseye'],eq_machinearmour:['ab_steadfast','ab_bulky']})){
   const item=[...catalog.weapons,...catalog.battlekit].find(x=>x.id===kit);
   assert.deepEqual(item.abilities,ids);
   for(const id of [kit,...ids])assert.equal(glossary.lookup(id).review,'project-approved');
 }
 assert.notEqual(glossary.lookup('ab_fourpaws'),glossary.lookup('ab_agile'));
 for(const [kit,ability] of Object.entries({holydieselengine:'advanceddesign',sacredgeometry:'divineaccuracy',pistonlegs:'grindtodust',engineerbodyarmour:'ballisticboxarmour'})){
   const item=catalog.battlekit.find(x=>x.id==='eq_'+kit);
   assert.deepEqual(item.abilities,['ab_'+ability]);
   assert.equal(item.effects?.length||0,0);
 }
 const armour=catalog.battlekit.find(x=>x.id==='eq_engineerbodyarmour');
 assert.equal(armour.armour,-2);
 assert.deepEqual(armour.keywords,['kw_negate_kw_shrapnel','ref_innate']);
});
