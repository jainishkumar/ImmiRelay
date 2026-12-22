// Serialized by chrome.scripting into an isolated world. Never send intake rows
// during discovery. Return only allowlisted keys, field formats and availability.
function inspectRows({form,person},request) {
 const deny=error=>({error});
 const previous=globalThis.__immirelayRowApproval;
 delete globalThis.__immirelayRowApproval;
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
    ['personal','Activities|Personal history',{from:'From',to:'To (blank = present)|To',activity:'Activity / job title|Activity',organization:'Employer / school or N/A|Name of employer or school',location:'City and country',status:'Immigration status|Status in country or territory'}],
    ['addresses','Residential addresses|Address history',{from:'From',to:'To (blank = present)|To',address:'Unit, street, city, region, postal code, country|Full address'}],
    ['org','Organizations|Membership or association with organizations',{from:'From',to:'To',name:'Name / type',location:'City/country|City and country',role:'Position / activities'}],
    ['gov','Government roles|Government positions',{from:'From',to:'To',department:'Country / department',role:'Position / activities'}],
    ['mil','Military / paramilitary|Military and paramilitary service',{from:'From',to:'To',service:'Country, branch, unit, commander, rank',details:'Reason ended / additional details'}],
  ],
  'IMM 5406':[
    ['parents','Parents|Parent',{relationship:'Relationship',name:'Full legal name|Full name',native:'Name in native script',maiden:'Birth / maiden surname|Family name at birth',dob:'Date of birth',birthplace:'Place / country of birth',marital:'Marital status / citizenship',address:'Current address (or death date/place)',email:'Email (if available)|Email address'}],
    ...[['children','All children|Child|Children'],['siblings','All siblings|Sibling|Brothers and sisters']].map(([key,group])=>[key,group,{relation:'Relationship',name:'Full legal name|Full name',native:'Name in native script',dob:'Date of birth',birthplace:'Country of birth',marital:'Marital status',address:'Current full address (or death details)',email:'Email, if available|Email address'}]),
  ],
  'IMM 5562':[
    ['travel','International trips|Trip|Travel history',{departure:'Departure|Departure date|Date of departure',return:'Return|Return date|Date of return',destination:'City and country|Destination (city and country)',reason:'Purpose / transit / duration'}],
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
 const groupTitle=(e)=>all(':scope > legend,:scope > h2,:scope > h3,:scope > h4',e);
 const persons=()=>all('fieldset,section').filter(e=>groupTitle(e).length===1&&aliases.includes(label(groupTitle(e)[0])));
 const scopes=persons();
 if(scopes.length!==1)return deny('The selected person needs one clearly labelled section.');
 const scope=scopes[0],origin=location.href;
 const boundary=hs[0].closest('main,article,form')||document.body;
 if(!boundary.contains(scope))return deny('The form and selected person are in different sections.');
 const numberAndRow=(s)=>{
  for(const [id,names,labels] of configs[form]){
    for(const group of names.split('|')){
      if(!s.startsWith(group))continue;
      const suffix=s.slice(group.length);
      const m=suffix.match(/^(?: · entry | - entry | entry | )([1-9]\d{0,2})$/i);
      if(m&&+m[1]<=500)return {id,group,idx:+m[1]-1,labels};
    }
  }
  return null;
 };
 const blank=e=>e.type==='select-one'?e.selectedIndex===0&&e.options[0]?.text.trim()==='Select':e.value==='';
 const textLabel=e=>e.labels?.length===1&&visible(e.labels[0])?label(e.labels[0]):'';
 function collect(){
  if(!validPage()||origin!==location.href||role!==getRole()||headings().length!==1||headings()[0]!==hs[0]||
     label(hs[0]).match(/\bIMM\s*(\d{4})\b/i)?.[1]!==form.slice(-4)||persons().length!==1||persons()[0]!==scope)
    return null;
  const rows=new Set(),keys=new Set(),list=[];
  for(const row of all('fieldset,section',scope)){
   const titles=groupTitle(row);
   if(titles.length!==1)continue;
   const heading=label(titles[0]),r=numberAndRow(heading);
   if(!r)continue;
   if(row.parentElement.closest('fieldset,section')!==scope)return null;
   const rowID=r.id+'.'+r.idx;
   if(rows.has(rowID))return null;
   rows.add(rowID);
   for(const el of all('input,select,textarea',row)){
    if(el.closest('fieldset,section')!==row)continue;
    const name=textLabel(el);
    const col=Object.keys(r.labels).find(k=>r.labels[k].split('|').includes(name));
    if(!col)continue;
    const key=rowID+'.'+col;
    if(keys.has(key))return null;
    keys.add(key);
    const type=el.type;
    const date=['dob','departure','return'].includes(col),month=['from','to'].includes(col);
    const format=date?'YYYY-MM-DD':month?'YYYY-MM':type==='select-one'?'option':'text';
    const correct=date?type==='date'||(type==='text'&&el.placeholder==='YYYY-MM-DD'):
       month?type==='month'||(type==='text'&&el.placeholder==='YYYY-MM'):
       ['text','textarea','select-one'].includes(type)||(col==='email'&&type==='email');
    // Do not merge our fields into a partially populated row belonging to another record.
    const populated=all('input:not([type=hidden]),select,textarea',row).some(e=>
      ['radio','checkbox'].includes(e.type)?e.checked:!['button','submit','reset'].includes(e.type)&&!blank(e));
    list.push({key,name:heading+' · '+name,format,el,row,type,available:!!(correct&&!populated&&accessible(el)&&blank(el))});
   }
  }
  return list;
 }
 const list=collect();
 if(!list?.length)return deny('No unambiguous, numbered rows. Add the correct row manually or use the individual copy buttons.');
 const fields=list.map(({key,name,format,available})=>({key,name,format,available}));
 const signature=JSON.stringify([origin,form,role,person,fields,list.map(x=>[x.el.id,x.type,x.el.name,x.el.maxLength,x.el.pattern,x.el.placeholder,x.el.min,x.el.max])]);
 if(!request){
   const token=crypto.randomUUID();
   globalThis.__immirelayRowApproval={token,scope,signature,list,until:performance.now()+45000};
   setTimeout(()=>{if(globalThis.__immirelayRowApproval?.token===token)delete globalThis.__immirelayRowApproval;},45000);
   return {token,kind:form,role,fields};
 }
 if(!previous||request.token!==previous.token||previous.until<performance.now()||previous.scope!==scope||
    signature!==previous.signature||previous.list.length!==list.length||
    list.some((x,i)=>previous.list[i].el!==x.el||previous.list[i].row!==x.row)||request.role!==role)
    return deny('The form, person or row changed. Check again.');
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
   if(f.format==='YYYY-MM-DD'&&(!/^\d{4}-\d\d-\d\d$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v))return deny('Check the date.');
   if(f.format==='YYYY-MM'&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(v))return deny('Check the month.');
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
 function safe(x){
   const e=x.el;
   if(!accessible(e)||!blank(e)||performance.now()>previous.until||!validPage()||location.href!==origin||getRole()!==role)return false;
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
   Object.getOwnPropertyDescriptor(proto,'value').set.call(e,x.v);attempted++;
   e.dispatchEvent(new Event('input',{bubbles:true}));
   if(e.isConnected&&e.value===x.v)e.dispatchEvent(new Event('change',{bubbles:true}));
   if(!placed(x))break;
 }
 return new Promise(resolve=>setTimeout(()=>{
   const live=collect();
   const count=plans.slice(0,attempted).filter(x=>placed(x)&&live?.some(y=>y.key===x.key&&y.el===x.el&&y.row===x.row&&y.name===x.name)).length;
   resolve({verified:count===plans.length,count,attempted,selected:plans.length});
 },450));
}
