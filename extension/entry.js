// This function runs in the extension isolated world, on an explicit activeTab
// grant. Scan receives a field dictionary with NO applicant values. An approved
// request is bound to a single document, route, field, node and 45-second nonce.
function inspectWorksheet(spec,req) {
  'use strict';
  const prev=globalThis.__desk09;
  delete globalThis.__desk09;
  const stop=error=>({error});
  const path=location.pathname;
  const pr=spec.route==='pr';
  const origin=pr?'https://prson-srpel.apps.cic.gc.ca':'https://onlineservices-servicesenligne.cic.gc.ca';
  if(window!==top||location.origin!==origin||document.visibilityState!=='visible'||
     !(pr?/^\/en\/(rep\/)?applications?\/new\/?$/.test(path):/^\/(?:eapp|mycic)\/[a-z0-9_./-]+$/i.test(path))||
     /(?:login|logout|signin|account|payment|checkout|password|signature|declar|security|upload|consent|authentication|confirm|submit|review|register|dashboard|transmit|otp|challenge|captcha|fee|terms)/i.test(path)||
     document.querySelector('input[type=password],input[autocomplete=one-time-code],dialog[open],[aria-modal=true],iframe[src*="captcha"]')||
     /^fr/i.test(document.documentElement.lang))
    return stop('Unsupported location or protected step. Use manual entry.');
  const shown=e=>!!e?.isConnected&&!e.closest('[hidden],[inert],[aria-hidden=true]')&&e.getClientRects().length&&
     e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true,opacityProperty:true,visibilityProperty:true});
  const norm=s=>s.toLowerCase().replace(/[’]/g,"'").replace(/\s+/g,' ').replace(/\s*\(required\)\s*/g,' ').replace(/[\s*:]+$/,'').trim();
  const getHeaders=()=>[...document.querySelectorAll('h1,h2,h3,legend,[role=heading],header,nav')].filter(shown).map(e=>norm(e.innerText));
  const headers=getHeaders();
  const has=re=>headers.some(t=>re.test(t));
  if(has(/\b(?:payment|review and submit|sign in|signature|declaration|consent|security questions?|terms and conditions|verification code|log in|transmit|upload documents|spouse|dependant|dependent child|co.applicant)\b/))
    return stop('Review the step and person manually.');
  const rep=has(/\b(authorized paid representative(s)? portal|apr portal|representative (pr |permanent residence )?portal|your applications dashboard)\b/);
  if(!rep||has(/\bmy applications\b/))return stop('An English representative page could not be confirmed.');
  const scopes={
    setup:pr?/^(?:start (?:a )?new application|new application|create (?:a )?new application|application details)$/:/^(?:application information|information for (?:your )?client|client information|new application|application details)$/,
    person:/^(personal details|information for (?:your )?client|client information|principal applicant|personal information)$/,
    passport:/^(?:passport|passport details|passport or travel document|travel document)$/,
    eligibility:/^(?:apply for express entry|eligibility|language test|language results|official languages|language test results|eligibility questionnaire)$/,
    profile:/^(?:express entry profile|application details|settlement funds|official languages)$/,
    visit:/^(?:details of visit to canada|visit details|purpose of visit)$/,
    work:/^(?:work history|employment|employment details|work experience)$/,
    study:/^(?:education|education history|study and languages)$/,
    travel:/^(?:travel history|trips)$/
  };
  const program={pr:/\b(?:permanent residence|new application|non-express entry|provincial nominee)\b/,
    ee:/\b(?:express entry profile|apply for express entry|express entry eligibility)\b/,
    ita:/\b(?:application for permanent residence|permanent residence application|e-apr|eapr)\b/,
    trv:/\b(?:visitor visa|temporary resident visa)\b/};
  if(!Object.hasOwn(program,spec.route)||!has(program[spec.route])||
     (spec.route==='ita'&&!has(/\bexpress entry\b/))||
     (spec.route==='ee'&&has(program.ita))||
     (spec.route==='trv'&&has(/\b(?:express entry|study permit|work permit)\b/))||
     (!pr&&spec.route!=='trv'&&has(program.trv))||
     (pr&&spec.group!=='setup')||!Object.hasOwn(scopes,spec.group)||!has(scopes[spec.group]))
    return stop('Program or section not recognized. Match the section in the draft or use manual entry.');
  const controls=[...document.querySelectorAll('input,select')];
  if(controls.some(el=>shown(el)&&el.type==='password'))return stop('Protected step. Use manual entry.');
  const hits=[];
  for(const field of spec.fields){
    const found=controls.filter(el=>el.labels?.length===1&&field.aliases.some(a=>norm(a)===norm(el.labels[0].innerText||el.labels[0].textContent)));
    if(found.length!==1)continue;
    const node=found[0], label=node.labels[0], kind=node.type;
    if(!shown(node)||!shown(label)||node.matches(':disabled,[readonly],[aria-readonly=true],[aria-disabled=true]')||
       node.closest('[aria-disabled=true],[aria-readonly=true]')||node.value!==''||
       (field.date?kind!=='date':!['text','number','select-one'].includes(kind))||
       /password|security|email|pin\b|token|username|verification|passcode|captcha|one-time/i.test([node.name,node.id,node.autocomplete].join(' ')))continue;
    if(spec.repeated){
      const block=node.closest('fieldset,[role=group],section');
      const title=block?.querySelector(':scope > legend,:scope > h2,:scope > h3');
      if(!title||!shown(title)||!new RegExp('^(?:entry|job|trip|school|employment|work experience|education|travel) (?:#)?'+spec.index+'$').test(norm(title.innerText)))continue;
    }
    hits.push({key:field.key,node,label,caption:norm(label.innerText),kind});
  }
  const signature=JSON.stringify([spec,headers,location.href]);
  if(!req){
    if(!hits.length)return stop('No unique supported blank fields here. Completed and unfamiliar fields stay manual.');
    const token=crypto.randomUUID();
    globalThis.__desk09={signature,token,hits,time:performance.now()};
    setTimeout(()=>{if(globalThis.__desk09?.token===token)delete globalThis.__desk09;},45000);
    return {token,fields:hits.map(h=>({key:h.key,alias:spec.fields.find(x=>x.key===h.key).aliases.find(a=>norm(a)===h.caption)}))};
  }
  if(!prev||prev.signature!==signature||prev.token!==req.token||performance.now()-prev.time>45000||
     hits.length!==prev.hits.length||hits.some((h,i)=>['node','label','kind','key','caption'].some(k=>h[k]!==prev.hits[i][k])))
    return stop('Page changed or approval expired. Check again.');
  const h=hits.find(x=>x.key===req.key), val=req.value;
  if(!h||typeof val!=='string'||!val.trim()||val.length>240||/[\u0000-\u001f]/.test(val))return stop('Invalid or unavailable value.');
  const e=h.node;
  const r=e.getBoundingClientRect();
  const topNode=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
  if(!e.contains(topNode))return stop('Bring the field fully into view and check again.');
  let dest=val;
  if(h.kind==='select-one'){
    const options=Array.from(e.options).filter(o=>!o.disabled&&!o.hidden&&!o.closest('optgroup[disabled]')&&o.value&&norm(o.text)===norm(val));
    if(options.length!==1||Array.from(e.options).filter(o=>o.value===options[0].value).length!==1)return stop('Choose this option manually.');
    dest=options[0].value;
  }else{
    if(e.maxLength>=0&&val.length>e.maxLength)return stop('Value exceeds the field limit.');
    const probe=e.cloneNode(false);
    probe.value=val;
    if(probe.value!==val||!probe.validity.valid)return stop('Value does not match the field format.');
  }
  const proto=h.kind==='select-one'?HTMLSelectElement.prototype:HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto,'value').set.call(e,dest);
  e.dispatchEvent(new Event('input',{bubbles:true}));
  if(e.isConnected&&e.value===dest)e.dispatchEvent(new Event('change',{bubbles:true}));
  return new Promise(resolve=>setTimeout(()=>resolve({verified:signature===JSON.stringify([spec,getHeaders(),location.href])&&shown(e)&&
     e.value===dest&&e.validity.valid&&e.getAttribute('aria-invalid')!=='true'&&e.labels?.[0]===h.label&&norm(h.label.innerText)===h.caption}),300));
}

globalThis.DeskEntry=(()=>{
  const target=(route,url)=>{
    try{
      const u=new URL(url);
      if(u.username||u.password)return false;
      return route==='pr' ? u.origin==='https://prson-srpel.apps.cic.gc.ca'&&/^\/en\/(rep\/)?applications?\/new\/?$/.test(u.pathname)
        :u.origin==='https://onlineservices-servicesenligne.cic.gc.ca'&&/^\/(?:eapp|mycic)\//.test(u.pathname);
    }catch{return false;}
  };
  const schema=(d,g,i)=>{
    const row=d.sections[g.id][i];
    if(!row||d.sample||Desk.review(d).errors.length)throw Error('Resolve errors first. Sample cases are always blocked.');
    return {route:d.route,group:g.id,index:i+1,repeated:g.repeat,fields:g.fields.filter(x=>x.aliases.length&&
      (d.route!=='pr'||x.key==='title')&&Desk.active(row,x)&&row[x.key]?.trim()&&Desk.valid(x,row[x.key]))
      .map(x=>({key:x.key,aliases:x.aliases,date:x.type==='date'}))};
  };
  async function active(route){
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    if(!tab||!target(route,tab.url))throw Error('Open the authorized representative form and click the extension icon there. Other pages stay manual.');
    return tab;
  }
  async function scan(d,g,i){
    const spec=schema(d,g,i);
    if(!spec.fields.length)throw Error('No reviewed answer candidates in this section. Use manual entry or the separate PNP filing assistant.');
    const t=await active(d.route);
    const [r]=await chrome.scripting.executeScript({target:{tabId:t.id},func:inspectWorksheet,args:[spec,null]});
    if(!r?.documentId||!r.result?.token)throw Error(r?.result?.error||'Cannot verify this form.');
    return {tab:t.id,doc:r.documentId,spec,...r.result,expires:Date.now()+45000};
  }
  async function fill(d,g,i,preview,key,isCurrent){
    const spec=schema(d,g,i),tab=await active(d.route);
    if(!isCurrent()||Date.now()>preview.expires||tab.id!==preview.tab||!preview.fields.some(x=>x.key===key)||
      JSON.stringify(preview.spec)!==JSON.stringify(spec))throw Error('Tab, answers or approval changed. Check again.');
    const req={key,token:preview.token,value:d.sections[g.id][i][key]};
    const [r]=await chrome.scripting.executeScript({target:{tabId:tab.id,documentIds:[preview.doc]},func:inspectWorksheet,args:[spec,req]});
    return r?.result||{};
  }
  return {scan,fill,schema,target};
})();
