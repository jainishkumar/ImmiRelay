// The public package is read only. build.py enables supervised entry only
// when asked for a separate operator archive outside the repository.
const DRAFT_VERIFICATION = true;

// Construct every report from scratch. No page text, URL, field keys, tokens,
// timestamps, paths, errors, person labels, answers or application identifiers.
function copilotReport(data) {
  const oneOf = (v, allowed) => allowed.includes(v) ? v : 'unknown';
  const count = n => Number.isInteger(n) && n >= 0 && n <= 100000 ? n : 0;
  return {
    version: DRAFT_VERIFICATION ? '0.7.0' : '0.5.0',
    surface: oneOf(data.kind, ['Profile','IMM 0008','IMM 5669','IMM 5406','IMM 5562']),
    portal: oneOf(data.role, ['applicant','representative']),
    outcome: oneOf(data.state, ['no_access','unsupported','read_only','intake_review','review',
      'person_mismatch','no_blanks','expired','changed','blocked','read_back','partial','unconfirmed']),
    matched: count(data.matched),
    skipped: count(data.skipped),
    selected: count(data.selected),
    attempted: count(data.attempted),
    readBack: count(data.ok),
    failed: count(data.failed),
    unconfirmed: count(data.unknown),
  };
}

function attachCopilot(principal, context) {
  const root = document.getElementById('portalControls');
  if (!root) return;
  const add = (parent, tag, text, cls = '') => {
    const n = document.createElement(tag);
    n.textContent = text;
    n.className = cls;
    parent.append(n);
    return n;
  };
  const form = context.form || 'IMM 0008';
  const person = context.person || 'Principal applicant';
  const rows = ['IMM 5669','IMM 5406','IMM 5562'].includes(form);
  const spec = rows ? {form,person} : null;
  const rowAnswers = new Map((context.answers||[]).filter(a => a.form===form && a.key.includes('.')).map(a=>[a.key,a.value]));
  const invoke = req => rows ? {func:inspectRows,args:[spec,req]} : {func:inspectPrincipal,args:[req]};
  const roster = context.roster || [{role:person,name:IR.personName(principal)}];
  add(root,'strong',DRAFT_VERIFICATION ? 'Verification build 0.7.0 · supervised entry' : 'Read-only compatibility check');
  add(root,'small','On the intended English draft, click the extension icon or press Ctrl+Shift+Y (Mac ⌘⇧Y). Checking never fills fields.');
  if (rows) add(root,'small','Add rows in the portal manually. Match each number to the intake. Partly filled rows, ongoing end dates and unsupported questions stay manual.');
  const scan = add(root,'button','Check active form','btn primary small');
  const meter = add(root,'div','','cp-meter');
  const out = add(root,'output','');
  out.setAttribute('aria-live','polite');
  const reportBox = add(root,'div','','cp-report');
  const download = add(reportBox,'button','Download report','btn small');
  download.id='cpDownload';
  add(reportBox,'small','JSON with version, portal role, form, outcome and counts only. Review before sharing.');
  reportBox.hidden=true;
  let state, cancel=()=>{};
  function update(values) {
    Object.assign(state,values);
    const d=copilotReport(state);
    meter.replaceChildren();
    for(const [label,n] of [['Matched',d.matched],['Skipped',d.skipped],['Failed',d.failed]]) {
      const cell=add(meter,'div','',label==='Failed'&&n?'cp-failed':'');
      add(cell,'b',String(n));
      add(cell,'span',label);
    }
    reportBox.hidden=false;
  }
  download.onclick=ev=>{
    if(!ev.isTrusted || !state || reportBox.hidden) return;
    const file=new Blob([JSON.stringify(copilotReport(state),null,2)+'\n'],{type:'application/json'});
    const link=document.createElement('a');
    link.href=URL.createObjectURL(file);
    link.download='Portal-Copilot-report.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),15000);
  };
  async function target() {
    const [t]=await chrome.tabs.query({active:true,currentWindow:true});
    if (!t?.url || !/^https:\/\/prson-srpel\.apps\.cic\.gc\.ca\/en\/(?:rep\/)?applications?\//.test(t.url)) throw Error();
    return t;
  }
  function stopped(code,message) {
    cancel();
    update({state:code,matched:0,skipped:(state.matched||0)+(state.skipped||0)});
    out.replaceChildren();
    add(out,'strong',message,'cp-warning');
  }
  scan.onclick=async ev=>{
    if(!ev.isTrusted || scan.disabled) return;
    cancel();
    scan.disabled=true;
    out.textContent='Checking the active form…';
    meter.replaceChildren();
    reportBox.hidden=true;
    state={kind:form};
    try {
      const tab=await target();
      const [frame]=await chrome.scripting.executeScript({target:{tabId:tab.id},...invoke(null)});
      if(!root.isConnected)return;
      const result=frame?.result;
      if(!frame?.documentId || !result?.fields) {
        stopped('unsupported',result?.error || 'Unrecognized layout. Review this section manually.');
        return;
      }
      out.replaceChildren();
      if(result.manual) {
        state.role=result.role;
        state.kind='unknown';
        stopped('read_only','Representative setup detected. Confirm the program, category, client email and title manually. Copilot cannot create applications or send invitations.');
        return;
      }
      const {kind,role,fields,token}=result;
      Object.assign(state,{kind,role,skipped:fields.length});
      add(out,'div',kind+' · '+role+' role · '+fields.length+' recognized','cp-title');
      const enabled=DRAFT_VERIFICATION && context.opened && context.pnp && !context.demo && role!=='unknown';
      if (!enabled || (rows && context.issues)) {
        update({state:enabled?'intake_review':'read_only',skipped:fields.length});
        for(const f of fields) add(out,'div',f.name+' · '+f.format+' · '+(f.available?'blank':'skip'));
        add(out,'div',!DRAFT_VERIFICATION?'Read only. No answers transferred.':
          context.demo?'Example data is blocked.':role==='unknown'?'Account role unclear. Review manually.':
          !enabled?'Open a PNP file exported with Share answers. Full backups and other programs stay read only.':
          'Resolve the intake review findings before entering history rows.');
        return;
      }
      if ((!rows && (person!=='Principal applicant'||form!=='IMM 0008')) ||
          roster.filter(p=>p.role===person && p.name===IR.personName(principal)).length!==1 ||
          roster.some(p=>roster.filter(o=>o.role===p.role).length!==1) ||
          !principal.data.surname?.trim() || !principal.data.dob) {
        stopped('intake_review','Confirm one person with a family name and date of birth in the intake before using entry.');
        return;
      }
      const actions=add(out,'div','','entry');
      const heading=add(actions,'div','','cp-person');
      add(heading,'strong',person+' · '+IR.personName(principal));
      add(heading,'small','Birth date '+principal.data.dob+' · Compare with the intended file. A blank form cannot prove identity.');
      let pick;
      if(roster.length>1) {
        const label=add(heading,'label','Who is this portal section for?');
        label.htmlFor='cpPerson';
        pick=add(heading,'select','');
        pick.id=label.htmlFor;
        pick.add(new Option('Choose the person shown',''));
        for(const p of roster) pick.add(new Option(p.role+' · '+p.name,p.role));
      }
      const notice=add(heading,'small','');
      const choices=[],skipped=[],groups=new Map();
      let capacity=100;
      for(const f of fields) {
        const value=rows ? rowAnswers.get(f.key) : principal.data[f.key];
        let why='';
        if(!f.available) why=({occupied:'partly or fully filled row',format:'unsupported format',locked:'locked control'})[f.reason]||'already set or unavailable';
        else if(typeof value!=='string'||!value.trim()) why='no separate answer';
        else if(rows && value==='Present') why='confirm ongoing manually';
        else if(f.key==='mail_region' && !fields.some(x=>x.key==='mail_country'&&x.compare)) why='check again after country';
        if(why){skipped.push(f.name+' · '+why);continue;}
        const key=rows?f.key.split('.').slice(0,2).join('.'):'identity';
        if(!groups.has(key))groups.set(key,[]);
        groups.get(key).push({f,value});
      }
      let allFields;
      if(!rows && (groups.get('identity')?.length||0)>1) {
        const label=add(actions,'label','','cp-row-title');
        allFields=add(label,'input','');
        allFields.id='cpAllFields';
        allFields.type='checkbox';
        add(label,'strong','Select all eligible fields');
        allFields.onchange=()=>{
          for(const {box} of choices) box.checked=allFields.checked;
          reset();
        };
        add(actions,'small','For a one-field check, clear this box and select one verified answer below.');
      }
      for(const [id,group] of groups) {
        const active=group.length<=capacity;
        if(active)capacity-=group.length;
        const parent=rows?add(actions,'div','','cp-group'):actions;
        let toggle;
        if(rows) {
          const label=add(parent,'label','','cp-row-title');
          toggle=add(label,'input','');
          toggle.type='checkbox';
          toggle.dataset.cpRow=id;
          toggle.checked=active;
          const title=group[0].f.name.split(' · ').slice(0,-1).join(' · ');
          add(label,'strong',title+' · '+group.length+' matched');
        }
        for(const item of group) {
          const {f,value}=item;
          const row=add(parent,'label','');
          const box=add(row,'input','');
          box.type='checkbox';
          box.dataset.entry=f.key;
          box.checked=active;
          item.box=box;
          const pair=add(row,'span','');
          add(pair,'small',(rows?f.name.split(' · ').at(-1):f.name)+' · '+f.format+' · blank');
          add(pair,'bdi',f.format.includes('/') ? value.replaceAll('-','/') : value);
          choices.push({key:f.key,value,box,name:f.name});
        }
        if(toggle) {
          toggle.onchange=()=>{
            for(const entry of group) entry.box.checked=toggle.checked;
            reset();
          };
          for(const {box} of group) box.onchange=()=>{
            toggle.checked=group.every(x=>x.box.checked);
            toggle.indeterminate=!toggle.checked&&group.some(x=>x.box.checked);
            reset();
          };
        } else for(const {box} of group)box.onchange=()=>reset();
      }
      if(skipped.length) {
        const more=add(actions,'details','');
        add(more,'summary',skipped.length+' skipped');
        for(const line of skipped)add(more,'small',line);
      }
      if(!choices.length) {
        update({state:'no_blanks',skipped:skipped.length});
        add(actions,'div','No eligible blank fields with separate answers. Check the draft manually.');
        return;
      }
      add(actions,'small','Matched counts selected fields before entry and confirmed values afterward. Review unrecognized questions manually. Select up to 100 fields per check. A partly filled row stays manual.');
      const approvals=add(actions,'label','','entry-confirm');
      const approved=add(approvals,'input','');
      approved.type='checkbox';
      approved.id='authorizeEntry';
      add(approvals,'span','I verified the portal role, file, person, row numbers and selected answers. I am authorized to enter these details. IRCC may save changes immediately.');
      const apply=add(actions,'button','','btn primary small');
      const selected=()=>choices.filter(x=>x.box.checked).map(({key,value})=>({key,value}));
      function refresh(){
        const n=selected().length;
        if(allFields) {
          allFields.checked=n===choices.length;
          allFields.indeterminate=n>0&&n<choices.length;
        }
        const wrong=pick && pick.value!==person;
        notice.textContent=wrong?(pick.value?'Person mismatch. Check the selected household member and portal section.':'Select the person to enable approval.'):'';
        approved.disabled=!!wrong||n===0||n>100;
        apply.disabled=approved.disabled||!approved.checked;
        apply.textContent=n>100?'Select 100 fields or fewer':'Fill '+n+' selected field'+(n===1?'':'s');
        update({state:wrong&&pick.value?'person_mismatch':'review',matched:n,skipped:fields.length-n,selected:n});
      }
      function reset(){approved.checked=false;refresh();}
      if(pick)pick.onchange=reset;
      approved.onchange=refresh;
      refresh();
      const ttl=add(actions,'small','Check expires in 45 seconds. Changes require another check.');
      let active=true,timer;
      const deadline=performance.now()+45000;
      cancel=()=>{active=false;clearTimeout(timer);};
      const sameTab=async()=>{
        const current=await target();
        if(!root.isConnected||current.id!==tab.id||current.url!==tab.url)throw Error();
      };
      async function onPage(request) {
        const [res]=await chrome.scripting.executeScript({
          target:{tabId:tab.id,documentIds:[frame.documentId]},...invoke(request)
        });
        if(res?.documentId!==frame.documentId)throw Error();
        return res.result;
      }
      // Poll only the current document for up to 45 s. Checks carry no values.
      // The inspector independently verifies every binding again before a write.
      async function watch(){
        if(!active||!actions.isConnected)return;
        if(performance.now()>=deadline) {
          stopped('expired','Check expired. Check the active form again.');
          return;
        }
        try {
          await sameTab();
          if(!active||!actions.isConnected)return;
          const ok=await onPage({watch:true,token,role});
          if(!active||!actions.isConnected)return;
          if(!ok?.valid)throw Error();
          ttl.textContent=Math.max(0,Math.ceil((deadline-performance.now())/1000))+' seconds left. Changes require another check.';
          timer=setTimeout(watch,1000);
        } catch {
          if(active&&actions.isConnected)stopped('changed','Page, person or tab changed. Approval cleared. Check the active form again.');
        }
      }
      timer=setTimeout(watch,1000);
      apply.onclick=async e=>{
        if(!e.isTrusted||!active||!actions.isConnected||apply.disabled||!approved.checked||
           (pick&&pick.value!==person))return;
        const batch=selected();
        if(!batch.length||batch.length>100)return;
        cancel();
        const needsAddress=batch.some(a=>a.key.startsWith('mail_')||a.key==='res_same');
        const compare={};
        for(const key of ['surname','given','dob',...(needsAddress?['mail_country']:[])]) {
          if(rows?result.compare?.includes(key):fields.some(f=>f.key===key && f.compare)) compare[key]=principal.data[key]||'';
        }
        out.textContent='Checking the destination again…';
        scan.disabled=true;
        reportBox.hidden=true;
        let dispatched=false;
        try {
          await sameTab();
          if(performance.now()>=deadline)throw Error();
          dispatched=true;
          const r=await onPage({token,batch,role,compare,explain:true});
          if(!root.isConnected)return;
          if(r?.error) {
            update({state:'blocked',matched:0,skipped:fields.length});
            out.textContent=r.error+' No fields attempted. Check again after review.';
            return;
          }
          if (!Array.isArray(r?.status)||r.status.length!==r.attempted||r.selected!==batch.length||
              r.status.filter(x=>x.ok).length!==r.count) throw Error();
          update({state:r.verified?'read_back':'partial',ok:r.count,matched:r.count,attempted:r.attempted,
            skipped:fields.length-r.attempted,failed:r.attempted-r.count});
          out.replaceChildren();
          add(out,'strong',r.count+' of '+r.selected+' read back. '+(r.verified?'Review the portal. Saving was not checked.':
            'Stopped. Inspect every field. Changes may remain.'),r.verified?'cp-success':'cp-warning');
          const outcomes=new Map(r.status.map(x=>[x.key,x.ok]));
          const detail=add(out,'details','');
          detail.open=!r.verified;
          add(detail,'summary','Review field results');
          for(const {key,name} of choices){
            const verdict=outcomes.has(key)?outcomes.get(key)?'Read back':'Failed':'Skipped';
            add(detail,'div',verdict+' · '+name,verdict==='Failed'?'cp-warning':'');
          }
          for(const line of skipped)add(detail,'div','Skipped · '+line);
          if(batch.some(a=>a.key==='mail_country'))add(out,'div','Scan again for the province or state.');
          if(batch.some(a=>a.key==='res_same'&&a.value==='No'))add(out,'div','Enter the separate residential address manually.');
        }catch{
          if(dispatched) {
            update({state:'unconfirmed',matched:0,unknown:batch.length});
            out.textContent='Read-back unavailable. Changes may remain. Inspect the portal before any retry.';
          }else stopped('changed','The intended tab could not be confirmed. Check the active form again.');
        }finally{scan.disabled=false;}
      };
    }catch{
      stopped('no_access','Unable to verify this tab. Open the intended English draft and click the extension icon.');
    }finally{scan.disabled=false;}
  };
}
