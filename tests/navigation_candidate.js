// Controller regression: all data and page states are synthetic. No site access.
// DOM/route validation is covered independently by portal_self_healing.py.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..','extension'),host='https://prson-srpel.apps.cic.gc.ca',base='/en/application/case/123456',spouse='Spouse / partner',principal='Principal applicant';
const c=vm.createContext({console,URL,setTimeout:(fn)=>queueMicrotask(fn),clearTimeout:()=>{},IR:{guide:()=>[]},PR_SCHEMA:{adult:[],child:[]},PR_ROW_RULES:{},prStep:()=>{},prSetupStep:()=>{}});
for(const f of ['portal-step.js','agent.js','agent-run.js','pr-setup.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c,{filename:f});
const run=(code)=>vm.runInContext(code,c);
const record={program:'pnp',demo:false,marital:'Married',partner:true,adults:[{id:'p',role:principal,data:{given:'Jordan',surname:'Example',dob:'1990-01-02'},rows:{}},{id:'s',role:spouse,data:{given:'Taylor',surname:'Sample',dob:'1991-03-04',accompanying:'Yes'},rows:{}}],children:[]};
const action=(kind,dest='',owner='',button=true)=>({kind,dest,owner,button,table:'',targetPath:''});
function formsFlow({startMissing=true,alwaysMissing=false,blockedContinue=false,delayedStatus=false,delayedHub=false,overlayReads=0,deferredForm='',successToasts=false,initialReady=[],missingLinks=0,alwaysMissingLink=false,partialHubReads=0,emptyHistory=false,holdOpen=false,stuckUntilRefresh=false,unsafeRefresh=false,ambiguousLink=false,declineRefresh=false,staleAfterFinish=0,linkWaitForm='IMM 5406',falseOverviewReads=0,resumeStale=false,staleOverviewFormReads=0,routineFormats=false}={}){
 let state=resumeStale?'main':'hub',form=resumeStale?'IMM 0008':'',person='',count=0,doc=0,loss=false,rosterReads=0,transient=0,hubDelay=0,overlay=0,toast=false,linksWait=0,tableWait=0,historyFilled=false,held='',reloads=0,refreshProofs=0,staleReads=0;
 const ready=new Set(initialReady),donePeople=new Map(),log=[],notes=[];
 const status=()=>!alwaysMissing&&(count>=2||delayedStatus&&count===1&&rosterReads>=4)?'complete':'incomplete';
 const depStages=['dep-person','dep-education','dep-language','dep-passport','dep-final'];
 const depNames=['personal','education','language','passport','national'];
 const roster=()=>form==='IMM 0008'?[{role:spouse,status:status()}]:[principal,spouse].map(role=>({role,status:'unreported'}));
 const urls=()=>state==='hub'?base:state==='depRoster'?base+'/imm0008/page9':depStages.includes(state)?base+'/imm0008/dependant/'+'a'.repeat(24):base+'/'+form.replace('IMM ','imm')+(state==='person-final'?'?pageId=page9&documentId=123&formId='+(person===principal?'b':'c').repeat(24):'/page'+(state==='main'?7:2));
 const describe=(req)=>{
  const p={role:'applicant',form:state==='hub'?'Application forms':form,draft:'123456',fields:[],blocked:0,rosterPage:false,depRoster:false,depEditor:false,rosterPeople:[],hubReady:[...ready],liveHub:state==='hub',personTerminal:false,personFormRef:'',sectionOwner:'',sectionPath:'',actions:[],token:'test'};
  if(state==='hub'&&hubDelay>0){hubDelay--;p.hubReady=p.hubReady.filter(x=>x!==form);}
  if(state==='hub'&&ready.has('IMM 0008')&&!req.operation&&staleOverviewFormReads>0){staleOverviewFormReads--;return {...p,form:'IMM 0008',liveHub:false,actions:[]};}
  if(state==='hub'){
    p.actions=c.PRAgent.forms.map(f=>action('form',f));p.successNotice=toast;
    if(ready.has('IMM 0008')&&!ready.has(linkWaitForm)&&(alwaysMissingLink||linksWait>0||stuckUntilRefresh&&!reloads||ambiguousLink)){
      p.actions=p.actions.filter(a=>a.dest!==linkWaitForm);if(!req.operation&&linksWait>0)linksWait--;
      p.hubDiagnostics={[linkWaitForm]:{status:'not started',reason:ambiguousLink?'ambiguous':'disabled'}};
      p.hubRefreshSafe=!unsafeRefresh;
    }
    if(staleReads>0&&!req.operation){staleReads--;p.hubReady=p.hubReady.filter(f=>f!=='IMM 0008');}
    if(tableWait>0&&!req.operation){tableWait--;p.liveHub=false;p.actions=[];p.hubReady=[];}
  }
  if(state==='main'&&!req.operation&&falseOverviewReads>0){
    falseOverviewReads--;
    return {...p,form:'Application forms',liveHub:false,actions:[],hubReady:[]};
  }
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
  if(state==='person-final'){if(emptyHistory&&form==='IMM 5669'&&person===principal)p.fields=[{key:'personal.0.activity',person:principal}];else if(deferredForm===form&&person===principal)p.fields=[{key:'education.0.credential_type',person:principal}];p.personTerminal=true;p.sectionOwner=person;p.personFormRef='123|'+(person===principal?'b':'c').repeat(24);p.actions=[action('save')];}
  if(state==='travel')p.actions=[action('finish','Application forms')];
  return p;
 };
 function transition(a){
  log.push([state,a.kind,a.dest,a.owner]);
  if(state==='hub'){if(holdOpen&&!held){held=a.dest;return;}form=a.dest;state=form==='IMM 0008'?'main':form==='IMM 5562'?'travel':'roster';doc++;return;}
  if(a.kind==='finish'){ready.add(form);if(delayedHub)hubDelay=5;if(form==='IMM 0008'){overlay=overlayReads;linksWait=missingLinks;tableWait=partialHubReads;staleReads=staleAfterFinish;}if(successToasts)toast=true;state='hub';doc++;return;}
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
 tabs:{query:async()=>[{id:1,status:'complete',url:host+urls()}],reload:async(id)=>{assert.equal(id,1);assert.equal(state,'hub');assert.equal(refreshProofs,reloads+1);reloads++;doc++;}},
 scripting:{executeScript:async({args})=>{const req=args[0],p=describe(req);
   if(state==='hub'&&overlay>0){overlay--;assert(!req.operation,'No write or click while the portal overlay is visible');
    return [{documentId:'d'+doc,result:{error:'The portal displays a dialog or embedded frame.',code:req.transitionRead&&req.draft==='123456'?'transition-wait':''}}];}
   if(req.operation==='dismissSuccess'){assert.equal(state,'hub');assert(toast);assert.equal(req.draft,'123456');toast=false;log.push(['hub','dismissSuccess']);return [{documentId:'d'+doc,result:{dismissed:true}}];}
   if(req.operation==='prepareHubRefresh'){assert.equal(state,'hub');assert(!toast);assert.equal(req.nextForm,linkWaitForm);assert(req.completedForms.includes('IMM 0008'));refreshProofs++;return [{documentId:'d'+doc,result:declineRefresh?{error:'The overview is not safe to refresh; no navigation was attempted.'}:{refreshAllowed:true}}];}
   if(req.operation==='move'){assert(!toast,'Next form may not open behind a success toast');const a=p.actions[req.index];assert(a);transition(a);
    // One actual navigation succeeds but the old source document disappears
    // before the injected function can acknowledge the click.
    if(!loss&&state==='dep-person'){loss=true;throw Error('No document with ID');}
    return [{documentId:'d'+doc,result:{moved:true}}];}
   if(emptyHistory&&state==='person-final'&&form==='IMM 5669'&&person===principal&&req.operation==='fill'){assert.equal(req.answers[0],'Student');historyFilled=true;}
   if(emptyHistory&&state==='person-final'&&form==='IMM 5669'&&person===principal&&req.operation==='move')assert(historyFilled);
   if(req.operation==='compare'||req.operation==='fill')return [{documentId:'d'+doc,result:{matched:p.fields.length,changed:0,verified:p.fields.map((_,i)=>i),inherited:routineFormats?p.fields.map((_,i)=>i):[],adapted:routineFormats?p.fields.map((_,i)=>i):[],lengthAdapted:routineFormats?p.fields.map((_,i)=>i):[],conflicts:[],blank:[],empty:[],skipped:[],limitFailures:{}}}];
   return [{documentId:'d'+doc,result:p}];
 }}
 };
 c.chrome=mock;c.record=record;c.notes=notes;c.IR={guide:(r,f,id)=>[{key:'surname',value:'Sample'},{key:'given',value:'Taylor'}],issues:()=>({items:deferredForm?[{form:deferredForm,personId:'p',sectionId:'education',section:'Education history',message:'Missing later form answer'}]:[]})};
 c.PR_SCHEMA={adult:[{id:'education',form:'IMM 5669',fields:[],tables:[{k:'education',columns:[{k:'credential_type',t:'text',l:'Type'}]}]}],child:{fields:[],tables:[]}};
 const plan=run('newPRPlan()');plan.phase='entry';
 if(resumeStale)plan.done.add('IMM 0008|');
 if(startMissing)plan.personDone.add('IMM 0008|'+spouse); // stale flag from older run
 c.testPlan=plan;c.noteFn=(m)=>notes.push(m);
 if(emptyHistory)c.record={...record,adults:[{...record.adults[0],rows:{personal:[{activity:'Student'}]}},record.adults[1]]};
 const execute=()=>run("drivePR({record,plan:testPlan,pin:null,bind:()=>{},model:{resolve(){throw Error('unexpected inference')}},review:false,save:true,addRows:true,revisit:false,live:()=>{},note:noteFn,report:new Map(),seen:new Set()})");
 const task=execute();
 return {task,plan,log,notes,ready,reloads:()=>reloads,refreshProofs:()=>refreshProofs,historyFilled:()=>historyFilled,resume:()=>{holdOpen=false;form=held;state='main';doc++;return execute();}};
}
(async()=>{
 c.record={...record,demo:true};c.testPlan=run('newPRPlan()');c.chrome={tabs:{query:()=>{throw Error('Synthetic case must not read a real portal tab')}}};
 await assert.rejects(run("drivePR({record,plan:testPlan,live:()=>{},note:()=>{}})"),/stay offline/);
 c.record={...record,program:'family'};
 await assert.rejects(run("drivePR({record,plan:testPlan,live:()=>{},note:()=>{}})"),/stay offline/);
 console.log('PASS synthetic and unverified-pathway live-entry blocks at controller boundary');
 const a=formsFlow();const message=await a.task;
 assert.match(message,/All four/);assert.equal(a.ready.size,4);
 assert.equal(a.log.filter(x=>x[0]==='depRoster'&&x[1]==='person').length,2);
 assert.ok(a.notes.some(x=>x.includes('cleared stale completion')));
 assert.ok(a.notes.some(x=>x.includes('Reopening that person')));
 assert.ok(a.notes.some(x=>x.includes('no second click')));
 assert.equal(a.plan.completed,true);assert.equal(a.plan.healed.size,1);assert([...a.plan.healed][0].startsWith('person-save|'));
 assert.equal(a.log.filter(x=>x[1]==='finish').length,4);
 assert.equal(a.log.filter(x=>x[0]==='dep-person'&&x[1]==='save').length,2);
 assert.equal(a.log.filter(x=>x[0]==='dep-education'&&x[1]==='save').length,2);
 console.log('PASS integrated four-form controller: stale roster flag, lost click acknowledgement, one missing-dependant retry, all four verified completions, no final submission');
 const falseHub=formsFlow({falseOverviewReads:4,staleOverviewFormReads:4});assert.match(await falseHub.task,/All four/);
 assert(falseHub.notes.some(n=>n.includes('confirmed the loaded portal screen')));
 assert.equal(falseHub.log.filter(x=>x[0]==='hub'&&x[2]==='IMM 5406').length,1);
 assert.equal(falseHub.log.filter(x=>x[0]==='main'&&x[1]==='save').length,1);
 assert.equal(falseHub.reloads(),0);
 console.log('PASS transient false overview on an IMM wizard URL, wait, continue current form, no false completion or reload');
 const staleForm=formsFlow({resumeStale:true,falseOverviewReads:3});assert.match(await staleForm.task,/All four/);
 assert(staleForm.notes.some(n=>n.includes('corrected stale completion for IMM 0008')));
 assert.equal(staleForm.log.filter(x=>x[0]==='main'&&x[1]==='save').length,1);
 assert.equal(staleForm.log.filter(x=>x[0]==='hub'&&x[2]==='IMM 5406').length,1);
 console.log('PASS resumed wizard clears stale completion, verifies IMM 0008 and enters IMM 5406 once');
 const late=formsFlow({delayedStatus:true});assert.match(await late.task,/All four/);assert.equal(late.log.filter(x=>x[0]==='depRoster'&&x[1]==='person').length,1);console.log('PASS delayed Complete status is rechecked without restarting the spouse wizard');
 const b=formsFlow({alwaysMissing:true});await assert.rejects(b.task,/still shows Missing Information/);assert.equal(b.log.filter(x=>x[0]==='depRoster'&&x[1]==='person').length,2);assert.equal(b.plan.completed,false);assert.equal(b.plan.healed.size,0);
 console.log('PASS persistent missing dependant stops after one repair without marking person complete');
 const d=formsFlow({blockedContinue:true});await assert.rejects(d.task,/has not enabled a verified Save\/Continue/);assert.equal(d.log.filter(x=>x[1]==='back').length,0);console.log('PASS disabled Continue does not choose Back or discard input');
 const hub=formsFlow({delayedHub:true});assert.match(await hub.task,/All four/);assert.equal(hub.ready.size,4);assert(hub.notes.some(n=>n.includes('delayed form completion')));console.log('PASS delayed form hub readiness does not require Resume');
 const transientOverlay=formsFlow({overlayReads:3});assert.match(await transientOverlay.task,/All four/);
 assert.equal(transientOverlay.log.filter(x=>x[1]==='finish').length,4);
 assert.equal(transientOverlay.log.filter(x=>x[0]==='hub'&&x[2]==='IMM 5406').length,1);
 console.log('PASS transient portal dialog after IMM 0008 finish: observe only, then open IMM 5406 once');
 const persistentOverlay=formsFlow({overlayReads:100});await assert.rejects(persistentOverlay.task,/dialog or embedded frame/);
 assert.equal(persistentOverlay.log.filter(x=>x[1]==='finish').length,1);assert.equal(persistentOverlay.log.filter(x=>x[2]==='IMM 5406').length,0);
 console.log('PASS persistent dialog safely stops without dismissal or second click');
 const scoped=formsFlow({deferredForm:'IMM 5669'});await assert.rejects(scoped.task,/IMM 5669 · Education history · 1 verified answers/);
 assert(scoped.ready.has('IMM 0008')&&scoped.ready.has('IMM 5406'));
 assert(scoped.log.some(x=>x[0]==='hub'&&x[2]==='IMM 5669'));
 assert(!scoped.log.some(x=>x[0]==='person-final'&&x[1]==='save'&&x[2]==='IMM 5669'));
 console.log('PASS unresolved Schedule A findings allow opening the form, then pause at affected education section');
 const toastFlow=formsFlow({successToasts:true});assert.match(await toastFlow.task,/All four/);assert.equal(toastFlow.log.filter(x=>x[1]==='dismissSuccess').length,4);assert.equal(toastFlow.log.filter(x=>x[1]==='finish').length,4);console.log('PASS persistent exact success notifications are dismissed once after every form');
 const resume=formsFlow({initialReady:['IMM 0008','IMM 5406','IMM 5669','IMM 5562'],emptyHistory:true});assert.match(await resume.task,/All four/);assert.equal(resume.log.filter(x=>x[0]==='hub'&&x[1]==='form').length,4);assert(resume.historyFilled());console.log('PASS restart verifies all previously Ready forms and fills blank personal history; no completion inferred from portal badge');
 const delayedLinks=formsFlow({missingLinks:9,partialHubReads:3});assert.match(await delayedLinks.task,/All four/);assert.deepEqual(delayedLinks.log.filter(x=>x[0]==='hub'&&x[1]==='form').map(x=>x[2]),['IMM 0008','IMM 5406','IMM 5669','IMM 5562']);assert(delayedLinks.notes.some(n=>n.includes('verified the available IMM 5406')));console.log('PASS heading-only transient overview and late next-form action; no skipped forms and no manual resume');
 const missingLink=formsFlow({alwaysMissingLink:true});await assert.rejects(missingLink.task,/IMM 5406 has no uniquely verified Start\/Edit control/);assert.equal(missingLink.log.filter(x=>x[0]==='hub'&&x[1]==='form').length,1);assert(!missingLink.plan.completed);console.log('PASS persistent missing next control preserves first completion and refuses to skip ahead');
 const frozen=formsFlow({stuckUntilRefresh:true});assert.match(await frozen.task,/All four/);
 assert.equal(frozen.reloads(),1);assert.equal([...frozen.plan.healed].filter(k=>k.startsWith('hub-control|')).length,1);assert.equal(frozen.refreshProofs(),1);assert.equal(frozen.log.filter(x=>x[0]==='hub'&&x[2]==='IMM 5406').length,1);assert.equal(frozen.log.filter(x=>x[1]==='finish').length,4);
 console.log('PASS frozen overview recovers automatically with one read-only authorized refresh; no repeated save or form-open');
 const lateAfterBudget=formsFlow({missingLinks:95});assert.match(await lateAfterBudget.task,/All four/);assert(lateAfterBudget.reloads()<=1);assert.equal(lateAfterBudget.log.filter(x=>x[0]==='hub'&&x[2]==='IMM 5406').length,1);
 console.log('PASS late next action beyond former retry budget recovers in same run');
 const conflict=formsFlow({ambiguousLink:true});await assert.rejects(conflict.task,/multiple competing controls/);assert.equal(conflict.reloads(),0);assert.equal(conflict.refreshProofs(),0);assert.equal(conflict.log.filter(x=>x[0]==='hub'&&x[2]==='IMM 5406').length,0);
 console.log('PASS ambiguous action refuses refresh or guessed click');
 const unsafe=formsFlow({alwaysMissingLink:true,unsafeRefresh:true});await assert.rejects(unsafe.task,/control is disabled/);assert.equal(unsafe.reloads(),0);assert.equal(unsafe.refreshProofs(),0);
 console.log('PASS unsafe overview with potential local changes is not refreshed');
 const staleProof=formsFlow({alwaysMissingLink:true,declineRefresh:true});await assert.rejects(staleProof.task,/control is disabled/);assert.equal(staleProof.reloads(),0);assert.equal(staleProof.refreshProofs(),1);
 console.log('PASS refused read-only refresh capability continues bounded inspection without reload');
 assert.equal(missingLink.reloads(),1);assert(missingLink.plan.done.has('IMM 0008|'));
 console.log('PASS permanently disabled next form refreshes at most once and retains verified progress');
 for(const f of ['IMM 5669','IMM 5562']){
   const other=formsFlow({stuckUntilRefresh:true,linkWaitForm:f});assert.match(await other.task,/All four/);assert.equal(other.reloads(),1);assert.equal(other.log.filter(x=>x[0]==='hub'&&x[2]===f).length,1);
 }
 console.log('PASS the same overview recovery applies to later forms, not just IMM 5406');
 // Compound failures, not one-error-at-a-time patches. All four forms
 // must finish in order with exactly one verified success dismissal each.
 const combined=formsFlow({startMissing:false,delayedStatus:true,delayedHub:true,overlayReads:5,successToasts:true,missingLinks:18,partialHubReads:12,routineFormats:true});
 assert.match(await combined.task,/All four/);
 assert.deepEqual(combined.log.filter(x=>x[0]==='hub'&&x[1]==='form').map(x=>x[2]),['IMM 0008','IMM 5406','IMM 5669','IMM 5562']);
 assert.equal(combined.log.filter(x=>x[1]==='finish').length,4);
 assert.equal(combined.log.filter(x=>x[1]==='dismissSuccess').length,4);
 assert.equal(combined.plan.pendingOpen,null);assert.equal(combined.plan.healed.size,0);assert(combined.plan.routineFieldChecks.size>0);
 console.log('PASS normal four-form run with known formatting, inherited controls, slow loading, status updates and success banners reports zero recoveries');
 const lostOpen=formsFlow({holdOpen:true});
 await assert.rejects(lostOpen.task,/did not advance/);
 assert.equal(lostOpen.plan.pendingOpen.dest,'IMM 0008');
 assert.equal(lostOpen.log.filter(x=>x[0]==='hub'&&x[2]==='IMM 0008').length,1);
 assert.match(await lostOpen.resume(),/All four/);
 assert.equal(lostOpen.log.filter(x=>x[0]==='hub'&&x[2]==='IMM 0008').length,1);
 assert.equal(lostOpen.plan.pendingOpen,null);
 console.log('PASS uncertain form-open survives pause/resume; a delayed successful click is not repeated');
 async function growFlow(oldChanges,temporaryReads=0){
  let count=1,clicks=0,postGrowthReads=0;
  const r=JSON.parse(JSON.stringify(record));r.adults[0].rows.education=[{institution:'Example College'},{credential:'Example program'}];
  c.record=r;c.IR={guide:()=>[],educationAnswers:()=>({credential_type:'',field_of_study:''})};c.testPlan=run('newPRPlan()');c.testPlan.phase='entry';c.noteFn=()=>{};
  const url=host+base+'/imm5669?pageId=page4&documentId=123&formId='+'b'.repeat(24);
  c.chrome={tabs:{query:async()=>[{id:1,status:'complete',url}]},scripting:{executeScript:async({args})=>{
    const q=args[0],fields=[{person:principal,key:'education.0.institution'},...(count===2?[{person:principal,key:'education.1.credential_type'}]:[])];
    const page={form:'IMM 5669',role:'applicant',draft:'123456',fields,blocked:0,actions:count===1?[{...action('add','',principal),table:'education'}]:[action('save')],token:'fixture'};
    if(q.operation==='move'){assert.equal(count,1);count=2;clicks++;return [{documentId:'doc',result:{moved:true}}];}
    if(q.operation==='fill'||q.operation==='compare'){
      const changed=count===2&&q.operation==='compare'&&(oldChanges||postGrowthReads++<temporaryReads);
      return [{documentId:'doc',result:{matched:changed?0:1,changed:0,verified:changed?[]:[0],conflicts:changed?[0]:[],blank:count===2?[1]:[],empty:[],inherited:[],adapted:[],limitFailures:{}}}];
    }
    return [{documentId:'doc',result:page}];
  }}};
  const task=run("drivePR({record,plan:testPlan,pin:null,bind:()=>{},model:{},review:false,save:true,addRows:true,revisit:false,live:()=>{},note:noteFn,report:new Map(),seen:new Set()})");
  await assert.rejects(task,oldChanges?/previously verified record changed/:/Education 2 credential type needs a verified answer/);
  assert.equal(clicks,1);
  assert.equal(c.testPlan.rows,oldChanges?0:1);
 }
 await growFlow(false);await growFlow(true);await growFlow(false,7);
 console.log('PASS row growth distinguishes delayed hydration and missing new-row credential from true previous-record change');
 c.record=record;
 let setupState='dashboard',creates=0,profileObservations=0,staleProfile=0,hubObservations=0;const setupHeals=[];
 c.chrome={tabs:{query:async()=>[{id:1,status:'complete',url:host+({dashboard:'/en/application/dashboard',start:'/en/application/start',profile:'/en/application/profile/123456',hub:base}[setupState])}]},scripting:{executeScript:async({args})=>{
  const req=args[0];assert.equal(req.roster[1].accompanying,'Yes');const actions={dashboard:'open creation',start:'create PNP draft',profile:'save profile'};
  if(setupState==='hub'){assert(!req.token,'Never repeat the profile save or creation');assert.equal(req.draft,'123456');hubObservations++;return [{documentId:'hub',result:hubObservations<3?{error:'The same application overview is still loading its title or status.',retryable:true}:hubObservations<5?{error:'The resulting case title differs from the authorized title. No form entry.',metadataMismatch:true}:{done:true}}];}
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
 c.bound=null;c.setupHeals=setupHeals;
 const pin=await run("drivePRSetup({record,title:setup.title,pin:null,bind:p=>bound=p,live:()=>{},note:()=>{},save:true,setup,heal:k=>setupHeals.push(k)})");
 assert.equal(creates,1);assert.equal(pin.draft,'123456');assert.equal(c.setup.draft,'123456');assert.equal(profileObservations,5);assert.equal(staleProfile,2);assert.equal(hubObservations,5);assert.equal(setupHeals.length,1);assert.match(setupHeals[0],/^setup-hub/);
 console.log('PASS creation response lost, delayed language caption, transient title mismatch and partially loaded hub: one creation, one verified self-healing recovery');
 let mismatchReads=0;const mismatchHeals=[];
 c.setup={title:'PR-Synthetic-001',tab:1,draft:'123456',createClicked:true,finished:false};c.bound=pin;c.setupHeals=mismatchHeals;
 c.chrome={tabs:{query:async()=>[{id:1,status:'complete',url:host+base}]},scripting:{executeScript:async({args})=>{
  assert(!args[0].token);mismatchReads++;return [{documentId:'hub',result:{error:'The resulting case title differs from the authorized title. No form entry.',metadataMismatch:true}}];
 }}};
 await assert.rejects(run("drivePRSetup({record,title:setup.title,pin:bound,bind:p=>bound=p,live:()=>{},note:()=>{},save:true,setup,heal:k=>setupHeals.push(k)})"),/case title still differs after rechecking/);
 assert.equal(mismatchReads,81);assert.equal(mismatchHeals.length,0);console.log('PASS persistent genuine title mismatch yields no writes and no verified healing');
 // Controller test: unknown DOM-only maximum appears after first field
 // write. The core controller learns it, observes, compares, re-enters
 // only the same field with its safe equivalent, and logs one recovery.
 const lr=JSON.parse(JSON.stringify(record));lr.adults[0].rows.education=[{field_of_study:'Human Factors and Ergonomics'}];
 c.record=lr;c.IR={guide:()=>[],educationAnswers:r=>({field_of_study:r.field_of_study}),issues:()=>({items:[]})};
 c.testPlan=run('newPRPlan()');c.testPlan.phase='entry';for(const f of ['IMM 0008','IMM 5406','IMM 5562'])c.testPlan.done.add(f+'|');const lnotes=[];c.noteFn=m=>lnotes.push(m);
 let state='education',written=false,accepted=false,writes=0,moves=0;
 const fieldKey='education.0.field_of_study',learnKey='IMM 5669|education.#.field_of_study';
 c.chrome={tabs:{query:async()=>[{id:1,status:'complete',url:host+base+(state==='education'?'/imm5669?pageId=page4&documentId=123&formId='+'b'.repeat(24):'')}]},scripting:{executeScript:async({args})=>{
  const q=args[0];
  if(state==='hub')return [{documentId:'hub',result:{form:'Application forms',role:'applicant',draft:'123456',fields:[],liveHub:true,hubReady:c.PRAgent.forms,actions:c.PRAgent.forms.map(f=>action('form',f)),token:'hub'}}];
  const page={form:'IMM 5669',role:'applicant',draft:'123456',fields:[{key:fieldKey,person:principal,limit:q.lengthRules?.[learnKey]||0,detectedLimit:written&&!accepted?17:0}],blocked:0,actions:[action('finish','Application forms')],token:'education'};
  if(q.operation==='move'){assert(accepted);moves++;state='hub';return [{documentId:'doc',result:{moved:true}}];}
  const response={matched:accepted?1:0,changed:0,verified:accepted?[0]:[],conflicts:[],blank:[],empty:accepted?[]:[0],adapted:[],lengthAdapted:accepted?[0]:[],inherited:[],limitFailures:{}};
  if(q.operation==='fill'){writes++;if(!written){written=true;return [{documentId:'doc',result:{...response,interrupted:true,lengthRecovery:{index:0,limit:17}}}];}assert.equal(q.lengthRules[learnKey],17);accepted=true;return [{documentId:'doc',result:{...response,changed:1,verified:[0],lengthAdapted:[0]}}];}
  if(q.operation==='compare')return [{documentId:'doc',result:response}];
  return [{documentId:'doc',result:page}];
 }}};
 const msg=await run("drivePR({record,plan:testPlan,pin:null,bind:()=>{},model:{},review:false,save:true,addRows:true,revisit:false,live:()=>{},note:noteFn,report:new Map(),seen:new Set()})");
 assert.match(msg,/All four/);assert.equal(writes,2);assert.equal(moves,1);assert.equal(c.testPlan.lengthLimits.get(learnKey),17);
 assert.equal(c.testPlan.healed.size,1);assert.equal([...c.testPlan.healed].filter(k=>k.startsWith('length|')).length,1);
 assert(lnotes.some(m=>m.includes('repaired and independently verified')));
 console.log('PASS controller learns late field limit, re-inspects same draft, verifies recovery once, then saves once');
 const ongoingRecord=JSON.parse(JSON.stringify(record));ongoingRecord.adults[0].rows.personal=[{from:'2024-01',to:'',activity:'Worker'}];c.record=ongoingRecord;
 c.IR={guide:()=>[],issues:()=>({items:[]})};c.testPlan=run('newPRPlan()');c.testPlan.phase='entry';for(const f of ['IMM 0008','IMM 5406','IMM 5562'])c.testPlan.done.add(f+'|');const ongoingNotes=[];c.noteFn=m=>ongoingNotes.push(m);
 let historyDone=false,entered=false;
 c.chrome={tabs:{query:async()=>[{id:1,status:'complete',url:host+base+(historyDone?'':'/imm5669?pageId=page5&documentId=123&formId='+'b'.repeat(24))}]},scripting:{executeScript:async({args})=>{
  const q=args[0];if(historyDone)return [{documentId:'hub',result:{form:'Application forms',role:'applicant',draft:'123456',fields:[],liveHub:true,hubReady:c.PRAgent.forms,actions:c.PRAgent.forms.map(f=>action('form',f)),token:'hub'}}];
  const page={form:'IMM 5669',role:'applicant',draft:'123456',fields:[{key:'personal.0.to_month',person:principal,required:true}],blocked:0,actions:[action('finish','Application forms')],token:'personal'};
  if(q.operation==='move'){assert(entered);historyDone=true;return [{documentId:'doc',result:{moved:true}}];}
  if(q.operation==='fill'||q.operation==='compare'){
   const now=new Date(),month=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
   assert.equal(q.answers[0],month);assert.equal(ongoingRecord.adults[0].rows.personal[0].to,'');assert(!q.missing.includes(0));
   if(q.operation==='fill')entered=true;
   return [{documentId:'doc',result:{matched:entered?1:0,changed:entered?1:0,verified:entered?[0]:[],conflicts:[],blank:[],empty:entered?[]:[0],adapted:entered?[0]:[],lengthAdapted:[],inherited:[],limitFailures:{}}}];
  }return [{documentId:'doc',result:page}];
 }}};
 const ongoingMsg=await run("drivePR({record,plan:testPlan,pin:null,bind:()=>{},model:{},review:false,save:true,addRows:true,revisit:false,live:()=>{},note:noteFn,report:new Map(),seen:new Set()})");
 assert.match(ongoingMsg,/All four/);assert(entered);assert.equal(c.testPlan.healed.size,0);assert(c.testPlan.routineFieldChecks.size>0);assert(ongoingNotes.some(n=>n.includes('verified current-month representation')));console.log('PASS ongoing source end month uses normal formatting, counts zero recoveries and preserves original source');
})().catch(e=>{console.error(e.stack);process.exitCode=1});
