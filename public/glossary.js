(function(root,factory){
  if(typeof module==='object')module.exports=factory(require('../data/library.cjs').glossary);
  else root.RuleGlossary=factory(/*GLOSSARY_DATA*/null);
})(typeof globalThis!=='undefined'?globalThis:this,records=>{
  'use strict';
  const categories=new Set(['keyword','ability','upgrade','equipment','special-action','warband']);
  const reviews=new Set(['legacy-unverified','project-planned','project-approved','reviewed']);
  const normalize=value=>typeof value==='string'?value.trim().toLowerCase():'';
  const byId=new Map(),byName=new Map();
  if(!Array.isArray(records))throw Error('Glossary must be an array.');
  const entries=Object.freeze(records.map(raw=>{
    const {id,name,category,description,review,reviewSource,reviewNote,implementationNote,variantIds=[],aliases=[]}=raw;
    const validText=x=>typeof x==='string'&&x.trim().length>0;
    if(typeof id!=='string'||!/^[a-z][a-z0-9_]*$/.test(id)||!validText(name)||!categories.has(category)||
       !validText(description)||!reviews.has(review)||
       (review==='reviewed'||reviewSource!==undefined)&&!validText(reviewSource)||
       reviewNote!==undefined&&!validText(reviewNote)||implementationNote!==undefined&&!validText(implementationNote)||
       !Array.isArray(aliases)||!aliases.every(validText)||!Array.isArray(variantIds)||!variantIds.every(validText))
      throw Error('Invalid glossary entry: '+id);
    if(byId.has(id))throw Error('Duplicate glossary ID: '+id);
    const entry=Object.freeze({id,name,category,description,review,
      ...(reviewSource?{reviewSource}:{}),...(reviewNote?{reviewNote}:{}),
      ...(implementationNote?{implementationNote}:{}),variantIds:Object.freeze([...variantIds]),aliases:Object.freeze([...aliases])});
    byId.set(id,entry);
    for(const label of [name,...aliases]){
      const key=normalize(label);
      if(byName.has(key)&&byName.get(key)!==entry)throw Error('Duplicate glossary name: '+label);
      byName.set(key,entry);
    }
    return entry;
  }));
  function lookup(value){return byId.get(normalize(value))??byName.get(normalize(value));}
  function text(value,legacy=false){
    const entry=lookup(value);
    return legacy?(entry?.implementationNote??entry?.description):entry?.description;
  }
  function variant(id){return entries.filter(entry=>entry.variantIds.includes(id));}
  function search(query){
    const q=normalize(query);
    return entries.filter(e=>[e.name,e.id,e.category,e.description,...e.aliases].some(value=>normalize(value).includes(q)));
  }
  return Object.freeze({entries,lookup,text,variant,search});
});
