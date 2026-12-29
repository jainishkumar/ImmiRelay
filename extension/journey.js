// A single, bounded run. No long-lived host access and no background worker
// with case data. Each mutation uses a fresh, document-bound page observation.
'use strict';
function setupJourney({source,reset,esc,dl}) {
  const root=document.querySelector('#journey'),start=document.querySelector('#runLauncher');
  const app=document.querySelector('#app'),launch=document.querySelector('#launch');
  const forms=['IMM 0008','IMM 5406','IMM 5669','IMM 5562'];
  const by=id=>root.querySelector('#'+id);
  const button=(action,text,css='',disabled=false)=>'<button type="button" data-run="'+action+'" class="'+css+'" '+(disabled?'disabled':'')+'>'+esc(text)+'</button>';
  const card=s=>'<article>'+s+'</article>';
  const check=(id,s,on=false)=>'<label class="agree"><input type="checkbox" id="'+id+'" '+(on?'checked':'')+'><span>'+s+'</span></label>';
  const pauseFor=ms=>new Promise(r=>setTimeout(r,ms));
  const password=(id,title)=>'<label>'+title+'<input type="password" id="'+id+'" maxlength="256" autocomplete="off"></label>';
  const list=a=>'<ul>'+a.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>';
  const err=s=>{throw new Error(s);};
  let record,edits=[],pin,setup,epoch=0,running=false,busy=false,dirty=false,mode='',log=[],report=new Map(),seen=new Set(),message='',touched=0;
  function wipe(){
    resetPlan();
    ++epoch;running=busy=dirty=false;record=pin=setup=null;mode=message='';log=[];edits=[];report.clear();seen.clear();touched=0;
    root.replaceChildren();root.hidden=true;start.hidden=false;launch.hidden=app.hidden=false;
  }
  function people(){return [...record.adults,...record.children];}
  function enter(){
    if(source()?.program==='pnp'&&!source()?.attachments?.length)record=structuredClone(source());
    root.hidden=false;start.hidden=launch.hidden=app.hidden=true;
    paint();window.scrollTo(0,0);
  }
  function navigation(){
    return '<div class="row">'+button('rep','Representative portal')+button('own','Applicant portal')+'</div>';
  }
  function home(){
    return card('<h3>Open the case</h3><p>Choose an encrypted case or reviewed answers file without attachments. Review on this device before connecting to the portal.</p>'+
        '<label>ImmiRelay file<input id="prfile" type="file" accept=".immirelay"></label>'+password('prpass','Case passphrase')+
        button('open','Open and review','primary')+'<small>Have a client return? Decrypt it in ImmiRelay.html first. For a case with attachments, export answers only.</small>')+
        '<details><summary>Need to open the PR portal?</summary><p>Sign in, then click the Copilot icon on the intended draft or dashboard. Representative entry is not live verified.</p>'+navigation()+'</details>';
  }
  function setupReady(){
    if(!record||record.demo||record.program!=='pnp')return false;
    const p=record.adults[0]?.data||{},now=new Date().toISOString().slice(0,10);
    const ids=new Set();
    for(const member of people()){
      const d=member.data||{};
      if(!d.surname?.trim()||!d.given?.trim()||!/^\d{4}-\d{2}-\d{2}$/.test(d.dob||'')||
        !Number.isFinite(Date.parse(d.dob))||new Date(d.dob).toISOString().slice(0,10)!==d.dob||d.dob>now||ids.has(member.role))return false;
      ids.add(member.role);
      if(member.role.startsWith('Dependent')&&(!d.relationship||!['Yes','No'].includes(d.accompanying)))return false;
    }
    if(record.partner&&!['Married','Common-law'].includes(record.marital))return false;
    return ['English','French'].includes(p.correspondence_lang)&&p.res_same==='Yes'&&
      ['mail_no','mail_street','mail_city','mail_country','mail_region','mail_postal'].every(k=>p[k]?.trim());
  }
  const findingText=q=>q.person+' · '+q.section+' · '+q.message;
  const laterFindings=()=>IR.issues(record).items.filter(q=>forms.slice(1).includes(q.form));
  function findings(){
    const rows=IR.issues(record).items.filter(q=>!forms.slice(1).includes(q.form)).map(findingText);
    for(const p of people()){
      const d=p.data;
      if(d.passport_issue&&d.passport_expiry&&d.passport_issue>=d.passport_expiry)
        rows.push(p.role+' · Verify the order of passport dates.');
      if(d.passport_expiry&&d.passport_expiry<new Date().toISOString().slice(0,10))
        rows.push(p.role+' · Check the expired passport before entry.');
    }
    if(new Set(people().map(p=>p.role)).size!==people().length)rows.push('Two people have the same role. Check your household.');
    return rows;
  }
  function reviewQuestions(){
    const prompts=[];
    const add=(p,q)=>prompts.push(p.role+' · '+q);
    const passports=new Set(),ucis=new Set();
    for(const p of people()){
      const d=p.data,r=p.rows;
      for(const [value,used,name] of [[d.passport,passports,'passport number'],[d.uci,ucis,'UCI']]){
        const token=value?.replace(/[\s-]/g,'').toUpperCase();
        if(!token)continue;
        if(used.has(token))add(p,'Another household member has the same '+name+'. Check both source documents.');
        used.add(token);
      }
      for(const [key,table,title] of [['travel_answer','travel','travel'],['siblings_answer','siblings','siblings'],['children_answer','children','children'],['gov_answer','gov','government roles'],['mil_answer','mil','military service'],['org_answer','org','organizations']]){
        if(d[key]==='No'&&r[table]?.length)add(p,'You answered No for '+title+' but also supplied records. Which answer is current?');
      }
      for(const [i,t] of (r.travel||[]).entries()){
        if(!t.return)add(p,'Trip '+(i+1)+' · Is the trip ongoing, or is the return date missing?');
        if(t.departure<d.dob||t.return&&t.return<d.dob)add(p,'Trip '+(i+1)+' · Check the dates against the date of birth.');
        if(t.departure&&t.return&&(r.travel||[]).slice(0,i).some(a=>a.departure&&a.return&&t.departure<a.return&&a.departure<t.return))
          add(p,'Trip '+(i+1)+' overlaps another trip. Confirm dates, including any onward travel.');
      }
      for(const k of ['personal','addresses','education']){
        const rows=r[k]||[];
        if(rows.some(x=>x.from&&x.from<d.dob?.slice(0,7)))add(p,'Check '+k+' dates that start before birth.');
        if(k==='addresses'&&rows.filter(x=>x.from&&!x.to).length>1)add(p,'Several addresses are marked current. Confirm which one is residential.');
      }
      if(d.passport_issue&&d.passport_issue<d.dob)add(p,'Verify the passport issue date against the date of birth.');
      if(d.relationship_date&&d.relationship_date<d.dob)add(p,'Check the relationship date against the date of birth.');
    }
    if(record.partner&&record.adults.every(p=>p.data.relationship_date)&&record.adults[0].data.relationship_date!==record.adults[1].data.relationship_date)
      prompts.push('Household · The two relationship dates differ. Check the event and supporting record for each.');
    return prompts;
  }
  function corrections(){
    edits=[];
    const prompts=[];
    function add(p,title,where,key,kind){
      const i=edits.push({where,key,kind})-1;
      const input=kind==='yesno'?'<select><option value="">Confirm with applicant</option><option>Yes</option><option>No</option></select>':
        '<input autocomplete="off" type="'+(['date','month'].includes(kind)?kind:'text')+'" maxlength="500">';
      prompts.push('<label>'+esc(p.role+' · '+title)+input.replace(/^<([a-z]+)/,'<$1 id="edit'+i+'"')+'</label>');
    }
    for(const p of people()){
      const sections=p.role.startsWith('Dependent')?[PR_SCHEMA.child,...(IR.adultChild(p)?PR_SCHEMA.adult.filter(s=>!['identity','profile'].includes(s.id)):[])]:IR.applicableAdult(p,record);
      for(const s of sections){
        for(const f of s.fields){
          if(f.r&&(!p.data[f.k]?.trim()||p.data[f.k]==='Unsure')&&['yesno','date','month','text'].includes(f.t))
            add(p,f.l,p.data,f.k,f.t);
          if(f.detail&&p.data[f.k]==='Yes'&&!p.data[f.k+'_details'])add(p,'Explain · '+f.l,p.data,f.k+'_details','text');
        }
        for(const t of s.tables)for(const [ix,row] of (p.rows[t.k]||[]).entries())for(const col of t.columns){
          if(t.k==='education'&&['credential_type','field_of_study','institution'].includes(col.k)){
            const values={...IR.educationAnswers(row),institution:row.institution};
            if(!values[col.k]?.trim()){
              const context=[row.institution,row.from&&row.to?row.from+' to '+row.to:row.from,row.credential?'Intake: '+row.credential:''].filter(Boolean).join(' · ');
              add(p,'Education '+(ix+1)+' · '+col.l+(col.k==='credential_type'?' (not years or grade)':'')+(context?' · '+context:''),row,col.k,col.t);
            }
          }
          if(['from','activity','address','location','status','name','departure','destination'].includes(col.k)&&!row[col.k]?.trim())
            add(p,t.title+' '+(ix+1)+' · '+col.l,row,col.k,col.t);
        }
      }
    }
    return prompts.length?'<details id="caseCorrections" '+(pin&&!running?'open':'')+'><summary>Answer '+prompts.length+' open prompts here</summary><p>Use the original record or confirmed supporting documents. Earlier completed forms stay saved; the agent resumes the same draft.</p>'+prompts.join('')+button('revise','Recheck answers','primary')+'</details>':'';
  }
  function ledger(){
    return forms.map(form=>{
      let known=0,checked=0;
      const groups=people().map(p=>{
        const answers=IR.guide(record,form,p.id).filter(a=>a.value);
        if(!answers.length)return '';
        known+=answers.length;
        const lines=answers.map(a=>{
          const state=report.get([form,p.role,a.key].join('|'))||'Unchecked';
          if(okay(state))checked++;
          return '<dt>'+esc(a.section+' · '+a.label)+'</dt><dd><span>'+esc(a.value)+'</span><small>'+esc(state)+'</small></dd>';
        }).join('');
        return '<h4>'+esc(p.role+' · '+IR.personName(p))+'</h4><dl>'+lines+'</dl>';
      }).join('');
      return '<details><summary>'+form+' <span>'+checked+' / '+known+' checked</span></summary>'+groups+'</details>';
    }).join('');
  }
  function paint(){
    let body='';
    const heading='<div class="banner"><b><img alt="" src="copilot-48.png" width="30" height="30"> Portal Copilot</b><small>Non-Express Entry PNP · '+esc(globalThis.chrome?.runtime?.getManifest?.()?.version||'0.13.10')+' dev</small></div>';
    if(!record)body=home();
    else{
      const issues=findings(),later=laterFindings(),questions=reviewQuestions();
      const blocked=!!(issues.length||record.demo),canSetup=setupReady();
      const summary=card('<h3>'+esc(IR.personName(record.adults[0]))+'</h3><p>'+people().length+' in this case · '+(issues.length+later.length)+' intake checks outstanding</p>'+
        (issues.length?'<details open><summary>Resolve before IMM 0008</summary>'+list(issues)+'</details>':'')+
        (later.length?'<details open><summary>Resolve before later forms</summary><p>These findings do not prevent earlier sections from running. Copilot pauses only at the affected section or before form completion.</p>'+list(later.map(q=>q.form+' · '+findingText(q)))+'</details>':'')+
        (!running&&(!setup||setup.finished)&&(issues.length||later.length)?corrections():'')+
        (!issues.length&&!later.length?'<small>Core checks passed. Confirm all answers against the source documents.</small>':'')+
        (questions.length?'<details open><summary>'+questions.length+' cross-checks for the reviewer</summary>'+list(questions)+'<small>Confirm possible discrepancies against the records. Correct the source and reopen if needed.</small></details>':'')+
        (dirty?'<details open><summary>Save edits before closing</summary>'+password('prnew','New passphrase · 12 or more characters')+password('prrepeat','Repeat passphrase')+button('export','Save encrypted copy')+'</details>':''));
      const runInfo=card('<h3>'+(running?'Working on the active draft':plan.completed?'Review the run':pin?'Paused · '+esc(pin.role)+' draft':'Connect this case')+'</h3>'+
        '<div role="status" aria-live="polite" id="prstatus">'+esc(message||'Local review only. No portal access yet.')+'</div>'+
        agentSummary()+(running?'':askForMatch())+(!running&&later.length&&pin?button('showCorrections','Review remaining answers'):'' )+
        (running?button('pause','Pause run','primary'):record.demo?'<p>Demonstration files stay offline.</p>':
          '<p>Review compares without editing. Run PR agent enters matching answers and follows supported steps. Keep the draft active. Edits can autosave immediately.</p>'+
          check('confirmCase','I have authority and checked the person, program, draft, answers and flagged discrepancies. For entry I approve the selected draft save and row-add settings below. No final submission.')+
          (!blocked?check('allowRows','Add missing numbered rows for this household.',priorRows)+
            check('verifyPages','Reopen linked forms for a read-only check after entry.',priorVerify):'')+
          ((!blocked||canSetup)?check('allowSave','Allow recognized “Save and continue” buttons.',priorSave):'')+
          (!pin&&canSetup&&!setup?'<details><summary>Start a new applicant PNP draft</summary><p>This creates one real, unsubmitted application. Confirm you are authorized to create the draft. Use a non-personal unique title beginning PR-. IMM 0008 findings may stop entry after setup. Later findings stop at the affected section.</p><label>Application title<input id="setupTitle" type="text" maxlength="73" autocomplete="off" placeholder="PR-Case-001"></label>'+
            (people().some(p=>p.role==='Spouse / partner')?'<label>Is the spouse accompanying?<select id="setupSpouse"><option value="">Confirm from intake</option><option>Yes</option><option>No</option></select></label>':'')+
            check('confirmCreate','Create one unsubmitted Applicant Portal PNP draft for this reviewed case.')+
            button('newPR',blocked?'Start profile setup only':'Start PR application','primary',true)+'</details>':'')+
          (setup&&!setup.finished&&canSetup?'<p>Setup paused. Resume the same draft only; a creation attempt is never repeated.</p>'+button('newPR','Resume application setup','primary',true):'')+
          '<div class="row">'+button('compare',pin&&!plan.completed?'Resume review':'Review portal','',true)+button('fill',pin&&!plan.completed?(plan.phase==='recheck'?'Resume read-back':'Resume PR agent'):'Run PR agent','primary',true)+'</div>'+
          (blocked?'<small>Resolve the IMM 0008 intake findings before starting entry. Later-form findings do not block earlier forms.</small>':'')+
          (pin?button('detach','Disconnect draft'):'')+
          '<small>Activate the extension on the intended tab. No automatic declarations, signatures, payments or final submission.</small>')+
          '<ol id="prlog">'+log.slice(-12).map(e=>'<li>'+esc(e)+'</li>').join('')+'</ol>');
      const audit=card('<h3>Four-form review</h3>'+ (plan.matchedByModel?'<p>Local model · '+plan.matchedByModel+' caption matches</p>':'')+'<small>Counts cover populated intake answers. Unchecked answers may need manual entry. A screen match does not prove a saved application.</small>'+ledger()+
        (report.size?button('report','Save summary without answers'):''));
      body=(running||pin?runInfo+summary:summary+runInfo)+audit+(!running?askBox():'')+button('close','Close and clear');
    }
    root.innerHTML=heading+'<div id="prerror" role="alert"></div>'+body;
    if(by('proposal'))by('proposal').onchange=()=>{
      const item=plan.question.choices.find(x=>x.k===by('proposal').value);
      by('candidate').textContent=item?.a.value||'';
    };
    if(by('prAsk'))by('prAsk').onkeydown=event=>{
      if(event.key==='Enter'){event.preventDefault();root.querySelector('[data-run=ask]').click();}
    };
    function updateStart(){
      const next=root.querySelector('[data-run=newPR]');
      if(!next)return;
      next.disabled=!by('confirmCase')?.checked||!by('allowSave')?.checked||!setupReady()||
        (!setup&&(!by('confirmCreate')?.checked||!/^PR-[A-Za-z0-9 -]{3,70}$/.test(by('setupTitle')?.value.trim()||'')||
          (by('setupSpouse')&&!['Yes','No'].includes(by('setupSpouse').value))));
    }
    if(by('confirmCase'))by('confirmCase').onchange=e=>{
      root.querySelector('[data-run=compare]').disabled=!e.target.checked;
      root.querySelector('[data-run=fill]').disabled=!e.target.checked||!!findings().length;
      updateStart();
    };
    for(const id of ['confirmCreate','setupTitle','setupSpouse','allowSave'])if(by(id)){by(id).oninput=updateStart;by(id).onchange=updateStart;}
  }
  function note(s){
    message=s;log.push(s);
    if(by('prstatus'))by('prstatus').textContent=s;
    if(by('healingCount'))by('healingCount').textContent='Self-healing: '+plan.healed.size+' verified recoveries';
    if(by('prlog'))by('prlog').innerHTML=log.slice(-12).map(x=>'<li>'+esc(x)+'</li>').join('');
  }
  function pause(s){
    ++epoch;running=false;busy=false;note(s);paint();window.scrollTo(0,0);
  }
  const model=PRAgent.create();
  let plan=newPRPlan(),reply='',priorSave=true,priorRows=true,priorVerify=true;
  const okay=s=>['Matched','Entered','Rechecked'].includes(s);
  function agentSummary(){
    const stat=[...report.values()];
    return '<div class="measure">'+[['Checked',stat.filter(okay).length],['Reopened',plan.rechecked.size],['Rows added',plan.rows]].map(([label,n])=>'<div><b>'+n+'</b><small>'+label+'</small></div>').join('')+'</div>'+
      '<small id="healingCount">Self-healing: '+plan.healed.size+' verified recoveries</small>';
  }
  function answer(q){
    const who=people().filter(p=>/spouse|partner/i.test(q)?p.role==='Spouse / partner':/principal/i.test(q)?p.role==='Principal applicant':
      /dependent|dependant/i.test(q)?record.children.includes(p):true);
    const ids=forms.filter(f=>q.includes(f.slice(-4)));
    const kind=PRAgent.intent(q);
    const lines=[];
    if(!who.length)return 'That person is not in this intake. Check household setup.';
    for(const p of who)for(const form of ids.length?ids:forms){
      const rows=IR.guide(record,form,p.id).filter(a=>a.value);
      if(!rows.length)continue;
      const remaining=rows.filter(a=>!okay(report.get([form,p.role,a.key].join('|'))));
      if(kind==='remaining'&&remaining.length)lines.push(p.role+' · '+form+' · '+remaining.length+' unchecked. '+remaining.slice(0,4).map(a=>a.section+' — '+a.label).join(' / '));
      if(kind==='done')lines.push(p.role+' · '+form+' · '+(rows.length-remaining.length)+' of '+rows.length+' populated answers checked.');
    }
    if(kind==='done')return [plan.screenCount+' screens checked. '+plan.approved.size+' fields entered. '+plan.rechecked.size+' matched when reopened.',...lines].join('\n');
    if(kind==='remaining')return lines.join('\n')||'No outstanding populated prompts in that selection. Check the actual portal checklist and declarations.';
    if(kind==='next')return message||'Check the intake and questions, open the intended draft and activate Copilot there. Confirm authority. Choose Review portal or Run PR agent.';
    if(kind==='docs')return 'Preparation list only. Confirm against the actual portal.\n'+IR.checklist(record).filter(t=>!t.person||who.some(p=>p.id===t.person||IR.personName(p)===t.person)).map(t=>t.kind+' · '+t.label).join('\n');
    if(kind==='privacy')return 'The local model uses field labels. No case is sent to an AI service. Approved entries become visible to the portal and may be saved immediately.';
    const findingsFor=IR.issues(record).items.filter(t=>who.some(p=>IR.personName(p)===t.person));
    const flags=reviewQuestions().filter(m=>who.some(p=>m.startsWith(p.role))||m.startsWith('Household'));
    if(kind==='gaps')return [...findingsFor.map(t=>t.person+' · '+t.section+' · '+t.message),...flags].join('\n')||'No open intake prompts or cross-checks in this selection. Verify every answer with the applicant.';
    if(kind==='client'){
      const questions=who.flatMap(p=>{
        const items=findingsFor.filter(t=>t.person===IR.personName(p)).map(t=>t.section+' · '+t.message);
        const help=IR.followUp(record,p.id);
        return items.length?[p.role,...items,help].filter(Boolean):[];
      });
      return questions.length||flags.length?['Please confirm these details through the agreed secure channel.',...questions,...flags].join('\n'):
        'I found no open intake questions in this selection. Confirm the final answers against the records.';
    }
    return 'Try “What is left for my spouse on IMM 5669?”, “What did you fill?”, “Why did you stop?” or “Prepare client questions”. This box cannot issue portal commands.';
  }
  function askBox(){
    return card('<h3>Ask about this case</h3><small>Local answers from the intake and run history. Questions cannot change a portal record.</small>'+
      '<div class="row">'+button('remaining','What’s left?')+button('client','Client questions')+button('docs','Document list')+'</div>'+
      '<label>Question<input id="prAsk" type="text" maxlength="400" autocomplete="off" placeholder="What did you check for my spouse?"></label>'+
      button('ask','Ask locally')+'<div id="prReply" aria-live="polite">'+esc(reply)+'</div>'+
      '<details><summary>On-device models</summary><small>The bundled field classifier works offline without a key. Optional Chrome AI can rank unfamiliar labels. It receives generic words and candidate field IDs only. Chrome may need a model download.</small>'+
      (model.ready()?'<b>Chrome model enabled</b>':button('enable','Enable Chrome AI'))+'<div id="modelStatus" role="status"></div></details>');
  }
  function askForMatch(){
    const q=plan.question;
    if(!q)return '';
    const context='<small>'+esc(q.form+' · '+q.f.person)+'</small>';
    if(q.input){
      const input=q.options?.length?'<select id="prExtra"><option value="">Confirm the answer</option>'+q.options.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('')+'</select>':'<input autocomplete="off" id="prExtra" maxlength="500" type="'+(['date','month'].includes(q.type)?q.type:'text')+'">';
      const row=q.context;
      const details=row?'<p><strong>Education '+(row.index+1)+'</strong> · '+esc([row.from,row.to].filter(Boolean).join(' to '))+'<br>'+esc(row.institution||'')+'<br>Intake: '+esc(row.source||'Not recorded')+'</p>':'';
      const hint=q.key==='credential_type'?'Enter the exact credential awarded (e.g. College Certificate). This is NOT the number of years of schooling.':q.key==='field_of_study'?'Enter the confirmed program or field of study, not the grade or number of years.':'Use the applicant’s confirmed answer.';
      return '<div class="learn">'+context+details+'<label>'+esc(q.label)+input+'</label><p>'+esc(hint)+' This changes your local working copy.</p>'+button('confirmAnswer','Update local answer')+'</div>';
    }
    return '<div class="learn">'+context+'<h4>Which answer belongs here?</h4><p>“'+esc(q.f.caption)+'”</p><label>Intake field<select id="proposal"><option value="">Choose after checking</option>'+
      q.choices.map(c=>'<option value="'+esc(c.k)+'">'+esc(c.a.label)+(q.selected===c.k?' · suggested':'')+'</option>').join('')+
      '</select></label><div id="candidate"></div><small>Check the exact page wording and value. Approval applies only to this question, person and row during this case.</small>'+button('map','Confirm match')+'</div>';
  }
  function resetPlan(){
    model.reset();plan=newPRPlan();priorSave=true;priorRows=priorVerify=true;reply='';
  }
  async function run(readOnly,starting=false){
    if(!record||record.demo||!by('confirmCase')?.checked||(!readOnly&&!starting&&findings().length)||(starting&&!setupReady()))return;
    const serial=++epoch,deadline=Date.now()+30*60*1000;
    const target=readOnly?'review':'entry';
    if(mode!==target||plan.completed){
      plan=newPRPlan();report.clear();seen.clear();log=[];touched=0;
    }
    if(starting&&!setup){
      const title=by('setupTitle')?.value.trim(),spouseAccompanying=by('setupSpouse')?.value||'';
      if(!by('confirmCreate')?.checked||!/^PR-[A-Za-z0-9 -]{3,70}$/.test(title||'')||!by('allowSave')?.checked)return;
      setup={title,spouseAccompanying,tab:null,draft:'',createClicked:false,finished:false};
    }
    if(!starting&&setup&&!setup.finished){message='Resume the application setup first, or disconnect after checking the existing draft.';paint();return;}
    plan.question=null;
    mode=target;plan.phase||=target;reply='';
    priorSave=!!by('allowSave')?.checked&&!readOnly;
    priorRows=!!by('allowRows')?.checked;
    priorVerify=!!by('verifyPages')?.checked;
    running=true;message='Reading the active screen…';paint();window.scrollTo(0,0);
    function live(){
      if(serial!==epoch||!running||Date.now()>deadline)err('Time limit reached. Check the draft and resume.');
    }
    try{
      if(starting&&!setup.finished){
        pin=await drivePRSetup({record,title:setup.title,spouseAccompanying:setup.spouseAccompanying,pin,bind:v=>{pin=v;},live,note,save:priorSave,setup,heal:k=>plan.healed.add(k)});
        setup.finished=true;note('Applicant profile verified; four-form hub reached.');
      }
      if(!readOnly&&findings().length){
        pause('Profile setup is complete. IMM 0008 has unresolved intake findings. Confirm the answers below, then Run PR agent on this same draft.');
        return;
      }
      const result=await drivePR({record,plan,pin,bind:v=>{pin=v;},model,review:readOnly,save:priorSave,addRows:priorRows,revisit:priorVerify,
        live,note,report,seen});
      live();pause(result);
    }catch(e){
      if(epoch===serial)pause(/Cannot access|No document|No tab|Frame|chrome:|https?:|Extension context/i.test(e.message)?
        'The draft or tab changed. Activate Copilot on the intended tab and review before resuming.':e.message);
    }
  }
  start.querySelector('button').onclick=enter;
  root.addEventListener('click',async event=>{
    const action=event.target.closest('[data-run]')?.dataset.run;
    if(!action||busy)return;
    if(action==='pause'){pause('Paused. Review the current page before resuming.');return;}
    if(action==='close'){
      if(dirty&&!confirm('Discard unsaved local corrections?'))return;
      reset();return;
    }
    if(running)return;
    const current=epoch;
    try{
      if(action==='rep'||action==='own'){
        await chrome.windows.create({url:'https://prson-srpel.apps.cic.gc.ca/'+(action==='rep'?'en/rep/login':'en/login'),focused:true});
      }else if(action==='open'){
        const file=by('prfile').files[0],pass=by('prpass').value;
        by('prpass').value='';
        if(!file||!file.name.toLowerCase().endsWith('.immirelay')||file.size>60*1024*1024)err('Choose one encrypted .immirelay file without attachments.');
        busy=true;
        const c=await IR.unseal(await file.text(),pass,true);
        if(current!==epoch)return;
        if(c.program!=='pnp')err('This workflow covers Non-Express Entry PNP only.');
        record=c;paint();
      }else if(action==='showCorrections'){
        const panel=by('caseCorrections');if(panel){panel.open=true;panel.scrollIntoView({block:'start'});}else err('Review the outstanding findings in the case review.');
      }else if(action==='revise'){
        const updates=edits.map((q,i)=>({q,value:by('edit'+i).value.trim(),old:q.where[q.key]})).filter(x=>x.value);
        if(updates.some(({q,value})=>['credential_type','field_of_study'].includes(q.key)&&!/[\p{L}]/u.test(value)))err('Enter the credential or study field, not a number of years or grade.');
        for(const {q,value} of updates)q.where[q.key]=value;
        try{IR.validateCase(record);}catch{for(const {q,old} of updates){if(old===undefined)delete q.where[q.key];else q.where[q.key]=old;}err('Check the updated answer formats. No local answers were changed.');}
        if(updates.length){dirty=true;plan.question=null;report.clear();seen.clear();}
        reply='';paint();
      }else if(action==='export'){
        const p=by('prnew').value;
        if(p!==by('prrepeat').value)err('Passphrases must match.');
        busy=true;
        const data=await IR.seal(record,p);
        if(current!==epoch)return;
        dl(new Blob([data],{type:'application/octet-stream'}),'Reviewed-'+crypto.randomUUID().slice(0,8)+'.immirelay');
        dirty=false;paint();
      }else if(action==='detach'){
        resetPlan();pin=setup=null;mode='';report.clear();seen.clear();log=[];message='';touched=0;paint();
      }else if(action==='enable'){
        busy=true;
        const status=by('modelStatus');status.textContent='Checking Chrome…';
        try{await model.enable();status.textContent='Chrome AI enabled for label suggestions.';}
        catch{status.textContent='Chrome AI unavailable. The bundled offline classifier is ready.';}
      }else if(['ask','remaining','docs','client'].includes(action)){
        const text=({remaining:'what is left',docs:'document checklist',client:'ask the client'})[action]||by('prAsk').value;
        reply=answer(text);by('prReply').textContent=reply;
      }else if(action==='map'){
        const q=plan.question,k=by('proposal').value;
        if(!q.choices.some(item=>item.k===k))err('Select the matching intake field first.');
        model.confirm(q.form,q.f,k);
        plan.question=null;note('Mapping confirmed locally. Check the same page and resume.');paint();
      }else if(action==='confirmAnswer'){
        const q=plan.question,v=by('prExtra').value.trim();
        if(!q.input||!v)err('Confirm the missing answer first.');
        if(['credential_type','field_of_study'].includes(q.key)&&!/[\p{L}]/u.test(v))err('Enter a credential or study field, not a number of years or grade.');
        const old=q.target[q.key];q.target[q.key]=v;
        try{IR.validateCase(record);}catch{if(old===undefined)delete q.target[q.key];else q.target[q.key]=old;err('Check the answer format.');}
        dirty=true;plan.question=null;note('Answer updated locally. Save a copy and resume.');paint();
      }else if(action==='report'){
        const summary={version:chrome.runtime.getManifest().version,mode,pagesChecked:plan.screenCount,rowsAdded:plan.rows,localMatches:plan.matchedByModel,verifiedRecoveries:plan.healed.size,rechecked:plan.rechecked.size,forms:forms.map(form=>{
          const states=[...report.entries()].filter(([k])=>k.startsWith(form+'|')).map(([,s])=>s);
          const available=people().flatMap(p=>IR.guide(record,form,p.id).filter(a=>a.value).map(a=>[form,p.role,a.key].join('|')));
          return {form,observed:seen.has(form),checked:states.filter(okay).length,
            entered:[...plan.approved].filter(k=>k.startsWith(form+'|')).length,
            rechecked:[...plan.rechecked].filter(k=>k.startsWith(form+'|')).length,
            needsReview:states.filter(s=>!okay(s)).length,uncheckedIntake:available.filter(k=>!okay(report.get(k))).length};
        }),scope:'Visible fields only. Save status, completeness and eligibility unverified.'};
        dl(new Blob([JSON.stringify(summary,null,2)],{type:'application/json'}),'PR-review.json');
      }else if(action==='newPR')await run(false,true);
      else if(action==='fill'||action==='compare')await run(action==='compare');
    }catch(e){if(epoch===current&&by('prerror'))by('prerror').textContent=e.message;}
    finally{if(epoch===current)busy=false;}
  });
  chrome.tabs?.onActivated?.addListener(()=>{if(running)pause('Active tab changed. Run paused.');});
  if(document.body.dataset.prOnly==='true'){
    let lastInteraction=Date.now();
    for(const event of ['pointerdown','keydown','input'])document.addEventListener(event,()=>{lastInteraction=Date.now();},{passive:true});
    setInterval(()=>{if(record&&!running&&!busy&&Date.now()-lastInteraction>=15*60*1000){reset();lastInteraction=Date.now();}},30000);
  }
  return {wipe};
}

// Dedicated PR side panel. No unrelated workspace or AI worksheet loads.
if(document.body.dataset.prOnly==='true'){
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const dl=(blob,name)=>{const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);};
  const panel=setupJourney({source:()=>null,reset:()=>{panel.wipe();document.querySelector('#runLauncher button').click();},esc,dl});
  document.querySelector('#runLauncher button').click();
}
