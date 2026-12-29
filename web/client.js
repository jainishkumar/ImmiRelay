'use strict';
globalThis.createClient = function({esc,dl,show,render,context,load,mark}) {
  const $=s=>document.querySelector(s);
  let firm, approved=false, blocked='', payload, epoch=0, busy=false;
  const labels={setup:'Household',intake:'Personal details',program:'Program questions',review:'Review',documents:'Checklist & return'};
  const btn=(a,label,primary=false)=>'<button type="button" class="btn '+(primary?'primary':'')+'" data-client="'+a+'">'+label+'</button>';
  const template=document.querySelector('meta[name="ir-invite"]').content;
  const root=location.href.split('#')[0], hash=location.hash;
  const offline=location.protocol==='file:';
  const preview=location.hostname==='jainishkumar.github.io';
  const header=()=>'<header class="clientHead"><img alt="ImmiRelay" src="'+BRAND['ImmiRelay-Primary']+'"><div>Secure client intake</div></header>';
  function brand() {
    const profile=firm.profile;
    return '<div class="officeIdentity">'+(profile.logo?'<img class="firmIcon" alt="" src="data:image/jpeg;base64,'+IR.b64(Relay.decode(profile.logo))+'">':'')+
      '<div><strong>'+esc(profile.firm)+'</strong><div class="mini">'+esc([profile.consultant,profile.licence,profile.email].filter(Boolean).join(' · '))+'</div></div></div>';
  }
  async function start(){
    document.body.classList.add('client');
    try {
      if(!window.isSecureContext || window.top!==window.self || location.search)throw Error();
      if(offline ? (template==='IR_OFFLINE_PACKET'||!!hash) :
         (location.protocol!=='https:'||!hash.startsWith('#ir8=')||template!=='IR_OFFLINE_PACKET'))throw Error();
      firm=await Relay.readInvitation(offline?template:hash.slice(5),offline?'offline':root);
    }catch{
      blocked='Ask your consultant for the complete invitation. Check the website address and open it directly in a current browser. Offline users should open the personalized HTML file, without adding a link.';
    }
    render();
  }
  function gate(){
    return header()+'<main class="clientBody narrow">'+(blocked?
      '<div class="card"><h1>Invitation unavailable</h1><p>'+esc(blocked)+'</p></div>':
      !firm?'<p>Checking invitation…</p>':
      '<div class="card">'+brand()+'<h1>Confirm your consultant</h1><p>Confirm the website or file source with the firm using a phone number you already trust. Ask for its 16-character verification code separately. The firm details above were supplied by the sender.</p>'+
      (preview?'<div class="banner">Hosted development preview. Use fictional information for testing until security review and live validation are complete. Your answers remain in this browser tab; the return file is encrypted locally.</div>':'')+
      '<div class="field"><label for="verifyCode">Firm verification code</label><input id="verifyCode" maxlength="24" autocomplete="off" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX"></div>'+
      '<p>Your answers stay in this tab until you download or share them. Save a private draft before closing. After 15 minutes without activity the page clears. Only share the final encrypted return with the intended firm.</p>'+
      '<label class="tick"><input id="consent" type="checkbox">I confirmed the source, have permission to provide these household details and agree to prepare them for this firm.</label><div id="clientNote" role="alert"></div><div class="bottom">'+btn('begin','Start intake',true)+'</div></div>')+
      '<p class="mini">ImmiRelay v0.15.2-dev by Flownex · Independent of IRCC · No account or government login required</p></main>';
  }
  function layout(view,body){
    const pos=Object.keys(labels).indexOf(view);
    return header()+'<main class="clientBody"><div class="clientTools">'+brand()+'<div class="actions">'+btn('draft','Save draft')+btn('resume','Resume draft')+btn('exit','Clear')+'</div></div>'+
      '<div class="clientProgress"><span>Step '+(pos+1)+' of 5</span><span>Save before closing · 15 min idle limit</span></div>'+
      '<div class="progress"><i style="width:'+((pos+1)*20)+'%"></i></div>'+
      '<nav class="stages">'+Object.entries(labels).map(([key,label])=>'<button data-action="'+key+'" '+(view===key?'aria-current="step"':'')+' '+(view==='setup'&&key!=='setup'?'disabled':'')+'>'+label+'</button>').join('')+'</nav>'+
      '<div id="draftBox" hidden></div>'+body+
      '<p class="mini">ImmiRelay v0.15.2-dev by Flownex · Always check with your consultant before sharing. No application is submitted here.</p></main>';
  }
  function setup(c) {
    return '<h1>Who is in your household?</h1><p class="intro">Include your spouse or partner and dependants, even if they will stay behind. Confirm uncertain relationships with your consultant.</p>'+
      '<div class="card"><input type="hidden" id="label" value="Client intake"><input type="hidden" id="program" value="'+esc(IR.pathwayValue(c))+'"><div class="grid">'+
      '<div class="field"><label>Relationship status</label><select id="marital">'+['Single','Married','Common-law','Separated','Divorced','Widowed','Annulled'].map(x=>'<option '+(x===c.marital?'selected':'')+'>'+x+'</option>').join('')+'</select></div>'+
      '<div class="field"><label>Include a spouse or partner profile?</label><select id="partner"><option value="no">No</option><option value="yes" '+(c.partner?'selected':'')+'>Yes</option></select></div>'+
      '<div class="field"><label>Number of dependent children</label><input type="number" id="count" min="0" max="30" value="'+c.children.length+'"></div></div>'+
      '<div class="bottom"><button class="btn primary" data-action="applysetup">Continue to personal details</button></div></div>';
  }
  function review(c) {
    const v=IR.issues(c);
    return '<h1>Review your answers</h1><p class="intro">'+v.done+' of '+v.total+' core prompts answered. Confirm anything unclear with your consultant. You may return an incomplete intake for help.</p>'+
      '<article class="card"><h2>'+v.items.length+' items to check</h2>'+
      (v.items.map(x=>'<div class="rowline"><div><strong>'+esc(x.person)+' · '+esc(x.section)+'</strong><br>'+esc(x.message)+'</div></div>').join('')||'<p>No issues detected by the basic checks. Review each person and the program details yourself.</p>')+
      '<div class="bottom"><button class="btn" data-action="intake">Edit details</button><button class="btn primary" data-action="documents">View my checklist</button></div></article>';
  }
  function choice(list,value){return list.map(v=>'<option '+(v===value?'selected':'')+'>'+esc(v)+'</option>').join('')}
  function documents(c){
    const plan=IR.checklist(c),count=IR.issues(c).items.length;
    let group='';
    return '<h1>Your document checklist</h1><p class="intro">Collect the applicable documents. Confirm conditional items with your firm. Share supporting documents separately through its approved channel.</p>'+
      '<div class="card"><h2>Tailor this list</h2><div class="grid">'+Object.entries(IR.conditions).map(([k,v])=>'<div class="field"><label>'+esc(v)+'</label><select data-condition="'+k+'"><option value="">Select…</option>'+choice(['Yes','No','Unsure'],c.collection.conditions[k])+'</select></div>').join('')+'</div></div>'+
      '<div class="card"><h2>'+plan.length+' items to review</h2><p>Planning checklist based on your household and selected pathway. Compare with the current official checklist. Confirm current instructions and translations with your consultant. Your selections report progress only.</p>'+
      plan.map(item=>{
        const head=group!==item.group?'<h3 class="groupTitle">'+esc(item.group)+(item.person&&item.person!==item.group?' · '+esc(item.person):'')+'</h3>':'';
        group=item.group;
        return head+'<div class="rowline"><div><strong class="kind">'+esc(item.kind)+'</strong><div>'+esc(item.label)+'</div></div><select aria-label="'+esc(group+' '+item.label)+'" data-ready="'+item.key+'">'+choice(IR.readyStates,c.collection.status[item.key])+'</select></div>';
      }).join('')+'<div class="bottom">'+btn('pdf','Download checklist PDF')+'</div><p class="mini">The PDF omits names but can reveal family circumstances. Keep it private. It is not encrypted.</p></div>'+
      '<div class="card"><h2>Return your answers</h2><p>Send one encrypted file to <strong>'+esc(firm.profile.firm)+'</strong>. No attachments, private draft or unlock code are needed. Only the firm can open the return. Save a separate draft first if you need to edit later.</p>'+
      (count?'<div class="banner">'+count+' review items remain. You can send your answers for help.</div>':'')+
      '<label class="tick"><input id="sendConsent" type="checkbox">I checked the recipient and agree to include all household answers and document progress'+(count?', including incomplete answers':'')+'.</label>'+
      '<div role="status" id="clientNote"></div><div class="bottom">'+btn('finish','Prepare encrypted return',true)+'</div><section id="readyFile" hidden></section></div>';
  }
  function clear(){epoch++;busy=false;approved=false;payload=null}
  function invalidate(){
    payload=null;
    if($('#readyFile')){$('#readyFile').replaceChildren();$('#readyFile').hidden=true}
    if($('#sendConsent'))$('#sendConsent').checked=false;
  }
  document.addEventListener('change',e=>{
    const el=e.target,c=context();
    if(!approved)return;
    if(el.dataset.condition){c.collection.conditions[el.dataset.condition]=el.value;mark(true);invalidate();const y=scrollY;render();scrollTo(0,y)}
    if(el.dataset.ready){c.collection.status[el.dataset.ready]=el.value;mark(true);invalidate()}
    if(el.id==='sendConsent'&&!el.checked)invalidate();
  });
  function draftPanel(html){
    const box=$('#draftBox');
    box.className='card';box.hidden=false;box.innerHTML=html+'<div role="status" id="draftNote"></div>'+btn('close','Dismiss');
    box.scrollIntoView({block:'center'});
  }
  async function act(action){
    if(!firm||blocked||busy)return;
    const c=context(),ticket=epoch,live=()=>ticket===epoch&&context()===c;
    busy=true;
    try{
      if(action==='begin'){
        const v=$('#verifyCode').value.toUpperCase().replace(/[ -]/g,'');
        if(!$('#consent').checked || v!==firm.code.replaceAll('-',''))throw Error('Check the code with your firm and confirm the statement before starting.');
        approved=true;
        if(firm.caseRef)c.id=firm.caseRef;
        Object.assign(c,IR.pathwayChoice(firm.pathway==='pnp'?'pnp':'pathway:'+firm.pathway));
        c.collection={conditions:{},requests:[...firm.requests],status:{}};
        render();return;
      }
      if(!approved)return;
      if(action==='exit'&&confirm('Clear all answers and leave? Save a draft first.')){clear();load(IR.empty(),'setup');mark(false);return}
      if(action==='close'){$('#draftBox').replaceChildren();$('#draftBox').hidden=true;return}
      if(action==='draft'){
        const code=Relay.encode(Relay.random(18));
        const raw=await IR.seal({...c,label:'Draft '+firm.code},code);
        if(!live())return;
        dl(new Blob([raw],{type:'application/octet-stream'}),'Personal-'+c.id.slice(0,8)+'.immidraft');
        draftPanel('<h2>Save your draft code separately</h2><p>Keep this code in a safe place. You need both the downloaded file and this code to resume with the same invitation. Keep them private. A new code is issued each time.</p><code class="secret" id="draftCode">'+code+'</code>');
        return;
      }
      if(action==='resume'){
        draftPanel('<h2>Open your private draft</h2><p>This replaces the current answers. Use your original invitation and the code that came with this draft.</p><div class="field"><label for="savedDraft">Draft file</label><input id="savedDraft" type="file" accept=".immidraft"></div><div class="field"><label for="draftPassword">Private draft code</label><input type="password" autocomplete="off" id="draftPassword" maxlength="32"></div>'+btn('read','Open draft',true));return;
      }
      if(action==='read'){
        const file=$('#savedDraft').files[0],code=$('#draftPassword').value.trim();
        if(!file||file.size>17*1024*1024)throw Error('Select a valid draft file.');
        const draft=Relay.clientCase(await IR.unseal(await file.text(),code,true));
        if(IR.pathway(draft)?.id!==firm.pathway || draft.label!=='Draft '+firm.code || firm.caseRef&&draft.id!==firm.caseRef || JSON.stringify(draft.collection.requests)!==JSON.stringify(firm.requests))
          throw Error('Open the original invitation for this draft.');
        if(!live())return;
        if(!confirm('Replace current answers with the saved draft?'))return;
        draft.label='Client intake';load(draft,'setup');return;
      }
      if(action==='pdf')dl(checklistPDF(c),'Document-Checklist.pdf');
      if(action==='finish'){
        if(!$('#sendConsent')?.checked)throw Error('Review the recipient and confirm before exporting.');
        if(!c.adults[0].data.surname?.trim())throw Error('Add the principal applicant’s family name before returning the intake.');
        const frozen=JSON.stringify(c), view=$('#readyFile');
        const raw=await Relay.sealReturn(firm,c);
        if(!live()||!view.isConnected||frozen!==JSON.stringify(c)||!$('#sendConsent').checked)return;
        payload=new File([raw],'Intake-'+crypto.randomUUID().slice(0,8)+'.immirelay',{type:'application/octet-stream'});
        view.hidden=false;
        view.innerHTML='<h3>Your encrypted file is ready</h3><p>Send the file as a document using your firm’s approved email, WhatsApp or secure transfer option. Verify the address or number independently. Nothing was sent automatically.</p>'+btn('download','Download encrypted file',true)+
          (navigator.canShare?.({files:[payload]})?' '+btn('share','Share encrypted file'):'')+'<p id="returnStatus" role="status"></p>';
        view.scrollIntoView({block:'center'});
      }
      if((action==='download'||action==='share')&&payload&&$('#sendConsent')?.checked){
        if(action==='download')dl(payload,payload.name);
        else await navigator.share({files:[payload]});
        if(live()&&$('#returnStatus'))$('#returnStatus').textContent='Check delivery with your consultant. Keep any private draft code separate.';
      }
    }catch(err){
      if(!live())return;
      const msg=err.name==='AbortError'?'Sharing cancelled. You can still download the file.':err.message;
      const node=$(action==='read'?'#draftNote':'#clientNote');
      if(node){node.textContent=msg;node.scrollIntoView({block:'nearest'})}else show(msg);
    }finally{if(epoch===ticket)busy=false}
  }
  document.addEventListener('click',e=>{const b=e.target.closest('[data-client]');if(b)act(b.dataset.client)});
  window.addEventListener('hashchange',()=>{clear();blocked='This link changed. Reopen the original invitation.';load(IR.empty(),'setup')});
  return {start,gate,layout,setup,documents,review,clear,active:()=>approved,drop:()=>{payload=null}};
};
