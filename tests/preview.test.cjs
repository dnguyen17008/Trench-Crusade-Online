const fixtureRoom=require('./terrain-fixture.cjs');
// Exercise the real page's pointer handlers with a minimal SVG and room transport.
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),R=require('../src/room.cjs');
const script=fs.readFileSync(__dirname+'/../public/index.html','utf8').split('<script>').at(-1).split('</script>')[0];

function table(gap=18){
 const room=R.newRoom(),s=room.state;
 s.active='a1';s.models=s.models.filter(m=>['a1','b1'].includes(m.id));
 Object.assign(s.models[0],{x:5,y:5,r:.5});
 Object.assign(s.models[1],{x:6+gap,y:5,r:.5});
 s.terrain=[{kind:'platform',x:13,y:6,w:3,h:5,z:3,opaque:true}];
 const elements={},events={},calls=[];
 let next;
 const blank={closest:()=>null};
 const $=id=>elements[id]??={...blank,parentElement:{},classList:{toggle(){}},style:{setProperty(){}},
   dataset:{},clientWidth:960,clientHeight:960,scrollTop:0,scrollLeft:0,value:'',querySelectorAll:()=>[],
   after(){},appendChild(){},insertAdjacentHTML(){}};
 const board=$('board');
 Object.assign(board,{setPointerCapture(){},getBoundingClientRect:()=>({left:0,top:0,right:960,bottom:960}),
   getScreenCTM:()=>({inverse(){}}),createSVGPoint:()=>({matrixTransform(){return {x:this.x/20,y:this.y/20};}})});
 const context=vm.createContext({miniature:require('../public/miniatures.js'),setTimeout,clearTimeout,Geometry:require('../public/geometry'),URLSearchParams,location:{search:''},
   sessionStorage:{getItem(){}},EventSource:class{},document:{body:$('body'),querySelectorAll:()=>[],getElementById:$,
     addEventListener:(key,fn)=>events[key]=fn,elementFromPoint:()=>blank},
   requestAnimationFrame:fn=>{next=fn;return 1;},cancelAnimationFrame:()=>{next=null;},
   fetch:async(_,opts)=>{const c=JSON.parse(opts.body);calls.push(c);return {ok:true,json:async()=>R.applyCommand(room,c)};}});
 vm.runInContext(script,context);
 const receive=()=>context.receive(structuredClone(room.state));
 receive();context.choose('a1');
 const pointer=(x,y)=>({button:0,pointerId:3,clientX:x*20,clientY:y*20,target:blank});
 const start=()=>board.onpointerdown({...pointer(5,5),target:{closest:()=>({dataset:{model:'a1'}})}});
 const move=(x,y)=>{board.onpointermove(pointer(x,y));next();};
 const release=(x,y,shiftKey=false)=>{board.onpointerup({...pointer(x,y),shiftKey});board.onlostpointercapture(pointer(x,y));return board.onclick(pointer(x,y));};
 return {room,$,start,move,release,events,calls,receive,context};
}
test('Drag updates LOS live, survives synthetic click, retries and commits only the capped endpoint',async()=>{
 const {room,$,start,move,release,calls}=table();
 start();move(8,5);assert.match($('sightPreview').innerHTML,/Long/);
 move(5,14);assert.match($('sightPreview').innerHTML,/Lost LOS/);
 assert.match($('moveSummary').textContent,/6.00″/);
 await release(5,14);assert.equal($('moveChoices').hidden,false);
 assert.equal(room.state.models[0].y,5);assert.equal(calls.length,0);
 $('retryMove').onclick();assert.equal($('movementCard').hidden,true);
 start();move(20,5);await release(20,5);await $('acceptMove').onclick();
 assert.equal(calls.length,1);assert.equal(room.state.models[0].x,11);
 assert.equal(room.history.length,1);
});
test('Disengage previews reject melee and preserve a short custom exit through the Free Strike decision',async()=>{
 const {room,$,start,move,release,context}=table(.5);
 context.setTool('Disengage');
 start();move(4.5,5);await release(4.5,5);
 assert.equal($('acceptMove').disabled,true);
 start();move(4.45,5);await release(4.45,5);
 assert.equal($('acceptMove').disabled,false);
 await $('acceptMove').onclick();
 const p=room.state.pending;assert.equal(p.stage,'strikeChoice');assert.equal(room.state.models[0].x,5);
 R.applyCommand(room,{type:'freeStrike',key:p.key,skip:true});
 assert.ok(Math.abs(room.state.models[0].x-4.45)<1e-6);
 assert.deepEqual(room.state.models[0].spent,['Retreat']);
});
test('Escape, pointer cancellation and newer room state invalidate proposals without sending a move',async()=>{
 const {room,$,start,move,release,calls,events,receive}=table();
 start();move(6,5);$('board').onpointercancel({pointerId:3});assert.equal($('movementCard').hidden,true);
 start();move(6,5);await release(6,5,true);events.keydown({key:'Escape'});assert.equal($('movementCard').hidden,true);
 start();move(7,5);await release(7,5,true);room.state.rev++;receive();
 await $('acceptMove').onclick();assert.equal(calls.length,0);
});
test('Dash and its remaining distance are capped independently and leave Move unused',async()=>{
 for(const resume of [false,true]){
   const {room,$,start,move,release,receive,calls}=table();
   room.state.models[0].spent=['Dash'];
   if(resume)room.state.resume={id:'a1',action:'Dash',remaining:1.25};
   else room.state.models[0].dashReady=true;
   room.state.rev++;receive();
   start();move(21,5);await release(21,5);
   assert.equal(calls.length,0);
   await $('acceptMove').onclick();
   assert.equal(calls[0].type,resume?'continueMove':'move');
   assert.equal(room.state.models[0].x,resume?6.25:11);
   assert.deepEqual(room.state.models[0].spent,['Dash']);
 }
});
test('Suggested exits include a short retreat that clears all enemies',()=>{
 const G=require('../public/geometry'),{room}=table(.5),s=room.state;
 s.models.push({...s.models[1],id:'b2',x:5,y:6.5});
 const u=s.models[0],exits=G.exits(u,s);
 assert.ok(exits.some(q=>G.dist(u,q)<1));
 for(const q of exits)assert.equal(G.engagedWith({...u,...q},s).length,0);
});
test('Only projected overlap marks Dr Doom behind the Crown, without changing the game',()=>{
 const {$,context}=table();
 const s=fixtureRoom().state;
 s.deploy=null;s.active='b1';s.rev=1;
 const doom={...s.reserve.find(m=>m.id==='b1'),x:25.36,y:18.36,z:0};
 s.models=[doom];context.receive(s);context.choose('b1');
 const before=structuredClone(s);
 assert.doesNotMatch($('board').innerHTML,/behind-terrain/);
 $('angle').onclick();
 assert.match($('board').innerHTML,/behind-terrain/);
 assert.match($('board').innerHTML,/Behind Crown · Ground/);
 assert.deepEqual(s,before);
 for(const position of [{y:9,z:0},{y:19.65,z:3},{x:25,y:23,z:3}]){
   Object.assign(doom,position);context.draw();
   assert.doesNotMatch($('board').innerHTML,/behind-terrain/);
 }
});
test('Drag onto a platform during Dash offers both prices without a separate ledge click',async()=>{
 for(const safe of [true,false]){
   const {room,$,start,move,release,calls,receive}=table();
   const s=room.state;s.cap=1000;s.rev++;
   s.terrain=[{kind:'platform',x:5.5,y:1,w:8,h:12,z:3,opaque:true}];
   s.models[0].dashReady=true;s.models[0].spent=['Dash'];receive();
   start();move(11,5);await release(11,5);
   assert.match($('moveSummary').textContent,/6.00″/);
   assert.match($('sightPreview').innerHTML,/successful climb/);
   assert.equal($('safeMove').hidden,false);assert.equal(calls.length,0);
   await $(safe?'safeMove':'acceptMove').onclick();
   assert.equal(calls.length,1);
   if(!safe){
     const p=room.state.pending;
     assert.equal(p.kind,'climb');assert.equal(room.state.models[0].z,0);
     R.applyCommand(room,{type:'resolveRoll',key:p.key},()=>4);
   }
   assert.equal(room.state.models[0].z,3);
   assert.ok(Math.abs(room.state.models[0].x-(safe?6:9))<1e-6);
   assert.deepEqual(room.state.models[0].spent,['Dash']);
 }
});
test('Hotseat can click a custom charge landing on the map, confirm and open Fight',async()=>{
 const {room,$,receive,calls,context}=table(2);
 const s=room.state;s.cap=1000;s.terrain=[{kind:'platform',x:0,y:0,w:5.5,h:10,z:3,opaque:true}];
 s.models[0].z=3;s.models[0].kit=['Bayonet'];
 const send=c=>R.applyCommand(room,c,()=>4);
 const charge=send({type:'charge',id:'a1',target:'b1'}).pending;
 const dive=send({type:'resolveRoll',key:charge.key}).pending;
 send({type:'resolveRoll',key:dive.key});receive();context.finishResult();
 assert.equal($('modal').hidden,true);
 assert.match($('board').innerHTML,/data-land-x/);
 assert.match($('profile').innerHTML,/Confirm landing/);
 await $('board').onclick({clientX:8*20,clientY:6.4*20,target:{closest:()=>null}});
 assert.equal(calls.length,0);
 await $('placeCharge').onclick();
 assert.equal(room.state.pending,null);
 assert.equal(calls[0].type,'placeCharge');assert.equal(room.state.models[0].y,6.4);
 assert.match($('options').innerHTML,/Bayonet/);
});
test('Hotseat Move menu offers a priced descent and lets the opponent pass before Doom moves',async()=>{
 const {room,$,receive,context,calls}=table();
 const s=room.state=R.applyCommand(fixtureRoom(),{type:'loadBand',side:'B',presetId:'say'});
 s.deploy=null;s.active='b1';s.rev=2;
 s.models=['b1','a1'].map((id,i)=>({...s.reserve.find(m=>m.id===id),x:i?21.55:20.32,y:22.8,z:3}));
 receive();context.choose('b1');$('tabMove').onclick();
 assert.match($('options').innerHTML,/Disengage down · West · 6.00″/);
 $('withdrawDown0').onclick();
 assert.equal($('acceptMove').textContent,'Disengage to ledge');assert.equal(calls.length,0);
 await $('acceptMove').onclick();assert.equal(room.state.pending.stage,'strikeChoice');
 assert.equal($('decisionBar').hidden,false);assert.equal($('modal').hidden,true);
 assert.equal(room.state.models[0].z,3);
 await $('declineStrike').onclick();receive();assert.equal(room.state.pending.stage,'ledge');
 await $('safeUp').onclick();assert.equal(room.state.models[0].z,0);
});

test('48″ map renders deployment at 42″ and accepts far-corner drags in both views',async()=>{
 for(const angled of [false,true]){
   const {room,$,receive,context,calls}=table();
   const s=room.state=fixtureRoom().state;s.rev=1;receive();
   assert.match($('board').innerHTML,/x="42" width="6" height="48"/);
   assert.match($('hint').textContent,/48″ × 48″ · 6″ zones · 36″ gap/);
   s.deploy=null;s.active='a1';s.rev++;
   s.models=[{...s.reserve[0],x:44,y:43,z:0}];receive();context.choose('a1');
   if(angled)$('angle').onclick();
   const camera=vm.runInContext('cam',context);
   const event=(x,y)=>({button:0,pointerId:1,clientX:(angled?camera.tx+camera.a*x:x)*20,clientY:(angled?camera.ty+camera.d*y:y)*20,target:{closest:()=>({dataset:{model:'a1'}})}});
   $('board').onpointerdown(event(44,43));
   $('board').onpointermove(event(47,47));
   $('board').onpointerup(event(47,47));
   await $('acceptMove').onclick();
   assert.equal(calls.length,1);
   assert.ok(Math.abs(room.state.models[0].x-47)<.001);assert.ok(Math.abs(room.state.models[0].y-47)<.001);
 }
});

test('Room dimensions replace an old viewport, and a server change reloads even at a lower revision',()=>{
 const {room,$,receive,context}=table();
 const attrs={viewBox:'0 0 36 36'};
 $('board').setAttribute=(k,v)=>{attrs[k]=v};
 room.state.board={width:48,height:48,run:'__SERVER_RUN__'};
 room.state.rev=12;
 receive();
 assert.equal(attrs.viewBox,'0 0 48 48');
 let next,closed=false;
 context.URL=URL;
 context.location={href:'http://localhost:3000/?room=friends',replace:url=>{next=new URL(url);}};
 context.EventSource.prototype.close=()=>{closed=true;};
 room.state.rev=0;room.state.board.run='new-run';
 receive();
 assert.ok(closed);
 assert.equal(next.searchParams.get('refresh'),'new-run');
 assert.equal(next.searchParams.get('room'),'friends');
});
test('High Ground hotseat locks priorities and scores five turns through the page',async()=>{
 const {room,$,receive,context}=table();
 const models=room.state.models;
 room.state=R.newRoom('high').state;room.state.rev=2;receive();
 assert.match($('hint').textContent,/48″ × 36″ · 10″ zones · 28″ gap/);
 for(let i=0;i<2;i++){
   assert.match($('board').innerHTML,/x="38" width="10" height="36"/);
   assert.equal(($('board').innerHTML.match(/data-surface="3"/g)||[]).length,11);
   assert.equal(($('board').innerHTML.match(/Ruins · 3″/g)||[]).length,4);
   assert.doesNotMatch($('board').innerHTML,/Chapel|Altar|#horns/);
   $('angle').onclick();
 }
 room.state.models=models;room.state.deploy=null;room.state.rev++;receive();
 for(const id of ['hill1','hill2']){
   $('priorityPick').value=id;await $('lockPick').onclick();receive();
   assert.equal($('priorityPick').value,'');
 }
 context.confirm=()=>true;
 for(let i=0;i<5;i++){await $('scoreTurn').onclick();receive();}
 assert.match($('scores').innerHTML,/Priority was North spur/);
 assert.match($('profile').innerHTML,/Draw/);
});
test('Fit and percentage controls reset the pan and bring the field back into view',()=>{
 const {$}=table(),view=$('viewport'),calls=[];
 view.scrollIntoView=options=>calls.push(options.block);
 for(const id of ['fit','zoom']){
   $('more').onclick();
   view.scrollLeft=100;view.scrollTop=150;
   $(id).onclick();
   assert.equal(view.scrollTop,0);
   assert.equal(view.scrollLeft,0);
   assert.equal($('zoom').textContent,'100%');
 }
 assert.deepEqual(calls,['nearest','nearest']);
});

test('Quarter turns rotate both maps without touching state and reverses elevated coordinates',()=>{
 const {context,$,events}=table();
 for(const mode of [true,'high']){
   const s=fixtureRoom(mode).state;s.rev=mode===true?3:4;
   context.receive(s);
   const before=structuredClone(s);
   $('orbit').onclick();
   for(const degrees of [0,90,180,270]){
     vm.runInContext('setCamera('+degrees+')',context);
     assert.match($('board').innerHTML,/data-face=/);
     const pos=vm.runInContext(`(()=>{
       const t=state.terrain.find(t=>t.kind==='platform');
       const p=project({x:t.x+2,y:t.y+2,z:t.z});
       const x=cam.a*p.x+cam.f*p.y+cam.tx;
       const q=unproject({x,y:screenY(p)},{target:{closest:key=>key==='[data-surface]'?{dataset:{surface:t.z}}:null}});
       return Math.hypot(q.x-t.x-2,q.y-t.y-2);
     })()`,context);
     assert.ok(pos<1e-7);
   }
   events.keydown({key:'q',target:{closest:()=>true}});
   assert.equal(vm.runInContext('yaw',context),270);
   assert.deepEqual(s,before);
   $('angle').onclick();
 }
});
test('Tab toggles and reads live team markers, activation and keywords without commands or reserve data',()=>{
 const {room,$,events,receive,calls}=table(),s=room.state,overlay=$('muster');
 const tab={key:'Tab',preventDefault(){}};
 overlay.hidden=true;
 events.keydown({...tab,target:{closest:()=>true}});
 assert.ok(overlay.hidden);
 Object.assign(s.models[0],{blood:2,blessing:3,abilities:['Strong','<custom>'],tough:true,toughUsed:true});
 s.models.push({...s.models[0],id:'a2',name:'Fallen',status:'Out',blood:5});
 s.reserve=[{name:'Unplaced',side:'B'}];
 s.rev++;receive();
 events.keydown(tab);
 assert.equal(overlay.hidden,false);
 assert.match(overlay.innerHTML,/0 remaining/);
 assert.match(overlay.innerHTML,/Active.*Strong · &lt;custom&gt; · Tough \(spent\)/);
 assert.match(overlay.innerHTML,/<tfoot>.*?<td>2<\/td><td>3<\/td>/);
 assert.doesNotMatch(overlay.innerHTML,/Unplaced|Fallen/);
 Object.assign(s.models[0],{blood:4,activated:true});s.active=null;s.rev++;receive();
 assert.match(overlay.innerHTML,/Done.*<tfoot>.*?<td>4<\/td><td>3<\/td>/);
 events.keydown(tab);assert.ok(overlay.hidden);assert.equal(overlay.innerHTML,'');
 assert.deepEqual(calls,[]);
});
test('Down remains eligible, joint members are excluded from remaining counts, and inspection cannot bypass the seat',()=>{
 const {room,$,events,receive,context}=table(),s=room.state;
 const overlay=$('muster');
 const refresh=()=>{s.rev++;receive();};
 $('playerSide').value='A';
 s.active=null;
 s.models[0].status='Down';
 refresh();
 $('bands').onclick();
 assert.match(overlay.innerHTML,/1 remaining.*rosterActivate.*Down/);
 context.choose('b1');
 context.renderMuster();
 assert.match(overlay.innerHTML,/data-id="b1"[^>]*picked/);
 assert.doesNotMatch(overlay.innerHTML,/rosterActivate/);
 s.models.push({...s.models[0],id:'a2',status:'Ready'});
 s.active='a1';s.jointActivation={members:['a1','a2']};
 refresh();
 assert.match(overlay.innerHTML,/0 remaining.*Joint/);
 events.keydown({key:'Escape',preventDefault(){}});
 assert.ok(overlay.hidden);
});
test('Ruler takes priority over active model and pan, then releases both controls',async()=>{
 const {room,$,context,start,release,move,calls,events}=table();
 const board=$('board'),view=$('viewport'),before=structuredClone(room.state);
 Object.assign(view,{scrollWidth:1600,scrollLeft:120});
 const pointer=(x,y)=>({button:0,pointerId:3,clientX:x*20,clientY:y*20,target:{closest:()=>null}});
 const reading=()=>$('rulerLayer').innerHTML;
 $('ruler').onclick();
 start();board.onpointermove(pointer(8,9));
 assert.match(reading(),/5\.00″/);
 await release(11,13);
 assert.match(reading(),/10\.00″/);
 board.onpointerdown(pointer(6,6));await release(6,6);
 assert.doesNotMatch(reading(),/<text/);
 board.onpointerdown(pointer(9,10));await release(9,10);
 assert.match(reading(),/5\.00″/);
 board.onpointerdown(pointer(4,4));board.onpointermove(pointer(10,4));
 assert.match(reading(),/6\.00″/);
 events.keydown({key:'Escape'});await release(10,4);
 assert.match(reading(),/5\.00″/);
 assert.equal(view.scrollLeft,120);
 assert.deepEqual(room.state,before);assert.equal(calls.length,0);
 $('cancel').onclick();
 board.onpointerdown(pointer(8,8));board.onpointermove(pointer(7,8));await release(7,8);
 assert.equal(view.scrollLeft,140);
 start();move(7,5);await release(7,5);
 assert.equal(calls.length,1);assert.equal(room.state.models[0].x,7);
});
test('Clear drag commits once, Shift keeps the preview and Escape cancels',async()=>{
 const {room,$,start,move,release,events,calls}=table();
 start();move(7,5);await release(7,5,true);
 assert.equal(calls.length,0);assert.equal($('moveChoices').hidden,false);
 events.keydown({key:'Escape'});
 start();move(8,5);
 assert.match($('moveSummary').textContent,/3.00″ from start/);
 await release(8,5);
 assert.equal(calls.length,1);assert.equal(room.state.models[0].x,8);
 assert.equal(room.history.length,1);
});
test('Intermediate camera frames preserve the movement proposal and use diagonal terrain shadows',async()=>{
 const {context,events,calls,start,move,release,$}=table();
 start();move(8,5);await release(8,5,true);
 $('angle').onclick();
 const read=script=>vm.runInContext(script,context);
 const snapshot=()=>read('JSON.stringify([state,proposal.command,proposal.legal,G.dist(...state.models)])');
 const before=snapshot();
 let frame;
 context.performance={now:()=>0};
 context.matchMedia=()=>({matches:false});
 context.requestAnimationFrame=fn=>{frame=fn;return 9;};
 events.keydown({key:'e',preventDefault(){}});
 frame(180);
 assert.equal(read('viewYaw'),45);
 assert.equal(snapshot(),before);
 const occluded=(x,y)=>read('!!behindTerrain({x:'+x+',y:'+y+',z:0,r:.3})');
 assert.ok(occluded(12,5));
 assert.ok(!occluded(11.6,10.8));
 frame(360);
 assert.equal(read('viewYaw'),90);
 assert.ok(occluded(11.6,10.8));
 assert.equal(snapshot(),before);
 assert.deepEqual(calls,[]);
});
test('Quarter turns update x-ray and top down clears all projection',()=>{
 const {room,$,context,events,receive}=table();
 Object.assign(room.state.models[0],{x:14,y:5,z:0});
 room.state.rev++;receive();
 $('angle').onclick();
 assert.match($('board').innerHTML,/behind-terrain/);
 const key=(key,repeat=false)=>events.keydown({key,repeat,preventDefault(){}});
 key('e');assert.equal(vm.runInContext('yaw',context),90);
 assert.doesNotMatch($('board').innerHTML,/behind-terrain/);
 key('e',true);assert.equal(vm.runInContext('yaw',context),90);
 key('q');assert.match($('board').innerHTML,/behind-terrain/);
 $('topView').onclick();assert.doesNotMatch($('board').innerHTML,/behind-terrain|id="world"/);
});

test('All 18 legacy matchup standees have distinct SVGs, with no player text or network references',()=>{
 const miniature=require('../public/miniatures.js'),models=R.applyCommand(R.newRoom('high'),{type:'loadBand',side:'B',presetId:'say'}).reserve;
 const drawings=models.map(m=>miniature(m));
 assert.equal(new Set(drawings).size,18);
 for(const m of models){
   const svg=miniature({...m,name:'<script>',role:'<invalid>',kit:['<invalid>']});
   assert.doesNotMatch(svg,/script|invalid|href|https?:|NaN|undefined/);
   assert.match(svg,/<path/);
 }
});

test('Deployment previews are local, clearable and use the same snap as confirmation',async()=>{
 const {room,$,context,receive,calls,events}=table();
 room.state=R.newRoom('high').state;
 room.state.rev=3;
 receive();context.choose('a1');
 context.stageDeployment({x:10,y:7});
 assert.match($('deployLayer').innerHTML,/data-draft/);
 events.keydown({key:'Escape'});
 assert.equal($('deployLayer').innerHTML,'');
 context.stageDeployment({x:10,y:8});
 context.stageDeployment({x:10,y:11});
 assert.equal(calls.length,0);
 const spot=vm.runInContext('draft.spot',context);
 await $('confirmDeploy').onclick();
 assert.equal(calls.length,1);
 assert.equal(room.state.models[0].x,spot.x);
 assert.equal(room.state.models[0].y,spot.y);
 assert.equal(room.state.deploy,'B');
 assert.equal(vm.runInContext('draft',context),null);
});

test('Crowded x-ray markers retain rings and move visible terrain text into the profile',()=>{
 const {room,$,receive,context}=table(0);
 const s=room.state;
 Object.assign(s.models[0],{x:14,y:5,name:'Selected trooper'});
 Object.assign(s.models[1],{x:15.1,y:5});
 s.terrain[0].name='Bunker';
 s.rev++;receive();context.choose('a1');
 $('angle').onclick();
 const svg=$('board').innerHTML;
 assert.match(svg,/behind-terrain/);
 assert.doesNotMatch(svg,/<text[^>]*>Behind |Selected trooper/);
 assert.equal($('terrainNote').textContent,'Behind Bunker · Ground');
 $('topView').onclick();
 assert.equal($('terrainNote').textContent,'');
});

test('Field guide follows the selected model, melee, Dash and handoff without issuing commands',()=>{
 const {room,$,context,receive,calls}=table();
 const s=room.state,a=s.models[0];
 assert.equal($('coachTitle').textContent,'Choose an action');
 s.models[1].x=6.1;s.rev++;receive();
 assert.equal($('coachTitle').textContent,'In melee');
 s.models[1].x=23;a.dashReady=true;s.rev++;receive();
 assert.equal($('coachTitle').textContent,'Dash succeeded');
 a.dashReady=false;a.activated=true;s.active=null;s.rev++;receive();
 assert.equal($('coachTitle').textContent,'Activation finished');
 $('guideToggle').onclick();
 assert.ok($('coach').hidden);
 assert.equal(calls.length,0);
});

test('Guided shooting keeps overrides accessible and groups them after clear shots',()=>{
 const {room,$,receive}=table(2);
 const s=room.state;
 s.models.push({...s.models[1],id:'far',x:45,y:45});
 s.rev++;receive();
 $('tabShoot').onclick();
 const html=$('targets').innerHTML;
 assert.match(html,/data-override="false".*Unavailable targets.*data-override="true"/);
 $('guideToggle').onclick();
 assert.doesNotMatch($('targets').innerHTML,/Unavailable targets/);
 assert.match($('targets').innerHTML,/Override/);
});

test('Battle guide displays centralized descriptions, legacy notes and scoped variant references',()=>{
 const {context}=table();
 const model={abilities:['Strong','Laying On Hands'],kit:['Musical Instrument'],variant:'red',upgrades:['up_gunsblazing']};
 const guide=context.keywordGuide(model);
 assert.match(guide,/Wear and Tear/);assert.match(guide,/Gunslinger/);
 assert.match(guide,/Legacy behavior:/);assert.match(guide,/Friendly models within 4/);
 assert.doesNotMatch(guide,/Pilgrim Dash restriction/);
 assert.doesNotMatch(context.keywordGuide({abilities:['Unknown ability'],kit:[]}),/Unknown ability/);
});

test('Hero Profile keeps manual tools collapsed and distinguishes spent actions from missing targets',()=>{
 const {room,$,receive,calls}=table(),s=room.state;
 const m=s.models[0];
 m.role='A very long <custom> model type';
 m.spent=['Move','Dash','Shoot'];
 s.rev++;receive();
 const profile=$('profile').innerHTML;
 assert.match(profile,/data-type="A very long &lt;custom&gt; model type"/);
 assert.match(profile,/class="stats".*class="pools".*id="actionTabs".*id="dash" disabled><svg .*Dash<small>Spent.*<summary>Advanced<\/summary>.*End activation/);
 assert.doesNotMatch(profile,/id="manualTools"[^>]* open/);
 const tabs=$('actionTabs').innerHTML;
 assert.match(tabs,/Move<small>Spent.*Shoot<small>Spent.*Fight<small>No target/);
 m.spent=[];s.rev++;receive();
 assert.doesNotMatch($('actionTabs').innerHTML,/Spent/);
 assert.deepEqual(calls,[]);
});

test('Relic Hunt renders six clickable markers, exact polygon terrain, 12-inch strips and angled view',()=>{
 const {room,$,receive,context}=table();
 room.state=R.newRoom('relic').state;room.state.rev=1;receive();
 const top=$('board').innerHTML;
 assert.equal((top.match(/data-relic="relic\d"/g)||[]).length,6);
 assert.match(top,/x="36" width="12" height="48"/);
 assert.match(top,/data-surface="-3"/);
 assert.match(top,/rhMetal/);
 assert.doesNotMatch(top,/NaN|undefined/);
 $('angle').onclick();
 const angle=$('board').innerHTML;
 assert.match(angle,/id="world"/);assert.match(angle,/data-relic="relic3"/);
 assert.doesNotMatch(angle,/NaN|undefined/);
 const s=room.state,r=s.relicHunt.relics[0],a=s.reserve[0];
 s.deploy=null;s.reserve=[];s.models=[{...a,x:r.x,y:r.y,z:r.z}];s.active=a.id;s.rev++;
 let quick='';$('hudQuick').insertAdjacentHTML=(_,html)=>{quick+=html;};
 receive();context.choose(a.id);
 assert.match(quick,/Claim relic 1 · 1 VP/);
 assert.match($('scores').innerHTML,/Relic Hunt/);
});
