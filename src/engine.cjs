const {randomInt}=require('node:crypto');
const G=require('../public/geometry.js');
const {W,baseRange,visibility,planMove,hitsRect,attackInfo,surface}=G;
function roll(mod=0,mode='success',count=2,rng=randomInt){if(!Number.isInteger(mod)||!Number.isInteger(count)||Math.abs(mod)>12||count<1||count>30)throw Error('Invalid dice settings');const dice=Array.from({length:mode==='raw'?count:count+Math.abs(mod)},()=>rng(1,7));const ranked=dice.map((v,i)=>({v,i})).sort((a,b)=>a.v-b.v||a.i-b.i);const chosen=mode==='raw'?ranked:mod<0?ranked.slice(0,count):ranked.slice(-count);const keptIndices=chosen.map(x=>x.i),kept=chosen.map(x=>x.v);return {dice,kept,keptIndices,total:kept.reduce((a,b)=>a+b,0)};}
const success=total=>total<7?'Failure':total>=12?'Critical success':'Success';
const injury=total=>total<=1?'No effect':total<=6?'Minor hit':total<=8?'Down':'Out of action';
function initial(){return {rev:0,turn:1,active:null,pending:null,lastRoll:null,undoDepth:0,undoLabel:null,undoRequest:null,undoSerial:0,terrain:[
 {id:'t1',name:'Ruined wall',x:15,y:4,w:1.5,h:10,z:3.5,kind:'wall',solid:true,opaque:true,cover:true},
 {id:'t2',name:'Bunker roof',x:13,y:22,w:5,h:5,z:3,kind:'platform',solid:false,opaque:true,cover:true},
 {id:'t3',name:'Sandbags',x:23,y:13,w:7,h:1,z:.8,kind:'cover',solid:false,opaque:true,cover:true},
 {id:'t4',name:'Rubble',x:5,y:16,w:6,h:5,z:0,kind:'difficult',solid:false,opaque:false,cover:false},
 {id:'t5',name:'Hill · lower',x:24,y:22,w:8,h:8,z:1,kind:'platform',solid:false,opaque:true,cover:true},
 {id:'t6',name:'Hill · upper',x:26,y:24,w:5,h:4,z:3,kind:'platform',solid:false,opaque:true,cover:true}
 ],models:[
 {id:'a1',name:'Jergal',side:'A',x:5,y:7,r:.63,m:6,range:24},
 {id:'a2',name:'Faker',side:'A',x:7,y:12,r:.63,m:6,range:12},
 {id:'a3',name:'Rifleman',side:'A',x:6,y:26,r:.55,m:6,range:24},
 {id:'b1',name:'Lieutenant',side:'B',x:28,y:7,r:.79,m:6,range:18},
 {id:'b2',name:'Sniper',side:'B',x:28,y:19,r:.63,m:6,range:36},
 {id:'b3',name:'Rifleman',side:'B',x:29,y:27,r:.55,m:6,range:24,z:3}
 ].map(u=>({z:0,bodyHeight:1.5,ranged:0,armour:0,blood:0,blessing:0,halfMove:false,tough:false,toughUsed:false,status:'Ready',activated:false,spent:[],dashReady:false,...u})),log:['Room created. Editable demo profiles; not official stats.']};}
const High=require('./high-ground.cjs');
const Relic=require('./relic-hunt.cjs');
const {createHooks,rejectClientEffects}=require('./effects.cjs');
const catalog=require('../data/index.cjs');
const hooks=createHooks(catalog);
const cannonProfiles=catalog.weapons.find(w=>w.id==='eq_autocannon').profiles;
function cannonMode(model,itemId,mode){
 const item=model?.equipment?.find(e=>e.instanceId===itemId);
 const profile=cannonProfiles.find(p=>p.id===mode);
 if(!profile||item?.id!=='eq_autocannon'||
    !hooks.sources(model).some(s=>s.effect==='autoCannon'&&s.instance===itemId))
   throw Error('Invalid Auto Cannon mode or item');
 return {itemId,mode,label:mode==='bursts'?'Bursts':'Full Auto',shots:profile.shots,
   risky:profile.traits.includes('risky'),reload:profile.traits.includes('reload')};
}
function apply(s,c,rng=randomInt,secrets={}){
 const H=G.boardHeight(s);
 const previousActive=s.active;
 let request;
 rejectClientEffects(c);
 const fail=m=>{throw Error(m)}, find=id=>s.models.find(m=>m.id===id),u=find(c.id);
 const need=()=>{if(!u)fail('Select a model');},live=()=>{need();if(u.status==='Out')fail('Model is out of action');},active=()=>{live();if(s.active!==u.id)fail('Activate this model first');requireSide(u.side);};
 const log=m=>{s.log.unshift(m);s.log=s.log.slice(0,100);};
 const num=(v,min,max)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)fail('Invalid number');return v;};
 const int=(v,min,max)=>{num(v,min,max);if(!Number.isInteger(v))fail('Use whole numbers for dice');return v;};
 const pos=p=>({x:num(p?.x,0,W),y:num(p?.y,0,H)}),string=(v,n=60)=>{if(typeof v!=='string'||!v.trim()||v.length>n)fail('Invalid text');return v.trim();};
 const covered=s.models.filter(m=>m.dugIn||m.fortified).map(m=>[m,m.x,m.y,m.z]);
 function clearCover(m){delete m.dugIn;delete m.fortified;}
 function trackHarness(m,path=[m],starting=false){
   if(m&&(m.dugIn||m.fortified)&&path.some(p=>G.dist(m,p)>1e-8))clearCover(m);
   if(!m||(!starting&&s.active!==m.id)||G.isDog(m))return;
   for(const dog of s.models){
     if(!G.isDog(dog)||dog.side!==m.side||dog.status==='Out'||!dog.abilities.includes('Grenade Harness')||
        !dog.equipment.some(e=>G.harnessItem(e.id))||m.harness?.includes(dog.id))continue;
     // Test the closest point of each travelled segment, not just its endpoints.
     if(path.some((b,i)=>{
       const a=path[i-1]||b,dx=b.x-a.x,dy=b.y-a.y;
       const t=Math.max(0,Math.min(1,((dog.x-a.x)*dx+(dog.y-a.y)*dy)/(dx*dx+dy*dy||1)));
       return baseRange({...m,...b},dog,s)<=1+1e-8||
         a.z===b.z&&baseRange({...m,x:a.x+t*dx,y:a.y+t*dy,z:a.z},dog,s)<=1+1e-8;
     }))(m.harness??=[]).push(dog.id);
   }
 }
 const end=(m,reason)=>{
   if(s.jointActivation?.members.includes(m.id)&&G.partner(m)){
     const mate=find(G.partner(m));
     if(mate){mate.activated=true;mate.dashReady=false;for(const key of ['harness','volley','cannonVolley','dive','aimed','offhand'])delete mate[key];}
   }
   delete m.harness;delete m.cannonVolley;delete m.volley;delete m.dive;delete m.aimed;m.activated=true;m.dashReady=false;s.active=null;log(m.name+' ends activation'+(reason?' — '+reason:''));};
 const opponent=side=>side==='A'?'B':'A';
 const actor=c.actor??'shared';
 if(!['A','B','shared'].includes(actor))fail('Choose Warband A, B or Shared.');
 const requireSide=side=>{if(side&&actor!=='shared'&&actor!==side)fail('Waiting for Warband '+side+'.');};
 const pending=(p)=>{const m=find(p.id),v=find(p.target);
   if(request?.modes.length&&m===request.actor)p.actionMode=c.actionMode;
   if(['strike','fight'].includes(p.kind)&&m?.profiles){
     const w=p.profile=G.loadout(m,true)[p.weapon];
     if(w.id==='eq_atonementbell'&&!p.off)fail('Atonement Bell is off-hand only.');
     p.injuryBonus=w.manual?w.bonus||0:0;
     p.risky=w.risky&&p.kind==='fight';
     if(w.pistol){
       p.mod+=(m.ranged||0)-(m.melee||0)+(m.aimed?2:0);
       p.details.push('Pistol · single ranged substitution');
     }
   }
   const weapon=p.profile??(p.kind==='shoot'?m?.gun:['strike','fight'].includes(p.kind)?m?.blades?.[p.weapon]:null);
   if(p.profile)p.details.push(p.profile.name+' · '+p.profile.traits.join(', '));
   if(weapon?.ignoreArmour)p.ignoreArmour=true;
   if(['shoot','fight','strike'].includes(p.kind)){
     p.elements=G.elementsFor(m,weapon,p.kind);
     for(const element of p.elements)p.details.push(element+' · extra Blood after injury unless negated');
   }
   if(p.kind==='dash'&&G.music(m,s)){p.mod++;p.details.push('Musical Instrument +1D');}
   if(weapon?.hit&&!(p.off&&weapon.traits?.includes('unwieldy'))){
     if(p.kind!=='shoot')p.mod+=weapon.hit;
     p.details.push(weapon.name+' '+(weapon.hit>0?'+':'')+weapon.hit+'D to hit');
   }
   if(['fight','strike','trample','grind'].includes(p.kind)&&!weapon?.pistol&&
      m.chargedTargets?.includes(v.id)&&G.equipped(v,'eq_trenchpolearm')){
     p.mod--;p.details.push('Polearm Block −1 success die');
   }
   if(['fight','strike','trample','grind'].includes(p.kind)&&G.fearPenalty(m,v,s)){
     p.mod--;p.details.push('Fear −1 success die');
   }
   if(!m?.catalogUnit&&m?.abilities?.includes('Agile')&&['dash','climb','jump','dive'].includes(p.kind)){p.mod++;p.details.push('Agile +1');}
   if(p.mode==='success'&&m){
     hooks.run(p.kind==='injury'?'preInjury':'preSuccess',[m,v],{state:s,actor:m,target:v,pending:p});
     const stamp=hooks.stamp([m,v]);
     if(stamp.length)p.effectSources=stamp;
   }
   const stage=p.kind==='injury'?'injurySpend':p.mode!=='raw'&&m?.blood>0&&!p.protectedRoll?'opponentBlood':'roll';
   s.pending={...p,key:'roll-'+(s.rev+1),rollerSide:m?.side??p.side??(p.kind==='free'&&actor!=='shared'?actor:null),stage,blood:0,blessing:0,bloodbath:false,deadly:!!p.deadly};
 };

 function chargeResult(a,b,startHeight){
   if(baseRange(a,b,s)>1+1e-8)return 'Charge fell short.';
   if(!G.landingLegal(a,b,a,s))fail('Charge has no legal landing.');
   if(startHeight===a.z)return 'Reached '+b.name+'. Choose Fight.';
   s.pending={kind:'chargeLanding',stage:'landing',action:'Charge',key:'landing-'+(s.rev+1),
     id:a.id,target:b.id,rollerSide:a.side};
   return 'Confirm a landing within 1″ of '+b.name+'.';
 }
 function performCharge(m,v,budget,method){
   const startHeight=m.z;
   const path=G.chargePath(m,v,s,budget,method);
   const destination={x:path.x,y:path.y,z:path.z};
   m.spent.push('Charge');
   (m.chargedTargets??=[]).push(v.id);
   if(path.crossing?.risky){
     const {up,before,landing,dive}=path.crossing;
     pending({kind:dive?'dive':up?'climb':'jump',action:'Charge',mode:'success',risky:true,id:m.id,target:v.id,mod:0,
       title:m.name+(dive?' · Diving Charge':up?' · Charge climb':' · Charge jump'),destination,failure:up?before:landing,
       details:[dive?'Pass: +1 melee die this activation. Fail: land Down in melee.':up?'Climb for 3″ or stop below.':'Jump for 0″ or land Down.','Undo to take back the entire charge.']});
     return 'Resolve the ledge roll.';
   }else{
     trackHarness(m,path.path);
     Object.assign(m,destination);
     return chargeResult(m,v,startHeight);
   }
 }
 function shotUsed(m,p,v){
   const first=!m.spent.includes('Shoot');
   if(first)m.spent.push('Shoot');
   if(p.cannon)m.cannonVolley=p.cannon;
   const w=p.profile;
   if(w&&!m.volley){
     m.shootCount=(m.shootCount||0)+1;
     m.lastShot=w;
     m.pistolNext=!!w.sling;
     if(w.traits.includes('consumable')){
       const carrier=w.carrier?find(w.carrier):m;
       (carrier.consumed??=[]).push(w.instanceId);
     }
   }
   const shots=p.cannon?.shots??w?.shots??G.shots(m);
   if((first||m.volley||w)&&shots>1){
     m.volley??=[];
     m.volley.push({id:v.id,x:v.x,y:v.y,z:v.z,r:v.r});
     if(m.volley.length>=shots)delete m.volley;
   }
 }
 function teamHit(p,v){
   const joint=s.jointActivation,m=find(p.id);
   if(!joint||!joint.members.includes(p.id)||m.side===v.side||s.active!==p.id)return false;
   const hits=joint.hits[p.id]??=[];
   if(!hits.includes(v.id))hits.push(v.id);
   return !!joint.hits[G.partner(m)]?.includes(v.id);
 }
 function hitQueue(p,targets,critical){
   const [v,...rest]=targets;
   if(!v)return;
   const concentrated=teamHit(p,v);
   const w=p.profile,tags=w?.traits||[];
   const down=p.kind!=='shoot'&&v.status==='Down';
   const ignore=p.ignoreArmour||critical&&p.kind==='shoot'&&(w?.abilities?.includes('ab_bullseye')||w?.carrier&&w.abilities.includes('ab_liquidfire'));
   const elements=(p.elements||[]).filter(x=>!G.negates(v,x));
   const crit=critical?(tags.includes('critical')?2:1):0;
   const dice=(w?.injuryDice||0)+(tags.includes('shotgun')&&p.long?-1:0);
   const artificial=G.hasTrait(v,'Artificial Life');
   const adjust=(p.injuryBonus||0)-(ignore?0:v.armour||0);
   pending({kind:'injury',whip:!!p.whip,concentrated,weaponInstance:w?.instanceId,critical,long:p.long,shrapnel:!!p.elements?.includes('Shrapnel'),...(p.cannon?{cannon:p.cannon}:{}),elements,attack:p.kind,diving:p.diving,defended:p.defended,
     id:p.id,target:v.id,title:'Injury · '+v.name+(p.cannon?' · '+p.cannon.label:''),mode:'success',
     ...(rest.length?{splash:{attack:p,ids:rest.map(x=>x.id)}}:{}),
     deadly:tags.includes('deadly'),mod:crit+dice+Number(down)-Number(artificial),adjust,
     details:[...(p.whip?['Whip of God · optional −1 injury die']:[]),...(concentrated?['Concentrated Attack · Bloodbath costs 3']:[]),...(artificial?['Artificial Life −1 injury die']:[]),...(p.elements||[]).map(x=>x+(elements.includes(x)?' +1 Blood after injury':' negated')),
       ...(dice?['Weapon injury dice '+dice]:[]),...(p.injuryBonus?['Weapon injury adjustment '+p.injuryBonus]:[]),
       ...(down?['Down in melee +1 injury die']:[]),crit?'Critical hit +'+crit+' injury dice':'Normal hit',
       ignore?'Ignore Armour':'Armour '+(-(v.armour||0)),...(rest.length?[rest.length+' more blast hits']:[])]});
 }
 function nextSplash(p){
   if(p.splash)hitQueue(p.splash.attack,p.splash.ids.map(find),false);
 }
 function cannonShot(m,attack,mode){
   const shot=(m.volley?.length||0)+1;
   const label=mode.label+' '+shot+'/'+mode.shots;
   pending({...attack,cannon:mode,risky:mode.risky,title:attack.title+' · '+label,
     details:[...attack.details,'Auto Cannon · '+label+(mode.reload?' · Risky · Reload':'')]});
 }
 function finishCannon(m,mode){
   if(!m||m.volley||s.active!==m.id)return;
   if(!mode){
     if(m.lastShot?.traits.includes('reload'))end(m,'Reload');
     return;
   }
   delete m.cannonVolley;
   if(mode.reload)end(m,'Full Auto · Reload');
 }
 const requireStage=(p,stage)=>{if(p.stage!==stage)fail('Resolve the current '+p.stage+' step first.');};
 function moraleRoll(side,required=false,remaining=[]){
   const {leader,whip}=G.morale(side,s);
   const {ready,total,threshold}=G.moraleCount(side,s);
   pending({kind:'morale',mode:'success',side,mod:leader+whip,required,remaining,
     title:'Warband '+side+' · Morale'+(required?' · Turn '+s.turn:''),
     details:[...(required?[ready+' Ready of '+total+' · below '+threshold]:[]),
       'Standing Leader +'+leader+'D','Whip of God +'+whip+'D']});
   if(required)log('Warband '+side+' must check morale · '+ready+'/'+total+' Ready');
 }
 function startMorale(){
   const due=['A','B'].filter(side=>{
     const {ready,threshold}=G.moraleCount(side,s);
     return ready<threshold;
   });
   if(due.length)moraleRoll(due[0],true,due.slice(1));
 }
 const refund=p=>{const m=find(p.kind==='injury'?p.target:p.id);if(m){m.blood=Math.min(6,m.blood+(p.blood||0)+(p.bathCost||0));m.blessing=Math.min(6,m.blessing+(p.blessing||0));}};
 const ordinaryInjury=(v,applied,detail)=>{
   if(applied==='Minor hit')v.blood=Math.min(6,v.blood+1);
   if(applied==='Down'){v.blood=Math.min(6,v.blood+(v.status==='Down'?2:1));v.status='Down';if(s.active===v.id||s.jointActivation?.members.includes(v.id))end(v,'model down');}
   if(applied==='Out of action'){v.status='Out';if(s.active===v.id||s.jointActivation?.members.includes(v.id))end(v,'model out');}
   return applied+detail;
 };
 if(s.deploy){
   require('./ridge.cjs').deploy(s,c,requireSide,log);
   if(!s.deploy){
     hooks.reset(s,'battle');
     hooks.deployment(s,true);
     if(!s.pending&&!s.high)startMorale();
   }
   s.rev++;return s;
 }
 if(s.pending?.stage==='warbandSetup'){
   requireSide(s.pending.rollerSide);
   hooks.chooseSetup(s,c);
   if(!s.pending&&!s.high)startMorale();
   s.rev++;return s;
 }
 if(s.pending?.kind==='effectChoice'){
   hooks.choose(s,c);
   if(!s.pending&&!s.high&&s.deployedCount)startMorale();
   s.rev++;return s;
 }
 if(s.relicHunt?.finished)fail('Battle finished. Undo to revise the result.');
 if(s.high){
   if(s.high.finished)fail('Battle finished. Undo to revise the result.');
   if(!s.high.locked.A||!s.high.locked.B){
     if(c.type!=='priority')fail('Choose both secret priorities before play.');
     requireSide(c.side);High.choose(s,c,secrets);
     if(s.deployedCount&&s.high.locked.A&&s.high.locked.B)startMorale();
     log(c.side+' locked a secret priority.');s.rev++;return s;
   }
 }
 if(['regenerate','treat'].includes(s.pending?.stage)){
   const p=s.pending,m=find(p.id);
   requireSide(p.rollerSide);
   if(c.type!=='chooseRecovery'||p.key!==c.key||s.active!==p.id||!m||m.side!==p.rollerSide||
      c.id!==undefined&&c.id!==p.id||c.target!==undefined&&c.target!==p.target)fail('Stale recovery choice');
   if(c.choice==='skip')log(m.name+' declines recovery.');
   else if(p.stage==='regenerate'){
     if(c.choice!=='remove'||!m.blood||!G.hasKeyword(m,'kw_regenerate_1'))fail('Regeneration unavailable');
     m.blood--;
     const before=m.blessing;
     hooks.run('regeneration',[m],{state:s,actor:m,removed:1});
     log(m.name+' regenerates 1 Blood.'+(m.blessing>before?' Blessed Stigmata +1 Blessing.':''));
   }else{
     const v=find(p.target);
     if(!G.treatmentOptions(m,v,s).includes(c.choice))fail('Invalid Treat benefit');
     if(c.choice==='stand')v.status='Ready';
     else v.blood--;
     log(m.name+' treats '+v.name+(c.choice==='stand'?' · Ready':' · −1 Blood'));
   }
   s.pending=null;s.rev++;return s;
 }
 if(s.pending?.stage==='element'){
   const p=s.pending;
   if(c.type!=='chooseElement'||p.key!==c.key||!G.elements.includes(c.element))fail('Choose an element first.');
   requireSide(p.rollerSide);
   const caster=find(p.id);
   caster.element=c.element;s.pending=null;
   log(caster.name+' adds '+c.element+' to ranged attacks.');s.rev++;return s;
 }
 if(s.pending?.stage==='scatter'){
   const p=s.pending;
   requireSide(p.rollerSide);
   if(c.type!=='scatter'||p.key!==c.key)fail('Choose a valid scatter direction');
   const point=G.scatterPoints(s,find(p.target),p.distance,num(c.angle,0,360)).find(x=>x.z===c.z);
   if(!point)fail('Illegal scatter point');
   s.pending=null;
   log('Scatter '+p.distance+'″ to '+point.x.toFixed(2)+', '+point.y.toFixed(2)+' at '+point.z+'″');
   hitQueue(p.attack,G.blastTargets(s,find(p.id),point,p.attack.profile.blastIn),false);
   s.rev++;return s;
 }
 if(s.pending?.stage==='weaponMode'){
   const p=s.pending,m=find(p.id);
   requireSide(p.rollerSide);
   if(p.key!==c.key||(c.id!==undefined&&c.id!==p.id)||!m||s.active!==m.id||m.side!==p.rollerSide)fail('Stale Auto Cannon choice');
   if(c.type==='cancelRoll'){s.pending=null;log('Cancelled Auto Cannon choice.');}
   else{
     if(c.type!=='chooseCannonMode'||c.itemId!==p.itemId)fail('Choose a mode for the selected Auto Cannon');
     const mode=cannonMode(m,c.itemId,c.mode);
     cannonShot(m,p.attack,mode);
     log(m.name+' · Auto Cannon · '+mode.label);
   }
   s.rev++;return s;
 }
 if(s.pending?.stage==='forcedActivation'){
   const p=s.pending;
   requireSide(p.rollerSide);
   if(c.type!=='activate'||c.id!==p.id||c.key!==p.key)fail('Hold Your Fire! Activate the nominated enemy.');
   s.pending=null;
 }
 if(s.pending?.stage==='supportMove'){
   const p=s.pending;
   requireSide(p.rollerSide);
   if(c.type!=='supportMove'||c.key!==p.key||c.id!==p.id)fail('Choose the current support move.');
 }
 if(s.pending&&!['supportMove','directSorrow','placeCharge','freeStrike','chooseClimb','resolveRoll','cancelRoll','manualInjury','chooseBlood','chooseInjurySpend','chooseInjuryBlessing'].includes(c.type))fail('Resolve the pending dice prompt first.');
 const rolling=()=>{
   const p=s.pending;
   if(!p||p.key!==c.key)fail('No matching pending roll');
   if(p.mode==='success'&&p.id){
     if(p.cannon)cannonMode(find(p.id),p.cannon.itemId,p.cannon.mode);
     const current=hooks.stamp([find(p.id),find(p.target)]);
     if(JSON.stringify(current)!==JSON.stringify(p.effectSources||[]))fail('Stale effect sources');
   }
   return p;
 };
 if(!s.pending&&u?.dashReady&&s.active===u.id&&!['move','jumpDown','end','skipDash','status'].includes(c.type))fail('Finish or skip the successful Dash first.');

 if(s.resume&&!['continueMove','finishMove'].includes(c.type))fail('Choose where to use the remaining movement or stop.');
 function chooseCrossing(p,choice){
   const m=find(p.id);
   if(p.lookout&&(choice==='climbDown'||p.up&&choice==='risk'))fail('Use the 3″ lookout ladder.');
   if(choice==='climbDown'&&!p.up&&p.riskyEnd&&p.riskLeft>=3-1e-8){
     pending({kind:'climb',mode:'success',risky:true,mod:0,id:m.id,action:p.action,
       title:m.name+' · Climb down',destination:p.riskyEnd,failure:p.riskyBefore,
       offer:p,descentCost:3,
       details:['Pass: climb down for 3″. Fail: stay above and end activation.']});
     return;
   }
   if(choice==='risk'&&p.riskyEnd){
     pending({kind:p.up?'climb':'jump',mode:'success',risky:true,mod:0,id:m.id,action:p.action,
       title:m.name+(p.up?' · Climb':' · Jump down'),destination:p.riskyEnd,failure:p.up?p.riskyBefore:p.riskyEnd,
       offer:p,details:[p.up?'Pass: climb for 3″. Fail: stop below and end activation.':'Pass: descend for 0″. Fail: land Down and end activation.']});
     return;
   }
   if(choice==='safe'&&p.safeEnd){Object.assign(m,p.safeEnd);landed(m,{...p,remaining:p.safeLeft},0);}
   else if(choice!=='stop')fail('Choose an affordable crossing or stop here.');
   if(p.action==='Move'){if(!m.spent.includes('Move'))m.spent.push('Move');}else m.dashReady=false;
   s.pending=null;
   log(m.name+(choice==='stop'?' stops at the ledge.':' crosses for '+(p.lookout?3:6)+'″ without rolling.'));
 }
 function offerLedge(m,points,budget,r,action,continuing=false){
   const risk=planMove(m,points,budget,s,'risk').crossing;
   const safe=planMove(m,points,budget,s,'safe').crossing;
   const planned=c.planTop===true&&r.ledge.up;
   const advance=how=>planned?G.ascent(m,points,budget,s,how):null;
   const a=advance('risk'),b=advance('safe');
   const destination=t=>({x:t.x,y:t.y,z:t.z});
   if(c.ascent&&!(c.ascent==='risk'?a:c.ascent==='safe'?b:c.ascent==='stop'&&planned))fail('Climb unavailable at this destination');
   delete m.offhand;
   trackHarness(m,r.path);
   Object.assign(m,{x:r.x,y:r.y,z:r.z});
   s.pending={kind:'ledge',stage:'ledge',key:'ledge-'+(s.rev+1),id:m.id,rollerSide:m.side,
     action,title:m.name+' · '+action,remaining:r.ledge.remaining,up:r.ledge.up,lookout:r.ledge.lookout,continuing,
     riskyEnd:a?destination(a):risk?.landing??null,riskyBefore:risk?.before,riskLeft:a?.remaining??risk?.remaining,riskWalk:a?.walk,
     safeEnd:b?destination(b):safe?.landing??null,safeLeft:b?.remaining??safe?.remaining,safeWalk:b?.walk};
   log(m.name+' reaches the ledge · '+r.ledge.remaining.toFixed(2)+'″ remaining.');
   if(c.ascent)chooseCrossing(s.pending,c.ascent);
 }
 function landed(m,offer,cost){
   const remaining=Math.max(0,offer.remaining-cost);
   if(remaining>.025){
     s.resume={id:m.id,action:offer.action,remaining};
     log(m.name+' has '+remaining.toFixed(2)+'″ of '+offer.action+' left.');
   }
 }
 function directBell(owner,victim,distance,continuing=false){
   s.pending={kind:'sorrow',stage:'sorrowDirection',key:'direction-'+(s.rev+1),distance,continuing,
     id:owner.id,target:victim.id,rollerSide:owner.side,title:'Channelled Sorrow · '+victim.name};
 }
 function advanceRetreat(){
   const r=s.retreat,m=find(r.id);
   s.pending=null;
   if(m.status!=='Ready'&&!(r.forced&&m.status==='Down'&&r.wasDown)){log(m.name+' stopped before leaving melee');delete s.retreat;return;}
   while(r.queue.length){
     const striker=find(r.queue.shift());
     if(striker.status!=='Ready'||!G.weapons(striker).some((_,i)=>G.loadout(striker,true)[i]?.id!=='eq_atonementbell'))continue;
     s.pending={stage:'strikeChoice',kind:'reaction',id:striker.id,target:m.id,rollerSide:striker.side,
       key:'reaction-'+(s.rev+1),title:striker.name+' · Free strike?'};
     return;
   }
   delete s.retreat;
   if(r.forced){
     if(r.check){
       Object.assign(m,r.before);
       pending({kind:r.check,forced:true,bellOwner:r.bellOwner,remaining:r.remaining,id:m.id,mode:'success',risky:true,mod:0,
         title:m.name+' · Forced '+r.check,destination:r.destination,failure:r.check==='jump'?r.landing:r.before,
         details:['Channelled Sorrow · failure stops the forced move, not the attacker’s activation.']});
     }else Object.assign(m,r.destination);
     return;
   }
   if(r.edge){
     Object.assign(m,r.edge.before);
     s.pending={...r.edge,kind:'ledge',stage:'ledge',key:'ledge-'+(s.rev+1),id:m.id,
       rollerSide:m.side,action:'Disengage',title:m.name+' · Disengage'};
     log(m.name+' reaches the ledge after free strikes.');
     return;
   }
   Object.assign(m,r.destination);log(m.name+' disengages');
 }
 function promptAdvance(ids,dash=false){
   for(let i=0;i<ids.length;i++){
     const m=find(ids[i]);
     if(!m||m.status==='Out')continue;
     const {visible,routes}=G.supportRoutes(m,s,dash);
     if(dash&&!routes.length)return;
     if(visible&&!routes.length)continue;
     s.pending={kind:'support',stage:'supportMove',key:'advance-'+(s.rev+1),id:m.id,rollerSide:m.side,
       title:dash?'Pilgrim Dash':'Loudspeakers',dash,free:!visible,routes,remaining:ids.slice(i+1)};
     return;
   }
 }
 function finishAdvance(m,p){
   const enemy=G.engagedWith(m,s).find(v=>!p.engaged.includes(v.id));
   if(enemy&&!p.dash){
     if(!m.spent.includes('Charge'))m.spent.push('Charge');
     (m.chargedTargets??=[]).push(enemy.id);
     log(m.name+' charges '+enemy.name+' via Loudspeakers.');
   }
   if(!p.dash)promptAdvance(p.remaining);
 }
 const interrupts=['aim','charge','move','disengage','fight','special','manualRisky','manualCheck','dash','jumpDown','claimRelic'];
 if(u&&!s.pending&&interrupts.includes(c.type)){
   if(u.cannonVolley?.reload||u.volley&&u.lastShot?.traits.includes('reload'))
     fail(u.cannonVolley?'Finish Full Auto or stop shooting to Reload':'Finish shooting or stop to Reload');
   delete u.volley;delete u.cannonVolley;delete u.pistolNext;
 }
 if(u&&(['move','dash','jumpDown'].includes(c.type)||u.profiles&&['charge','disengage'].includes(c.type))&&G.blockedMove(u))fail('Heavy weapon fired. Cannot Move or Dash.');
 const shooter=u&&c.type==='shoot'?G.shooting(u,c.weaponId,s):null;
 if(shooter&&G.blockedShot(shooter))fail('Heavy weapon unavailable after Move or Dash.');
 if(u&&!s.pending){
   request={state:s,actor:u,weaponInstance:shooter?.gun?.instanceId,target:find(c.target),action:c.type,command:c,allowed:true,modes:[]};
   hooks.run('availability',[u,request.target],request);
   if(!request.allowed)fail(request.reason||'Action unavailable');
   hooks.run('mode',[u],request);
   if(request.modes.length&&!request.modes.includes(c.actionMode))fail('Choose a valid action mode');
   if(c.actionMode!==undefined&&!request.modes.length)fail('Unexpected action mode');
 }else if(c.actionMode!==undefined)fail('Unexpected action mode');
 switch(c.type){
 case 'aim':active();
   if(!request.canAim||u.status!=='Ready'||u.spent.includes('Aim'))fail('Aim unavailable');
   pending({kind:'aim',mode:'success',risky:true,mod:2,id:u.id,title:u.name+' · Aim',details:['Risky +2D · gain +2 ranged dice this activation']});break;
 case 'stopShooting':active();if(!u.volley)fail('No follow-up shot');delete u.volley;log(u.name+' finishes shooting.');finishCannon(u,u.cannonVolley);break;

 case 'flee':{
   if(!s.high||!['A','B'].includes(c.side))fail('Choose the fleeing side.');
   requireSide(c.side);High.finish(s,'Warband '+c.side+' fled',opponent(c.side),log);
 }break;
 case 'claimRelic':{
   active();const r=Relic.target(s,u,c.relic);
   pending({kind:'relic',relic:r.id,id:u.id,mode:'success',risky:false,mod:0,title:u.name+' · Claim relic '+r.number,details:['Success: '+(s.turn>s.relicHunt.maxTurns-2?2:1)+' VP. Each relic may be claimed once per turn.']});
 }break;
 case 'score':{
   requireSide(c.side);
   if(!['A','B'].includes(c.side))fail('Choose a side');
   s.scores??={A:{points:0,deeds:[]},B:{points:0,deeds:[]}};
   const tally=s.scores[c.side];
   if(c.deed!==undefined){
     const i=int(c.deed,0,5);
     if(tally.deeds.includes(i)){
       tally.deeds=tally.deeds.filter(x=>x!==i);
       if(tally.performers)delete tally.performers[i];
     }else{
       if(c.performer){
         const performer=find(c.performer);
         if(!G.gloryHound(performer)||performer.side!==c.side)fail('Select a friendly Red Brigade dog.');
         (tally.performers??={})[i]=performer.id;
       }
       tally.deeds.push(i);
     }
     log(c.side+' updated deed '+(i+1));
   }else{
     const n=int(c.delta,-1,1);
     if((s.high?G.vp(s,c.side):tally.points)+n<0)fail('No manual VP to remove');
     tally.points+=n;log(c.side+' '+(n>0?'+':'')+n+' VP');
   }
 }break;
 case 'morale':{
   if(s.active||!['A','B'].includes(c.side))fail('Choose a warband between activations.');
   requireSide(c.side);
   moraleRoll(c.side);
 }break;
 case 'supportMove':{
   const p=s.pending;
   if(p?.stage!=='supportMove')fail('No support move pending.');
   if(c.skip===true&&!p.dash){
     s.pending=null;
     log(u.name+' declines Loudspeakers.');
     promptAdvance(p.remaining);
     break;
   }
   let route;
   if(p.free){
     const q=planMove(u,[pos(c)],3,s,c.risk?'risk':'safe');
     if(q.used<.001&&!q.crossing)fail('Choose a legal move.');
     route={destination:{x:q.x,y:q.y,z:q.z},used:q.used};
     if(q.crossing?.risky)Object.assign(route,{check:q.crossing.up?'climb':'jump',failure:q.crossing.up?q.crossing.before:q.crossing.landing});
   }else route=p.routes[int(c.route,0,p.routes.length-1)];
   if(!route||!G.finalPosition(route.destination,u,s))fail('Invalid support route.');
   s.pending=null;
   const advance={remaining:p.remaining,dash:p.dash,engaged:G.engagedWith(u,s).map(m=>m.id)};
   if(p.dash)u.dashReady=false;
   log(u.name+' · '+p.title+' '+route.used.toFixed(2)+'″'+(route.target?' toward '+find(route.target).name:''));
   if(route.check){
     pending({id:u.id,kind:route.check,action:p.dash?'Dash':'Loudspeakers',advance,mode:'success',risky:true,mod:0,
       title:u.name+' · '+route.check,destination:route.destination,failure:route.failure,details:[p.title]});
   }else{
     Object.assign(u,route.destination);
     finishAdvance(u,advance);
   }
 }break;
 case 'special':{
   active();
   const name=c.name,ability=G.specials[name];
   if(!Object.hasOwn(G.specials,name)||!ability||!G.specialAvailable(u,name)||u.spent.includes(name))fail('Action unavailable');
   const v=find(c.target);
   if(['Hold Your Fire!','God is With Us!'].includes(name)&&!G.specialTargets(name,u,s).includes(v))fail('Invalid support target.');
   if(name==='Hold Your Fire!'){
     u.spent.push(name);end(u,name);
     s.pending={kind:'order',stage:'forcedActivation',key:'hold-'+(s.rev+1),id:v.id,rollerSide:v.side,title:name};
     log(v.name+' must activate next.');
     break;
   }
   if(['Enforced Orthodoxy','Loudspeakers'].includes(name)&&(c.target||u.status!=='Ready'))fail('Choose a ready support actor without a target.');
   if(name==='Grind To Dust'){
     if(!G.specialTargets(name,u,s).includes(v))fail('Select a visible Down enemy within 1″ on a base up to 32 mm.');
     const defended=G.visibility(u,v,s).cover;
     pending({kind:'grind',id:u.id,target:v.id,title:u.name+' · '+name+' → '+v.name,mode:'success',
       defended,mod:(u.melee||0)-Number(defended),details:['Weaponless melee '+(u.melee||0),...(defended?['Defended obstacle −1']:[])]});
     break;
   }
   if(name==='Fortify'&&(c.target||u.status!=='Ready'))fail('Fortify requires a ready model and no target.');
   if(['Trample','Medi-Kit'].includes(name)&&!G.specialTargets(name,u,s).includes(v))fail('No eligible target within 1″.');
   if(name==='Laying On Hands'&&!G.specialTargets(name,u,s).includes(v))fail('Select a friendly model within 6″');
   pending({id:u.id,kind:'special',name,target:v?.id,title:u.name+' · '+name,mode:'success',mod:ability.mod+Number(u.focus===name),risky:ability.risky,details:[ability.text,...(u.focus===name?['Skill bonus +1D']:[])]});
 }break;
 case 'disengage':{
   active();if(G.noRetreat(u))fail('No Retreat blocks voluntary disengagement.');const foes=G.engagedWith(u,s);
   if(!foes.length||u.spent.some(x=>['Move','Charge','Retreat'].includes(x)))fail('Disengage needs melee and unused movement');
   const exit=c.exit===undefined?pos(c):G.exits(u,s)[int(c.exit,0,23)]?.point;
   if(!exit)fail('Choose a marked exit');
   const plan=G.retreatPlan(u,exit,s);
   const destination={x:plan.x,y:plan.y,z:plan.z};
   if((!plan.used&&!plan.retreatEdge)||G.engagedWith({...u,...destination},s).length)fail('Choose a clear destination beyond melee range');
   delete u.offhand;u.spent.push('Retreat');
   s.retreat={id:u.id,destination,edge:plan.retreatEdge,queue:foes.map(v=>v.id)};
   advanceRetreat();
 }break;
 case 'directSorrow':{
   const p=rolling();requireStage(p,'sorrowDirection');requireSide(p.rollerSide);
   const victim=find(p.target);
   if(s.active!==p.id||!victim||victim.status==='Out'||(c.id!==undefined&&c.id!==p.id))fail('Invalid Bell displacement');
   if(p.continuing&&c.stop===true){s.pending=null;log(victim.name+' ends forced movement.');break;}
   if(!Array.isArray(c.points)||!c.points.length||c.points.length>20)fail('Invalid forced route');
   const route=G.sorrowPath(victim,s,p.distance,c.points.map(pos),c.cross===true);
   const {x,y,z,crossing}=route;
   const queue=G.engagedWith(victim,s).filter(m=>route.path.some(q=>baseRange({...victim,...q},m,s)>1+1e-8)).map(m=>m.id);
   s.retreat={id:victim.id,forced:true,wasDown:victim.status==='Down',destination:{x,y,z},queue,
     bellOwner:p.id,remaining:crossing?.remaining,
     check:crossing?.risky?(crossing.up?'climb':'jump'):null,before:crossing?.before,landing:crossing?.landing};
   log('Channelled Sorrow · '+victim.name+' · '+route.used.toFixed(2)+'″ of '+p.distance+'″');
   advanceRetreat();
 }break;
 case 'freeStrike':{
   const p=rolling();requireStage(p,'strikeChoice');requireSide(p.rollerSide);
   const striker=find(p.id),target=find(p.target);
   if(c.skip===true){log(striker.name+' declines free strike');advanceRetreat();break;}
   const w=G.weapons(striker)[int(c.weapon,0,20)];
   if(!w)fail('Select a melee weapon');
   const cover=visibility(striker,target,s).cover;
   pending({kind:'strike',weapon:c.weapon,defended:cover,injuryBonus:striker.blades?.[c.weapon]?.bonus??(w==='Sacrificial Blade'?2:0),mode:'success',id:p.id,target:p.target,title:striker.name+' · Free strike · '+w,
     mod:(striker.melee||0)-Number(cover),details:[target.name+' is disengaging.',cover?'Defended obstacle −1':'Single melee attack']});
 }break;

 case 'switchPartner':{
   active();
   const mate=find(G.partner(u));
   if(!mate||mate.status==='Out'||mate.side!==u.side||!s.jointActivation?.members.includes(u.id)||!s.jointActivation.members.includes(mate.id)||u.volley||u.cannonVolley||u.dashReady)fail('Cannot switch Fireteam member.');
   s.active=mate.id;
   log('Fireteam · '+mate.name+' takes over');
 }break;
 case 'activate': live();requireSide(u.side);if(s.active)fail('End current activation first');if(u.activated)fail('Already activated');s.active=u.id;
 if(c.joint!==undefined&&typeof c.joint!=='boolean')fail('Invalid Fireteam choice');
 if(c.joint===true){
   const mate=find(G.partner(u));
   if(!mate||G.partner(mate)!==u.id||mate.activated||mate.status==='Out'||mate.side!==u.side)fail('Fireteam partner unavailable.');
   hooks.joint(s,[u.id,mate.id]);
   if(mate.status==='Down'){mate.status='Ready';mate.halfMove=true;}
   trackHarness(mate,[mate],true);
 }else if(request?.partner)hooks.joint(s,[u.id,request.partner]);
 if(u.blood>0&&G.hasKeyword(u,'kw_regenerate_1')){
   s.pending={kind:'recovery',stage:'regenerate',key:'regen-'+(s.rev+1),id:u.id,rollerSide:u.side,title:u.name+' · Regenerate 1'};
 }else if(G.hasTrait(u,'Mastery of the Elements')&&!u.element&&u.range>0){
   s.pending={kind:'element',stage:'element',key:'element-'+(s.rev+1),id:u.id,rollerSide:u.side,title:u.name+' · Mastery of the Elements'};
 }
 if(u.status==='Down'){u.status='Ready';u.halfMove=true;log(u.name+' stands up — half movement this turn');}log(u.name+' activates');break;
 case 'end': active();end(u,u.cannonVolley?.reload?'Full Auto · Reload':'');break;
 case 'turn':if(s.active)fail('End activation first');if(s.high){High.round(s,secrets,log);if(s.high.finished)break;}if(s.relicHunt&&s.turn===s.relicHunt.maxTurns){Relic.finish(s,log);break;}if(s.relicHunt)Relic.endTurn(s,log);hooks.reset(s,'turn');s.turn++;for(const m of s.models){m.activated=false;m.spent=[];delete m.chargedTargets;delete m.volley;delete m.cannonVolley;delete m.dive;delete m.offhand;delete m.lastShot;delete m.shootCount;delete m.firstBlade;delete m.pistolNext;delete m.aimed;m.dashReady=false;m.halfMove=false;}log('Turn '+s.turn);startMorale();break;
 case 'placeCharge':{
   const p=rolling();requireStage(p,'landing');requireSide(p.rollerSide);
   const m=find(p.id),v=find(p.target),q=pos(c);
   if(!G.landingLegal(m,v,q,s))fail('Choose open space on the target’s level within 1″, clear of other enemies.');
   Object.assign(m,q,{z:surface(q,s)});
   s.pending=null;
   log(m.name+' lands beside '+v.name+' · '+baseRange(m,v,s).toFixed(2)+'″ apart.');
 }break;
 case 'charge':case 'fight':{
   active();
   const v=find(c.target);
   if(!v)fail('Choose an enemy');
   const whip=c.type==='fight'&&v.side===u.side&&u.abilities?.includes('Whip of God');
   const info=G.combat(u,v,s,whip);
   if(info[c.type])fail(info[c.type]);
   if(c.type==='charge'){
     const need=G.needed(u,v,s,c.method==='risk'?'risk':'safe');
     if(!need)fail('This route cannot reach melee even on a '+G.chargeDie(u)+'.');
     if(G.capped(u)){
       delete u.offhand;
       log(u.name+' · Heavy · '+performCharge(u,v,Math.min(6,G.reach(u)),c.method==='risk'?'risk':'safe'));
       break;
     }
     pending({kind:'charge',mode:'raw',count:G.shockCharge(u)?2:1,id:u.id,target:v.id,mod:0,method:c.method==='risk'?'risk':'safe',
       title:u.name+' · Charge → '+v.name,details:['Need '+need+'+ to reach melee.','Move '+G.reach(u)+'″ + '+(G.shockCharge(u)?'Shock Charge (higher of 2D6)':'1D'+G.chargeDie(u))+', maximum 12″.','Measured route · '+baseRange(u,v,s).toFixed(2)+'″ to contact. Fight separately within 1″.']});
   }else{
     const w=info.options.find(x=>x.i===(c.weapon??info.options[0].i));
     if(!w)fail('Choose an unused melee weapon');
     const off=u.spent.includes('Fight')&&!G.loadout(u,true)[w.i]?.sling;
     pending({kind:'fight',whip:!!whip,off,defended:info.cover,diving:!!u.dive,injuryBonus:u.blades?.[w.i]?.bonus??(w.name==='Sacrificial Blade'?2:0),id:u.id,target:v.id,mode:'success',weapon:w.i,
       title:u.name+' · '+w.name+' → '+v.name,
       mod:(u.melee||0)+Number(!!u.dive)-Number(info.cover)-Number(off)+int(c.mod??0,-6,6),
       details:[u.dive?'Diving charge +1':'','Melee '+(u.melee||0),info.cover?'Defended obstacle −1':'',off?'Off hand −1':'','Adjust special weapon effects manually.'].filter(Boolean)});
   }
 }break;
 case 'dash':active();if(c.boost!==undefined&&(typeof c.boost!=='boolean'||c.boost&&!G.equipped(u,'eq_holydieselengine')))fail('Advanced Design unavailable');if(u.spent.includes('Dash'))fail('Dash already attempted');if(u.status==='Down')fail('Resolve standing up manually first');pending({kind:'dash',boost:!!c.boost,id:u.id,title:u.name+' · Dash',mode:'success',risky:true,mod:int(c.mod??0,-12,12)+(u.dashBonus||0),details:[...(u.dashBonus?['Warband bonus · +1 Dash die']:[]),'Risky roll: failure ends activation.']});break;
 case 'manualCheck':case 'manualRisky':active();{const risky=c.type==='manualRisky';pending({kind:c.type,id:u.id,title:u.name+' · '+string(c.label||(risky?'Risky action':'Success action')),mode:'success',risky,mod:int(c.mod??0,-12,12),details:[risky?'Resolve special effects by agreement. Failure ends activation.':'Resolve special effects by agreement.']});}break;
 case 'skipDash':active();if(!u.dashReady)fail('No pending Dash');u.dashReady=false;log(u.name+' skips Dash movement');break;
 case 'jumpDown':{
   active();
   if(c.action!==(u.dashReady?'Dash':'Move'))fail('Choose the current movement action');
   if(!u.dashReady&&u.spent.some(x=>['Move','Retreat','Charge'].includes(x)))fail('Movement used');
   const routes=G.jumps(u,s),route=c.edge===undefined?routes[0]:routes.find(x=>x.name===c.edge);
   if(!route)fail('No clear reachable landing. Check the edge or disengage first.');
   const left=Math.max(0,G.reach(u)-route.cost);
   pending({kind:'jump',id:u.id,mode:'success',risky:true,mod:0,action:c.action,jumpLeft:left,
     title:u.name+' · Jump down · '+route.name,destination:route.landing,failure:route.landing,
     details:['Approach '+route.cost.toFixed(2)+'″ · Descent 0″ on success.',
       'Pass: land and spend up to '+left.toFixed(2)+'″. Fail: land Down and end activation.']});
 }break;
 case 'continueMove':case 'finishMove':{
   active();
   if(!s.resume||s.resume.id!==u.id)fail('No remaining movement');
   if(c.type==='continueMove'){
     if(!Array.isArray(c.points)||!c.points.length||c.points.length>20)fail('Invalid route');
     const points=c.points.map(pos),budget=s.resume.remaining;
     const r=planMove(u,points,budget,s,'safe',true);
     if(r.ledge){const action=s.resume.action;delete s.resume;offerLedge(u,points,budget,r,action,true);break;}
     if(r.used<.001)fail('Choose a clear point on this level or stop.');
     trackHarness(u,r.path);
     Object.assign(u,{x:r.x,y:r.y,z:r.z});
     log(u.name+' continues '+s.resume.action+' for '+r.used.toFixed(2)+'″.');
   }else log(u.name+' finishes movement.');
   delete s.resume;
 }break;
 case 'chooseClimb':{
   const p=rolling();requireStage(p,'ledge');requireSide(p.rollerSide);
   chooseCrossing(p,c.choice);
 }break;
 case 'move':active();if(u.status==='Down')fail('Resolve standing up manually first');if(!['Move','Dash'].includes(c.action))fail('Invalid action');if(u.dashReady&&c.action!=='Dash')fail('Finish Dash first');if(c.action==='Move'&&(u.spent.includes('Move')||u.spent.includes('Retreat')||u.spent.includes('Charge')))fail('Move already used');if(c.action==='Dash'&&!u.dashReady)fail('Pass Dash roll first');if(!Array.isArray(c.points)||!c.points.length||c.points.length>20)fail('Invalid route');{const points=c.points.map(pos),budget=G.reach(u);
 if(!['safe','risk',undefined].includes(c.method))fail('Invalid movement method');
 const r=planMove(u,points,budget,s,c.method,true);
 if(r.ledge){
   offerLedge(u,points,budget,r,c.action);
   break;
 }
 if(r.used<.001&&!r.crossing)fail(r.reason);
 const destination={x:r.x,y:r.y,z:r.z};
 if(r.crossing?.risky){
   const {up,before,landing}=r.crossing;
   pending({kind:up?'climb':'jump',id:u.id,mode:'success',risky:true,mod:0,
     title:u.name+(up?' · Climb':' · Jump down'),action:c.action,destination,
     failure:up?before:landing,details:[up?'Pass: climb for 3″. Fail: stop below and end activation.':'Pass: descend for 0″. Fail: land Down and end activation.']});
   break;
 }
 trackHarness(u,r.path);
 delete u.offhand;Object.assign(u,destination);if(c.action==='Move')u.spent.push('Move');else u.dashReady=false;
 log(u.name+' '+c.action+': '+r.used.toFixed(2)+'″ allowance used — '+r.reason);}break;
 case 'place':live();requireSide(u.side);{
   const p=pos(c);p.z=surface(p,s);
   if((c.z!=null&&num(c.z,s.relicHunt?-3:0,24)!==p.z)||!G.finalPosition(p,u,s))fail('Choose a clear, fully supported base position.');
   Object.assign(u,p);log('MANUAL: '+u.name+' placed at '+u.x.toFixed(1)+', '+u.y.toFixed(1)+' · elevation '+u.z+'″');}break;
 case 'shoot':active();{
   const w=u.profiles?shooter.gun:null;
   if(G.isDog(u)&&!w)fail('Trench Dogs cannot Shoot harness grenades.');
   if((c.weaponId!=null&&w?.instanceId!==c.weaponId)||(u.profiles&&!w?.instanceId))fail('Choose an equipped ranged weapon');
   if((w||!c.override)&&!G.assault(shooter)&&u.spent.some(x=>['Charge','Fight'].includes(x)))fail('Requires Assault');
   const v=find(c.target);
   if(!v||v.id===u.id||v.status==='Out'||v.side===u.side)fail('Invalid target');
   if((w||!c.override||request.cannon)&&!G.canShoot(shooter,v,s))fail('No shots left or target outside the 6″ group.');
   const info=attackInfo(shooter,v,s),manual=!!c.override;
   const engaged=G.engagedWith(u,s).length,friendly=G.engagedWith(v,s).some(x=>x.id!==u.id);
   if(!manual&&(!info.visible||!info.inRange||engaged||friendly&&!w?.blastIn))fail('Target restricted; adjudicate melee or LOS and use override if appropriate.');
   const details=['Ranged '+(u.ranged||0),info.penalty?'Long range −1':info.long?'Long range':'Short range',info.high?'Elevation +1':'No elevation bonus',
     info.cover?'Suggested cover −1':'No suggested cover',u.aimed?'Aim +2':'',u.status==='Down'?'Down −1':'',manual?'Manual exception — check target and modifiers':''].filter(Boolean);
   const attack={kind:'shoot',profile:w,long:info.long,injuryBonus:w&&!w.manual?0:u.gun?.bonus??0,id:u.id,target:v.id,
     title:u.name+' → '+v.name,mode:'success',risky:!!(shooter.gun?.risky||c.risky),mod:int(c.mod??0,-6,6)+info.mod,details,manual};
   if(!request.cannon){
     if(c.mode!==undefined||c.itemId!==undefined)fail('Unexpected weapon mode');
     if(w?.traits.includes('flamethrower')){
       shotUsed(u,attack,v);
       delete u.offhand;
       hitQueue({...attack,elements:G.elementsFor(u,w,'shoot'),ignoreArmour:true},[v],false);
       log(u.name+' · Flamethrower automatic hit');
     }else pending(attack);
     break;
   }
   if(c.mode!==undefined||c.itemId!==undefined||c.risky)fail('Choose Auto Cannon mode at the prompt');
   if(u.cannonVolley){
     if(u.cannonVolley.itemId!==request.cannon)fail('Stale Auto Cannon item');
     cannonShot(u,attack,cannonMode(u,request.cannon,u.cannonVolley.mode));
   }else{
     s.pending={kind:'cannonMode',stage:'weaponMode',key:'mode-'+(s.rev+1),id:u.id,target:v.id,
       rollerSide:u.side,itemId:request.cannon,title:'Auto Cannon · '+v.name,attack};
   }
 }break;
 case 'roll':{const mode=c.mode==='raw'?'raw':'success';pending({kind:'free',mode,title:(mode==='raw'?'Raw dice':'Success check')+(c.label===undefined?'':' · '+string(c.label)),mod:mode==='raw'?0:int(c.mod??0,-12,12),count:mode==='raw'?int(c.count,1,30):2,details:['Independent shared roll.']});}break;
 case 'chooseBlood':{let p=rolling();requireStage(p,'opponentBlood');const m=find(p.id);requireSide(opponent(m.side));const blood=int(c.blood??0,0,m.blood);m.blood-=blood;p.blood=blood;p.stage='roll';log('Warband '+opponent(m.side)+' '+(blood?'spends '+blood+' blood to penalize '+m.name:'declines to spend blood on '+m.name));}break;
 case 'chooseInjurySpend':{let p=rolling();requireStage(p,'injurySpend');requireSide(p.rollerSide);let v=find(p.target);const bath=!!c.bloodbath,deadly=p.deadly||!!c.deadly,bathCost=bath?G.bathPrice(v,p):0;int(bathCost,0,v.blood);const blood=int(c.blood??0,0,v.blood-bathCost);const mod=int(c.mod??p.mod,-12,12),adjust=int(c.adjust??p.adjust,-6,12);
 if(c.temper&&(!p.whip||c.temper!==true))fail('Whip of God unavailable.');
 if(Math.abs(mod+blood-Number(!!c.temper))>12)fail('Injury dice modifier exceeds prototype limit.');
 v.blood-=bathCost+blood;Object.assign(p,{bloodbath:bath,bathCost,blood,deadly,mod:mod-Number(!!c.temper),adjust,stage:v.blessing>0?'injuryBlessing':'roll'});
 log(p.title+' — '+(bath?'Bloodbath ('+bathCost+' blood)':'Normal injury')+(blood?' + '+blood+' extra blood':'')+(deadly?' · Deadly':''));}break;
 case 'chooseInjuryBlessing':{let p=rolling();requireStage(p,'injuryBlessing');let v=find(p.target);requireSide(v.side);let blessing=int(c.blessing??0,0,v.blessing);if(Math.abs(p.mod+p.blood-blessing)>12)fail('Final injury modifier exceeds prototype limit.');v.blessing-=blessing;p.blessing=blessing;p.stage='roll';log('Warband '+v.side+' '+(blessing?'spends '+blessing+' blessing on '+v.name:'declines injury blessing for '+v.name));}break;
 case 'cancelRoll':{let p=rolling();if(p.required)fail('Resolve the required morale check or undo the turn.');if(p.advance)fail('Undo the full movement action.');if(p.kind==='sorrow'||p.forced)fail('Undo the Fight instead.');if(s.retreat)fail('Use Undo for a disengage');if(p.stage==='ledge')fail('Choose a ledge option');if(p.action==='Charge')fail('Undo the charge instead');if(p.kind==='trample')fail('Undo the entire Trample action.');if(p.kind==='injury')fail('Resolve or choose manual injury');requireSide(p.rollerSide);refund(p);s.pending=p.offer?{...p.offer,key:'ledge-'+(s.rev+1)}:null;log('Cancelled unrolled prompt: '+p.title);}break;
 case 'manualInjury':{let p=rolling();if(p.kind!=='injury')fail('Not an injury prompt');requireSide(p.rollerSide);refund(p);s.pending=null;nextSplash(p);if(s.retreat)advanceRetreat();finishCannon(find(p.id),p.cannon);log('MANUAL injury: '+p.title+' — use dice tray and adjust markers/status by agreement.');}break;
 case 'resolveRoll':{let p=rolling();requireStage(p,'roll');requireSide(p.rollerSide);let m=find(p.id),v=find(p.target);
 if(c.blood!==undefined&&c.blood!==0)fail('Blood spending must be decided in its own step.');
 if(p.kind==='injury'&&(c.mod!==undefined||c.adjust!==undefined||c.blessing!==undefined&&c.blessing!==0))fail('Injury settings are locked; use the spending steps first.');
 let mod=p.mode==='raw'?0:p.kind==='injury'?p.mod+p.blood-p.blessing:int(c.mod??p.mod,-12,12)-p.blood;
 let count=p.mode==='raw'?p.count:p.kind==='injury'?(2+(p.deadly?1:0)+(p.bloodbath?1:0)):2,adjust=p.kind==='injury'?p.adjust:0;
 if(['charge','sorrow'].includes(p.kind)&&(c.mod||c.blessing))fail('Distance uses one unmodified die');
 let blessing=m&&p.kind!=='injury'?int(c.blessing??0,0,m.blessing):0;mod+=blessing;if(Math.abs(mod)>12)fail('Final modifier exceeds prototype dice limit');
 const shock=p.kind==='charge'&&count===2;
 if(shock)count=1;
 let r=roll(shock?1:mod,shock?'success':p.mode,count,(p.kind==='sorrow'||p.kind==='charge'&&G.chargeDie(m)===3)?()=>Math.ceil(rng(1,7)/2):rng),total=r.total+adjust,result=p.mode==='raw'?'Total':p.kind==='injury'?injury(total):success(total);if(blessing){m.blessing-=blessing;log(m.name+' spends '+blessing+' blessing');}s.pending=null;
 if(m&&!['fight','injury','strike'].includes(p.kind))delete m.offhand;
 const outcome={state:s,actor:m,target:v,pending:p,raw:result,result,detail:''};
 let effect='';
 if(p.kind==='sorrow'){
   effect='Drag the target for the '+total+'″ forced move.';
   directBell(m,v,total);
 }
 if(p.kind==='morale'){
   if(s.whipDice)delete s.whipDice[p.side];
   effect='Morale checked. Whip dice cleared.';
   if(p.required&&p.remaining.length)moraleRoll(p.remaining[0],true,p.remaining.slice(1));
 }
 if(p.kind==='aim'){
   m.spent.push('Aim');
   if(total>=7){effect='+2 ranged dice this activation.';}else end(m,'failed Aim');
 }
 if(p.kind==='dash'){if(p.boost)m.engineCost=true;m.spent.push('Dash');if(total>=7){m.dashReady=true;if(G.directedDash(m,s))promptAdvance([m.id],true);effect=s.pending?'Choose a Pilgrim Dash route.':'Choose Dash move next.';}else{end(m,'failed risky Dash');effect='Activation ended.';}}
 const startHeight=m?.z;
 if(p.kind==='special'){
   m.spent.push(p.name);
   if(total<7&&p.risky){end(m,'failed '+p.name);effect='Activation ended.';}
   if(total>=7){
     effect=G.specials[p.name].text;
     if(p.name==='Fortify')m.fortified=true;
     if(p.name==='Medi-Kit'){
       effect='Choose one Treat benefit or decline.';
       s.pending={kind:'recovery',stage:'treat',id:m.id,target:v.id,key:'treat-'+(s.rev+1),
         rollerSide:m.side,title:'Treat · '+v.name};
     }
     if(p.name==='Trample'){
       const cover=G.combat(m,v,s).cover;
       pending({id:m.id,target:v.id,kind:'trample',mode:'success',ignoreArmour:true,defended:cover,
         mod:(m.melee||0)-Number(!!cover),title:m.name+' · Trample attack → '+v.name,
         details:['Melee '+(m.melee||0),'Ignore Armour',...(cover?['Defended obstacle −1']:[])]});
       effect='Trample succeeded. Roll the melee attack.';
     }
     if(p.name==='Laying On Hands'){v.blood=Math.max(0,v.blood-(total===12?3:1));effect=v.name+': '+v.blood+' blood remaining.';}
     if(p.name==='God is With Us!'){v.blessing=Math.min(6,v.blessing+1);effect=v.name+' +1 Blessing.';}
     if(p.name==='Loudspeakers'){
       const ids=s.models.filter(f=>f.side===m.side&&f.status!=='Out'&&baseRange(m,f,s)<=8+1e-8).map(f=>f.id);
       promptAdvance(ids);effect=s.pending?'Choose each advance.':'No available advances.';
     }
     if(p.name==='Enforced Orthodoxy'){
       const down=s.models.filter(f=>f.side===m.side&&f.status==='Down'&&baseRange(m,f,s)<=8+1e-8);
       for(const f of down){f.status='Ready';f.halfMove=false;}
       effect=down.length+' allies stood up.';
     }
   }
 }
 if(p.kind==='charge'){
   const budget=Math.min(12,G.reach(m)+total);
   result=budget+'″ charge';
   effect=performCharge(m,v,budget,p.method);
 }
 if(p.kind==='dive'){
   Object.assign(m,p.destination);
   if(total<7){m.status='Down';end(m,'failed diving charge');effect='Landed Down in melee.';}
   else{m.dive=true;effect='Diving charge · +1 melee die this activation.';}
   effect+=' '+chargeResult(m,v,startHeight);
 }
 if(p.advance){
   Object.assign(m,total>=7?p.destination:p.failure);
   if(total<7&&p.kind==='jump')m.status='Down';
   if(total<7&&(p.advance.dash||s.active===m.id))end(m,'failed '+p.kind);
   effect=p.action+' · '+(total>=7?'crossed.':'failed crossing.');
   if(total>=7)finishAdvance(m,p.advance);
   else if(!p.advance.dash)promptAdvance(p.advance.remaining);
 }else if(p.forced){
   Object.assign(m,total>=7?p.destination:p.failure);
   if(total<7&&p.kind==='jump')m.status='Down';
   if(total>=7&&p.remaining>1e-8){
     directBell(find(p.bellOwner),m,p.remaining,true);
     effect='Forced '+p.kind+' succeeded. '+p.remaining.toFixed(2)+'″ remaining.';
   }else effect='Forced '+p.kind+(total>=7?' succeeded.':' failed.')+' Attacker continues.';
 }else if(['climb','jump'].includes(p.kind)){
   Object.assign(m,total>=7?p.destination:p.failure);
   if(p.action==='Move'){if(!m.spent.includes('Move'))m.spent.push('Move');}else m.dashReady=false;
   if(total<7){
     if(p.kind==='jump')m.status='Down';
     end(m,'failed '+p.kind);
     effect=p.kind==='jump'?'Landed Down. Activation ended.':'Stopped at the ledge. Activation ended.';
   }else if(p.jumpLeft!==undefined){
     landed(m,{action:p.action,remaining:p.jumpLeft},0);
     effect='Landed · descent cost 0″.'+(s.resume?' '+s.resume.remaining.toFixed(2)+'″ left.':'');
   }else if(p.offer){
     landed(m,{...p.offer,remaining:p.offer.riskLeft},p.descentCost??0);
     effect=(p.kind==='jump'?'Landed · descent 0″. ':'Climbed. ')+(s.resume?'Choose where to spend '+s.resume.remaining.toFixed(2)+'″.':'Movement complete.');
   }else if(p.action==='Charge')effect=chargeResult(m,v,startHeight);else effect='Movement completed at '+m.z+'″ elevation.';
 }
 if(p.kind==='relic')effect=Relic.claim(s,m,p.relic,total,log);
 if(p.kind==='manualRisky'&&total<7){end(m,'failed risky action');effect='Activation ended.';}
 if(['shoot','fight','strike','trample','grind'].includes(p.kind)){
   const melee=p.kind!=='shoot';
   if(p.kind==='grind')m.spent.push('Grind To Dust');
   if(p.kind==='fight'){
     const first=!m.spent.includes('Fight');
     m.offhand=first?(p.profile?(p.profile.hands<2?true:null):G.weapons(m).length===2?1-p.weapon:null):null;
     if(first)m.firstBlade=p.weapon;
     if(!m.spent.includes('Fight'))m.spent.push('Fight');
   }else if(!melee)shotUsed(m,p,v);
   const w=p.profile;
   if(total<7){
     effect='Miss.';
     if(p.risky){end(m,'failed risky attack');effect='Miss; activation ended.';}
     if(total<=2&&w?.traits.includes('fumble')){
       effect='Fumble · hit attacker';
       hitQueue(p,w.blastIn?G.blastTargets(s,m,m,w.blastIn):[m],false);
     }else if(w?.traits.includes('scatter')){
       const distance=7-total;
       for(let angle=0;angle<360;angle++){
         if(!G.scatterPoints(s,v,distance,angle).length)continue;
         s.pending={kind:'scatter',stage:'scatter',distance,angle,attack:p,target:v.id,id:m.id,key:'scatter-'+(s.rev+1),rollerSide:v.side};
         effect='Opponent chooses scatter.';break;
       }
     }
   }else if(w?.id==='eq_atonementbell'){
     teamHit(p,v);
     effect='Channelled Sorrow · no injury. Roll D3 for displacement.';
     pending({kind:'sorrow',id:m.id,target:v.id,mode:'raw',count:1,mod:0,
       title:'Channelled Sorrow · '+v.name,details:['D3″ forced Move. No Injury Roll.']});
   }else{
     effect='Hit. Choose injury spending next.';
     const targets=w?.blastIn?G.blastTargets(s,m,v,w.blastIn):[v];
     hitQueue(p,[v,...targets.filter(x=>x!==v)],total===12);
   }
 }
 if(p.kind==='injury'){
   nextSplash(p);
   hooks.run('preResult',[m,v],outcome);
   const applied=ordinaryInjury(v,outcome.result,outcome.detail);
   if(p.whip&&v.status==='Out'&&m.side===v.side){
     const dice=s.whipDice??={};dice[m.side]=(dice[m.side]||0)+1;
     log('Whip of God · Warband '+m.side+' banks +1 morale die.');
   }
   v.blood=Math.min(6,v.blood+(p.elements?.length||0));if(s.high&&m.side!==v.side&&v.status==='Out')High.kill(s,m,v,p,log);effect=v.name+': '+applied+(p.elements?.length?' · '+p.elements.join(' + '):'')+' · '+v.blood+' blood remaining';}
 if((p.cannon||['shoot','injury'].includes(p.kind)&&m?.lastShot?.traits.includes('reload'))&&!s.pending&&s.active===m.id){
   if((!p.cannon||p.cannon.reload)&&!m.volley)effect+=' Reload ends activation.';
   finishCannon(m,p.cannon);
 }
 if(p.mode==='success'&&m)hooks.run('postResolution',[m,v],outcome);
 if(s.retreat&&!s.pending&&['strike','injury'].includes(p.kind))advanceRetreat();
 s.lastRoll={...r,...(p.cannon?{cannon:p.cannon}:{}),...(p.modifiers?{modifiers:p.modifiers}:{}),...(outcome.replacement?{replacement:outcome.replacement,appliedResult:outcome.result}:{}),key:p.key,title:p.title,kind:p.kind,mod,adjust,modifiedTotal:total,result,effect,target:p.target,blood:p.blood,bloodbath:p.bloodbath,deadly:p.deadly,keptCount:count};log(p.title+': ['+r.dice.join(', ')+'] → '+total+' · '+result+(effect?' — '+effect:''));}break;
 case 'status':need();if(!['Ready','Down','Out'].includes(c.status))fail('Invalid status');if(u.status==='Out'&&c.status!=='Out'&&!G.finalPosition(u,u,s))fail('Clear the base before restoring this model.');u.status=c.status;if(['Out','Down'].includes(u.status)&&(s.active===u.id||s.jointActivation?.members.includes(u.id)))end(u,'model '+u.status.toLowerCase());log(u.name+': '+u.status);break;
 case 'blood':need();u.blood=Math.max(0,Math.min(6,u.blood+int(c.delta,-1,1)));log(u.name+': '+u.blood+' blood');break;
 case 'blessing':need();u.blessing=Math.max(0,Math.min(6,u.blessing+int(c.delta,-1,1)));log(u.name+': '+u.blessing+' blessing');break;
 case 'edit':need();{
   if(c.tough&&hooks.sources(u).some(source=>source.effect==='mementoMori'))
     fail('A War Prophet with Memento Mori cannot have Tough.');
   let next={...u,name:string(c.name),m:num(c.m,0,36),range:num(c.range,0,72),r:num(c.r,.15,3),bodyHeight:num(c.bodyHeight??u.bodyHeight,.25,6),ranged:int(c.ranged??u.ranged,-6,6),armour:int(c.armour??u.armour,0,3),z:num(c.z??u.z,s.relicHunt?-3:0,24),tough:c.tough===undefined?!!u.tough:!!c.tough,toughUsed:c.toughUsed===undefined?!!u.toughUsed:!!c.toughUsed};if(G.chargeDie(u)===3&&next.r*50.8<40-1e-6)fail('Bulky requires a base of at least 40 mm.');if(!G.finalPosition(next,next,s))fail('New base does not fit');Object.assign(u,next);
   if(c.toughUsed!==undefined||c.tough!==undefined)hooks.syncLegacy(u);
   log(u.name+' profile edited');}break;
 case 'add':{let p=pos(c),v={id:'m'+s.rev,name:string(c.name),side:c.side==='B'?'B':'A',...p,z:surface(p,s),r:.63,m:6,range:24,bodyHeight:1.5,ranged:0,armour:0,blood:0,blessing:0,halfMove:false,tough:false,toughUsed:false,status:'Ready',activated:false,spent:[],dashReady:false};if(!G.finalPosition(v,v,s))fail('New base does not fit');s.models.push(v);log(v.name+' deployed');}break;
 case 'remove':need();s.models=s.models.filter(m=>m.id!==u.id);if(s.active===u.id)s.active=null;log(u.name+' removed');break;
 case 'terrain':{let kind=['wall','cover','platform','difficult','open'].includes(c.kind)?c.kind:'wall';let t={id:'t'+s.rev,name:string(c.name),x:num(c.x,0,W),y:num(c.y,0,H),w:num(c.w,.1,W),h:num(c.h,.1,H),z:num(c.z??3,0,24),kind,solid:kind==='wall',opaque:['wall','cover','platform'].includes(kind),cover:['wall','cover','platform'].includes(kind)};if(kind==='cover'&&t.z>1)fail('Traversable low cover must be 1 inch or lower; use wall for taller obstacles');if(t.x+t.w>W||t.y+t.h>H)fail('Terrain outside board');const next={...s,terrain:[...s.terrain,t]};
   if(s.models.some(m=>m.status!=='Out'&&G.finalPosition(m,m,s)&&!G.finalPosition(m,m,next)))fail('Terrain would overlap a model.');
   s.terrain=next.terrain;log('Terrain added: '+t.name);}break;
 case 'removeTerrain':if(s.terrain.some(t=>t.id===c.id&&t.objective))fail('Scenario objectives are fixed.');{
   const next={...s,terrain:s.terrain.filter(t=>t.id!==c.id)};
   if(s.models.some(m=>m.status!=='Out'&&G.finalPosition(m,m,s)&&!G.finalPosition(m,m,next)))fail('Move models off this terrain first.');
   s.terrain=next.terrain;log('Terrain removed');break;
 }
 case 'note':log('NOTE: '+string(c.text,240));break;
 default:fail('Unknown command');
 }
 if(previousActive&&!s.active)hooks.reset(s,'activation');
 if(s.high&&!s.high.finished&&s.pending?.kind!=='injury'){
   High.visit(s,log);
   for(const side of ['A','B'])if(!s.models.some(m=>m.side===side&&m.status!=='Out')){
     High.finish(s,'Warband '+side+' eliminated',opponent(side),log);break;
   }
 }
 for(const [m,x,y,z] of covered)if(m.x!==x||m.y!==y||m.z!==z)clearCover(m);
 for(const m of s.models){
   if(!m.engineCost||m.dashReady||s.resume?.id===m.id||s.pending?.action==='Dash'&&s.pending.id===m.id)continue;
   delete m.engineCost;
   m.blood=Math.min(6,m.blood+1);
   log(m.name+' · Advanced Design · +1 Blood after Dash');
 }
 trackHarness(find(s.active));
 s.rev++;return s;
}
module.exports={...G,initial,apply,roll,success,injury};
