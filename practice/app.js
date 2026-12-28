// Local companion, independent of the installed browser extension.
// This document will run only from a local file in a top-level browser tab.
const root=isEmbedded?document.createElement('div'):document.getElementById('root');
let leave=null,clearAll=null;
if(window.self!==window.top||window.location.protocol!=='file:'||!window.crypto?.subtle||!window.crypto.randomUUID||!Element.prototype.checkVisibility){
  root.innerHTML='<div class="noscript">Download this HTML file and open it directly from your device in current desktop Chrome. Embedded previews and hosted copies cannot open a case.</div>';
  return;
}
const $=id=>root.querySelector('#'+id);
const esc=s=>String(s??'').replace(/[&<>"']/g,t=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[t]));
const mini=(s)=>'<span class="mini">'+esc(s)+'</span>';
const I={
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
 arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
 file:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 12h8m-8 4h5"/>',
 tick:'<path d="m5 12 4 4 10-10"/>',
 down:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
 play:'<path d="m7 4 13 8-13 8Z"/>',
 clear:'<path d="M6 6l12 12M6 18 18 6"/>',
 activity:'<path d="M2 12h5l3-9 4 18 3-9h5"/>',
 pause:'<path d="M8 4v16M16 4v16"/>',
 repeat:'<path d="M3 11a9 9 0 1 1 3 8M3 5v6h6"/>',
};
const icon=k=>'<svg class="icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+I[k]+'</svg>';
const btn=(action,label,cls='',glyph='')=>'<button type="button" id="'+action+'" class="btn '+cls+'">'+(glyph?icon(glyph):'')+esc(label)+'</button>';
const logo='<img class="brand" alt="ImmiRelay" src="'+BRAND['ImmiRelay-Primary']+'">';
const header=(loaded=false)=>'<header><div class="wrap top">'+logo+'<span class="bar"></span><span class="subbrand">Portal Copilot</span><span class="flex"></span><span class="secure">'+icon('lock')+'Offline only</span>'+(loaded&&isEmbedded?btn('returnHome','Back to intake','small'):'')+(loaded?btn('clear','Clear case','small','clear'):'')+'</div></header>';
const footer='<footer class="wrap"><span>ImmiRelay by Flownex &nbsp; · &nbsp; Portal Copilot 0.11.1</span><span>Local practice only &nbsp; · &nbsp; No IRCC connection</span></footer>';
const forms=PRAgent.forms;
const names=['Generic application','Additional family information','Schedule A','Travel history'];
const descriptions=['Identity, passports, contact and status','Parents, siblings and children','Education, activities and address history','Travel answers and individual trips'];
const formName=f=>names[forms.indexOf(f)];
const keysFor={
  identity:{surname:'Your last name on your passport', given:'Please enter your first and middle names',native_name:'Full name in native script',dob:'Date of birth',uci:'UCI',gender:'Sex',height:'Height (cm)',eyes:'Eye colour',citizenship:'Country of citizenship',marital:'Current marital status'},
  documents:{passport:'Passport number',passport_country:'Passport issuing country',passport_issue:'Passport issue date',passport_expiry:'Passport expiry date',national_id:'Do you have a national identity document?',national_id_number:'National identity document number',national_id_country:'National identity document issuing country'},
  contact:{occupation:'Your current job title',intended_occupation:'Intended occupation in Canada',mother_tongue:'Mother tongue',email:'Your electronic mail address',phone:'Telephone number',correspondence_lang:'Preferred language of correspondence'},
  mail:{mail_box:'P.O. Box',mail_unit:'Apt./Unit',mail_no:'Street no.',mail_street:'Street Name',mail_city:'City/Town',mail_country:'Country',mail_region:'Province/State',mail_postal:'Postal Code',mail_district:'District'},
  family:{siblings_answer:'Do you have siblings?',children_answer:'Do you have any children?'},
  years:{primary_years:'Elementary/primary school',secondary_years:'Secondary/high school',college_years:'University/college',other_years:'Trade school or other post-secondary school'},
  travelQ:{travel_answer:'Have you travelled outside your country of origin or residence in the last 10 years?'}
};
const controlOptions={marital:['Single','Married','Common-law','Separated','Divorced','Widowed','Annulled'],correspondence_lang:['English','French'],national_id:['Yes','No'],siblings_answer:['Yes','No'],children_answer:['Yes','No'],travel_answer:['Yes','No']};
const tables={
 status_history:['Status history','Add status period',{from:'From',to:'To',status:'Status',details:'Details'}],
 other_residence:['Previous country of residence','Add country of residence',{from:'From',to:'To',country:'Country or territory',status:'Status'}],
 parents:['Parent','Add parent'],siblings:['Sibling','Add sibling'],children:['Child','Add child'],
 education:['Education history','Add institution'],personal:['Personal history','Add activity'],
 addresses:['Address','Add address'],org:['Organizations','Add organization'],gov:['Government roles','Add government position'],mil:['Military / paramilitary','Add military service'],
 travel:['Trip','Add trip']
};
for(const rules of Object.values(PR_ROW_RULES))for(const [key,group,cols] of rules)tables[key][2]=Object.fromEntries(Object.entries(cols).map(([k,l])=>[k,l.split('|')[0]]));
tables.personal[2].status='Your immigration status';
tables.travel[2].destination='Your travel destination city and country';
const sections=[
 [['Identity & passports','identity','documents'],['Contact & mailing','contact','mail'],['Residence & status','status_history','other_residence']],
 [['Family details','family','parents'],['Siblings & children','siblings','children']],
 [['Education','years','education'],['Personal history','personal'],['Address history','addresses'],['Other activities','org','gov','mil']],
 [['Trips','travelQ','travel']]
];
const sectionTitles={identity:'Personal details',documents:'Travel documents',contact:'Contact & occupation',mail:'Mailing address',family:'Family details',years:'Years of education',travelQ:'Travel outside your country'};
const isDate=k=>/(^|\.)(dob|passport_expiry|passport_issue|departure|return)$/.test(k);
const isMonth=k=>/\.(from|to)$/.test(k);
const idOf=(f,p,k)=>[f,p.role,k].join('|');
const base='https://practice.invalid/en/';
let record=null, pages=[], tasks=[], catalog=[], warnings=[], byId=new Map(), stash=new Map(), grown=new Map(), readback=new Map();
let current=null, epoch=0, docNo=0, session=0, working=false, paused=false, hiding=false, role='representative', speed=1, lastUse=Date.now(), runState=null,tab='all',filter='all', unlockBusy=false;
const people=()=>record?[...record.adults,...record.children]:[];
/* CHECKS */
function describe(field){
  const k=field.key,v=field.value.trim();
  let unit=null,caption=null,index;
  if(k.includes('.')){
    const [table,n,col]=k.split('.');
    unit=table; index=+n;caption=tables[table]?.[2]?.[col];
  }else{
    for(const [key,fields] of Object.entries(keysFor))if(Object.hasOwn(fields,k)){unit=key;caption=fields[k];break;}
  }
  const absent=!v||v==='Present';
  const options=controlOptions[k];
  let reason='';
  if(!caption)reason=field.section==='Background & admissibility'?'Background review':'Outside automatic coverage';
  else if(index>=50)reason='Beyond the 50-row limit';
  else if(k==='national_id'&&!v)reason='No verified choice';
  else if(v==='Unsure')reason='Answer unsure';
  else if(k==='citizenship'&&/[,;|/]/.test(v))reason='Multiple values';
  else if(/[\x00-\x1f]/.test(v))reason='Review multiline value';
  else if(options&&v&&!options.includes(v))reason='Check choice';
  else if(isDate(k)&&v&&!/^\d{4}-\d\d-\d\d$/.test(v))reason='Check date';
  else if(isMonth(k)&&!absent&&!/^\d{4}-\d\d$/.test(v))reason='Check month';
  else if(v==='Present'&&!['addresses','personal'].includes(unit))reason='Confirm end date';
  else if(k==='email'&&v&&!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/i.test(v))reason='Check email';
  return {...field,caption,unit,index,options,reason,expected:v,kind:absent?'empty':reason?'manual':'auto',render:!!caption&&!reason};
}
function prepare(c){
  record=structuredClone(IR.handoff(c));
  warnings=[...findings(),...reviewQuestions()];
  for(const [fnum,f] of forms.entries())for(const [pi,p] of people().entries()){
    const entries=Array.from(new Map(IR.guide(record,f,p.id).map(e=>[e.key,e])).values()).map(a=>describe({...a,code:idOf(f,p,a.key),role:p.role,pi}));
    if(!entries.length)continue;
    const task={form:f,role:p.role,pi,entries,parts:[]};
    tasks.push(task);
    for(const e of entries){
      if(byId.has(e.code))throw Error('Duplicate field');
      byId.set(e.code,e);
      e.serial=catalog.length;
      catalog.push(e);
    }
    for(const [title,...units] of sections[fnum]){
      const groups=[];
      for(const unit of units){
        const items=entries.filter(e=>e.unit===unit&&e.render);
        if(!items.length)continue;
        if(Object.hasOwn(tables,unit)){
          const rows=[];
          for(const e of items)(rows[e.index]??=[]).push(e);
          if(rows.includes(undefined)){
            for(const e of items){e.kind=e.kind==='empty'?'empty':'manual';e.reason='Incomplete row sequence';e.render=false;}
            continue;
          }
          groups.push({table:unit,rows,key:pi+'/'+unit});
        }else groups.push({title:sectionTitles[unit],items});
      }
      if(groups.length){
        const page={task,groups,title,n:pages.length+1};
        if(task.parts.length)task.parts.at(-1).next=page;
        task.parts.push(page);pages.push(page);
      }
    }
  }
  const used=new Set(pages.flatMap(p=>p.groups.flatMap(g=>(g.items||g.rows.flat()).map(e=>e.code))));
  for(const e of catalog)if(e.kind==='auto'&&!used.has(e.code)){e.kind='manual';e.reason='No supported screen';}
  if(!pages.length||!catalog.some(e=>e.kind==='auto'))throw Error('Empty case');
  lastUse=Date.now();
}
const count=(list,kind)=>list.filter(e=>e.kind===kind).length;
function drop(){
  runState?.unblock?.();runState?.model?.reset();
  session++;epoch++;working=paused=hiding=unlockBusy=false;record=runState=current=null;pages=[];tasks=[];catalog=[];warnings=[];byId.clear();stash.clear();grown.clear();readback.clear();
  delete globalThis.__relayStep;root.className='';tab=filter='all';role='representative';speed=1;
}
function openHome(note=''){
  if(isEmbedded){leave?.(note);return;}
  drop();root.innerHTML=header()+'<div class="wrap hero"><div class="intro">'+
   '<div class="kicker"><span></span>Non-Express Entry PNP</div><h1>Rehearse all four<br> <em>PR forms.</em></h1>'+
   '<p class="lead">Watch Portal Copilot navigate, fill and reopen practice screens for each person in your intake.</p>'+
   '<div class="formlist">'+forms.map((f,i)=>'<div><b>'+f+'</b><span>'+names[i]+'</span></div>').join('')+'</div></div>'+
   '<section class="card unlock"><div class="topline">'+icon('file')+' <b>LOCAL PRACTICE</b></div><h2>Open an encrypted case</h2>'+
   '<p>Choose a saved ImmiRelay case or an answers-only export. The original file stays unchanged.</p>'+
   '<label for="file">Case file</label><input type="file" id="file" accept=".immirelay" autocomplete="off" />'+
   '<label for="pw">Case passphrase</label><input type="password" id="pw" autocomplete="off" maxlength="256" placeholder="Enter on this device" />'+
   '<div role="status" id="msg">'+esc(note)+'</div>'+btn('open','Open case','primary wide','arrow')+
   '<div class="or">or</div>'+btn('sample','Try a sample couple','wide')+
   '<details><summary>Which file do I need?</summary><p>For a saved .immirelay case, use the original passphrase. Attachments are left out of the run. For an Intake-… client return, unlock Client invitations in your local ImmiRelay workspace, select Decrypt &amp; review, then Prepare Portal Copilot file. Open that file with its generated password here.</p></details></section>'+
   '</div><div class="wrap safety">'+icon('lock')+'<div><b>Runs in this tab.</b> No login, extension permissions, uploads or submission. Use an authorized device. Close or clear the case when finished. The session clears after 15 minutes of inactivity.</div></div>'+footer;
  $('open').onclick=unlock;$('pw').onkeydown=e=>{if(e.key==='Enter')unlock();};
  $('sample').onclick=()=>loadCase(ImmiQA.make(2));
  window.scrollTo(0,0);
}
function loadCase(c){
  drop();
  try{prepare(c);ready();}
  catch{openHome('This intake has no supported fields or has an incompatible structure. Open it in your local ImmiRelay workspace first.');}
}
async function unlock(){
  if(unlockBusy)return;
  const file=$('file').files[0],password=$('pw').value,token=session;
  const msg=s=>{if(token===session)$('msg').textContent=s;};
  if(!file||!file.name.toLowerCase().endsWith('.immirelay')||file.size>60*1024*1024)return msg('Select a saved .immirelay file up to 60 MB.');
  $('pw').value='';unlockBusy=true;$('open').disabled=true;
  try{
    msg('Opening locally…');
    const raw=await file.text();
    if(token!==session)return;
    if(JSON.parse(raw).format==='immirelay-return-v8')return msg('This is a client return. Use Decrypt & review in ImmiRelay, then Prepare Portal Copilot file.');
    if(!password)return msg('Enter the passphrase used to save this file.');
    const c=await IR.unseal(raw,password,false);
    if(token!==session)return;
    if(c.program!=='pnp')return msg('Select a Non-Express Entry PNP intake.');
    loadCase(c);
  }catch{msg('Could not open this case. Check the passphrase and file version in your local ImmiRelay workspace.');}
  finally{if(token===session){unlockBusy=false;$('open').disabled=false;}}
}
function mask(s){return hiding?'••••••••':esc(s);}
function issueBlock(){
  return '<details class="issues"'+(!warnings.length?' hidden':'')+'><summary>'+warnings.length+' intake checks to review</summary><p>These checks are separate from the practice run. Confirm them in the original intake. Nothing is corrected automatically.</p><ul>'+warnings.map(w=>'<li>'+mask(w)+'</li>').join('')+'</ul></details>';
}
function memberText(p){return esc(p.role)+' <span class="person">'+mask(IR.personName(p))+'</span>';}
function clearButton(){
  if(isEmbedded)$('returnHome').onclick=()=>leave?.('');
  $('clear').onclick=()=>{
    if(isEmbedded){clearAll?.();return;}
    openHome('Practice case cleared.');
  };
}
function ready(){
  tab=filter='all';
  root.innerHTML=header(true)+'<div class="wrap content"><div class="kicker"><span></span>'+(record.demo?'Sample household':'Encrypted case opened')+'</div>'+
   '<div class="between"><h1>Check the household</h1>'+btn('hide',hiding?'Show details':'Hide details','small')+'</div>'+
   '<div class="people">'+people().map(p=>'<div>'+memberText(p)+'</div>').join('')+'</div>'+
   '<div class="split"><div class="card plan"><div class="between"><h2>Practice sequence</h2><b class="mini">'+pages.length+' screens per pass</b></div>'+
   forms.map((f,i)=>{
     const fields=catalog.filter(e=>e.form===f);
     return '<div class="step"><i>0'+(i+1)+'</i><div><h3>'+f+' &nbsp;·&nbsp; '+names[i]+'</h3><p>'+descriptions[i]+'</p></div><span class="stat">'+count(fields,'auto')+' to fill</span></div>';
   }).join('')+
   '<p class="note">Run creates a temporary PNP draft in this tab. Portal Copilot navigates simulated pages and checks the entries again. Blank or uncertain answers stay blank. Items outside automatic coverage appear in the report for manual review.</p>'+issueBlock()+'</div>'+
   '<aside class="card config"><div class="topline">'+icon('activity')+' Practice settings</div><label for="role">Simulated portal</label>'+
   '<select id="role"><option value="representative">Representative</option><option value="applicant">Applicant</option></select>'+
   '<label for="pace">Playback speed</label><select id="pace"><option value="1">Watch the steps</option><option value="0.12">Quick run</option><option value="2">Slow walkthrough</option></select>'+
   '<div class="inset"><b>'+count(catalog,'auto')+' answers to try</b><p>'+count(catalog,'manual')+' for manual review. Blank and ongoing entries are listed separately.</p></div>'+
   btn('run','Run all 4 forms','wide primary','play')+'<p class="smalltext">Two passes &nbsp; · &nbsp; Fill, then reopen and compare</p></aside></div></div>'+footer;
  $('role').value=role;$('pace').value=String(speed);
  $('role').onchange=e=>role=e.target.value;$('pace').onchange=e=>speed=Number(e.target.value);
  $('hide').onclick=()=>{hiding=!hiding;ready();};$('run').onclick=launch;clearButton();window.scrollTo(0,0);
}
// A closed navigation graph. No site URL, extension permissions, fetch,
// form submission, local server, browser storage, or other tabs are used.
const homePath=()=>base+(role==='representative'?'rep/':'')+'application/70124563/';
const path=p=>homePath()+(p?p.task.form.slice(-4)+'/page-'+p.n:'');
function target(n){
  if(!Number.isInteger(n)||n<0||n>pages.length)throw Error('Invalid practice screen.');
  return n?pages[n-1]:null;
}
function pathFor(a){
  const h=a.getAttribute('href');
  if(!/^#screen-\d+$/.test(h||''))throw Error('Unknown practice link.');
  return path(target(+h.slice(8)));
}
function link(p,label){return '<a tabindex="-1" href="#screen-'+(p?.n||0)+'">'+esc(label)+'</a>';}

function renderInput(e){
  const id='row'+e.serial;
  const aria=' id="'+id+'" data-entry="'+e.serial+'" tabindex="-1" autocomplete="off" spellcheck="false"';
  const type=isDate(e.key)?'date':isMonth(e.key)?'month':e.key==='email'?'email':e.key==='phone'?'tel':'text';
  const label='<label for="'+id+'">'+esc(e.caption)+'</label>';
  const text=type==='text'&&/\.(address|reason|details|service|organization|credential|role)$/.test(e.key);
  const input=e.options?'<select'+aria+'><option value="">Select</option>'+e.options.map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join('')+'</select>':
   text?'<textarea'+aria+' rows="2"></textarea>':'<input type="'+type+'"'+aria+'>';
  return '<div class="field'+(text||e.key==='travel_answer'?' double':'')+'">'+label+input+'</div>';
}
function section(title,items){
  
  return '<section><h3>'+esc(title)+'</h3><div class="inputs">'+items.map(renderInput).join('')+'</div></section>';
}
function groupHTML(g){
  if(!g.table)return section(g.title,g.items);
  let n=grown.get(g.key)||1;
  const [label,add]=tables[g.table];
  return '<div class="subrows">'+g.rows.slice(0,n).map((row,i)=>section(label+' '+(i+1),row)).join('')+
    (g.rows.length>n?'<button type="button" tabindex="-1" class="add" data-group="'+esc(g.key)+'">'+add+'</button>':'')+'</div>';
}
function draft(p,adding=false){
  current=p;
  const region=$('draft');
  if(!adding){docNo++;delete globalThis.__relayStep;}
  if(!p){
    region.innerHTML='<div class="hub"><h1>Application forms</h1><p>Practice dashboard &nbsp; · &nbsp; '+people().length+' in this case</p>'+
      tasks.filter(t=>t.parts.length).map(t=>'<div class="hubrow">'+link(t.parts[0],t.form+' – '+t.role)+
        '<span>'+t.parts.length+(t.parts.length===1?' screen':' screens')+'</span></div>').join('')+'</div>';
  }else{
    const task=p.task;
    region.innerHTML='<div class="phead"><div><h1>'+task.form+'</h1><span>'+formName(task.form)+'</span></div><b>'+esc(p.title)+'</b></div>'+
      '<fieldset><legend>'+esc(task.role)+'</legend>'+p.groups.map(groupHTML).join('')+
      '</fieldset><div class="next">'+(p.next?link(p.next,'Next section'):link(null,'Return to application'))+'</div>';
    region.querySelectorAll('[data-entry]').forEach(e=>{
      const field=catalog[+e.dataset.entry];
      if(stash.has(field.code)){e.value=stash.get(field.code);e.classList.add('wrote');}
      e.addEventListener('change',()=>{
        if(!working||!runState)throw Error('Inactive screen');
        if(runState.plan.phase==='recheck')throw Error('Unexpected write during read-back');
        stash.set(field.code,e.value);
        e.classList.add('wrote');
      });
    });
    region.querySelectorAll('[data-group]').forEach(b=>b.addEventListener('click',event=>{
      if(!working||event.isTrusted||runState.plan.phase!=='entry')return;
      const g=p.groups.find(item=>item.key===b.dataset.group);
      if(!g||(grown.get(g.key)||1)>=g.rows.length)return;
      const n=(grown.get(g.key)||1)+1;
      grown.set(g.key,n);
      draft(p,true);
      const c=$('row'+g.rows[n-1][0].serial);
      if(c)$('view').scrollTop=Math.max(0,c.getBoundingClientRect().top-$('view').getBoundingClientRect().top+$('view').scrollTop-96);
    }));
  }
  if(!adding)$('view').scrollTop=0;
  if(p){
    (runState.plan.phase==='recheck'?runState.returned:runState.opened).add(p.n);
    if(!hiding)$('person').textContent=IR.personName(people()[p.task.pi]);
    else $('person').textContent=p.task.role;
  }else $('person').textContent='Practice dashboard';
  update();
}
function checkPage(){
  if(!current||runState.plan.phase!=='recheck')return;
  for(const el of $('draft').querySelectorAll('[data-entry]')){
    const entry=catalog[+el.dataset.entry];
    if(entry.kind==='auto'){
      readback.set(entry.code,el.value);
      el.classList.toggle('verified',el.value===entry.expected);
    }
  }
}
function ensure(token){
  if(token!==epoch||!working||!runState)throw Error('Practice stopped.');
}
function runtime(token){
  const alive=()=>ensure(token);
  const gate=async()=>{
    alive();
    if(paused)await new Promise(r=>{runState.unblock=r;});
    alive();
  };
  const setTimeout=(f,ms)=>window.setTimeout(f,Math.max(1,Math.round(ms*speed)));
  const location={
    get href(){return path(current);},
    get pathname(){return new URL(this.href).pathname;},
    assign(url){
      alive();
      const next=url===homePath()?null:pages.find(p=>path(p)===url);
      if(next===undefined)throw Error('The local link is outside this practice case.');
      draft(next);
    }
  };
  const chrome={
    tabs:{async query(){
      await gate();
      return [{id:1,status:'complete',url:location.href}];
    }},
    scripting:{async executeScript({target,func,args}){
      await gate();
      if(func!==prStep||target.tabId!==1||target.documentIds&&target.documentIds[0]!==String(docNo))throw Error('Practice screen changed.');
      const documentId=String(docNo), result=func(args[0]);
      if(args[0].operation==='compare'&&!result.error)checkPage();
      if(args[0].operation)update();
      return [{documentId,result}];
    }}
  };
  /* ENGINE */
  return {newPRPlan,drivePR};
}
function startUI(){
  const s=runState;
  root.innerHTML=header(true)+'<div class="wrap content running"><div class="between runningtop"><div><div class="kicker"><span></span>Automatic practice</div>'+
   '<h1 id="passTitle">Filling practice screens</h1></div><div class="actions">'+
   btn('privacy',hiding?'Show details':'Hide details','small')+btn('pause','Pause','primary small','pause')+btn('stop','End test','small')+'</div></div>'+
   '<div class="runner"><aside class="card track"><div class="over">Progress</div><div class="howmany"><strong id="counter">0</strong><span> / '+count(catalog,'auto')+' answers</span></div>'+
   '<progress id="progress" value="0" max="'+Math.max(1,count(catalog,'auto'))+'"></progress>'+
   '<div class="nav">'+forms.map((f,i)=>'<div class="navitem" id="nav'+i+'"><i>0'+(i+1)+'</i><div><b>'+f+'</b><small>'+names[i]+'</small></div><span id="cnt'+i+'"></span></div>').join('')+'</div>'+
   '<div class="counts"><div>Screens filled <b id="visits">0</b></div><div>Screens reopened <b id="returnCount">0</b></div><div>Rows added <b id="grows">0</b></div></div>'+
   '<div class="events"><div class="over">Last action</div><div id="last" aria-live="polite">Opening the practice dashboard…</div></div></aside>'+
   '<div class="card stage"><div class="stagebar"><span>'+(role==='applicant'?'My applications':'Representative PR Portal')+' &nbsp; / &nbsp; Simulation</span><b id="person">Practice dashboard</b></div>'+
   '<div id="view"><main id="draft" autocomplete="off" spellcheck="false"></main></div></div></div>'+
   '<p class="smalltext" id="help">Keep this tab visible. You can pause at any time. All entries are temporary.</p></div>'+footer;
  $('draft').addEventListener('click',e=>{if(e.target.closest('a')||e.isTrusted)e.preventDefault();});
  $('pause').onclick=()=>pause(!paused);
  $('stop').onclick=()=>finish('You ended the test before the automatic checks finished.');
  $('privacy').onclick=()=>{
    hiding=!hiding;
    $('privacy').textContent=hiding?'Show details':'Hide details';
    $('view').classList.toggle('masked',hiding);
    $('person').textContent=current?(hiding?current.task.role:IR.personName(people()[current.task.pi])):'Practice dashboard';
  };
  $('view').classList.toggle('masked',hiding);
  clearButton();window.scrollTo(0,0);
}
function pause(on){
  if(!working||paused===on)return;
  paused=on;
  $('pause').innerHTML=on?icon('play')+'Resume':icon('pause')+'Pause';
  $('help').textContent=on?'Paused. Read the current screen, then choose Resume.':'Keep this tab visible. All entries are temporary.';
  if(!on&&runState.unblock){const go=runState.unblock;runState.unblock=null;go();}
  update();
}
function update(){
  if(!working||!runState)return;
  const s=runState,second=s.plan.phase==='recheck',values=second?readback:stash;
  const total=values.size;
  $('passTitle').textContent=paused?'Practice paused':second?'Reopening & checking answers':'Filling practice screens';
  $('counter').textContent=total;
  $('progress').value=total;
  $('visits').textContent=s.opened.size+' / '+pages.length;
  $('returnCount').textContent=s.returned.size+' / '+pages.length;
  $('grows').textContent=s.plan.rows;
  forms.forEach((f,i)=>{
    const list=catalog.filter(e=>e.form===f&&e.kind==='auto');
    $('nav'+i).className='navitem'+(current?.task.form===f?' active':'');
    $('cnt'+i).textContent=list.filter(e=>values.has(e.code)).length+'/'+list.length;
  });
  if(s.notes.length)$('last').textContent=s.notes.at(-1);
}
async function launch(){
  if(working||!record)return;
  const token=++epoch;
  working=true;paused=false;tab=filter='all';lastUse=Date.now();
  stash.clear();grown.clear();readback.clear();
  let budget=Math.max(0,47-pages.length-tasks.length);
  for(const page of pages)for(const group of page.groups)if(group.rows){
    const adding=Math.min(budget,group.rows.length-1);
    grown.set(group.key,group.rows.length-adding);
    budget-=adding;
  }
  const rt=runtime(token),model=PRAgent.create(),plan=rt.newPRPlan();
  plan.phase='entry';
  runState={plan,model,opened:new Set(),returned:new Set(),seen:new Set(),report:new Map(),notes:[],message:'',normal:false,unblock:null};
  runState.notes.push('Created a temporary Non-Express Entry PNP practice draft for '+people().length+' people on this device.');
  startUI();draft(null);
  try{
    const state=runState;
    await new Promise(r=>window.setTimeout(r,Math.round(620*speed)));
    ensure(token);
    await rt.drivePR({record,plan,pin:null,bind:()=>{},model,review:false,save:false,addRows:true,revisit:true,
      live:()=>ensure(token),report:state.report,seen:state.seen,note:t=>{ensure(token);state.notes.push(t);update();}});
    ensure(token);
    finish('',true);
  }catch(e){
    if(token!==epoch||!working)return;
    finish(e.message||'Practice stopped. Review the remaining screens.');
  }
}
function finish(message,normal=false){
  if(!runState||!working)return;
  working=false;paused=false;epoch++;delete globalThis.__relayStep;
  runState.unblock?.();runState.unblock=null;runState.model.reset();
  runState.message=message;runState.normal=normal;current=null;
  results();
  window.scrollTo(0,0);
}
function matches(e){
  return e.kind==='auto'&&runState.plan.approved.has(e.code)&&runState.plan.rechecked.has(e.code)&&
    stash.get(e.code)===e.expected&&readback.get(e.code)===e.expected;
}
function stats(list){
  const eligible=list.filter(e=>e.kind==='auto');
  const unexpected=list.filter(e=>e.kind!=='auto'&&stash.has(e.code)).length;
  return {supported:eligible.length,entered:eligible.filter(e=>stash.has(e.code)).length,
    rechecked:eligible.filter(matches).length,unverified:eligible.filter(e=>!matches(e)).length,
    unexpected,manual:count(list,'manual'),emptyOrOngoing:count(list,'empty')};
}
function summary(){
  const s=runState,counts=stats(catalog);
  const perForm=forms.map(f=>({form:f,visited:s.seen.has(f),...stats(catalog.filter(e=>e.form===f))}));
  const ok=s.normal&&s.plan.completed&&s.seen.size===4&&s.opened.size===pages.length&&s.returned.size===pages.length&&
    !counts.unexpected&&!counts.unverified&&counts.supported>0&&stash.size===counts.entered;
  return {mode:'Offline practice',simulatedRole:role,engine:'0.11.0',complete:ok,formsVisited:s.seen.size,
    plannedScreens:pages.length,opened:s.opened.size,reopened:s.returned.size,rowsAdded:s.plan.rows,
    localMatches:s.plan.matchedByModel,intakeFlags:warnings.length,...counts,forms:perForm};
}
function fieldStatus(e){
  if(e.kind==='empty')return e.expected==='Present'?'Ongoing':'Not supplied';
  if(e.kind==='manual')return e.reason;
  if(matches(e))return 'Rechecked';
  return stash.has(e.code)?'Not verified':'Not entered';
}
function detailTable(){
  const parts=tasks.filter(t=>tab==='all'||tab===t.form).map(t=>{
    const values=t.entries.filter(e=>filter==='all'||filter==='exceptions'&&(e.kind==='manual'||e.kind==='auto'&&!matches(e))||filter==='auto'&&matches(e)||filter==='empty'&&e.kind==='empty');
    if(!values.length)return '';
    return '<details class="audit"'+(tab!=='all'?' open':'')+'><summary>'+esc(t.form)+' &nbsp;·&nbsp; '+esc(t.role)+'<span>'+values.length+' items</span></summary>'+
     '<div class="tablewrap"><table><thead><tr><th>Question</th><th>Intake</th><th>Reopened screen</th><th>Result</th></tr></thead><tbody>'+
     values.map(e=>'<tr><td><small>'+esc(e.section)+'</small>'+esc(e.label)+'</td><td>'+(e.value?mask(e.value):'—')+'</td><td>'+(readback.has(e.code)?mask(readback.get(e.code)):'—')+'</td><td><span class="status '+(matches(e)?'good':e.kind==='empty'?'muted':'attention')+'">'+esc(fieldStatus(e))+'</span></td></tr>').join('')+
     '</tbody></table></div></details>';
  }).join('');
  $('details').innerHTML=parts||'<p class="empty">No fields match this filter.</p>';
}
function results(){
  const s=runState,r=summary();
  const metric=(n,title)=>'<div><b>'+esc(n)+'</b><small>'+title+'</small></div>';
  root.innerHTML=header(true)+'<div class="wrap content">'+
   '<div class="kicker"><span></span>Local results &nbsp; / &nbsp; '+esc(role)+'</div>'+
   '<div class="between"><h1 id="outcome">'+(r.complete?'Practice complete':'Practice incomplete')+'</h1><div class="actions">'+btn('repeat','Run again','small','repeat')+btn('configure','Settings','small')+btn('download','Download counts','primary small','down')+'</div></div>'+
   '<p class="lead summary">'+(r.complete?'All supported answers matched after reopening.':'Inspect the unchecked items below.')+' '+(s.message?esc(s.message)+' ':'')+'The test checks practice fields only. It does not establish application completeness or live IRCC compatibility.</p>'+
   '<div class="metrics">'+metric(r.formsVisited+' / 4','Forms visited')+metric(r.entered+' / '+r.supported,'Answers entered')+
     metric(r.rechecked+' / '+r.entered,'Rechecked on return')+metric(r.rowsAdded,'Rows added')+metric(r.manual,'Manual review')+'</div>'+
   '<div class="card breakdown"><div class="between"><h2>Results by form</h2><span class="mini">'+r.reopened+' / '+r.plannedScreens+' screens reopened</span></div>'+
   '<div class="resultsGrid">'+r.forms.map((item,i)=>'<button type="button" data-form="'+i+'" class="formcard"><div class="between"><b>'+item.form+'</b>'+(item.visited&&!item.unverified&&item.rechecked?icon('tick'):'')+'</div><span>'+names[i]+'</span><strong>'+item.rechecked+' / '+item.supported+' rechecked</strong><small>'+item.manual+' manual &nbsp; · &nbsp; '+item.emptyOrOngoing+' blank or ongoing</small></button>').join('')+'</div>'+
   '<p class="note">Choose a form to compare the original intake with each reopened practice field. Manual review includes unsupported items such as background declarations. A blank can be optional or inapplicable.</p>'+
   issueBlock()+'<details class="log"><summary>Navigation history</summary><ol>'+s.notes.map(n=>'<li>'+esc(n)+'</li>').join('')+'</ol></details></div>'+
   '<div id="auditHead" class="between"><h2>Field comparison</h2><div class="actions">'+btn('hide',hiding?'Show details':'Hide details','small')+
   '<select aria-label="Filter by form" id="formChoice"><option value="all">All forms</option>'+forms.map(f=>'<option>'+f+'</option>').join('')+'</select>'+
   '<select id="resultsFilter" aria-label="Filter by result"><option value="all">All results</option><option value="exceptions">Needs review</option><option value="auto">Rechecked</option><option value="empty">Blank or ongoing</option></select></div></div>'+
   '<div id="details"></div><p class="note">Download counts saves totals only, without personal answers, names, document numbers or filenames.</p></div>'+footer;
  $('formChoice').value=tab;$('resultsFilter').value=filter;
  $('formChoice').onchange=e=>{tab=e.target.value;detailTable();};
  $('resultsFilter').onchange=e=>{filter=e.target.value;detailTable();};
  $('hide').onclick=()=>{hiding=!hiding;results();};
  for(const el of document.querySelectorAll('[data-form]'))el.onclick=()=>{
    tab=forms[+el.dataset.form];$('formChoice').value=tab;filter='all';$('resultsFilter').value=filter;detailTable();$('auditHead').scrollIntoView();
  };
  $('download').onclick=()=>{
    const u=URL.createObjectURL(new Blob([JSON.stringify(r,null,2)],{type:'application/json'}));
    const el=document.createElement('a');el.href=u;el.download='ImmiRelay-Practice-Counts.json';el.click();
    window.setTimeout(()=>URL.revokeObjectURL(u),2000);
  };
  $('repeat').onclick=launch;
  $('configure').onclick=()=>{runState=null;stash.clear();readback.clear();grown.clear();ready();};
  clearButton();detailTable();
}
if(isEmbedded){
  const style=document.createElement('style');
  style.textContent=theme;
  const app=document.getElementById('app');
  let oldStyle=null;
  const restore=()=>{
    if(!leave)return;
    leave=clearAll=null;
    drop();root.replaceChildren();root.remove();style.remove();
    if(oldStyle)oldStyle.disabled=false;
    app.hidden=false;
  };
  globalThis.PracticeSession={
    stop:restore,
    start(c,onBack,onClear){
      if(leave||c.program!=='pnp'||window.location.protocol!=='file:')return;
      leave=note=>{restore();onBack(note);};
      clearAll=onClear;
      oldStyle=document.querySelector('head style')?.sheet;
      app.hidden=true;
      app.replaceChildren();
      if(oldStyle)oldStyle.disabled=true;
      document.head.append(style);document.body.append(root);
      loadCase(c);
    }
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&working)pause(true);});
  for(const type of ['input','click','change'])root.addEventListener(type,e=>e.stopPropagation());
}else{
for(const type of ['keydown','pointerdown','wheel','input'])document.addEventListener(type,()=>{lastUse=Date.now();},{passive:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&working)pause(true);if(record&&Date.now()-lastUse>900000)openHome('Case cleared after 15 minutes of inactivity.');});
window.addEventListener('pagehide',()=>openHome());
window.setInterval(()=>{if(record&&Date.now()-lastUse>900000)openHome('Case cleared after 15 minutes of inactivity.');},10000);
openHome();
}
