'use strict';
// Shared validation for local drafts and authoritative loadBand. Never accept derived stats.
function createWarbandBuilder(catalog,book=catalog.armouries||require("../data/library.cjs").armouries){
  const items=[...catalog.weapons,...catalog.battlekit];
  const defs=new Map([...items,...catalog.models,...catalog.variants,...catalog.abilities,
    ...catalog.upgrades,...catalog.keywords].map(x=>[x.id,x]));
  const samples=catalog.presets.flatMap(p=>p.units);
  const shrine='md_anchoriteshrine_saintmethodius',nun='md_stigmaticnun_saintmethodius';
  const packages={
    [shrine]:['eq_combathelmet','eq_bonebreakermace','eq_catherinewheel'],
    md_ecclesiasticprisoner:['eq_ironcapriote','eq_unarmed_nopenalty'],
    md_crimsoncommunicant:['eq_atonementbell'],
    md_trenchcompanion_attack:['eq_unarmed_nopenalty'],
    md_combatengineer:['eq_engineerbodyarmour','eq_shovel'],
    md_mechanisedheavyinfantry:['eq_reinforcedarmour']
  };
  const bundled=(model,id)=>packages[model.id]?.includes(id);
  const manualItem=({id,name,category})=>({id,name,category,manual:true,profiles:[],abilities:[],keywords:[],hands:0,armour:0});
  if(book.version!==1)throw Error('Unsupported armoury version.');
  for(const row of book.offers)if(!defs.has(row.id)){
    const item={...manualItem(row),...(row.rangeIn?{rangeIn:row.rangeIn,areaOnly:!!row.areaOnly}:{})};
    items.push(item);defs.set(row.id,item);
  }
  const upgradesFor=model=>book.upgrades.filter(x=>x.template===model.id);
  function checkInnateGear(template,equipment){
    check(equipment.filter(e=>e.id==='eq_ironcapriote').reduce((n,e)=>n+(e.quantity??1),0)===Number(template==='md_ecclesiasticprisoner'),'Iron Capirote is innate to the Prisoner.');
    if(template==='md_ecclesiasticprisoner'){
      check(equipment.every(e=>[...packages[template],'eq_martyrdomdevice','eq_minenhelm'].includes(e.id)&&(e.quantity??1)===1),
        'Prisoners cannot take other battlekit or duplicate innate gear.');
    }
    const bells=equipment.filter(e=>e.id==='eq_atonementbell');
    const expected=template==='md_crimsoncommunicant'?1:0;
    check(bells.reduce((n,e)=>n+(e.quantity??1),0)===expected,'Only a Crimson Communicant carries exactly one mandatory Atonement Bell.');
  }
  function offer(model,item){
    const rows=book.offers.filter(x=>x.variant===model.variant&&x.id===item.id);
    return rows.find(x=>x.condition===model.id)||rows.find(x=>!x.condition)||rows[0];
  }
  const allowed=(model,item)=>!!(bundled(model,item.id)||offer(model,item)||item.local);
  function localItem(entry){
    shape(entry,['id','name','category','ducats','glory']);
    check(typeof entry.id==='string'&&/^local_[a-z0-9-]{1,48}$/.test(entry.id),'Invalid manual item ID.');
    const name=label(entry.name);
    check(['melee','ranged','grenade','equipment','armour','shield'].includes(entry.category),'Invalid manual category.');
    check(!items.some(x=>x.name.toLowerCase()===name.toLowerCase()),'Use the existing catalog entry.');
    check([entry.ducats,entry.glory].every(v=>Number.isInteger(v)&&v>=0&&v<=10000),'Check manual item prices.');
    return {...manualItem(entry),name,local:true,ducats:entry.ducats,glory:entry.glory};
  }
  const check=(ok,msg)=>{if(!ok)throw Error(msg);};
  function shape(obj,keys){
    check(obj&&Object.getPrototypeOf(obj)===Object.prototype&&Object.keys(obj).every(k=>keys.includes(k)),'Invalid draft fields.');
  }
  function label(value){
    check(typeof value==='string'&&value.trim()&&value.length<=48&&!/[\r\n]/.test(value),'Use a name of 1–48 characters.');
    return value.trim();
  }
  function fromSample(row){
    return {template:row.template,name:row.name,equipment:structuredClone(row.equipment),upgrades:[...row.upgrades]};
  }
  function unit(u,variant,index=0){
    shape(u,['template','name','equipment','upgrades','baseMm','heightMm','ducats','glory','primary']);
    const name=label(u.name),model=defs.get(u.template);
    check(catalog.models.includes(model)&&model.variant===variant,'Choose a model from this variant.');
    check(Array.isArray(u.equipment)&&u.equipment.length<=16,'Invalid equipment list.');
    check(Array.isArray(u.upgrades)&&new Set(u.upgrades).size===u.upgrades.length&&
      u.upgrades.every(id=>upgradesFor(model).some(x=>x.id===id)),'Invalid upgrade for this template.');
    const machine=u.upgrades.includes('up_machinearmour');
    const seen=new Set(),kit=[];
    const warnings=[],charges=[{name:model.name,ducats:book.recruitment[model.id],glory:0}];
    const warn=(ok,msg)=>{if(!ok)warnings.push(msg);};
    for(const e of u.equipment){
      shape(e,['id','quantity','manual']);
      const item=e.manual!==undefined?localItem(e.manual):defs.get(e.id);
      check(item&&item.id===e.id&&(item.local||items.includes(item)),'Unknown equipment ID. Save a library entry first.');
      check(!seen.has(e.id),'Use quantity for repeated items.');
      seen.add(e.id);
      check(Number.isInteger(e.quantity)&&e.quantity>=1&&e.quantity<=8&&kit.length+e.quantity<=32,'Use 1–8 copies and up to 32 items.');
      warn(e.quantity<=1||['ranged','melee'].includes(item.category),'Repeated '+item.name);
      const swap=machine&&e.id==='eq_machinearmour';
      const charged=swap?defs.get('eq_reinforcedarmour'):item;
      const free=bundled(model,charged.id),row=offer(model,charged);
      if(swap)check(e.quantity===1,'Only one Machine Armour replacement.');
      const price=item.local?item:row||book.offers.find(x=>x.id===e.id);
      if(!free&&!item.local){
        warn(!!row,item.name+' outside variant armoury · verify price');
        if(row){
          if(row.condition&&row.condition!=='kw_bayonetlug'){
            const permitted=row.condition.split('|').some(k=>k===model.id||model.keywords.includes(k)||
              u.equipment.some(x=>x?.id===k)||(k==='rifle'&&u.equipment.some(x=>typeof x?.id==='string'&&x.id.endsWith('rifle'))));
            warn(permitted,item.name+' · check eligibility');
          }
          if(['Exploration','Blocked'].includes(row.access))warnings.push(item.name+' · '+row.access);
        }
      }
      const q=e.quantity-Number(!!free);
      const rifle=model.id==='md_yeoman'&&e.id==='eq_boltactionrifle';
      charges.push({name:charged.name+(e.quantity>1?' ×'+e.quantity:'')+(free?' (one included)':''),
        ducats:q*(rifle?5:price?.ducats??0),glory:q*(price?.glory??0),key:row?.key,limit:row?.limit,quantity:q});
      if(item.manual)warnings.push(item.name+' · manual resolution');
      for(let n=0;n<e.quantity;n++)kit.push(item);
    }
    const has=id=>seen.has('eq_'+id),of=kind=>kit.filter(i=>i.category===kind);
    const strong=model.keywords.includes('kw_strong');
    for(const kind of ['grenade','armour','headgear','shield'])
      warn(of(kind).length<=1,'Only one '+kind+' is allowed.');
    if(model.id===shrine){
      warn(has('combathelmet')&&has('bonebreakermace'),'Keep the built-in helmet and mace.');
      warn(kit.filter(x=>['Starting kit','Shrine swap'].includes(offer(model,x)?.access)).length===1,'Choose one Wheel or Shrine replacement.');
      warn(kit.every(x=>bundled(model,x.id)||offer(model,x)?.access.startsWith('Shrine')),'Shrine equipment only');
      warn(of('special').length<=2,'Choose at most two Shrine specials.');
    }
    if(model.id===nun){
      warn(has('standardarmour'),'Nuns require Standard Armour.');
      warn(of('ranged').every(x=>['eq_automaticpistol','eq_pistolrevolver'].includes(x.id))&&of('grenade').every(x=>x.id==='eq_warcross'),'Nun weapon restriction');
    }
    if(model.id==='md_combatengineer')warn(has('shovel'),'Engineer starts with a Shovel.');
    checkInnateGear(model.id,u.equipment);
    if(machine)check(has('machinearmour')&&!has('reinforcedarmour'),'Machine Armour must replace Reinforced Armour.');
    if(model.id==='md_mechanisedheavyinfantry')warn(machine||has('reinforcedarmour'),'Keep Reinforced Armour or upgrade to Machine Armour.');
    if(model.id==='md_combatengineer')warn(has('engineerbodyarmour'),'Keep Engineer Body Armour on this profile.');
    const prophetSMG=model.id==='md_warprophet'&&has('submachinegun');
    if(has('bayonet'))warn((prophetSMG||has('boltactionrifle'))&&of('melee').filter(i=>i.id==='eq_bayonet').length===1,
      'A bayonet needs a verified lug (Bolt-Action Rifle or Prophet SMG).');
    const melee=of('melee'),ranged=of('ranged'),shield=Number(has('trenchshield')&&!prophetSMG);
    const hands=xs=>xs.reduce((n,x)=>n+x.hands,0);
    const reduced=strong&&melee.some(i=>i.hands===2&&!i.profiles.some(p=>p.traits.includes('cumbersome')));
    warn(hands(ranged)+shield+Number(has('atonementbell'))<=2,'Not enough ranged hands. A shield reserves one hand.');
    warn(hands(melee)-Number(reduced)+(has('trenchpolearm')?0:shield)<=2&&melee.length<=2,'Not enough melee hands or weapon slots.');
    if(has('musicalinstrument'))warn(hands(ranged)+hands(melee)+Number(has('trenchshield'))<=1&&!has('bayonet'),
      'Held instrument allows one single-handed weapon or a shield, plus grenades.');
    if(!strong&&!model.keywords.includes('kw_negate_kw_heavy'))
      warn(kit.filter(i=>i.profiles.some(p=>p.traits.includes('heavy'))).length<=1,'Only one Heavy item is allowed.');
    for(const upgrade of upgradesFor(model).filter(x=>u.upgrades.includes(x.id))){
      charges.push({name:defs.get(upgrade.id).name,ducats:upgrade.ducats,glory:0});
      if(defs.get(upgrade.id).status!=='profile')warnings.push(defs.get(upgrade.id).name+' · manual resolution');
    }
    if(u.primary!==undefined)check(kit.some(i=>i.id===u.primary&&!i.manual&&['grenade','ranged'].includes(i.category)),'Invalid primary weapon.');
    const total=k=>charges.reduce((sum,c)=>sum+c[k],0);
    const ducats=total('ducats'),glory=total('glory');
    for(const [k,v] of Object.entries({ducats,glory})){
      check(Number.isInteger(v)&&v>=0&&v<=10000,'Model price outside supported range.');
      if(u[k]!==undefined)check(u[k]===v,'Incorrect catalog cost.');
    }
    const {baseMm=model.baseMm,heightMm=model.heightMm}=u;
    check(!has('machinearmour')||!has('trenchshield'),'Bulky prohibits a Trench Shield.');
    check(Number.isInteger(baseMm)&&baseMm>=10&&baseMm<=100&&Number.isInteger(heightMm)&&heightMm>=10&&heightMm<=150,'Base 10–100 mm and height 10–150 mm required.');
    if(baseMm!==model.baseMm||heightMm!==model.heightMm)warnings.push('Custom dimensions');
    if(u.upgrades.includes('up_gunsblazing')&&ranged.filter(i=>i.profiles.some(p=>p.traits.includes('pistol'))).length<2)warnings.push('Gunslinger needs two pistols for consecutive shots');
    const armour=model.id===shrine?-3:Math.max(-3,kit.reduce((sum,i)=>sum+i.armour,0));
    const rangedStat=model.ranged+Number(has('sacredgeometry'));
    const manual=kit.filter(i=>i.manual).map(({id,name,category,rangeIn,areaOnly})=>({id,name,category,...(rangeIn?{rangeIn,areaOnly}:{})}));
    const id='built-'+(index+1);
    return {id,name,template:model.id,overrides:{baseMm:has("machinearmour")?Math.max(40,baseMm):baseMm,heightMm,armour,ranged:rangedStat},
      charges,manual,equipment:kit.filter(i=>!i.manual).map((i,n)=>({id:i.id,instanceId:id+':'+n})),upgrades:[...u.upgrades],
      primary:u.primary,ducats,glory,warnings};
  }
  function resolve(draft,cap=1000){
    shape(draft,['version','name','faction','variant','units']);
    check(draft.version===2,'Unsupported builder version.');
    const variant=catalog.variants.find(v=>v.id===draft.variant);
    check(variant&&variant.faction===draft.faction,'Faction and variant do not match.');
    check(Array.isArray(draft.units)&&draft.units.length>0&&draft.units.length<=24,'Choose 1–24 units.');
    const units=draft.units.map((u,i)=>{
      try{return unit(u,draft.variant,i);}catch(e){throw Error('Unit '+(i+1)+' · '+e.message);}
    });
    const warnings=[...new Set(units.flatMap(u=>u.warnings))];
    const count=id=>units.filter(u=>u.template===id).length;
    for(const [id,max] of [[shrine,2],[nun,3],['md_warprophet',1],['md_castigator',1],['md_lieutenant',1],['md_trenchcleric',1]])
      if(count(id)>max)warnings.push(defs.get(id).name+' limit: '+max);
    if(count('md_trenchcleric')+count('md_sniperpriest')>2)warnings.push('Clergy limit: 2');
    for(const up of book.upgrades)
      if(units.filter(u=>u.upgrades.includes(up.id)).length>up.limit)warnings.push(defs.get(up.id).name+' limit: '+up.limit);
    check(count('md_trenchcompanion_attack')*2<=units.length,'Trench Dogs cannot outnumber other models.');
    const totals=new Map();
    for(const c of units.flatMap(x=>x.charges))if(c.limit){
      const n=(totals.get(c.key)||0)+c.quantity;
      if(n>c.limit&&!(totals.get(c.key)>c.limit))warnings.push(c.name+' warband limit: '+c.limit);
      totals.set(c.key,n);
    }
    const ducats=units.reduce((n,u)=>n+u.ducats,0),glory=units.reduce((n,u)=>n+u.glory,0);
    if(ducats>cap)warnings.push((ducats-cap)+'D over cap · deploy a subset');
    check(units.some(u=>u.ducats<=cap),'No affordable units for this limit.');
    return {name:label(draft.name),variant:variant.id,units,ducats,glory,warnings};
  }
  function weapon(item){
    const p=item.profiles[0], has=trait=>p.traits.includes(trait);
    const common={name:item.name,hit:p.dice,bonus:p.injuryDice,heavy:has('heavy'),
      ignoreArmour:has('ignoreArmour'),element:has('fire')?'Fire':has('shrapnel')?'Shrapnel':''};
    if(item.category==='melee'||item.category==='equipment')
      return {...common,twoHanded:(p.hands??item.hands)===2};
    return {...common,range:p.rangeIn,shots:p.shots,assault:has('assault'),risky:has('risky')};
  }
  
  function draftUnit(unit,variant,custom=false,legacyName){
    const model=defs.get(unit.template)||{keywords:[],abilities:[]}, stats={...model,...unit.overrides};
    const items=unit.equipment.map(e=>defs.get(e.id));
    const keywords=[...new Set([...model.keywords,...items.flatMap(i=>i.keywords)])];
    const rules=[...(defs.get(variant)?.abilities||[]),...model.abilities].map(id=>defs.get(id));
    // The hound uses a distinct Agile hook without the Nun’s diving charge bonus.
    const abilities=rules.filter(a=>a.id!=='ab_fourpaws'&&['manual','supported','profile'].includes(a.status)).map(a=>a.name);
    for(const id of keywords)if(['kw_strong','kw_negate_kw_heavy','kw_negate_kw_shrapnel'].includes(id))
      abilities.push(defs.get(id).name.toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase()));
    const primary=items.find(i=>i.id===unit.primary)||items.find(i=>i.category==='ranged')||items.find(i=>i.category==='grenade');
    const blades=[],gear=[];
    let equipped=false;
    for(const item of items){
      if(item===primary&&!equipped){equipped=true;continue;}
      if(blades.length<2&&(item.category==='melee'||item.category==='equipment'&&item.profiles.length&&(!custom||!items.some(i=>i.category==='melee'))))
        blades.push(weapon(item));
      else gear.push(item.name);
    }
    const notes=[...(unit.manual?.length?["Manual equipment · use dice and status controls"]:[]),...unit.upgrades.map(id=>defs.get(id).name),
      ...items.flatMap(item=>item.abilities.map(id=>defs.get(id).name))].join(' · ');
    return {catalogUnit:unit.id,modelId:model.id,name:!custom&&model.id==='md_castigator'?legacyName:unit.name,
      role:model.name,cost:unit.ducats,glory:unit.glory,m:stats.moveIn,melee:stats.melee,
      ranged:stats.ranged,armour:Math.abs(stats.armour),base:stats.baseMm,height:stats.heightMm,
      tough:keywords.includes('kw_tough'),dashBonus:0,abilities,notes,gear,blades,
      gun:primary?weapon(primary):null};
  }
  return {draftUnit,items,defs,samples,fromSample,allowed,offer,localItem,upgradesFor,checkInnateGear,unit,resolve};
}
if(typeof module==='object')module.exports=createWarbandBuilder;
