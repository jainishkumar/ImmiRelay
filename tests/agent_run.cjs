// Use the packaged controller with a synthetic tab adapter. The installed
// browser tests cover the DOM. This suite controls when fields disappear,
// when a tab changes, and whether the next click was authorized.
'use strict';
const assert=require('node:assert/strict');
const vm=require('node:vm'), execFileSync=require('node:child_process').execFileSync;
const bundle='docs/Portal-Copilot.zip';
const ctx=vm.createContext({setTimeout:r=>queueMicrotask(r),IR:{guide:()=>[{key:'given',section:'Name',label:'Given name',value:'Fictional'}]},PR_ROW_RULES:{},prStep(){},console});
for(const file of ['agent.js','agent-run.js'])vm.runInContext(execFileSync('unzip',['-p',bundle,'Portal-Copilot/'+file],{encoding:'utf8'}),ctx,{filename:file});
const role='Principal applicant';
async function check(which){
 const reviewing=which==='readonly';
 const plan=ctx.newPRPlan(),seen=new Set(), report=new Map();
 plan.phase=reviewing?'review':'entry';
 let count=0,visits=0,moves=0,probes=0,changed=false,doc=1,hub=true,answer='',draft='7586858',link='IMM 0008',action='back';
 if(which==='save'||which==='approved')action='save';
 let url=()=> 'https://prson-srpel.apps.cic.gc.ca/en/application/'+draft+'/'+(hub?'':'0008');
 let fail='',end='';
 ctx.chrome={tabs:{query:async()=>[{id:changed?4:3,url:url(),status:'complete'}]},scripting:{executeScript:async({target,args:[p]})=>{
   if(target.documentIds)assert.equal(target.documentIds[0],String(doc));
   if(p.draft&&p.draft!==draft) return [{documentId:String(doc),result:{error:'The draft changed.'}}];
   let result={draft,form:hub?'Application forms':'IMM 0008',fields:hub?[]:[{key:'given',person:role,format:'text'}],
    actions:hub?[{dest:link,kind:'form',owner:role,button:false}]:[{kind:action,button:action==='save'}],role:'applicant',token:'token'};
   if(which==='other'&&!hub)result.fields[0].person='Spouse / partner';
   if(!p.operation)return [{documentId:String(doc),result}];
   if(p.operation==='move'){
     if(reviewing||plan.phase==='recheck')assert.equal(p.readOnly,true);
     assert.equal(p.allowSave,which==='approved');
     moves++;doc++;hub=!hub;
     if(!hub)visits++;
     if(which==='switch'&&moves===1)changed=true;
     if(which==='draft'&&moves===1)draft='5463636';
     result={moved:true};
   }else{
     assert.equal(hub,false);
     assert.equal(p.answers[0],'Fictional');
     if(plan.phase==='recheck')probes++;
     if(which==='lost'&&probes===1||which==='delayed'&&probes===2)answer='';
     if(which==='conflict')answer='Original';
     const empty=answer?[]:[0];
     if(p.operation==='fill'){
       assert.equal(plan.phase,'entry');if(!answer){answer='Fictional';count++;}
     }else assert.equal(p.operation,'compare');
     result={changed:count,empty,verified:answer==='Fictional'?[0]:[],conflicts:answer==='Original'?[0]:[],matched:answer==='Fictional'?1:0,blank:[]};
   }
   return [{documentId:String(doc),result}];
 }}};
 try{end=await ctx.drivePR({record:{adults:[{role,id:1,rows:{}}],children:[]},plan,pin:null,bind:()=>{},model:ctx.PRAgent.create(),
 review:reviewing,save:which==='approved',addRows:false,revisit:which!=='approved',live(){},note(){},report,seen});}catch(e){fail=e.message;}
 if(which==='approved'){assert.match(end,/end of the recognized/);assert.equal(moves,2);assert.equal(count,1);}
 if(which==='ok'){assert.match(end,/Rechecked 1 of 1/);assert.equal(visits,2);assert.equal(count,1);}
 if(reviewing){assert.match(end,/end of the recognized/);assert.equal(count,0);}
 if(which==='lost'||which==='delayed'){assert.match(fail,/blank when reopened/);assert.equal(count,1);assert.equal(plan.rechecked.size,0);assert.equal(moves,3);}
 if(which==='switch'||which==='draft'){assert.match(fail,/draft/);assert.equal(count,0);assert.equal(moves,1);}
 if(which==='save'){assert.match(fail,/Save requires your approval/);assert.equal(count,1);assert.equal(moves,1);}
 if(which==='other'){assert.match(fail,/displayed person differs/);assert.equal(count,0);}
 if(which==='conflict'){assert.match(fail,/Existing value preserved/);assert.equal(count,0);assert.equal(answer,'Original');}
 console.log('PASS virtual controller',which,(fail||end).slice(0,120));
}
(async()=>{for(const what of ['ok','readonly','lost','delayed','switch','draft','save','approved','other','conflict'])await check(what)})().catch(e=>{console.error(e);process.exitCode=1;});
