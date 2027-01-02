const E=require('./engine.cjs');
const opposite=s=>s==='A'?'B':'A';
const LABEL={morale:'Morale check',pairTeam:'Pair Fireteam',finishTeams:'Finish pairing',assignWear:'Wear and Tear',chooseEffect:'Deployment choice',switchPartner:'Switch teammate',aim:'Aim',scenario:'Scenario',claimRelic:'Claim relic',priority:'Secret priority',flee:'Flee',loadBand:'Load warband',stopShooting:'Stop shooting',jumpDown:'Jump down',disengage:'Disengage and reactions',score:'Adjust VP or deed',special:'Special action',charge:'Charge',fight:'Melee attack',deploy:'Deployment',finishDeployment:'Finish deployment',limit:'Change limit',activate:'Activate model',end:'End activation',turn:'Next turn',dash:'Dash',move:'Move',shoot:'Shoot',manualCheck:'Success action',manualRisky:'Risky action',roll:'Dice roll',place:'Manual placement',status:'Change status',blood:'Adjust blood',blessing:'Adjust blessing',edit:'Edit model',add:'Deploy model',remove:'Remove model',terrain:'Add terrain',removeTerrain:'Remove terrain',note:'Battle note'};
function newRoom(ridge=false){
 const state=ridge?require('./ridge.cjs').setup(E.initial()):E.initial();
 if(ridge&&ridge!=='relic')require('./high-ground.cjs').setup(state);
 if(ridge==='relic')require('./relic-hunt.cjs').setup(state);
 return {state,clients:new Set(),history:[],secrets:{}};
}
function meta(r,s){s.undoDepth=r.history.length;s.undoLabel=r.history.at(-1)?.label??null;}
function applyCommand(r,c,rng){
 let s=r.state,actor=c.actor??'shared';
 if(!['A','B','shared'].includes(actor))throw Error('Choose a player side.');
 const next=structuredClone(s);
 if(c.type==='requestUndo'){
   if(!r.history.length)throw Error('Nothing to undo.');
   if(s.undoRequest)throw Error('Undo already requested.');
   if(actor==='shared'&&c.confirm===true)return restore(r);
   next.undoRequest={by:actor,label:r.history.at(-1).label};next.rev++;
 }else if(c.type==='confirmUndo'||c.type==='declineUndo'){
   if(!s.undoRequest)throw Error('No undo request.');
   if(actor!=='shared'&&actor!==opposite(s.undoRequest.by))throw Error('Waiting for the other player.');
   if(c.type==='confirmUndo')return restore(r);
   next.undoRequest=null;next.rev++;
 }else if(c.type==='cancelUndo'){
   if(!s.undoRequest)throw Error('No undo request.');
   if(actor!=='shared'&&actor!==s.undoRequest.by)throw Error('Only requester can cancel.');
   next.undoRequest=null;next.rev++;
 }else if(c.type==='closeInjury'){
   if(s.undoRequest||!s.injuryReview||s.injuryReview.key!==c.key)throw Error('No matching injury review.');
   if(actor!=='shared'&&actor!==s.injuryReview.side)throw Error('Only the roller can close this result.');
   delete next.injuryReview;
   next.rev++;
 }else{
   if(s.injuryReview)throw Error('Wait for the roller to close the injury result.');
   if(s.undoRequest)throw Error('Resolve the undo request first.');
   const volley=s.models.find(m=>m.id===s.active&&(m.cannonVolley||m.profiles&&m.volley));
   const followUp=volley&&c.id===volley.id&&['shoot','stopShooting','end'].includes(c.type);
   const setup=['warbandSetup','postDeployment','forcedActivation'].includes(s.pending?.stage);
   const inAction=!!s.resume||!!s.pending&&!setup||s.models.some(m=>m.id===s.active&&m.dashReady);
   if(inAction&&!s.resume&&!s.pending&&!(['move','jumpDown'].includes(c.type)&&c.action==='Dash')&&!['skipDash','end','status'].includes(c.type))throw Error('Finish or skip Dash movement first.');
   const secrets={...r.secrets};
   E.apply(next,c,rng,secrets);
   if(c.type==='resolveRoll'&&s.pending?.kind==='injury'){
     next.injuryReview={key:s.pending.key,side:s.pending.rollerSide};
   }
   if(!inAction&&!followUp){r.history.push({label:LABEL[c.type]||c.type,state:structuredClone(s),secrets:r.secrets});if(r.history.length>100)r.history.shift();}
   r.secrets=secrets;
   if(c.type==='cancelRoll'&&inAction&&!s.pending?.offer&&s.pending?.action!=='Dash'&&!(volley&&s.pending?.kind==='shoot')){
     const before=r.history.pop()?.state;
     // A cancelled declaration did not interrupt an Automatic or Gunslinger sequence.
     const unit=next.models.find(m=>m.id===s.pending.id);
     const original=before?.models.find(m=>m.id===s.pending.id);
     if(unit?.profiles&&original){
       for(const key of ['volley','cannonVolley','pistolNext']){
         if(original[key]!==undefined)unit[key]=structuredClone(original[key]);
       }
     }
   }
 }
 meta(r,next);r.state=next;return next;
}
function restore(r){const last=r.history.pop(),before=r.state,next=structuredClone(last.state);r.secrets=last.secrets;next.rev=before.rev+1;if(['warbandSetup','postDeployment','forcedActivation'].includes(next.pending?.stage))next.pending.key='undo-setup-'+next.rev;next.undoSerial=(before.undoSerial||0)+1;next.undoRequest=null;next.log.unshift('UNDO: '+last.label+' — agreed takeback');next.log=next.log.slice(0,100);meta(r,next);r.state=next;return next;}
module.exports={newRoom,applyCommand};
