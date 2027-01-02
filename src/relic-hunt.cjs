const G=require('../public/geometry.js');

// Digitized from the player's annotated battlefield, not a published map.
// Source bounds are 2..996 × 2..780 px. Coordinates scale to the approved 48 × 48 board.
const SCALE=48/994, SCALE_Y=48/778, P=(x,y)=>({x:(x-2)*SCALE,y:(y-2)*SCALE_Y});
const H=48,ZONE=12;
function setup(s){
  delete s.high;
  const terrain=[];
  function poly(name,kind,z,points,extra={}){
    const vertices=points.map(([x,y])=>P(x,y));
    const x=Math.min(...vertices.map(p=>p.x)),y=Math.min(...vertices.map(p=>p.y));
    const w=Math.max(...vertices.map(p=>p.x))-x,h=Math.max(...vertices.map(p=>p.y))-y;
    const t={id:'rh'+(terrain.length+1),name,kind,z,x,y,w,h,vertices,opaque:kind!=='pit'&&kind!=='floor',cover:kind==='cover'||kind==='wall',solid:kind==='wall',...extra};
    terrain.push(t);return t;
  }
  const rect=(name,kind,z,x,y,X,Y,extra)=>poly(name,kind,z,[[x,y],[X,y],[X,Y],[x,Y]],extra);
  const circle=(name,kind,z,x,y,r,extra)=>poly(name,kind,z,Array.from({length:32},(_,i)=>[x+r*Math.cos(i*Math.PI/16),y+r*Math.sin(i*Math.PI/16)]),extra);
  const segment=(name,kind,z,x,y,X,Y,width,extra={})=>{
    const d=Math.hypot(X-x,Y-y),dx=-(Y-y)/d*width/2,dy=(X-x)/d*width/2;
    return poly(name,kind,z,[[x+dx,y+dy],[X+dx,Y+dy],[X-dx,Y-dy],[x-dx,y-dy]],extra);
  };
  const mirror=points=>points.map(([x,y])=>[998-x,y]).reverse();
  function pair(name,kind,z,points,extra){poly(name+' west',kind,z,points,extra);poly(name+' east',kind,z,mirror(points),extra);}
  const block=(name,points)=>pair(name,'platform',6,points,{material:'masonry'});
  const bank=(name,z,points)=>pair(name,'platform',z,points,{material:'earth'});
  bank('Forward hill',2,[[2,190],[27,114],[88,82],[151,114],[175,190],[150,267],[88,301],[26,267]]);
  bank('Rear foothill',2,[[43,703],[78,672],[119,672],[160,706],[168,748],[147,780],[77,780],[43,748]]);
  bank('Rear summit',5,[[97,736],[119,674],[168,629],[220,629],[234,671],[214,738],[167,780],[116,780]]);
  block('Northern bastion',[[186,112],[232,66],[263,98],[217,144]]);
  block('Midfield ruin',[[212,297],[275,234],[322,280],[259,343]]);
  block('Flanking redoubt',[[109,373],[155,327],[202,374],[155,420]]);
  block('Outer wall',[[66,390],[89,390],[89,478],[66,478]]);
  block('Rear outer wall',[[109,520],[132,520],[132,608],[109,608]]);
  block('Southern bastion',[[325,671],[380,671],[380,780],[325,780]]);
  rect('North lintel tower','platform',6,412,2,586,44,{material:'masonry'});
  pair('Central ruin','platform',6,[[339,175],[403,111],[409,88],[471,88],[470,185],[431,204],[419,228],[386,222]],{material:'masonry'});
  rect('Cross-board fortification','platform',6,325,347,673,413,{material:'masonry'});
  // Recess: the narrow neck joins the circular chamber. The cyan retaining
  // structure is a separate, deliberately unclimbable obstruction.
  poly('Sunken reliquary','pit',-3,[[471,88],[525,88],[525,185],[551,192],[574,209],[587,246],[582,284],[568,311],[541,325],[457,325],[430,311],[415,285],[410,253],[420,219],[441,197],[470,185]],{material:'pit'});
  poly('Immense retaining wall','wall',13,[[395,288],[428,283],[434,302],[450,315],[475,325],[522,325],[547,315],[562,301],[570,283],[604,288],[597,310],[582,328],[560,343],[529,355],[499,359],[469,355],[438,343],[416,328],[402,310]],{material:'megalith',cover:false});
  pair('Monolithic L-shaped tower','wall',13,[[325,455],[456,455],[456,511],[381,511],[381,586],[282,586],[282,499],[325,499]],{material:'megalith',cover:false});
  // The player approved up to one radius of elevated base overhang.
  // Preserve the original narrow spans rather than widening their decks.
  const D=25;
  function bridge(name,x,y,X,Y){
    // Extend into the supports by half a deck width so bases remain supported.
    const d=Math.hypot(X-x,Y-y),dx=(X-x)/d*D*.28,dy=(Y-y)/d*D*.28;
    segment(name+' west','platform',6,x-dx,y-dy,X+dx,Y+dy,D,{material:'bridge',bridge:true,opaque:true,bottom:5.5,cover:false});
    segment(name+' east','platform',6,998-(x-dx),y-dy,998-(X+dx),Y+dy,D,{material:'bridge',bridge:true,opaque:true,bottom:5.5,cover:false});
  }
  for(const [i,x,y] of [[1,196,477],[2,240,564]]){
    circle('Bridge pier '+i+' west','platform',6,x,y,22,{material:'masonry'});
    circle('Bridge pier '+i+' east','platform',6,998-x,y,22,{material:'masonry'});
  }
  bridge('North span',197,477,333,386);
  bridge('Middle span',197,477,240,564);
  bridge('South span',240,564,209,635);
  bridge('Rear span',230,686,329,714);
  // Enterable roofless rooms: floor and independently colliding walls.
  // The north rooms have clear side doors. The chapel needs 3.8-inch door
  // openings to turn a 60 mm base around the original internal columns.
  function room(name,x,y,X,Y,lower=false){
    rect(name+' floor','floor',0,x,y,X,Y,{material:'interior',opaque:false,cover:false});
    const thick=6,door=(lower?3.8:2.55)/SCALE,mid=(x+X)/2,cy=(y+Y)/2;
    function wall(label,a,b,c,d,extra={}){if(c>a&&d>b)rect(name+' '+label,'wall',6,a,b,c,d,{material:'wall',...extra});}
    if(!lower){
      wall('north wall',x,y,X,y+thick);wall('south wall',x,Y-thick,X,Y);
      for(const [a,b] of [[x,x+thick],[X-thick,X]]){
        wall('side return',a,y,b,cy-door/2);wall('side return',a,cy+door/2,b,Y);
      }
    }else{
      for(const [a,b] of [[y,y+thick],[Y-thick,Y]]){
        wall('door jamb',x,a,mid-door/2,b);wall('door jamb',mid+door/2,a,X,b);
      }
      for(const [a,b] of [[x,x+thick],[X-thick,X]]){
        for(const [start,end] of [[y,y+20],[y+49,Y-49],[Y-20,Y]])wall('side wall',a,start,b,end);
        for(const [start,end] of [[y+20,y+49],[Y-49,Y-20]]){
          wall('window sill',a,start,b,end,{z:1.5,cover:true});
          wall('window lintel',a,start,b,end,{bottom:4.5,cover:false});
        }
      }
      circle(name+' column north','wall',6,499,607,11,{material:'masonry'});
      circle(name+' column south','wall',6,499,671,11,{material:'masonry'});
    }
  }
  room('West crypt',301,20,409,113);room('East crypt',586,20,694,113);
  room('Southern chapel',431,560,567,718,true);
  // Cover is 1.5 inches above its supporting surface, not above sea level.
  function cover(name,x,y,X,Y,width=7){
    for(const [a,b,c,d] of [[x,y,X,Y],[998-x,y,998-X,Y]]){
      const base=G.surface(P((a+c)/2,(b+d)/2),{terrain:terrain.filter(t=>!t.bridge),relicHunt:true});
      segment(name,'cover',base+1.5,a,b,c,d,width,{material:'sandbag',bottom:base,opaque:true,solid:true});
    }
  }
  cover('Hill barricade',77,125,108,94);cover('Hill shield',147,164,147,207);
  cover('Hill trench parapet',88,218,88,304);
  cover('Midfield barricade',308,250,353,205);
  cover('Bridge approach barricade',262,410,305,410);
  cover('Bridge approach barricade',262,459,305,459);
  cover('Central wall return',412,413,412,455);
  cover('Bastion parapet',325,674,380,674);
  cover('Chapel return',434,717,434,748);
  segment('South chapel barricade','cover',1.5,499,748,499,780,7,{material:'sandbag',bottom:0,solid:true});
  s.terrain=terrain;
  const relics=[[283,153],[714,629],[714,153],[283,629],[499,304],[499,478]].map(([x,y],i)=>{
    const p=P(x,y);return {id:'relic'+(i+1),number:i+1,...p,z:G.surface(p,{terrain,relicHunt:true}),claimedTurn:0,claimedBy:null};
  });
  s.relicHunt={height:H,zone:ZONE,relics,maxTurns:5,finished:null};
  s.scores={A:{points:0,deeds:[]},B:{points:0,deeds:[]}};
  s.log.unshift('Relic Hunt · six relics · 1 VP each, 2 VP in turns 4–5.');
  return s;
}
function target(s,m,id){
  const r=s.relicHunt?.relics.find(r=>r.id===id);
  if(!r||m.status!=='Ready'||m.spent.includes('Relic '+r.number)||!G.relicReach(m,r,s))
    throw Error('Choose an unclaimed relic within 1″ of the active Ready model; each model may attempt each relic once per activation.');
  return r;
}
function claim(s,m,id,total,log){
  const r=target(s,m,id);
  m.spent.push('Relic '+r.number);
  if(total<7){log(m.name+' fails to claim relic '+r.number+'.');return 'Claim failed; relic still available.';}
  r.claimedTurn=s.turn;r.claimedBy=m.side;
  const vp=s.turn>s.relicHunt.maxTurns-2?2:1;
  s.scores[m.side].points+=vp;
  log(m.name+' claims relic '+r.number+' · +'+vp+' VP.');
  return 'Relic claimed · +'+vp+' VP.';
}
function endTurn(s,log){
  if(s.turn>2)return;
  const last=2*s.turn;
  s.relicHunt.relics=s.relicHunt.relics.filter(r=>r.number>last);
  log('Relics '+(last-1)+' and '+last+' removed.');
}
function finish(s,log){
  const a=s.scores.A.points,b=s.scores.B.points;
  s.relicHunt.finished={winner:a===b?null:a>b?'A':'B',reason:'Turn '+s.turn};
  log((a===b?'Draw':s.relicHunt.finished.winner+' wins')+' · Relic Hunt completed.');
}
module.exports={setup,target,claim,endTurn,finish};
