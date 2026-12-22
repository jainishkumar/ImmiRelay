// Serialized by chrome.scripting into an isolated world. Never send intake rows
// during discovery. Return only allowlisted keys, field formats and availability.
function inspectRows({form,person},request) {
 const deny=error=>({error});
 const previous=globalThis.__immirelayRowApproval;
 if (!request?.watch) {
    previous?.stop?.();
    delete globalThis.__immirelayRowApproval;
  }
  if (request?.watch && (!previous || previous.token !== request.token)) return {valid:false};
  const label=e=>e?.innerText?.trim().replace(/\s+/g,' ').replace(/\s*(?:\*|\(required\))$/i,'').trim()||'';
 const visible=e=>e?.isConnected&&e.getClientRects().length>0&&
   e.checkVisibility({opacityProperty:true,visibilityProperty:true})&&!e.closest('[hidden],[inert],[aria-hidden=true]');
 const all=(s,r=document)=>[...r.querySelectorAll(s)].filter(visible);
 const accessible=e=>visible(e)&&!e.matches(':disabled,[readonly],[aria-readonly=true]')&&!e.closest('[aria-disabled=true]');
 const validPage=()=>window===top&&document.visibilityState==='visible'&&
  location.origin==='https://prson-srpel.apps.cic.gc.ca'&&/^\/en\/(?:rep\/)?applications?\//.test(location.pathname)&&
  !/\/(?:new|profile|login|logout|dashboard|review|payment|checkout|sign|signature|declaration|submit|consent)(?:\/|$)/i.test(location.pathname)&&
  !document.querySelector('input[type=password]')&&!all('dialog[open],[aria-modal=true],[role=alertdialog]').length;
 if(!validPage())return deny('Open a supported English draft without any dialogs.');
 const configs={
  'IMM 5669':[
    ['education','Institutions|Education history',{from:'From',to:'To',institution:'Full school or institution|Name of institution',location:'City, country|City and country',credential:'Credential / field'}],
    ['personal','Activities|Personal history|Activity',{from:'From',to:'To (blank = present)|To',activity:'Activity / job title|Activity|Activity or job title',organization:'Employer / school or N/A|Name of employer or school|Name of company, employer, school or facility',location:'City and country',status:'Immigration status|Status in country or territory'}],
    ['addresses','Residential addresses|Address history|Residential address|Address',{from:'From',to:'To (blank = present)|To',address:'Unit, street, city, region, postal code, country|Full address'}],
    ['org','Organizations|Membership or association with organizations',{from:'From',to:'To',name:'Name / type',location:'City/country|City and country',role:'Position / activities'}],
    ['gov','Government roles|Government positions',{from:'From',to:'To',department:'Country / department',role:'Position / activities'}],
    ['mil','Military / paramilitary|Military and paramilitary service',{from:'From',to:'To',service:'Country, branch, unit, commander, rank',details:'Reason ended / additional details'}],
  ],
  'IMM 5406':[
    ['parents','Parents|Parent',{relationship:'Relationship',name:'Full legal name|Full name',native:'Name in native script',maiden:'Birth / maiden surname|Family name at birth',dob:'Date of birth',birthplace:'Place / country of birth',marital:'Marital status / citizenship',address:'Current address (or death date/place)',email:'Email (if available)|Email address'}],
    ...[['children','All children|Child|Children'],['siblings','All siblings|Sibling|Brothers and sisters']].map(([key,group])=>[key,group,{relation:'Relationship',name:'Full legal name|Full name',native:'Name in native script',dob:'Date of birth',birthplace:'Country of birth',marital:'Marital status',address:'Current full address (or death details)',email:'Email, if available|Email address'}]),
  ],
  'IMM 5562':[
    ['travel','International trips|Trip|Travel history|Travel entry',{departure:'Departure|Departure date|Date of departure',return:'Return|Return date|Date of return',destination:'City and country|Destination (city and country)|Destination (city, country)',reason:'Purpose / transit / duration'}],
  ],
 };
 if(!Object.hasOwn(configs,form)||! /^(Principal applicant|Spouse \/ partner|Dependent [1-9]\d?)$/.test(person))
    return deny('Choose an available form and person.');
 const getRole=()=>{
   const body=document.body.innerText;
   const a=/\bmy applications\b/i.test(body);
   const r=/\byour applications dashboard\b|\brepresentative (?:PR |permanent residence )?portal\b|\breturn to (?:your )?clients\b/i.test(body)||location.pathname.startsWith('/en/rep/');
   return a===r?'unknown':a?'applicant':'representative';
 };
 const role=getRole();
 if(role==='unknown')return deny('Unable to identify the account role.');
 const headings=()=>all('h1,h2,h3,h4,[role=heading]').filter(h=>/\bIMM\s*\d{4}\b/i.test(label(h)));
 const hs=headings();
 if(hs.length!==1||label(hs[0]).match(/\bIMM\s*\d{4}\b/gi)?.length!==1||
    label(hs[0]).match(/\bIMM\s*(\d{4})\b/i)?.[1]!==form.slice(-4))return deny('The displayed form must match the selected form.');
 const aliases=person==='Spouse / partner'?[person,'Spouse or common-law partner','Spouse/common-law partner']: [person];
 const groups='fieldset,section,[role=group]';
 const groupTitle=(e)=>all(':scope > legend,:scope > h2,:scope > h3,:scope > h4,:scope > [role=heading]',e);
 const persons=()=>all(groups).filter(e=>groupTitle(e).length===1&&aliases.includes(label(groupTitle(e)[0])));
 const scopes=persons();
 if(scopes.length!==1)return deny('The selected person needs one clearly labelled section.');
 const scope=scopes[0],origin=location.href;
 const boundary=hs[0].closest('main,article,form')||document.body;
 if(!boundary.contains(scope)||scope.parentElement.closest(groups)?.querySelector(':scope > legend')?.innerText?.match(/spouse|partner|applicant|depend[ae]nt/i))return deny('The form and selected person are in different sections.');
 const mixed=()=>all('legend,h1,h2,h3,h4,[role=heading]',scope).some(e =>
   !groupTitle(scope).includes(e)&&/\b(?:applicant|spouse|partner|depend[ae]nt)\b/i.test(label(e)));
 if(mixed())return deny('Multiple people in one section. Select one person and check again.');
 const numberAndRow=(s)=>{
  for(const [id,names,labels] of configs[form]){
    for(const group of names.split('|')){
      if(!s.startsWith(group))continue;
      const suffix=s.slice(group.length);
      // Use an explicit positive index. DOM order, similar words and bare
      // numbers outside a titled group never identify a row.
      const m=suffix.match(/^(?: (?:[·–—-] )?(?:entry )?#?([1-9]\d{0,2})| \(([1-9]\d{0,2})\))$/i);
      if(m){const n=Number(m[1]||m[2]);if(n<=500)return {id,group,idx:n-1,labels};}
    }
  }
  return null;
 };
 const blank=e=>e.type==='select-one'?e.selectedIndex===0&&e.options[0]?.text.trim()==='Select':e.value==='';
 const textLabel=e=>e.labels?.length===1&&visible(e.labels[0])?label(e.labels[0]):'';
 // Only the person's own explicitly labelled identity controls may be
 // compared. A parent's name or date inside a family row is never an anchor.
 const anchors=[];
 for(const el of all('input',scope)){
   if(el.closest(groups)!==scope)continue;
   const name=textLabel(el);
   const key=/^(family name(\(s\))?|surname)$/i.test(name)?'surname':
    /^given name(s|\(s\))?$/i.test(name)?'given':
    /^date of birth( \(YYYY\/MM\/DD\))?$/i.test(name)?'dob':null;
   if(!key)continue;
   if(anchors.some(a=>a.key===key)||!['text','date'].includes(el.type))
     return deny('Ambiguous person details. Check this section manually.');
   anchors.push({el,key,name});
 }
 function collect(){
  if(!validPage()||mixed()||origin!==location.href||role!==getRole()||headings().length!==1||headings()[0]!==hs[0]||
     label(hs[0]).match(/\bIMM\s*(\d{4})\b/i)?.[1]!==form.slice(-4)||persons().length!==1||persons()[0]!==scope)
    return null;
  const rows=new Set(),keys=new Set(),list=[];
  for(const row of all(groups,scope)){
   const titles=groupTitle(row);
   if(titles.length!==1)continue;
   const heading=label(titles[0]),r=numberAndRow(heading);
   if(!r)continue;
   if(row.parentElement.closest(groups)!==scope)return null;
   const rowID=r.id+'.'+r.idx;
   if(rows.has(rowID))return null;
   rows.add(rowID);
   const controls=all('input:not([type=hidden]),select,textarea',row);
   const populated=controls.some(e=>['radio','checkbox'].includes(e.type)?e.checked:
      !['button','submit','reset'].includes(e.type)&&!blank(e));
   for(const el of controls){
    if(el.closest(groups)!==row)continue;
    const name=textLabel(el);
    const col=Object.keys(r.labels).find(k=>r.labels[k].split('|').includes(name));
    if(!col)continue;
    const key=rowID+'.'+col;
    if(keys.has(key))return null;
    keys.add(key);
    const type=el.type;
    const date=['dob','departure','return'].includes(col),month=['from','to'].includes(col);
    const slash=type==='text'&&((date&&el.placeholder==='YYYY/MM/DD')||(month&&el.placeholder==='YYYY/MM'));
    const format=date?(slash?'YYYY/MM/DD':'YYYY-MM-DD'):month?(slash?'YYYY/MM':'YYYY-MM'):type==='select-one'?'option':'text';
    const correct=date?type==='date'||slash||(type==='text'&&el.placeholder==='YYYY-MM-DD'):
       month?type==='month'||slash||(type==='text'&&el.placeholder==='YYYY-MM'):
       ['text','textarea','select-one'].includes(type)||(col==='email'&&type==='email');
    const reason=populated?'occupied':!correct?'format':!accessible(el)?'locked':'';
    list.push({key,name:heading+' · '+name,format,el,row,type,reason,available:!reason&&blank(el)});
   }
  }
  return list;
 }
 const list=collect();
 if(!list?.length)return deny('No unambiguous, numbered rows. Add the correct row manually or use the individual copy buttons.');
 const fields=list.map(({key,name,format,available,reason})=>({key,name,format,available,reason}));
 const layout=()=>all('input,select,textarea,legend,label,h1,h2,h3,h4,[role=heading]',scope).map(e=>
    [e.tagName,e.id,e.name,e.type,e.maxLength,e.minLength,e.pattern,e.placeholder,e.min,e.max,e.disabled,e.readOnly,
     e.required,e.getAttribute('aria-label'),e.getAttribute('aria-labelledby'),e.getAttribute('for'),
     e.matches('legend,label,h1,h2,h3,h4,[role=heading]')?label(e):'',
     e.options?[...e.options].map(o=>[o.text,o.value,o.disabled,o.hidden]):null]);
 const signature=JSON.stringify([origin,form,role,person,fields,layout(),anchors.map(a=>[a.key,!!a.el.value])]);
 if(!request){
   const token=crypto.randomUUID();
   const regions=[scope];
   const controller = new AbortController();
    const stop = () => controller.abort();
    const revoke = () => {
      stop();
      if (globalThis.__immirelayRowApproval?.token === token) delete globalThis.__immirelayRowApproval;
    };
    for (const name of ['visibilitychange','pagehide','popstate','hashchange','input','change']) {
      window.addEventListener(name, event => {
        if (['input','change'].includes(name) && !regions.some(box => box.contains(event.target))) return;
        revoke();
      }, {capture:true, signal:controller.signal});
    }
    setTimeout(revoke, 45000);
   globalThis.__immirelayRowApproval={token,scope,signature,list,anchors,stop,until:performance.now()+45000};
   return {token,kind:form,role,fields,compare:anchors.filter(x=>x.el.value).map(x=>x.key)};
 }
 if(!previous||request.token!==previous.token||previous.until<performance.now()||previous.scope!==scope||
    signature!==previous.signature||previous.list.length!==list.length||previous.anchors.length!==anchors.length||
    anchors.some((x,i)=>previous.anchors[i].el!==x.el)||
    list.some((x,i)=>previous.list[i].el!==x.el||previous.list[i].row!==x.row)||request.role!==role)
    return deny('The form, person or row changed. Check again.');
 if(request.watch===true)return {valid:true};
 const agrees=()=>anchors.every(({el,key,name})=>{
   if(!visible(el)||el.closest(groups)!==scope||textLabel(el)!==name)return false;
   if(!el.value)return true;
   const value=request.compare?.[key];
   return typeof value==='string'&&value.length>0&&
    (el.value===value||(key==='dob'&&el.placeholder==='YYYY/MM/DD'&&el.value===value.replaceAll('-','/')));
 });
 if(!agrees())return deny('Existing details do not match this person. Recheck the file and person.');
 const batch=request.batch;
 if(!Array.isArray(batch)||!batch.length||new Set(batch.map(x=>x.key)).size!==batch.length||batch.length>100)
   return deny('Choose one to 100 distinct blank controls at a time.');
 const plans=[];
 for(const {key,value} of batch){
   const f=list.find(x=>x.key===key);
   if(!f?.available||typeof value!=='string'||!value||value.length>500||value!==value.trim()||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value))
     return deny('A selected value or row is unsuitable. Check it manually.');
   const e=f.el;
   let v=value;
   if(['YYYY-MM-DD','YYYY/MM/DD'].includes(f.format)&&(!/^\d{4}-\d\d-\d\d$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v))return deny('Check the date.');
   if(['YYYY-MM','YYYY/MM'].includes(f.format)&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(v))return deny('Check the month.');
   if(f.format.includes('/'))v=v.replaceAll('-','/');
   if(e.type==='select-one'){
     const opts=[...e.options].filter(o=>o.text.trim()===v);
     if(opts.length!==1||!opts[0].index||!opts[0].value||opts[0].matches(':disabled,[hidden]')||[...e.options].filter(o=>o.value===opts[0].value).length!==1)
       return deny('No unique dropdown option. Select the answer manually.');
     v=opts[0].value;
   }else{
     const copy=e.cloneNode(false);copy.value=v;
     if((e.maxLength>=0&&v.length>e.maxLength)||v.length<e.minLength||copy.value!==v||!copy.validity.valid)return deny('Check the length or format in the selected row.');
   }
   plans.push({...f,v,value});
 }
 // A change handler can populate another control in the same row. Only
 // accept changes that exactly match earlier writes in this one operation.
 const entered=new Set();
 const rowUnchanged=row=>all('input,select,textarea',row).every(e=>entered.has(e)||
   ['button','submit','reset'].includes(e.type)||(['checkbox','radio'].includes(e.type)?!e.checked:blank(e)));
 const structure=JSON.stringify(layout());
 function safe(x){
   const e=x.el;
   if(!agrees()||!rowUnchanged(x.row)||JSON.stringify(layout())!==structure||!accessible(e)||!blank(e)||performance.now()>previous.until||!validPage()||location.href!==origin||getRole()!==role)return false;
   const now=collect(),c=now?.find(r=>r.key===x.key);
   if(!c||now.length!==list.length||now.some((y,i)=>y.el!==list[i].el||y.row!==list[i].row||y.name!==list[i].name||y.type!==list[i].type))return false;
   if(e.type==='select-one'&&![...e.options].some(o=>o.value===x.v&&o.text.trim()===x.value&&!o.matches(':disabled,[hidden]')))return false;
   e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
   const b=e.getBoundingClientRect();
   return b.width>0&&b.height>0&&b.left>=0&&b.top>=0&&b.right<=innerWidth&&b.bottom<=innerHeight&&document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)===e;
 }
 if(!plans.every(safe))return deny('One or more fields are covered or changed. Review and scan again.');
 let attempted=0;
 const placed=x=>visible(x.el)&&x.row.contains(x.el)&&x.el.value===x.v&&x.el.validity.valid;
 for(const x of plans){
   if(!safe(x)||!plans.slice(0,attempted).every(placed))break;
   const e=x.el;
   const proto=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
   Object.getOwnPropertyDescriptor(proto,'value').set.call(e,x.v);attempted++;entered.add(e);
   e.dispatchEvent(new Event('input',{bubbles:true}));
   if(e.isConnected&&e.value===x.v)e.dispatchEvent(new Event('change',{bubbles:true}));
   if(!placed(x))break;
 }
 return new Promise(resolve=>setTimeout(()=>{
   const live=collect();
   const good=agrees()&&JSON.stringify(layout())===structure;
   const status=plans.slice(0,attempted).map(x=>({key:x.key,ok:!!(good&&placed(x)&&
     live?.some(y=>y.key===x.key&&y.el===x.el&&y.row===x.row&&y.name===x.name))}));
   const count=status.filter(x=>x.ok).length;
   resolve({verified:count===plans.length,count,attempted,selected:plans.length,...(request.explain?{status}:{})});
 },450));
}
