'use strict';
// Office-only workflow controller. Keys and case records live only in memory;
// a signed encrypted .immivault backup preserves the case queue offline.
globalThis.createOffice = function({esc,dl,show,render,loadReturn,context,go,clearCase,onSaved}) {
  const $=s=>document.querySelector(s);
  const templateName='intake-v0.13.0-dev.html';
  let firm,pending,entries=[],self=null,epoch=0,screen='open',link='',offline='',destination='',busy=false,dirty=false;
  const btn=(a,label,primary=false,disabled=false)=>'<button type="button" class="btn '+(primary?'primary':'')+'" data-office="'+esc(a)+'" '+(disabled?'disabled':'')+'>'+esc(label)+'</button>';
  const nav=(a,label,primary=false)=>'<button class="btn '+(primary?'primary':'')+'" data-action="'+a+'">'+esc(label)+'</button>';
  const inp=(key,title,type='text',attrs='')=>'<div class="field"><label for="'+key+'">'+title+'</label><input autocomplete="off" type="'+type+'" id="'+key+'" '+attrs+'></div>';
  const pass=()=>inp('master','Master password · 14+ characters','password','maxlength="256"')+inp('repeat','Confirm password','password','maxlength="256"');
  const title=(s,sub='')=>'<h1>'+esc(s)+'</h1>'+(sub?'<p class="intro">'+esc(sub)+'</p>':'');
  const note='<div id="officeNote" role="status" aria-live="polite"></div>';
  const logo=p=>p.logo?'<img class="firmIcon" alt="" src="data:image/jpeg;base64,'+IR.b64(Relay.decode(p.logo))+'">':'';
  const stage={draft:'Draft',prepared:'Invitation ready',sent:'Sent (confirmed)',received:'Intake received',review:'In review',approved:'Review approved',exported:'Copilot file ready'};
  const active=()=>entries.find(e=>e.record===context())||(self?.record===context()?self:null);
  const entry=(r)=>({record:r,status:'draft',invitation:null,approval:''});
  const liveName=e=>e.record.label;
  const caseBadge=e=>'<span class="case-status status-'+e.status+'">'+stage[e.status]+'</span>';
  function lock(){epoch++;firm=pending=null;entries=[];self=null;link=offline=destination='';screen='open';busy=dirty=false;$('#copilotCode')?.remove();}
  function discardLink(){link=offline=destination='';const n=$('#invitation');if(n){n.hidden=true;n.replaceChildren();}}
  function select(e,view){discardLink();loadReturn(e.record,view); }
  function markChanged(){
    const e=active();if(!e)return;
    if(e.approval){e.approval='';e.status='review';}
    else if(e.status==='received')e.status='review';
    if(firm&&entries.includes(e))dirty=true;
    $('#copilotCode')?.replaceChildren();
  }
  function adopt(record){
    if(record.demo)throw Error('Example records cannot be added to a filing workspace.');
    IR.validateCase(record);
    if(firm){
      if(entries.some(e=>e.record.id===record.id))throw Error('This case is already in the workspace. Open it from the case list instead.');
      if(entries.length>=50)throw Error('Workspace limit is 50 cases. Use a separate encrypted backup.');
      const e=entry(record);e.status='review';entries.push(e);dirty=true;select(e,'review');
    }else{self=entry(record);self.status='review';select(self,'review');}
  }
  function summary(e){
    return '<section class="case-strip"><div><strong>'+esc(liveName(e))+'</strong><small>'+esc(IR.personName(e.record.adults[0]))+' · '+(e.record.adults.length+e.record.children.length)+' household members</small></div>'+caseBadge(e)+'</section>';
  }
  function chooseCases(next){
    return entries.length?'<div class="case-list">'+entries.map(e=>'<div class="case-row"><div><strong>'+esc(liveName(e))+'</strong><small>'+esc(IR.personName(e.record.adults[0]))+' · '+esc(PR_SCHEMA.programs.find(p=>p.id===e.record.program)?.title||'PR case')+'</small></div>'+caseBadge(e)+btn('select|'+e.record.id+'|'+next,'Open')+'</div>').join('')+'</div>':'<div class="empty-state"><h3>No cases yet</h3><p>Create a case to start an intake invitation.</p></div>';
  }
  function officeView(){
    const key=inp('keyFile','Encrypted firm key (.immikey)','file','accept=".immikey"');
    if(screen==='new')return title('Create your firm workspace','Set up your firm identity once. Clients never receive your private key.')+'<article class="card"><h2>Firm details</h2><div class="grid">'+inp('firmName','Firm name','text','maxlength="85"')+inp('consultant','Consultant name','text','maxlength="80"')+inp('licence','RCIC number','text','maxlength="24"')+inp('emailFirm','Office email','email','maxlength="128"')+inp('firmLogo','Optional logo · JPEG or PNG','file','accept="image/png,image/jpeg"')+'</div><h2>Protect your key</h2><div class="grid">'+pass()+'</div>'+note+'<div class="bottom">'+btn('cancel','Back')+btn('create','Create encrypted key',true)+'</div></article>';
    if(screen==='backup')return title('Verify your key backup','Keep the encrypted key and recovery code in separate secure locations.')+'<article class="card"><h2>Download the firm key</h2>'+btn('download','Download .immikey backup',true)+'<h2>Save your recovery code separately</h2><code class="secret" id="recoveryDisplay">'+esc(pending.recovery)+'</code><h2>Verify the backup</h2><div class="grid">'+key+inp('master','Re-enter master password','password')+'</div><label class="tick"><input id="stored" type="checkbox">I stored the recovery code separately.</label>'+note+'<div class="bottom">'+btn('cancel','Cancel')+btn('unlock','Verify and open workspace',true)+'</div></article>';
    if(screen==='recover')return title('Recover firm key','Use your existing key backup and recovery code. This replaces the master password, not the firm identity.')+'<article class="card"><div class="grid">'+key+inp('recovery','Recovery code','password')+pass()+'</div>'+note+'<div class="bottom">'+btn('cancel','Back')+btn('restore','Create replacement key',true)+'</div></article>';
    if(!firm)return title('Firm workspace','Manage case files and your firm identity on this device.')+'<div class="officeIntro"><div class="card"><h2>Open firm workspace</h2>'+key+inp('master','Master password','password','maxlength="256"')+note+'<div class="bottom">'+btn('unlock','Unlock workspace',true)+'</div>'+btn('recover','Use recovery code')+'</div><div class="card navyCard"><h2>First time here?</h2><p>Create a firm identity for secure invitations and returns.</p>'+btn('new','Create my workspace')+'<hr><h2>Applying for yourself?</h2><p>Skip firm setup and complete your own intake.</p>'+btn('self','Start my own case')+nav('open','Open encrypted case')+'</div></div>';
    const p=firm.profile;
    return title('Firm workspace','Your cases, invitations and review progress.')+
      '<section class="card officeIdentity">'+logo(p)+'<div><strong>'+esc(p.firm)+'</strong><small>'+esc([p.consultant,p.licence,p.email].filter(Boolean).join(' · '))+'</small></div>'+btn('lock','Lock workspace')+'</section>'+
      '<div class="workspace-metrics"><div class="card"><span>Cases</span><strong>'+entries.length+'</strong></div><div class="card"><span>Awaiting intake</span><strong>'+entries.filter(e=>['prepared','sent'].includes(e.status)).length+'</strong></div><div class="card"><span>In review</span><strong>'+entries.filter(e=>['received','review'].includes(e.status)).length+'</strong></div><div class="card"><span>Approved / exported</span><strong>'+entries.filter(e=>e.approval).length+'</strong></div></div>'+
      '<article class="card"><div class="cardhead"><h2>Client cases</h2><span class="muted">'+(dirty?'Unsaved workspace changes':'Encrypted backup required to restore cases')+'</span></div><div class="case-create">'+inp('caseLabel','Internal case reference','text','maxlength="80" placeholder="e.g. PR-2027-001"')+'<div class="field"><label for="caseProgram">Program</label><select id="caseProgram">'+PR_SCHEMA.programs.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.title)+'</option>').join('')+'</select></div>'+btn('caseNew','Create case',true)+'</div>'+chooseCases('review')+'</article>'+
      '<article class="card"><h2>Workspace backup</h2><p>Case data is held in memory. Download the encrypted case vault after changes. To restore your cases, unlock the same firm key and open its vault. The key file alone does not contain cases.</p><div class="returnRow">'+inp('vaultFile','Encrypted case vault (.immivault)','file','accept=".immivault"')+btn('vaultOpen','Restore vault')+btn('vaultSave','Save encrypted vault',true)+'</div>'+note+'</article>';
  }
  function invitations(){
    if(!firm)return title('Client intake','Send case-specific invitations from an unlocked firm workspace.')+'<div class="card">'+nav('office','Open firm workspace',true)+'</div>';
    const e=active(),p=firm.profile;
    let card=title('Client intake','Prepare invitations and receive encrypted responses.')+
      '<article class="card"><h2>Select case</h2>'+chooseCases('invitations')+'</article>';
    if(e&&entries.includes(e)){
      card+=summary(e);
      if(e.record.program!=='pnp')card+='<article class="card"><h2>Manual intake</h2><p>Client invitation automation currently supports Non-Express Entry PNP only. Collect other program details manually in the Review Centre.</p>'+nav('setup','Enter case details',true)+'</article>';
      else if(['draft','prepared','sent'].includes(e.status))card+='<article class="card"><h2>Send intake invitation</h2><div class="deliveryModes grid"><label class="mode"><input type="radio" name="delivery" value="2" checked> Offline client file<small>Works without a hosted service.</small></label><label class="mode"><input type="radio" name="delivery" value="1"> Firm-hosted link<small>Use the current client template on your HTTPS website.</small></label><label class="mode disabled"><input type="radio" name="delivery" value="0" disabled> ImmiRelay hosted<small>Not published for this development build.</small></label></div><div id="customHost" hidden>'+btn('template','Download hosted client template')+inp('hostPath','Exact HTTPS location of client template','url','placeholder="https://intake.example.org/'+templateName+'"')+'</div><h3>Extra document requests</h3>'+Object.entries(IR.extras).map(([k,v])=>'<label class="tick"><input type="checkbox" name="request" value="'+k+'" '+(e.invitation?.requests.includes(k)?'checked':'')+'>'+esc(v)+'</label>').join('')+'<div class="bottom">'+btn('generate','Prepare invitation',true)+'</div><div id="invitation" hidden></div></article>';
      else card+='<article class="card"><h2>Intake already received or being reviewed</h2><p>Review the imported case or create another case. A later return never silently overwrites your reviewed work.</p>'+nav('review','Open Review Centre',true)+'</article>';
    }
    return card+'<article class="card"><h2>Receive client response</h2><p>Import the encrypted return received through your approved channel. It will be matched by the signed case reference, not the filename or current screen. Confirm the sender separately.</p><div class="returnRow">'+inp('clientFile','Encrypted return (.immirelay)','file','accept=".immirelay"')+btn('import','Decrypt & review',true)+'</div>'+note+'</article>';
  }
  function selection(next){return title(next==='review'?'Review Centre':'Portal Copilot','Select a case to continue.')+'<article class="card">'+(firm?chooseCases(next):nav('office','Open workspace',true))+'</article>';}
  function educationFindings(record){
    if(record.program!=='pnp')return [];
    const missing=[];
    for(const p of [...record.adults,...record.children.filter(IR.adultChild)]){
      for(const [i,row] of (p.rows.education||[]).entries()){
        const label='Education '+(i+1);
        const credential=String(row.credential||'').trim().replace(/^(?:\d+(?:\.\d+)?%|First Class|Pass Class)\s*\/\s*/i,'');
        const degree=/^(?:BPT\s*\()?Bachelor(?:s|'s)? of [A-Za-z ]+\)?$|^Master(?:s|'s)? of [A-Za-z ]+$/i.test(credential);
        for(const [key,title] of [['credential_type','exact certificate or diploma issued'],['field_of_study','field of study']]){
          if(!degree&&(!String(row[key]||'').trim()||row[key]==='Unsure'))missing.push({person:IR.personName(p),section:'Education history',message:label+': verify '+title+' from source records.'});
        }
      }
    }
    return missing;
  }
  function approvalPanel(){
    const e=active();if(!e)return '';
    const v=IR.issues(e.record);v.items.push(...educationFindings(e.record));
    const ready=!v.items.length&&!e.record.demo;
    return summary(e)+'<article class="card approval-card"><h2>Review decision</h2>'+
      (e.approval?'<p class="approved-text">Review approved. Any change to this case invalidates approval.</p><div class="bottom">'+btn('unapprove','Reopen review')+nav('handoff','Continue to Portal Copilot',true)+'</div>':
      '<p>Review every person against source documents. Resolve core findings before approving for form entry. Supporting documents and application readiness remain separate.</p><label class="tick"><input id="approveCheck" type="checkbox" '+(!ready?'disabled':'')+'>I verified the household, source answers and applicable form details.</label><div class="bottom">'+btn('approve','Approve reviewed case',true,!ready)+'</div>')+note+'</article>';
  }
  function portalView(){
    const e=active();if(!e)return selection('handoff');
    return title('Portal Copilot','Transfer approved answers to the Chrome extension.')+summary(e)+
      '<article class="card"><h2>Filing handoff</h2>'+
      (e.record.program!=='pnp'?'<p>Live four-form automation currently supports the Non-Express Entry PNP applicant portal. Other pathways require manual filing.</p>':
       e.approval?'<p>Generate an encrypted answers-only copy. The extension receives no firm keys, documents, client invitation or case vault.</p><div class="bottom">'+nav('guide','Preview form answers')+btn('export','Prepare Portal Copilot file',true)+'</div><div id="copilotCode" hidden></div>':
       '<p>This case has not been approved for filing. Review the answers and resolve the findings before exporting.</p>'+nav('review','Go to Review Centre',true))+
      note+'</article><article class="card"><h2>Run on the portal</h2><ol class="plain-steps"><li>Open the approved encrypted file in Portal Copilot and enter its file-specific code.</li><li>Open the authorized IRCC draft and choose the supported entry workflow.</li><li>Review the saved forms yourself. No final application submission, signature or payment is automated.</li></ol></article>';
  }
  const bytes=()=>IR.un64(globalThis.CLIENT_SOURCE);
  function downloadKey(){dl(new Blob([pending.backup],{type:'application/octet-stream'}),'ImmiRelay-Firm-'+crypto.randomUUID().slice(0,8)+'.immikey');}
  async function image(file){
    if(!file)return '';
    if(file.size>1048576||!['image/jpeg','image/png'].includes(file.type))throw Error('Choose JPEG or PNG under 1 MB.');
    const bitmap=await createImageBitmap(file);
    try{const canvas=document.createElement('canvas'),scale=Math.min(1,96/bitmap.width,54/bitmap.height);canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);const jpg=Relay.encode(IR.un64(canvas.toDataURL('image/jpeg',.68).split(',')[1]));if(jpg.length>3800)throw Error('Choose a simpler logo or omit it.');return jpg;}finally{bitmap.close();}
  }
  async function readFile(id,limit){const f=$(id)?.files[0];if(!f||f.size>limit)throw Error('Select a valid file within the size limit.');return f.text();}
  function password(){const pwd=$('#master').value;if(pwd!==$('#repeat').value||pwd.trim().length<14||pwd.length>256)throw Error('Use matching passwords of 14 to 256 characters.');return pwd;}
  document.addEventListener('change',e=>{
    if(e.target.name==='delivery'&&$('#customHost'))$('#customHost').hidden=e.target.value!=='1';
    if(['delivery','request'].includes(e.target.name))discardLink();
  });
  document.addEventListener('input',e=>{if(e.target.id==='hostPath')discardLink();});
  async function act(action){
    if(busy)return;const [a,id,next]=action.split('|'),ticket=epoch,here=$('#officeNote'),live=()=>ticket===epoch,before=active();
    busy=true;
    try{
      if(a==='new'||a==='recover'||a==='cancel'){screen=a==='cancel'?'open':a;pending=null;render();return;}
      if(a==='self'){if(self&&!confirm('Start a new personal case? Save your current case first.'))return;self=entry(IR.empty());select(self,'setup');return;}
      if(a==='lock'){if(dirty&&!confirm('Lock and discard unsaved workspace changes? Save the case vault first.'))return;lock();clearCase();return;}
      if(a==='create'||a==='restore'){
        const pw=password();let result;
        if(a==='create')result=await FirmKeys.create({firm:$('#firmName').value.trim(),consultant:$('#consultant').value.trim(),licence:$('#licence').value.trim(),email:$('#emailFirm').value.trim(),logo:await image($('#firmLogo').files[0])},pw);
        else result=await FirmKeys.open(await readFile('#keyFile',64000),$('#recovery').value.trim(),pw);
        if(!live())return;pending=result;screen='backup';render();return;
      }
      if(a==='download'&&pending){downloadKey();return;}
      if(a==='unlock'){
        if(pending&&!$('#stored').checked)throw Error('Store the recovery code separately first.');
        const pwd=$('#master').value,raw=await readFile('#keyFile',64000);
        if(!live())return;
        if(pending&&raw!==pending.backup)throw Error('Select the exact backup you downloaded.');
        const unlocked=await FirmKeys.open(raw,pwd);
        if(!live())return;
        if(self&&!confirm('Unlocking the firm clears the personal case from memory. Continue?'))return;
        firm=unlocked;self=null;entries=[];pending=null;screen='open';dirty=false;clearCase();return;
      }
      if(a==='approve'){
        if(!before||!$('#approveCheck')?.checked)throw Error('Confirm the review statement first.');
        if(IR.issues(before.record).items.length||educationFindings(before.record).length)throw Error('Resolve the outstanding core findings before approval.');
        const frozen=JSON.stringify(before.record),digest=await FirmKeys.approvalDigest(before.record);
        if(!live()||before!==active()||frozen!==JSON.stringify(before.record)||!$('#approveCheck')?.checked)return;
        before.approval=digest;before.status='approved';if(firm)dirty=true;go('handoff');return;
      }
      if(a==='unapprove'&&before){before.approval='';before.status='review';if(firm)dirty=true;render();return;}
      if(a==='export'){
        if(!before||!before.approval||before.record.program!=='pnp')throw Error('Approve a supported case first.');
        const box=$('#copilotCode'),frozen=JSON.stringify(before.record),digest=await FirmKeys.approvalDigest(before.record);
        if(!live()||before!==active()||!box?.isConnected)return;
        if(digest!==before.approval||IR.issues(before.record).items.length||educationFindings(before.record).length){before.status='review';before.approval='';if(firm)dirty=true;go('review');throw Error('The case changed. Review it again before export.');}
        const code=Relay.encode(Relay.random(18)),raw=await IR.seal(IR.handoff(before.record),code);
        if(!live()||before!==active()||!box.isConnected||frozen!==JSON.stringify(before.record)||before.approval!==digest)return;
        dl(new Blob([raw],{type:'application/octet-stream'}),'Copilot-'+before.record.id.slice(0,8)+'.immirelay');
        before.status='exported';if(firm)dirty=true;
        box.hidden=false;box.innerHTML='<h3>File ready for Portal Copilot</h3><p>Enter this code in the extension with the downloaded answers-only file. Keep them separate and private.</p><code class="secret" id="panelSecret">'+esc(code)+'</code><p>Save the case vault separately. This code clears when you leave this screen.</p>';
        return;
      }
      if(!firm)return;
      if(a==='caseNew'){
        if(entries.length>=50)throw Error('Workspace limit is 50 cases. Save a separate vault.');
        const record=IR.empty();record.label=$('#caseLabel').value.trim()||'Case-'+record.id.slice(0,8);record.program=$('#caseProgram').value;IR.validateCase(record);
        const e=entry(record);entries.push(e);dirty=true;select(e,record.program==='pnp'?'invitations':'setup');return;
      }
      if(a==='select'){
        const e=entries.find(e=>e.record.id===id);if(e&&['invitations','review','handoff'].includes(next))select(e,next);return;
      }
      if(a==='vaultSave'){
        const frozen=JSON.stringify(entries),raw=await FirmKeys.sealVault(firm,JSON.parse(frozen));
        if(!live()||frozen!==JSON.stringify(entries))throw Error('Workspace changed during save. Save again.');
        dl(new Blob([raw],{type:'application/octet-stream'}),'ImmiRelay-Workspace-'+new Date().toISOString().slice(0,10)+'.immivault');dirty=false;onSaved();render();show('Encrypted workspace vault downloaded. Keep the matching firm key.');return;
      }
      if(a==='vaultOpen'){
        const raw=await readFile('#vaultFile',60*1024*1024),restored=await FirmKeys.openVault(firm,raw);
        if(!live())return;
        if(entries.length&&!confirm('Replace the open case queue with this encrypted vault? Save your current vault first.'))return;
        entries=restored;dirty=false;clearCase();show('Workspace restored. Select a case.');return;
      }
      if(a==='template'){dl(new Blob([bytes()],{type:'text/html'}),templateName);return;}
      if(a==='generate'){
        if(!before||!entries.includes(before)||before.record.program!=='pnp'||!['draft','prepared','sent'].includes(before.status))throw Error('Select an open PNP intake case.');
        discardLink();
        const mode=$('input[name="delivery"]:checked')?.value, dest=mode==='2'?'offline':mode==='1'?$('#hostPath').value.trim():'';
        if(!dest)throw Error('Choose offline file or current firm-hosted template.');
        const requests=Array.from(document.querySelectorAll('input[name="request"]:checked'),x=>x.value);
        const token=await FirmKeys.invite(firm,dest,requests,before.record.id);
        if(!live()||before!==active()||!$('#invitation')?.isConnected||$('input[name="delivery"]:checked')?.value!==mode||JSON.stringify(requests)!==JSON.stringify(Array.from(document.querySelectorAll('input[name="request"]:checked'),x=>x.value))||(mode==='1'&&$('#hostPath').value.trim()!==dest))return;
        before.invitation={destination:dest,requests};before.status='prepared';dirty=true;
        destination=dest;if(dest==='offline')offline=token;else link=dest+'#ir8='+token;
        const block=$('#invitation');block.hidden=false;block.innerHTML='<h3>Invitation ready</h3>'+(link?'<textarea id="signedLink" readonly rows="3" aria-label="Signed intake link"></textarea>'+btn('copy','Copy intake link',true):btn('portable','Download client invitation',true))+'<p>Send the link or HTML file via your approved channel. Give the firm verification code separately.</p><code id="firmCode" class="secret">'+esc(firm.code)+'</code><p>This invitation is case-bound but not remotely revocable. Send only to the intended client.</p>'+btn('sent','Mark as sent');
        if(link)$('#signedLink').value=link;return;
      }
      if(a==='portable'&&offline&&destination==='offline'){
        const doc=Relay.string(bytes()).replace('content="IR_OFFLINE_PACKET"','content="'+offline+'"');
        if(!doc.includes(offline))throw Error('Invalid client template.');
        dl(new Blob([doc],{type:'text/html'}),'ImmiRelay-Intake-'+before.record.id.slice(0,8)+'.html');return;
      }
      if(a==='copy'&&link){try{await navigator.clipboard.writeText(link);show('Intake link copied. Send the verification code separately.');}catch{$('#signedLink').select();show('Copy the complete selected link.');}return;}
      if(a==='sent'&&before?.invitation){before.status='sent';dirty=true;render();show('Marked sent locally. No message was sent by ImmiRelay.');return;}
      if(a==='import'){
        const record=await FirmKeys.readReturn(firm,await readFile('#clientFile',17*1024*1024));
        if(!live())return;
        const existing=entries.find(e=>e.record.id===record.id);
        if(!existing||!existing.invitation)throw Error('Return does not match a case invitation in this vault. Restore the matching workspace; do not import into an unrelated case.');
        if(JSON.stringify(record.collection.requests)!==JSON.stringify(existing.invitation.requests))throw Error('Return does not match the current invitation requests.');
        if(!['prepared','sent'].includes(existing.status))throw Error('A return has already been received or the case is in review. Existing reviewed answers were not overwritten. Request a correction separately.');
        if(Object.keys(existing.record.documents).length||existing.record.attachments.length||existing.record.adults.some(x=>Object.keys(x.data).length||Object.keys(x.rows).length))throw Error('Existing case has local answers or records. Import would overwrite them; save separately and review manually.');
        if(!confirm('Confirm the sender independently and import this return into '+existing.record.label+'?'))return;
        record.label=existing.record.label;existing.record=record;existing.status='received';existing.approval='';dirty=true;select(existing,'review');show('Client return matched and imported.');return;
      }
    }catch(e){if(live()){if(here?.isConnected)here.textContent=e.message;else show(e.message);}}
    finally{if(ticket===epoch)busy=false;}
  }
  document.addEventListener('click',e=>{const b=e.target.closest('[data-office]');if(b)act(b.dataset.office);});
  return {view:officeView,invitations,selection,approvalPanel,educationFindings,portalView,active,adopt,markChanged,lock,hasKeys:()=>!!firm,hasPending:()=>!!pending,isDirty:()=>dirty,caseStatus:()=>active()?stage[active().status]:'',hasSelf:()=>!!self};
};
