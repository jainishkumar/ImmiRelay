// Injected into the active draft only, in Chrome's isolated world. The discovery
// pass returns field IDs and fixed choices, only vocabulary-filtered captions for local ranking, never field values.
function prStep(req) {
  'use strict';
  const fail=error=>({error});
  // Local-only preflight uses the same hoisted formatting engine as the
  // injected adapter. It reads no DOM, makes no request, and writes no data.
  if(req.operation==='localLengthPreflight'){
    const issues=[],adapted=[];
    for(const [i,c] of (req.checks||[]).entries()){
      if(!Number.isInteger(c.limit)||c.limit<1||!c.value)continue;
      const options=descriptiveVariants(c.key,c.value,c.context||{});
      const fit=options.find(v=>v&&v.length<=c.limit);
      if(!fit)issues.push(i);else if(fit!==c.value)adapted.push(i);
    }
    return {issues,adapted,checked:(req.checks||[]).length};
  }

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
    const dependantEditor=parts.length===3&&parts[0]==='imm0008'&&parts[1]==='dependant'&&/^[a-f0-9]{24}$/i.test(parts[2])&&!u.search;
    if(!id||!(/^\d+$/.test(id)||/^[\da-f]{8}-[\da-f-]{20,48}$/i.test(id)||/^[a-z\d_-]{8,96}$/i.test(id)&&/\d/.test(id))||
       !dependantEditor&&!parts.every(s=>/^(?:\d+|profile|details|overview|forms?|application|edit|section-?\d+|part-?\d+|page-?\d+|(?:imm-?)?(?:0008|5669|5406|5562)|family|personal|history|education|addresses|travel|contact|identity|dependants|dependents|spouse|principal|passport|applicant|mailing|background|personal-history|address-history|personal-details|additional-family-information|travel-history|national-identity-document|education-history|organizations|siblings|children|parents|details-of-family-members|dependant-?\d+|dependent-?\d+)$/i.test(s)))return;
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
  // IRCC's persistent positive completion toast is not a validation error.
  // Recognize its exact text and one explicit close control only on the
  // application overview. Do not let this exception cover an arbitrary modal.
  const hubPath=/^\/en\/(?:rep\/)?application\/case\/\d+$/i.test(location.pathname)&&!location.search;
  function positiveNotice(){
    if(!hubPath||!all(head).some(h=>/^digital forms for provincial nominee program \(pnp\)$/i.test(title(h)))||!norm(document.body.innerText).toLowerCase().includes('application status: initiated'))return null;
    const bodyText='Success The application was successfully updated.';
    const message='The application was successfully updated.';
    const hits=all('p,span,div,[role=alert],[role=status]').filter(e=>title(e)===message);
    const matches=new Map();
    for(const hit of hits){
      for(let box=hit.parentElement,n=0;box&&box!==document.body&&n<6;box=box.parentElement,n++){
        const buttons=all('button',box);
        if(buttons.length!==1||all('a[href],input,select,textarea,iframe,form',box).length)continue;
        const close=buttons[0],label=norm(close.getAttribute('aria-label')||close.getAttribute('title')||title(close));
        const iconOnly=close.type==='button'&&!label&&close.querySelector('svg')&&/\b(?:btn-close|toast-close-button|close-button|close)\b/i.test(close.className);
        if(close.form||!unlocked(close)||!(/^(?:close|dismiss)(?: (?:notification|alert|message|success))?$/i.test(label)||/^[×✕✖xX]$/.test(label)||iconOnly))continue;
        // Inline text renders "Success×" without a separating space in
        // some Angular layouts. Remove only the single close button's own
        // visible label, then require the complete exact positive message.
        const bt=title(close),text=norm(bt?title(box).replace(bt,' '):title(box));
        if(text!==bodyText)continue;
        matches.set(close,box);
      }
    }
    return matches.size===1?{close:[...matches.keys()][0],box:[...matches.values()][0]}:null;
  }
  const notice=positiveNotice();
  const inNotice=e=>notice&&notice.box.contains(e);
  const blockers=()=>all('dialog[open],[aria-modal=true],[role=alertdialog],iframe').filter(e=>!inNotice(e));

  const safe=()=>!!draft&&window===top&&location.href===here&&document.visibilityState==='visible'&&
    !document.querySelector('input[type=password]')&&!blockers().length;
  // Never treat a different draft, sign-in page, or protected route as a
  // transition. No overlay is dismissed and no blocked control is touched.
  if(req.draft&&draft&&req.draft!==draft)return fail('The draft changed. Stop and check the application.');
  const exactPinnedHub=!!req.draft&&location.origin===host&&
    location.pathname===(req.draft.startsWith('rep/')?'/en/rep/application/case/'+req.draft.slice(4):'/en/application/case/'+req.draft);
  if(window!==top||location.href!==here||document.querySelector('input[type=password]'))
    return fail('Open the same signed-in PR draft in the foreground.');
  if(!draft){
    if(req.transitionRead&&!req.operation&&exactPinnedHub)return {error:'The same application overview is still settling.',code:'transition-wait'};
    return fail('This route is not a supported English PR draft. No changes made.');
  }
  if(document.visibilityState!=='visible'||blockers().length){
    const message=document.visibilityState!=='visible'?'The draft is not visible in the foreground.':'The portal displays a dialog or embedded frame. No dialog was closed or clicked.';
    if(req.draft===draft&&((req.transitionRead&&!req.operation)||req.operation==='move'))
      return {error:message,code:'transition-wait',beforeAction:!req.operation||req.operation==='move'};
    return fail(message);
  }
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
  // One row-scoped proof drives both status recognition and navigation.
  // A status can be verified even while its Start/Edit control is disabled,
  // missing or being replaced. Do not infer completion from a button label.
  const hubNumbers=['0008','5406','5669','5562'];
  const hubRows=new Map(),hubActions=new Map(),hubDiagnostics={};
  const formNumber=t=>norm(t).match(/^(?:\*\s*)?IMM\s*[- ]?\s*(0008|5406|5669|5562)$/i)?.[1]||'';
  const formNames={
    '0008':['generic application form for canada'],
    '5406':['additional family information'],
    '5669':['schedule a','schedule a background declaration'],
    '5562':['supplementary information your travels','your travels']
  };
  const actionLabel=(label,n)=>{
    const text=norm(label).toLowerCase().replace(/[()/:–—-]/g,' ').replace(/\s+/g,' ').trim().replace(/imm\s+(\d{4})/g,'imm $1');
    const m=text.match(/^(start|edit|continue|open)(?: (.+))?$/);
    if(!m)return '';
    const rest=(m[2]||'').replace(/^form\s+|\s+form$/g,'').trim();
    const code='imm '+n;
    const titles=formNames[n];
    return !rest||rest==='form'||rest===code||rest==='imm'+n||titles.some(t=>rest===t||rest===code+' '+t||rest===t+' '+code)?m[1]:'';
  };
  const hubStatus=r=>{
    const cells=all(':scope > td,:scope > [role=cell]',r);
    const statuses=cells.slice(1).map(c=>title(c).toLowerCase().replace(/^status:\s*/,'')).filter(t=>['not started','not yet started','in progress','missing information','incomplete','ready to submit'].includes(t));
    return statuses.length===1?statuses[0]:'';
  };
  const hubMatchingRows=n=>all('tr,[role=row]',area).filter(r=>formNumber(title(r.querySelector('td,[role=cell]')))===n);
  // The live overview has responsive copies of every row. Hidden copies
  // and explicit "There is no data to display" shells are not a second
  // application record. A second authoritative row is always ambiguous.
  const placeholderRow=r=>!hubStatus(r)&&all(':scope > td,:scope > [role=cell]',r).some(c=>/^there is no data to display\.?$/i.test(title(c)))&&
    !all('button,a[href]',r).some(e=>unlocked(e));
  const authoritativeRows=n=>hubMatchingRows(n).filter(r=>!placeholderRow(r));
  const hubLabel=(e,n)=>{
    const visibleText=title(e),visibleLabel=actionLabel(visibleText,n);
    const ariaLabel=e.getAttribute('aria-label'),labelled=e.getAttribute('aria-labelledby');
    const referenced=labelled?labelled.trim().split(/\s+/).map(id=>document.getElementById(id)).filter(Boolean):[];
    if(labelled&&referenced.length!==labelled.trim().split(/\s+/).length)return '';
    // For text hidden visually but available to assistive technology, use
    // its textContent. Never accept an unresolved or conflicting label.
    const accessible=labelled?referenced.map(el=>norm(el.textContent)).join(' '):ariaLabel||'';
    const other=accessible?actionLabel(accessible,n):'';
    if(accessible&&!other)return '';
    if(visibleLabel)return !other||other===visibleLabel||other==='open'?visibleLabel:'';
    // An icon-only button must explicitly name the exact form, not just
    // "Edit". Unknown visible text cannot be overridden by an aria label.
    if(!visibleText&&other&&/\b(?:imm\s*[- ]?\s*\d{4}|additional family information|generic application form for canada|schedule a|your travels)\b/i.test(accessible))return other;
    return '';
  };
  const hubSafeTarget=(e,n)=>{
    if(e.hasAttribute('download')||e.target&&e.target!=='_self'||e.hasAttribute('formaction')||e.hasAttribute('formtarget'))return false;
    if(e.tagName==='A'){
      const u=new URL(e.href);
      return route(e.href)===draft&&e.href!==here&&new RegExp('^'+location.pathname+'/imm'+n+'(?:/page[1-9]\\d?)?$','i').test(u.pathname);
    }
    // The real buttons have implicit submit type but are not inside an
    // HTML form. Never allow a newly form-associated submit button.
    return e.tagName==='BUTTON'&&['button','submit'].includes(e.type)&&(e.type!=='submit'||!e.form);
  };
  if(hubShell)for(const n of hubNumbers){
    const rs=authoritativeRows(n);
    if(rs.length!==1||!hubStatus(rs[0]))continue;
    const row=rs[0],status=hubStatus(row);
    hubRows.set(n,status);
    const controls=all('button,a[href]',row);
    const named=controls.filter(e=>!!hubLabel(e,n)&&hubSafeTarget(e,n));
    const candidates=named.filter(unlocked);
    // Refuse any competing enabled control, including one whose label
    // contradicts the form row. In particular never bypass an explicit
    // unsafe target by selecting a neighbouring control.
    const competing=controls.filter(e=>unlocked(e)&&!candidates.includes(e));
    let reason='available';
    if(candidates.length>1||candidates.length&&competing.length)reason='ambiguous';
    else if(candidates.length===0)reason=controls.length===0?'missing':named.length&&controls.every(e=>!unlocked(e))?'disabled':'unrecognized';
    if(reason==='available'&&candidates.length===1)hubActions.set(candidates[0],n);
    hubDiagnostics['IMM '+n]={status,reason};
  }
  const liveHub=hubShell&&hubRows.size===hubNumbers.length;
  if(hubShell&&!liveHub)return fail('Digital form rows or statuses are still loading. Wait for the authorized form table.');


  const critical=()=>!liveHub&&(all(head,area).some(h=>/\b(?:attestation|declarations?|declare|certif(?:y|ication)|signature|sign|consent|authorize|submission|submit|submitted|payment|pay|confirmation|upload|review and|review your|withdraw|invitation|express entry|sponsorship)\b/i.test(title(h).replace(/Non[- ]Express Entry/ig,'').replace(/Schedule A\s*[:–-]?\s*\(?Background\s*\/\s*Declaration\)?/ig,'')))||
    all('label',area).some(h=>/\b(?:attest|i declare|i agree|signature|i consent|certify|authorize|sign here)\b/i.test(title(h))));
  if(critical())return fail('Protected step. Review this page yourself. No further action taken.');
  // A length-only error can be inspected and repaired only when the
  // notice is tied to one exact input. Other warnings remain blocking.
  const lengthText=t=>norm(t).match(/^(?:The )?maximum character length is (\d{1,4}) characters?\.?$/i);
  function lengthEvidence(e){
    const hints=(e.getAttribute('aria-describedby')||'').split(/\s+/).map(id=>document.getElementById(id)).filter(Boolean);
    let box=e.parentElement;
    for(let n=0;n<4&&box&&box!==area;n++,box=box.parentElement){
      if(box.querySelectorAll('input,select,textarea').length!==1)break;
      hints.push(...box.querySelectorAll('[role=alert],.invalid-feedback,.error-message,small,span,p,div'));
    }
    const matched=[...new Set(hints.filter(visible).filter(h=>lengthText(title(h))))];
    const limits=[...new Set(matched.map(h=>Number(lengthText(title(h))[1])))];
    return limits.length===1&&limits[0]>0?{limit:limits[0],hints:matched}:{limit:0,hints:[]};
  }
  const lengthLimit=e=>lengthEvidence(e).limit;
  const validation=()=>{
    const warnings=all('[aria-invalid=true],[role=alert],.invalid-feedback,.error-message',area).filter(e=>!inNotice(e)&&(e.getAttribute('aria-invalid')==='true'||!!title(e)));
    if(!warnings.length)return false;
    const issues=all('input,textarea',area).filter(e=>e.type==='text'||e.tagName==='TEXTAREA').map(e=>({e,...lengthEvidence(e)})).filter(x=>x.limit&&x.e.value.length>x.limit);
    return warnings.some(e=>{
      if(issues.some(x=>x.e===e))return false;
      // Do not suppress a global or ambiguous warning, even if it contains
      // a number. It must be the exact length notice of one input.
      return !(lengthText(title(e))&&issues.filter(x=>x.hints.includes(e)).length===1);
    });
  };
  if(validation())return fail('The portal displays a warning. Check it before continuing.');
  const ids=s=>(s.match(/\bIMM\s*[- ]?\d{4}\b/ig)||[]).map(t=>'IMM '+t.slice(-4));
  const forms=['IMM 0008','IMM 5406','IMM 5669','IMM 5562'];
  const formHeads=headings.filter(e=>ids(title(e)).length);
  const formIds=formHeads.flatMap(e=>ids(title(e)));
  const profile=!formIds.length&&headings.some(e=>/^your profile$/i.test(title(e)))&&/\bprincipal applicant\b/i.test(area.innerText);
  // A wizard section can be titled "Application details" before its
  // controls render. It is NOT the overview, even if every input is absent.
  // For all live case routes, the verified digital-form table is the only
  // overview evidence. Legacy fixture pages may identify a form by heading.
  const urlForm=location.pathname.match(/\/(?:imm-?)?(0008|5406|5669|5562)(?:\/|$)/i);
  const formHeading=title(headings.find(h=>h.matches('h1')));
  const observed={'IMM 0008':/^generic application form for canada \(imm 0008\)$/i,'IMM 5406':/^additional family information$/i,
    'IMM 5669':/^schedule a \(background\/declaration\)$/i,'IMM 5562':/^supplementary information [-–] your travels$/i};
  const routeForm=urlForm?'IMM '+urlForm[1]:'';
  const verifiedForm=routeForm&&observed[routeForm]?.test(formHeading);
  const caseRoute=/^\/en\/(?:rep\/)?application\/case\/\d+(?:\/|$)/i.test(location.pathname);
  const genericHub=!caseRoute&&!routeForm&&!formIds.length&&!profile&&headings.some(h=>h.matches('h1,h2')&&/^(?:application (?:forms|summary)|your application|permanent residence application|online forms|digital forms|non[- ]express entry pnp)$/i.test(title(h)))&&!all(controls,area).length;
  const hub=liveHub||genericHub;
  if(caseRoute&&routeForm&&!verifiedForm)
    return fail('The digital form heading is still loading. Wait for the current section.');
  if(caseRoute&&hubPath&&!liveHub&&!formIds.length&&!profile)
    return fail('The same application overview is still loading its digital form table.');
  const form=verifiedForm?routeForm:hub?'Application forms':profile?'Your profile':formIds.length===1&&forms.includes(formIds[0])?formIds[0]:null;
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
  let rosterPage=false,rosterFormComplete=false;
  const rosterPeople=[],hubReady=[...hubRows].filter(([,status])=>status==='ready to submit').map(([n])=>'IMM '+n);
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
      roles.add(match[0].role);rosterButtons.set(b,match[0].role);rosterPeople.push({role:match[0].role,status:'unreported'});
    }
    rosterPage=true;rosterFormComplete=roles.size>0&&[...roles].every(r=>(req.completedPeople||[]).includes(form+'|'+r));
  }
  const appDetails=!!verifiedForm&&form==='IMM 0008'&&/^\/en\/(?:rep\/)?application\/case\/\d+\/imm0008\/page2$/i.test(location.pathname)&&
    headings.some(h=>h.matches('h2')&&title(h)==='Application details');
  const depEditor=!!verifiedForm&&form==='IMM 0008'&&/^\/en\/(?:rep\/)?application\/case\/\d+\/imm0008\/dependant\/[a-f0-9]{24}$/i.test(location.pathname)&&headings.some(h=>h.matches('h2')&&title(h)==='Dependant');
  const depHead=x=>depEditor&&headings.some(h=>h.matches('h2,h3,h4')&&title(h)===x);
  const principalSection=(n,label)=>!!verifiedForm&&form==='IMM 0008'&&/^\/en\/(?:rep\/)?application\/case\/\d+\/imm0008\/page[1-9]\d?$/i.test(location.pathname)&&headings.some(h=>h.matches('h2')&&title(h)===label);
  const appPersonal=principalSection(3,'Personal details')||depHead('Personal Details');
  const appContact=principalSection(4,'Contact information');
  const appPassport=principalSection(5,'Passport')||depHead('Passport Details');
  const appNational=principalSection(6,'National identity document')||depHead('National Identity Document');
  const appEducation=principalSection(7,'Education/occupation detail')||depHead('Education/occupation details');
  const languageSignature=all('fieldset > legend',area).some(h=>title(h)==='Native language/mother tongue')&&all('fieldset > legend',area).some(h=>title(h)==='Are you able to communicate in English and/or French?')&&all('fieldset',area).some(f=>norm(f.innerText.trim().split('\n')[0])==='Have you taken a test from a designated testing agency to assess your English or French skills?');
  const appLanguage=principalSection(8,'Language detail')||depHead('Language Details')||!!verifiedForm&&form==='IMM 0008'&&languageSignature&&(depEditor||/^\/en\/(?:rep\/)?application\/case\/\d+\/imm0008\/page[1-9]\d?$/i.test(location.pathname));
  const depSection=depEditor?(appPersonal?'personal':appEducation?'education':appLanguage?'language':appPassport?'passport':appNational?'national':''):'';
  if(depEditor&&!depSection)return fail('The dependant section is still loading. Wait for its verified heading.');
  const depRoster=principalSection(9,'Dependants');
  let depAllComplete=false,depOwner='';
  if(depRoster){
    const expected=(req.roster||[]).filter(p=>p.role!=='Principal applicant');
    const tables=all('table',area).filter(t=>JSON.stringify(all('th',t).map(title))===JSON.stringify(['Family name(s)','Given name(s)','Date of birth','Status','Actions']));
    if(tables.length!==1)return fail('Dependant roster is still loading or has an unverified empty-household layout.');
    const rows=all('tr',tables[0]).filter(r=>r.querySelector('td'));
    if(rows.length!==expected.length)return fail('The dependant roster differs from the reviewed intake. No person was selected.');
    const used=new Set();let completed=0;
    for(const row of rows){
      const cells=all(':scope > td',row),links=all('a[href]',row);
      if(cells.length!==5||links.length!==1)return fail('A dependant roster row has an unknown structure.');
      const link=links[0],name=norm(title(cells[0])).toLowerCase(),given=norm(title(cells[1])).toLowerCase(),birth=title(cells[2]).replaceAll('/','-'),status=title(cells[3]);
      const found=expected.filter(p=>norm(p.surname).toLowerCase()===name&&norm(p.given).toLowerCase()===given&&p.dob===birth);
      if(found.length!==1||used.has(found[0].role)||route(link.href)!==draft||!/^\/en\/(?:rep\/)?application\/case\/\d+\/imm0008\/dependant\/[a-f0-9]{24}$/i.test(new URL(link.href).pathname)||title(link)!=='Edit')return fail('Dependant identity, birth date or edit link differs from the verified intake.');
      used.add(found[0].role);rosterButtons.set(link,found[0].role);rosterPeople.push({role:found[0].role,status:status==='Complete'?'complete':'incomplete'});if(status==='Complete')completed++;
    }
    depAllComplete=completed===expected.length&&expected.every(p=>(req.completedPeople||[]).includes(form+'|'+p.role));rosterPage=true;
  }
  const sectionId=new URL(location.href).searchParams.get('pageId');
  const familyA=!!verifiedForm&&form==='IMM 5406'&&sectionId==='page2'&&headings.some(h=>h.matches('h2')&&title(h)==='Section A');
  const scheduleA=!!verifiedForm&&form==='IMM 5669'&&sectionId==='page2'&&headings.some(h=>h.matches('h2')&&title(h)==='Section A: Personal details');
  const formRef=!!verifiedForm&&['IMM 5406','IMM 5669'].includes(form)&&location.search?[new URL(location.href).searchParams.get('documentId'),new URL(location.href).searchParams.get('formId')].join('|'):'';
  const familyB=!!verifiedForm&&form==='IMM 5406'&&sectionId==='page3'&&headings.some(h=>h.matches('legend')&&/^Child [1-9]\d?$/.test(title(h)));
  const familyC=!!verifiedForm&&form==='IMM 5406'&&sectionId==='page4'&&headings.some(h=>h.matches('h2')&&title(h)==='Section C: Siblings');
  const scheduleB=!!verifiedForm&&form==='IMM 5669'&&sectionId==='page3'&&headings.some(h=>h.matches('h2')&&title(h)==='Section B: Questionnaire');
  const scheduleC=!!verifiedForm&&form==='IMM 5669'&&sectionId==='page4'&&headings.some(h=>h.matches('h2')&&title(h)==='Section C: Education');
  const scheduleD=!!verifiedForm&&form==='IMM 5669'&&sectionId==='page5'&&headings.some(h=>h.matches('h2')&&title(h)==='Section D: Personal history');
  const scheduleE=!!verifiedForm&&form==='IMM 5669'&&sectionId==='page6'&&headings.some(h=>h.matches('h2')&&title(h)==='Section E: Membership and association with organizations');
  const scheduleF=!!verifiedForm&&form==='IMM 5669'&&sectionId==='page7'&&headings.some(h=>h.matches('h2')&&title(h)==='Section F: Government positions');
  const scheduleG=!!verifiedForm&&form==='IMM 5669'&&sectionId==='page8'&&headings.some(h=>h.matches('h2')&&title(h)==='Section G: Military and paramilitary service');
  const scheduleH=!!verifiedForm&&form==='IMM 5669'&&sectionId==='page9'&&headings.some(h=>h.matches('h2')&&title(h)==='Section H: Addresses');
  const scheduleHistory=scheduleD||scheduleE||scheduleF||scheduleG||scheduleH;
  const carriedOwner=(familyB||familyC||scheduleB||scheduleC||scheduleHistory)&&req.owner&&req.ownerRef===formRef&&(req.roster||[]).some(p=>p.role===req.owner)?req.owner:'';
  if((familyB||familyC||scheduleB||scheduleC||scheduleHistory)&&!carriedOwner)return fail('The person identity for this section is not verified. Reopen that person at Section A.');
  const selectedPerson=(req.roster||[]).find(p=>p.role===carriedOwner);
  const noneTable=scheduleE?'org':scheduleF?'gov':scheduleG?'mil':'';
  const noneAnswer=noneTable?selectedPerson?.[noneTable+'Answer']:'';
  const noneRows=noneTable?selectedPerson?.[noneTable+'Rows']:undefined;
  const historyEmpty=!!noneTable&&noneAnswer==='No'&&noneRows===0;
  if(noneTable&&noneAnswer==='No'&&noneRows!==0)return fail('The reviewed None answer conflicts with its intake rows.');
  const familyEmpty=familyB&&selectedPerson?.childrenAnswer==='No'&&selectedPerson.childRows===0&&!(req.roster||[]).some(p=>/^Dependent /.test(p.role))||familyC&&selectedPerson?.siblingsAnswer==='No'&&selectedPerson.siblingRows===0;
  if(familyEmpty&&all(controls,area).some(e=>e.type==='select-one'?!/^Select$/i.test(e.selectedOptions[0]?.text||''):e.value&&!/^[_/\s-]+$/.test(e.value)))return fail('The reviewed no-family-members answer conflicts with entries on the portal.');
  const travelOwner=!!verifiedForm&&form==='IMM 5562'&&
    (sectionId==='page2'&&headings.some(h=>h.matches('h2')&&title(h)==='Section A: Principal applicant (yourself)')?'Principal applicant':sectionId==='page3'&&headings.some(h=>h.matches('h2')&&title(h)==='Section B: Your spouse or common-law partner')&&(req.roster||[]).some(p=>p.role==='Spouse / partner')?'Spouse / partner':'');
  const travelChildren=!!verifiedForm&&form==='IMM 5562'&&sectionId==='page4'&&headings.some(h=>h.matches('h2')&&title(h)==='Section C: Your dependant children 18 years or older');
  const adultChildCutoff=new Date();adultChildCutoff.setFullYear(adultChildCutoff.getFullYear()-18);
  const travelChildEmpty=travelChildren&&Array.isArray(req.roster)&&req.roster.some(p=>p.role==='Principal applicant')&&req.roster.filter(p=>/^Dependent /.test(p.role)).every(p=>/^\d{4}-\d{2}-\d{2}$/.test(p.dob)&&Number.isFinite(Date.parse(p.dob))&&new Date(p.dob)>adultChildCutoff);
  if(travelChildren&&!travelChildEmpty)return fail('Adult dependant travel needs verified child-by-child records. No answers were changed.');
  if(travelChildEmpty&&all(controls,area).some(e=>e.type==='checkbox'?e.checked:e.value&&!/^[_/\s-]+$/.test(e.value)))return fail('Unexpected entries in the travel child section. Review before completing.');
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
  // Exact observed personal-detail controls. A field's label must agree with
  // its known meaning; the identifier is used only to disambiguate repeated
  // captions (e.g. country or spouse/own name). Unique labels can survive ID changes.
  const personalMap=[
    ['familyName','Family name(s)','','surname'],
    ['givenName','Given name(s)','','given'],
    ['uci','UCI','','uci'],
    ['sex','Sex','Physical characteristics','gender'],
    ['eyeColour','Eye colour','Physical characteristics','eyes'],
    ['heightInCM','Height (in cm)','Physical characteristics','height'],
    ['dob','Date of birth (YYYY/MM/DD)','Birth information','dob'],
    ['cityOfBirth','Place of birth','Birth information','birth_city'],
    ['countryOfBirth','Country of birth','Birth information','birth_country'],
    ['citizenship1','Country','Citizenship(s)','citizenship'],
    ['citizenship2','Country','Citizenship(s)','citizenship_second'],
    ['currentCountry','Country','Current country of residence','residence_country'],
    ['immigrationStatus','Status','Current country of residence','residence_category'],
    ['startDateofImmigrationStatus','From (YYYY/MM/DD)','Current country of residence','residence_from_date'],
    ['endDateOfImmigrationStatus','To (YYYY/MM/DD)','Current country of residence','residence_to_date'],
    ['dateOfLastEntry','Date (YYYY/MM/DD)','Date and place of your last entry to Canada','last_entry_date'],
    ['placeOfLastEntry','Place','Date and place of your last entry to Canada','last_entry_place'],
    ['maritalStatus','Current marital status','Marital and relationship status','marital'],
    ['dateOfMarriageOrCommonLaw','Date (YYYY/MM/DD)','','relationship_date'],
    ['familyNameOfSpouse','Family name(s)','','spouse_surname'],
    ['givenNameOfSpouse','Given name(s)','','spouse_given']
  ];
  const personalQuestion={
    'Have you ever used any other name (e.g. nickname, maiden name, alias, etc.)?':'other_names_answer',
    'Previous countries of residence: during the past five years, have you lived in any country other than your country of citizenship or your current country of residence (indicated above) for more than six months?':'previous_residence_answer',
    'Have you previously been married or in a common-law relationship?':'prior_relationship'
  };
  const contactGroup={
    'Primary Telephone Number':{'Type':'phone_type','Country Code':'phone_country_code','No.':'phone_local_number','Ext.':'phone_extension'},
    'Alternate Telephone Number':{'Type':'alternate_type','Country Code':'alternate_country_code','No.':'alternate_number','Ext.':'alternate_extension'},
    'Fax Number':{'Country Code':'fax_country_code','No.':'fax_number','Ext.':'fax_extension'}
  };
  const fieldsetCaption=e=>title(e.closest('fieldset')?.querySelector(':scope > legend,:scope > span,:scope > h3,:scope > h4'));
  // Help text can be part of a label, but only accept the exact first-line
  // caption on a route-verified section; don't use it for unknown controls.
  const firstLine=e=>{
    const a=[...new Set([...(e.labels||[])].filter(visible).map(l=>norm(l.innerText.split('\n')[0])).filter(Boolean))];
    return a.length===1?a[0]:'';
  };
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
  const layout=()=>all((profile||appContact||appLanguage?'fieldset > span,fieldset > legend,':'')+head+',label,'+controls+',a[href],button',area);
  const fingerprint=nodes=>nodes.map(e=>JSON.stringify([e.tagName,e.type,e.id,e.getAttribute('for'),e.getAttribute('href'),
    e.getAttribute('aria-label'),e.getAttribute('aria-labelledby'),e.getAttribute('formaction'),e.getAttribute('formtarget'),e.placeholder,e.name,e.required,unlocked(e),e.matches(controls)?'':title(e),
    e.options?[...e.options].map(o=>[o.value,o.text,o.disabled]):null]));
  const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
  const pageControls=hub||intro||rosterPage||travelChildEmpty||familyEmpty?[]:all(controls,area);
  // Angular can show a verified form heading before mounting its controls.
  // Retry observation (never click or mutate) while this exact form loads.
  if(verifiedForm&&!hub&&!intro&&!rosterPage&&!travelChildEmpty&&!familyEmpty&&!pageControls.length)
    return fail('The digital form controls are still loading. Wait for the current section.');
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
  let sectionOwner=carriedOwner||'',roleControls=new Set();
  if(familyA||scheduleA){
    const locked=(id,label,type)=>pageControls.filter(e=>e.id===id&&firstLine(e)===label&&e.type===type&&!unlocked(e));
    const birth=locked(familyA?'applicantDOB':'dob',familyA?'Date of Birth (YYYY/MM/DD)':'Date of birth (YYYY/MM/DD)','text');
    const n=familyA?locked('applicantFullName','Full name','text'):locked('familyName','Family name(s)','text');
    const g=familyA?[]:locked('givenName','Given name(s)','text');
    const matches=(req.roster||[]).filter(p=>birth.length===1&&norm(birth[0].value).replaceAll('/','-')===p.dob&&n.length===1&&
      (familyA?norm(n[0].value).toLowerCase()===norm(p.given+' '+p.surname).toLowerCase():
        norm(n[0].value).toLowerCase()===norm(p.surname).toLowerCase()&&g.length===1&&norm(g[0].value).toLowerCase()===norm(p.given).toLowerCase()));
    const choices=pageControls.filter(e=>e.type==='radio'&&!unlocked(e)&&['Yourself (the principal applicant)','On behalf of any of your family members 18 years of age or older'].includes(firstLine(e)));
    if(matches.length!==1||choices.length!==2||choices.filter(e=>e.checked).length!==1||
       (firstLine(choices.find(e=>e.checked))==='Yourself (the principal applicant)')!==(matches[0].role==='Principal applicant'))
      return fail('The locked identity or household role does not match the reviewed intake. No fields were changed.');
    sectionOwner=matches[0].role;roleControls=new Set(choices);
    if(req.owner&&req.owner!==sectionOwner)return fail('The selected household member differs from this form.');
  }
  if(depEditor){
    const lockedValue=id=>{const found=pageControls.filter(e=>e.id===id&&!unlocked(e));return found.length===1?norm(found[0].value):'';};
    if(appPersonal){
      const surname=lockedValue('personalDetailsForm-familyName'),given=lockedValue('personalDetailsForm-givenName'),birth=lockedValue('personalDetailsForm-dob').replaceAll('/','-');
      const found=(req.roster||[]).filter(p=>p.role!=='Principal applicant'&&norm(p.surname).toLowerCase()===surname.toLowerCase()&&norm(p.given).toLowerCase()===given.toLowerCase()&&p.dob===birth);
      if(!surname||!birth||found.length!==1||req.owner&&req.owner!==found[0].role)return fail('Locked dependant identity does not match the reviewed household.');
      depOwner=found[0].role;
      const relation=pageControls.find(e=>e.id==='dependantDetailsForm-relationshipToPA'&&!unlocked(e));
      const accompanying=pageControls.filter(e=>e.type==='radio'&&/^dependantDetailsForm-accompanyingPA-(?:yes|no)$/.test(e.id)&&!unlocked(e));
      const declared=accompanying.find(e=>e.checked);
      if(!relation||!relation.selectedOptions?.[0]?.text||accompanying.length!==2||!declared||found[0].relation&&norm(relation.selectedOptions[0].text).toLowerCase()!==norm(found[0].relation).toLowerCase()||found[0].accompanying&&firstLine(declared)!==found[0].accompanying)return fail('The inherited dependant relationship or accompanying status does not match the reviewed profile.');
      roleControls=new Set([relation,...accompanying]);
    }else{
      if(!req.owner||req.owner==='Principal applicant'||req.ownerPath!==location.pathname||!(req.roster||[]).some(p=>p.role===req.owner))return fail('This dependant editor needs its verified roster identity. Open the dependant from the roster before resuming.');
      depOwner=req.owner;
    }
  }
  const familyLabels={
    name:'Full name',dob:'Date of Birth (YYYY/MM/DD)',birth_country:'Country or territory of birth',
    marital:'Marital status',email:'Email',address:'Provide address below. Give city/town and country or territory (maximum 80 characters):|Provide address below. If deceased, give city or town, country or territory and date (maximum 80 characters):'
  };
  const familyGroups={
    'Relationship - Applicant':'self','Relationship - Spouse, common-law partner or conjugal partner':'partner',
    'Relationship - Parent 1 (mother or father)':'mother','Relationship - Parent 2 (mother or father)':'father'
  };
  const scheduleMap=[
    ['familyName','Family name(s)','surname'],['givenName','Given name(s)','given'],
    ['nativeFullName','Full name','native_name'],['dob','Date of birth (YYYY/MM/DD)','dob'],
    ['familyNameFather','Family name(s)','father_surname'],['givenNameFather','Given name(s)','father_given'],
    ['sectionAFormFatherDOB','Date of birth (YYYY/MM/DD)','father_dob'],['sectionAFormFatherDeceasedDate','Date of death, if deceased (YYYY/MM/DD)','father_deceased_date'],
    ['sectionAFormFatherCityOfBirth','Town/city of birth','father_birth_city'],['sectionAFormFatherCountryOfBirth','Country or territory of birth','father_birth_country'],
    ['familyNameMother','Family name(s) at birth','mother_surname'],['givenNameMother','Given name(s)','mother_given'],
    ['sectionAFormMotherDOB','Date of birth (YYYY/MM/DD)','mother_dob'],['sectionAFormMotherDeceasedDate','Date of death, if deceased (YYYY/MM/DD)','mother_deceased_date'],
    ['sectionAFormMotherCityOfBirth','Town/city of birth','mother_birth_city'],['sectionAFormMotherCountryOfBirth','Country or territory of birth','mother_birth_country']
  ];
  const scheduleQuestions=[
    ['isConvictedInCanada','been convicted of a crime or offence in Canada for which a pardon has not been granted under the Criminal Records Act of Canada?','q1'],
    ['isConvictedOutsideCanada','been convicted of or are currently charged with, on trial for, or party to a crime or offence, or subject of any criminal proceedings in any other country or territory?','q2'],
    ['isClaimedRefugeeProtection','made previous claims for refugee protection in Canada or at a Canadian visa office abroad, in any other country(ies) or territory(ies), or with the United Nations High Commissioner for Refugees (UNHCR)?','q3'],
    ['isRefusedRefugeeOrVisa','been refused refugee status, an immigrant or permanent resident visa (including a Certificat de Sélection du Québec [CSQ] or application to the Provincial Nominee Program) or a visitor or temporary resident visa, for Canada or any other country or territory?','q4'],
    ['isOrderedToLeaveCountry','been refused admission to, or ordered to leave, Canada or any other country or territory?','q5'],
    ['isWarCriminal','been involved in an act of genocide, in a war crime or in the commission of a crime against humanity?','q6'],
    ['isCommittedActOfViolence','used, planned or advocated the use of armed struggle or violence to reach political, religious or social objectives?','q7'],
    ['isAssociatedWithViolentGroup','been associated with a group that used, uses, or advocated or advocates the use of armed struggle or violence to reach political, religious or social objectives?','q8'],
    ['isMemberOfCriminalOrg','been a member of an organization that is or was engaged in an activity that is part of a pattern of criminal activity?','q9'],
    ['isDetainedOrJailed','been detained, incarcerated or put in jail?','q10'],
    ['isPhysicalOrMentalDisorder','had any serious disease or physical or mental disorder?','q11']
  ];
  for(const el of pageControls){
    if(roleControls.has(el))continue; // verified inherited role radio, never altered
    if(travelOwner&&el.type==='checkbox'&&firstLine(el)==='Did not travel'&&el.id==='haveNotTravelled'){
      fields.push({person:travelOwner,key:'travel_answer',format:'checkbox',required:true});nodes.push(el);continue;
    }
    if(noneTable&&el.type==='checkbox'&&el.id==='noneSelected'&&firstLine(el)==='None'){
      fields.push({person:sectionOwner,key:noneTable+'_answer',format:'checkbox',required:true});nodes.push(el);continue;
    }
    if(el.type==='radio'){
      const box=el.closest('fieldset');
      if(radioPairs.has(box))continue;
      const pair=box?all('input[type=radio]',box).filter(r=>r.name===el.name):[];
      const titles=box?all(':scope > span,:scope > legend',box):[];
      const textOf=r=>r.labels?.length===1&&visible(r.labels[0])?title(r.labels[0]):'';
      const question=title(titles[0]);
      const plainQuestion=norm(box?.innerText.trim().split('\n')[0]);
      const group=fieldsetCaption(el)||plainQuestion;
      let key=profile&&question==='Residential address same as mailing address?'?'res_same':simpleQuestion(question);
      let person=profile?'Principal applicant':ownerOf(el),expected=['Yes','No'],optional=false;
      if(scheduleB){const q=plainQuestion.replace(/^\d+\.\s*/,''),found=scheduleQuestions.filter(([name,label])=>el.name===name&&q===label);key=found.length===1?found[0][2]:'';person=sectionOwner;}
      if(appPersonal){key=personalQuestion[plainQuestion];person=depOwner||'Principal applicant';}
      if(appPassport&&plainQuestion==='Do you have a valid passport/travel document?'){key='passport_valid';person=depOwner||'Principal applicant';}
      if(appNational&&plainQuestion==='Do you have a national identity document?'){key='national_id';person=depOwner||'Principal applicant';}
      if(appLanguage&&plainQuestion==='Have you taken a test from a designated testing agency to assess your English or French skills?'){key='language_test_answer';person=depOwner||'Principal applicant';}
      if(appContact){
        person='Principal applicant';
        if(plainQuestion==='Residential address same as mailing address?')key='res_same';
        else if(plainQuestion==='Do you want us to contact you using the email address used for this account?')key='email_contact_answer';
        else if(['Primary Telephone Number','Alternate Telephone Number','Fax Number'].includes(group)){
          key={'Primary Telephone Number':'phone_region','Alternate Telephone Number':'alternate_region','Fax Number':'fax_region'}[group];
          expected=['Canada/US','Other'];optional=key!=='phone_region';
        }
      }
      const locked=pair.length===2&&pair.every(r=>!unlocked(r));
      if(!key||!person||!box||pair.length!==2||!el.name||
         (!appPersonal&&!appContact&&!appPassport&&!appNational&&!appLanguage&&!scheduleB&&titles.length!==1)||
         !pair.every(r=>r.type==='radio'&&r.name===el.name&&(unlocked(r)||locked))||
         [...document.querySelectorAll('input[type=radio]')].filter(r=>r.name===el.name).length!==2||
         !expected.every(t=>pair.some(r=>textOf(r)===t))||fields.some(f=>f.key===key&&f.person===person)){
        blocked.push('Unclear choice');continue;
      }
      const choices=Object.fromEntries(pair.map(r=>[textOf(r),r]));
      radioPairs.set(box,choices);
      fields.push({person,key,format:'radio',required:!optional,radioChoices:expected});
      nodes.push(el);continue;
    }
    const label=appPersonal||appContact||appPassport||appNational||appEducation||appLanguage||familyA||familyB||familyC||scheduleA||scheduleB||scheduleC||scheduleHistory||travelOwner?firstLine(el)||controlLabel(el):controlLabel(el);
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
    if((profile||appDetails||appPersonal||appContact||appPassport||appNational||appEducation||appLanguage)&&!names.length&&!candidates.length)names=[depOwner||'Principal applicant'];
    if(familyA||familyB||familyC||scheduleA||scheduleB||scheduleC||scheduleHistory||travelOwner){names=[sectionOwner||travelOwner];ambiguous=false;row=undefined;}
    // The observed contact section has a distinct alternate phone fieldset.
    // Its exact caption is not another applicant, despite the generic
    // role ambiguity check for 'alternate'. Never infer ownership for an
    // unknown group or any explicit spouse/dependent role.
    if(appContact&&names.length===1&&names[0]==='Principal applicant'&&['Current Mailing Address',...Object.keys(contactGroup)].includes(fieldsetCaption(el))){
      ambiguous=false;row=undefined;
    }
    if(appLanguage&&names.length===1&&names[0]===(depOwner||'Principal applicant')&&['Native language/mother tongue','Are you able to communicate in English and/or French?'].includes(fieldsetCaption(el))){ambiguous=false;row=undefined;}
    if(names.length!==1||ambiguous||!label||!['select-one','text','textarea','date','month','email','tel','number'].includes(el.type)||
        (profile&&names[0]!=='Principal applicant')||(mailing&&names[0]!=='Principal applicant')){
      blocked.push('Unrecognized person, row or control');continue;
    }
    const person=names[0];
    let key,sourceForm='',extra={};
    if(familyA){
      const group=familyGroups[fieldsetCaption(el)],col=match(familyLabels,label);
      const prefix={self:'applicant',partner:'partner',mother:'mother',father:'father'}[group];
      if(group&&col&&el.id.startsWith(prefix))key='family_'+group+'_'+col;
    }else if(familyB||familyC){
      const group=fieldsetCaption(el),n=group.match(familyB?/^Child ([1-9]\d?)$/:/^Siblings ([1-9]\d?)$/);
      const cols={'Relationship':'relation','Full name':'name','Date of Birth (YYYY/MM/DD)':'dob','Country/territory of birth':'birth_country','Marital status':'marital','Email address':'email','Provide address below. If deceased, give city or town, country or territory and date (maximum 80 characters):':'city_country'};
      if(n&&cols[label])key=(familyB?'children':'siblings')+'.'+(Number(n[1])-1)+'.'+cols[label];
    }else if(scheduleB){
      if(label==='If your answer to any of these questions is yes, please provide details below (maximum 679 characters):'&&el.type==='textarea')key='questionnaire_details';
    }else if(scheduleC){
      const group=fieldsetCaption(el),n=group.match(/^Education ([1-9]\d?)$/);
      const cols={'From (YYYY/MM)':'from_month','To (YYYY/MM)':'to_month','Name of institution':'institution','City and country/territory':'city_country','Type of certificate or diploma issued':'credential_type','Field of study':'field_of_study'};
      if(n&&cols[label])key='education.'+(Number(n[1])-1)+'.'+cols[label];
      else if(group==='Give the number of years of school you successfully completed for each of the following levels of education:')key=match(years,label);
    }else if(scheduleHistory){
      const group=fieldsetCaption(el),n=group.match(scheduleD?/^Personal history ([1-9]\d?)$/:scheduleE?/^Membership ([1-9]\d?)$/:scheduleF?/^Government positions ([1-9]\d?)$/:scheduleG?/^Military and paramilitary service ([1-9]\d?)$/:/^Address ([1-9]\d?)$/);
      const dates={'From (YYYY/MM)':'from_month','To (YYYY/MM)':'to_month'};
      const cols=scheduleD?{...dates,'Activity':'activity','City/town and country/territory':'city_country','Status in country or territory':'status','Name of company, employer, school, facility (as applicable)':'organization'}:
        scheduleE?{...dates,'Name of organization':'name','Type of organization':'organization_type','Activities and/or positions held within organization':'role','City and country/territory':'city_country'}:
        scheduleF?{...dates,'Country/territory and level of jurisdiction (national, regional, municipal)':'jurisdiction','Department/branch':'department_name','Activity and/or positions held':'role'}:
        scheduleG?{...dates,'Name of country or territory':'country','Branch of service, unit numbers and names of your commanding officers':'branch','Rank(s)':'rank','Reason for end of service':'reason_end','Dates and places of any active combat:':'combat_details'}:
        {...dates,'Street and number':'street','City or town':'city','Province, state or district':'region','Country or territory':'country','Postal code or zip code':'postal'};
      if(n&&cols[label]){
        if(historyEmpty){
          if(el.value&&!/^[_/\s-]+$/.test(el.value))return fail('Existing history entries conflict with the reviewed None answer.');
          continue;
        }
        key=(scheduleD?'personal':scheduleH?'addresses':noneTable)+'.'+(Number(n[1])-1)+'.'+cols[label];
        if(scheduleH&&cols[label]==='to_month'&&Number(n[1])===1&&!unlocked(el))extra={currentAddressEnd:true};
      }
    }else if(scheduleA){
      const found=scheduleMap.filter(([id,l])=>el.id===id&&label===l);
      if(found.length===1){key=found[0][2];if(['surname','given','dob','native_name'].includes(key))sourceForm='IMM 0008';}
    }else if(travelOwner){
      const group=fieldsetCaption(el);
      if(group==='Your full name'&&['Family name(s)','Given name(s)'].includes(label)){
        key=label==='Family name(s)'?'surname':'given';sourceForm='IMM 0008';
      }else{
        const n=group.match(/^Trip ([1-9]\d?)$/);
        const cols={'From (YYYY/MM)':'from_month','To (YYYY/MM)':'to_month','Destination (city, country)':'destination','Length (for example: 6 days)':'duration','Purpose of travel (for example: business)':'purpose'};
        if(n&&cols[label])key='travel.'+(Number(n[1])-1)+'.'+cols[label];
      }
    }else if(row){
      const col=match(row.cols,label);
      if(col)key=row.table+'.'+row.index+'.'+col;
    }else if(appDetails)key=match(applicationDetails,label);
    else if(appPersonal){
      const group=fieldsetCaption(el);
      const matches=personalMap.filter(([,l,g])=>label===l&&group===g);
      const exact=matches.filter(([id])=>el.id==='personalDetailsForm-'+id||el.name==='personalDetailsForm-'+id);
      // The same exact label can occur for both applicant and spouse.
      // Only a unique caption+group or matching observed semantic ID is safe.
      const item=exact.length===1?exact[0]:matches.length===1?matches[0]:null;
      key=item?.[3];
    }else if(appContact){
      const group=fieldsetCaption(el);
      if(group==='Current Mailing Address')key=match(mail,label);
      else if(contactGroup[group])key=contactGroup[group][label];
      else if(['Email address','E-mail address','Email'].includes(label)&&el.id==='Email')key='email';
    }
    else if(appPassport||appNational){
      const ids=appPassport?{passportNumber:['Passport/Travel document number','passport'],countryOfIssue:['Country of issue','passport_country'],issueDate:['Issue date (YYYY/MM/DD)','passport_issue'],expiryDate:['Expiry date (YYYY/MM/DD)','passport_expiry']}:
        {nationalIdentityNumber:['National identity document number','national_id_number'],countryOfIssue:['Country of Issue','national_id_country'],issueDate:['Issue date (YYYY/MM/DD)','national_id_issue'],expiryDate:['Expiry date (YYYY/MM/DD)','national_id_expiry']};
      const found=ids[el.id];
      const matches=Object.values(ids).filter(v=>v[0]===label);
      if(found&&found[0]===label)key=found[1];else if(matches.length===1)key=matches[0][1];
    }
    else if(appEducation){
      const group=fieldsetCaption(el);
      const education={'Highest level of education':['education_level_choice','select-one'],'Number of years of education in total':['education_total_years','text']};
      const occupation={'Current occupation':['occupation','text'],'Intended occupation':['intended_occupation','text']};
      const found=(group==='Education information'?education:group==='Occupation information'?occupation:{})[label];
      if(found&&el.type===found[1]&&person===(depOwner||'Principal applicant'))key=found[0];
    }
    else if(appLanguage){
      const group=fieldsetCaption(el);
      if(el.type==='select-one'&&group==='Native language/mother tongue'&&label==='Native language/mother tongue')key='mother_tongue';
      else if(el.type==='select-one'&&group==='Are you able to communicate in English and/or French?'&&label==='Language')key='language_ability';
      else if(el.type==='select-one'&&label==='Which language are you most at ease in?')key='language_ease';
    }
    else if(form==='IMM 0008'||profile)key=match(mailing?mail:single,label);
    else if(form==='IMM 5669'&&headings.some(h=>/years of (?:formal )?education/i.test(title(h))))key=match(years,label);
    if(!row&&!key&&!mailing&&!appEducation&&!appLanguage&&!scheduleC&&!scheduleHistory&&el.type==='select-one')key=simpleQuestion(label);
    if(!row&&!key&&!mailing&&!scheduleC&&!scheduleHistory&&['IMM 5406','IMM 5669','IMM 5562'].includes(form)&&groupTitle(el.closest(groups)||area).some(h=>who(title(h))===person)){
      const identity=match(single,label);
      if(['given','surname','dob'].includes(identity)){key=identity;sourceForm='IMM 0008';}
    }
    if(!key&&!appDetails&&!appPersonal&&!appContact&&!appPassport&&!appNational&&!appEducation&&!appLanguage&&!familyA&&!familyB&&!familyC&&!scheduleA&&!scheduleB&&!scheduleC&&!scheduleHistory&&!travelOwner&&unlocked(el)&&generic(label)&&!el.closest('[contenteditable=true]')){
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
    if(!key||!unlocked(el)&&!el.value&&el.required){blocked.push('Unavailable or unfamiliar field');continue;}
    if(fields.some(f=>f.person===person&&f.key===key))return fail('Duplicate field for one person. Check this page manually.');
    const slash=/^YYYY\/MM(?:\/DD)?$/i.test(el.placeholder||'');
    const declaredLimit=label.match(/maximum (\d{1,4}) characters/i);
    // Observed portal validators can be absent from HTML attributes.
    // Keep conservative live-verified defaults, and learn stricter limits
    // only from an exact field-associated warning in the current draft.
    const limitKey=form+'|'+key.replace(/\.\d+\./g,'.#.');
    const learned=req.lengthRules?.[limitKey];
    const observedLimit=scheduleC&&/^education\.\d+\.institution$/.test(key)?24:
      scheduleC&&/^education\.\d+\.credential_type$/.test(key)?17:
      scheduleD&&/^personal\.\d+\.activity$/.test(key)?21:
      scheduleD&&/^personal\.\d+\.organization$/.test(key)?27:
      scheduleH&&/^addresses\.\d+\.street$/.test(key)?100:
      key==='last_entry_place'?30:travelOwner&&/\.duration$/.test(key)?16:travelOwner&&/\.purpose$/.test(key)?31:0;
    const explicit=[el.maxLength>=0?el.maxLength:null,declaredLimit?Number(declaredLimit[1]):null,lengthLimit(el)||null,Number.isInteger(learned)&&learned>0&&learned<=5000?learned:null].filter(x=>x!==null);
    const limit=explicit.length?Math.min(...explicit,observedLimit||Infinity):observedLimit;
    fields.push({person,key,slash,limit,detectedLimit:lengthLimit(el),...extra,sourceForm,ongoing:!!row&&key.endsWith('.to')&&/blank = present/i.test(label),format:el.type,required:el.required||el.getAttribute('aria-required')==='true'||!!(familyA&&/(?:name|dob|birth_country|marital|address)$/.test(key)&&(!key.startsWith('family_partner_')||(req.roster||[]).some(p=>p.role==='Spouse / partner')))||!!(scheduleA&&!/(?:deceased_date|native_name)$/.test(key))||!!((familyB||familyC)&&!key.endsWith('.email'))||!!(scheduleC||scheduleHistory)});
    nodes.push(el);
  }
  if(appDetails&&!['correspondence_lang','interview_lang','interpreter_requested','intended_province',...(regionWaiting?[]:['intended_city'])].every(k=>fields.some(f=>f.key===k)))
    return fail('Application details controls are still loading or differ from the verified layout. No answers were changed.');
  if(regionWaiting&&!fields.some(f=>f.key===waitTrigger))return fail('The parent choice for the dependent menu is unavailable.');
  if(appContact&&!['mail_country','res_same','phone_region','phone_type','phone_country_code','phone_local_number','email_contact_answer'].every(k=>fields.some(f=>f.key===k)))
    return fail('Contact information controls are still loading or the field layout has changed. Wait for the complete contact section.');
  if(noneTable&&!fields.some(f=>f.key===noneTable+'_answer'))return fail('History None control unavailable or changed. No answers were changed.');
  if(scheduleHistory&&!historyEmpty){
    const table=scheduleD?'personal':scheduleH?'addresses':noneTable;
    const count=scheduleD||scheduleE?6:scheduleF?5:7;
    const groups=new Map();
    for(const f of fields.filter(f=>f.key.startsWith(table+'.'))){const n=Number(f.key.split('.')[1]);groups.set(n,(groups.get(n)||0)+1);}
    if(!groups.size||[...groups].some(([n,c])=>c!==count||n>=groups.size))return fail('History fields are missing or changed. No answers were changed.');
  }
  if(scheduleB&&!scheduleQuestions.every(x=>fields.some(f=>f.key===x[2])))return fail('The Schedule A questionnaire is still loading or differs from the verified questions.');
  if(appLanguage&&!['mother_tongue','language_ability','language_test_answer'].every(k=>fields.some(f=>f.key===k)))return fail('Language controls are still loading or differ from the verified layout.');
  if(appEducation&&!['education_level_choice','education_total_years','occupation','intended_occupation'].every(k=>fields.some(f=>f.key===k)))
    return fail('Education/occupation controls are still loading or differ from the verified layout. No answers were changed.');
  if(!hub&&!intro&&!rosterPage&&!travelChildEmpty&&!familyEmpty&&!fields.length){
    const section=headings.find(h=>h.matches('h2'));
    return fail('Unsupported section: '+form+' · '+(section?title(section):'unrecognized heading')+'. '+pageControls.length+' visible controls; no safe matches. No answers were changed.');
  }
  const actions=[];
  // On the observed IRCC digital form, Save and continue is a submit-type
  // HTML button. Admit only that exact control, in a route-verified digital
  // form, never a hub, declaration, or final application submit control.
  for(const e of all('a[href],button[type=button],button[type=submit],button:not([type])',area)){
    // The exact row-scoped candidate map already validates status, label,
    // button type and destination. Do not apply a second inconsistent matcher.
    const liveFormAction=liveHub&&hubActions.has(e);
    if(e.type==='submit'&&!liveFormAction&&!rosterButtons.has(e)&&(!verifiedForm||hub||!['Save and continue',...((travelChildEmpty||rosterFormComplete||depAllComplete)?['Complete and return to application']:[]),...((intro||depEditor&&(appPersonal||appEducation||appLanguage||appPassport||appNational))?['Continue']:[])].includes(title(e))))continue;
    if(!unlocked(e)||e.hasAttribute('download')||e.target&&e.target!=='_self'||e.hasAttribute('formaction')||e.hasAttribute('formtarget'))continue;
    const anchor=e.tagName==='A';
    if(anchor&&(route(e.href)!==draft||e.href===here))continue;
    let t=title(e);
    if(e.getAttribute('aria-label')&&norm(e.getAttribute('aria-label'))!==t&&!(depRoster&&rosterButtons.has(e))&&!liveFormAction)continue;
    let kind='',dest='',table='',owner='';
    if(rosterPage){
      if(rosterButtons.has(e))actions.push({kind:'person',dest:form,e,owner:rosterButtons.get(e),table:'',targetPath:depRoster?new URL(e.href).pathname:''});
      if((depRoster&&depAllComplete||rosterFormComplete)&&e.tagName==='BUTTON'&&title(e)==='Complete and return to application')actions.push({kind:'finish',dest:'Application forms',e,owner:'',table:''});
      continue; // No roster completion/declaration/submit button is exposed.
    }
    if(depEditor){
      // Live dependant wizard is a same-URL multi-step form. Intermediate
      // Continue buttons are not the final save. Never use its back links.
      const expected=depSection==='national'?'Save and continue':'Continue';
      if(!anchor&&title(e)===expected)actions.push({kind:'save',dest:'',e,owner:'',table:''});
      continue;
    }
    if(hub){
      if(liveHub){
        // Only the uniquely proved action for the exact digital form row.
        if(liveFormAction)actions.push({kind:'form',dest:'IMM '+hubActions.get(e),e,owner:'',table:''});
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
        table=t==='Add another'?(travelOwner?'travel':familyB?'children':familyC?'siblings':scheduleC?'education':scheduleD?'personal':scheduleH?'addresses':noneTable||''):match(explicitRows[form]||{},t)||'';
        if(table){
          owner=travelOwner||sectionOwner||ownerOf(e);
          if(owner&&fields.some(f=>f.person===owner&&(f.key.startsWith(table+'.')||f.family===table)))kind='add';
        }
      }
      if(anchor&&(/^(?:back to application(?: forms)?|return to application(?: forms)?|application forms)$/i.test(t)||
        verifiedForm&&t==='Go back'&&/^\/en\/(?:rep\/)?application\/case\/\d+$/.test(new URL(e.href).pathname)&&!new URL(e.href).search))kind='back';
      if(/^(?:next|next page|continue|next section)$/i.test(t))kind=anchor?'link':'next';
      if(!anchor&&(/^save and (?:continue|next)$/i.test(t)||depEditor&&t==='Continue'))kind='save';
      if(travelChildEmpty&&!anchor&&t==='Complete and return to application'){kind='finish';dest='Application forms';}
    }
    if(kind)actions.push({kind,dest,e,owner,table});
  }
  const contactEmailMatch=appContact&&req.contactEmail?all('header, [role=banner]').flatMap(h=>h.innerText.match(/Signed in as\s+[^\s]+/ig)||[]).some(x=>x.replace(/^Signed in as\s+/i,'').trim().toLowerCase()===req.contactEmail.trim().toLowerCase()):null;
  const accountEmailVisible=appContact&&all('header, [role=banner]').some(h=>/Signed in as\s+[^\s@]+@[^\s]+/i.test(h.innerText));
  const hubRefreshSafe=!!(liveHub&&!notice&&!all(controls,area).some(unlocked)&&
    ![...area.querySelectorAll('input[type=file]')].some(e=>e.files?.length)&&!all('form',area).length);
  const description={role,form,draft,observedUrl:here,hubDiagnostics,hubRefreshSafe,successNotice:!!(liveHub&&notice),fields,rosterPage,rosterPeople,hubReady,liveHub,personTerminal:!!(depEditor&&appNational||familyC||scheduleH),depRoster,depEditor,depSection,sectionOwner:depOwner||sectionOwner,personFormRef:formRef,sectionPath:depEditor?location.pathname:'',contactEmailMatch:accountEmailVisible?contactEmailMatch:null,regionWaiting,waitTrigger:regionWaiting?waitTrigger:'',waitDependent:regionWaiting?waitDependent:'',intro,blocked:blocked.length,actions:actions.map(({kind,dest,e,owner,table,targetPath})=>({kind,dest,owner,table,targetPath:targetPath||'',button:e.tagName==='BUTTON'}))};
  const structure=JSON.stringify(description),elements=layout(),attrs=fingerprint(elements);
  const getValue=e=>e.type==='checkbox'?(e.checked?'No':'Yes'):e.type==='radio'?Object.entries(radioPairs.get(e.closest('fieldset'))).find(([,r])=>r.checked)?.[0]||'':e.value;
  const values=()=>nodes.map(getValue);
  const hubStatusProof=()=>!liveHub||norm(area.innerText).toLowerCase().includes('application status: initiated')&&
    [...hubRows].every(([n,status])=>{
      const rs=authoritativeRows(n);
      return rs.length===1&&hubStatus(rs[0])===status;
    });
  const valid=()=>safe()&&roleOf()===role&&!critical()&&!validation()&&hubStatusProof()&&same(elements,layout())&&same(attrs,fingerprint(elements));
  if(req.operation==='dismissSuccess'){
    // A click on a toast is permitted only after a fresh inspection of the
    // exact authorized hub with the same pinned role/draft and no warning.
    if(!liveHub||!notice||req.draft!==draft||req.role!==role||!req.token||
       !previous||previous.token!==req.token||previous.here!==here||
       previous.structure!==structure||previous.until<performance.now()||
       !same(previous.elements,elements)||!same(previous.attrs,attrs)||!same(previous.values,values())||!valid()||
       !visible(notice.close)||!unlocked(notice.close))return fail('Success notification changed. Re-read the same overview; nothing was clicked.');
    notice.close.click();
    return {dismissed:true};
  }
  if(liveHub&&notice&&req.operation)return {error:'The successful update notification needs a fresh read.',code:'transition-wait',beforeAction:true};
  if(!req.token){
    const token=crypto.randomUUID();
    globalThis.__relayStep={token,here,structure,elements,attrs,values:values(),until:performance.now()+15000};
    return {...description,token};
  }
  if(!previous||previous.token!==req.token||previous.here!==here||previous.structure!==structure||previous.until<performance.now()||
      !same(previous.elements,elements)||!same(previous.attrs,attrs)||!same(previous.values,values())||!valid())
    return fail('The page changed. Check the current screen and resume.');
  // A refresh approval is read-only, document-bound and only available
  // for a stalled unique row with no editable/selected file controls.
  // The controller must still re-check the pinned tab before reloading.
  if(req.operation==='prepareHubRefresh'){
    const completed=Array.isArray(req.completedForms)?req.completedForms:[];
    if(!hubRefreshSafe||req.draft!==draft||req.role!==role||!completed.length||
      !completed.every(f=>hubReady.includes(f))||
      !['missing','disabled'].includes(hubDiagnostics[req.nextForm]?.reason))
      return fail('The overview is not safe to refresh; no navigation was attempted.');
    return {refreshAllowed:true};
  }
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
  let matched=0,changed=0,conflicts=[],blank=[],pending=[],verified=[],inherited=[],adapted=[],lengthAdapted=[],limitFailures={},repairs=new Map(),inheritedUnit=new Set(),legacyRepaired=new Set();
  // The portal can add display punctuation after an input event. Compare
  // only documented field-specific equivalents, not arbitrary strings or
  // IDs. No acceptance if a digit, date component or selected region differs.
  // Canadian address equivalence is narrowly scoped to known postal
  // representations. Never drop a house number, unit, or locality.
  const addressText=v=>String(v||'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
  const caProvince=v=>{
    const names={'alberta':'ab','british columbia':'bc','manitoba':'mb','new brunswick':'nb','newfoundland and labrador':'nl','nova scotia':'ns','northwest territories':'nt','nunavut':'nu','ontario':'on','prince edward island':'pe','quebec':'qc','saskatchewan':'sk','yukon':'yt'};
    const t=addressText(v);return names[t]||t;
  };
  // Ignore optional spacing around address separators only. This retains
  // every number, name, unit designator, separator and locality component.
  const streetPunctuation=v=>addressText(v).replace(/\s*([,;])\s*/g,'$1').replace(/([\p{L}\p{N}])\s*-\s*(?=[\p{L}\p{N}])/gu,'$1-');
  const caStreet=v=>{
    const suffix={street:'st',road:'rd',drive:'dr',avenue:'ave',boulevard:'blvd',crescent:'cres',court:'ct',lane:'ln',place:'pl',terrace:'terr',circle:'cir'};
    const direction={north:'n',south:'s',east:'e',west:'w'};
    return streetPunctuation(v).replace(/^(\w+)\s*-\s*(\d)/,'$1-$2').replace(/\b(street|st|road|rd|drive|dr|avenue|ave|boulevard|blvd|crescent|cres|court|ct|lane|ln|place|pl|terrace|terr|circle|cir)\.?(?:\s+(north|south|east|west|[nsew])\.?)?$/,(m,a,b)=>(suffix[a]||a)+(b?' '+(direction[b]||b):''));
  };
  const addressEqual=(col,a,b,canadian)=>{
    if(!addressText(a)||!addressText(b))return false;
    if(col==='street')return canadian?caStreet(a)===caStreet(b):streetPunctuation(a)===streetPunctuation(b);
    if(canadian&&col==='region')return caProvince(a)===caProvince(b);
    if(canadian&&col==='postal'){
      const canon=x=>/^[a-z]\d[a-z] ?\d[a-z]\d$/i.test(addressText(x))?addressText(x).replace(/ /g,''):'';
      return !!canon(a)&&canon(a)===canon(b);
    }
    return addressText(a)===addressText(b);
  };
  const sameAnswer=(i,actual,expected)=>{
    if(actual===expected)return true;
    const f=fields[i],k=f.key;
    if(scheduleC&&/^education\.\d+\.(?:institution|city_country)$/.test(k)){
      const canon=x=>String(x||'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
      if(canon(actual)&&canon(actual)===canon(expected))return true;
    }

    const linked=key=>fields.findIndex(x=>x.person===f.person&&x.key===key);
    const scope=(key,value)=>{const n=linked(key);return n>=0&&req.answers[n]===value&&getValue(nodes[n])===value;};
    const addressMatch=scheduleH&&k.match(/^addresses\.(\d+)\.(street|city|region|postal|country)$/);
    if(addressMatch){
      const [,row,col]=addressMatch,prefix='addresses.'+row+'.';
      const sibling=part=>linked(prefix+part);
      const country=sibling('country');
      const canadian=country>=0&&addressText(req.answers[country])==='canada'&&addressText(getValue(nodes[country]))==='canada';
      if(addressEqual(col,actual,expected,canadian))return true;
      // Section H's current street is a locked projection of the profile.
      // Accept its building-only representation only with explicit unit
      // evidence from the reviewed profile and matching locked siblings.
      const p=req.addressProfiles?.[i];
      if(row==='0'&&col==='street'&&canadian&&!unlocked(nodes[i])&&p&&
          ['unit','number','street','city','region','postal','country'].every(x=>addressText(p[x]))&&
          addressText(p.country)==='canada'&&
          caStreet(expected)===caStreet(p.unit+'-'+p.number+' '+p.street)&&
          caStreet(actual)===caStreet(p.number+' '+p.street)){
        const end=sibling('to_month');
        const consistent=['city','region','postal','country'].every(part=>{
          const j=sibling(part);
          return j>=0&&!unlocked(nodes[j])&&addressEqual(part,getValue(nodes[j]),req.answers[j],true)&&addressEqual(part,req.answers[j],p[part],true);
        });
        const month=x=>/^\d{4}[-/](?:0[1-9]|1[0-2])$/.test(x)?x.replace('/','-'):'';
        if(consistent&&end>=0&&!unlocked(nodes[end])&&fields[end].currentAddressEnd&&month(req.answers[end])&&month(getValue(nodes[end]))===month(req.answers[end])){
          inheritedUnit.add(i);return true;
        }
      }
      return false;
    }
    const contactNumbers={phone_local_number:['phone_region','phone_country_code'],alternate_number:['alternate_region','alternate_country_code'],fax_number:['fax_region','fax_country_code']};
    if(appContact&&contactNumbers[k]){
      const [region,code]=contactNumbers[k];
      const nanp=s=>/^(?:\d{10}|\d{3}-\d{3}-\d{4}|\(\d{3}\) ?\d{3}-\d{4}|\d{3} \d{3} \d{4})$/.test(s)?s.replace(/\D/g,''):'';
      // Both the intake and live form must agree on Canada/US +1.
      if(scope(region,'Canada/US')&&scope(code,'1')){
        const a=nanp(actual),b=nanp(expected);return !!a&&a===b;
      }
      return false;
    }
    if(k==='uci'){
      const uci=s=>/^(?:\d{8}|\d{10}|\d{4}-\d{4}|\d{2}-\d{4}-\d{4})$/.test(s)?s.replaceAll('-',''):'';
      const a=uci(actual),b=uci(expected);return !!a&&a===b;
    }
    if(/(?:^|\.)(?:dob|departure|return|passport_expiry|passport_issue|relationship_date|residence_from_date|residence_to_date|last_entry_date|national_id_issue|national_id_expiry|family_self_dob|family_partner_dob|family_mother_dob|family_father_dob|father_dob|mother_dob|father_deceased_date|mother_deceased_date)$/.test(k)){
      const iso=s=>/^\d{4}([-/])\d{2}\1\d{2}$/.test(s)?s.replaceAll('/','-'):'';
      const a=iso(actual),b=iso(expected);return !!a&&a===b&&Number.isFinite(Date.parse(a))&&new Date(a).toISOString().slice(0,10)===a;
    }
    if(/\.(?:from|to|from_month|to_month)$/.test(k)){
      const iso=s=>/^\d{4}[-/](?:0[1-9]|1[0-2])$/.test(s)?s.replaceAll('/','-'):'';
      const a=iso(actual),b=iso(expected);return !!a&&a===b;
    }
    return false;
  };
  const invalidField=e=>!e.validity.valid||e.getAttribute('aria-invalid')==='true'||e.classList.contains('ng-invalid');
  const blankOf=(e,f)=>!getValue(e)||f.slash&&/^[_/\s-]+$/.test(e.value)||
    e.type==='select-one'&&e.selectedIndex===0&&/^select(?: an option)?$/i.test(e.options[0]?.text.trim());
  // Field-aware representation engine. This function is intentionally pure:
  // candidate values come only from the reviewed source and verified
  // companion fields. No external model, arbitrary slicing or guessed data.
  function descriptiveVariants(key,value,context={}){
    const variants=[value];
    const add=v=>{if(v&&v!==value&&!variants.includes(v))variants.push(v);};
    const educationType=/^education\.\d+\.credential_type$/.test(key);
    const educationStudy=/^education\.\d+\.field_of_study$/.test(key);
    const institution=/^education\.\d+\.institution$/.test(key);
    const organization=/^personal\.\d+\.organization$/.test(key);
    const activity=/^personal\.\d+\.activity$/.test(key);
    const occupation=/^(?:occupation|intended_occupation)$/.test(key);
    const status=/^personal\.\d+\.status$/.test(key);
    const locality=/^(?:personal|education)\.\d+\.city_country$/.test(key)||/^travel\.\d+\.destination$/.test(key);
    const duration=/^travel\.\d+\.duration$/.test(key),purpose=/^travel\.\d+\.purpose$/.test(key);
    const entry=key==='last_entry_place';
    // Street addresses are factual records: use only reversible whitespace
    // and punctuation formatting. Do not remove a street word, landmark,
    // number, unit, building name, locality, or separator. Prefer the
    // original representation whenever it already fits.
    if(/^addresses\.\d+\.street$/.test(key)||key==='mail_street'){
      const spaced=value.trim().replace(/\s+/g,' ');add(spaced);
      const commas=spaced.replace(/\s*([,;])\s*/g,'$1');add(commas);
      const hyphens=spaced.replace(/([\p{L}\p{N}])\s*-\s*(?=[\p{L}\p{N}])/gu,'$1-');add(hyphens);
      add(commas.replace(/([\p{L}\p{N}])\s*-\s*(?=[\p{L}\p{N}])/gu,'$1-'));
      return variants;
    }

    if(![educationType,educationStudy,institution,organization,activity,occupation,status,locality,duration,purpose,entry].some(Boolean))return variants;
    const cleaned=value.trim().replace(/\s+/g,' ');
    add(cleaned);
    const plain=cleaned.replace(/\.$/,'');add(plain);
    // Build ordered word-level abbreviation alternatives. Words are
    // replaced only if complete tokens match, and numbers are preserved.
    function compact(text,words,join=false){
      let v=text;const active=Object.entries(words);
      for(const [pattern,replacement] of active){
        v=v.replace(new RegExp('\\b(?:'+pattern+')\\b','gi'),replacement);
        add(v);
      }
      if(join)add(v.replace(/\s*([&,/;])\s*/g,'$1'));
      return v;
    }
    const terms={personal:'Pers',support:'Supp',worker:'Wkr',human:'Hum',ergonomics:'Ergo',education:'Educ',engineering:'Eng',management:'Mgmt',administration:'Admin',technology:'Tech',information:'Info',science:'Sci',studies:'Stud',international:'Intl',business:'Bus',development:'Dev',communication:'Comm',communications:'Comms'};
    const jobWords={
      'full[ -]?time':'FT','part[ -]?time':'PT','physiotherapy':'Physio','physiotherapist':'Physio','assistant':'Asst',
      'supervisor':'Supv','technician':'Tech','technologist':'Technol','administrator':'Admin','administrative':'Admin',
      'coordinator':'Coord','representative':'Rep','specialist':'Spec','consultant':'Consult','manager':'Mgr',
      'management':'Mgmt','engineer':'Eng','engineering':'Eng','registered':'Reg','practical':'Prac','nurse practitioner':'NP',
      'self[ -]employed':'Self-emp','employment':'empl','program':'Prog','studies':'Stud','study':'Study',
      'training':'Train','services':'Svcs','approximately':'Approx','hours':'hrs','hour':'hr','week':'wk',
      'human':'Hum','ergonomics':'Ergo','education':'Educ','technology':'Tech','information':'Info','international':'Intl',
      'development':'Dev','communication':'Comm','communications':'Comms'
    };
    const orgWords={'incorporated':'Inc','corporation':'Corp','limited':'Ltd','company':'Co','university':'Univ','college':'Coll','institute':'Inst','institution':'Inst','international':'Intl','physiotherapy':'Physio','technology':'Tech','engineering':'Eng','management':'Mgmt','administration':'Admin','centre':'Ctr','center':'Ctr','hospital':'Hosp','association':'Assoc','services':'Svcs','and':'&'};
    if(educationType){
      const types={
        'ontario college certificate':['ON College Certificate','Ontario Coll Cert','ON College Cert.','ON Coll Cert'],
        'ontario college graduate certificate':['ON College Grad Cert','ON Coll Grad Cert'],
        'college graduate certificate':['College Grad Cert','Coll Grad Cert.'],
        'college certificate':['College Cert.'],
        'secondary school certificate':['Secondary Sch Cert','Sec School Cert.'],
        'higher secondary certificate':['Higher Sec Cert.','Higher Sec Cert'],
        'higher secondary school certificate':['Higher Sec Sch Cert','Higher Sec Sch Crt'],
        'high school diploma':['High Sch Diploma'],
        'postgraduate diploma':['Postgrad Diploma'],
        'post-graduate diploma':['Postgrad Diploma'],
        'graduate certificate':['Graduate Cert.'],
        'certificate of completion':['Completion Cert.']
      };
      for(const short of types[plain.toLowerCase()]||[])add(short);
      return variants;
    }
    if(educationStudy){
      const amp=plain.replace(/\band\b/gi,'&');add(amp);
      // Keep the previous compatible representation, including its spacing,
      // so previously verified saved values remain recognizable.
      const short=amp.replace(/\b[A-Za-z]+\b/g,w=>terms[w.toLowerCase()]||w);add(short);add(short.replace(/\s*&\s*/g,'&'));
      compact(amp,terms,true);return variants;
    }
    if(activity||occupation){
      const substitute=text=>text
        .replace(/\bpersonal support worker\b/gi,'PSW')
        .replace(/\bbachelor of physiotherapy\b/gi,'BPT')
        .replace(/\bregistered nurse\b/gi,'RN')
        .replace(/\blicensed practical nurse\b/gi,'LPN')
        .replace(/\bfull[ -]?time\b/gi,'FT')
        .replace(/\bpart[ -]?time\b/gi,'PT')
        .replace(/\bphysiotherapy\b/gi,'Physio')
        .replace(/\band\b/gi,'&');
      const abbreviated=substitute(plain);add(abbreviated);
      compact(abbreviated,jobWords,true);
      if(activity){
        // Activity is the job title/activity, not the hours or employer
        // field. Remove only explicitly delimited workload information,
        // or an independently known/explicitly named employer after a
        // job-time qualifier. All source detail stays in the intake.
        const noHours=plain.replace(/\s*\(\s*\d+(?:[–-]\d+)?\+?\s*(?:hrs?|hours)\s*\/\s*week\s*\)/gi,'');
        const employer=noHours.match(/^(.+?),\s*((?:full|part)[ -]?time),\s*(.+)$/i);
        const org=String(context.organization||'').trim();
        const explicitEmployer=employer&&(/\b(?:clinic|hospital|college|university|company|inc\.?|ltd\.?|corporation|centre|center|restaurant|employer|store|shop)\b/i.test(employer[3])||employer[3].toLowerCase()===org.toLowerCase());
        const activityOnly=explicitEmployer?employer[1]+', '+employer[2]:noHours;
        add(activityOnly);const noHoursShort=substitute(activityOnly);add(noHoursShort);compact(noHoursShort,jobWords,true);
        const job=activityOnly.match(/^(.+?),\s*(?:full|part)[ -]?time$/i);
        if(job){add(job[1]);compact(substitute(job[1]),jobWords,true);}
        // Exact activity patterns can use the occupation/study label and
        // omit incidental work setting; don't omit another distinct activity.
        if(/^self[ -]employed\s+physiotherapist,?\s*home visits$/i.test(plain)||/^self[ -]employed\s*\(physiotherapist\)\s*\(home visit\)$/i.test(plain))add('Self-emp Physio');
        if(/^newly arrived in (.+)$/i.test(plain))add(plain.replace(/^newly arrived in /i,'Newly arrived '));
        if(/^settling in (?:[^,]+),\s*(?:searching for work|seeking employment)(?:,\s*preparing for driving test and initial settlement activities)?$/i.test(plain))add('Settling/job search');
        if(/^part[ -]time home[- ]based physiotherapy services and actively seeking employment$/i.test(plain))add('PT Physio/job search');
        if(/^employed as (.+),\s*(full|part) time$/i.test(plain)){const m=plain.match(/^employed as (.+),\s*(full|part) time$/i);add(m[1]+', '+(m[2].toLowerCase()==='full'?'FT':'PT'));}
      }
      return variants;
    }
    if(institution||organization){
      // Remove only a geographic suffix that is separately supplied in
      // the exact linked city/country field, not an arbitrary name suffix.
      const loc=String(context.cityCountry||'').split(',').map(x=>x.trim()),parts=plain.split(',').map(x=>x.trim());
      const region=/^(?:AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|QC|SK|YT|Alberta|British Columbia|Manitoba|New Brunswick|Newfoundland and Labrador|Nova Scotia|Ontario|Prince Edward Island|Quebec|Saskatchewan)$/i;
      const sameText=(a,b)=>a&&b&&a.toLowerCase()===b.toLowerCase();
      let source=plain;const legacy=[];
      if(loc.length===2&&parts.length>=3&&parts.length<=4&&loc.every(Boolean)&&sameText(parts[1],loc[0])&&sameText(parts.at(-1),loc[1])&&(parts.length===3||loc[1]==='Canada'&&region.test(parts[2]))&&parts[0]){
        source=parts[0];add(source);
      }
      // A legacy education row may repeat its complete location cell
      // verbatim after the school name (including street and postcode).
      // Only separate an exact comma-delimited duplicate whose city and
      // country agree with the companion field. Preserve a named university
      // after the country as a second institution, using its supplied alias.
      if(institution&&context.institutionLocation&&loc.length===2){
        const partsOfLocation=String(context.institutionLocation).split(',').map(v=>v.trim().replace(/\s+/g,' '));
        const partsOfName=plain.split(',').map(v=>v.trim().replace(/\s+/g,' '));
        const n=partsOfLocation.length,start=partsOfName.length-n;
        const last=partsOfLocation.at(-1)||'';
        const tail=last.match(/^(India|Canada)\s+(.+?\b(?:University|College|Institute|Institution|Academy)(?:\s*\([A-Z]{2,8}\))?)$/i);
        const country=tail?tail[1]:last;
        const regionName=partsOfLocation.at(-2)||'';
        const india=/^(?:Andhra Pradesh|Assam|Bihar|Chandigarh|Delhi|Goa|Gujarat|Haryana|Himachal Pradesh|Jammu and Kashmir|Jharkhand|Karnataka|Kerala|Madhya Pradesh|Maharashtra|Odisha|Punjab|Rajasthan|Tamil Nadu|Telangana|Uttar Pradesh|Uttarakhand|West Bengal)(?:[ -]+\d{6})?$/i;
        const regional=country.toLowerCase()==='india'?india.test(regionName):country.toLowerCase()==='canada'?region.test(regionName):false;
        const city=regional?partsOfLocation.at(-3):n===2?partsOfLocation[0]:'';
        if(start>=1&&n>=2&&partsOfLocation.every(Boolean)&&partsOfLocation.every((v,i)=>sameText(v,partsOfName[start+i]))&&sameText(city,loc[0])&&sameText(country,loc[1])&&(!tail||regional)){
          const name=partsOfName.slice(0,start).join(', ');
          if(name){
            source=name+(tail?' / '+tail[2]:'');add(source);
            // An earlier saved school-only representation may omit the
            // affiliated university or a terminal number from a combined
            // name/address cell. These are REPAIR proofs only, never
            // candidates for new entry. Restore the richer reviewed value
            // only when the rest of this same education row verifies.
            if(tail&&/\b(?:University|College|Institute|Institution|Academy)\b/i.test(tail[2])){
              const prior=name.match(/^(.+?)\s+college of (physiotherapy|engineering|technology|education|nursing|medicine|science|business)$/i);
              if(prior){const words={physiotherapy:'Physio',engineering:'Eng',technology:'Tech',education:'Educ',nursing:'Nurs',medicine:'Med',science:'Sci',business:'Bus'};legacy.push(prior[1]+' '+words[prior[2].toLowerCase()]);}
              legacy.push(name);
            }
            const trailingNumber=name.match(/^(.+\b(?:school|college|institute))\s+(\d{1,5})$/i);
            // Numbered branches, hyphenated school identifiers and other
            // ambiguous names do not qualify. For a plain trailing number
            // immediately followed by an explicitly named street, recover
            // only by restoring the number in the fuller source candidate.
            if(!tail&&trailingNumber&&/\b(?:highway|road|rd|street|st|avenue|ave|lane|drive|dr)\b/i.test(partsOfLocation[0])&&!/\b(?:branch|number|no\.?|campus)\b/i.test(trailingNumber[1]))legacy.push(trailingNumber[1]);
            if(!tail&&/\bvidya\s*mandir$/i.test(name))legacy.push(name.replace(/\bvidya\s*mandir$/i,'Vidya'));
          }
        }
      }
      if(institution&&context.legacyRecovery)return legacy;
      compact(source,orgWords,true);
      if(institution)compact(source,{school:'Sch',college:'Coll',university:'Univ',institute:'Inst'},true);
      // Named school types can use conventional, reversible abbreviations
      // while preserving brand, proper-name words, campus and school number.
      if(institution){
        const shortSchool=source.replace(/\bhigh school\b/gi,'HS').replace(/\bsecondary school\b/gi,'Sec Sch').replace(/\bprimary school\b/gi,'Primary Sch').replace(/\bvidya\s*mandir\b/gi,'V.M.');
        add(shortSchool);compact(shortSchool,{...orgWords,school:'Sch',college:'Clg'},true);
        if(/\bvidya\s*mandir\b/i.test(source))add(source.replace(/\bvidya\s*mandir\b/gi,'VM'));
      }
      // Some legacy intakes put a list of non-employer activities in this
      // field. Compact ONLY a fully understood list: do not discard a
      // school, employer, negative, qualifier or an unknown activity.
      if(organization){
        const labels=[
          [/^(?:settling in|settling|settlement|initial settlement activities)$/i,'Settling'],
          [/^(?:studying|study)$/i,'study'],
          [/^(?:self study|self-study)$/i,'self-study'],
          [/^(?:seeking employment|seeking work|looking for work|searching for work|job searching|job search|looking for employment)$/i,'job search'],
          [/^(?:unemployed|unemployment)$/i,'unemployed'],
          [/^(?:parental leave|maternity leave|paternity leave)$/i,null],
          [/^(?:retired|retirement)$/i,'retired']
        ];
        const clauses=source.split(/\s*(?:[,;/]|\band\b|&)\s*/i).filter(Boolean);
        const tokens=clauses.map(c=>{const found=labels.find(([re])=>re.test(c));return found?(found[1]||c.toLowerCase()):'';});
        if(clauses.length>=2&&tokens.every(Boolean)&&new Set(tokens).size===tokens.length){
          add(tokens.join('/'));add(tokens.join('/').replace(/job search/g,'job srch'));
        }
      }
      // A named institution may use a literal acronym supplied in the
      // reviewed intake for that same exact name; no invented initials.
      // For compound organizations keep EVERY named institution, including
      // when two schools, a clinic and a training hospital share one row.
      const institutionWord=/\b(?:university|college|institute|institution|hospital|centre|center|school|academy|association|company|foundation)\b/i;
      const tightWords={'physiotherapy':'Physio','college':'Clg','hospital':'Hsp','university':'Univ','school':'Sch','institute':'Inst','international':'Intl','centre':'Ctr','center':'Ctr','association':'Assoc','academy':'Acad','medical':'Med','rehabilitation':'Rehab','technology':'Tech','engineering':'Eng','administration':'Admin','management':'Mgmt','services':'Svcs','and':'&'};
      const baseName=t=>t.trim().replace(/\s+/g,' ');
      const initials=t=>baseName(t).split(/\s+/).filter(w=>!(/^(?:of|the|for|and|&)$/i.test(w))).map(w=>w[0]||'').join('').toUpperCase();
      const partsOf=source.split(/\s*[,/]\s*/).map(baseName);
      if(partsOf.length&&partsOf.length<=4&&partsOf.every(t=>institutionWord.test(t))){
        const partsFull=partsOf.map(t=>{
          const suffix=t.match(/^(.+?)\s*\(([A-Z]{2,8})\)$/);
          const name=suffix&&initials(suffix[1])===suffix[2]?suffix[1]:t;
          const verified=suffix&&name!==t?suffix[2]:(context.organizationAliases||[]).find(x=>typeof x?.name==='string'&&typeof x?.short==='string'&&baseName(x.name).toLowerCase()===name.toLowerCase()&&initials(name)===x.short&&/^[A-Z]{2,8}$/.test(x.short))?.short;
          // Reorder only these predictable occupational college descriptors
          // to their equivalent short title. Proper-name words stay intact.
          let short=name.replace(/\bcollege of (physiotherapy|engineering|technology|education|nursing|medicine|science|business)\b/gi,(_,word)=>({physiotherapy:'Phys',engineering:'Eng',technology:'Tech',education:'Educ',nursing:'Nurs',medicine:'Med',science:'Sci',business:'Bus'})[word.toLowerCase()]+' Clg');
          // Join already-present single-letter initials only in institution
          // names. Do not initialize an individual's or organization's name.
          short=short.replace(/\b(?:[A-Z]\.?\s+){1,4}[A-Z]\.?(?=\s|$)/g,m=>m.replace(/[.\s]/g,''));
          for(const [word,abbr] of Object.entries(tightWords))short=short.replace(new RegExp('\\b(?:'+word+')\\b','gi'),abbr);
          // Use PT only in an explicitly named physiotherapy college
          // descriptor, not to infer an occupation or part-time status.
          const tighter=short.replace(/\bPhys Clg\b/g,'PTClg');
          return {name,short,tighter,alias:verified||''};
        });
        add(partsFull.map(p=>p.alias||p.name).join('/'));
        add(partsFull.map(p=>p.alias||p.short).join('/'));
        add(partsFull.map(p=>p.alias||p.short).join(','));
        if(institution)add(partsFull.map(p=>p.alias||p.tighter).join('/'));
      }
      // A numbered/name corporation explicitly followed by its parenthetical
      // operating name identifies a company in its own right. Do not drop
      // one of two slash/comma-separated institutions or a person's name.
      if(organization){
        const legal=source.match(/^(.+?\b(?:Inc\.?|Ltd\.?|Corp\.?|Limited|Corporation|Incorporated|LLC))\s*\(([^()]+)\)$/i);
        if(legal&&/\b(?:clinic|hospital|centre|center|company|store|restaurant|college|university)\b/i.test(legal[2]))add(legal[1]);
        const businessWord=/\b(?:clinic|hospital|centre|center|company|inc\.?|ltd\.?|corporation|restaurant|pizza|caf[eé]|shop|store)\b/i;
        const companyAndName=source.match(/^(.+?),\s*(\p{Lu}[\p{L}'’.-]+(?:\s+\p{Lu}[\p{L}'’.-]+){1,4})$/u);
        // The field expressly asks for the company OR employer. A stated
        // business and additional personal name can use the exact business
        // name; never shorten the individual's actual name.
        if(companyAndName&&businessWord.test(companyAndName[1])&&!businessWord.test(companyAndName[2]))add(companyAndName[1]);
        const namedEmployer=String(context.activity||'').match(/^(.+?),\s*(?:full|part)[ -]?time(?:\s*\([^)]*\))?,\s*(.+)$/i);
        const peopleOnly=source.split(/\s*(?:\band\b|&)\s*/i).every(t=>/^\p{Lu}[\p{L}'’.-]+(?:\s+\p{Lu}[\p{L}'’.-]+){1,4}$/u.test(t));
        if(namedEmployer&&peopleOnly&&!businessWord.test(source)&&!institutionWord.test(source)&&businessWord.test(namedEmployer[2]))add(namedEmployer[2].trim().replace(/\.$/,''));

      }
      return variants;
    }
    if(status){
      // Status wording may be compacted, but dates, distinct statuses and
      // qualifications are preserved. Never silently relabel maintained
      // status as worker, or a pending application as an issued permit.
      const statusWords={'post[ -]graduation work permit':'PGWP','spousal open work permit':'SOWP','open work permit':'OWP','application':'appl','maintained status':'maintained','client[- ]reported':'reported','reported':'rpt','permit':'pmt','approximately':'approx'};
      compact(plain,statusWords,true);
      const pending=plain.match(/^(PGWP|SOWP|OWP) application\s*\/\s*maintained status$/i);
      if(pending){add(pending[1].toUpperCase()+' appl/maintained');add(pending[1].toUpperCase()+' appl/maint.');add(pending[1].toUpperCase()+' app/maint');}
      // Status field asks status, not the exact day on which it changed.
      // Where the source explicitly supplies consecutive statuses, express
      // the exact status sequence in that field. No change to the underlying
      // dated history, which is retained for the applicant's review.
      const adjacent=(a,b)=>{const x=Date.parse(a),y=Date.parse(b);return Number.isFinite(x)&&Number.isFinite(y)&&new Date(x).toISOString().slice(0,10)===a&&new Date(y).toISOString().slice(0,10)===b&&y-x===86400000;};
      const transition=plain.match(/^(PGWP|SOWP|OWP) application\s*\/\s*maintained status to (\d{4}-\d{2}-\d{2});\s*(PGWP|SOWP|OWP) from (\d{4}-\d{2}-\d{2})$/i);
      if(transition&&transition[1].toUpperCase()===transition[3].toUpperCase()&&adjacent(transition[2],transition[4])){
        const code=transition[1].toUpperCase();add(code+' appl/maint;'+code);add('Maintained then '+code);add('Maintained/'+code);add("Maint'd/"+code);
      }
      const reported=plain.match(/^client[- ]reported maintained status until (\d{4}-\d{2}-\d{2});\s*(PGWP|SOWP|OWP) from (\d{4}-\d{2}-\d{2})$/i);
      if(reported&&adjacent(reported[1],reported[3])){const code=reported[2].toUpperCase();add('Rpt maintained/'+code);add('Rpt maint./'+code);add('Rpt maint/'+code);}
      const reversed=plain.match(/^(PGWP|SOWP|OWP) then client[- ]reported maintained status$/i);
      if(reversed){const code=reversed[1].toUpperCase();add(code+'/rpt maintained');add(code+'/rpt maint.');add(code+'/rpt maint');}
      return variants;
    }
    if(locality){
      add(plain.replace(/,\s+/g,','));
      // Recognize a previously saved town/locality explicitly present next
      // to the district in the reviewed Indian location. Never invent
      // geography, and don't select an alternate locality for a blank field.
      if(context.existingOnly&&/^education\.\d+\.city_country$/.test(key)&&context.institutionLocation){
        const p=String(context.institutionLocation).split(',').map(v=>v.trim());
        const m=plain.match(/^([^,]+),\s*India$/i);
        const region=/^(?:Andhra Pradesh|Assam|Bihar|Chandigarh|Delhi|Goa|Gujarat|Haryana|Himachal Pradesh|Jammu and Kashmir|Jharkhand|Karnataka|Kerala|Madhya Pradesh|Maharashtra|Odisha|Punjab|Rajasthan|Tamil Nadu|Telangana|Uttar Pradesh|Uttarakhand|West Bengal)(?:[ -]+\d{6})?$/i;
        const localityName=p.at(-4)||'';
        if(m&&p.length>=4&&/^India$/i.test(p.at(-1))&&region.test(p.at(-2))&&p.at(-3)?.toLowerCase()===m[1].toLowerCase()&&
           /^[\p{L}][\p{L}\p{M}.'() -]{1,60}$/u.test(localityName)&&! /\b(?:near|opp(?:osite)?|road|rd|street|st|highway|lane|drive|avenue|circle|bridge|building|house|school|college|university|hospital|society|apartment|unit|floor)\b/i.test(localityName)){
          add(localityName+', India');add(localityName+',India');
        }
      }
      const countries={'United States of America':'USA','United States':'USA','United Kingdom':'UK','United Arab Emirates':'UAE'};
      const m=plain.match(/^(.+),\s*([^,]+)$/);
      if(m&&countries[m[2]]){add(m[1]+', '+countries[m[2]]);add(m[1]+','+countries[m[2]]);}
      return variants;
    }
    if(duration){add(plain.replace(/^approximately\s+/i,'Approx. ').replace(/\bhours\b/gi,'hrs').replace(/\bminutes\b/gi,'mins'));return variants;}
    if(purpose){const m=plain.match(/^Family visit\s*[-–;:]\s*((?:grandfather|grandmother|father|mother|brother|sister|aunt|uncle|cousin)[’']s\s+.+)$/i);if(m)add('Visit for '+m[1].toLowerCase().replace(/[’‘]/g,"'"));return variants;}
    if(entry){const airports={'Toronto Pearson International Airport':'Toronto Pearson Airport','Vancouver International Airport':'Vancouver Airport','Montréal-Trudeau International Airport':'Montréal-Trudeau Airport'};add(airports[value]);}
    return variants;
  }
  for(const [i,f] of fields.entries()){
    const el=nodes[i],raw=req.answers[i];
    let empty=blankOf(el,f);
    if(el.type==='checkbox'&&['travel_answer','org_answer','gov_answer','mil_answer'].includes(f.key)&&raw==='No'&&!el.checked){
      const tripNodes=nodes.filter((n,j)=>fields[j].key.startsWith(f.key.replace('_answer','.')));
      if(tripNodes.some(n=>n.value&&!/^[_/\s-]+$/.test(n.value))){conflicts.push(i);continue;}
      empty=true;
    }
    if(!raw){
      if(!empty||f.required||req.missing.includes(i))blank.push(i);else skipped.push(i);
      continue;
    }
    let v=raw;
    if(f.key==='citizenship'&&/[,;|/]/.test(v)){blank.push(i);continue;}
    if(el.type==='checkbox'){if(!['Yes','No'].includes(v)){blank.push(i);continue;}}else if(el.type==='radio'){
      if(!(f.radioChoices||['Yes','No']).includes(v)){blank.push(i);continue;}
    }else if(el.type==='select-one'){
      const provinces={Alberta:'AB','British Columbia':'BC',Manitoba:'MB','New Brunswick':'NB','Newfoundland and Labrador':'NL','Nova Scotia':'NS','Northwest Territories':'NT',Nunavut:'NU',Ontario:'ON','Prince Edward Island':'PE',Quebec:'QC',Saskatchewan:'SK',Yukon:'YT'};
      const canonical=x=>{let t=String(x||'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
        if(f.key==='education_level_choice')t=t.replace(/[’‘]/g,"'").replace(/\s*[–—-]\s*/g,'-');
        return t;};
      let allowed=[v];
      if(['intended_province','mail_region'].includes(f.key))allowed.push(provinces[v],...Object.keys(provinces).filter(k=>provinces[k]===v));
      if(f.key==='intended_city'){
        const parent=fields.findIndex(x=>x.person===f.person&&x.key==='intended_province');
        const stated=req.answers[parent],code=provinces[stated]||Object.values(provinces).find(p=>p===stated),full=Object.keys(provinces).find(p=>provinces[p]===code);
        // Accept a province suffix only if it is the same verified province.
        // Never strip arbitrary suffixes, and never choose among two matches.
        if(parent>=0&&code&&getValue(nodes[parent])&&nodes[parent].selectedOptions?.length&&
           [code,full].some(p=>canonical(p)===canonical(nodes[parent].selectedOptions[0].text))){
          if(!v.includes(','))allowed.push(v+', '+code,v+', '+full);
        }
      }
      if(f.key==='gender'){const g={Female:'F Female',Male:'M Male',Unknown:'U Unknown','Another gender':'X Another gender'};allowed.push(g[v],...Object.keys(g).filter(k=>g[k]===v));}
      if(f.key==='marital'&&v==='Annulled')allowed.push('Annulled Marriage');
      const accepted=new Set(allowed.filter(Boolean).map(canonical));
      const opts=[...el.options].filter(o=>{
        if(!o.value)return false;
        if(accepted.has(canonical(o.text)))return true;
        if(['passport_country','national_id_country'].includes(f.key)){
          const coded=o.text.trim().match(/^[A-Z]{3}\s+\(([^()]+)\)$/);
          return !!coded&&accepted.has(canonical(coded[1]));
        }
        return false;
      });
      if(opts.length!==1||[...el.options].filter(o=>o.value===opts[0].value).length!==1){blank.push(i);continue;}
      // A disabled SELECT inherits its saved answer from an earlier profile.
      // Read back a unique exact choice, without trying to unlock or change it.
      // Disabled options/groups are acceptable for verification only, never entry.
      const target=opts[0];
      if(empty&&(target.disabled||target.closest('optgroup')?.disabled||!unlocked(el))){blank.push(i);continue;}
      if(target.text.trim()!==v)adapted.push(i);
      v=target.value;
    }else if((travelOwner||scheduleC||scheduleHistory)&&/\.(?:from_month|to_month)$/.test(f.key)){
      if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(v)){blank.push(i);continue;}
      v=v.replace('-','/');adapted.push(i);
    }else if(/(?:^|\.)(?:dob|departure|return|from|to|passport_expiry|passport_issue|relationship_date|residence_from_date|residence_to_date|last_entry_date|national_id_issue|national_id_expiry|family_self_dob|family_partner_dob|family_mother_dob|family_father_dob|father_dob|mother_dob|father_deceased_date|mother_deceased_date)$/.test(f.key)){
      const month=/\.(?:from|to)$/.test(f.key),fmt=month?'YYYY-MM':'YYYY-MM-DD';
      if(!(month?/^\d{4}-(0[1-9]|1[0-2])$/:/^\d{4}-\d{2}-\d{2}$/).test(v)||
        !month&&(Number.isNaN(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)||
        !(el.type===(month?'month':'date')||el.type==='text'&&[fmt,fmt.replaceAll('-','/')].includes(el.placeholder))){
        blank.push(i);continue;
      }
      if(f.slash){v=v.replaceAll('-','/');adapted.push(i);}
    }else if(el.type==='month'||el.type==='date'||el.type==='number'&&!/^\d+$/.test(v)){blank.push(i);continue;}
    // One recovery path for supported descriptive fields across all forms.
    // Use known or live-discovered limits; on restart also recognize an
    // already saved equivalent even when the warning is no longer visible.
    if(el.type==='text'||el.tagName==='TEXTAREA'){
      const siblingIndex=col=>{const k=f.key.replace(/\.[^.]+$/,'.'+col);return fields.findIndex(x=>x.person===f.person&&x.key===k);};
      const sibling=col=>req.answers[siblingIndex(col)]||'';
      const context={cityCountry:sibling('city_country'),organization:sibling('organization'),activity:sibling('activity'),organizationAliases:req.organizationAliases?.[i]||[],institutionLocation:req.institutionLocations?.[i]||'',existingOnly:!empty};
      const variants=descriptiveVariants(f.key,v,context);
      // Resume a known older school representation only on a proven same
      // row. The fuller replacement restores the source's identifier/number
      // rather than treating an incomplete old answer as fully verified.
      if(scheduleC&&/^education\.\d+\.institution$/.test(f.key)&&!empty&&unlocked(el)&&req.operation==='fill'){
        const normName=z=>String(z).normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
        const prior=getValue(el),older=descriptiveVariants(f.key,v,{...context,legacyRecovery:true});
        const sameRow=['from_month','to_month','city_country','credential_type','field_of_study'].every(col=>{
          const j=siblingIndex(col);
          if(j<0||!req.answers[j]||blankOf(nodes[j],fields[j])||invalidField(nodes[j]))return false;
          const actual=getValue(nodes[j]),expected=req.answers[j];
          return sameAnswer(j,actual,expected)||descriptiveVariants(fields[j].key,expected,{institutionLocation:req.institutionLocations?.[j]||'',existingOnly:true}).some(x=>normName(x)===normName(actual));
        });
        const fuller=variants.find(x=>x&&(!f.limit||x.length<=f.limit));
        if(fuller&&sameRow&&older.some(x=>normName(x)===normName(prior))&&normName(fuller)!==normName(prior)&&
           !variants.some(x=>normName(x)===normName(prior)&&(!f.limit||x.length<=f.limit))){
          repairs.set(i,prior);pending.push([i,fuller]);adapted.push(i);legacyRepaired.add(i);continue;
        }
      }
      if(variants.length>1){
        const acceptable=variants.filter(x=>!f.limit||x.length<=f.limit);
        const prior=getValue(el);
        const compatiblePrior=acceptable.includes(prior)||scheduleC&&/^education\.\d+\.(?:institution|city_country)$/.test(f.key)&&acceptable.some(x=>x.trim().replace(/\s+/g,' ').toLowerCase()===prior.trim().replace(/\s+/g,' ').toLowerCase());
        if(!empty&&compatiblePrior&&(!f.limit||prior.length<=f.limit)&&!invalidField(el)){
          v=prior;if(v!==raw){adapted.push(i);lengthAdapted.push(i);}
        }else if(f.limit&&v.length>f.limit&&acceptable.length){
          v=acceptable[0];adapted.push(i);lengthAdapted.push(i);
          if(!empty&&variants.includes(prior)&&prior.length>f.limit&&unlocked(el)){
            repairs.set(i,prior);pending.push([i,v]);continue;
          }
        }
      }
    }
    if(f.key==='uci'&&/^\d{4}-\d{4}$|^\d{2}-\d{4}-\d{4}$/.test(v)){v=v.replaceAll('-','');adapted.push(i);}
    if(f.limit>0&&v.length>f.limit&&!(scheduleH&&!empty&&!unlocked(el)&&sameAnswer(i,getValue(el),v)&&!invalidField(el))){blank.push(i);limitFailures[i]=f.limit;continue;}
    if(!empty){
      if(!sameAnswer(i,getValue(el),v))conflicts.push(i);else if(invalidField(el)){blank.push(i);if(f.limit&&getValue(el).length>f.limit)limitFailures[i]=f.limit;}else{matched++;verified.push(i);if(getValue(el)!==v)adapted.push(i);if(!unlocked(el))inherited.push(i);}
    }else if(!unlocked(el)||(f.limit>0&&v.length>f.limit)||/[\x00-\x1f]/.test(v)){
      blank.push(i);if(f.limit>0&&v.length>f.limit)limitFailures[i]=f.limit;
    }else pending.push([i,v]);
  }
  const result=()=>({matched,changed,conflicts,blank,verified,inherited,inheritedUnit:[...inheritedUnit].filter(i=>verified.includes(i)),limitFailures,legacyRepaired:[...legacyRepaired].filter(i=>verified.includes(i)),lengthRepaired:[...repairs.keys()].filter(i=>verified.includes(i)&&!legacyRepaired.has(i)),adapted:[...new Set(adapted)].filter(i=>verified.includes(i)),lengthAdapted:[...new Set(lengthAdapted)].filter(i=>verified.includes(i)),skipped,empty:pending.map(x=>x[0])});
  // A genuinely missing source answer in Section D should not prevent
  // other independently verified fields from being entered in the draft.
  // Never fill around a conflicting existing value or incompatible format.
  // The controller still pauses before Save, and a move with any blank
  // source answer is rejected by this same guard.
  const partialHistory=req.operation==='fill'&&scheduleD&&blank.length>0&&
    blank.every(i=>req.missing.includes(i)&&!req.answers[i]&&blankOf(nodes[i],fields[i]));
  if(conflicts.length||blank.length&&!partialHistory||req.operation==='compare')return result();
  // The live dependant wizard persisted values entered with an ordinary
  // focus/input/change/blur sequence. A DOM value alone is not proof that its
  // form model has committed the control. Complete the visible control's
  // normal focus lifecycle (including date masks) before checking readback.
  const fieldFocusEvent=(e,type,move)=>{
    let seen=false;
    const heard=()=>{seen=true;};
    e.addEventListener(type,heard,{once:true});
    try{move();}finally{e.removeEventListener(type,heard);}
    // The side panel can own window focus, so a native focus/blur call may
    // not deliver the corresponding event to the input. Forward that
    // standard DOM event once in this case, never twice.
    if(!seen&&e.isConnected)e.dispatchEvent(new FocusEvent(type,{bubbles:false}));
  };
  const focusField=e=>{fieldFocusEvent(e,'focus',()=>e.focus({preventScroll:true}));return e.isConnected&&visible(e)&&unlocked(e)&&safe();};
  const finishField=e=>{if(e.isConnected)fieldFocusEvent(e,'blur',()=>e.blur());};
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
      if(!valid()||!unlocked(e)||!(blankOf(e,fields[i])||repairs.has(i)&&getValue(e)===repairs.get(i)||e.type==='checkbox'&&!e.checked&&v==='No'))return {...result(),interrupted:true};
      if(e.type==='checkbox'){
        if(v!=='No'||e.checked)return {...result(),interrupted:true};
        if(!focusField(e))return {...result(),interrupted:true};e.click();finishField(e);if(getValue(e)!==v)return {...result(),interrupted:true};
        verified.push(i);changed++;if(!valid())return {...result(),layoutChanged:true};continue;
      }
      if(e.type==='radio'){
        const chosen=radioPairs.get(e.closest('fieldset'))[v];
        if(!chosen||!unlocked(chosen))return {...result(),interrupted:true};
        if(!focusField(chosen))return {...result(),interrupted:true};chosen.click();finishField(chosen);
        if(getValue(e)!==v)return {...result(),interrupted:true};
        verified.push(i);changed++;if(!valid())return {...result(),layoutChanged:true};continue;
      }
      const setter=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value')?.set;
      if(!setter)return {...result(),interrupted:true};
      if(!focusField(e))return {...result(),interrupted:true};
      setter.call(e,v);
      e.dispatchEvent(new Event('input',{bubbles:true}));
      e.dispatchEvent(new Event('change',{bubbles:true}));
      finishField(e);
      if(!sameAnswer(i,e.value,v)){return {...result(),interrupted:true,rejected:i,rejection:'readback'};}
      const learned=lengthLimit(e);
      if(learned&&e.value===v&&v.length>learned)
        return {...result(),lengthRecovery:{index:i,limit:learned},interrupted:true};
      if(invalidField(e))return {...result(),interrupted:true,rejected:i,rejection:'validation'};
      if(e.value!==v)adapted.push(i);
      verified.push(i);changed++;
      if(!regionWaiting&&!valid())return {...result(),layoutChanged:true};
    }
    if(regionWaiting)return {...result(),rescan:true};
    return {...result(),interrupted:!valid()};
  }
  if(req.operation!=='move')return fail('Unknown step.');
  const action=actions[req.index];
  if(nodes.some((e,i)=>!blankOf(e,fields[i])&&invalidField(e)))return fail('A field still fails portal validation. Check the highlighted field before continuing; no navigation was attempted.');
  if(!action||!valid()||regionWaiting||blocked.length||!unlocked(action.e)||!visible(action.e)||
     (req.readOnly&&action.e.tagName!=='A')||(!req.allowSave&&['save','finish'].includes(action.kind))||
     (action.kind==='add'&&(!req.allowAdd||req.addTable!==action.table||req.addOwner!==action.owner))||
     (!req.readOnly&&action.kind==='back')||(!req.readOnly&&pending.length))
    return fail('The verified navigation control is not ready; no navigation was attempted.');
  if(action.e.tagName==='A'){
    if(route(action.e.href)!==draft)return fail('Link leaves this draft.');
    // Preserve Angular/router event handling and its own save lifecycle.
    // Forced location.assign performs a document unload and can discard the unsaved draft.
    action.e.click();
  }else{
    // Move focus to the real navigation button like an ordinary user click.
    // If this commits/changes a previously inspected answer, do not navigate
    // until the controller re-verifies the screen.
    action.e.focus({preventScroll:true});
    if(!valid()||!same(previous.values,values())||!unlocked(action.e))return fail('The page changed when the save control received focus. Current entries were not discarded.');
    action.e.click();
  }
  return {moved:true};
}
