'use strict';
const fs=require('node:fs'),path=require('node:path');

// Only catalogue IDs can register a route. Never resolve a request path on disk.
function artwork(models,root=path.join(__dirname,'../public/assets')){
  const files=new Map(), images={portraits:{},miniatures:{}};
  const ids=new Set(models.map(m=>m.id));
  for(const kind of Object.keys(images)){
    const dir=path.join(root,kind);
    if(!fs.existsSync(dir))continue;
    for(const file of fs.readdirSync(dir,{withFileTypes:true})){
      if(file.name.startsWith('.'))continue;
      const id=path.basename(file.name,'.png');
      if(!file.isFile()||file.name!==id+'.png'||!ids.has(id))throw Error('Unexpected model asset '+kind+'/'+file.name);
      const bytes=fs.readFileSync(path.join(dir,file.name));
      if(bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw Error('Expected PNG: '+file.name);
      const url='/assets/'+kind+'/'+file.name;
      files.set(url,bytes);
      images[kind][id]=url;
    }
  }
  return {files,images};
}
module.exports=artwork;
