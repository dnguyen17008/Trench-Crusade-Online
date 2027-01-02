(function(root,factory){const api=factory(typeof module==='object'?require('./glossary.js'):root.RuleGlossary);if(typeof module==='object')module.exports=api;else root.Geometry=api;})(typeof globalThis!=='undefined'?globalThis:this,glossary=>{
 const W=48,H=48,EPS=1e-8,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const boardHeight=s=>s.relicHunt?.height??(s.high?36:H),zone=s=>s.relicHunt?.zone??(s.high?10:6);
 const lookoutAt=(p,s)=>s.terrain.some(t=>t.lookout&&inside(p,t)&&level(p,s)===t.z);
 const ledgePiece=t=>t.kind==='platform'&&(t.z===3||t.z===6);
 const contact=.35;
 const inBounds=(p,t)=>p.x>=t.x-EPS&&p.x<=t.x+t.w+EPS&&p.y>=t.y-EPS&&p.y<=t.y+t.h+EPS;
 const segmentDist=(p,a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,f=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);return Math.hypot(p.x-a.x-f*dx,p.y-a.y-f*dy);};
 const edgeDist=(p,t)=>t.vertices?Math.min(...t.vertices.map((a,i)=>segmentDist(p,a,t.vertices[(i+1)%t.vertices.length]))):Math.min(p.x-t.x,t.x+t.w-p.x,p.y-t.y,t.y+t.h-p.y);
 function inside(p,t){
   if(!inBounds(p,t))return false;
   if(!t.vertices)return true;
   let hit=false;
   for(let i=0,j=t.vertices.length-1;i<t.vertices.length;j=i++){
     const a=t.vertices[j],b=t.vertices[i];
     if(segmentDist(p,a,b)<EPS)return true;
     if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)hit=!hit;
   }
   return hit;
 }
 const rectDist=(p,t)=>inside(p,t)?0:t.vertices?edgeDist(p,t):Math.hypot(p.x-clamp(p.x,t.x,t.x+t.w),p.y-clamp(p.y,t.y,t.y+t.h));
 const circleRect=(p,r,t)=>rectDist(p,t)<r-EPS;
 const ground=(p,s)=>Math.min(0,...s.terrain.filter(t=>t.kind==='pit'&&inside(p,t)).map(t=>t.z));
 const surface=(p,s)=>Math.max(ground(p,s),...s.terrain.filter(t=>t.kind==='platform'&&inside(p,t)).map(t=>t.z||0));
 const level=(u,s)=>Number.isFinite(u.z)?u.z:surface(u,s);
 const height=u=>u.status==='Down'?Math.min(u.bodyHeight||1.5,.35):u.bodyHeight||1.5;
 const baseRange=(a,b,s)=>Math.hypot(Math.max(0,dist(a,b)-a.r-b.r),s?level(a,s)-level(b,s):(a.z||0)-(b.z||0));
 function rectClip(a,b,t){let lo=0,hi=1;for(const [p,d,min,max] of [[a.x,b.x-a.x,t.x,t.x+t.w],[a.y,b.y-a.y,t.y,t.y+t.h]]){if(Math.abs(d)<EPS){if(p<min||p>max)return null;}else{let x=(min-p)/d,y=(max-p)/d;if(x>y)[x,y]=[y,x];lo=Math.max(lo,x);hi=Math.min(hi,y);if(lo>hi)return null;}}return [lo,hi];}
 function intervals(a,b,t){
   const box=rectClip(a,b,t);
   if(!box)return [];
   if(!t.vertices)return [box];
   const dx=b.x-a.x,dy=b.y-a.y,ts=[0,1];
   for(let i=0;i<t.vertices.length;i++){
     const p=t.vertices[i],q=t.vertices[(i+1)%t.vertices.length],ex=q.x-p.x,ey=q.y-p.y;
     const cross=dx*ey-dy*ex;
     if(Math.abs(cross)<EPS)continue;
     const x=p.x-a.x,y=p.y-a.y,f=(x*ey-y*ex)/cross,g=(x*dy-y*dx)/cross;
     if(f>=-EPS&&f<=1+EPS&&g>=-EPS&&g<=1+EPS)ts.push(clamp(f,0,1));
   }
   ts.sort((x,y)=>x-y);
   const out=[];
   for(let i=1;i<ts.length;i++){
     if(ts[i]-ts[i-1]<EPS)continue;
     const f=(ts[i]+ts[i-1])/2;
     if(inside({x:a.x+f*dx,y:a.y+f*dy},t))out.push([ts[i-1],ts[i]]);
   }
   if(!out.length&&inside(a,t)&&inside(b,t))out.push([0,1]);
   return out;
 }
 const clip=(a,b,t)=>{const parts=intervals(a,b,t);return parts.length?[parts[0][0],parts.at(-1)[1]]:null;};
 const hitsRect=(a,b,t)=>!!clip(a,b,t);
 function rayBlocked(a,b,t){if(!t.opaque)return false;const bottom=t.bottom??0,top=t.z??99;return intervals(a,b,t).some(([lo,hi])=>{const z1=a.z+(b.z-a.z)*lo,z2=a.z+(b.z-a.z)*hi;return Math.min(z1,z2)<top-EPS&&Math.max(z1,z2)>bottom+EPS;});}
 // Below-grade sight is blocked by the actual ground around the depression.
 function groundBlocked(a,b,s){
   if(!s.relicHunt||Math.min(a.z,b.z)>=0)return false;
   const cuts=[0,1,...s.terrain.filter(t=>t.kind==='pit').flatMap(t=>intervals(a,b,t).flat())];
   cuts.sort((a,b)=>a-b);
   for(let i=1;i<cuts.length;i++){
     const start=cuts[i-1],end=cuts[i],mid=(start+end)/2;
     if(end-start<EPS)continue;
     if(Math.min(a.z+(b.z-a.z)*start,a.z+(b.z-a.z)*end)<ground(at(a,b,mid),s)-EPS)return true;
   }
   return false;
 }
 function visibility(a,b,s){if(a.id===b.id||b.status==='Out'||a.status==='Out')return {visible:false,clear:0,total:0,cover:false};const eye={x:a.x,y:a.y,z:level(a,s)+height(a)*.85};const samples=[];for(let f of [.22,.55,.9]){samples.push({x:b.x,y:b.y,z:level(b,s)+height(b)*f});for(let k=0;k<12;k++){let angle=k*Math.PI/6;samples.push({x:b.x+Math.cos(angle)*b.r*.7,y:b.y+Math.sin(angle)*b.r*.7,z:level(b,s)+height(b)*f});}}
 const blockers=s.terrain.filter(t=>t.opaque);
 // Solid raised blocks use a single eye-to-upper-body ray. Only low obstacles give cover.
 const eyeOffset=level(a,s)>level(b,s)?Math.min(.5*a.r,dist(a,b)*.5):0;
 const frontEye={...eye,...at(a,b,eyeOffset/Math.max(EPS,dist(a,b)))};
 if(groundBlocked(frontEye,{x:b.x,y:b.y,z:level(b,s)+height(b)*.9},s)||blockers.some(t=>t.kind==='platform'&&rayBlocked(frontEye,{x:b.x,y:b.y,z:level(b,s)+height(b)*.9},t)))
   return {visible:false,clear:0,total:samples.length,cover:false};
 const low=blockers.filter(t=>t.kind!=='platform');let clear=samples.filter(p=>!groundBlocked(eye,p,s)&&!low.some(t=>rayBlocked(eye,p,t))).length;
 const terrainCover=clear>0&&clear<samples.length&&low.some(t=>{
 const z=t.z??99;const hit=clip(a,b,t);return hit&&hit[0]<1-EPS&&hit[1]>EPS&&t.cover!==false&&z-level(b,s)>=.5-EPS&&Math.max(t.w,t.h)>=2*b.r-EPS&&rectDist(b,t)<=b.r+.10&&samples.some(p=>rayBlocked(eye,p,t));});
 return {visible:clear>0,clear,total:samples.length,cover:terrainCover||clear>0&&!!(b.dugIn||b.fortified)};
 }
 function valid(p,u,s){let z=surface(p,s);return p.x>=u.r&&p.x<=W-u.r&&p.y>=u.r&&p.y<=boardHeight(s)-u.r&&!s.terrain.some(t=>t.solid&&t.kind!=='platform'&&(t.z??99)>z+EPS&&(t.bottom||0)<z+height(u)&&circleRect(p,u.r,t))&&!s.models.some(v=>v.id!==u.id&&v.status!=='Out'&&Math.abs(z-level(v,s))<Math.max(height(v),height(u))&&dist(p,v)<u.r+v.r-EPS);}
 const enemies=(u,s)=>s.models.filter(v=>v.side!==u.side&&v.status!=='Out');
 const engagedWith=(u,s)=>u.status==='Out'?[]:enemies(u,s).filter(v=>baseRange(u,v,s)<=1+EPS);
 // Relic Hunt permits at most a base radius of overhang: an elevated
 // base's centre must be on a walkable surface, and its rim cannot penetrate
 // a taller structure. Ground and below-grade bases retain full support.
 function relicSupported(p,u,s){
   const z=surface(p,s),r=u.r;
   if(s.terrain.some(t=>t.kind==='platform'&&t.z>z+1+EPS&&!t.bridge&&circleRect(p,r,t)))return false;
   if(z>0)return true;
   const pit=s.terrain.find(t=>t.kind==='pit'&&inside(p,t));
   if(pit)return edgeDist(p,pit)>=r-EPS;
   return !s.terrain.some(t=>t.kind==='pit'&&circleRect(p,r,t));
 }
 const supported=(p,u,s)=>s.relicHunt?relicSupported(p,u,s):!s.terrain.some(t=>ledgePiece(t)&&
    (inside(p,t)? Math.min(p.x-t.x,p.y-t.y,t.x+t.w-p.x,t.y+t.h-p.y)<u.r-EPS:circleRect(p,u.r,t)));
 const at=(a,b,f)=>({x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f});
 // Transit may cross allies and low cover. A resting base needs a single
 // supporting surface and must clear every occupied footprint.
 function finalPosition(p,u,s){
   const z=surface(p,s);
   if(s.relicHunt)return Number.isFinite(p.x)&&Number.isFinite(p.y)&&(p.z===undefined||p.z===z)&&valid(p,u,s)&&supported(p,u,s)&&
     !s.terrain.some(t=>t.kind==='cover'&&t.z>z&&t.bottom<=z+height(u)&&circleRect(p,u.r,t));
   return Number.isFinite(p.x)&&Number.isFinite(p.y)&&(p.z===undefined||p.z===z)&&valid(p,u,s)&&
     !s.terrain.some(t=>{
       if(t.kind==='cover')return t.z>z&&circleRect(p,u.r,t);
       if(t.kind!=='platform'||t.z<z||!t.z)return false;
       return inside(p,t)?Math.min(p.x-t.x,t.x+t.w-p.x,p.y-t.y,t.y+t.h-p.y)<u.r-EPS:circleRect(p,u.r,t);
     });
 }
 // Small pointer errors can snap to a tangent, never across a surface.
 function sorrowPath(m,s,distance,points,cross){
   // A forced Move can break engagement, including for models with No Retreat.
   return planMove(m,points,distance,s,cross?'risk':'safe',false,'retreatForced');
 }
 function placementSnap(p,u,s){
   const z=surface(p,s),r=u.r;
   let best=null,limit=contact+EPS;
   function consider(x,y){
     const q={x,y,z},d=dist(p,q);
     if(d<limit&&finalPosition(q,u,s)){best=q;limit=d;}
   }
   consider(clamp(p.x,r,W-r),clamp(p.y,r,boardHeight(s)-r));
   if(!limit)return best;
   function tangent(v,radius){
     const d=dist(p,v);
     if(d>EPS&&d<radius)consider(v.x+(p.x-v.x)*radius/d,v.y+(p.y-v.y)*radius/d);
   }
   for(const v of s.models)if(v.id!==u.id&&v.status!=='Out')tangent(v,r+v.r);
   for(const t of s.terrain){
     if(t.kind==='platform'&&inside(p,t))consider(clamp(p.x,t.x+r,t.x+t.w-r),clamp(p.y,t.y+r,t.y+t.h-r));
     else if(t.solid||t.kind==='platform'||t.kind==='cover')
       tangent({x:clamp(p.x,t.x,t.x+t.w),y:clamp(p.y,t.y,t.y+t.h)},r);
   }
   return best;
 }
 function detour(u,points,s){
   // Short polygonal arcs outside enemy engagement circles. Each chord costs movement.
   const out=[];let from=u;
   for(const dest of points){
     const obstacles=enemies(u,s).filter(v=>Math.abs(level(v,s)-level(u,s))<EPS);
     function route(a,b,depth){
       const d=dist(a,b);
       if(depth>4||d<EPS)return [b];
       for(const v of obstacles){
         const r=u.r+v.r+1,da=dist(a,v),db=dist(b,v);
         if(da<=r||db<=r)continue;
         const f=clamp(((v.x-a.x)*(b.x-a.x)+(v.y-a.y)*(b.y-a.y))/(d*d),0,1);
         if(dist(v,at(a,b,f))>r+.001)continue;
         const angle=p=>Math.atan2(p.y-v.y,p.x-v.x);
         const choices=[];
         for(const sign of [-1,1]){
           const start=angle(a)+sign*Math.acos(r/da),end=angle(b)-sign*Math.acos(r/db);
           const arc=((end-start)*sign+2*Math.PI)%(2*Math.PI);if(arc>Math.PI+.1)continue;
           const n=Math.max(1,Math.ceil(arc/.2)),pts=[];
           for(let i=0;i<=n;i++){
             const t=start+sign*arc*i/n;
             pts.push({x:v.x+(r+.025)*Math.cos(t),y:v.y+(r+.025)*Math.sin(t)});
           }
           if(pts.some(p=>p.x<u.r||p.y<u.r||p.x>W-u.r||p.y>boardHeight(s)-u.r||!supported(p,u,s)||surface(p,s)!==level(u,s)||obstacles.some(o=>dist(o,p)<=o.r+u.r+1)))continue;
           choices.push({pts,len:dist(a,pts[0])+arc*r+dist(b,pts.at(-1))});
         }
         if(!choices.length)continue;
         const q=choices.sort((a,b)=>a.len-b.len)[0].pts;
         return [...route(a,q[0],depth+1),...q.slice(1),...route(q.at(-1),b,depth+1)];
       }
       return [b];
     }
     out.push(...route(from,dest,0));from=dest;
   }
   return out;
 }
 // Clamp near misses to a walkable edge and route shallow corner cuts around it.
 function edgeRoute(u,points,s,mode){
   if(!s.cap||mode==='charge'||mode==='flatCharge')return points;
   const blocks=s.terrain.filter(t=>ledgePiece(t)&&!t.vertices);
   const out=[];let start=u;
   const r=u.r+.001,margin=.18;
   for(const point of points){
     let q={...point};
     for(const t of blocks){
       const L=t.x,R=L+t.w,T=t.y,B=T+t.h;
       if(inside(start,t)){
         // A deliberate approach to the painted edge also requests a jump.
         // Preserve the snap for travel parallel to the rim and for waypoints.
         const towardRim=mode==='walk'&&point===points.at(-1)&&
           [[start.x-L,q.x-L],[R-start.x,R-q.x],[start.y-T,q.y-T],[B-start.y,B-q.y]]
             .some(([from,to])=>to<=EPS&&from-to>dist(start,q)*.4);
         if(!towardRim&&(rectDist(q,t)<=margin||mode==='retreat'))
           q={x:clamp(q.x,L+r,R-r),y:clamp(q.y,T+r,B-r)};
         continue;
       }
       const depth=Math.min(q.x-L,R-q.x,q.y-T,B-q.y);
       if(depth>margin&&mode!=='retreat')continue;
       if(depth>=-r&&rectDist(q,t)>=u.r-EPS)continue;
       if(depth>=-r&&rectDist(q,t)>EPS){
         // Preserve the bearing around a corner instead of pushing onto a distant face.
         const x=clamp(q.x,L,R),y=clamp(q.y,T,B),k=r/rectDist(q,t);
         q={x:x+(q.x-x)*k,y:y+(q.y-y)*k};
       }else if(depth>=-r){
         const sides=[[q.x-L,'x',L-r],[R-q.x,'x',R+r],[q.y-T,'y',T-r],[B-q.y,'y',B+r]];
         const [,axis,value]=sides.sort((a,b)=>a[0]-b[0])[0];
         q[axis]=value;
       }
       const hull={x:L-r+.002,y:T-r+.002,w:t.w+2*r-.004,h:t.h+2*r-.004};
       const segment=clip(start,q,hull);
       if(depth>=-r&&q.x!==clamp(q.x,L,R)&&q.y!==clamp(q.y,T,B))continue;
       if(!segment||segment[1]*dist(start,q)<.025)continue;
       const corners=[{x:L-r,y:T-r},{x:R+r,y:T-r},{x:L-r,y:B+r},{x:R+r,y:B+r}];
       const clear=(a,b)=>{const hit=clip(a,b,hull);return !hit||hit[1]*dist(a,b)<.025;};
       const corner=corners.filter(c=>clear(start,c)&&clear(c,q)&&c.x>=u.r&&c.x<=W-u.r&&c.y>=u.r&&c.y<=boardHeight(s)-u.r)
         .sort((a,b)=>dist(start,a)+dist(a,q)-dist(start,b)-dist(b,q))[0];
       if(corner){out.push(corner);start=corner;}
     }
     out.push(q);start=q;
   }
   return out;
 }
 function relicDrops(u,s,retreat){
   if(retreat!==!!engagedWith(u,s).length)return [];
   const out=[],budget=reach(u);
   for(let i=0;i<16;i++){
     const angle=i*Math.PI/8,point={x:clamp(u.x+Math.cos(angle)*(budget+2*u.r),u.r,W-u.r),y:clamp(u.y+Math.sin(angle)*(budget+2*u.r),u.r,boardHeight(s)-u.r)};
     const method=retreat?'safe':'risk',p=planMove(u,[point],budget,s,method,false,retreat?'retreatCross':'walk'),c=p.crossing;
     if(!c||c.up||engagedWith({...u,...c.landing},s).length)continue;
     if(out.some(x=>dist(x.landing,c.landing)<.5))continue;
     out.push({name:'Edge '+(i+1),landing:c.landing,cost:budget-c.remaining-c.price,used:budget-c.remaining,path:[u,c.before,c.landing]});
   }
   return out.sort((a,b)=>a.cost-b.cost);
 }
 function relicReach(m,r,s){return r.claimedTurn!==s.turn&&baseRange(m,{...r,r:0},s)<=1+EPS&&visibility(m,{...r,id:r.id,r:0,bodyHeight:.4,status:'Ready'},s).visible;}
 function jumps(u,s){
   if(s.relicHunt)return relicDrops(u,s,false);
   const t=s.terrain.find(t=>ledgePiece(t)&&inside(u,t)&&level(u,s)===t.z);
   if(!t||!s.cap||engagedWith(u,s).length)return [];
   const options=[],budget=reach(u);
   for(const [name,axis,edge,sign] of [['West','x',t.x,-1],['East','x',t.x+t.w,1],['North','y',t.y,-1],['South','y',t.y+t.h,1]]){
     const along=axis==='x'?'y':'x',extent=axis==='x'?t.h:t.w;
     const approach=Math.max(0,Math.abs(u[axis]-edge)-u.r);
     if(approach>budget+EPS||edge+sign*u.r<u.r-EPS||edge+sign*u.r>W-u.r+EPS)continue;
     // Look for the nearest clear landing along this face if the normal is occupied.
     for(let step=0;step<=Math.ceil(budget*8);step++){
       const shift=Math.ceil(step/2)*.25*(step%2?1:-1),side=u[along]+shift;
       const cost=Math.hypot(approach,shift);
       if(cost>budget+EPS||side<t[along]+u.r-EPS||side>t[along]+extent-u.r+EPS)continue;
       const lip={[axis]:edge-sign*u.r,[along]:side,z:t.z};
       const landing={[axis]:edge+sign*u.r,[along]:side};
       landing.z=surface(landing,s);
       if(!finalPosition(lip,u,s)||!finalPosition(landing,u,s)||landing.z>=t.z)continue;
       if(enemies(u,s).some(v=>baseRange({...u,...landing},v,s)<=1+EPS))continue;
       const walk=planMove(u,[lip],budget,s,'safe',false,'retreat');
       if(dist(walk,lip)>.003)continue;
       options.push({name,landing,cost});break;
     }
   }
   return options.sort((a,b)=>a.cost-b.cost);
 }
 // Price the approach and vertical step first. Only spend the balance on
 // the requested platform, stopping before another edge or enemy.
 function ascent(u,points,budget,s,method){
   const approach=planMove(u,points,budget,s,method),c=approach.crossing;
   if(!c?.up)return null;
   const dest=points.at(-1),top=s.terrain.find(t=>t.kind==='platform'&&inside(c.landing,t)&&inside(dest,t)&&ledgePiece(t));
   if(!top&&!s.relicHunt)return null;
   const goal=s.relicHunt?dest:{x:clamp(dest.x,top.x+u.r,top.x+top.w-u.r),y:clamp(dest.y,top.y+u.r,top.y+top.h-u.r)};
   const walk=planMove({...u,...c.landing},[goal],c.remaining,s,'safe',true);
   const end={x:walk.x,y:walk.y,z:walk.z};
   const remaining=Math.max(0,c.remaining-walk.used);
   const path=approach.path.slice(0,approach.path.indexOf(c.landing)).concat(walk.path);
   return {...end,path,used:budget-remaining,remaining,before:c.before,landing:c.landing,walk:walk.used,
     reason:dist(end,goal)>.025?'Stops short of requested point':'Destination reached'};
 }
 function placement(u,points,budget,s){
   const base=planMove(u,points,budget,s,'safe',true);
   if(!base.ledge?.up)return base;
   const risk=ascent(u,points,budget,s,'risk');
   if(!risk)return base;
   if(base.ledge.lookout)return {...risk,ascent:true,lookout:true};
   return {...risk,ascent:true,safe:ascent(u,points,budget,s,'safe')};
 }
 // A Retreat may leave the zones it started in. Pay the applicable descent price
 // in addition to any travel to the lip. Both endpoints must fit.
 function retreatDrops(u,s){
   if(s.relicHunt)return relicDrops(u,s,true);
   const t=s.terrain.find(t=>t.kind==='platform'&&inside(u,t)&&u.z===t.z&&ledgePiece(t));
   const budget=reach(u),options=[];
   const price=t?.lookout?3:6;
   if(!t||budget<price||!engagedWith(u,s).length)return options;
   for(const [name,axis,edge,sign] of [['West','x',t.x,-1],['East','x',t.x+t.w,1],['North','y',t.y,-1],['South','y',t.y+t.h,1]]){
     const along=axis==='x'?'y':'x',extent=axis==='x'?t.h:t.w;
     const side=clamp(u[along],t[along]+u.r,t[along]+extent-u.r);
     const lip={[axis]:edge-sign*u.r,[along]:side,z:t.z};
     const landing={[axis]:edge+sign*u.r,[along]:side};
     landing.z=surface(landing,s);
     const gap=Math.max(0,Math.abs(u[axis]-edge)-u.r);
     if(gap>budget-price+contact+EPS||landing.z>=t.z||!supported(landing,u,s)||
        !finalPosition(landing,u,s)||engagedWith({...u,...landing},s).length)continue;
     let approach={used:0,path:[u]};
     if(gap>contact+EPS||Math.abs(u[along]-side)>.25){
       approach=planMove(u,[lip],budget-price,s,'safe',false,'retreat');
       if(dist(approach,lip)>.003||!finalPosition(lip,u,s))continue;
     }
     options.push({name,axis,edge,sign,landing,used:approach.used+price,path:[...approach.path,landing]});
   }
   return options;
 }
 function retreatPlan(u,point,s){
   const budget=reach(u);
   // Resolve reactions before the owner commits to a crossing.
   if(surface(point,s)!==level(u,s)){
     const cross=method=>planMove(u,[point],budget,s,method,false,'retreatCross').crossing;
     const risk=cross('risk');
     if(risk&&!engagedWith({...u,...risk.landing},s).length){
       const safe=cross('safe');
       const {before,landing,up,remaining,price}=risk;
       return {...landing,path:[u,before,landing],used:budget-remaining,
         retreatEdge:{before,up,lookout:risk.lookout,remaining:remaining+price,riskyBefore:before,riskyEnd:landing,
           riskLeft:remaining,safeEnd:safe?.landing,safeLeft:safe?.remaining}};
     }
   }
   const direct=planMove(u,[point],budget,s,'safe',false,'retreat');
   if(!engagedWith({...u,...direct},s).length||dist(u,point)<EPS)return direct;
   // A slightly diagonal side drag can run straight into a touching base.
   // Try a tangent first, keeping every step inside the original allowance.
   for(const v of engagedWith(u,s)){
     const d=dist(u,v);
     if(d<EPS||baseRange({...u,...point},v,s)<=1+EPS)continue;
     const dx=(u.y-v.y)/d,dy=(v.x-u.x)/d;
     const lateral=dx*(point.x-u.x)+dy*(point.y-u.y);
     if(Math.abs(lateral)<u.r+v.r)continue;
     const shift=Math.sign(lateral)*Math.min(Math.abs(lateral),u.r+v.r+.1);
     const bend={x:u.x+dx*shift,y:u.y+dy*shift};
     const around=planMove(u,[bend,point],budget,s,'safe',false,'retreat');
     if(!engagedWith({...u,...around},s).length)return around;
   }
   return direct;
 }
 // The client and server use the same capped path. Only the server commits it.
 function previewMove(u,point,s,action){
   const retreat=action==='Disengage'&&!s.resume,budget=s.resume?.remaining??reach(u);
   const plan=retreat?retreatPlan(u,point,s):placement(u,[point],budget,s);
   const model={...u,x:plan.x,y:plan.y,z:plan.z};
   const engaged=engagedWith(model,s);
   const legal=retreat?(!!plan.retreatEdge||plan.used>0)&&!engaged.length:!!plan.ledge||plan.used>=.001;
   const targets=enemies(u,s).map(v=>{
     const a=attackInfo(model,v,s),before=visibility(u,v,s).visible;
     return {v,...a,lost:before&&!a.visible,gained:!before&&a.visible};
   });
   return {model,plan,budget,legal,targets};
 }
 function exits(u,s){
   const moves=[],budget=reach(u),foes=engagedWith(u,s);
   if(!foes.length)return moves;
   // Intersect each direction with the far side of every engagement circle.
   // A small margin keeps the suggested base strictly beyond 1 inch.
   for(let i=0;i<24;i++){
     const dx=Math.cos(i*Math.PI/12),dy=Math.sin(i*Math.PI/12);
     const nearest=Math.max(...foes.map(v=>{
       const x=v.x-u.x,y=v.y-u.y,k=x*dx+y*dy;
       const r2=(u.r+v.r+1.04)**2-(level(v,s)-level(u,s))**2;
       return k+Math.sqrt(Math.max(0,k*k+r2-x*x-y*y));
     }));
     for(const distance of [Math.min(nearest,budget),budget]){
       const point={x:clamp(u.x+distance*dx,u.r,W-u.r),y:clamp(u.y+distance*dy,u.r,boardHeight(s)-u.r)};
       const end=retreatPlan(u,point,s);
       if(end.retreatEdge)continue;
       if(!end.used||engagedWith({...u,...end},s).length)continue;
       if(!moves.some(v=>dist(v,end)<.55))moves.push({x:end.x,y:end.y,z:end.z,point});
       break;
     }
   }
   return moves;
 }
 const partner=m=>m?.fireteamPartner??m?.houndPartner;
 const noRetreat=m=>m?.variant==='red'||m?.abilities?.includes('No Retreat');
 const bathPrice=(target,p)=>target.status==='Down'||p.concentrated?3:6;
 const openGround=(m,s)=>!m.z&&!s.terrain.some(t=>circleRect(m,m.r,t));
 const equipped=(m,id)=>m.equipment?.some(e=>e.id===id&&!m.consumed?.includes(e.instanceId));
 const shockCharge=m=>chargeDie(m)===6&&hasTrait(m,'Shock Charge')&&!capped(m);
 const chargeDie=m=>m.equipment?.some(e=>e.id==='eq_machinearmour')?3:6;
 function needed(a,b,s,method){
   const reaches=die=>{
     const plan=chargePath(a,b,s,capped(a)?Math.min(6,reach(a)):Math.min(12,reach(a)+die),method);
     return baseRange({...a,...plan},b,s)<=1+EPS;
   };
   const max=chargeDie(a);
   if(!reaches(max))return null;
   for(let die=1;die<max;die++)if(reaches(die))return die;
   return max;
 }
 function planMove(u,points,budget,s,method='safe',askUp=false,mode='walk'){
   // Recover slightly overhanging placements before testing the first step.
   if(s.cap&&!s.relicHunt&&u.z>0&&!supported(u,u,s)){
     const t=s.terrain.find(t=>t.kind==='platform'&&inside(u,t)&&ledgePiece(t));
     if(t){
       const q={...u,x:clamp(u.x,t.x+u.r,t.x+t.w-u.r),y:clamp(u.y,t.y+u.r,t.y+t.h-u.r)};
       if(valid(q,q,s)&&supported(q,q,s))u=q;
     }
   }
   const engaged=engagedWith(u,s),other=enemies(u,s).filter(v=>!engaged.includes(v));
   // Legacy edge placements can be slightly overhung or overlapping.
   // Let the base slide parallel to the edge until it can sit fully on top.
   const recovering=!s.relicHunt&&mode==='retreat'&&u.z>0&&!supported(u,u,s);
   const touching=mode.startsWith('retreat')?engaged.filter(v=>dist(u,v)<u.r+v.r-EPS):[];
   const transit={...s,models:enemies(u,s).filter(v=>!touching.includes(v))};
   let p={x:u.x,y:u.y,z:level(u,s)},used=0,path=[p],crossing=null,ledge=null;
   let last={p,used,length:1},reason='Destination reached';
   const clear=q=>valid(q,u,transit)&&
     touching.every(v=>dist(q,v)+EPS>=Math.min(dist(p,v),u.r+v.r))&&!other.some(v=>baseRange({...u,...q},v,s)<=1+EPS)&&
     (mode.startsWith('retreat')||!engaged.some(v=>baseRange({...u,...q},v,s)>1+EPS));
   const save=()=>{if(finalPosition(p,u,s))last={p,used,length:path.length};};
   const route=edgeRoute(u,mode==='walk'&&!engaged.length?detour(u,points,s):points.slice(),s,mode);
   if(recovering&&route.length){
     const t=s.terrain.find(t=>t.kind==='platform'&&inside(u,t)&&t.z===u.z);
     if(t){
       const axis=Math.min(u.x-t.x,t.x+t.w-u.x)<u.r?'y':'x';
       const shift=route[0][axis]-u[axis];
       if(Math.abs(shift)>.01)route.unshift({x:u.x,y:u.y,[axis]:u[axis]+Math.sign(shift)*Math.min(Math.abs(shift),u.r*2)});
     }
   }
   outer:for(const target of route){
     const d=dist(p,target);if(d<EPS)continue;
     const origin=p,n=Math.ceil(d/.025);
     for(let i=1;i<=n;i++){
       let next=at(origin,target,i/n);next.z=surface(next,s);
       if(s.relicHunt){
         // Keep the existing shared 6″/3″ ledge budget and pending-roll result,
         // but locate a real supported landing along the requested route.
         const supportedNext=supported(next,u,s);
         const dz=next.z-p.z;
         if(!supportedNext||Math.abs(dz)>1+EPS){
           const dx=(target.x-origin.x)/d,dy=(target.y-origin.y)/d;
           let landing=null;
           for(let step=.025;step<=2*u.r+.30;step+=.025){
             const q={x:next.x+dx*step,y:next.y+dy*step};q.z=surface(q,s);
             if(q.z===p.z||!finalPosition(q,u,s)||!clear(q))continue;
             if(s.terrain.some(t=>t.solid&&t.z>Math.max(p.z,q.z)+EPS&&(t.bottom??0)<Math.max(p.z,q.z)+height(u)&&hitsRect(p,q,t)))continue;
             landing=q;break;
           }
           if(!landing){reason='Base needs a clear supported landing';break outer;}
           const up=landing.z>p.z,risky=method==='risk',price=up?(risky?3:6):method==='drop'||risky?0:6;
           if(crossing||mode==='retreat'||mode==='flatCharge'){reason='Elevation boundary';break outer;}
           if(askUp){ledge={up,lookout:false,remaining:Math.max(0,budget-used)};reason='Stop at ledge';break outer;}
           if(used+price>budget+EPS){reason='Stop at ledge · need '+price+'″';break outer;}
           // Only a short ledge crossing is exempt from horizontal travel.
           crossing={up,risky,lookout:false,before:p,landing,price,remaining:Math.max(0,budget-used-price)};
           used+=price;p=landing;path.push(p);save();
           if(mode==='retreatForced'&&risky){reason='Stop for check';break outer;}
           if((target.x-p.x)*dx+(target.y-p.y)*dy>EPS){const j=route.indexOf(target);route.splice(j+1,0,{...target});}
           continue outer;
         }
       }
       const edge=!s.relicHunt&&s.cap&&s.terrain.find(t=>ledgePiece(t)&&
         (p.z===0?circleRect(next,u.r,t):inside(p,t)&&(!inside(next,t)||(!supported(next,u,s)&&!(recovering&&!supported(p,u,s))))));
       if(edge){
         const t=edge,r=u.r;
         let landing={x:clamp(next.x,t.x+r,t.x+t.w-r),y:clamp(next.y,t.y+r,t.y+t.h-r),z:t.z};
         if(p.z>0){
           const sides=[[next.x-t.x,'x',t.x-r],[t.x+t.w-next.x,'x',t.x+t.w+r],[next.y-t.y,'y',t.y-r],[t.y+t.h-next.y,'y',t.y+t.h+r]];
           const [,axis,value]=sides.sort((a,b)=>a[0]-b[0])[0];landing[axis]=value;
           landing.z=surface(landing,s);
         }
         const up=landing.z>p.z;
         if(crossing||mode==='retreat'||mode==='flatCharge'){reason='Elevation boundary';break outer;}
         if(!finalPosition(p,u,s)&&!(['retreatCross','retreatForced'].includes(mode)&&used===0)){reason='Need clear space at the ledge';break outer;}
         // Forgive a small initial gap, but never waive travel along a wall.
         const gap=p.z>0?Math.min(u.x-t.x,t.x+t.w-u.x,u.y-t.y,t.y+t.h-u.y)-u.r:rectDist(u,t)-u.r;
         if(mode!=='charge'&&gap<=contact+EPS&&used<=Math.max(0,gap)+.026)used=0;
         if(askUp&&(up||method!=='risk')){
           ledge={up,lookout:!!t.lookout,remaining:used<=.026?budget:Math.max(0,budget-used)};
           reason='Stop at ledge';break outer;
         }
         const risky=method==='risk'&&!(t.lookout&&up);
         const price=t.lookout?(risky?0:3):up?(risky?3:6):method==='drop'||risky?0:6;
         // Edge snapping adds a 0.001″ clearance at waypoints.
         if(up&&mode==='walk'&&budget>=price&&Math.abs(used+price-budget)<.001)used=budget-price;
         if(used+price>budget+EPS&&!(used<=.026&&budget>=price)){reason='Stop at ledge · need '+price+'″';break outer;}

         const legal=q=>clear(q)&&finalPosition(q,u,s);
         if(!legal(landing)&&mode==='walk'){
           const axis=Math.min(Math.abs(next.x-t.x),Math.abs(next.x-t.x-t.w))<
             Math.min(Math.abs(next.y-t.y),Math.abs(next.y-t.y-t.h))?'y':'x';
           // A terrace may be slightly narrower than the upper face. Align the
           // footprint within contact tolerance, never waive an occupied detour.
           const anchor={...landing};
           const align=!up&&!supported(anchor,u,s)&&valid(anchor,u,s)&&clear(anchor)?contact:0;
           const limit=Math.max(align,budget-used-price);
           for(let i=1;i<=Math.ceil(40*limit);i++){
             const shift=Math.ceil(i/2)*.05*(i%2?1:-1);
             const side={...anchor,[axis]:anchor[axis]+shift};
             const extra=Math.abs(shift)<=align+EPS?0:Math.abs(shift);
             if(used+price+extra>budget+EPS)break;
             if(!legal(side))continue;
             const approach={...p,[axis]:p[axis]+shift};
             if(!valid(approach,u,s)||!supported(approach,u,s))continue;
             let ok=true;
             for(let j=1;j<=Math.ceil(Math.abs(shift)*30);j++){
               const q={...at(p,approach,j/Math.ceil(Math.abs(shift)*30)),z:p.z};
               if(!clear(q)||!supported(q,u,s)){ok=false;break;}
             }
             if(ok){landing=side;used+=extra;p=approach;break;}
           }
         }
         if(!legal(landing)){reason='No open landing';break outer;}
         crossing={up,risky,lookout:!!t.lookout,before:p,landing,price,remaining:Math.max(0,budget-used-price)};used=Math.min(budget,used+price);
         path.push(p);p=landing;path.push(p);save();
         if(mode==='retreatForced'&&risky){reason='Stop for check';break outer;}
         if((target.x-p.x)*(target.x-origin.x)+(target.y-p.y)*(target.y-origin.y)>EPS){

           // Continue from the landing rather than charging the base diameter again.
           const j=route.indexOf(target);route.splice(j+1,0,{...target});
         }
         continue outer;
       }
       if(Math.abs(next.z-p.z)>1+EPS){reason='Elevation boundary';break outer;}
       const cost=dist(p,next)*(s.terrain.some(t=>t.kind==='difficult'&&inside(next,t))?2:1);
       if(used+cost>budget+EPS){next=at(p,next,(budget-used)/cost);next.z=surface(next,s);}
       if(!clear(next)){reason=other.some(v=>baseRange({...u,...next},v,s)<=1+EPS)?'Enemy engagement boundary':'Blocked by terrain or board edge';break outer;}
       used=Math.min(budget,used+cost);p=next;save();
       if(used>=budget-EPS&&i<n){reason='Movement allowance reached';break outer;}
     }
     path.push(p);
   }
   if(p!==last.p){p=last.p;used=last.used;path.length=last.length;if(reason!=='Elevation boundary')reason='Stopped before occupied base or terrain';}
   path.push(p);return {...p,used,path,reason,crossing,ledge};
 }
 // Projection shared by targeting previews and authoritative commands.
 const isDog=m=>!!m?.catalogUnit&&m.modelId==='md_trenchcompanion_attack';
 const harnessItem=id=>['eq_grenades','eq_molotovcocktail'].includes(id);
 function loadout(m,close=false,state){
   const choices=[];
   let exemptionUsed=false;
   for(const e of m.equipment||[]){
     if(isDog(m)&&harnessItem(e.id))continue;
     const item=m.profiles?.[e.id];
     if(!item)continue;
     const p=item.profiles.find(x=>['strike','substitute'].includes(x.id)===close);
     if(!p)continue;
     const has=t=>p.traits.includes(t),pistol=has('pistol');
     const sling=pistol&&m.upgrades?.includes('up_gunsblazing');
     const exempt=!exemptionUsed&&has('heavy')&&(e.id==='eq_satchelcharge'&&hasTrait(m,'Battlefield Demolition')||
       close&&p.id==='strike'&&hasTrait(m,'Assault Drill'));
     if(exempt)exemptionUsed=true;
     if(m.consumed?.includes(e.instanceId))continue;
     if(e.id==='eq_bayonet'&&!m.equipment.some(x=>x.id==='eq_boltactionrifle'||x.id==='eq_submachinegun'&&m.modelId==='md_warprophet'))continue;
     const heavy=has('heavy')&&!exempt&&!hasTrait(m,'Strong')&&!hasTrait(m,'Negate Heavy');
     choices.push({...p,...e,name:item.name,hands:close&&hasTrait(m,'Strong')&&!has('cumbersome')?1:p.hands??item.hands,abilities:item.abilities,
       range:p.rangeIn,hit:p.dice,heavy,pistol,sling,assault:has('assault')||!!sling,
       risky:has('risky'),ignoreArmour:has('ignoreArmour'),
       element:elements.find(t=>has(t.toLowerCase()))??(m.gun?.name===item.name?m.gun.element:undefined)});
   }
   if(close&&m.modelId==='md_ecclesiasticprisoner'&&m.abilities.includes('Feeble Flailing')&&!choices.length){
     choices.push({id:'eq_unarmed_nopenalty',name:'Unarmed',instanceId:m.id+':unarmed',hands:0,traits:[],abilities:[],injuryDice:0,hit:0});
   }
   if(close&&isDog(m)&&m.abilities.includes('Teeth and Claws')&&!choices.length&&!m.manualEquipment?.some(e=>e.active&&!e.profile?.range)){
     choices.push({name:'Teeth and Claws',instanceId:m.id+':claws',hands:0,traits:[],abilities:[],injuryDice:0,hit:0});
   }
   if(!close&&state?.active===m.id&&!isDog(m)){
     for(const dog of state.models.filter(x=>isDog(x)&&x.side===m.side&&x.status!=='Out'&&m.harness?.includes(x.id))){
       const equipment=dog.equipment.filter(e=>harnessItem(e.id));
       for(const w of loadout({...m,equipment,profiles:dog.profiles,consumed:dog.consumed,manualEquipment:[]})){
         choices.push({...w,carrier:dog.id});
       }
     }
   }
   // Preserve confirmed manual Companion slots without granting catalog traits.
   for(const [i,x] of (m.manualEquipment||[]).entries()){
     if(isDog(m)&&harnessItem(x.id))continue;
     if(!x.active||!x.profile||Boolean(x.profile.range)===close)continue;
     choices.push({...x.profile,name:'Manual · '+x.name,manual:true,instanceId:m.id+':manual:'+i,
       hands:1,traits:[],abilities:[],shots:x.profile.shots||1});
   }
   return choices;
 }
 function shooting(m,id,state){
   const list=loadout(m,false,state);
   const key=id??(m.volley?m.lastShot?.instanceId:null);
   const gun=key!=null?list.find(x=>x.instanceId===key):
     list.find(x=>available(m,x)&&x.name===m.gun?.name)??list.find(x=>available(m,x))??list[0];
   return gun?{...m,gun,range:gun.range}:m.profiles?{...m,gun:null,range:0}:m;
 }
 function available(m,w){
   if(!m.spent.includes('Shoot'))return true;
   if(m.volley)return m.lastShot?.instanceId===w.instanceId;
   if(m.shootCount!==1)return false;
   return w.abilities.includes('ab_quickbursts')&&m.lastShot?.instanceId===w.instanceId||
     !!(w.sling&&m.pistolNext&&m.lastShot?.instanceId!==w.instanceId);
 }
 const capped=m=>!!m.profiles&&[...loadout(m),...loadout(m,true)].some(w=>w.heavy);
 function blastTargets(s,attacker,center,radius){
   const live=s.models.filter(x=>x.status!=='Out');
   const origin={...center,r:0};
   const direct=live.filter(x=>x.id===center.id||baseRange(origin,x,s)<=radius+EPS&&visibility(x,origin,s).visible);
   return live.filter(x=>direct.includes(x)||x.side===attacker.side&&direct.some(y=>y.side!==x.side&&baseRange(x,y,s)<=1+EPS));
 }
 // A direction intersects each possible elevation sphere at a single horizontal distance.
 function scatterPoints(s,target,distance,degrees){
   const angle=degrees*Math.PI/180;
   const points=[];
   for(const z of new Set([0,...s.terrain.map(t=>t.z)])){
     const d=Math.sqrt(distance**2-(z-level(target,s))**2);
     const x=target.x+Math.cos(angle)*d,y=target.y+Math.sin(angle)*d;
     const point={x,y,z,r:0,id:'scatter',bodyHeight:.01};
     if(x>=0&&x<=W&&y>=0&&y<=boardHeight(s)&&surface(point,s)===z&&visibility(target,point,s).visible)
       points.push(point);
   }
   return points;
 }
 function attackInfo(a,b,s){
   const los=visibility(a,b,s),d=baseRange(a,b,s),long=d>a.range/2+EPS,high=level(a,s)-level(b,s)>=3-EPS;
   const tags=a.gun?.traits||[],cover=los.cover&&!tags.includes('ignoreCover');
   const penalty=long&&!tags.includes('ignoreLongRange')&&!tags.includes('shotgun');
   const mod=(a.ranged||0)+(a.gun?.hit||0)+Number(high)-Number(penalty)-Number(cover)+(a.aimed?2:0)-Number(a.status==='Down');
   return {...los,cover,d,long,penalty,high,inRange:d<=a.range+EPS,mod};
 }
 const elements=['Shrapnel','Gas','Fire'];
 const legacyText=name=>{
   const text=glossary.text(name,true);
   if(!text)throw Error('Missing legacy glossary entry: '+name);
   return text;
 };
 const traits=Object.fromEntries(['Artificial Life','Tough','Strong','Negate Heavy','Heavy','Ignore Armour','Mastery of the Elements','Musical Instrument',...elements]
   .map(name=>[name,legacyText(name)]));
 const elementsFor=(m,weapon,kind)=>[...new Set([weapon?.element,kind==='shoot'?m?.element:null].filter(x=>elements.includes(x)))];
 const negates=(m,x)=>x==='Shrapnel'&&m.combatKeywords?.includes('kw_negate_kw_shrapnel')||hasTrait(m,'Negate '+x)||(x==='Shrapnel'&&hasTrait(m,'Combat Helmet'));
 const hasTrait=(m,name)=>[...(m?.abilities||[]),...(m?.kit||[])].some(x=>x.toLowerCase()===name.toLowerCase());
 const heavy=m=>!!m.gun?.heavy&&!hasTrait(m,'Strong')&&!hasTrait(m,'Negate Heavy');
 const blockedShot=m=>heavy(m)&&m.spent.some(x=>x==='Move'||x==='Dash'||!!m.profiles&&['Charge','Retreat'].includes(x));
 const blockedMove=m=>m.profiles?!!m.lastShot?.heavy:heavy(m)&&m.spent.includes('Shoot');
 function mountTraits(m,id){
   if(id==='eq_submachinegun'&&m.modelId==='md_warprophet')return ['ref_shield_combo','ref_bayonet_lug'];
   if(id==='eq_boltactionrifle')return ['ref_bayonet_lug'];
   if(id==='eq_trenchshield'||id==='eq_trenchpolearm')return ['ref_shield_combo'];
   return [];
 }
 function hands(m){
   // The scoped Prophet SMG has a lug. Its attached bayonet stays selectable.
   const mounted=m.gun?.name==='Submachine Gun'&&mountTraits(m,'eq_submachinegun').includes('ref_bayonet_lug')
     ?m.blades.findIndex(w=>w.name==='Bayonet'):-1;
   const carried=m.blades.filter((_,i)=>i!==mounted);
   return carried.reduce((n,w)=>n+(w.twoHanded?2:1),0)
     -Number(hasTrait(m,'Strong')&&carried.some(w=>w.twoHanded));
 }
 const fanfareRange=4;
 const instrumentSource=m=>m.status!=='Out'&&hasTrait(m,'Musical Instrument');
 // Range is measured between base edges. Draw the boundary to the nearest
 // point of another base, in the bearer's plane, before camera projection.
 const auraRadius=m=>m.r+fanfareRange;
 function threatRange(m,catalog){
   const ranged=[];
   for(const e of m.equipment||[]){
     if(m.consumed?.includes(e.instanceId))continue;
     const item=m.profiles?.[e.id]??catalog?.weapons?.find(w=>w.id===e.id);
     for(const p of item?.profiles||[]){
       if(!['strike','substitute'].includes(p.id)&&p.rangeIn>0&&p.shots>0)ranged.push(p.rangeIn);
     }
   }
   if(!m.catalogUnit||m.manualEquipment?.some(x=>x.active&&x.profile?.range))
     ranged.push(m.gun?.range??(!m.kit?m.range:0));
   for(const item of m.manualEquipment||[])if(item.rangeIn&&!item.areaOnly&&item.category!=='melee'&&item.category!=='melee weapon')ranged.push(item.profile?.range??item.rangeIn);
   return Math.max(0,...ranged.filter(Number.isFinite));
 }
 const music=(m,s)=>s.models.some(v=>v.side===m.side&&instrumentSource(v)&&
   (v.id===m.id||baseRange(m,v,s)<=fanfareRange+EPS));
 const hasKeyword=(m,id)=>!!m.combatKeywords?.includes(id);
 const cleric=m=>m.status!=='Out'&&!!m.catalogUnit&&m.abilities?.includes('Onward, Christian Soldiers!');
 const onward=(m,s)=>hasKeyword(m,'kw_antioch')&&s.models.some(v=>cleric(v)&&v.side===m.side&&baseRange(m,v,s)<=8+EPS);
 const pathSource=m=>m.status!=='Out'&&m.modelId==='md_castigator'&&m.abilities?.includes('Path of Righteousness');
 const pathExempt=(m,s)=>hasKeyword(m,'kw_pilgrim')&&s.models.some(v=>v.side===m.side&&pathSource(v));
 const directedDash=(m,s)=>hasKeyword(m,'kw_pilgrim')&&!hasKeyword(m,'kw_elite')&&!pathExempt(m,s)&&
   !(m.variant==='methodius'&&m.modelId==='md_anchoriteshrine_saintmethodius');
 function moraleCount(side,s){
   const models=s.models.filter(m=>m.side===side);
   const total=s.deployedCount?.[side]??models.length;
   return {ready:models.filter(m=>m.status==='Ready').length,total,threshold:Math.ceil(total/2)};
 }
 const morale=(side,s)=>({leader:Number(s.models.some(m=>m.side===side&&m.status==='Ready'&&hasKeyword(m,'kw_leader'))),
   whip:s.whipDice?.[side]||0});
 // Freeze legal routes at the start of each individual move. Never accept client-computed endpoints.
 function supportRoutes(m,s,dash=false){
   const visible=enemies(m,s).filter(v=>visibility(m,v,s).visible);
   const gap=v=>baseRange(m,v,s),nearest=Math.min(...visible.map(gap));
   const result=[];
   for(const v of visible){
     if(!dash&&gap(v)>nearest+EPS)continue;
     const paths=['safe','risk'].map(method=>dash?planMove(m,[v],reach(m),s,method):chargePath(m,v,s,3,method));
     const distance=q=>gapAfter(m,q,v,s);
     const best=Math.min(...paths.map(distance));
     for(const q of paths){
       if(q.used<EPS&&!q.crossing||distance(q)>=gap(v)-EPS||!finalPosition(q,m,s))continue;
       if(!dash&&distance(q)>best+EPS)continue;
       if(result.some(r=>r.target===v.id&&dist(r.destination,q)<EPS&&r.destination.z===q.z))continue;
       const {x,y,z}=q,edge=q.crossing;
       result.push({target:v.id,destination:{x,y,z},used:q.used,
         ...(edge?.risky?{check:edge.up?'climb':'jump',failure:edge.up?edge.before:edge.landing}:{})});
     }
   }
   return {visible:visible.length,routes:result};
 }
 function gapAfter(m,q,v,s){return baseRange({...m,x:q.x,y:q.y,z:q.z},v,s);}
 function fearPenalty(m,v,s){
   if(!hasKeyword(v,'kw_fear')||hasKeyword(m,'kw_fear')||hasKeyword(m,'kw_negate_kw_fear'))return false;
   return !onward(m,s);
 }
 function treatmentOptions(m,v,s){
   if(!v||v.side!==m.side||v.status==='Out'||baseRange(m,v,s)>1+EPS)return [];
   return [...(v.blood>0?['remove']:[]),...(v.status==='Down'&&v.id!==m.id?['stand']:[])];
 }
 const specialTargets=(name,u,s)=>s.models.filter(v=>v.status!=='Out'&&(
   name==='Hold Your Fire!'?u.status==='Ready'&&v.side!==u.side&&!v.activated&&visibility(u,v,s).visible:
   name==='God is With Us!'?u.status==='Ready'&&v.side===u.side&&v.blessing<6&&baseRange(u,v,s)<=6+EPS:
   name==='Whip of God'?v.side===u.side&&v.id!==u.id&&!combat(u,v,s,true).fight:
   name==='Grind To Dust'?u.status==='Ready'&&v.side!==u.side&&v.status==='Down'&&v.r*50.8<=32+EPS&&
     baseRange(u,v,s)<=1+EPS&&visibility(u,v,s).visible&&(!u.spent.includes('Shoot')||(u.lastShot?.assault??assault(u))):
   name==='Trample'?v.side!==u.side&&v.status==='Down'&&baseRange(u,v,s)<=1+EPS:
   v.side===u.side&&(name!=='Medi-Kit'||treatmentOptions(u,v,s).length>0)&&(v.id===u.id||baseRange(u,v,s)<=(name==='Medi-Kit'?1:6)+EPS)));
 const specialAvailable=(m,name)=>name==='Grind To Dust'?equipped(m,'eq_pistonlegs'):
   name==='Medi-Kit'?hasTrait(m,name):m.abilities?.includes(name);
 const specials={
   'Hold Your Fire!':{mod:0,risky:false,text:glossary.text('ab_holdyourfire')},
   'God is With Us!':{mod:0,risky:true,text:glossary.text('ab_godiswithus')},
   'Fortify':{mod:0,risky:true,text:glossary.text('ab_fortifyeng')},
   'Grind To Dust':{mod:0,risky:false,text:glossary.text('ab_grindtodust')},
   'Trample':{mod:0,risky:false,text:legacyText('Trample')},
   'Medi-Kit':{mod:0,risky:true,text:legacyText('Medi-Kit')},
   'Puppet Master':{mod:0,risky:true,text:legacyText('Puppet Master')},
   'Laying On Hands':{mod:0,risky:false,text:legacyText('Laying On Hands')},
   'Enforced Orthodoxy':{mod:1,risky:true,text:glossary.text('ab_enforcedorthodoxy')},
   'Loudspeakers':{mod:2,risky:true,text:glossary.text('ab_loudspeakers')}
 };
 const gloryHound=m=>isDog(m)&&m.variant==='red'&&m.abilities.includes('Glory Hounds');
 function dogGlory(s,side){
   const a=s.scores?.[side];
   const deeds=a?.deeds.filter(i=>gloryHound(s.models.find(m=>m.id===a.performers?.[i])))||[];
   return deeds.length+Math.min(2,deeds.length);
 }
 const highDeeds=['Back to the Mud','Castle Raider','Death From Above','Down With You','King of the Hill','Victory or Death'];
 const onObjective=(m,t)=>inside(m,t)&&m.z>=t.z-EPS;
 function objectiveControl(s){
   return s.terrain.filter(t=>t.objective).map(t=>{
     const count={A:0,B:0},top={A:0,B:0};
     for(const m of s.models){
       if(m.status==='Out')continue;
       const on=onObjective(m,t);
       if(on)top[m.side]=Math.max(top[m.side],m.z);
       if(on||rectDist(m,t)<=m.r+1+EPS)count[m.side]++;
     }
     const diff=top.A-top.B||count.A-count.B;
     return {id:t.id,name:t.name,number:t.objective,count,owner:diff>0?'A':diff<0?'B':null};
   });
 }
 function vp(s,side,final=!!s.high?.finished){
   const a=s.scores[side];
   return a.control+a.dives+a.points+(final?a.priority+a.deeds.filter(i=>i!==5).length:0);
 }
 const deeds=['Fatal fall from an objective','Defended melee kill on an objective','Diving melee kill','Ranged kill on a higher objective','One model visits all five','Campaign victory · 0 VP'];
 const shots=u=>u.cannonVolley?.shots??u.gun?.shots??(u.kit?.includes('Automatic Pistol')?2:1);
 const canShoot=(u,v,s)=>u.profiles?!!u.gun?.instanceId&&available(u,u.gun)&&(!u.volley||u.volley.every(t=>baseRange(t,v,s)<=6+EPS&&(!u.gun.abilities.includes('ab_focusedfire')||t.id===v.id))):!u.spent.includes('Shoot')||!!u.volley&&u.volley.length<shots(u)&&u.volley.every(t=>baseRange(t,v,s)<=6+EPS);
 const assault=u=>u.gun?.assault??u.kit?.some(k=>['Submachine Gun','Automatic Pistol','War-Cross'].includes(k));
 const weapons=u=>u.profiles?loadout(u,true).map(w=>w.name):u.blades?u.blades.map(w=>w.name):u.kit?u.kit.filter(k=>['Polearm','Bonebreaker Mace','Catherine Wheel','Flail / Scourge','Trench Club','Sacrificial Blade','Bayonet','Boarding Axe'].includes(k)):['Melee weapon'];
 const reach=u=>u.halfMove?u.m/2:u.m;
 // Once charge distance and the crossing are resolved, choose a legal
 // position in the target's melee zone. Elevation always comes from terrain.
 function landingLegal(a,b,point,s){
   const q={...a,x:point.x,y:point.y,z:surface(point,s)};
   if(q.z!==level(b,s)||baseRange(q,b,s)>1+EPS||!finalPosition(q,a,s))return false;
   if(enemies(a,s).some(v=>v.id!==b.id&&baseRange(q,v,s)<=1+EPS))return false;
   if(s.terrain.some(t=>(t.solid||t.kind==='platform')&&t.z>q.z&&hitsRect(q,b,t)))return false;
   // A failed dive changes posture after the landing has been earned.
   return visibility({...q,status:'Ready'},b,s).visible;
 }
 function landingSpots(a,b,s,steps=36){
   const spots=[];
   for(const gap of [0,.5,1])for(let i=0;i<steps;i++){
     const angle=i*Math.PI*2/steps,r=a.r+b.r+gap;
     const q={x:b.x+Math.cos(angle)*r,y:b.y+Math.sin(angle)*r,z:level(b,s)};
     if(landingLegal(a,b,q,s))spots.push(q);
   }
   return spots;
 }
 // A clear sight line can still graze a platform with the edge of a base.
 // Try supported bends around that corner before considering a vertical step.
 function groundCharge(a,b,point,route,budget){
   const walk=(points,limit)=>planMove(a,points,limit,route,'safe',false,'flatCharge');
   const direct=walk([point],budget);
   if(direct.reason!=='Elevation boundary'||baseRange({...a,...direct},b,route)<=1+EPS)return direct;
   const bends=[],r=a.r+.002;
   for(const t of route.terrain.filter(ledgePiece)){
     if(!hitsRect(a,point,{x:t.x-r,y:t.y-r,w:t.w+2*r,h:t.h+2*r}))continue;
     for(const x of [t.x-r,t.x+t.w+r])for(const y of [t.y-r,t.y+t.h+r]){
       const q={x,y},length=dist(a,q)+dist(q,point);
       // Never approach the target through its own base.
       if((q.x-point.x)*(point.x-b.x)+(q.y-point.y)*(point.y-b.y)<-EPS)continue;
       if(length<=13+EPS&&supported(q,a,route)&&valid(q,a,route))
         bends.push({q,length});
     }
   }
   for(const {q,length} of bends.sort((l,r)=>l.length-r.length)){
     const points=[q,point],trial=walk(points,length+.01);
     if(dist(trial,point)<.001)return walk(points,budget);
   }
   return direct;
 }
 // Straight approach to the near side, then follow the 1" ring until
 // a radial move to base contact is clear. Pick a route before clipping
 // to the roll so smaller rolls follow the same path as the preview.
 function crowdedCharge(a,b,s,budget){
   const R=a.r+b.r+1,z=level(a,s),start=Math.atan2(a.y-b.y,a.x-b.x);
   const ring=(angle,r=R)=>({x:b.x+r*Math.cos(angle),y:b.y+r*Math.sin(angle),z});
   const models=s.models.filter(m=>m.id!==a.id&&m.id!==b.id&&m.status!=='Out');
   const clear=(p,q)=>models.every(m=>{
     const t=clamp(((m.x-p.x)*(q.x-p.x)+(m.y-p.y)*(q.y-p.y))/Math.max(EPS,dist(p,q)**2),0,1);
     const near=at(p,q,t);
     return (Math.abs(z-level(m,s))>=Math.max(height(m),height(a))||dist(near,m)>=a.r+m.r-EPS)&&
       (m.side===a.side||baseRange({...a,...near,z},m,s)>1+EPS);
   });
   const free=q=>surface(q,s)===z&&supported(q,a,s)&&valid(q,a,s);
   const routes=[];
   for(const sign of [-1,1]){
     const steps=[];
     let entry=null,cost=0;
     // Use the movement sampler's resolution, but bill exact arc lengths.
     const delta=sign*.025/R;
     for(let i=0;i*.025<=Math.PI*R;i++){
       const angle=start+i*delta,q=ring(angle);
       if(!entry){
         if(Math.cos(i*delta)*dist(a,b)<R-EPS)break;
         if(!clear(a,q)||!landingLegal(a,b,q,s))continue;
         const n=Math.ceil(dist(a,q)/.025);
         const approach=Array.from({length:n},(_,j)=>({q:j===n-1?q:{...at(a,q,(j+1)/n),z},length:dist(a,q)/n}));
         if(!approach.every(step=>free(step.q)))continue;
         entry=q;
         steps.push(...approach);
       }else{
         if(!landingLegal(a,b,q,s)||!clear(steps.at(-1).q,q))break;
         steps.push({q,length:.025,angle});
       }
       const end=ring(angle,R-1);
       if(!clear(q,end)||!landingLegal(a,b,end,s))continue;
       const inward=Array.from({length:40},(_,j)=>({q:ring(angle,R-(j+1)/40),length:.025}));
       if(!inward.every(step=>landingLegal(a,b,step.q,s)))continue;
       steps.push(...inward);
       break;
     }
     if(!entry)continue;
     // If contact is inaccessible, keep the first legal engagement.
     const contact=dist(steps.at(-1).q,b)<=R-1+EPS;
     if(!contact)steps.length=steps.findIndex(step=>step.q===entry)+1;
     let p={x:a.x,y:a.y,z},used=0;
     const path=[p];
     for(const step of steps){
       const price=step.length*(s.terrain.some(t=>t.kind==='difficult'&&inside(step.q,t))?2:1);
       cost+=price;
       if(used>=budget-EPS)continue;
       const f=Math.min(1,(budget-used)/price);
       const next=f===1?step.q:step.angle!==undefined?ring(step.angle-delta*(1-f)):{...at(p,step.q,f),z};
       if(!free(next)||dist(next,b)<=R+EPS&&!landingLegal(a,b,next,s))break;
       used+=price*f;p=next;
       if(step.angle!==undefined||step.q===entry)path.push(p);
     }
     path.push(p);
     routes.push({...p,path,used,cost,contact,
       crossing:null,ledge:null,reason:used<cost-EPS?'Movement allowance reached':'Destination reached'});
   }
   return routes.sort((l,r)=>Number(r.contact)-Number(l.contact)||l.cost-r.cost)[0]||
     {x:a.x,y:a.y,z,used:0,path:[{x:a.x,y:a.y,z}],reason:'No clear charge landing',crossing:null,ledge:null};
 }
 function chargePath(a,b,s,budget,method){
   const plan=planCharge(a,b,s,budget,method);
   // Legacy corner routes temporarily omit the target from transit checks.
   // Never advertise or commit a blocked same-level landing.
   if(!plan.crossing&&level(a,s)===level(b,s)&&baseRange({...a,...plan},b,s)<=1+EPS&&!landingLegal(a,b,plan,s)){
     const origin={x:a.x,y:a.y,z:level(a,s)};
     return {...origin,path:[origin],used:0,reason:'No clear charge landing',crossing:null,ledge:null};
   }
   return plan;
 }
 function planCharge(a,b,s,budget,method){
   const d=dist(a,b),f=d?Math.max(0,1-(a.r+b.r)/d):0;
   let point={x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f};
   const route={...s,models:s.models.filter(m=>m.id!==b.id)};
   if(level(a,s)===level(b,s)&&d>a.r+b.r+1+EPS&&route.models.some(m=>
     m.id!==a.id&&m.status!=='Out'&&level(m,s)===level(a,s)&&
     dist(m,b)<=m.r+b.r+1+EPS&&
     (dist(m,point)<a.r+m.r+(m.side===a.side?0:1)-EPS||
      dist(m,at(a,b,1-(a.r+b.r+1)/d))<a.r+m.r-EPS)))
     return crowdedCharge(a,b,s,budget);
   if(level(a,s)>level(b,s)&&!lookoutAt(a,s))method=s.terrain.some(t=>t.kind==='platform'&&inside(a,t)&&rectDist(b,t)<=b.r+.05)?'drop':'risk';
   // When the wall fills the direct contact point, find the closest clear position around the base.
   if(enemies(a,route).some(e=>dist(e,point)<=a.r+e.r+1&&level(e,s)===level(b,s))||!valid(point,a,s)||s.cap&&(!supported(point,a,s)||surface(point,s)!==level(b,s))){
     const candidates=[];
     for(const gap of [0,.5,.99])for(let i=0;i<48;i++){
       const t=Math.atan2(a.y-b.y,a.x-b.x)+i*Math.PI/24,r=a.r+b.r+gap;
       const q={x:b.x+r*Math.cos(t),y:b.y+r*Math.sin(t)};
       if(surface(q,s)===level(b,s)&&supported(q,a,s)&&valid(q,a,s)&&!enemies(a,route).some(e=>baseRange({...a,...q,z:level(b,s)},e,s)<=1))candidates.push(q);
     }
     const ranked=candidates.sort((x,y)=>dist(x,a)-dist(y,a));
     // A clear approach to the near side of an existing fight avoids a second engagement.
     point=ranked.find(q=>!enemies(a,route).some(e=>{
       if(level(e,s)!==level(a,s))return false;
       const t=clamp(((e.x-a.x)*(q.x-a.x)+(e.y-a.y)*(q.y-a.y))/Math.max(EPS,dist(a,q)**2),0,1);
       return dist(at(a,q,t),e)<=a.r+e.r+1+EPS;
     }))||ranked[0]||point;
   }
   if(s.cap&&!s.relicHunt&&level(a,s)===0&&level(b,s)===0)return groundCharge(a,b,point,route,budget);
   let plan=planMove(a,[point],budget,route,method,false,'charge');
   if(s.high&&!lookoutAt(a,s)&&a.z>b.z&&plan.z===b.z&&baseRange({...a,...plan},b,s)<=1+EPS){
     plan.crossing={up:false,risky:true,dive:true,before:{x:a.x,y:a.y,z:a.z},landing:{x:plan.x,y:plan.y,z:plan.z},price:0};
   }
   if(plan.crossing&&dist(plan,b)<a.r+b.r-EPS&&level(plan,s)===level(b,s)){
     const stop=plan.crossing.before;
     if(dist(a,point)+plan.crossing.price<=budget+EPS&&supported(point,a,s)&&valid(point,a,s)&&surface(point,s)===level(b,s))
       Object.assign(plan,point,{z:level(b,s)});
     else return {...plan,...stop,crossing:null};
   }
   if(plan.crossing&&level(a,s)!==level(b,s)&&baseRange({...a,...plan},b,s)<=1+EPS&&!landingLegal(a,b,plan,s)){
     const alternate=landingSpots(a,b,s,72).sort((x,y)=>dist(x,plan)-dist(y,plan))[0];
     if(!alternate)return {...plan,...plan.crossing.before,crossing:null,reason:'No clear charge landing'};
     Object.assign(plan,alternate);
   }
   if(plan.crossing&&!plan.crossing.up&&plan.crossing.risky){
     if(baseRange({...a,...plan},b,s)>1+EPS)return {...plan,...plan.crossing.before,crossing:null,reason:'Cannot land in melee'};
     plan.crossing.dive=true;
   }
   return plan;
 }
 function combat(a,b,s,whip=false){
   const d=baseRange(a,b,s),los=visibility(a,b,s),close=d<=1+EPS;
   const common=a.status!=='Ready'||b.status==='Out'||a.id===b.id||a.side===b.side&&!(whip&&a.abilities?.includes('Whip of God'))?'Invalid combatant':
     a.spent.includes('Shoot')&&!(a.lastShot?.assault??assault(a))?'Shot without Assault':!los.visible?'No LOS':'';
   let charge=whip?'Friendly target':common||(['Move','Charge','Retreat'].some(x=>a.spent.includes(x))?'Movement used':
      s.models.some(v=>v.status!=='Out'&&v.side!==a.side&&baseRange(a,v,s)<=1+EPS)?'Already engaged':'');
   if(!charge){
     const plan=chargePath(a,b,s,100,'safe');
     if(plan.reason.startsWith('Enemy engagement')&&baseRange({...a,x:plan.x,y:plan.y,z:plan.z},b,s)>1+EPS)charge='Enemy screens target';
   }
   if(!charge&&!needed(a,b,s,'safe')&&!needed(a,b,s,'risk'))charge='Unreachable even on a '+chargeDie(a);
   const blades=loadout(a,true);
   const options=weapons(a).map((name,i)=>({name,i})).filter(w=>{
     if(!a.spent.includes('Fight'))return blades[w.i]?.id!=='eq_atonementbell';
     if(!a.profiles)return w.i===a.offhand;
     return a.offhand!=null&&w.i!==a.firstBlade&&blades[w.i].hands<2;
   });
   const fight=common||(!close?'Beyond 1″':!options.length?(a.spent.includes('Fight')?'Fight used':'No melee weapon'):'');
   return {charge,fight,options,close,cover:los.cover};
 }
// Project onto the legal centre rectangle. At the front, try tangent positions
// along the line first, so a crowded rank fills sideways before moving back.
function deploymentSpot(m,s,click){
  const {x,y}=click,r=m.r,left=m.side==='A',strip=zone(s);
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>W||y<0||y>boardHeight(s)||
    (left?x>strip+r:x<W-strip-r))throw Error('Choose your deployment zone or its front line.');
  const front=left?strip-r:W-strip+r;
  const preferred=left?Math.max(r,Math.min(front,x)):Math.min(W-r,Math.max(front,x));
  const Y=Math.max(r,Math.min(boardHeight(s)-r,y));
  const z=surface({x:preferred,y:Y},s);
  let best=null,distance=Infinity;
  for(let i=0;i<=Math.ceil((strip-2*r)*100);i++){
    for(const X of i?[preferred-i/100,preferred+i/100]:[preferred]){
      if(X<(left?r:front)||X>(left?front:W-r))continue;
      const ys=[Y,r,boardHeight(s)-r];
      if(s.relicHunt)for(let j=0;j<Math.ceil(boardHeight(s)*4);j++)ys.push(j/4);
      for(const t of s.terrain)if(t.kind==='platform'||t.solid||t.kind==='cover')ys.push(t.y-r,t.y+t.h+r,t.y+r,t.y+t.h-r);
      for(const v of s.models){
        const h2=(r+v.r)**2-(X-v.x)**2;
        if(h2>0)ys.push(v.y-Math.sqrt(h2),v.y+Math.sqrt(h2));
      }
      for(const cy of ys){
        const p={x:X,y:cy,z:s.relicHunt?surface({x:X,y:cy},s):z},d=dist(p,click);
        if(d<distance&&finalPosition(p,m,s)){distance=d;best=p;}
      }
    }
    if(best&&((preferred===front&&supported({x:front,y:Y},m,s)&&!surface({x:front,y:Y},s))||i/100>distance))break;
  }
  if(!best)throw Error('No open space in this deployment zone.');
  return best;
}
 return {ground,relicReach,cleric,onward,pathExempt,directedDash,supportRoutes,moraleCount,morale,partner,noRetreat,bathPrice,openGround,equipped,shockCharge,specialAvailable,fearPenalty,treatmentOptions,hasKeyword,scatterPoints,blastTargets,gloryHound,dogGlory,isDog,harnessItem,loadout,shooting,available,capped,glossary,finalPosition,sorrowPath,placementSnap,elements,traits,elementsFor,negates,hasTrait,heavy,blockedShot,blockedMove,hands,mountTraits,music,threatRange,instrumentSource,auraRadius,specialTargets,boardHeight,zone,deploymentSpot,lookoutAt,objectiveControl,onObjective,highDeeds,vp,retreatPlan,retreatDrops,landingLegal,landingSpots,ascent,placement,previewMove,shots,canShoot,jumps,chargeDie,needed,exits,specials,deeds,engagedWith,supported,combat,reach,weapons,assault,chargePath,W,H,dist,inside,rectDist,surface,level,height,baseRange,hitsRect,rayBlocked,visibility,valid,planMove,attackInfo};
});
