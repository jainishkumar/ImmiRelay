// Ephemeral run state lives in the side panel. Nothing is queued in a worker.
'use strict';
function newPRPlan(){
  return {done:new Set(),approved:new Set(),rechecked:new Set(),required:new Set(),consulted:new Set(),healed:new Set(),
    goal:null,personDone:new Set(),phase:'',question:null,rows:0,screenCount:0,matchedByModel:0,completed:false,notes:[]};
}
async function drivePR({record,plan,pin,bind,model,review,save,addRows,revisit,live,note,report,seen}){
  const A=PRAgent,roster=[...record.adults,...record.children];
  const stop=s=>{throw Error(s);};
  const delay=ms=>new Promise(r=>setTimeout(r,ms));
  const formFor=(page,f)=>f.sourceForm||(page.form==='Your profile'?A.forms[0]:page.form);
  const id=(page,f)=>[page.form,f.person,f.key].join('|');
  const known=new Map();
  const field=(page,f)=>{
    const key=[formFor(page,f),f.person].join('|');
    if(!known.has(key)){
      const users=roster.filter(p=>p.role===f.person);
      if(users.length!==1)stop('No unique '+f.person+' in this case. Check the household.');
      known.set(key,new Map(IR.guide(record,formFor(page,f),users[0].id).map(a=>[a.key,a])));
    }
    return known.get(key).get(f.key);
  };
  const checking=()=>review||plan.phase==='recheck';
  let tabId=pin?.id;
  async function active(){
    live();
    const [t]=await chrome.tabs.query({active:true,currentWindow:true});
    live();
    if(!t?.id||tabId&&t.id!==tabId||!t.url?.startsWith('https://prson-srpel.apps.cic.gc.ca/en/'))
      stop('Select the same English PR draft and click the Copilot toolbar icon to grant access.');
    tabId=t.id;
    return t;
  }
  async function send(arg={},doc){
    const t=await active();
    if(t.status==='loading')stop('Page still loading. Wait for it to settle, then resume.');
    const req={...arg,rules:PR_ROW_RULES,limits:A.limits,vocabulary:A.vocabulary,draft:pin?.draft||'',role:pin?.role||'',roster:roster.map(p=>({role:p.role,given:p.data.given||'',surname:p.data.surname||'',dob:p.data.dob||''}))};
    const [frame]=await chrome.scripting.executeScript({target:{tabId,...(doc?{documentIds:[doc]}:{})},func:prStep,args:[req]});
    live();
    if(!frame?.documentId||!frame.result)stop('The document changed. Check the page before resuming.');
    const r=frame.result;
    if(r.error)stop(r.error);
    return {...r,doc:frame.documentId,url:t.url};
  }
  async function observe(doc){
    let page,recoveredLoad=false;
    for(let attempt=0;attempt<20;attempt++){
      try{page=await send({},doc);if(recoveredLoad&&!plan.healed.has('load|'+page.url)){plan.healed.add('load|'+page.url);note('Self-healing · confirmed the loaded portal screen.');}break;}
      catch(e){
        if(!/still loading|wait for the authorized form table/i.test(e.message)||attempt===19)throw e;
        recoveredLoad=true;
        await delay(500);
      }
    }
    if(!pin){pin={id:tabId,role:page.role,draft:page.draft};bind(pin);}
    if(page.blocked)stop(page.form+' has '+page.blocked+' unrecognized or locked controls. Review this section manually. No uncertain control will be filled.');
    if(plan.goal?.owner&&page.form!=='Application forms'&&page.fields.some(f=>f.person!==plan.goal.owner))
      stop('The displayed person differs from the selected form link. Check the household.');
    const distinct=new Set();
    for(const f of page.fields){
      if(f.caption){
        const result=await model.resolve(page.form,f);
        live();
        if(!result.key){
          const choices=result.choices.map(k=>({k,a:field(page,{...f,key:f.prefix+k})})).filter(x=>x.a?.value&&x.a.value!=='Unsure'&&x.a.value!=='Present');
          if(!choices.length)stop(page.form+' · '+f.person+' · No safe intake match for “'+f.caption+'”. Complete the section manually.');
          plan.question={form:page.form,f:{...f},choices,selected:result.recommendation,via:result.via};
          stop('Confirm the question below. I will re-read the page before using the answer.');
        }
        f.mapping=result.key;f.key=f.prefix+result.key;
        if(result.via==='local'&&!plan.consulted.has(id(page,f))){
          plan.consulted.add(id(page,f));plan.matchedByModel++;
          note('Local match · '+page.form+' · '+f.person+' · '+(field(page,f)?.label||f.key));
        }
      }
      if(distinct.has(id(page,f)))stop('Two controls map to one answer. Check the page.');
      distinct.add(id(page,f));
    }
    return page;
  }
  function packet(page){
    const missing=[],mappings=[];
    const answers=page.fields.map((f,i)=>{
      mappings.push(f.mapping||'');
      const a=field(page,f);
      if(a?.value==='Present'&&f.ongoing&&!f.required)return '';
      if(!a||a.value==='Unsure'||a.value==='Present'||f.key==='national_id'&&!['Yes','No'].includes(a.value)){
        missing.push(i);return '';
      }
      return a.value.trim();
    });
    return {answers,missing,mappings,token:page.token};
  }
  function saveResult(page,r,writing){
    const name=page.form+' · '+[...new Set(page.fields.map(f=>f.person))].join(', ');
    const mark=(i,status)=>report.set(id(page,page.fields[i]),status);
    for(const i of r.inherited||[]){
      const f=page.fields[i],key='inherited|'+id(page,f);
      if(!plan.healed.has(key)){
        plan.healed.add(key);
        note('Self-healing · inherited read-only answer verified: '+(field(page,f)?.label||f.key)+'.');
      }
    }
    for(const i of r.verified){
      const f=page.fields[i],k=id(page,f);
      if(writing&&r.empty.includes(i))plan.approved.add(k);
      if(plan.phase==='recheck'&&plan.required.has(k))plan.rechecked.add(k);
      mark(i,plan.rechecked.has(k)?'Rechecked':plan.approved.has(k)?'Entered':'Matched');
    }
    const empty=r.empty.filter(i=>!r.verified.includes(i));
    for(const [set,status] of [[empty,'Blank on portal'],[r.conflicts,'Different'],[r.blank,'Check format or answer']]){
      for(const i of set){plan.rechecked.delete(id(page,page.fields[i]));mark(i,status);}
    }
    if(r.interrupted)stop('The page changed during entry. Check the last fields manually. Some may have been saved.');
    const missingAgain=plan.phase==='recheck'?empty.filter(i=>plan.required.has(id(page,page.fields[i]))):[];
    if(r.conflicts.length||r.blank.length||missingAgain.length){
      const i=r.conflicts[0]??r.blank[0]??missingAgain[0],f=page.fields[i],a=field(page,f);
      if(!a?.value&&a&&r.blank.includes(i)&&!checking()){
        const p=roster.find(p=>p.role===f.person);
        const [table,n,k]=f.key.split('.');
        const section=PR_SCHEMA.adult.concat(PR_SCHEMA.child);
        const meta=k?section.flatMap(s=>s.tables).find(t=>t.k===table)?.columns.find(c=>c.k===k):
          section.flatMap(s=>s.fields).find(c=>c.k===f.key);
        if(meta&&['text','month','date','textarea'].includes(meta.t))
          plan.question={input:true,f,form:page.form,label:a.section+' · '+a.label,type:meta.t,
            target:k?p.rows[table][+n]:p.data,key:k||f.key};
      }
      stop(name+' · '+(a?a.section+' · '+a.label:'check this row')+
        (r.conflicts.length?' differs. Existing value preserved.':r.blank.length?' needs a verified answer or compatible format.':' was blank when reopened. Check whether the portal saved it.'));
    }
    if(page.fields.length)note(name+' · '+r.matched+' matched, '+r.changed+' entered'+(checking()?', '+empty.length+' blank':'')+'.');
  }
  const visited=new Set();
  const signature=p=>JSON.stringify([p.form,p.fields]);
  const routeKey=p=>p.url+'|'+signature(p);
  let expected='',growth=null,returnFrom=null,personReturn=null;
  for(let step=0;step<100;step++){
    const page=await observe();
    if(expected&&page.form!==expected)stop('The portal opened a different screen. Confirm the form before resuming.');
    expected='';
    const hub=page.form==='Application forms';
    // Save and continue or Next may open another section or go back to the
    // overview. Only mark the task after the overview has actually appeared.
    if(hub&&returnFrom)plan.done.add(A.task(returnFrom));
    if(page.rosterPage&&personReturn?.dest===page.form)plan.personDone.add(A.task(personReturn));
    returnFrom=null;personReturn=null;
    if(growth){
      A.verifyGrowth(growth.before,page,growth.job);
      const before=await send({...packet(page),operation:'compare'},page.doc);
      if(before.conflicts.length||before.blank.length||growth.matched.some(k=>!before.verified.some(i=>id(page,page.fields[i])===k)))
        stop('An existing record changed while adding a row. Check all previous entries.');
      plan.rows++;growth=null;continue;
    }
    const mark=routeKey(page);
    if(!hub&&!page.rosterPage&&visited.has(mark))stop('Already checked this screen. Review it before continuing.');
    visited.add(mark);
    let fresh=page,job=null,action;
    if(page.rosterPage){
      const candidates=page.actions.filter(a=>a.kind==='person'&&!plan.personDone.has(A.task(a)));
      if(!candidates.length)stop('The household roster has no unchecked person entries. Review the form completion yourself before returning to the application.');
      action=candidates[0];plan.goal=action;
    }else if(!hub){
      const input=packet(page);
      const result=await send({...input,operation:checking()?'compare':'fill'},page.doc);
      saveResult(page,result,!checking());
      if(result.rescan){
        let after;
        for(let n=0;n<20;n++){
          await delay(500);
          after=await observe(page.doc);
          if(after.url!==page.url||after.form!==page.form)stop('The page changed while waiting for its dependent menu.');
          if(!after.regionWaiting&&after.fields.some(f=>f.key===page.waitDependent))break;
        }
        const trigger=after.fields.findIndex(f=>f.key===page.waitTrigger);
        if(after.url!==page.url||after.form!==page.form||trigger<0||after.regionWaiting||!after.fields.some(f=>f.key===page.waitDependent))
          stop('The dependent choices have not loaded. Review the current section and resume.');
        const check=await send({...packet(after),operation:'compare'},after.doc);
        if(!check.verified.includes(trigger))stop('The parent choice was not confirmed. Check the section.');
        const recovery='dependent|'+after.url+'|'+after.waitDependent;
        if(!plan.healed.has(recovery)){plan.healed.add(recovery);note('Self-healing · dependent menu loaded; parent choice verified.');}
        continue;
      }
      await delay(350);
      const proof=await observe(page.doc);
      if(routeKey(proof)!==mark)stop('The portal changed the form. Review it and resume.');
      const read=await send({...packet(proof),operation:'compare'},page.doc);
      const lost=plan.phase==='recheck'&&read.empty.some(i=>plan.required.has(id(page,page.fields[i])));
      if(read.conflicts.length||read.blank.length||lost||!checking()&&read.empty.length){
        saveResult(page,read,false);stop('An entered answer did not persist on screen. Check the field.');
      }
      if(!checking())for(const i of read.verified)plan.required.add(id(page,page.fields[i]));
      fresh=await observe(page.doc);
      if(routeKey(fresh)!==mark)stop('The page changed during verification. Check the displayed answers.');
      job=A.grow(fresh,roster);
      if(job){
        if(checking()||!addRows)stop('Another '+job.table+' row is needed for '+job.owner+'. Review the records before adding it.');
        action=job.action;
        growth={before:fresh,job,matched:read.verified.map(i=>id(page,page.fields[i]))};
        note('Adding '+job.table+' row '+(job.index+1)+' for '+job.owner+'…');
      }else{
        plan.screenCount++;seen.add(page.form);
        const forward=fresh.actions.filter(a=>!['add','back'].includes(a.kind));
        const back=fresh.actions.filter(a=>a.kind==='back');
        if(forward.length>1||!forward.length&&back.length>1)stop('More than one next action. Choose the correct page and resume.');
        action=forward[0]||back[0];
        if(!action)stop('No safe next action. Check remaining answers and move to the next form manually.');
      }
    }else{
      plan.goal=null;
      const links=()=>fresh.actions.filter(a=>plan.phase!=='recheck'||!a.button);
      action=A.next(links(),plan.done,roster);
      if(!action&&!review&&revisit&&plan.phase==='entry'&&plan.required.size&&links().some(a=>!a.button)){
        plan.phase='recheck';plan.done.clear();visited.clear();
        note('Entry pass ended. Reopening linked pages without writing…');
        action=A.next(links(),plan.done,roster);
      }
      if(!action){
        const left=A.forms.filter(f=>!seen.has(f));
        const audit=plan.phase==='recheck'?' Rechecked '+plan.rechecked.size+' of '+plan.required.size+' previously matched fields.':'';
        if(left.length)stop('The form navigation is incomplete. Not visited: '+left.join(', ')+'. No form has been marked complete by Copilot. Check available Start/Edit buttons before resuming.');
        plan.completed=true;
        return 'Reached the end of the recognized form links.'+audit+' Check all remaining answers below.';
      }
      plan.goal=action;
    }
    if(checking()&&action.button)stop('Review stops before buttons. Open the next page manually and resume.');
    if(action.kind==='save'&&!save)stop('Save requires your approval. Review the page and save it yourself or grant permission on resume.');
    if(!job)note('Opening '+(action.dest||({back:'application forms',save:'the next saved section',next:'the next section',link:'the next page'})[action.kind])+(action.owner?' · '+action.owner:'')+'…');
    await delay(175);
    const move=await send({...packet(fresh),operation:'move',readOnly:checking(),allowSave:!!save,
      allowAdd:!!job&&!!addRows,addTable:job?.table||'',addOwner:job?.owner||'',index:fresh.actions.indexOf(action)},page.doc);
    expected=action.dest||(action.kind==='back'?'Application forms':'');
    if(!move.moved)stop('The page changed. Check before continuing.');
    if(!hub&&!job)returnFrom=plan.goal||{dest:page.form};
    if(!hub&&!page.rosterPage&&action.kind==='save'&&plan.goal?.kind==='person')personReturn=plan.goal;
    let advanced=false;
    for(let n=0;n<52;n++){
      await delay(240);
      const t=await active();
      if(t.status==='loading')continue;
      if(t.url!==fresh.url){advanced=true;break;}
      if([1,5,12,25,40,51].includes(n)){
        const next=await observe();
        if(next.doc!==fresh.doc||signature(next)!==signature(fresh)){advanced=true;break;}
      }
    }
    if(!advanced)stop('The page did not advance. Check for errors. The last click will not be repeated.');
    await delay(185);
  }
  stop('Run limit reached. Check the application before resuming.');
}
