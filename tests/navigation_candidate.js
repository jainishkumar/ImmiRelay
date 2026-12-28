// Controller regression: all data and page states are synthetic. No site access.
// DOM/route validation is covered independently by portal_self_healing.py.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..','extension'),host='https://prson-srpel.apps.cic.gc.ca',base='/en/application/case/123456',spouse='Spouse / partner',principal='Principal applicant';
const c=vm.createContext({console,URL,setTimeout:(fn)=>queueMicrotask(fn),clearTimeout:()=>{},IR:{guide:()=>[]},PR_SCHEMA:{adult:[],child:[]},PR_ROW_RULES:{},prStep:()=>{},prSetupStep:()=>{}});
for(const f of ['agent.js','agent-run.js','pr-setup.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c,{filename:f});
const run=(code)=>vm.runInContext(code,c);
const record={program:'pnp',demo:false,marital:'Married',partner:true,adults:[{id:'p',role:principal,data:{given:'Jordan',surname:'Example',dob:'1990-01-02'},rows:{}},{id:'s',role:spouse,data:{given:'Taylor',surname:'Sample',dob:'1991-03-04'},rows:{}}],children:[]};
const action=(kind,dest='',owner='',button=true)=>({kind,dest,owner,button,table:'',targetPath:''});
function formsFlow({startMissing=true,alwaysMissing=false,blockedContinue=false,delayedStatus=false,delayedHub=false}={}){
 let state='hub',form='',person='',count=0,doc=0,loss=false,rosterReads=0,transient=0,hubDelay=0;
 const ready=new Set(),donePeople=new Map(),log=[],notes=[];
 const status=()=>!alwaysMissing&&(count>=2||delayedStatus&&count===1&&rosterReads>=4)?'complete':'incomplete';
 const depStages=['dep-person','dep-education','dep-language','dep-passport','dep-final'];
 const depNames=['personal','education','language','passport','national'];
 const roster=()=>form==='IMM 0008'?[{role:spouse,status:status()}]:[principal,spouse].map(role=>({role,status:'unreported'}));
 const urls=()=>state==='hub'?base:state==='depRoster'?base+'/imm0008/page9':depStages.includes(state)?base+'/imm0008/dependant/'+'a'.repeat(24):base+'/'+form.replace('IMM ','imm')+(state==='person-final'?'?pageId=page9&documentId=123&formId='+(person===principal?'b':'c').repeat(24):'/page'+(state==='main'?7:2));
 const describe=(req)=>{
  const p={role:'applicant',form:state==='hub'?'Application forms':form,draft:'123456',fields:[],blocked:0,rosterPage:false,depRoster:false,depEditor:false,rosterPeople:[],hubReady:[...ready],liveHub:state==='hub',personTerminal:false,personFormRef:'',sectionOwner:'',sectionPath:'',actions:[],token:'test'};
  if(state==='hub'&&hubDelay>0){hubDelay--;p.hubReady=p.hubReady.filter(x=>x!==form);}
  if(state==='hub')p.actions=c.PRAgent.forms.map(f=>action('form',f));
  if(state==='main')p.actions=blockedContinue?[action('back','', '',false)]:[action('save')];
  if(state==='depRoster'){
   if(!req.operation)rosterReads++;
   p.rosterPage=p.depRoster=true;p.rosterPeople=roster();p.actions=[{...action('person',form,spouse,false),targetPath:base+'/imm0008/dependant/'+'a'.repeat(24)}];
   if(status()==='complete'&&req.completedPeople.includes(form+'|'+spouse))p.actions.push(action('finish','Application forms'));
  }
  if(depStages.includes(state)){
   p.depEditor=true;p.depSection=depNames[depStages.indexOf(state)];p.sectionOwner=spouse;p.sectionPath=base+'/imm0008/dependant/'+'a'.repeat(24);
   p.personTerminal=state==='dep-final';p.actions=[action('save')];
   // Distinct field signatures for the same route, just as IRCC renders
   // different controls for each dependant section. No private answers.
   p.fields=[{key:state==='dep-person'?'surname':'given',person:spouse}];
   if(transient&&state==='dep-person'&&!req.operation){p.fields.push({key:'dob',person:spouse});if(--transient===0)state='dep-education';}
  }
  if(state==='roster'){
   p.rosterPage=true;p.rosterPeople=roster();p.actions=[principal,spouse].map(role=>action('person',form,role));
   if([principal,spouse].every(x=>req.completedPeople.includes(form+'|'+x)))p.actions.push(action('finish','Application forms'));
  }
  if(state==='person-final'){p.personTerminal=true;p.sectionOwner=person;p.personFormRef='123|'+(person===principal?'b':'c').repeat(24);p.actions=[action('save')];}
  if(state==='travel')p.actions=[action('finish','Application forms')];
  return p;
 };
 function transition(a){
  log.push([state,a.kind,a.dest,a.owner]);
  if(state==='hub'){form=a.dest;state=form==='IMM 0008'?'main':form==='IMM 5562'?'travel':'roster';doc++;return;}
  if(a.kind==='finish'){ready.add(form);if(delayedHub)hubDelay=5;state='hub';doc++;return;}
  if(state==='main'){if(a.kind==='back')throw Error('Unsafe back was called');state='depRoster';doc++;return;}
  if(state==='depRoster'){count++;state='dep-person';doc++;return;}
  if(state==='dep-person'){transient=2;return;}
  if(depStages.includes(state)&&state!=='dep-final'){state=depStages[depStages.indexOf(state)+1];return;}
  if(state==='dep-final'){state='depRoster';rosterReads=0;doc++;return;}
  if(state==='roster'){person=a.owner;state='person-final';doc++;return;}
  if(state==='person-final'){state='roster';doc++;return;}
  throw Error('Unexpected transition '+state);
 }
 const mock={
 tabs:{query:async()=>[{id:1,status:'complete',url:host+urls()}]},
 scripting:{executeScript:async({args})=>{const req=args[0],p=describe(req);
   if(req.operation==='move'){const a=p.actions[req.index];assert(a);transition(a);
    // One actual navigation succeeds but the old source document disappears
    // before the injected function can acknowledge the click.
    if(!loss&&state==='dep-person'){loss=true;throw Error('No document with ID');}
    return [{documentId:'d'+doc,result:{moved:true}}];}
   if(req.operation==='compare'||req.operation==='fill')return [{documentId:'d'+doc,result:{matched:p.fields.length,changed:0,verified:p.fields.map((_,i)=>i),inherited:[],adapted:[],conflicts:[],blank:[],empty:[],skipped:[],limitFailures:{}}}];
   return [{documentId:'d'+doc,result:p}];
 }}
 };
 c.chrome=mock;c.record=record;c.notes=notes;c.IR={guide:(r,f,id)=>[{key:'surname',value:'Sample'},{key:'given',value:'Taylor'}]};
 const plan=run('newPRPlan()');plan.phase='entry';
 if(startMissing)plan.personDone.add('IMM 0008|'+spouse); // stale flag from older run
 c.testPlan=plan;c.noteFn=(m)=>notes.push(m);
 const task=run("drivePR({record,plan:testPlan,pin:null,bind:()=>{},model:{resolve(){throw Error('unexpected inference')}},review:false,save:true,addRows:true,revisit:false,live:()=>{},note:noteFn,report:new Map(),seen:new Set()})");
 return {task,plan,log,notes,ready};
}
(async()=>{
 const a=formsFlow();const message=await a.task;
 assert.match(message,/All four/);assert.equal(a.ready.size,4);
 assert.equal(a.log.filter(x=>x[0]==='depRoster'&&x[1]==='person').length,2);
 assert.ok(a.notes.some(x=>x.includes('cleared stale completion')));
 assert.ok(a.notes.some(x=>x.includes('Reopening that person')));
 assert.ok(a.notes.some(x=>x.includes('no second click')));
 assert.equal(a.plan.completed,true);
 assert.equal(a.log.filter(x=>x[1]==='finish').length,4);
 assert.equal(a.log.filter(x=>x[0]==='dep-person'&&x[1]==='save').length,2);
 assert.equal(a.log.filter(x=>x[0]==='dep-education'&&x[1]==='save').length,2);
 console.log('PASS integrated four-form controller: stale roster flag, lost click acknowledgement, one missing-dependant retry, all four verified completions, no final submission');
 const late=formsFlow({delayedStatus:true});assert.match(await late.task,/All four/);assert.equal(late.log.filter(x=>x[0]==='depRoster'&&x[1]==='person').length,1);console.log('PASS delayed Complete status is rechecked without restarting the spouse wizard');
 const b=formsFlow({alwaysMissing:true});await assert.rejects(b.task,/still shows Missing Information/);assert.equal(b.log.filter(x=>x[0]==='depRoster'&&x[1]==='person').length,2);assert.equal(b.plan.completed,false);
 console.log('PASS persistent missing dependant stops after one repair without marking person complete');
 const d=formsFlow({blockedContinue:true});await assert.rejects(d.task,/has not enabled a verified Save\/Continue/);assert.equal(d.log.filter(x=>x[1]==='back').length,0);console.log('PASS disabled Continue does not choose Back or discard input');
 const hub=formsFlow({delayedHub:true});assert.match(await hub.task,/All four/);assert.equal(hub.ready.size,4);assert(hub.notes.some(n=>n.includes('delayed form completion')));console.log('PASS delayed form hub readiness does not require Resume');
 let setupState='dashboard',creates=0,profileObservations=0,staleProfile=0;
 c.chrome={tabs:{query:async()=>[{id:1,status:'complete',url:host+({dashboard:'/en/application/dashboard',start:'/en/application/start',profile:'/en/application/profile/123456',hub:base}[setupState])}]},scripting:{executeScript:async({args})=>{
  const req=args[0],actions={dashboard:'open creation',start:'create PNP draft',profile:'save profile'};
  if(setupState==='hub')return [{documentId:'hub',result:{done:true}}];
  const what=actions[setupState];
  if(!req.token){
   if(setupState==='profile'&&profileObservations++<3)return [{documentId:setupState,result:{error:'Profile/setup control: Preferred language of correspondence — not yet found. No ambiguous field was changed.',retryable:true}}];
   return [{documentId:setupState,result:{action:what,token:'fixture'}}];
  }
  if(setupState==='profile'&&staleProfile++===0)return [{documentId:setupState,result:{error:'The portal changed since inspection. No action was taken.',retryable:true}}];
  if(setupState==='dashboard'){setupState='start';return [{documentId:'dashboard',result:{acted:what}}];}
  if(setupState==='start'){creates++;setupState='profile';throw Error('Frame was removed');}
  setupState='hub';return [{documentId:'profile',result:{acted:what}}];
 }}};
 c.setup={title:'PR-Synthetic-001',tab:null,draft:'',createClicked:false,finished:false};
 c.bound=null;
 const pin=await run("drivePRSetup({record,title:setup.title,spouseAccompanying:'Yes',pin:null,bind:p=>bound=p,live:()=>{},note:()=>{},save:true,setup})");
 assert.equal(creates,1);assert.equal(pin.draft,'123456');assert.equal(c.setup.draft,'123456');assert.equal(profileObservations,5);assert.equal(staleProfile,2);
 console.log('PASS creation response lost, delayed language caption and stale inspection: one creation, recovered profile and verified hub');
})().catch(e=>{console.error(e.stack);process.exitCode=1});
