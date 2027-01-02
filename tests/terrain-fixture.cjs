// Preserve legacy geometry for movement tests without shipping a third scenario.
const G=require('../public/geometry.js');
const rooms=require('../src/room.cjs');
module.exports=function fixtureRoom(mode=true){
  if(mode!==true)return rooms.newRoom(mode);
  const room=rooms.newRoom();
  require('../src/ridge.cjs').setup(room.state);
  const terrain = [];
  function patch(name,x,y,w,h,z,kind) {
    terrain.push({id:'ridge'+terrain.length,name,x,y,w,h,z,kind,opaque:true,cover:true,solid:false});
  }
  // Offset the four outer platforms by one full footprint plus the lane.
  const cx=G.W/2,cy=G.H/2,w=8,h=10,lane=6;
  for(const [name,col,row] of [
    ['North spur',-1,-1],['East watch',1,-1],['Crown',0,0],
    ['West watch',-1,1],['South spur',1,1]
  ]) patch(name,cx+col*(w+lane)-w/2,cy+row*(h+lane)-h/2,w,h,3,'platform');
  for(const [x,y,width,height] of [[10,20,1,4],[22,10,4,1],[13,25,1,3],[7,15,3,1]])
    for(const [a,b] of [[x,y],[G.W-x-width,G.H-y-height]]) patch('Sandbags',a,b,width,height,.8,'cover');
  room.state.terrain=terrain;
  return room;
};
