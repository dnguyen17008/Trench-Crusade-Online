'use strict';

// Development only: create review files from a LOCAL, authorized structured dataset.
// Never write into the live catalog or dispatch rules from this data.
const fs = require('node:fs');
const path = require('node:path');
const {isDeepStrictEqual} = require('node:util');

const FILES = ['models','equipment','factions','variants','addons','upgrades'];
const ID = /^[a-z0-9][a-z0-9_-]{0,127}$/;
const id = value => typeof value === 'string' && ID.test(value) ? value : undefined;
const label = value => typeof value === 'string' && value.trim() && value.length <= 128 &&
  !/[\x00-\x1f\x7f]/.test(value) ? value.trim() : undefined;
const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max ? v : undefined;
const plain = x => x && Object.getPrototypeOf(x) === Object.prototype;
const list = x => Array.isArray(x) ? x : [];
const own = (o,k) => Object.hasOwn(o,k);
const sorted = a => [...new Set(a)].sort();
const nonempty = a => Array.isArray(a) && a.length > 0;

// These are identity aliases only, not evidence of current variant eligibility.
const ALIASES = {
  factions: {fc_newantioch:'antioch',fc_trenchpilgrim:'pilgrims'},
  variants: {fv_theredbrigade:'red',fv_warpilgramigeofstmethodius:'methodius'}
};
const TRAITS = new Map([
  ['assault','assault'], ['shrapnel','shrapnel'], ['fire','fire'], ['heavy','heavy'],
  ['critical','critical'], ['cumbersome','cumbersome'], ['risky','risky'],
  ['consumable','consumable'], ['pistol','pistol'], ['scatter','scatter'],
  ['shotgun','shotgun'], ['ignore armour','ignoreArmour'], ['ignore cover','ignoreCover'],
  ['ignore long range penalty','ignoreLongRange'], ['flamethrower','flamethrower'],
  ['innate','innate'], ['reload','reload'], ['deadly','deadly'], ['unwieldy','unwieldy']
]);

function readDataset(dir) {
  // Accept a checkout root or its player JSON directory.
  const nested = path.join(dir,'data','data','player');
  const base = fs.existsSync(nested) ? nested : dir;
  return Object.fromEntries(FILES.map(group => {
    const file = path.join(base,group+'.json');
    if (fs.statSync(file).size > 10 * 1024 * 1024) throw Error(group+': file too large');
    const data = JSON.parse(fs.readFileSync(file,'utf8'));
    if (!Array.isArray(data) || data.length > 10000) throw Error(group+': expected bounded array');
    return [group,data];
  }));
}

function reviewDataset(input, catalog, armouries) {
  const byGroup = Object.fromEntries(
    ['models','weapons','battlekit','factions','variants','abilities','keywords','upgrades']
      .map(g => [g,new Map(catalog[g].map(x=>[x.id,x]))]));
  const external = new Map(catalog.external.map(x=>[x.external,x.id]));
  const rows = Object.fromEntries(FILES.map(g=>[g,[]]));
  const offers = [], recruitment = [], issues = [];

  function resolve(group, externalId) {
    const aliases=ALIASES[group];
    const candidate = aliases&&own(aliases,externalId) ? aliases[externalId] : external.get(externalId) ?? externalId;
    const pool = group==='equipment' ? ['weapons','battlekit'] :
      [group==='addons' ? 'abilities' : group];
    for (const g of pool) if (byGroup[g]?.has(candidate)) return {group:g,id:candidate,row:byGroup[g].get(candidate)};
    return undefined;
  }
  function identity(group, raw, index) {
    const key = plain(raw) && id(raw.id);
    if (!key) { issues.push({group,index,code:'invalid-id'}); return undefined; }
    const existing = resolve(group,key);
    const definition = {id:existing?.id??key};
    const name = label(raw.name);
    if (name) definition.name=name;
    const item = {externalId:key,definition,matched:existing?.id??null,
      status:'review-required',issues:['verify-current-source-and-permission'],differences:[]};
    if (!name) item.issues.push('missing-name');
    return {item,existing};
  }
  function compare(item, existing, fields, current=existing?.row) {
    if (!existing || !current) return;
    for (const field of fields) {
      if (!own(item.definition,field) || !own(current,field)) continue;
      if (!isDeepStrictEqual(item.definition[field],current[field]))
        item.differences.push({field,candidate:item.definition[field],current:current[field]});
    }
  }
  function addNumber(item, source, field, min, max) {
    const val=Array.isArray(source) && source.length===1 ? int(source[0],min,max) : undefined;
    if (val===undefined) item.issues.push('unresolved-'+field);
    else item.definition[field]=val;
  }
  function refId(x) { return plain(x) ? id(x.id) : id(x); }
  function collectLinks(item, raw) {
    // Only extract typed identifiers; never copy the prose inside descriptions.
    const abilityRefs=[], keywordRefs=[];
    for(const x of list(raw.abilities)){
      if (plain(x) && list(x.tags).some(t=>plain(t)&&t.tag_name==='desc_type'&&t.val==='addon') && id(x.content)) {
        const hit=resolve('addons',x.content); abilityRefs.push(hit?.id??x.content);
        if(!hit) item.issues.push('unmapped-ability');
      } else item.issues.push('unresolved-ability-entry');
    }
    for(const t of list(raw.tags)){
      const k=plain(t)&&id(t.val);
      if(k){
        const hit=resolve('keywords',k);
        keywordRefs.push(hit?.id??k);
        if(!hit) item.issues.push('unmapped-keyword');
      }else item.issues.push('unresolved-keyword-tag');
    }
    item.links={abilityRefs:sorted(abilityRefs),keywordRefs:sorted(keywordRefs)};
    // Not executable fields: verify each link and distinguish optional vs innate.
  }
  function model(item, raw, existing) {
    for(const [from,to,min,max] of [['movement','moveIn',1,24],['base','baseMm',1,200],
      ['ranged','ranged',-6,6],['melee','melee',-6,6]]) addNumber(item,raw[from],to,min,max);
    item.issues.push('heightMm-needs-measurement','variant-membership-needs-verification');
    const factionId=id(raw.faction_id), variantId=id(raw.variant_id);
    item.membership={factionExternal:factionId??null,variantExternal:variantId??null};
    if(variantId && variantId!=='fv_basic'){
      const v=resolve('variants',variantId);
      if(v) item.definition.variant=v.id;
      else item.issues.push('unmapped-variant');
    }
    // Default variants are faction-scoped; never infer Red or Methodius from model ID.
    if(existing && (!item.definition.variant || item.definition.variant!==existing.row.variant))
      item.issues.push('variant-context-conflict-or-unknown');
    const baseArmour=Array.isArray(raw.armour)&&raw.armour.length===1 ? int(raw.armour[0],-3,0):undefined;
    if(baseArmour!==undefined) item.baseArmourReference=baseArmour;
    else item.issues.push('unresolved-base-armour');
    collectLinks(item,raw);
    compare(item,existing,['baseMm','moveIn','ranged','melee','variant']);
  }
  function equipment(item, raw, existing) {
    const d=item.definition;
    const tags=list(raw.tags).filter(plain).map(t=>typeof t.tag_name==='string'?t.tag_name.trim().toLowerCase():'');
    const category=raw.equip_type==='Grenade'||tags.includes('grenade')?'grenade':
      tags.includes('headgear')?'headgear':raw.category;
    if(['ranged','melee','grenade','armour','headgear','equipment','shield','special'].includes(category))
      d.category=category;
    else item.issues.push('unmapped-equipment-category');
    const hands={'1-Handed':1,'2-Handed':2,'Grenade':0}[raw.equip_type];
    if(hands!==undefined)d.hands=hands;
    else item.issues.push('unresolved-hands');
    const weapon=['ranged','melee','grenade'].includes(d.category);
    item.issues.push('verify-all-profiles-and-ability-links');
    if(weapon){
      const profile={id:d.category==='melee'?'strike':d.category==='grenade'?'throw':'shoot'};
      const match=typeof raw.range==='string'&&/^([0-9]+)["″]$/.exec(raw.range);
      const range=match?int(Number(match[1]),1,120):undefined;
      if(range!==undefined)profile.rangeIn=range;
      else if(raw.range==='Melee'&&d.category==='melee')profile.rangeIn=1;
      else item.issues.push('unresolved-range-or-alternate-mode');
      const traits=new Set();
      const knownModifiers=Array.isArray(raw.modifiers);
      if(knownModifiers)Object.assign(profile,{shots:1,dice:0,injuryDice:0,blastIn:0});
      else item.issues.push('unresolved-modifiers');
      const seen=new Set();
      const assign=(key,value)=>{
        if(seen.has(key)){delete profile[key];item.issues.push('multiple-'+key+'-modifiers');return;}
        seen.add(key);
        if(value===undefined){delete profile[key];item.issues.push('unresolved-'+key);return;}
        profile[key]=value;
      };
      for(const t of tags){
        const blast=/^blast ([0-9]+)["″]$/.exec(t);
        if(blast){assign('blastIn',int(Number(blast[1]),0,48));continue;}
        if(t==='grenade')continue;
        if(TRAITS.has(t))traits.add(TRAITS.get(t));
        else item.issues.push('unmapped-equipment-tag');
      }
      for(const mod of list(raw.modifiers)){
        const m=typeof mod==='string'?mod.trim().toLowerCase():'';
        let a;
        if((a=/^([0-9]+) attacks?$/.exec(m)))assign('shots',int(Number(a[1]),1,20));
        else if((a=/^([+-][0-9]+)d to hit$/.exec(m)))assign('dice',int(Number(a[1]),-6,6));
        else if((a=/^([+-][0-9]+)d (?:to injury|injuries)$/.exec(m)))assign('injuryDice',int(Number(a[1]),-6,6));
        else if(TRAITS.has(m))traits.add(TRAITS.get(m));
        else item.issues.push('unresolved-conditional-or-special-modifier');
      }
      profile.traits=sorted(traits);
      d.profiles=[profile];
      if(nonempty(raw.description)) item.issues.push('description-requires-manual-review');
      // Explicit base profile comparison only. Do not flatten modes or replace traits.
      const current=existing?.row?.profiles;
      if(current?.length===1){
        for(const f of ['rangeIn','shots','dice','injuryDice','blastIn'])
          if(own(profile,f)&&!isDeepStrictEqual(profile[f],current[0][f]))
            item.differences.push({field:'profiles.'+f,candidate:profile[f],current:current[0][f]});
        if(!isDeepStrictEqual(profile.traits,sorted(current[0].traits)))
          item.differences.push({field:'profiles.traits',candidate:profile.traits,current:current[0].traits});
      }else if(current?.length>1){
        item.issues.push('existing-multiple-profiles-preserved');
        item.existingProfiles=structuredClone(current);
      }
    }else{
      item.issues.push('manual-battlekit-profile-and-armour-review');
    }
    compare(item,existing,['category','hands']);
  }
  function cost(x) {
    const n=int(x.cost,0,10000);
    if(n===undefined)return {};
    return x.cost_id==='ducats'?{ducats:n}:x.cost_id==='glory'?{glory:n}:{};
  }
  function relations(group,raw,item) {
    const scope={kind:group==='factions'?'faction':'variant',externalId:item.externalId};
    if(item.matched)scope.mappedId=item.matched;
    for(const [index,x] of list(raw.equipment).entries()){
      const key=refId(x);
      if(!key){issues.push({group,index,code:'invalid-equipment-offer-id',scope});continue;}
      const resolved=resolve('equipment',key);
      const offer={scope,externalId:key,id:resolved?.id??key,index,...cost(x),status:'review-required'};
      const limit=int(x.limit,0,10000);
      if(limit!==undefined)offer.sourceLimit=limit; // zero semantics require verification
      offer.restrictionCount=list(x.restriction).filter(r=>plain(r)&&(r.type||r.val)).length;
      offer.issues=['verify-access-and-cap-semantics','verify-currency-and-conditions'];
      if(!own(offer,'ducats')&&!own(offer,'glory'))offer.issues.push('unresolved-cost');
      // Compare only exact variant context and same ID, never assume faction inheritance.
      if(group==='variants'&&item.matched){
        const matches=armouries.offers.filter(o=>o.variant===item.matched&&o.id===offer.id);
        offer.existingOffers=matches.map(o=>({key:o.key,ducats:o.ducats,glory:o.glory,limit:o.limit}));
        if(matches.length>1)offer.issues.push('multiple-existing-offers');
        if(matches.length===1&&['ducats','glory'].some(k=>own(offer,k)&&offer[k]!==matches[0][k]))
          offer.issues.push('price-conflict');
      }
      offers.push(offer);
    }
    for(const [index,x] of list(raw.models).entries()){
      const key=refId(x);
      if(!key){issues.push({group,index,code:'invalid-recruitment-id',scope});continue;}
      const resolved=resolve('models',key);
      const recruit={scope,externalId:key,id:resolved?.id??key,index,...cost(x),status:'review-required',
        includedEquipment:list(x.equipment).map(refId).filter(Boolean),
        upgradeRefs:list(x.upgrades).map(refId).filter(Boolean),
        issues:['verify-recruitment-eligibility-and-included-kit']};
      for(const k of ['limit_min','limit_max']){
        const n=int(x[k],0,10000);if(n!==undefined)recruit[k]=n;else recruit.issues.push('unresolved-'+k);
      }
      if(group==='variants'&&item.matched&&resolved?.row?.variant===item.matched&&
          own(armouries.recruitment,recruit.id)){
        recruit.currentDucats=armouries.recruitment[recruit.id];
        if(own(recruit,'ducats')&&recruit.ducats!==recruit.currentDucats)recruit.issues.push('price-conflict');
      }
      recruitment.push(recruit);
    }
  }

  for(const group of FILES){
    if(!Array.isArray(input[group]))throw Error(group+': expected array');
    const counts=new Map();
    for(const raw of input[group])if(plain(raw)&&id(raw.id))counts.set(raw.id,(counts.get(raw.id)||0)+1);
    input[group].forEach((raw,index)=>{
      const result=identity(group,raw,index);
      if(!result)return;
      const {item,existing}=result;
      if(counts.get(item.externalId)>1)item.issues.push('duplicate-source-id');
      if(group==='models')model(item,raw,existing);
      if(group==='equipment')equipment(item,raw,existing);
      if(group==='factions'||group==='variants'){
        if(group==='variants'){
          const f=id(raw.faction_id);
          item.factionExternal=f??null;
          const mapped=f&&resolve('factions',f);
          if(mapped)item.definition.faction=mapped.id;
          else item.issues.push('unmapped-faction');
          for(const k of ['removed_model','removed_equip'])
            item[k]=list(raw[k]).map(refId).filter(Boolean);
          compare(item,existing,['faction']);
        }
        item.issues.push('verify-inheritance-and-rules');
        relations(group,raw,item);
      }
      if(group==='addons'||group==='upgrades'){
        item.definition.status='manual';
        item.issues.push('no-executable-effects-imported');
      }
      item.issues=sorted(item.issues);
      rows[group].push(item);
    });
  }
  const summary=Object.fromEntries(FILES.map(g=>[g,{
    input:input[g].length,reviewed:rows[g].length,matched:rows[g].filter(x=>x.matched).length,
    fieldConflicts:rows[g].filter(x=>x.differences.length).length,
    requiresReview:rows[g].length
  }]));
  return {rows,offers,recruitment,report:{version:1,summary,offerCount:offers.length,
    recruitmentCount:recruitment.length,invalidRecords:issues,
    warning:'Candidates are not live catalog definitions. Verify permission, current rules and all missing fields before manual promotion.'}};
}

function writeReview(result, dir) {
  fs.mkdirSync(dir,{recursive:false}); // refuses an existing run: never overwrites edits
  const write=(name,data)=>fs.writeFileSync(path.join(dir,name+'.json'),JSON.stringify(data,null,2)+'\n',{flag:'wx'});
  for(const [k,v] of Object.entries(result.rows))write(k,v);
  write('armoury-offers',result.offers);
  write('recruitment',result.recruitment);
  write('report',result.report);
}

function main(args) {
  const [source,run='review',...extra]=args;
  if(!source||!id(run)||extra.length)throw Error('Usage: npm run catalog:review -- <local-source-directory> [new-run-id]');
  const repo=path.resolve(__dirname,'..');
  const result=reviewDataset(readDataset(path.resolve(source)),require('../data/index.cjs'),require('../data/library.cjs').armouries);
  const parent=path.join(repo,'data','catalog-review');
  fs.mkdirSync(parent,{recursive:true});
  const output=path.join(parent,run);
  writeReview(result,output);
  console.log(JSON.stringify(result.report,null,2));
  console.log('Review files: '+path.relative(repo,output));
}
if(require.main===module){
  try{main(process.argv.slice(2));}catch(error){console.error(error.message);process.exitCode=1;}
}
module.exports={readDataset,reviewDataset,writeReview};
