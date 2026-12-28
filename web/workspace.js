'use strict';
// Loaded only by the offline workspace. No office secrets are passed to Copilot.
globalThis.createOffice = function({esc, dl, show, render, loadReturn, context}) {
  const $=s=>document.querySelector(s);
  const home='https://jainishkumar.github.io/ImmiRelay/';
  const templateName='intake-v0.12.11-dev.html';
  const hostedTemplate='intake-v0.8.2.html'; // Existing public release; candidate is not published.
  let firm, pending, epoch=0, screen='open', link='', offline='', destination='', busy=false;
  const btn=(a,label,primary=false)=>'<button type="button" class="btn '+(primary?'primary':'')+'" data-office="'+a+'">'+label+'</button>';
  const inp=(key,title,type='text',attrs='')=>'<div class="field"><label for="'+key+'">'+title+'</label><input autocomplete="off" type="'+type+'" id="'+key+'" '+attrs+'></div>';
  const pass=()=>inp('master','Master password · 14+ characters','password','maxlength="256"')+inp('repeat','Confirm password','password','maxlength="256"');
  const title=(s,sub)=>'<div class="eyebrow">ImmiRelay for RCICs &nbsp; / &nbsp; Non-Express Entry PNP</div><h1>'+s+'</h1><p class="intro">'+sub+'</p>';
  const note='<div id="officeNote" role="status" aria-live="polite"></div>';
  const logo=profile=>profile.logo?'<img class="firmIcon" alt="" src="data:image/jpeg;base64,'+IR.b64(Relay.decode(profile.logo))+'">':'';
  function lock() {
    epoch++;firm=pending=null;link=offline=destination='';screen='open';busy=false;
    $('#copilotCode')?.remove();
  }
  function view() {
    const key=inp('keyFile','Encrypted workspace backup (.immikey)','file','accept=".immikey"');
    if(screen==='new') return title('Create a firm workspace','One encrypted file holds your office details and private keys. Keep it on an approved device. No online registration.')+
      '<article class="card"><h2>Public details for clients</h2><p>Use public business details only. Your invitation will include them.</p><div class="grid">'+
      inp('firmName','Firm name · required','text','maxlength="85"')+inp('consultant','Consultant name','text','maxlength="80"')+
      inp('licence','RCIC number','text','maxlength="24"')+inp('emailFirm','Office email','email','maxlength="128"')+
      inp('firmLogo','Optional small logo · JPEG or PNG, up to 1 MB','file','accept="image/png,image/jpeg"')+
      '</div><h2>Protect this workspace</h2><div class="grid">'+pass()+'</div>'+note+
      '<div class="bottom">'+btn('cancel','Back')+btn('create','Create encrypted backup',true)+'</div></article>';
    if(screen==='backup')return title('Check your backup','Save both pieces before generating links. A new workspace cannot unlock earlier returns.')+
      '<article class="card"><h2>1 &nbsp; Save the encrypted key file</h2><p>Keep a second copy in a separate, controlled location. Never send this file to clients.</p>'+
      btn('download','Download .immikey backup',true)+'<h2>2 &nbsp; Store the recovery code separately</h2><p>Keep this in a different secure location. Anyone with the code and backup can open your returns. ImmiRelay cannot recover either.</p><code class="secret" id="recoveryDisplay">'+esc(pending.recovery)+'</code>'+
      '<h2>3 &nbsp; Test the saved file</h2><div class="grid">'+key+inp('master','Re-enter the master password','password')+'</div>'+
      '<label class="tick"><input id="stored" type="checkbox">I stored my recovery code separately.</label>'+note+
      '<div class="bottom">'+btn('cancel','Cancel')+btn('unlock','Verify and open workspace',true)+'</div></article>';
    if(screen==='recover') return title('Restore with a recovery code','You need the backup and its separate recovery code. This creates a new backup with the same key pair. Old backups can still decrypt returns. Retire them securely.')+
      '<article class="card"><div class="grid">'+key+inp('recovery','Recovery code','password')+pass()+'</div>'+note+'<div class="bottom">'+btn('cancel','Back')+btn('restore','Create replacement backup',true)+'</div></article>';
    if(!firm)return title('Client invitations','Create a reusable intake link, receive encrypted answers and review each household on this computer.')+
      '<div class="officeIntro"><div class="card"><h2>Unlock your workspace</h2>'+key+
      inp('master','Master password','password','maxlength="256"')+note+'<div class="bottom">'+btn('unlock','Unlock workspace',true)+'</div>'+btn('recover','Use a recovery code')+'</div>'+
      '<div class="card navyCard"><div class="eyebrow">First visit</div><h2>Set up once for your firm</h2><p>Use our hosted page, your own HTTPS website or a fully offline invitation. Clients never need your password.</p>'+
      btn('new','Create my workspace')+'<p>Changing devices? Unlock with your existing backup instead. Your firm controls access.</p></div></div>';
    const p=firm.profile;
    return title('Client invitations','Non-Express Entry PNP · English · questions adjust to the household. Clients get their document checklist last.')+
      '<section class="card officeIdentity">'+logo(p)+'<div><strong>'+esc(p.firm)+'</strong><div class="mini">'+esc([p.consultant,p.licence,p.email].filter(Boolean).join(' · '))+'</div></div>'+btn('lock','Lock & clear session')+'</section>'+
      '<div class="card"><div class="eyebrow">Receive a file</div><h2>Import client intake</h2><p>Use the encrypted return sent by your client. Confirm who sent it before relying on the answers. Import replaces the open case.</p>'+
      '<div class="returnRow">'+inp('clientFile','Encrypted intake (.immirelay)','file','accept=".immirelay"')+btn('import','Decrypt & review',true)+'</div><div role="status" id="importNote"></div></div>'+
      '<div class="card"><div class="eyebrow">Start a case</div><h2>Choose where your client fills the intake</h2><div class="grid deliveryModes">'+
      ['ImmiRelay hosted','Firm website','Fully offline'].map((label,i)=>'<label class="mode"><input type="radio" name="delivery" value="'+i+'" '+(i===0?'checked':'')+'> '+label+'<small>'+['Use existing public preview (older intake). Use test data only.','Serve the unmodified file at your own HTTPS address.','Give the client a self-contained HTML file.'][i]+'</small></label>').join('')+
      '</div><div id="customHost" hidden><p>Publish this file on an isolated site without added scripts, analytics or redirects. Use a Content-Security-Policy header with frame-ancestors set to none.</p>'+btn('template','Download client page')+
      inp('hostPath','Exact HTTPS address, including the filename','url','placeholder="https://intake.example.org/'+templateName+'"')+
      '</div><h3>Additional firm requests</h3><p class="mini">Optional. These are labelled separately for the principal applicant. Medical records apply to each person.</p>'+
      Object.entries(IR.extras).map(([k,v])=>'<label class="tick"><input type="checkbox" name="request" value="'+k+'">'+esc(v)+'</label>').join('')+
      '<div class="bottom">'+btn('generate','Create invitation',true)+'</div>'+note+
      '<div id="invitation" hidden></div></div>';
  }
  const bytes=()=>IR.un64(globalThis.CLIENT_SOURCE);
  function downloadKey() {
    dl(new Blob([pending.backup],{type:'application/octet-stream'}),'ImmiRelay-Firm-'+crypto.randomUUID().slice(0,8)+'.immikey');
  }
  async function image(file) {
    if(!file)return '';
    if(file.size>1048576 || !['image/jpeg','image/png'].includes(file.type)) throw Error('Choose a JPEG or PNG logo under 1 MB.');
    const bitmap=await createImageBitmap(file);
    try {
      const canvas=document.createElement('canvas');
      const scale=Math.min(1,96/bitmap.width,54/bitmap.height);
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const jpg=Relay.encode(IR.un64(canvas.toDataURL('image/jpeg',.68).split(',')[1]));
      if(jpg.length>3800)throw Error('Choose a simpler logo or omit it.');
      return jpg;
    }finally{bitmap.close()}
  }
  async function readFile(id,limit) {
    const file=$(id).files[0];
    if(!file || file.size>limit)throw Error('Select a valid file within the size limit.');
    return file.text();
  }
  function password() {
    const pwd=$('#master').value;
    if(pwd!==$('#repeat').value || pwd.trim().length<14 || pwd.length>256)
      throw Error('Use matching passwords of 14 to 256 characters.');
    return pwd;
  }
  function discardLink(){
    link=offline=destination='';
    if($('#invitation')) {$('#invitation').hidden=true;$('#invitation').replaceChildren()}
  }
  document.addEventListener('change',e=>{
    if(e.target.name==='delivery')$('#customHost').hidden=e.target.value!=='1';
    if(['delivery','request'].includes(e.target.name))discardLink();
  });
  document.addEventListener('input',e=>{if(e.target.id==='hostPath')discardLink()});
  async function act(a) {
    if(busy)return;
    const ticket=epoch, here=$('#officeNote') || $('#importNote');
    const live=()=>ticket===epoch && (!here || here.isConnected);
    const err=a==='import'?$('#importNote'):here;
    if(err)err.textContent='';
    busy=true;
    try{
      if(a==='cancel'||a==='lock') {
        if(a==='lock'){document.querySelector('[data-action="clear"]').click();return}
        if(pending&&!confirm('Leave backup verification? Save your backup and recovery code first.'))return;
        lock();render();return;
      }
      if(a==='new'||a==='recover'){screen=a;render();return}
      if(a==='create'||a==='restore'){
        const pw=password();
        if(err)err.textContent='Preparing encrypted backup on this computer…';
        let result;
        if(a==='create'){
          if(!$('#firmName').value.trim()||!$('#emailFirm').checkValidity())throw Error('Check the firm name and email.');
          const profile={firm:$('#firmName').value.trim(),consultant:$('#consultant').value.trim(),
            licence:$('#licence').value.trim(),email:$('#emailFirm').value.trim(),logo:await image($('#firmLogo').files[0])};
          result=await FirmKeys.create(profile,pw);
        }else result=await FirmKeys.open(await readFile('#keyFile',64000),$('#recovery').value.trim(),pw);
        if(!live())return;
        pending=result;screen='backup';render();return;
      }
      if(a==='download'){downloadKey();return}
      if(a==='unlock'){
        if(pending&&!$('#stored').checked)throw Error('Store the recovery code separately first.');
        const pwd=$('#master').value;
        const raw=await readFile('#keyFile',64000);
        if(!live())return;
        if(pending && raw!==pending.backup)throw Error('Select the exact backup you just downloaded.');
        const unlocked=await FirmKeys.open(raw,pwd);
        if(!live())return;
        firm=unlocked;pending=null;screen='open';render();return;
      }
      if(!firm)return;
      if(a==='template'){
        dl(new Blob([bytes()],{type:'text/html'}),templateName);return;
      }
      if(a==='generate'){
        discardLink();
        const option=$('input[name=delivery]:checked').value;
        const dest=option==='0'?home+hostedTemplate:option==='1'?$('#hostPath').value.trim():'offline';
        if(option==='1' && (!dest.startsWith('https://') || dest.length>512))throw Error('Enter the complete HTTPS address of the hosted page.');
        const requests=Array.from(document.querySelectorAll('input[name=request]:checked'),x=>x.value);
        const token=await FirmKeys.invite(firm,dest,requests);
        if(!live() || $('input[name=delivery]:checked').value!==option ||
           JSON.stringify(requests)!==JSON.stringify(Array.from(document.querySelectorAll('input[name=request]:checked'),x=>x.value)) ||
           (option==='1' && $('#hostPath').value.trim()!==dest))return;
        destination=dest;
        const block=$('#invitation');
        if(dest==='offline')offline=token;
        else link=dest+'#ir8='+token;
        block.hidden=false;
        block.innerHTML='<h3>1 · Send the invitation</h3>'+(link?'<textarea id="signedLink" readonly aria-label="Signed invitation" rows="3"></textarea>'+btn('copy','Copy intake link',true)+'<p class="mini">Send the complete link. Avoid URL shorteners. If a messaging app cuts it off, use the offline file.</p>':btn('portable','Download offline invitation',true)+'<p>Tell clients to save the HTML file and open it in a desktop browser. Only share via channels that permit HTML files.</p>')+
          '<h3>2 · Confirm the firm independently</h3><p>Give this code by phone or another independently verified channel, separately from the invitation. Confirm the exact website or file source too.</p><code id="firmCode" class="secret">'+firm.code+'</code>'+
          '<p>The link is reusable. Anyone who receives it can see the public firm details and prepare a return. There is no remote revocation or tracking.</p>';
        if(link)$('#signedLink').value=link;
        block.scrollIntoView({block:'center'});return;
      }
      if(a==='portable'&&offline&&destination==='offline'){
        const doc=Relay.string(bytes()).replace('content="IR_OFFLINE_PACKET"','content="'+offline+'"');
        if(!doc.includes(offline))throw Error('Offline page is missing its invitation.');
        dl(new Blob([doc],{type:'text/html'}),'ImmiRelay-Client-Invitation.html');return;
      }
      if(a==='copy'&&link) {
        try{await navigator.clipboard.writeText(link);show('Invitation copied. Send the code separately.')}
        catch{$('#signedLink').select();show('Use your device’s copy command.')};return;
      }
      if(a==='import'){
        const current=context();
        const record=await FirmKeys.readReturn(firm,await readFile('#clientFile',17*1024*1024));
        if(!live()||current!==context())return;
        if(!confirm('Confirm this return came from the expected client. Replace the open case with their answers? Save any changes first.'))return;
        loadReturn(record);return;
      }
    }catch(e){if(live()&&err){err.textContent=e.message;err.scrollIntoView({block:'nearest'})}}
    finally{if(ticket===epoch)busy=false}
  }
  document.addEventListener('click',e=>{const b=e.target.closest('[data-office]');if(b)act(b.dataset.office)});
  return {view,lock,hasKeys:()=>!!firm,hasPending:()=>!!pending};
};
