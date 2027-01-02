'use strict';
function startCatalogBuilder(catalog,presets,backup,restore){
  const b=createWarbandBuilder(catalog),key='trench-builder-v2',root=$('builder');
  const def=id=>b.defs.get(id),option=(id,name)=>'<option value="'+esc(id)+'">'+esc(name)+'</option>';
  const choices=arr=>arr.map(x=>option(x.id,x.name)).join('');
  const message=s=>$('buildStatus').textContent=s;
  const samples=()=>catalog.presets.find(p=>p.variant===draft.variant&&p.id!=='blood');
  function recruits(){
    const rows=samples()?.units||[];
    const known=new Set(rows.map(u=>u.template));
    const extra=catalog.models.filter(m=>m.variant===draft.variant&&!known.has(m.id))
      .map(m=>({template:m.id,name:m.name,ducats:catalog.armouries.recruitment[m.id],equipment:[],upgrades:[]}));
    return [...rows,...extra];
  }
  const fresh=v=>({version:2,faction:v.faction,variant:v.id,name:'New warband',units:[]});
  const libraryKey='trench-manual-items-v1';
  let library=[],libraryError=false;
  try{
    const entries=JSON.parse(localStorage.getItem(libraryKey)||'[]');
    entries.forEach(b.localItem);
    library=entries;
  }catch{libraryError=true;}
  let draft=fresh(catalog.variants[0]),index=0,saved=[],storageError=false;
  root.innerHTML=`
    <div class="row"><label class="wide">Saved locally<select id="buildSaved"></select></label>
      <button id="buildNew">New draft</button><button id="buildSave">Save draft</button>
      <button id="v1Export">Export v1</button><button id="v1Restore">Restore v1</button>
      <input hidden type="file" id="v1File" accept=".json"></div>
    <div class="libcols"><section>
      <div class="row"><label>Faction / variant<select id="buildVariant"></select></label></div>
      <div class="row"><label class="wide">Warband name<input id="buildName" maxlength="48"></label>
        <label>Deploy as<select id="buildSide"><option>A</option><option>B</option></select></label></div>
      <button id="buildStart"></button>
      <h3 id="buildTotal"></h3><div id="buildList"></div>
      <div class="row"><button id="buildUse" class="primary wide">Load into room</button></div>
      <div id="buildStatus" role="status"></div>
      <small>Warnings allow play. Resolve manual items with dice and status controls. Save before switching drafts.</small>
    </section><section>
      <div class="row"><label class="wide">Model and starting equipment<select id="buildSample"></select></label>
        <button id="buildAdd">Add unit</button></div>
      <div id="buildEdit"></div>
      <details id="buildGlossary"><summary>Rules glossary</summary>
        <small>Reference only. Existing summaries may be outdated; planned rules are not automatically enforced.</small>
        <label>Search rules<input id="buildGlossarySearch" type="search" placeholder="Keyword, ability or rule"></label>
        <div id="buildGlossaryResults"></div>
      </details>
    </section></div><div id="buildHint" role="tooltip" hidden></div>`;
  $('buildVariant').innerHTML=catalog.variants.map(v=>option(v.id,catalog.factions.find(f=>f.id===v.faction).name+' / '+v.name)).join('');
  function picker(){
    $('buildSaved').innerHTML=option('','Choose a draft…')+saved.map((d,i)=>option(i,d.name)).join('');
  }
  try{
    const rows=JSON.parse(localStorage.getItem(key)??'[]');
    for(const d of rows){
      // Old drafts used agreed whole-model prices. Reprice from the current catalogue.
      for(const u of d.units){delete u.ducats;delete u.glory;}
      b.resolve(d,10000);
    }
    saved=rows;
  }catch{storageError=true;}
  picker();
  $('buildOpen').hidden=false;
  $('buildOpen').onclick=()=>{
    root.hidden=!root.hidden;
    $('legacyLibrary').hidden=$('importOpen').hidden=!root.hidden;
    $('buildOpen').textContent=root.hidden?'Catalog builder':'Back to library';
    if(!root.hidden){
      $('buildSide').disabled=actor()!=='shared';
      $('buildSide').value=actor()==='shared'?(state?.deploy||'A'):actor();
      render();
    }
  };
  $('library').addEventListener('close',()=>{if(!root.hidden)$('buildOpen').click();});
  $('v1Export').onclick=()=>{
    try{
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([backup()],{type:'application/json'}));
      link.download='trench-library-v1.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    }catch(e){message(e.message);}
  };
  $('v1Restore').onclick=()=>$('v1File').click();
  $('v1File').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';
    if(!file||!confirm('Replace the v1 library? The previous copy will stay in local storage as trench-library-v1-backup.'))return;
    try{restore(await file.text());message('Restored. Choose Back to library to open v1.');}catch(e){message(e.message);}
  };
  function open(d){
    draft=structuredClone(d);index=0;$('buildSample').innerHTML='';render();
  }
  $('buildSaved').onchange=e=>{if(e.target.value!=='')open(saved[+e.target.value]);};
  $('buildNew').onclick=()=>{picker();open(fresh(def(draft.variant)));};
  $('buildVariant').onchange=e=>{
    if(draft.units.length&&!confirm('Start an empty draft for this variant? Unsaved changes will be lost.')){
      e.target.value=draft.variant;return;
    }
    picker();open(fresh(def(e.target.value)));
  };
  function sample(row){
    const u=b.fromSample(row);
    if(row.template==='md_castigator')u.name=presets.flatMap(p=>p.units).find(x=>x.catalogUnit===row.id)?.name||u.name;
    return u;
  }
  $('buildStart').onclick=()=>{
    if(draft.units.length&&!confirm('Replace this working copy with the starting roster?'))return;
    picker();open({...fresh(def(draft.variant)),name:samples().name,units:samples().units.map(sample)});
  };
  $('buildAdd').onclick=()=>add(sample(recruits()[+$('buildSample').value]));
  function add(u){
    if(draft.units.length>=24)return message('Maximum 24 units.');
    index=draft.units.push(u)-1;render();
  }
  $('buildName').oninput=e=>{draft.name=e.target.value;summary();};
  $('buildSave').onclick=()=>{
    try{
      b.resolve(draft,10000);
      const next=saved.slice();
      let i=saved.findIndex(d=>d.name.trim()===draft.name.trim());
      if(i<0)i=next.length;
      else if(!confirm('Update the saved draft “'+draft.name+'”?'))return;
      next[i]=structuredClone(draft);localStorage.setItem(key,JSON.stringify(next));
      saved=next;picker();$('buildSaved').value=i;message('Saved locally. '+$('buildStatus').textContent);
    }catch(e){message(e.message);}
  };
  $('buildUse').onclick=async()=>{
    if(await cmd({type:'loadBand',side:$('buildSide').value,builder:structuredClone(draft)}))$('library').close();
    else message($('error').textContent);
  };
  function summary(){
    const locked=!state?.deploy||state.models.length>0;
    let valid=false;
    $('buildList').innerHTML=draft.units.map((u,i)=>{
      let price='?';
      try{price=b.unit(u,draft.variant).ducats;}catch{/* Validation below explains incomplete rows. */}
      return '<button class="unit '+(index===i?'selected':'')+'" data-row="'+i+'"><span>'+esc(u.name||'Unnamed')+'</span><b>'+price+'D</b></button>';
    }).join('');
    $('buildList').querySelectorAll('button').forEach(btn=>btn.onclick=()=>{index=+btn.dataset.row;render();});
    try{
      const result=b.resolve(draft,10000);
      valid=true;
      $('buildTotal').textContent=draft.units.length+' units · '+result.ducats+'D · '+result.glory+' Glory';
      message(b.resolve(draft,state.cap).warnings.join(' · '));
      $('buildUse').disabled=locked;
    }catch(e){
      if(!valid)$('buildTotal').textContent=draft.units.length+' units · incomplete';
      message(draft.units.length?e.message:'Add a unit or start from the verified roster.');
      $('buildUse').disabled=true;
    }
    if(locked)$('buildStatus').textContent+=' Load before the first placement.';
    if(storageError)$('buildStatus').textContent+=' Local drafts unavailable. Saving disabled.';
    $('buildSave').disabled=!valid||storageError;
  }
  function tip(x){
    const profiles=x.profiles?.map(p=>p.id+' · '+p.rangeIn+'″ × '+p.shots+' · hit '+signed(p.dice)+' · injury '+signed(p.injuryDice)+' '+p.traits.join(', ')).join(' / ');
    const note=(Geometry.glossary.text(x.id)||Geometry.glossary.text(x.name))||profiles||(x.armour?'Armour '+x.armour:x.category||'Check the rule with your opponent');
    const entry=Geometry.glossary.lookup(x.id)||Geometry.glossary.lookup(x.name);
    const status=[x.status,entry?.review==='reviewed'?entry.reviewSource:entry?'Reference not fully verified':null].filter(Boolean).join(' · ');
    return '<button data-tip="'+esc(note+(status?' · '+status:''))+'" aria-describedby="buildHint">'+esc(x.name)+'</button>';
  }
  const glossary=Geometry.glossary;
  function renderGlossary(){
    const results=glossary.search($('buildGlossarySearch').value);
    $('buildGlossaryResults').innerHTML=results.map(e=>'<div><b>'+esc(e.name)+'</b> · '+esc(e.description)+
      ' <small>('+esc(e.review)+(e.reviewSource?' · '+esc(e.reviewSource):'')+')</small>'+
      (e.reviewNote?'<div><small>'+esc(e.reviewNote)+'</small></div>':'')+(e.implementationNote?'<div><small>Legacy behavior: '+esc(e.implementationNote)+'</small></div>':'')+'</div>').join('')||'No matching rules.';
  }
  $('buildGlossarySearch').oninput=renderGlossary;
  $('buildGlossary').ontoggle=()=>{if($('buildGlossary').open)renderGlossary();};
  const hint=$('buildHint');
  let hintOwner;
  function show(e){
    const el=e.target.closest('[data-tip]');
    if(!el)return;
    hintOwner=el;
    hint.textContent=el.dataset.tip;hint.hidden=false;
    const r=el.getBoundingClientRect();
    hint.style.left=Math.max(4,Math.min(innerWidth-hint.offsetWidth-6,r.left))+'px';
    hint.style.top=(r.top>hint.offsetHeight+8?r.top-hint.offsetHeight-5:r.bottom+5)+'px';
  }
  for(const event of ['mouseover','focusin','click'])root.addEventListener(event,show);
  for(const event of ['mouseout','focusout','pointerdown'])root.addEventListener(event,e=>{
    if(event==='pointerdown'||(hintOwner===e.target.closest('[data-tip]')&&
        (event!=='mouseout'||document.activeElement!==hintOwner)))hint.hidden=true;
  });
  $('library').addEventListener('keydown',e=>{if(e.key==='Escape'&&!hint.hidden){e.preventDefault();hint.hidden=true;}});
  function render(){
    hint.hidden=true;
    $('buildVariant').value=draft.variant;$('buildName').value=draft.name;
    const preset=samples(),rows=recruits();
    $('buildStart').hidden=!preset;
    $('buildStart').disabled=!preset;
    $('buildStart').textContent=preset?'Start from '+preset.name:'';
    $('buildAdd').disabled=!rows.length;
    if(!$('buildSample').options.length)$('buildSample').innerHTML=rows.map((u,i)=>option(i,def(u.template).name.split(' (')[0]+' · '+u.name+' · '+u.ducats+'D')).join('');
    summary();
    $('buildList').querySelector('.selected')?.scrollIntoView({block:'nearest'});
    const panel=$('buildEdit'),u=draft.units[index];
    if(!u){panel.textContent='Select a model above to add its starting kit.';return;}
    const m=def(u.template),kit=u.equipment.map(e=>e.manual?b.localItem(e.manual):def(e.id)),guns=kit.filter(i=>!i.manual&&(['grenade','ranged'].includes(i.category)));
    const upgrades=b.upgradesFor(m).filter(x=>x.id!=='up_machinearmour'||u.upgrades.includes(x.id)||
      kit.some(i=>i.id==='eq_reinforcedarmour')&&!kit.some(i=>i.id==='eq_machinearmour'));
    const skills=[...new Set([...def(draft.variant).abilities,...m.abilities.filter(id=>def(id).status!=='optional'),...m.keywords,...u.upgrades,...kit.flatMap(i=>[...i.abilities,...i.keywords])])].map(def);
    const number=(field,title,value)=>'<label>'+title+'<input type="number" data-field="'+field+'" value="'+(value??'')+'"></label>';
    let bill='';
    try{
      const result=b.unit(u,draft.variant);
      bill='<details id="buildBill"><summary>'+result.ducats+'D · '+result.glory+' Glory · Cost breakdown</summary>'+
        result.charges.map(x=>'<div>'+esc(x.name)+' · '+x.ducats+'D · '+x.glory+' Glory</div>').join('')+'</details>';
    }catch{/* Keep editing even with missing fields. */}
    const available=b.items.filter(x=>b.allowed(m,x)&&!['eq_atonementbell','eq_ironcapriote'].includes(x.id)).sort((a,c)=>a.name.localeCompare(c.name));
    const menu=available.map(x=>{
      const offer=b.offer(m,x);
      const included=['eq_bonebreakermace','eq_engineerbodyarmour'].includes(x.id);
      const price=included?'included':((m.id==='md_yeoman'&&x.id==='eq_boltactionrifle'?5:offer?.ducats??0)+'D'+(offer?.glory?' + '+offer.glory+'G':''));
      const range=x.rangeIn??x.profiles[0]?.rangeIn;
      return option(x.id,x.name+(range?' · '+range+'″'+(x.areaOnly?' radius':''):'')+' · '+price+(offer?.limit?' · max '+offer.limit:'')+(x.manual?' · manual':''));
    }).join('');
    panel.innerHTML=`
      ${catalog.portraits?.[m.id]?'<img width="48" height="48" style="object-fit:contain;vertical-align:middle" alt="" src="'+esc(catalog.portraits[m.id])+'">':''}
      <b>${esc(m.name)}</b> · Move ${m.moveIn}″ · Melee ${signed(m.melee)} · Ranged ${signed(m.ranged+Number(kit.some(i=>i.id==='eq_sacredgeometry')))}
      <div class="row"><label class="wide">Model name<input id="buildUnit" maxlength="48" value="${esc(u.name)}"></label>
      ${number('baseMm','Base mm',u.baseMm??m.baseMm)}${number('heightMm','Height mm',u.heightMm??m.heightMm)}
      <button id="buildCopy">Copy</button><button id="buildRemove">Remove</button></div>
      ${kit.map((x,i)=>'<div class="kitline">'+tip(x)+'<small>'+esc(x.category)+' · '+(x.manual?'manual':x.hands+'h')+'</small><button data-minus="'+i+'" '+(['eq_atonementbell','eq_ironcapriote'].includes(x.id)?'disabled':'')+' aria-label="Remove one '+esc(x.name)+'">−</button> ×'+u.equipment[i].quantity+
        '<button data-plus="'+i+'" '+(['eq_atonementbell','eq_ironcapriote'].includes(x.id)?'disabled':'')+' aria-label="Add one '+esc(x.name)+'">+</button></div>').join('')}
      <div class="row"><label class="wide">Armoury<select id="buildItem"><optgroup label="Variant">${menu}</optgroup><optgroup label="Manual library">${choices(library)}</optgroup><optgroup label="Other armouries · check restrictions">${choices(b.items.filter(x=>!b.allowed(m,x)&&!['eq_atonementbell','eq_ironcapriote'].includes(x.id)))}</optgroup></select></label>
      <button id="equipItem">Equip</button>
      ${guns.length>1?'<label class="wide">Default weapon<select id="buildGun">'+option('','Automatic')+choices(guns)+'</select></label>':''}
      ${upgrades.map((x,i)=>'<button id="upgrade'+(i||'')+'" data-upgrade="'+x.id+'">'+(u.upgrades.includes(x.id)?'Remove':'Add')+' '+esc(def(x.id).name)+' · '+x.ducats+'D</button>').join('')}</div>
      ${bill}
      <details id="manualLibrary"><summary>Add a missing item for manual play</summary>
        <small>Stored in this browser. The room receives a copy with the unit. No automatic effects.</small>
        <div class="row"><label class="wide">Item name<input id="manualName" maxlength="48"></label>
        <label class="wide">Type<select id="manualKind">${['equipment','ranged','melee','grenade','armour','shield'].map(x=>option(x,x)).join('')}</select></label>
        <label>Ducats<input type="number" min="0" id="manualD" value="0"></label>
        <label>Glory<input type="number" min="0" id="manualG" value="0"></label>
        <button id="manualSave">Save & equip</button></div>
      </details>
      <small>Two hands per pool. Shield reserves one in each unless paired with Shield Combo. Extra guns stay on the kit. Verified size ${m.baseMm} × ${m.heightMm} mm.</small>
      <div>${skills.map(tip).join(' ')}</div>
      <small>Manual or partial · ${esc(skills.filter(x=>x.status==='manual').map(x=>x.name).join(', ')||'None listed')}</small>`;
    $('buildUnit').oninput=e=>{u.name=e.target.value;summary();};
    panel.querySelectorAll('[data-field]').forEach(input=>input.oninput=()=>{
      u[input.dataset.field]=input.value===''?null:input.valueAsNumber;summary();
    });
    $('buildCopy').onclick=()=>add(structuredClone(u));
    $('buildRemove').onclick=()=>{draft.units.splice(index,1);index=Math.max(0,index-1);render();};
    function changed(){
      delete u.ducats;delete u.glory;
      if(!u.equipment.some(e=>e.id===u.primary))delete u.primary;
      render();
    }
    panel.querySelectorAll('[data-upgrade]').forEach(btn=>btn.onclick=()=>{
      const id=btn.dataset.upgrade,adding=!u.upgrades.includes(id);
      u.upgrades=adding?[...u.upgrades,id]:u.upgrades.filter(x=>x!==id);
      if(id==='up_machinearmour'){
        const from=adding?'eq_reinforcedarmour':'eq_machinearmour';
        const replacement=adding?'eq_machinearmour':'eq_reinforcedarmour';
        const armour=u.equipment.find(e=>e.id===from);
        if(armour&&!u.equipment.some(e=>e.id===replacement))armour.id=replacement;
      }
      changed();});
    if($('buildGun')){
      $('buildGun').value=u.primary||'';
      $('buildGun').onchange=e=>{if(e.target.value)u.primary=e.target.value;else delete u.primary;summary();};
    }
    function equip(id){
      const slot=u.equipment.find(e=>e.id===id);
      const manual=library.find(x=>x.id===id);
      if(slot)slot.quantity++;else u.equipment.push({id,quantity:1,...(manual?{manual:structuredClone(manual)}:{})});
      changed();
    }
    $('manualSave').onclick=()=>{
      try{
        if(libraryError)throw Error('Cannot read the manual library. Existing data preserved.');
        const id='local_'+Array.from(crypto.getRandomValues(new Uint32Array(3)),n=>n.toString(36)).join('-');
        const entry={id,name:$('manualName').value.trim(),category:$('manualKind').value,
          ducats:$('manualD').valueAsNumber,glory:$('manualG').valueAsNumber};
        b.localItem(entry);
        if(library.some(x=>x.name.toLowerCase()===entry.name.toLowerCase()))throw Error('Already saved. Select it from the manual library.');
        const next=[...library,entry];
        localStorage.setItem(libraryKey,JSON.stringify(next));library=next;equip(id);
      }catch(e){message(e.message);}
    };
    $('equipItem').onclick=()=>equip($('buildItem').value);
    panel.querySelectorAll('[data-plus]').forEach(btn=>btn.onclick=()=>equip(kit[btn.dataset.plus].id));
    panel.querySelectorAll('[data-minus]').forEach(btn=>btn.onclick=()=>{
      const i=+btn.dataset.minus;
      if(kit[i].id==='eq_machinearmour')u.upgrades=u.upgrades.filter(x=>x!=='up_machinearmour');
      if(--u.equipment[i].quantity===0)u.equipment.splice(i,1);
      changed();
    });
  }
}
