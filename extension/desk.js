// Deliberate, one-way transfer from an approved intake. Worksheet edits can
// never change the PNP case or manufacture a reviewed intake file.
'use strict';
function setupDesk({source,reset,refresh,dl,esc}) {

  const D=Desk,A=DeskAI,entry=DeskEntry;
  const root=document.getElementById('drafts'),launch=document.getElementById('launch'),app=document.getElementById('app');
  const el=id=>root.querySelector('#'+id);
  let draft,group,index=0,tab='edit',revision=0,preview,notice='',dirty=false,mode='',chat=[],pending,ai='checking',busy=false,backed=false;
  const guide='https://www.canada.ca/en/immigration-refugees-citizenship/corporate/partners-service-providers/authorized-paid-representatives-portal/';
  const button=(id,text,good=false,extra='')=>'<button type="button" data-desk="'+id+'" class="'+(good?'good':'')+'" '+extra+'>'+esc(text)+'</button>';
  const line=(...xs)=>'<div class="dline">'+xs.join('')+'</div>';
  const box=x=>'<div class="dbox">'+x+'</div>';
  const label=(s,x)=>'<label>'+esc(s)+x+'</label>';
  const option=(id,t,on)=>'<option value="'+esc(id)+'"'+(on?' selected':'')+'>'+esc(t)+'</option>';
  const list=arr=>'<ul>'+arr.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>';
  const title=()=>draft?D.titles[draft.route]:'Start an application';
  const chosen=()=>D.schema(draft).find(g=>g.id===group);
  const row=()=>draft.sections[group][index];
  function invalidate(){revision++;preview=null;pending=null;notice='';busy=false;}
  function wipe(){
    invalidate();A.stop();chat=[];ai='checking';draft=group=null;index=0;mode='';dirty=backed=false;
    root.replaceChildren();root.hidden=true;app.hidden=false;launch.hidden=false;
  }
  function enter(){
    app.hidden=true;launch.hidden=true;root.hidden=false;window.scrollTo(0,0);
  }
  function create(d,linked=false,restored=false){
    wipe();
    if(!linked)reset();
    enter();draft=d;backed=linked;group=D.schema(draft)[0].id;tab='edit';dirty=!restored;
    notice=linked?'Copied the principal applicant’s matching answers. Check every value. This worksheet is separate from the original case.':'';
    render();
  }
  function home(){
    const routes=Object.entries(D.titles).map(([k,t])=>option(k,t,false)).join('');
    return box('<h3>Choose a workflow</h3>'+label('Application type','<select id="route">'+routes+'</select>')+
      '<p>One principal applicant per working file. Start locally and use your authorized account to open the actual application.</p>'+
      line(button('new','Create local draft',true))+
      (source()?.handoff==='answers'?line(button('reuse','Use open intake answers')):'<small>To reuse an intake, open its reviewed answers file in the PNP filing assistant first.</small>'))+
      box('<h3>Continue on this computer</h3><p>Open a saved .irwork file from a trusted source. Keep your passphrase separate.</p>'+
        '<input id="file" aria-label="Encrypted draft" type="file" accept=".irwork">'+password('unlock','Passphrase')+line(button('open','Open encrypted draft'))) +
      line(button('back','PNP filing assistant'));
  }
  function password(id,text){return label(text,'<input id="'+id+'" type="password" maxlength="256" autocomplete="off" spellcheck="false">');}
  function input(x,value,attr){
    const a=attr+' autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="off"';
    if(Array.isArray(x.type))return '<select '+a+'>'+option('','Choose…',!value)+x.type.map(t=>option(t,t,t===value)).join('')+'</select>';
    if(x.type==='notes')return '<textarea '+a+' maxlength="2600">'+esc(value)+'</textarea>';
    const type=['tel','email','date','month'].includes(x.type)?x.type:'text';
    return '<input '+a+' type="'+type+'" maxlength="240" value="'+esc(value)+'">';
  }
  function picker(){
    const g=chosen(),rs=draft.sections[group];
    return label('Section','<select id="section">'+D.schema(draft).map(x=>option(x.id,x.label+(x.repeat?' ('+draft.sections[x.id].length+')':''),x===g)).join('')+'</select>')+
      (g.repeat?line(rs.length?'<select id="record" aria-label="Record">'+rs.map((_,i)=>option(i,'Record '+(i+1),i===index)).join('')+'</select>':'',
        button('add','Add record'),rs.length?button('remove','Remove'):''):'');
  }
  function edit(){
    const g=chosen(),r=row();
    const fields=r?g.fields.filter(x=>D.active(r,x)).map(x=>label(x.label+(x.optional?' (if applicable)':''),input(x,r[x.key]||'','data-answer="'+x.key+'" aria-invalid="'+!D.valid(x,r[x.key]||'')+'"'))).join(''):'<p>Add each record that applies. Check the order against the documents.</p>';
    return box(picker()+fields+line(button('next',D.schema(draft).at(-1)===g?'Review worksheet':'Next section',true)))+
      (draft.route==='ee'?box('<h3>Received an invitation?</h3><p>Save the current file first. Carry the profile into a separate post-ITA worksheet for review.</p>'+line(button('ita','Continue after invitation'))):'');
  }
  function review(r){
    return box('<h3>Review the worksheet</h3><p>These checks cannot establish completeness or eligibility.</p>'+
      (r.errors.length?'<div class="warn">'+esc(r.errors.join('\n'))+'</div>':'')+list(r.checks)+
      (r.missing.length?line(button('jump','Go to first blank',true))+list(r.missing.map(x=>x.name)):'<p>Core prompts answered. Verify the source records and any additional questions.</p>'))+
      box('<h3>Document prompts</h3><p>Use the personalized IRCC checklist to confirm what is required.</p>'+list(D.list(draft)));
  }
  function assist(){
    const field=pending&&D.schema(draft).find(x=>x.id===pending.group).fields.find(x=>x.key===pending.key);
    return box('<h3>Ask about this draft</h3><small>Built-in local suggestions work offline. Ask one question at a time. Keep identifying details out of chat.</small>'+
      line(...['Next question','Check dates','Missing fields','Documents','Follow up','Portal steps'].map((x,i)=>button('q'+i,x)))+
      chat.map(([q,a])=>'<div class="answer">'+esc(q)+'</div><div class="msg">'+esc(a)+'</div>').join('')+
      (field?label(pending.name,input(field,'','id="reply"'))+line(button('answer','Confirm answer & continue',true)):'')+
      label('Your question','<textarea id="ask" maxlength="700" spellcheck="false" autocomplete="off"></textarea>')+
      line(button('ask','Ask locally',true),ai==='ready'?button('nano','Ask Chrome AI'):'')+
      (chat.length?line(button('forgetchat','Clear conversation')):''))+
      box('<h3>Optional on-device AI</h3><p>Chrome can download a language model on compatible computers. It runs locally. Only your typed question and worksheet prompts, checks and document categories go to the model. Verify every suggestion.</p>'+
        '<small id="aistate">'+esc(ai==='ready'?'Model enabled for this session.':ai==='unavailable'?'Browser model unavailable. Local suggestions are active.':ai==='checking'?'Checking device support…':'Browser model status · '+ai)+'</small>'+
        line(ai==='ready'?button('disable','Turn off model'):['downloadable','downloading','available'].includes(ai)?button('enable',ai==='available'?'Enable model':'Download / enable model'):''));
  }
  function portal(){
    const g=chosen(),r=row();
    const manual=r?g.fields.filter(x=>D.active(r,x)&&r[x.key]).map(x=>'<p><small>'+esc(x.label)+'</small>'+esc(r[x.key])+'</p>').join(''):'';
    const url=guide+(draft.route==='pr'?'sign-in-permanent-residence-portal-representatives.html':'sign-in-authorized-paid-representative-portal.html');
    return box('<h3>Open the official application</h3><p>'+esc(D.steps[draft.route])+'</p>'+
        '<a href="'+url+'" target="_blank" rel="noreferrer noopener">Open IRCC sign-in page ↗</a>'+
        '<p>Sign in yourself. On the intended English form, click the extension icon. Verify the role, person and record each time. Ignore unmatched questions and enter those manually.</p>')+
      box(picker()+'<p><b>Verify the client</b><br>'+esc([draft.sections.person[0].given,draft.sections.person[0].surname].filter(Boolean).join(' ')||'No name recorded yet. Check the intended applicant separately.')+'</p><small>Approval may immediately transmit data to IRCC. Only use a real authorized file where assisted entry is permitted. Never use test data on government sites.</small>'+
       (draft.route==='pr'&&group!=='setup'?'<p>PR entry for the four IMM forms uses the original answers file in the PNP filing assistant. Only the custom setup title is supported here.</p>':
       (r?line(button('scan','Check selected section',true)):'<p>Enter a record in Edit first.</p>'))+
       (preview?'<h3>Proposed blanks</h3>'+label('Choose one field','<select id="match">'+preview.fields.map(x=>option(x.key,x.alias+' · '+r[x.key],false)).join('')+'</select>')+
        label(' I verified the page, applicant, record and value. I am authorized to enter it.','<input type="checkbox" id="approve">')+
        line(button('fill','Fill one blank',true,'disabled')):'')+
        '<div id="outcome" role="status"></div><hr><h3>Reference answers</h3>'+manual);
  }
  function render(){
    if(root.hidden)return;
    const r=draft?D.review(draft):null;
    const about=draft?(draft.sample?'Sample · entry disabled':backed?'Linked copy · verify independently':'Local draft · one applicant'):'Portal Copilot 0.11.1 · Flownex';
    const message=notice?'<div role="status" class="msg">'+esc(notice)+'</div>':'';
    const tabs=['edit','review','assistant','portal'];
    const content=mode==='save'?box('<h3>Save encrypted draft</h3><p>Use a unique passphrase of 12–256 characters. There is no recovery service. The file excludes chat and approvals.</p>'+password('pass','Passphrase')+password('repeat','Repeat passphrase')+line(button('download','Save .irwork',true),button('cancel','Cancel'))):
      !draft?home():tab==='edit'?edit():tab==='review'?review(r):tab==='assistant'?assist():portal();
    root.innerHTML='<div class="dtop"><div class="dtag">'+esc(about)+'</div><h2>'+esc(title())+'</h2><p>'+
      (r?r.answered+' answers · '+r.missing.length+' blank prompts · '+r.errors.length+' issues':'Free for RCICs · No API key or subscription')+'</p></div>'+
      (draft&&!mode?line(...tabs.map((t,i)=>button(t,['Edit','Review','Ask','Portal'][i],tab===t))):'')+
      message+content+(draft&&!mode?line(button('save','Save encrypted'),button('clear','Clear all'),button('back','PNP filing assistant')):'')+
      '<small>Local worksheet · Save before closing. Clears after 15 minutes of inactivity. No automatic submission.</small>';
    if(tab==='assistant'&&ai==='checking'&&!mode&&draft){
      const rev=revision;A.status().then(s=>{if(revision===rev&&ai==='checking'&&tab==='assistant'){ai=s;const state=el('aistate');if(state){state.textContent=s==='unavailable'?'Chrome model unavailable. Built-in local suggestions are active.':'Model status · '+s;
        if(['downloadable','downloading','available'].includes(s))state.insertAdjacentHTML('afterend',line(button('enable',s==='available'?'Enable model':'Download / enable model')));}}});
    }
  }
  function select(g,i=0){group=g;index=i;tab='edit';}
  function goto(field){
    select(field.group,field.i);render();root.querySelector('[data-answer="'+field.key+'"]')?.focus();
  }
  function ask(q){
    const a=A.respond(draft,q);pending=a.field;chat.push([q,a.text]);chat=chat.slice(-3);
  }
  function rerender(){render();window.scrollTo(0,0);}
  function warn(t){notice=t;rerender();}
  function confirmDiscard(){return !dirty||confirm('Close the local worksheet and discard unsaved changes?');}
  function requireInvite(){return confirm('Use the post-invitation worksheet only after an actual invitation. Have you checked the invitation and saved any previous draft?');}
  launch.querySelector('button').onclick=()=>{if(document.querySelector('.modal'))return;refresh();enter();render();};
  // A pending proposal is valid only while the intended tab stays selected.
  globalThis.chrome?.tabs?.onActivated?.addListener(({tabId})=>{
    if(preview&&preview.tab!==tabId){invalidate();warn('Tab changed. Check the intended section again.');}
  });
  root.addEventListener('input',e=>{
    const k=e.target.dataset.answer;
    if(!k)return;
    invalidate();dirty=true;
    const g=chosen(),x=g.fields.find(f=>f.key===k);
    D.change(draft,g,index,k,e.target.value);
    e.target.setAttribute('aria-invalid',String(!D.valid(x,e.target.value)));
    const r=D.review(draft);
    root.querySelector('.dtop p').textContent=r.answered+' answers · '+r.missing.length+' blank prompts · '+r.errors.length+' issues';
    if(g.fields.some(f=>f.condition?.[0]===k)){
      const prev=e.target.selectionStart;render();const n=root.querySelector('[data-answer="'+k+'"]');n.focus();if(prev!=null)n.setSelectionRange(prev,prev);
    }
  });
  root.addEventListener('change',e=>{
    const {id,value}=e.target;
    if(id==='section'||id==='record'){
      invalidate();if(id==='section'){group=value;index=0;}else index=Number(value);
      render();
    }
    if(id==='approve'||id==='match'){
      if(id==='match')el('approve').checked=false;
      root.querySelector('[data-desk=fill]').disabled=!el('approve').checked;
    }
  });
  root.addEventListener('click',async e=>{
    const btn=e.target.closest('button[data-desk]');
    if(!btn||btn.disabled)return;
    const action=btn.dataset.desk;
    if(busy&&!['clear','back','disable','forgetchat'].includes(action))return;
    const last=preview,next=pending;
    invalidate();const rev=revision;
    const current=()=>revision===rev&&!root.hidden;
    try {
      if(action==='back'||action==='clear'){
        if(!confirmDiscard()){render();return;}
        wipe();if(action==='clear')reset();else refresh();
        window.scrollTo(0,0);return;
      }
      if(action==='new'||action==='reuse'){
        const route=el('route').value;
        if(route==='ita'&&!requireInvite())return;
        const reuse=action==='reuse';
        if(!reuse&&source()&&!confirm('Clear the loaded PNP case from memory and start a separate draft?'))return;
        if(reuse&&route==='ita')return warn('Start with the Express Entry profile and use Continue after invitation.');
        if(reuse&&!confirm('Verify the same principal applicant, authority to reuse these answers and accuracy for this new workflow. Continue?'))return;
        create(reuse?D.fromCase(source(),route):D.blank(route,true),reuse);return;
      }
      if(action==='open'){
        const file=el('file').files[0],pw=el('unlock').value;
        if(!file||file.size>4200000)return warn('Select a valid encrypted .irwork file.');
        if(source()&&!confirm('Replace the open PNP case in memory?'))return;
        busy=true;btn.disabled=true;el('unlock').value='';
        const d=await D.open(await file.text(),pw);
        if(current())create(d,false,true);return;
      }
      if(action==='ita'){if(requireInvite())create(D.promote(draft),backed);return;}
      if(action==='save')mode='save';
      if(action==='cancel')mode='';
      if(action==='download'){
        const pw=el('pass').value;
        if(pw!==el('repeat').value||pw.trim().length<12)return warn('Use matching passphrases of at least 12 characters.');
        busy=true;btn.disabled=true;el('pass').value=el('repeat').value='';
        const file=await D.seal(draft,pw);
        if(!current())return;
        dl(new Blob([file],{type:'application/octet-stream'}),'Copilot-'+crypto.randomUUID().slice(0,8)+'.irwork');
        mode='';dirty=false;notice='Download requested. Verify your encrypted file before clearing this session.';
      }
      if(['edit','review','assistant','portal'].includes(action))tab=action;
      if(action==='jump')return goto(D.review(draft).missing[0]);
      if(action==='next'){
        const gs=D.schema(draft),next=gs[gs.indexOf(chosen())+1];
        if(next)select(next.id);else tab='review';
      }
      if(action==='add'){
        const rows=draft.sections[group];
        if(rows.length>=100)return warn('Maximum 100 records per section.');
        rows.push({});index=rows.length-1;dirty=true;tab='edit';
      }
      if(action==='remove'&&confirm('Remove this local record?')){
        draft.sections[group].splice(index,1);index=0;dirty=true;
      }
      if(action==='ask'||/^q\d$/.test(action)){
        const q=action==='ask'?el('ask').value.trim():btn.textContent;
        if(q)ask(q);
      }
      if(action==='answer'&&next){
        const g=D.schema(draft).find(x=>x.id===next.group),v=el('reply').value.trim(),x=g.fields.find(x=>x.key===next.key);
        if(!v||!D.valid(x,v)){pending=next;return warn('Check the answer and format.');}
        D.change(draft,g,next.i,next.key,v);dirty=true;ask('Next question');
      }
      if(action==='forgetchat'||action==='disable'){A.stop();chat=[];ai='checking';}
      if(action==='enable'){
        busy=true;btn.disabled=true;el('aistate').textContent='Preparing the local model…';
        if(await A.enable(p=>{if(current()&&el('aistate'))el('aistate').textContent='Preparing model · '+p+'%';})&&current())ai='ready';
        if(!current())return;
      }
      if(action==='nano'){
        const q=el('ask').value.trim();if(!q)return warn('Type a question for Chrome AI.');
        busy=true;btn.disabled=true;btn.textContent='Thinking locally…';
        const answer=await A.ask(draft,q);
        if(!current())return;
        chat.push([q,'Chrome AI · verify this suggestion\n'+answer]);chat=chat.slice(-3);
      }
      if(action==='scan'){
        busy=true;btn.disabled=true;
        const result=await entry.scan(draft,chosen(),index);
        if(!current())return;
        preview=result;
        setTimeout(()=>{if(preview===result){invalidate();warn('Approval expired. Check again.');}},45000);
      }
      if(action==='fill'){
        if(!last||!el('approve')?.checked)return warn('Check the section again.');
        const key=el('match').value;
        busy=true;btn.disabled=true;
        const result=await entry.fill(draft,chosen(),index,last,key,current);
        if(!current())return;
        notice=result.verified?'One value read back. Verify on the page. Saving is unconfirmed.':result.error||'Read-back unconfirmed. Inspect the page before retrying.';
      }
      rerender();
      if(action==='scan')el('match')?.focus();
      if(action==='answer'||action==='ask'||action==='nano'||/^q\d$/.test(action))(el('reply')||el('ask'))?.focus();
    }catch(err){
      if(!current())return;
      if(['enable','nano'].includes(action)){A.stop();ai='unavailable';warn('Chrome AI unavailable. Built-in local suggestions still work.');}
      else if(['scan','fill'].includes(action)){
        const trusted=/^(Open the authorized|No |Resolve errors|An English|Program |Unsupported |Review the step|Tab, answers|Cannot verify)/;
        warn(trusted.test(err.message)?err.message:'Entry stopped. Check the tab, extension permission and field before retrying.');
      }else warn(action==='open'?'Unable to open this draft. Check the file and passphrase.':'Check the answer format, reviewed file type and record limits.');
    }finally{if(current())busy=false;}
  });
  window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
  return {wipe};
}
