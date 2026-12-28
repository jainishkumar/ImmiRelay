// Injected into the active draft only, in Chrome's isolated world. The discovery
// pass returns field IDs and fixed choices, only vocabulary-filtered captions for local ranking, never field values.
function prStep(req) {
  'use strict';
  const fail=error=>({error});
  const here=location.href, previous=globalThis.__relayStep;
  delete globalThis.__relayStep;
  const host='https://prson-srpel.apps.cic.gc.ca';
  function route(href){
    const u=new URL(href);
    if(u.origin!==host||u.username||u.password||u.hash||
      !/^\/en\/(?:rep\/)?applications?\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\/?$/i.test(u.pathname))return;
    // Live 5406/5669 person pages use precisely these opaque identifiers.
    if(u.search){
      const params=[...u.searchParams];
      if(!/^page[1-9]\d?$/i.test(u.searchParams.get('pageId')||''))return;
      // The observed IMM 5562 travel pages have pageId only. Roster pages
      // for IMM 5406/5669 must retain all three opaque identifiers.
      if(/^\/en\/(?:rep\/)?application\/case\/\d+\/imm5562$/i.test(u.pathname)){
        if(params.length!==1||params[0][0]!=='pageId')return;
      }else{
        if(!/^\/en\/(?:rep\/)?application\/case\/\d+\/imm(?:5406|5669)$/i.test(u.pathname)||
          params.length!==3||new Set(params.map(([k])=>k)).size!==3||
          !/^\d{1,20}$/.test(u.searchParams.get('documentId')||'')||
          !/^[a-f0-9]{24}$/i.test(u.searchParams.get('formId')||''))return;
      }
    }
    const path=u.pathname.replace(/^\/en\/(?:rep\/)?applications?\//,'').replace(/\/$/,'');
    if(/(?:^|[-_/])(?:new|start|dashboard|login|logout|register|invite|create|withdraw|delete|review|attest|payment|pay|checkout|fee|sign|signature|declaration|submit|submission|submitted|consent|upload|documents|transmit|finalize|confirmation|complete|client)(?:$|[-_/])/i.test(path))return;
    const parts=path.split('/');
    // The live applicant dashboard links to /en/application/case/<draft-id>.
    // Keep the same draft ID and protected-route restrictions after recognizing the prefix.
    if(/^(?:case|profile|details|forms|imm-?(?:0008|5669|5406|5562))$/i.test(parts[0]))parts.shift();
    const id=parts.shift();
    if(!id||!(/^\d+$/.test(id)||/^[\da-f]{8}-[\da-f-]{20,48}$/i.test(id)||/^[a-z\d_-]{8,96}$/i.test(id)&&/\d/.test(id))||
       !parts.every(s=>/^(?:\d+|profile|details|overview|forms?|application|edit|section-?\d+|part-?\d+|page-?\d+|(?:imm-?)?(?:0008|5669|5406|5562)|family|personal|history|education|addresses|travel|contact|identity|dependants|dependents|spouse|principal|passport|applicant|mailing|background|personal-history|address-history|personal-details|additional-family-information|travel-history|national-identity-document|education-history|organizations|siblings|children|parents|details-of-family-members|dependant-?\d+|dependent-?\d+)$/i.test(s)))return;
    return (u.pathname.startsWith('/en/rep/')?'rep/':'')+id;
  }
  const draft=route(here);
  const visible=e=>e?.isConnected&&e.getClientRects().length&&e.checkVisibility({opacityProperty:true,visibilityProperty:true})&&
    !e.closest('[hidden],[inert],[aria-hidden=true]');
  const all=(s,b=document)=>[...b.querySelectorAll(s)].filter(visible);
  const norm=s=>String(s||'').trim().replace(/\s+/g,' ').replace(/\s*(?:\*|\(required\))$/i,'').trim();
  const title=e=>norm(e?.innerText);
  const unlocked=e=>!e.matches(':disabled,[readonly],[aria-readonly=true]')&&!e.closest('[aria-disabled=true]');
  const controls='input:not([type=hidden]):not([type=submit]):not([type=button]),select,textarea,[contenteditable=true],[role=combobox]:not(select):not(input)';
  const head='h1,h2,h3,h4,legend,[role=heading]';
  const safe=()=>!!draft&&window===top&&location.href===here&&document.visibilityState==='visible'&&
    !document.querySelector('input[type=password]')&&!all('dialog[open],[aria-modal=true],[role=alertdialog],iframe').length;
  if(!safe())return fail('Open one supported English PR draft in the foreground. Close any dialogs.');
  if(req.draft&&req.draft!==draft)return fail('The draft changed. Stop and check the application.');
  const roleOf=()=>{
    const b=document.body.innerText;
    const a=/\bmy applications\b/i.test(b);
    const r=/\byour applications dashboard\b|\brepresentative (?:PR |permanent residence )?portal\b|\breturn to (?:your )?clients\b/i.test(b)||location.pathname.startsWith('/en/rep/');
    return a===r?'':a?'applicant':'representative';
  };
  const role=roleOf();
  // A transient empty header is common during Angular navigation. Observe
  // again, but never infer the account role from a previously stored role.
  if(!role)return fail('The portal role is still loading or unclear. Wait for the current header.');
  if(req.role&&role!==req.role)return fail('The portal role changed. Stop and check the account.');
  const mains=all('main,[role=main]');
  if(mains.length>1)return fail('Multiple application areas. Choose one form.');
  const area=mains[0]||document.body;
  const headings=all(head,area);
  const hubText=norm(area.innerText).toLowerCase();
  const hubShell= /^\/en\/(?:rep\/)?application\/case\/\d+$/i.test(location.pathname)&&
    headings.some(h=>title(h).toLowerCase()==='digital forms for provincial nominee program (pnp)')&&
    hubText.includes('application status: initiated')&&hubText.includes('provincial nominee program (pnp)');
  const liveHub=hubShell&&all('tr,[role=row]',area).some(r=>/^(?:\*\s*)?imm\s*\d{4}(?:\s*\(required\))?$/i.test(title(r.querySelector('td,[role=cell]')))&&
    all('button',r).some(b=>/^(?:start|edit|continue) imm\s*\d{4}$/i.test(title(b))));
  if(hubShell&&!liveHub)return fail('Digital form links are still loading. Wait for the authorized form table.');

  const critical=()=>!liveHub&&(all(head,area).some(h=>/\b(?:attestation|declarations?|declare|certif(?:y|ication)|signature|sign|consent|authorize|submission|submit|submitted|payment|pay|confirmation|upload|review and|review your|withdraw|invitation|express entry|sponsorship)\b/i.test(title(h).replace(/Non[- ]Express Entry/ig,'').replace(/Schedule A\s*[:–-]?\s*\(?Background\s*\/\s*Declaration\)?/ig,'')))||
    all('label',area).some(h=>/\b(?:attest|i declare|i agree|signature|i consent|certify|authorize|sign here)\b/i.test(title(h))));
  if(critical())return fail('Protected step. Review this page yourself. No further action taken.');
  const validation=()=>all('[aria-invalid=true],[role=alert],.invalid-feedback,.error-message',area)
    .some(e=>e.getAttribute('aria-invalid')==='true'||!!title(e));
  if(validation())return fail('The portal displays a warning. Check it before continuing.');
  const ids=s=>(s.match(/\bIMM\s*[- ]?\d{4}\b/ig)||[]).map(t=>'IMM '+t.slice(-4));
  const forms=['IMM 0008','IMM 5406','IMM 5669','IMM 5562'];
  const formHeads=headings.filter(e=>ids(title(e)).length);
  const formIds=formHeads.flatMap(e=>ids(title(e)));
  const profile=!formIds.length&&headings.some(e=>/^your profile$/i.test(title(e)))&&/\bprincipal applicant\b/i.test(area.innerText);
  const hub=liveHub||headings.some(h=>h.matches('h1,h2')&&/^(?:application (?:details|forms|summary)|your application|permanent residence application|online forms|digital forms|non[- ]express entry pnp)$/i.test(title(h)))&&!all(controls,area).length;
  const urlForm=location.pathname.match(/\/(?:imm-?)?(0008|5406|5669|5562)(?:\/|$)/i);
  const formHeading=title(headings.find(h=>h.matches('h1')));
  const observed={'IMM 0008':/^generic application form for canada \(imm 0008\)$/i,'IMM 5406':/^additional family information$/i,
    'IMM 5669':/^schedule a \(background\/declaration\)$/i,'IMM 5562':/^supplementary information [-–] your travels$/i};
  const routeForm=urlForm?'IMM '+urlForm[1]:'';
  const verifiedForm=routeForm&&observed[routeForm]?.test(formHeading);
  const form=hub?'Application forms':profile?'Your profile':verifiedForm?routeForm:formIds.length===1&&forms.includes(formIds[0])?formIds[0]:null;
  if(!form){
    if(routeForm&&!formHeading)return fail('The digital form heading is still loading. Wait for the current section.');
    return fail('No single supported IMM form or application overview. Open the relevant form.');
  }
  // The live family/background overview shows one row per required person.
  // Resolve the exact visible full name + date of birth against the reviewed
  // case locally. Never select by row order or name alone.
  const rosterShell=!!verifiedForm&&['IMM 5406','IMM 5669'].includes(form)&&!location.search&&
    /^\/en\/(?:rep\/)?application\/case\/\d+\/imm(?:5406|5669)$/i.test(location.pathname);
  const rosterButtons=new Map();
  let rosterPage=false;
  if(rosterShell){
    const tables=all('table',area).filter(t=>JSON.stringify(all('th',t).map(title))===JSON.stringify(['Full name','Date of birth','Actions']));
    if(tables.length!==1)return fail('Household form roster is still loading. Wait for the person table.');
    const rows=all('tr',tables[0]).filter(r=>r.querySelector('td'));
    if(!rows.length)return fail('Household form roster is still loading. Wait for the person table.');
    if(!Array.isArray(req.roster)||!req.roster.length)return fail('Review the case household before opening a person form.');
    const roles=new Set();
    for(const r of rows){
      const cells=all(':scope > td',r),bs=all('button',r);
      if(cells.length!==3||bs.length!==1)return fail('A household row has an unknown structure. Review it manually.');
      const name=title(cells[0]),birth=title(cells[1]).replaceAll('/','-'),b=bs[0];
      const match=req.roster.filter(p=>norm(p.given+' '+p.surname).toLowerCase()===name.toLowerCase()&&p.dob===birth);
      if(match.length!==1||roles.has(match[0].role)||!['Principal applicant','Spouse / partner'].includes(match[0].role)&&!/^Dependent [1-9]\d?$/.test(match[0].role)||
         title(b).toLowerCase()!==norm('Edit '+name).toLowerCase()||b.form||!unlocked(b))
        return fail('A roster name, birth date or edit control differs from the reviewed household. No person was selected.');
      roles.add(match[0].role);rosterButtons.set(b,match[0].role);
    }
    rosterPage=true;
  }
  const appDetails=!!verifiedForm&&form==='IMM 0008'&&/^\/en\/(?:rep\/)?application\/case\/\d+\/imm0008\/page2$/i.test(location.pathname)&&
    headings.some(h=>h.matches('h2')&&title(h)==='Application details');
  const intro=!!verifiedForm&&!all(controls,area).length&&headings.some(h=>/^before you get started$/i.test(title(h)))&&
    all('a,button',area).filter(e=>/^continue$/i.test(title(e))).length===1;
  if(!hub&&urlForm&&form!=='IMM '+urlForm[1])return fail('The heading and route indicate different forms.');
  const who=s=>{
    s=s.replace(/^(?:section|part) [a-z0-9]+\s*[-–:.]\s*/i,'').replace(/^the /i,'');
    if(/^principal applicant$/i.test(s))return 'Principal applicant';
    if(/^spouse (?:\/ partner|or common-law partner)$|^spouse\/common-law partner$/i.test(s))return 'Spouse / partner';
    const n=s.match(/^depend[ea]nt\s*#?\s*([1-9]\d?)$/i);
    return n?'Dependent '+n[1]:'';
  };
  const groups='fieldset,section,[role=group]';
  const groupTitle=e=>all(':scope > legend,:scope > h2,:scope > h3,:scope > h4,:scope > [role=heading]',e);
  const candidates=headings.filter(h=>who(title(h)));
  const fields=[],nodes=[],blocked=[],skipped=[],radioPairs=new Map();
  let regionWaiting=false;
  const waitTrigger=appDetails?'intended_province':'mail_country',waitDependent=appDetails?'intended_city':'mail_region';
  const applicationDetails={correspondence_lang:'Correspondence',interview_lang:'Interview',interpreter_requested:'Interpreter requested',intended_province:'Province/Territory',intended_city:'City/Town'};
  const single={
    surname:'Family name(s)|Family name|Surname|Last name',given:'Given name(s)|Given names|First and middle names',
    dob:'Date of birth|Date of birth (YYYY/MM/DD)|Date of birth (YYYY-MM-DD)|Birth date',
    uci:'UCI|Unique client identifier (UCI)',gender:'Sex|Gender',height:'Height (cm)',eyes:'Eye colour',
    native_name:'Full name in your native language|Full name in native script',citizenship:'Country of citizenship',
    national_id_number:'National identity document number',national_id_country:'National identity document issuing country',
    marital:'Current marital status',occupation:'Current occupation',intended_occupation:'Intended occupation in Canada',
    mother_tongue:'Mother tongue|Native language',passport:'Passport/travel document number|Passport number',
    passport_country:'Passport issuing country',passport_issue:'Passport issue date',passport_expiry:'Passport expiry date',
    email:'Email address|E-mail address',phone:'Telephone number',correspondence_lang:'Preferred language of correspondence'
  };
  const mail={mail_box:'P.O. Box',mail_unit:'Apt./Unit',mail_no:'Street no.',mail_street:'Street Name',mail_city:'City/Town',
     mail_country:'Country',mail_region:'Province/State',mail_postal:'Postal Code',mail_district:'District'};
  const years={primary_years:'Elementary/primary school',secondary_years:'Secondary/high school',college_years:'University/college',other_years:'Trade school or other post-secondary school'};
  const match=(dict,label)=>Object.keys(dict).find(k=>dict[k].split('|').some(x=>x.toLowerCase()===label.toLowerCase()));
  // Match explicit ordinals, never the display order of two similar records.
  const rowConfig=form==='IMM 0008'?[
    ['status_history','Immigration status history|Status history',{from:'From',to:'To',status:'Status',details:'Details'}],
    ['other_residence','Previous country of residence|Other country of residence',{from:'From',to:'To',country:'Country or territory',status:'Status'}]
  ]:req.rules[form]||[];
  const vocab=new Set(req.vocabulary||[]);
  const generic=s=>s.length>=3&&s.length<=90&&/^[a-z ().,'?\\/-]+$/i.test(s)&&
    s.toLowerCase().split(/[^a-z]+/).every(w=>!w||vocab.has(w));
  const direct={
    'IMM 0008':{national_id:'Do you have a national identity document?|Do you have a national identity card?'},
    'IMM 5406':{siblings_answer:'Do you have any brothers or sisters?|Do you have siblings?',children_answer:'Do you have any children?'},
    'IMM 5562':{travel_answer:'Have you travelled outside your country of origin or residence in the last 10 years?'}
  };
  const simpleQuestion=label=>match(direct[form]||{},label);
  const explicitRows={
    'IMM 0008':{other_residence:'Add country of residence',status_history:'Add status period'},
    'IMM 5406':{parents:'Add parent|Add another parent',siblings:'Add sibling|Add another sibling|Add brother or sister',children:'Add child|Add another child'},
    'IMM 5669':{education:'Add institution|Add another institution|Add education history',personal:'Add activity|Add another activity|Add personal history|Add another personal history entry',addresses:'Add address|Add another address|Add residential address',org:'Add organization',mil:'Add military service',gov:'Add government position'},
    'IMM 5562':{travel:'Add trip|Add another trip|Add travel|Add travel history|Add a trip|Add travel entry'}
  };
  function ownerOf(el){
    const roles=[];
    for(let node=el.parentElement;node&&node!==area;node=node.parentElement){
      if(!node.matches(groups))continue;
      const hs=groupTitle(node);
      if(hs.length>1)return '';
      const name=who(title(hs[0]));
      if(name)roles.push(name);
    }
    return roles.length===1?roles[0]:'';
  }
  const rowOf=t=>{
    for(const [table,names,cols] of rowConfig)for(const name of names.split('|')){
      if(!t.toLowerCase().startsWith(name.toLowerCase()))continue;
      const n=t.slice(name.length).match(/^\s+(?:[-–—:]\s*)?(?:entry\s+|#|\()?\s*([1-9]\d{0,2})\)?$/i);
      if(n)return {table,index:Number(n[1])-1,cols};
    }
  };
  const layout=()=>all((profile?'fieldset > span,':'')+head+',label,'+controls+',a[href],button',area);
  const fingerprint=nodes=>nodes.map(e=>JSON.stringify([e.tagName,e.type,e.id,e.getAttribute('for'),e.getAttribute('href'),
    e.getAttribute('aria-label'),e.placeholder,e.name,e.required,unlocked(e),e.matches(controls)?'':title(e),
    e.options?[...e.options].map(o=>[o.value,o.text,o.disabled]):null]));
  const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
  const pageControls=hub||intro||rosterPage?[]:all(controls,area);
  // A real portal dependant editor can repeat the principal applicant DOB ID.
  // Never resolve duplicate HTML IDs by document order or the first matching node.
  const controlIds=new Map();
  for(const el of pageControls)if(el.id)controlIds.set(el.id,(controlIds.get(el.id)||0)+1);
  if([...controlIds.values()].some(n=>n>1))
    return fail('Duplicate visible control identifiers. Close the dependant editor or review this page manually.');
  function controlLabel(el){
    const aria=norm(el.getAttribute('aria-label'));
    const labels=[...new Set([...(el.labels||[])].filter(visible).map(title).filter(Boolean))];
    // Multiple identical visible labels (observed on live DOB) are equivalent;
    // competing labels or ARIA disagreements are not.
    if(labels.length>1||aria&&labels.length&&labels[0]!==aria)return '';
    return labels[0]||(!el.labels?.length?aria:'');
  }
  for(const el of pageControls){
    if(el.type==='radio'){
      const box=el.closest('fieldset');
      if(radioPairs.has(box))continue;
      const pair=box?all(controls,box):[];
      const titles=box?all(':scope > span,:scope > legend',box):[];
      const textOf=r=>r.labels?.length===1&&visible(r.labels[0])?title(r.labels[0]):'';
      const question=title(titles[0]);
      const key=profile&&question==='Residential address same as mailing address?'?'res_same':simpleQuestion(question);
      const person=profile?'Principal applicant':ownerOf(el);
      if(!key||!person||!box||pair.length!==2||!el.name||titles.length!==1||
         !pair.every(r=>r.type==='radio'&&r.name===el.name&&unlocked(r))||
         [...document.querySelectorAll('input[type=radio]')].filter(r=>r.name===el.name).length!==2||
         !['Yes','No'].every(t=>pair.some(r=>textOf(r)===t))||fields.some(f=>f.key===key&&f.person===person)){
        blocked.push('Unclear residential choice');continue;
      }
      const choices=Object.fromEntries(pair.map(r=>[textOf(r),r]));
      radioPairs.set(box,choices);
      fields.push({person,key,format:'radio',required:true});
      nodes.push(el);continue;
    }
    const label=controlLabel(el);
    let names=[],row,mailing=false,ambiguous=false;
    for(let node=el.parentElement;node&&node!==area;node=node.parentElement){
      if(!node.matches(groups))continue;
      const hs=groupTitle(node);
      for(const h of hs){
        const t=title(h),w=who(t),r=rowOf(t);
        if(w)names.push(w);
        if(r){if(row)ambiguous=true;row=r;}
        if(/^mailing address$/i.test(t))mailing=true;
        if(!w&&!r&&/\b(?:spouse|partner|depend[ea]nt|applicant|parent|children|guardian|representative|sibling|mother|father|previous|employer|alias|alternate|sponsor|relative|brother|sister)\b/i.test(t))ambiguous=true;
        if(hs.length>1&&(w||r))ambiguous=true;
      }
    }
    if((profile||appDetails)&&!names.length&&!candidates.length)names=['Principal applicant'];
    if(names.length!==1||ambiguous||!label||!['select-one','text','textarea','date','month','email','tel','number'].includes(el.type)||
        (profile&&names[0]!=='Principal applicant')||(mailing&&names[0]!=='Principal applicant')){
      blocked.push('Unrecognized person, row or control');continue;
    }
    const person=names[0];
    let key,sourceForm='',extra={};
    if(row){
      const col=match(row.cols,label);
      if(col)key=row.table+'.'+row.index+'.'+col;
    }else if(appDetails)key=match(applicationDetails,label);
    else if(form==='IMM 0008'||profile)key=match(mailing?mail:single,label);
    else if(form==='IMM 5669'&&headings.some(h=>/years of (?:formal )?education/i.test(title(h))))key=match(years,label);
    if(!row&&!key&&!mailing&&el.type==='select-one')key=simpleQuestion(label);
    if(!row&&!key&&!mailing&&['IMM 5406','IMM 5669','IMM 5562'].includes(form)&&groupTitle(el.closest(groups)||area).some(h=>who(title(h))===person)){
      const identity=match(single,label);
      if(['given','surname','dob'].includes(identity)){key=identity;sourceForm='IMM 0008';}
    }
    if(!key&&!appDetails&&unlocked(el)&&generic(label)&&!el.closest('[contenteditable=true]')){
      const family=row?.table||(mailing?'mail':(profile||form==='IMM 0008')?'identity':'');
      if(req.limits?.[family]){
        extra={caption:label.toLowerCase(),family,prefix:row?row.table+'.'+row.index+'.':''};
        key='?'+fields.length;
      }
    }
    if((profile||appDetails)&&key===waitDependent&&el.type==='select-one'&&
       (!el.value||/^select(?: an option)?$/i.test(el.selectedOptions[0]?.text.trim()||''))&&
       (el.disabled||![...el.options].some(o=>!o.disabled&&!o.closest('optgroup')?.disabled&&o.value&&!/^select(?: an option)?$/i.test(o.text.trim())))&&!regionWaiting){
      regionWaiting=true;continue;
    }
    if(!key||!unlocked(el)&&!el.value){blocked.push('Unavailable or unfamiliar field');continue;}
    if(fields.some(f=>f.person===person&&f.key===key))return fail('Duplicate field for one person. Check this page manually.');
    const slash=/^YYYY\/MM(?:\/DD)?$/i.test(el.placeholder||'');
    fields.push({person,key,slash,...extra,sourceForm,ongoing:!!row&&key.endsWith('.to')&&/blank = present/i.test(label),format:el.type,required:el.required||el.getAttribute('aria-required')==='true'});
    nodes.push(el);
  }
  if(regionWaiting&&!fields.some(f=>f.key===waitTrigger))return fail('The parent choice for the dependent menu is unavailable.');
  if(!hub&&!intro&&!rosterPage&&!fields.length)return fail('This section has no safely matched controls. Complete it manually, then resume on the next page.');
  const actions=[];
  // On the observed IRCC digital form, Save and continue is a submit-type
  // HTML button. Admit only that exact control, in a route-verified digital
  // form, never a hub, declaration, or final application submit control.
  for(const e of all('a[href],button[type=button],button[type=submit],button:not([type])',area)){
    // Observed 2026-12-28: visible IRCC roster/hub edit/start buttons omit
    // the type attribute, so their DOM type defaults to submit. Permit only
    // exact supported form actions in a verified initiated hub row.
    const row=e.closest('tr,[role=row]'),liveFid=ids(title(e));
    const cell=title(row?.querySelector('td,[role=cell]'));
    const liveFormAction=liveHub&&e.tagName==='BUTTON'&&!!row&&visible(row)&&
      liveFid.length===1&&forms.includes(liveFid[0])&&ids(cell).length===1&&ids(cell)[0]===liveFid[0]&&
      /^(?:\*\s*)?IMM\s*\d{4}(?:\s*\(required\))?$/i.test(cell)&&
      /^(?:start|edit|continue) IMM\s*\d{4}$/i.test(title(e))&&
      /\b(?:in progress|not started|ready to submit)\b/i.test(title(row));
    if(e.type==='submit'&&!liveFormAction&&!rosterButtons.has(e)&&(!verifiedForm||hub||title(e)!=='Save and continue'))continue;
    if(!unlocked(e)||e.hasAttribute('download')||e.target&&e.target!=='_self'||e.hasAttribute('formaction')||e.hasAttribute('formtarget'))continue;
    const anchor=e.tagName==='A';
    if(anchor&&(route(e.href)!==draft||e.href===here))continue;
    let t=title(e);
    if(e.getAttribute('aria-label')&&norm(e.getAttribute('aria-label'))!==t)continue;
    let kind='',dest='',table='',owner='';
    if(rosterPage){
      if(rosterButtons.has(e))actions.push({kind:'person',dest:form,e,owner:rosterButtons.get(e),table:''});
      continue; // No roster completion/declaration/submit button is exposed.
    }
    if(hub){
      if(liveHub){
        // Do not treat the sidebar or PDF, declaration, payment or upload controls as form actions.
        if(liveFormAction&&ids(title(row)).every(x=>x===liveFid[0]))
          actions.push({kind:'form',dest:liveFid[0],e,owner:'',table:''});
        continue;
      }
      const named=t.match(/^((?:(?:open|edit|continue|view)\s+)?IMM\s*-?\s*\d{4})\s+[-–—·:]\s+(.+)$/i);
      if(named){
        owner=who(named[2]);
        if(!owner)continue;
        t=named[1];
      }
      const fid=ids(t);
      if(fid.length===1&&forms.includes(fid[0])&&/^(?:(?:open|edit|continue|start|view)\s+)?IMM\s*-?\s*\d{4}$/i.test(t))dest=fid[0];
      if(/^your profile$/i.test(t))dest='Your profile';
      if(!dest&&fid.length===1&&forms.includes(fid[0])&&
         /^(?:Generic Application Form for Canada|Additional Family Information|Schedule A(?:\s*[:–-]\s*Background\s*\/\s*Declaration)?|Supplementary Information\s*[:–-]\s*Your travels)\s*\(IMM ?\d{4}\)$/i.test(t))
        dest=fid[0];
      if(!dest&&/^(?:open|edit|continue|view)$/i.test(t)){
        const box=e.closest('tr,li,[role=row]');
        const there=box&&ids(title(box));
        if(there?.length===1&&forms.includes(there[0])&&all('a,button',box).length===1)dest=there[0];
      }
      if(dest){
        const group=ownerOf(e);
        if(group&&owner&&owner!==group)continue;
        owner=owner||group;
        kind='form';
      }
    }else if(!hub){
      if(!anchor){
        table=match(explicitRows[form]||{},t)||'';
        if(table){
          owner=ownerOf(e);
          if(owner&&fields.some(f=>f.person===owner&&(f.key.startsWith(table+'.')||f.family===table)))kind='add';
        }
      }
      if(anchor&&(/^(?:back to application(?: forms)?|return to application(?: forms)?|application forms)$/i.test(t)||
        verifiedForm&&t==='Go back'&&/^\/en\/(?:rep\/)?application\/case\/\d+$/.test(new URL(e.href).pathname)&&!new URL(e.href).search))kind='back';
      if(/^(?:next|next page|continue|next section)$/i.test(t))kind=anchor?'link':'next';
      if(!anchor&&/^save and (?:continue|next)$/i.test(t))kind='save';
    }
    if(kind)actions.push({kind,dest,e,owner,table});
  }
  const description={role,form,draft,fields,rosterPage,regionWaiting,waitTrigger:regionWaiting?waitTrigger:'',waitDependent:regionWaiting?waitDependent:'',intro,blocked:blocked.length,actions:actions.map(({kind,dest,e,owner,table})=>({kind,dest,owner,table,button:e.tagName==='BUTTON'}))};
  const structure=JSON.stringify(description),elements=layout(),attrs=fingerprint(elements);
  const getValue=e=>e.type==='radio'?Object.entries(radioPairs.get(e.closest('fieldset'))).find(([,r])=>r.checked)?.[0]||'':e.value;
  const values=()=>nodes.map(getValue);
  const valid=()=>safe()&&roleOf()===role&&!critical()&&!validation()&&same(elements,layout())&&same(attrs,fingerprint(elements));
  if(!req.token){
    const token=crypto.randomUUID();
    globalThis.__relayStep={token,here,structure,elements,attrs,values:values(),until:performance.now()+15000};
    return {...description,token};
  }
  if(!previous||previous.token!==req.token||previous.here!==here||previous.structure!==structure||previous.until<performance.now()||
      !same(previous.elements,elements)||!same(previous.attrs,attrs)||!same(previous.values,values())||!valid())
    return fail('The page changed. Check the current screen and resume.');
  const resolved=new Set();
  for(const [i,f] of fields.entries()){
    if(f.caption){
      const id=req.mappings?.[i];
      if(!id||!req.limits[f.family].includes(id))return fail('Missing confirmed field mapping.');
      f.key=f.prefix+id;
    }
    const unique=f.person+'|'+f.key;
    if(resolved.has(unique))return fail('Two controls map to the same answer. Inspect this page.');
    resolved.add(unique);
  }
  let matched=0,changed=0,conflicts=[],blank=[],pending=[],verified=[],inherited=[];
  const blankOf=(e,f)=>!getValue(e)||profile&&f.key==='dob'&&f.slash&&e.value==='____/__/__'||
    e.type==='select-one'&&e.selectedIndex===0&&/^select(?: an option)?$/i.test(e.options[0]?.text.trim());
  for(const [i,f] of fields.entries()){
    const el=nodes[i],raw=req.answers[i];
    const empty=blankOf(el,f);
    if(!raw){
      if(!empty||f.required||req.missing.includes(i))blank.push(i);else skipped.push(i);
      continue;
    }
    let v=raw;
    if(f.key==='citizenship'&&/[,;|/]/.test(v)){blank.push(i);continue;}
    if(el.type==='radio'){
      if(!['Yes','No'].includes(v)){blank.push(i);continue;}
    }else if(el.type==='select-one'){
      const provinces={Alberta:'AB','British Columbia':'BC',Manitoba:'MB','New Brunswick':'NB','Newfoundland and Labrador':'NL','Nova Scotia':'NS','Northwest Territories':'NT',Nunavut:'NU',Ontario:'ON','Prince Edward Island':'PE',Quebec:'QC',Saskatchewan:'SK',Yukon:'YT'};
      const allowed=f.key==='intended_province'?[v,provinces[v],...Object.keys(provinces).filter(k=>provinces[k]===v)].filter(Boolean):[v];
      const opts=[...el.options].filter(o=>allowed.includes(o.text.trim())&&o.value);
      if(opts.length!==1||[...el.options].filter(o=>o.value===opts[0].value).length!==1){blank.push(i);continue;}
      // A disabled SELECT inherits its saved answer from an earlier profile.
      // Read back a unique exact choice, without trying to unlock or change it.
      // Disabled options/groups are acceptable for verification only, never entry.
      const target=opts[0];
      if(empty&&(target.disabled||target.closest('optgroup')?.disabled||!unlocked(el))){blank.push(i);continue;}
      v=target.value;
    }else if(/(?:^|\.)(?:dob|departure|return|from|to|passport_expiry|passport_issue)$/.test(f.key)){
      const month=/\.(?:from|to)$/.test(f.key),fmt=month?'YYYY-MM':'YYYY-MM-DD';
      if(!(month?/^\d{4}-(0[1-9]|1[0-2])$/:/^\d{4}-\d{2}-\d{2}$/).test(v)||
        !month&&(Number.isNaN(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)||
        !(el.type===(month?'month':'date')||el.type==='text'&&[fmt,fmt.replaceAll('-','/')].includes(el.placeholder))){
        blank.push(i);continue;
      }
      if(f.slash)v=v.replaceAll('-','/');
    }else if(el.type==='month'||el.type==='date'||el.type==='number'&&!/^\d+$/.test(v)){blank.push(i);continue;}
    if(!empty){
      if(getValue(el)!==v)conflicts.push(i);else{matched++;verified.push(i);if(!unlocked(el))inherited.push(i);}
    }else if(!unlocked(el)||el.maxLength>=0&&v.length>el.maxLength||/[\x00-\x1f]/.test(v)){
      blank.push(i);
    }else pending.push([i,v]);
  }
  const result=()=>({matched,changed,conflicts,blank,verified,inherited,skipped,empty:pending.map(x=>x[0])});
  if(conflicts.length||blank.length||req.operation==='compare')return result();
  if(req.operation==='fill'){
    if(blocked.length)return fail('A field is unclear. Review this section manually.');
    // A dependent region menu can appear only after its country is set.
    // Make that single change and require another scan of the new layout.
    const batch=regionWaiting?pending.filter(([i])=>fields[i].key===waitTrigger):pending;
    if(regionWaiting&&!batch.length){
      // The province/country may already be saved while its dependent menu
      // is still loading. No second click or premature fill: re-observe it.
      if(fields.some((f,i)=>f.key===waitTrigger&&verified.includes(i)))return {...result(),rescan:true};
      return fail('Wait for the dependent region or city menu before continuing.');
    }
    for(const [i,v] of batch){
      const e=nodes[i];
      if(!valid()||!unlocked(e)||!blankOf(e,fields[i]))return {...result(),interrupted:true};
      if(e.type==='radio'){
        const chosen=radioPairs.get(e.closest('fieldset'))[v];
        if(!chosen||!unlocked(chosen))return {...result(),interrupted:true};
        chosen.click();
        if(getValue(e)!==v)return {...result(),interrupted:true};
        verified.push(i);changed++;continue;
      }
      const setter=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value')?.set;
      if(!setter)return {...result(),interrupted:true};
      setter.call(e,v);
      e.dispatchEvent(new Event('input',{bubbles:true}));
      e.dispatchEvent(new Event('change',{bubbles:true}));
      if(e.value!==v||!e.validity.valid){return {...result(),interrupted:true};}
      verified.push(i);changed++;
    }
    if(regionWaiting)return {...result(),rescan:true};
    return {...result(),interrupted:!valid()};
  }
  if(req.operation!=='move')return fail('Unknown step.');
  const action=actions[req.index];
  if(!action||!valid()||regionWaiting||blocked.length||!unlocked(action.e)||!visible(action.e)||
     (req.readOnly&&action.e.tagName!=='A')||(!req.allowSave&&action.kind==='save')||
     (action.kind==='add'&&(!req.allowAdd||req.addTable!==action.table||req.addOwner!==action.owner))||
     (!req.readOnly&&pending.length)||(!req.readOnly&&nodes.some(e=>!e.validity.valid)))
    return fail('Review the next action manually.');
  if(action.e.tagName==='A'){
    if(route(action.e.href)!==draft)return fail('Link leaves this draft.');
    location.assign(action.e.href);
  }else action.e.click();
  return {moved:true};
}
