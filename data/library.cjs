'use strict';

const fs=require('node:fs'),path=require('node:path');
const base={
  version:1,
  sources:[
    {id:'rosters',document:'docs/v0.18/ROSTERS.md',revision:'v0.18 Batch 00'},
    {id:'decisions',document:'docs/DECISIONS.md',revision:'v0.18 Batch 00'},
    {id:'equipment',document:'docs/EQUIPMENT.md',revision:'v0.18 Batch 00'},
    {id:'rules',document:'docs/RULES.md',revision:'v0.18 Batch 00'}
  ],
  factions:require('./factions.json'),
  variants:require('./variants.json'),
  models:require('./models.json'),
  weapons:require('./weapons.json'),
  battlekit:require('./battlekit.json'),
  abilities:require('./abilities.json'),
  keywords:require('./keywords.json'),
  upgrades:require('./upgrades.json'),
  presets:require('./presets.json'),
  external:require('./external.json')
};

// Packs append records. Reject collisions instead of depending on load order.
function assemble(packs){
  const catalog=structuredClone(base);
  const armouries=structuredClone(require('./armouries.json'));
  const glossary=[...require('./glossary.json')];
  for(const [file,pack] of packs){
    if(!pack||Array.isArray(pack)||typeof pack!=='object')throw Error(file+': expected object');
    for(const [group,rows] of Object.entries(pack)){
      if(group==='recruitment'){
        if(!rows||typeof rows!=='object'||Array.isArray(rows))throw Error(file+': expected recruitment prices');
        for(const [id,cost] of Object.entries(rows)){
          if(!/^md_[a-z0-9_-]+$/.test(id)||Object.hasOwn(armouries.recruitment,id))throw Error(file+': invalid or duplicate price '+id);
          armouries.recruitment[id]=cost;
        }
        continue;
      }
      const target=group==='glossary'?glossary:group==='offers'?armouries.offers:
        group==='upgradePrices'?armouries.upgrades:Object.hasOwn(catalog,group)?catalog[group]:null;
      if(!Array.isArray(target)||!Array.isArray(rows))throw Error(file+': unknown or invalid section '+group);
      target.push(...rows);
    }
  }
  return {catalog,armouries,glossary};
}
function readPacks(dir){
  return fs.readdirSync(dir).filter(f=>f.endsWith('.json')).sort().map(file=>{
    try{return [file,JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'))];}
    catch(e){throw Error(file+': '+e.message);}
  });
}
const packs=readPacks(path.join(__dirname,'packs'));
module.exports={...assemble(packs),assemble,readPacks,files:packs.map(([file])=>file)};
