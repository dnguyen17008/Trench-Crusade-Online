'use strict';
try{
  const lib=require('../data/library.cjs');
  const c=require('../data/index.cjs');
  const {manual,rules}=require('../data/check.cjs')(c,lib.armouries,require('../public/glossary.js'));
  const {images}=require('../data/art.cjs')(c.models);
  require('../public/builder.js')(c,lib.armouries);
  const detail=process.argv.includes('--details');
  console.log('Loaded packs:',lib.files.join(', ')||'none');
  for(const k of ['factions','variants','models','weapons','battlekit','abilities','keywords','upgrades','presets'])
    console.log(k,c[k].length);
  console.log('Offers',lib.armouries.offers.length,'· Glossary',lib.glossary.length);
  function report(title,ids){
    console.log(title,ids.length);
    if(detail&&ids.length)console.log('  '+ids.join(', '));
  }
  for(const status of ['supported','profile','manual','metadata','optional','excluded'])
    report('Rules marked '+status,rules.filter(r=>r.status===status).map(r=>r.id));
  report('Manual-only item IDs (check for typos)',manual);
  for(const kind of Object.keys(images))report('Without custom '+kind,c.models.filter(m=>!images[kind][m.id]).map(m=>m.id));
  console.log('Library checks passed. Run npm test for gameplay coverage.');
}catch(e){
  console.error('Library check failed:',e.message);
  process.exitCode=1;
}
