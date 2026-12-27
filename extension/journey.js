// A single, bounded run. No long-lived host access and no background worker
// with case data. Each mutation uses a fresh, document-bound page observation.
'use strict';
function setupJourney({source,reset,esc,dl}) {
  const root=document.querySelector('#journey'),start=document.querySelector('#runLauncher');
  const app=document.querySelector('#app'),launch=document.querySelector('#launch');
  const forms=['IMM 0008','IMM 5406','IMM 5669','IMM 5562'];
  const by=id=>root.querySelector('#'+id);
  const button=(action,text,css='',disabled=false)=>'<button type="button" data-run="'+action+'" class="'+css+'" '+(disabled?'disabled':'')+'>'+esc(text)+'</button>';
  const card=s=>'<article>'+s+'</article>';
  const check=(id,s)=>'<label class="agree"><input type="checkbox" id="'+id+'"><span>'+s+'</span></label>';
  const pauseFor=ms=>new Promise(r=>setTimeout(r,ms));
  const password=(id,title)=>'<label>'+title+'<input type="password" id="'+id+'" maxlength="256" autocomplete="off"></label>';
  const list=a=>'<ul>'+a.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>';
  const err=s=>{throw new Error(s);};
  let record,edits=[],pin,epoch=0,running=false,busy=false,dirty=false,mode='',log=[],report=new Map(),seen=new Set(),message='',touched=0;
  function wipe(){
    ++epoch;running=busy=dirty=false;record=pin=null;mode=message='';log=[];edits=[];report.clear();seen.clear();touched=0;
    root.replaceChildren();root.hidden=true;start.hidden=false;launch.hidden=app.hidden=false;
  }
  function people(){return [...record.adults,...record.children];}
  function enter(){
    if(source()?.program==='pnp'&&!source()?.attachments?.length)record=structuredClone(source());
    root.hidden=false;start.hidden=launch.hidden=app.hidden=true;
    paint();window.scrollTo(0,0);
  }
  function navigation(){
    return '<div class="row">'+button('rep','Representative portal')+button('own','Applicant portal')+'</div>';
  }
  function home(){
    return card('<h3>1 &nbsp; Open your portal</h3><p>Open a separate Chrome window for your own role. Sign in, open the intended English Non-Express Entry PNP draft and click the Copilot icon there. You can skip this if the draft is already open.</p>'+navigation()+
      '<small>The new window shares your Chrome profile. It does not transfer the case. Sign-in, creation and client invitations stay with you.</small>')+
      card('<h3>2 &nbsp; Open the case once</h3><p>Choose an encrypted case or reviewed answers file without attachments. Review on this device before connecting to the portal.</p>'+
        '<label>ImmiRelay file<input id="prfile" type="file" accept=".immirelay"></label>'+password('prpass','Case passphrase')+
        button('open','Open and review','primary')+'<small>Have a client return? Decrypt it in ImmiRelay.html first. For a case with attachments, export answers only.</small>')+
        button('close','Back');
  }
  function findings(){
    const rows=IR.issues(record).items.map(q=>q.person+' · '+q.section+' · '+q.message);
    for(const p of people()){
      const d=p.data;
      if(d.passport_issue&&d.passport_expiry&&d.passport_issue>=d.passport_expiry)
        rows.push(p.role+' · Verify the order of passport dates.');
      if(d.passport_expiry&&d.passport_expiry<new Date().toISOString().slice(0,10))
        rows.push(p.role+' · Check the expired passport before entry.');
    }
    if(new Set(people().map(p=>p.role)).size!==people().length)rows.push('Two people have the same role. Check your household.');
    return rows;
  }
  function reviewQuestions(){
    const prompts=[];
    const add=(p,q)=>prompts.push(p.role+' · '+q);
    const passports=new Set(),ucis=new Set();
    for(const p of people()){
      const d=p.data,r=p.rows;
      for(const [value,used,name] of [[d.passport,passports,'passport number'],[d.uci,ucis,'UCI']]){
        const token=value?.replace(/[\s-]/g,'').toUpperCase();
        if(!token)continue;
        if(used.has(token))add(p,'Another household member has the same '+name+'. Check both source documents.');
        used.add(token);
      }
      for(const [key,table,title] of [['travel_answer','travel','travel'],['siblings_answer','siblings','siblings'],['children_answer','children','children'],['gov_answer','gov','government roles'],['mil_answer','mil','military service'],['org_answer','org','organizations']]){
        if(d[key]==='No'&&r[table]?.length)add(p,'You answered No for '+title+' but also supplied records. Which answer is current?');
      }
      for(const [i,t] of (r.travel||[]).entries()){
        if(!t.return)add(p,'Trip '+(i+1)+' · Is the trip ongoing, or is the return date missing?');
        if(t.departure<d.dob||t.return&&t.return<d.dob)add(p,'Trip '+(i+1)+' · Check the dates against the date of birth.');
        if(t.departure&&t.return&&(r.travel||[]).slice(0,i).some(a=>a.departure&&a.return&&t.departure<a.return&&a.departure<t.return))
          add(p,'Trip '+(i+1)+' overlaps another trip. Confirm dates, including any onward travel.');
      }
      for(const k of ['personal','addresses','education']){
        const rows=r[k]||[];
        if(rows.some(x=>x.from&&x.from<d.dob?.slice(0,7)))add(p,'Check '+k+' dates that start before birth.');
        if(k==='addresses'&&rows.filter(x=>x.from&&!x.to).length>1)add(p,'Several addresses are marked current. Confirm which one is residential.');
      }
      if(d.passport_issue&&d.passport_issue<d.dob)add(p,'Verify the passport issue date against the date of birth.');
      if(d.relationship_date&&d.relationship_date<d.dob)add(p,'Check the relationship date against the date of birth.');
    }
    if(record.partner&&record.adults.every(p=>p.data.relationship_date)&&record.adults[0].data.relationship_date!==record.adults[1].data.relationship_date)
      prompts.push('Household · The two relationship dates differ. Check the event and supporting record for each.');
    return prompts;
  }
  function corrections(){
    edits=[];
    const prompts=[];
    function add(p,title,where,key,kind){
      const i=edits.push({where,key,kind})-1;
      const input=kind==='yesno'?'<select><option value="">Confirm with applicant</option><option>Yes</option><option>No</option></select>':
        '<input autocomplete="off" type="'+(['date','month'].includes(kind)?kind:'text')+'" maxlength="500">';
      prompts.push('<label>'+esc(p.role+' · '+title)+input.replace(/^<([a-z]+)/,'<$1 id="edit'+i+'"')+'</label>');
    }
    for(const p of people()){
      const sections=p.role.startsWith('Dependent')?[PR_SCHEMA.child,...(IR.adultChild(p)?PR_SCHEMA.adult.filter(s=>!['identity','profile'].includes(s.id)):[])]:IR.applicableAdult(p,record);
      for(const s of sections){
        for(const f of s.fields){
          if(f.r&&(!p.data[f.k]?.trim()||p.data[f.k]==='Unsure')&&['yesno','date','month','text'].includes(f.t))
            add(p,f.l,p.data,f.k,f.t);
          if(f.detail&&p.data[f.k]==='Yes'&&!p.data[f.k+'_details'])add(p,'Explain · '+f.l,p.data,f.k+'_details','text');
        }
        for(const t of s.tables)for(const [ix,row] of (p.rows[t.k]||[]).entries())for(const col of t.columns){
          if(['from','activity','address','location','status','name','departure','destination'].includes(col.k)&&!row[col.k]?.trim())
            add(p,t.title+' '+(ix+1)+' · '+col.l,row,col.k,col.t);
        }
      }
    }
    return prompts.length?'<details><summary>Answer '+prompts.length+' open prompts here</summary><p>Only use information confirmed by the applicant. Fix other findings in the original intake.</p>'+prompts.join('')+button('revise','Recheck answers','primary')+'</details>':'';
  }
  function ledger(){
    return forms.map(form=>{
      let known=0,checked=0;
      const groups=people().map(p=>{
        const answers=IR.guide(record,form,p.id).filter(a=>a.value);
        if(!answers.length)return '';
        known+=answers.length;
        const lines=answers.map(a=>{
          const state=report.get([form,p.role,a.key].join('|'))||'Unchecked';
          if(state==='Matched'||state==='Entered')checked++;
          return '<dt>'+esc(a.section+' · '+a.label)+'</dt><dd><span>'+esc(a.value)+'</span><small>'+esc(state)+'</small></dd>';
        }).join('');
        return '<h4>'+esc(p.role+' · '+IR.personName(p))+'</h4><dl>'+lines+'</dl>';
      }).join('');
      return '<details><summary>'+form+' <span>'+checked+' / '+known+' checked</span></summary>'+groups+'</details>';
    }).join('');
  }
  function paint(){
    let body='';
    const heading='<div class="banner"><b>PR application</b><small>Non-Express Entry PNP &nbsp; / &nbsp; Preview</small></div>';
    if(!record)body=home();
    else{
      const issues=findings(),questions=reviewQuestions();
      const blocked=!!(issues.length||record.demo);
      const summary=card('<h3>'+esc(IR.personName(record.adults[0]))+'</h3><p>'+people().length+' in this case · '+issues.length+' intake checks outstanding</p>'+
        (issues.length?'<details open><summary>Questions to resolve</summary>'+list(issues)+'</details>'+(!running&&!pin?corrections():''):'<small>Core checks passed. Confirm all answers against the source documents.</small>')+
        (questions.length?'<details open><summary>'+questions.length+' cross-checks for the reviewer</summary>'+list(questions)+'<small>Confirm possible discrepancies against the records. Correct the source and reopen if needed.</small></details>':'')+
        (dirty?'<details open><summary>Save edits before closing</summary>'+password('prnew','New passphrase · 12 or more characters')+password('prrepeat','Repeat passphrase')+button('export','Save encrypted copy')+'</details>':''));
      const runInfo=card('<h3>'+(running?'Working on the active draft':pin?'Paused · '+esc(pin.role)+' draft':'Connect this case')+'</h3>'+
        '<div role="status" aria-live="polite" id="prstatus">'+esc(message||'Local review only. No portal access yet.')+'</div>'+
        (running?button('pause','Pause run','primary'):record.demo?'<p>Demonstration files stay offline.</p>':
          '<p>Keep the draft in front. Copilot will follow recognized links, compare the answers and stop at decisions. Review never enters values. Entry can autosave on the portal.</p>'+
          check('confirmCase','I have authority and checked the person, program, draft, answers and flagged discrepancies. This is an unsubmitted application.')+
          (!blocked?check('allowSave','Also allow recognized “Save and continue” buttons in this draft.'):'')+
          '<div class="row">'+button('compare',pin?'Resume review':'Review portal','',true)+button('fill',pin?'Resume entry':'Fill & follow','primary',true)+'</div>'+
          (blocked?'<small>Resolve local findings before enabling entry.</small>':'')+
          (pin?button('detach','Disconnect draft'):'')+
          '<small>Activate the extension on the intended tab. No automatic declarations, signatures, payments or final submission.</small>')+
          '<ol id="prlog">'+log.slice(-12).map(e=>'<li>'+esc(e)+'</li>').join('')+'</ol>');
      const audit=card('<h3>Four-form review</h3><small>Counts cover populated intake answers. Unchecked answers may need manual entry. A screen match does not prove a saved application.</small>'+ledger()+
        (report.size?button('report','Save summary without answers'):''));
      body=(running||pin?runInfo+summary:summary+runInfo)+audit+button('close','Close and clear');
    }
    root.innerHTML=heading+'<div id="prerror" role="alert"></div>'+body;
    if(by('confirmCase'))by('confirmCase').onchange=e=>{
      root.querySelector('[data-run=compare]').disabled=!e.target.checked;
      root.querySelector('[data-run=fill]').disabled=!e.target.checked||!!findings().length;
    };
  }
  function note(s){
    message=s;log.push(s);
    if(by('prstatus'))by('prstatus').textContent=s;
    if(by('prlog'))by('prlog').innerHTML=log.slice(-12).map(x=>'<li>'+esc(x)+'</li>').join('');
  }
  function pause(s){
    ++epoch;running=false;busy=false;note(s);paint();window.scrollTo(0,0);
  }
  async function run(readOnly){
    if(!record||record.demo||!by('confirmCase')?.checked||(!readOnly&&findings().length))return;
    const permit=!readOnly&&by('allowSave')?.checked;
    const serial=++epoch,deadline=Date.now()+8*60*1000;
    if(mode!==(readOnly?'review':'entry')){seen.clear();report.clear();log=[];touched=0;}
    mode=readOnly?'review':'entry';running=true;message='Reading the active screen…';paint();window.scrollTo(0,0);
    function live(){
      if(serial!==epoch||!running||Date.now()>deadline)err('Time limit reached. Check the draft and resume.');
    }
    let tabId=pin?.id;
    async function active(){
      live();
      const [t]=await chrome.tabs.query({active:true,currentWindow:true});
      live();
      if(!t?.id||tabId&&t.id!==tabId||!t.url?.startsWith('https://prson-srpel.apps.cic.gc.ca/en/'))
        err('Select the same English PR draft and click the Copilot toolbar icon to grant access.');
      tabId=t.id;
      return t;
    }
    async function inspect(arg={},doc){
      const t=await active();
      if(t.status==='loading')err('Page still loading. Wait for it to settle, then resume.');
      const req={...arg,rules:PR_ROW_RULES,draft:pin?.draft||'',role:pin?.role||''};
      const [frame]=await chrome.scripting.executeScript({target:{tabId,...(doc?{documentIds:[doc]}:{})},func:prStep,args:[req]});
      live();
      if(!frame?.documentId||!frame.result)err('The document changed. Check the page before resuming.');
      const r=frame.result;
      if(r.error)err(r.error);
      return {...r,doc:frame.documentId,url:t.url};
    }
    function packet(page){
      const missing=[];
      const answers=page.fields.map(({person,key},i)=>{
        const matches=people().filter(p=>p.role===person);
        if(matches.length!==1)err('No unique '+person+' in this case. Check the household.');
        const p=matches[0],form=page.form==='Your profile'?forms[0]:page.form;
        const answer=IR.guide(record,form,p.id).find(a=>a.key===key);
        if(!answer||answer.value==='Unsure'||answer.value==='Present'){missing.push(i);return '';}
        return answer.value.trim();
      });
      return {answers,missing,token:page.token};
    }
    function key(page,i){
      const f=page.fields[i];
      return [page.form==='Your profile'?forms[0]:page.form,f.person,f.key].join('|');
    }
    function recordResult(page,r,writing){
      const title=page.form+' · '+[...new Set(page.fields.map(f=>f.person))].join(', ');
      for(const [set,status] of [[r.empty,'Blank on portal'],[r.conflicts,'Different'],[r.blank,'Check format or answer'],[r.verified,'Matched']])
        for(const i of set){
          const k=key(page,i);
          if(status==='Matched'&&report.get(k)==='Entered')continue;
          report.set(k,status);
        }
      if(writing)for(const i of r.verified.filter(i=>r.empty.includes(i)))report.set(key(page,i),'Entered');
      if(r.interrupted)err('The page changed during entry. Check the last fields manually. Some may have been saved.');
      if(r.conflicts.length||r.blank.length){
        const i=(r.conflicts.length?r.conflicts:r.blank)[0],f=page.fields[i];
        const p=people().find(p=>p.role===f.person);
        const a=IR.guide(record,page.form==='Your profile'?forms[0]:page.form,p.id).find(x=>x.key===f.key);
        err(title+' · '+(a?a.section+' · '+a.label:'check this row')+(r.conflicts.length?' differs. Existing value preserved.':' needs a verified answer or compatible format.'));
      }
      if(page.fields.length)note(title+' · '+r.matched+' matched, '+r.changed+' entered'+(readOnly?', '+r.empty.length+' blank':'')+'.');
    }
    const visited=new Set();
    let expected='';
    try{
      for(let step=0;step<48;step++){
        const page=await inspect();
        pin||={id:tabId,role:page.role,draft:page.draft};
        if(expected&&expected!==page.form)err('The portal opened a different screen. Confirm the form before resuming.');
        expected='';
        const hub=page.form==='Application forms';
        if(page.blocked)err(page.form+' has '+page.blocked+' unrecognized or locked controls. Expand the form below to see the intake answers. Complete this section and resume on the next page.');
        const mark=[page.url,page.form,JSON.stringify(page.fields)].join('|');
        if(!hub&&visited.has(mark))err('Already checked this screen. Review it before continuing.');
        visited.add(mark);
        let fresh=page;
        if(!hub){
          const result=await inspect({...packet(page),operation:readOnly?'compare':'fill'},page.doc);
          recordResult(page,result,!readOnly);
          if(result.rescan){
            await pauseFor(450);
            const after=await inspect({},page.doc);
            const country=after.fields.findIndex(f=>f.key==='mail_country');
            if(after.url!==page.url||after.form!==page.form||country<0||after.blocked||after.regionWaiting||
               !after.fields.some(f=>f.key==='mail_region'))err('The province list changed. Review the mailing address.');
            const check=await inspect({...packet(after),operation:'compare'},after.doc);
            if(!check.verified.includes(country))err('Country selection was not confirmed. Check the address.');
            note('Mailing country checked. Reading the new province menu…');
            continue;
          }
          await pauseFor(420);
          const proof=await inspect({},page.doc);
          if(proof.url!==page.url||proof.form!==page.form||proof.blocked||JSON.stringify(proof.fields)!==JSON.stringify(page.fields))
            err('The portal changed the form. Review it and resume.');
          const read=await inspect({...packet(proof),operation:'compare'},page.doc);
          if(read.conflicts.length||read.blank.length||!readOnly&&read.empty.length){
            recordResult(page,read,false);err('An entered answer did not persist on screen. Check the field.');
          }
          touched++;seen.add(page.form);
          fresh=await inspect({},page.doc);
          if(fresh.url!==page.url||fresh.form!==page.form||fresh.blocked||JSON.stringify(fresh.fields)!==JSON.stringify(page.fields))
            err('The page changed during verification. Check the displayed answers.');
        }
        const options=fresh.actions;
        let action;
        if(hub){
          const next=['Your profile',...forms].find(d=>!seen.has(d)&&options.some(a=>a.dest===d));
          if(!next){
            const left=forms.filter(f=>!seen.has(f));
            err('Reached the end of the recognized form links. '+(left.length?'Not visited · '+left.join(', ')+'. ':'')+'Check all remaining answers below.');
          }
          const matches=options.filter(a=>a.dest===next);
          if(matches.length!==1)err('More than one link for '+next+'. Choose the intended person and resume.');
          action=matches[0];
        }else{
          const forward=options.filter(a=>a.kind!=='back');
          if(forward.length>1||!forward.length&&options.length>1)err('More than one next action. Choose the correct page and resume.');
          action=forward[0]||options[0];
          if(!action)err('No safe next action. Check remaining answers and move to the next form manually.');
        }
        if(readOnly&&action.button)err('Review stops before buttons. Open the next page manually and resume.');
        if(action.kind==='save'&&!permit)err('Save requires your approval. Review the page and save it yourself or grant permission on resume.');
        note('Opening '+(action.dest||({back:'application forms',save:'the next saved section',next:'the next section',link:'the next page'})[action.kind])+'…');
        await pauseFor(240);
        const move=await inspect({...packet(fresh),operation:'move',readOnly,allowSave:!!permit,index:options.indexOf(action)},page.doc);
        expected=action.dest||(action.kind==='back'?'Application forms':'');
        if(!move.moved)err('The page changed. Check before continuing.');
        let advanced=false;
        for(let n=0;n<24;n++){
          await pauseFor(300);
          const t=await active();
          if(t.status==='loading')continue;
          if(t.url!==fresh.url){advanced=true;break;}
          if(n===3||n===10||n===23){
            const check=await inspect();
            if(check.doc!==fresh.doc||check.form!==fresh.form||JSON.stringify(check.fields)!==JSON.stringify(fresh.fields)){advanced=true;break;}
          }
        }
        if(!advanced)err('The page did not advance. Check for errors. The last click will not be repeated.');
        await pauseFor(280);
      }
      err('Run limit reached. Check the application before resuming.');
    }catch(e){
      if(epoch===serial)pause(/Cannot access|No document|No tab|Frame|chrome:|https?:|Extension context/i.test(e.message)?
        'The draft or tab changed. Activate Copilot on the intended tab and review before resuming.':e.message);
    }
  }
  start.querySelector('button').onclick=enter;
  root.addEventListener('click',async event=>{
    const action=event.target.closest('[data-run]')?.dataset.run;
    if(!action||busy)return;
    if(action==='pause'){pause('Paused. Review the current page before resuming.');return;}
    if(action==='close'){
      if(dirty&&!confirm('Discard unsaved local corrections?'))return;
      reset();return;
    }
    if(running)return;
    const current=epoch;
    try{
      if(action==='rep'||action==='own'){
        await chrome.windows.create({url:'https://prson-srpel.apps.cic.gc.ca/'+(action==='rep'?'en/rep/login':'en/login'),focused:true});
      }else if(action==='open'){
        const file=by('prfile').files[0],pass=by('prpass').value;
        by('prpass').value='';
        if(!file||!file.name.toLowerCase().endsWith('.immirelay')||file.size>60*1024*1024)err('Choose one encrypted .immirelay file without attachments.');
        busy=true;
        const c=await IR.unseal(await file.text(),pass,true);
        if(current!==epoch)return;
        if(c.program!=='pnp')err('This workflow covers Non-Express Entry PNP only.');
        record=c;paint();
      }else if(action==='revise'){
        for(const [i,q] of edits.entries()){
          const value=by('edit'+i).value.trim();
          if(value){q.where[q.key]=value;dirty=true;}
        }
        report.clear();seen.clear();paint();
      }else if(action==='export'){
        const p=by('prnew').value;
        if(p!==by('prrepeat').value)err('Passphrases must match.');
        busy=true;
        const data=await IR.seal(record,p);
        if(current!==epoch)return;
        dl(new Blob([data],{type:'application/octet-stream'}),'Reviewed-'+crypto.randomUUID().slice(0,8)+'.immirelay');
        dirty=false;paint();
      }else if(action==='detach'){
        pin=null;mode='';report.clear();seen.clear();log=[];message='';touched=0;paint();
      }else if(action==='report'){
        const summary={version:chrome.runtime.getManifest().version,mode,pagesChecked:touched,forms:forms.map(form=>{
          const states=[...report.entries()].filter(([k])=>k.startsWith(form+'|')).map(([,s])=>s);
          return {form,observed:seen.has(form),checked:states.filter(s=>s==='Matched'||s==='Entered').length,
            entered:states.filter(s=>s==='Entered').length,needsReview:states.filter(s=>s!=='Entered'&&s!=='Matched').length};
        }),scope:'Visible fields only. Save status, completeness and eligibility unverified.'};
        dl(new Blob([JSON.stringify(summary,null,2)],{type:'application/json'}),'PR-review.json');
      }else if(action==='fill'||action==='compare')await run(action==='compare');
    }catch(e){if(epoch===current&&by('prerror'))by('prerror').textContent=e.message;}
    finally{if(epoch===current)busy=false;}
  });
  chrome.tabs?.onActivated?.addListener(()=>{if(running)pause('Active tab changed. Run paused.');});
  return {wipe};
}
