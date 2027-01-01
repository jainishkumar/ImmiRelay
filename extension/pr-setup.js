// Applicant-only PNP start/profile adapter. Serialized into the explicitly activated
// site by chrome.scripting. No external prompts, storage, network APIs or submission.
function prSetupStep(req){
  'use strict';
  const fail=(error,retryable=false)=>({error,retryable}), origin='https://prson-srpel.apps.cic.gc.ca';
  const here=location.href, prev=globalThis.__relaySetup;
  delete globalThis.__relaySetup;
  const clean=s=>String(s??'').replace(/\s+/g,' ').trim();
  const norm=s=>clean(s).toLowerCase().replace(/^\s*\*\s*/,'').replace(/(?:\s*(?:[:*]|\(required\)|\(mandatory\)))+\s*$/ig,'').trim();
  const visible=e=>!!e?.isConnected&&e.getClientRects().length>0&&e.checkVisibility({opacityProperty:true,visibilityProperty:true})&&!e.closest('[hidden],[inert],[aria-hidden=true]');
  const all=(s,r=document)=>[...r.querySelectorAll(s)].filter(visible);
  const text=e=>clean(e?.innerText);
  const enabled=e=>visible(e)&&!e.matches(':disabled,[readonly],[aria-readonly=true]')&&!e.closest('[aria-disabled=true]');
  const stop=(s,retryable=false)=>{const e=Error(s);e.retryable=retryable;throw e;};
  const exactly=(xs,what)=>{if(xs.length!==1)stop('Profile/setup control: '+what+' — '+(xs.length?'multiple ('+xs.length+') matching controls':'not yet found')+'. No ambiguous field was changed.',true);return xs[0];};
  const buttons=(s,r)=>all('button',r).filter(b=>norm(text(b))===norm(s));
  const select=(xs,what)=>exactly(xs.filter(e=>e.tagName==='SELECT'),what);
  // Resolve explicit accessible associations, not unstable generated IDs.
  // Separate visible captions from instructional text and required markers.
  // Multiple genuine meanings remain ambiguous; no generic select fallback.
  const caption=e=>norm(e?.innerText?.trim().split('\n')[0]);
  const label=e=>{
    const labs=[...new Set([...(e.labels||[])].filter(visible).map(caption).filter(Boolean))];
    const aria=norm(e.getAttribute('aria-label'));
    const labelledBy=(e.getAttribute('aria-labelledby')||'').split(/\s+/).filter(Boolean).map(id=>document.getElementById(id)).filter(visible).map(caption).filter(Boolean);
    const names=[...new Set([...labs,aria,...labelledBy].filter(Boolean))];
    // A fieldset with a single actual control may provide the field caption.
    // Never use a broad container or proximity to select an arbitrary control.
    if(!names.length){const f=e.closest('fieldset,[role=group]');
      if(f&&inputs(f).length===1){const legends=all(':scope > legend',f);if(legends.length===1)return caption(legends[0]);}}
    return names.length===1?names[0]:'';
  };
  const inputs=(r)=>all('input:not([type=hidden]):not([type=submit]):not([type=button]),select,textarea',r);
  const matching=(r,labels,type,filter=()=>true)=>inputs(r).filter(e=>filter(e)&&labels.map(norm).includes(label(e))&&(!type||e.type===type));
  const control=(r,labels,type)=>exactly(matching(r,labels,type),labels[0]);
  const empty=e=>!clean(e.value)||/^[_/\s-]+$/.test(e.value)||e.tagName==='SELECT'&&(/^select(?:\s|$)/i.test(e.selectedOptions[0]?.text||'')||e.selectedIndex<0);
  const option=(e,want,aliases=[])=>{
    const opts=[...e.options].filter(o=>[want,...aliases].includes(clean(o.text))&&!o.disabled&&o.value);
    if(opts.length!==1||[...e.options].filter(o=>o.value===opts[0].value).length!==1)stop('The expected choice is unavailable or ambiguous. Review the dropdown.');
    return opts[0].value;
  };
  const title=req.title, roster=req.roster;
  if(location.origin!==origin||location.search||location.hash||window!==top||document.visibilityState!=='visible'||
      !Array.isArray(roster)||!roster.length||!req.confirmed||!/^PR-[A-Za-z0-9 -]{3,70}$/.test(title||''))
    return fail('Open the authorized English applicant portal and confirm a unique non-personal PR- title.');
  const mains=all('main,[role=main]');
  if(location.pathname.startsWith('/en/rep/')||document.querySelector('input[type=password]'))
    return fail('Applicant portal only. Open your own authorized applicant session.');
  if(mains.length!==1||!all('a').some(a=>norm(text(a))==='my applications')){
    if(/^\/en\/application\/(?:start|dashboard|(?:profile|case)\/\d+)$/.test(location.pathname))
      return fail('The applicant portal header is still loading. Wait for the current screen.');
    return fail('Applicant portal only. Open your own authorized applicant session.');
  }
  const main=mains[0], heading=norm(text(all('h1',main)[0])), path=location.pathname;
  const rosterKeys=new Set(roster.map(p=>clean(p.given+' '+p.surname).toLowerCase()+'|'+p.dob));
  if(rosterKeys.size!==roster.length||roster[0].role!=='Principal applicant'||
      roster.some(p=>!p.surname||!/^\d{4}-\d{2}-\d{2}$/.test(p.dob||'')||Number.isNaN(Date.parse(p.dob))||p.dob!==new Date(p.dob).toISOString().slice(0,10)))
    return fail('Verify unique household identities and birth dates before starting.');
  let stage='',draft='',action=null;
  const labels={correspondence:['Preferred language of correspondence','Language of correspondence'],surname:['Family name(s)','Family name','Surname'],given:['Given name(s)','Given names','Given name'],dob:['Date of birth (YYYY/MM/DD)','Date of birth','Birth date'],
    unit:['Apt./Unit','Apartment/unit','Apartment or unit number'],streetNo:['Street no.','Street number'],street:['Street Name','Name of street'],city:['City/Town','City or town'],country:['Country'],region:['Province/State','Province or state'],postal:['Postal Code','Postal code'],box:['P.O. Box','Post office box'],district:['District']};
  const toSlash=v=>v.replaceAll('-','/');
  const provinces={Alberta:'AB','British Columbia':'BC',Manitoba:'MB','New Brunswick':'NB','Newfoundland and Labrador':'NL','Nova Scotia':'NS','Northwest Territories':'NT',Nunavut:'NU',Ontario:'ON','Prince Edward Island':'PE',Quebec:'QC',Saskatchewan:'SK',Yukon:'YT'};
  const set=(e,want,what,aliases=[])=>{
    if(action)return;
    if(!want){if(e.required&&!empty(e)||!empty(e))stop('An unexpected existing value needs review.');if(e.required)stop('A required intake answer is missing: '+what+'.');return;}
    const v=e.tagName==='SELECT'?option(e,want,aliases):want;
    if(e.value===v)return;
    if(!empty(e))stop('An existing '+what+' differs from the reviewed case. It was not overwritten.');
    if(!enabled(e)||e.maxLength>=0&&v.length>e.maxLength)stop('The '+what+' control is unavailable or incompatible.');
    action={kind:'set',e,v,what};
  };
  const chooseRadio=(r,yes,no,want,what)=>{
    if(action)return;
    if(!['Yes','No'].includes(want))stop('Confirm '+what+' in the intake.');
    const a=exactly(inputs(r).filter(x=>x.type==='radio'&&norm(label(x))==='yes'&&yes(x)),what+' Yes');
    const b=exactly(inputs(r).filter(x=>x.type==='radio'&&norm(label(x))==='no'&&no(x)),what+' No');
    if(a.name!==b.name||!a.name)stop('Ambiguous radio group.');
    if((want==='Yes'?a:b).checked)return;
    if(a.checked||b.checked)stop('Existing '+what+' choice differs. Review it manually.');
    const e=want==='Yes'?a:b;if(!enabled(e))stop('The '+what+' control is unavailable.');
    action={kind:'radio',e,what};
  };
  const click=(e,what)=>{if(!enabled(e))stop('The '+what+' button is unavailable. Review the current page.');action={kind:'click',e,what};};
  const modal=all('dialog[open],[role=alertdialog],[aria-modal=true]');
  try{
    if(path==='/en/application/dashboard'){
      stage='dashboard';
      if(modal.length)stop('Close the portal dialog before creating an application.');
      if(req.draft)stop('This run already created a draft. Do not create another; reopen the existing draft.');
      if(all('a',main).some(a=>norm(text(a))===norm('View '+title)))stop('That application title already exists. Open it instead of creating a duplicate.');
      click(exactly(buttons('Create new application',main),'Create new application button'),'open creation');
    }else if(path==='/en/application/start'&&heading==='create a new application'){
      stage='creation';
      if(modal.length||req.draft)stop('Creation is not available in this run.');
      const steps=[['Permanent Residence, including Refugee Resettlement','program type'],['Economic','immigration program'],['Provincial Nominee Program (PNP)','PNP category']];
      for(const [want,what] of steps){
        if(action)break;
        const e=select(inputs(main).filter(e=>e.tagName==='SELECT'&&[...e.options].some(o=>clean(o.text)===want)),what+' selector');
        set(e,want,what);
      }
      if(!action)set(control(main,['Custom application title:','Custom application title'],'text'),title,'application title');
      if(!action){
        if(!req.allowCreate)stop('Confirm creation of one real unsubmitted IRCC draft.');
        click(exactly(buttons('Continue',main),'Continue button on the creation page'),'create PNP draft');
      }
    }else if(/^\/en\/application\/profile\/\d+$/.test(path)&&heading==='your profile'){
      stage='profile';draft=path.split('/').at(-1);
      if(req.draft&&req.draft!==draft)stop('The draft changed. Stop and check the application.');
      if(!req.draft)stop('The newly created draft has not yet been bound to this run.');
      if(modal.length){
        const m=exactly(modal,'dialog');
        if(!/your application was successfully started\.?/i.test(text(m)))stop('Unexpected dialog. Review it yourself.');
        const close=exactly(all('button',m).filter(b=>norm(b.getAttribute('aria-label')||text(b))==='close'),'success dialog close');
        click(close,'close creation confirmation');
      }else{
        const p=roster[0],d=p.profile||{};
        const editors=all('fieldset,[role=group]',main).filter(e=>all(':scope > legend,:scope > h2,:scope > h3,:scope > span',e).some(h=>norm(text(h))==='add spouse or dependent information'));
        if(editors.length>1)stop('More than one dependant editor is active.');
        const editor=editors[0];
        const isEditor=e=>editor?.contains(e);
        const principal=(ls,t)=>exactly(matching(main,ls,t,e=>!isEditor(e)),ls[0]);
        const saved=all('section',main).map(e=>{
          const pairs={};for(const h of all(':scope > h5',e)){const next=h.nextElementSibling;if(next?.tagName==='P')pairs[norm(text(h))]=text(next);}
          return pairs;
        }).filter(p=>p.name&&p['date of birth']&&p.relationship&&p.accompanying);
        const expected=roster.slice(1);
        const savedMatches=saved.map(x=>expected.filter(p=>clean(p.given+' '+p.surname).toLowerCase()===x.name.toLowerCase()&&toSlash(p.dob)===x['date of birth']&&p.relation===x.relationship&&p.accompanying===x.accompanying));
        if(savedMatches.some(x=>x.length!==1)||new Set(savedMatches.flatMap(x=>x.map(p=>p.role))).size!==saved.length)
          stop('Saved dependant information differs from the reviewed household. Review it manually.');
        const missing=expected.filter(p=>!savedMatches.some(xs=>xs[0]===p));
        if(editor){
          if(!missing.length)stop('An unexpected dependant editor is open. Close it manually.');
          const q=missing[0];
          chooseRadio(editor,()=>true,()=>true,q.accompanying,'dependant accompaniment');
          if(!action)set(control(editor,['Relationship to principal applicant'],'select-one'),q.relation,'dependant relationship');
          if(!action)set(control(editor,labels.surname,'text'),q.surname,'dependant surname');
          if(!action)set(control(editor,labels.given,'text'),q.given||'','dependant given names');
          if(!action){
            const dates=inputs(editor).filter(e=>e.type==='text'&&(labels.dob.map(norm).includes(label(e))||e.placeholder==='YYYY/MM/DD'));
            set(exactly(dates,'date of birth within the dependant editor'),toSlash(q.dob),'dependant birth date');
          }
          if(!action){
            if(!req.allowSave)stop('Approve saving dependant details before continuing.');
            click(exactly(buttons('Save details',editor),'Save details'),'save dependant');
          }
        }else{
          // No assumption about separate residential addresses. That branch deliberately pauses.
          if(d.res_same!=='Yes')stop('Confirm the separate residential address manually before automated profile saving.');
          const fields=[['correspondence',d.correspondence_lang],['surname',p.surname],['given',p.given],['dob',toSlash(p.dob)],['box',d.mail_box],['unit',d.mail_unit],['streetNo',d.mail_no],['street',d.mail_street],['city',d.mail_city],['country',d.mail_country],['region',d.mail_region],['postal',d.mail_postal],['district',d.mail_district]];
          for(const [k,v] of fields){
            if(action)break;
            const e=principal(labels[k],['correspondence','country','region'].includes(k)?'select-one':'text');
            if(k==='region'&&e.disabled)stop('Wait for the province/state choices to load.',true);
            const alias=k==='region'&&d.mail_country==='Canada'?(provinces[v]?[provinces[v]]:Object.entries(provinces).filter(([,code])=>code===v).map(([name])=>name)):[];
            set(e,v||'',k,alias);
          }
          if(!action)chooseRadio(main,e=>!isEditor(e),e=>!isEditor(e),d.res_same,'residential address');
          if(!action&&missing.length)click(exactly(buttons('Add dependant',main),'Add dependant'),'open dependant editor');
          if(!action){
            // No unknown required control may be blank before saving the profile.
            const unknown=inputs(main).filter(e=>enabled(e)&&e.required&&e.type!=='radio'&&empty(e));
            if(unknown.length)stop('A newly required profile field is blank. Review it before saving.');
            if(!req.allowSave)stop('Approve Save and continue for this unsubmitted draft.');
            click(exactly(buttons('Save and continue',main),'profile Save and continue'),'save profile');
          }
        }
      }
    }else if(/^\/en\/application\/case\/\d+$/.test(path)){
      stage='forms';draft=path.split('/').at(-1);
      if(req.draft!==draft)stop('The resulting case differs from the authorized draft. No form entry.');
      // Angular renders the URL, heading, metadata and form table in
      // separate passes. Read individual metadata values, not the whole
      // surrounding text line (which may include neighbouring Edit controls).
      // This is a read-only traversal of the visible DOM; never remove
      // elements, change the title, or accept a title from another draft.
      const chunks=[];
      function readMetadata(e){
        if(e.nodeType===Node.TEXT_NODE){chunks.push(e.textContent);return;}
        if(e.nodeType!==Node.ELEMENT_NODE||!visible(e)||e.matches('script,style,button,[role=button],input,select,textarea,svg,[role=img]')||
          e.matches('a')&&/^(?:edit(?: application)? title|edit|change|rename)$/i.test(text(e)))return;
        if(e.tagName==='BR'){chunks.push('\n');return;}
        const d=getComputedStyle(e).display,block=/^(?:block|flex|grid|table|list-item|flow-root)/.test(d);
        if(block)chunks.push('\n');
        for(const child of e.childNodes)readMetadata(child);
        if(block)chunks.push('\n');
      }
      readMetadata(main);
      const caption="(?:Custom application title|Application title|Application status|Category you[’']re applying under)";
      // Match individually labelled, inline or separate-block values. A
      // missing label/value must not accidentally consume the next caption.
      const tokenRE=new RegExp('(?:^|\\s)('+caption+')\\s*:', 'gi');
      const metadata=chunks.join('').split(/\n+/).map(clean).filter(Boolean)
        .map(line=>new RegExp('^'+caption+'$','i').test(line)?line+':':line)
        .join('\n').split(/Digital Forms for Provincial Nominee Program/i)[0];
      const matches=[...metadata.matchAll(tokenRE)];
      const values=label=>[...new Set(matches.flatMap((m,i)=>{
        if(!label.test(m[1]))return [];
        const segment=metadata.slice(m.index+m[0].length,matches[i+1]?.index??metadata.length);
        const value=segment.split(/\n+/).map(clean).find(Boolean)||'';
        if(!value||/^(?:loading(?:\.{1,3})?|please wait(?:\.{1,3})?|[-–—]+|n\/a|pending|undefined|null)$/i.test(value)||
          /^(?:Application forms|Application documents|Declaration|Fee payment|Digital Forms for Provincial Nominee Program)$/i.test(value))return [];
        return [value];
      }))];
      const canonicalTitle=v=>clean(v).normalize('NFC').toLowerCase().replace(/[\u2010\u2011\u2012\u2013\u2014]/g,'-');
      const titles=[...new Set(values(/^(?:Custom application title|Application title)$/i).map(canonicalTitle))],statuses=[...new Set(values(/^Application status$/i).map(v=>v.toLowerCase()))];
      if(titles.length>1||titles.length===1&&titles[0]!==canonicalTitle(title))
        return {error:'The resulting case title differs from the authorized title. No form entry.',metadataMismatch:true};
      if(statuses.length>1||statuses.length===1&&statuses[0]!=='initiated')
        stop('The resulting case status is not Initiated. No form entry.');
      if(titles.length!==1||statuses.length!==1||!text(main).includes('Digital Forms for Provincial Nominee Program (PNP)'))
        stop('The same application overview is still loading its title or status. Waiting for the verified case.',true);
      const expected=['0008','5406','5669','5562'];
      for(const n of expected){
        const rows=all('tr,[role=row]',main).filter(r=>new RegExp('^(?:\\*\\s*)?IMM\\s*'+n+'(?:\\s*\\(required\\))?$','i').test(text(r.querySelector('td,[role=cell]'))));
        if(rows.length!==1||all('button',rows[0]).filter(b=>new RegExp('^(?:Start|Edit|Continue) IMM\\s*'+n+'$','i').test(text(b))&&enabled(b)).length!==1)
          stop('The digital form table is still loading. Waiting for all four enabled form controls.',true);
      }
      return {stage,draft,done:true};
    }else if(/^\/en\/application\/(?:start|profile\/\d+)$/.test(path)){
      // URL can change before Angular replaces the preceding heading.
      // Wait read-only on these exact known routes, never broaden creation.
      stop('The applicant setup screen is still loading. Wait for the verified heading.',true);
    }else stop('This screen is outside the authorized applicant setup workflow.');
    if(!action)stop('No unique safe next action.');
    const fingerprint=()=>all('h1,h2,legend,label,input,select,textarea,button,a[href]',main).map(e=>JSON.stringify([e.tagName,e.type,e.id,e.name,e.getAttribute('for'),e.getAttribute('href'),e.getAttribute('aria-label'),e.required,e.disabled,e.checked,e.matches('input,select,textarea')?e.value:text(e),e.options?[...e.options].map(o=>[o.value,o.text,o.disabled]):null]));
    const nodes=all('h1,h2,legend,label,input,select,textarea,button,a[href]',main),fp=fingerprint();
    const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
    if(!req.token){
      const token=crypto.randomUUID();globalThis.__relaySetup={token,here,stage,what:action.what,node:action.e,nodes,fp,until:performance.now()+12000};
      return {stage,draft,action:action.what,token};
    }
    if(!prev||prev.token!==req.token||prev.here!==here||prev.stage!==stage||prev.what!==action.what||prev.node!==action.e||prev.until<performance.now()||
        !same(prev.nodes,nodes)||!same(prev.fp,fp)||!enabled(action.e))return fail('The portal changed since inspection. No action was taken.',true);
    const e=action.e;
    if(action.kind==='click'){e.click();return {stage,draft,acted:action.what};}
    if(action.kind==='radio'){e.click();if(!e.checked)return fail('The radio choice did not read back.');}
    else{
      const setter=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value')?.set;
      if(!setter)return fail('Unrecognized control. No write.');
      setter.call(e,action.v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));
      if(e.value!==action.v||!e.validity.valid)return fail('The new value did not read back. Review the portal.');
    }
    return {stage,draft,acted:action.what};
  }catch(e){return fail(e.message,!!e.retryable);}
}

// Driver uses the activeTab grant only and never retries a click. Creation is
// explicitly opted into once per in-memory run. No values/identifiers in reports.
async function drivePRSetup({record,title,pin,bind,live,note,save,setup,heal=()=>{}}){
  if(record.program!=='pnp'||record.demo||!save)throw Error('Review the PNP case and approve saving first.');
  const roster=[...record.adults,...record.children].map(p=>{
    const d=p.data, principal=p.role==='Principal applicant',spouse=p.role==='Spouse / partner';
    const relation=spouse?(record.marital==='Married'?'Spouse':record.marital==='Common-law'?'Common-Law Partner':''):d.relationship;
    return {role:p.role,given:d.given||'',surname:d.surname,dob:d.dob,relation:principal?'':relation,
      accompanying:principal?'':d.accompanying,profile:principal?Object.fromEntries(['correspondence_lang','mail_box','mail_unit','mail_no','mail_street','mail_city','mail_country','mail_region','mail_postal','mail_district','res_same'].map(k=>[k,d[k]||''])):undefined};
  });
  if(roster.slice(1).some(p=>!p.relation||!['Yes','No'].includes(p.accompanying)))throw Error('Verify the relationship and accompanying status of every dependant.');
  if(!setup||setup.title!==title)throw Error('Confirm one unique title for this run.');
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  async function active(){
    live();const [t]=await chrome.tabs.query({active:true,currentWindow:true});live();
    if(!t?.id||setup.tab&&setup.tab!==t.id||!t.url?.startsWith('https://prson-srpel.apps.cic.gc.ca/en/application/'))
      throw Error('Keep the same authorized English applicant tab active.');
    setup.tab=t.id;return t;
  }
  async function send(token,doc,createAuthorization=false){
    const t=await active();
    if(t.status==='loading')return {error:'Page still loading.',retryable:true,beforeAction:true};
    const [out]=await chrome.scripting.executeScript({target:{tabId:t.id,...(doc?{documentIds:[doc]}:{})},func:prSetupStep,
      args:[{title,roster,confirmed:true,draft:setup.draft||'',allowCreate:!setup.createClicked||createAuthorization,allowSave:save,token}]});
    live();if(!out?.documentId||!out.result)throw Error('The document changed. Check the page manually.');
    return {...out.result,doc:out.documentId};
  }
  let last='',same=0,stale=0,hubWaits=0,hubWaited=false,hubIssue=false;
  for(let i=0;i<180;i++){
    const tab=await active();
    // Creation must transition directly from the one clicked setup page into its new profile.
    if(setup.createClicked&&!setup.draft){
      const m=new URL(tab.url).pathname.match(/^\/en\/application\/profile\/(\d+)$/);
      if(m){setup.draft=m[1];pin={id:tab.id,role:'applicant',draft:m[1]};bind(pin);}
      else {if(++same>100)throw Error('Creation did not reach a new profile. Check the dashboard; do not create another draft.');await wait(350);continue;}
    }
    const pinnedHub=!!setup.draft&&new URL(tab.url).pathname==='/en/application/case/'+setup.draft;
    let scanned;
    try{scanned=await send();}
    catch(e){
      if(!/frame.*(?:removed|detached)|no document|document changed/i.test(e.message))throw e;
      if(pinnedHub){if(++hubWaits>80)throw Error('The same case overview has not loaded after 40 seconds. Resume this draft; do not recreate it.');hubWaited=true;await wait(500);continue;}
      if(same++>=30)throw e;await wait(400);continue; // Read-only observation can be retried.
    }
    if(scanned.done){if(!pinnedHub||!pin||pin.draft!==setup.draft)throw Error('The verified overview does not match the authorized draft.');if(hubIssue){heal('setup-hub|'+setup.draft);note('Self-healing · verified the case title and all four form controls after a transient metadata mismatch.');}else if(hubWaited)note('Portal · verified the loaded case title, Initiated status and all four form controls.');return pin;}
    if(scanned.error){
      if(pinnedHub&&(scanned.retryable||scanned.metadataMismatch||/loading/i.test(scanned.error))){if(++hubWaits>80)throw Error(scanned.metadataMismatch?'The case title still differs after rechecking the same draft for 40 seconds. Verify the application title; do not create another draft. No form entry.':'The same case overview has not loaded after 40 seconds. Resume this draft; do not recreate it.');if(!hubWaited)note('Rechecking the same application overview until its title, status and all four forms are verified…');hubWaited=true;hubIssue ||= scanned.metadataMismatch===true;await wait(500);continue;}
      if((scanned.retryable||/loading|Wait for the province|selector|unavailable/i.test(scanned.error))&&same++<30){if(same===1)note('Portal · waiting for the profile controls to stabilize and re-matching their labels.');await wait(400);continue;}
      throw Error(scanned.error);
    }
    if(scanned.action===last){if(++same>24)throw Error('The previous action did not advance. Check the draft; the last click was not repeated.');await wait(350);continue;}
    same=0;
    // Never retry the mutation if it succeeded or if a browser interruption left the outcome uncertain.
    note('Setup · '+scanned.action+'…');
    const creating=scanned.action==='create PNP draft';
    if(creating)setup.createClicked=true; // A lost response is still an attempted creation.
    let result;
    last=scanned.action;
    try{result=await send(scanned.token,scanned.doc,creating);}
    catch(e){
      if(!/frame.*(?:removed|detached)|no document|document changed|page still loading/i.test(e.message))throw e;
      note('Portal · waiting for the portal transition after the last action. No click is repeated.');
      await wait(500);continue;
    }
    if(result.error){
      // This explicit response can only arise BEFORE mutation for a stale
      // inspection token. Re-inspect; no confirmed or uncertain click repeats.
      if(result.retryable&&(result.beforeAction||result.error==='The portal changed since inspection. No action was taken.')&&stale++<12){
        if(creating)setup.createClicked=false; // explicit pre-write rejection
        last='';note('Portal · profile changed during inspection; matching again without repeating a click.');await wait(400);continue;
      }
      throw Error(result.error);
    }
    stale=0;
    if(result.acted!==scanned.action)throw Error('Setup action was not confirmed.');
    last=scanned.action;
    await wait(300);
  }
  throw Error('Setup run limit reached. Review the draft and resume.');
}
