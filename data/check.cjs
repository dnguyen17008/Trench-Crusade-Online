'use strict';
// Cross-file checks that the individual catalog and glossary loaders cannot do.
function checkLibrary(c,book,glossary){
  const errors=[],seen=new Set(),manual=new Set();
  const models=new Set(c.models.map(m=>m.id)),variants=new Set(c.variants.map(v=>v.id));
  const equipment=new Set([...c.weapons,...c.battlekit].map(x=>x.id));
  const rules=[...c.abilities,...c.keywords,...c.upgrades];
  const cost=v=>Number.isInteger(v)&&v>=0&&v<=10000;
  if(book.version!==1)errors.push('Unknown armoury version');
  for(const m of c.models){
    if(!cost(book.recruitment[m.id]))errors.push(m.id+': missing or invalid recruitment price');
    if(m.baseMm<10||m.baseMm>100||m.heightMm<10||m.heightMm>150)errors.push(m.id+': unsupported builder dimensions');
  }
  for(const id of Object.keys(book.recruitment))if(!models.has(id))errors.push(id+': unknown recruit');
  for(const row of book.upgrades){
    if(!models.has(row.template)||![...c.upgrades,...c.abilities].some(x=>x.id===row.id)||!cost(row.ducats))
      errors.push(row.id+': invalid upgrade price or reference');
  }
  const offerFields=new Set(['variant','key','id','name','category','access','ducats','glory','condition','limit','rangeIn','areaOnly']);
  for(const x of book.offers){
    const key=x.variant+'/'+x.key;
    for(const field of Object.keys(x))if(!offerFields.has(field)&&field!=='range')errors.push(key+': unknown offer field '+field);
    if(!variants.has(x.variant)||!x.key||seen.has(key))errors.push(key+': unknown variant or duplicate/missing offer key');
    seen.add(key);
    if(!x.id||!x.name||!x.category||!x.access||!cost(x.ducats)||!cost(x.glory))errors.push(key+': incomplete offer or invalid price');
    if(x.limit!==undefined&&(!Number.isInteger(x.limit)||x.limit<1))errors.push(key+': invalid limit');
    if(Object.hasOwn(x,'range'))errors.push(key+': use rangeIn, not range');
    if(x.rangeIn!==undefined&&(!Number.isInteger(x.rangeIn)||x.rangeIn<1||x.rangeIn>120))errors.push(key+': invalid rangeIn');
    if(!equipment.has(x.id))manual.add(x.id);
  }
  for(const r of rules)if(glossary.lookup(r.id)?.id!==r.id)errors.push(r.id+': missing glossary entry');
  for(const row of glossary.entries)for(const id of row.variantIds)if(!variants.has(id))errors.push(row.id+': unknown glossary variant '+id);
  for(const item of [...c.weapons,...c.battlekit])for(const profile of item.profiles)
    for(const trait of profile.traits)if(!glossary.lookup(trait))errors.push(item.id+': missing glossary trait '+trait);
  if(errors.length)throw Error(errors.join('\n'));
  return {manual:[...manual].sort(),rules};
}
module.exports=checkLibrary;
