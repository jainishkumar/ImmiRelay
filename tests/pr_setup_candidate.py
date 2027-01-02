"""Synthetic live-shape setup regression. Every browser navigation is fulfilled locally."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
ROOT=Path(__file__).resolve().parents[1]
HOST='https://prson-srpel.apps.cic.gc.ca'
TITLE='PR-Regression-001'
DRAFT='424242'
ROSTER=[
 {'role':'Principal applicant','surname':'Example','given':'Jordan','dob':'1990-01-02','profile':{'correspondence_lang':'English','mail_box':'','mail_unit':'7','mail_no':'123','mail_street':'Fictional Road','mail_city':'Ottawa','mail_country':'Canada','mail_region':'Ontario','mail_postal':'A1A 1A1','mail_district':'','res_same':'Yes'}},
 {'role':'Spouse / partner','surname':'Sample','given':'Taylor','dob':'1991-03-04','relation':'Spouse','accompanying':'Yes'}
]
BASE='<meta charset="utf-8"><style>main,fieldset,div,section{padding:6px}label,input,select{display:block}</style><nav><a href="/en/application/dashboard">My applications</a></nav>'
def document(body):return BASE+'<main>'+body+'</main>'
def inp(k,l,req=False,val='',placeholder='',double=False):
 return f'<label for="{k}">{l}</label>'+ (f'<label for="{k}">{l}</label>' if double else '')+f'<input id="{k}" value="{val}" placeholder="{placeholder}" '+('required' if req else '')+'>'
def sel(k,l,options,change='',hide=False):
 return f'<div id="box-{k}" '+('hidden' if hide else '')+f'><label for="{k}">{l}</label><select id="{k}" onchange="{change}" required><option value="">Select</option>'+''.join(f'<option value="{x}">{x}</option>' for x in options)+'</select></div>'
def radio(group):
 return f'<input type="radio" name="{group}" id="{group}-y"><label for="{group}-y">Yes</label><input type="radio" name="{group}" id="{group}-n"><label for="{group}-n">No</label>'
DASH=document('<h1>My applications</h1><button type="button" onclick="location.assign(\'/en/application/start\')">Create new application</button>')
START=document('<h1>Create a new application</h1>'+
 sel('type','Program under which you are applying',['Permanent Residence, including Refugee Resettlement','PR Card Renewal and PR Travel Document'],'document.getElementById(\'box-program\').hidden=false')+
 sel('program','Program under which you are applying',['Economic','Family'],'document.getElementById(\'box-category\').hidden=false',True)+
 sel('category','Category you’re applying under:',['Provincial Nominee Program (PNP)','Atlantic Immigration Program'],'',True)+
 inp('title','Custom application title:')+'<button type="button" onclick="location.assign(\'/en/application/profile/'+DRAFT+'\')">Continue</button>')
EDITOR='<fieldset id="editor" hidden><legend>Add spouse or dependent information</legend>'+radio('accompany')+sel('relationship','Relationship to principal applicant',['Spouse','Child'])+inp('spouseSurname','Family name(s)',True)+inp('spouseGiven','Given name(s)')+inp('principalDob','Date of birth (YYYY/MM/DD)',True,'____/__/__','YYYY/MM/DD')+'<button type="button" onclick="saveDep()">Save details</button></fieldset>'
PROFILE=document('<h1>Your profile</h1><p>Enter the principal applicant information.</p>'+
 sel('language','Preferred language of correspondence',['English','French'])+inp('surname','Family name(s)',True)+inp('given','Given name(s)')+inp('principalDob','Date of birth (YYYY/MM/DD)',True,'____/__/__','YYYY/MM/DD',True)+
 '<fieldset><legend>Mailing address</legend>'+inp('box','P.O. Box')+inp('unit','Apt./Unit')+inp('no','Street no.')+inp('street','Street Name',True)+inp('city','City/Town',True)+
 sel('country','Country',['Canada'],'document.getElementById(\'region\').disabled=false')+sel('region','Province/State',['ON','QC'])+inp('postal','Postal Code')+inp('district','District')+'</fieldset><fieldset><legend>Residential address same as mailing address?</legend>'+radio('same')+'</fieldset>'+
 '<h2>Spouse, partner or dependant(s) profiles</h2><button type="button" onclick="document.getElementById(\'editor\').hidden=false">Add dependant</button>'+EDITOR+'<div id="saved"></div><button type="submit" onclick="location.assign(\'/en/application/case/'+DRAFT+'\')">Save and continue</button>'+
 '<script>document.getElementById("region").disabled=true;function saveDep(){const ed=document.getElementById("editor"),v=id=>ed.querySelector("[id="+id+"]").value;document.getElementById("saved").innerHTML="<section><h5>Accompanying</h5><p>"+(ed.querySelector("#accompany-y").checked?"Yes":"No")+"</p><h5>Relationship</h5><p>"+v("relationship")+"</p><h5>Name</h5><p>"+v("spouseGiven")+" "+v("spouseSurname")+"</p><h5>Date of birth</h5><p>"+v("principalDob")+"</p><button>Edit</button><button>Delete</button></section>";ed.hidden=true;}</script>')
HUB=document('<h2>Application forms</h2><h2>Declaration</h2><h2>Fee payment</h2><div>Category you’re applying under: Provincial Nominee Program (PNP)</div><div>Custom application title: '+TITLE+'</div><div>Application status: Initiated</div><h3>Digital Forms for Provincial Nominee Program (PNP)</h3><table>'+''.join(f'<tr><td>IMM {n}</td><td>In progress</td><td><button>Edit<br>IMM {n}</button></td></tr>' for n in ['0008','5406','5669','5562'])+'</table><table hidden><tr><td>IMM 0008</td><td>In progress</td><td><button>Edit IMM 0008</button></td></tr></table><input type="file"><button>Submit application</button><button>Upload IMM 0008 SCH4</button>')

def run():
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.getenv('CHROME') or pw.chromium.executable_path,args=['--no-sandbox'])
  ctx=browser.new_context(offline=True);page=ctx.new_page()
  paths={'/en/application/dashboard':DASH,'/en/application/start':START,'/en/application/profile/'+DRAFT:PROFILE,'/en/application/case/'+DRAFT:HUB}
  requests=[]
  def fulfill(r):
   from urllib.parse import urlsplit
   u=urlsplit(r.request.url)
   if u.scheme+'://'+u.netloc==HOST and r.request.is_navigation_request() and u.path in paths:r.fulfill(body=paths[u.path],content_type='text/html')
   else:requests.append(r.request.url);r.abort()
  ctx.route('**/*',fulfill)
  page.goto(HOST+'/en/application/dashboard')
  req={'title':TITLE,'roster':ROSTER,'confirmed':True,'draft':'','allowCreate':True,'allowSave':True}
  js=(ROOT/'extension/pr-setup.js').read_text()
  previous=''
  actions=[]
  for i in range(75):
   route=page.url
   if '/profile/' in route:req['draft']=DRAFT;req['allowCreate']=False
   # The exact injected function executes independently after each page load.
   scan=page.evaluate('(a)=>('+js[js.index('function prSetupStep'):js.index('// Driver uses')].strip()+')(a)',req)
   if scan.get('done'):break
   assert 'error' not in scan, (route,scan,actions)
   r=page.evaluate('(a)=>('+js[js.index('function prSetupStep'):js.index('// Driver uses')].strip()+')(a)',{**req,'token':scan['token']})
   assert r.get('acted')==scan['action'],(scan,r,actions)
   actions.append(r['acted']);page.wait_for_timeout(100)
  else:raise AssertionError('setup did not reach hub')
  assert actions.count('create PNP draft')==1 and actions.count('save profile')==1 and actions.count('save dependant')==1,actions
  assert not requests,requests
  print('PASS local candidate setup through one created draft, dynamic selectors, applicant, accompanying spouse, profile save and four-form hub:',len(actions),'verified steps')
  # No protected button exposed by the form adapter on the live-shaped hub.
  for filename in ['agent.js','pr-rules.js','portal-step.js']:page.add_script_tag(content=(ROOT/'extension'/filename).read_text())
  s=page.evaluate('()=>prStep({rules:PR_ROW_RULES,limits:PRAgent.limits,vocabulary:PRAgent.vocabulary})')
  if s.get('error'): print('Synthetic hub diagnostic',page.url,page.locator('main').inner_text(),flush=True)
  assert s.get('form')=='Application forms' and sorted(a['dest'] for a in s['actions'])==['IMM 0008','IMM 5406','IMM 5562','IMM 5669'],s
  print('PASS four digital forms independently detected; no upload, payment, declaration or submit actions')
  # The URL may change before Angular renders the case table. Do not pause the
  # setup at a partially-rendered hub or create a second draft.
  paths['/en/application/case/'+DRAFT]=document('<h1>Loading...</h1>')
  page.goto(HOST+'/en/application/case/'+DRAFT)
  s=page.evaluate('(a)=>('+js[js.index('function prSetupStep'):js.index('// Driver uses')].strip()+')(a)',req)
  assert 'still loading' in s.get('error',''),s
  s=page.evaluate('(a)=>('+js[js.index('function prSetupStep'):js.index('// Driver uses')].strip()+')(a)',{**req,'draft':'999999'})
  assert 'differs' in s.get('error',''),s
  paths['/en/application/case/'+DRAFT]=HUB
  page.goto(HOST+'/en/application/case/'+DRAFT)
  s=page.evaluate('(a)=>('+js[js.index('function prSetupStep'):js.index('// Driver uses')].strip()+')(a)',req)
  assert s.get('done'),s
  print('PASS partially rendered authorized hub waits; another draft is refused; completed hub resumes')
  # Heading may render before metadata, or before some buttons. Retry the
  # same pinned case, but reject an explicitly different title or status.
  for partial in [HUB.replace(TITLE,'Loading...'),HUB.replace('Application status: Initiated','Application status: '),HUB.replace('Edit<br>IMM 5669','Loading...'),HUB.replace('<button>Edit<br>IMM 5562','<button disabled>Edit<br>IMM 5562')]:
   paths['/en/application/case/'+DRAFT]=partial;page.goto(HOST+'/en/application/case/'+DRAFT)
   scan=page.evaluate('(a)=>('+js[js.index('function prSetupStep'):js.index('// Driver uses')].strip()+')(a)',req)
   assert scan.get('retryable') and 'loading' in scan.get('error',''),scan
  for different in [HUB.replace(TITLE,'PR-Different-Case'),HUB.replace('Application status: Initiated','Application status: Submitted')]:
   paths['/en/application/case/'+DRAFT]=different;page.goto(HOST+'/en/application/case/'+DRAFT)
   scan=page.evaluate('(a)=>('+js[js.index('function prSetupStep'):js.index('// Driver uses')].strip()+')(a)',req)
   assert scan.get('error') and not scan.get('retryable') and not scan.get('done'),scan
  paths['/en/application/case/'+DRAFT]=HUB
  page.goto(HOST+'/en/application/case/'+DRAFT)
  scan=page.evaluate('(a)=>('+js[js.index('function prSetupStep'):js.index('// Driver uses')].strip()+')(a)',req)
  assert scan.get('done'),scan
  print('PASS delayed title/status and individual disabled/missing form buttons recover; mismatched title or submitted status refused')

  # Case metadata can share an inline row with edit controls, use separate
  # label/value blocks or render immediately beside adjacent metadata.
  title_field='Custom application title: '+TITLE
  status_field='Application status: Initiated'
  shapes=[
   HUB.replace(title_field,'<strong>Custom application title:</strong> <span>'+TITLE+'</span> <button>Edit application title</button>'),
   HUB.replace(title_field,'<div>Custom application title</div><div>'+TITLE.lower()+'</div>'),
   HUB.replace(title_field+'</div><div>'+status_field,title_field+' <button>Edit</button> '+status_field),
   HUB.replace(title_field,'<span>Application title:</span><span> '+TITLE.replace('-', '–')+' </span><a href="#">Rename</a>'),
   HUB.replace(status_field,'<strong>Application status:</strong><span> Initiated </span><button>View details</button>')
  ]
  for index,shape in enumerate(shapes):
   paths['/en/application/case/'+DRAFT]=shape;page.goto(HOST+'/en/application/case/'+DRAFT)
   scan=page.evaluate('(a)=>('+js[js.index('function prSetupStep'):js.index('// Driver uses')].strip()+')(a)',req)
   assert scan.get('done'),(index,scan,page.locator('main').inner_text())
  for shape in [HUB.replace(title_field,title_field+'-Different'),HUB.replace(title_field,title_field+'</div><div>Application title: PR-Different'),HUB.replace(title_field,title_field+' unknown adjoining text')]:
   paths['/en/application/case/'+DRAFT]=shape;page.goto(HOST+'/en/application/case/'+DRAFT)
   scan=page.evaluate('(a)=>('+js[js.index('function prSetupStep'):js.index('// Driver uses')].strip()+')(a)',req)
   assert scan.get('metadataMismatch') and not scan.get('done'),scan
  paths['/en/application/case/'+DRAFT]=HUB;page.goto(HOST+'/en/application/case/'+DRAFT)
  print('PASS title label variants, nearby controls, inline metadata and incongruent title protection')

  # Profile captions may be rendered as required labels, accessible names or
  # a single-control fieldset. A new portal render can expose the caption late.
  original=PROFILE
  plain='<label for="language">Preferred language of correspondence</label>'
  variants=[
   ('required marker',original.replace(plain,'<label for="language">* Preferred language of correspondence (required):</label>')),
   ('ARIA association',original.replace(plain,'<span id="language-caption">Preferred language of correspondence (required)</span>').replace('<select id="language"','<select aria-labelledby="language-caption" id="language"')),
   ('fieldset legend',original.replace('<div id="box-language" >','<fieldset id="box-language">').replace(plain,'<legend>Preferred language of correspondence</legend>').replace('</select></div>','</select></fieldset>',1)),
   ('multiline helper',original.replace(plain,'<label for="language">Preferred language of correspondence<br>Select English or French</label>')),
  ]
  req.update(draft=DRAFT,allowCreate=False)
  def inspect():return page.evaluate('(a)=>('+js[js.index('function prSetupStep'):js.index('// Driver uses')].strip()+')(a)',req)
  for name,body in variants:
   paths['/en/application/profile/'+DRAFT]=body
   page.goto(HOST+'/en/application/profile/'+DRAFT)
   s=inspect();assert s.get('action')=='correspondence',(name,s)
   r=page.evaluate('(a)=>('+js[js.index('function prSetupStep'):js.index('// Driver uses')].strip()+')(a)',{**req,'token':s['token']})
   assert r.get('acted')=='correspondence' and page.locator('#language').input_value()=='English',(name,r)
   print('PASS profile self-healing caption:',name)
  paths['/en/application/profile/'+DRAFT]=original.replace(plain,'<label hidden for="language">Preferred language of correspondence</label>')
  page.goto(HOST+'/en/application/profile/'+DRAFT)
  s=inspect();assert s.get('retryable') and 'not yet found' in s.get('error',''),s
  page.locator('label[for=language]').evaluate('(e)=>e.hidden=false')
  s=inspect();assert s.get('action')=='correspondence',s
  page.locator('label[for=language]').evaluate('(e)=>e.innerText="Preferred language of correspondence (required)"')
  r=page.evaluate('(a)=>('+js[js.index('function prSetupStep'):js.index('// Driver uses')].strip()+')(a)',{**req,'token':s['token']})
  assert r.get('retryable') and 'No action was taken' in r.get('error','') and not page.locator('#language').input_value(),r
  assert inspect().get('action')=='correspondence'
  print('PASS delayed caption and changed inspection recover with no writes on stale page')
  paths['/en/application/profile/'+DRAFT]=original.replace(plain,plain+sel('second-language','Preferred language of correspondence',['English','French']))
  page.goto(HOST+'/en/application/profile/'+DRAFT)
  s=inspect();assert s.get('retryable') and 'multiple (2)' in s.get('error','') and not page.locator('#language').input_value() and not page.locator('#second-language').input_value(),s
  print('PASS genuinely ambiguous correspondence controls remain untouched')
  paths['/en/application/profile/'+DRAFT]=original
  # Existing title prevents another creation.
  paths['/en/application/dashboard']=DASH.replace('</main>',f'<a href="/en/application/case/{DRAFT}">View {TITLE}</a></main>')
  page.goto(HOST+'/en/application/dashboard');req.update(draft='',allowCreate=True)
  s=page.evaluate('(a)=>('+js[js.index('function prSetupStep'):js.index('// Driver uses')].strip()+')(a)',req)
  assert 'already exists' in s.get('error',''),s
  print('PASS same title cannot create duplicate application')
  # Test side-panel integration separately. The controller is mocked here:
  # the 26-action browser fixture above exercises the real setup controller.
  page.route(HOST+'/en/application/copilot-48.png',lambda route:route.fulfill(path=str(ROOT/'extension/copilot-48.png'),content_type='image/png'))
  page.set_content('<div id="journey" hidden></div><div id="runLauncher"><button>Local PR agent</button></div><div id="app"></div><div id="launch"></div>')
  for filename in ['schema.js','core.js','agent.js','agent-run.js','journey.js']:
   page.add_script_tag(content=(ROOT/'extension'/filename).read_text())
  page.evaluate('''() => {
    const record=IR.empty();
    IR.configure(record,{program:'pnp',marital:'Married',partner:true,count:0,label:'Synthetic setup'});
    Object.assign(record.adults[0].data,{given:'Jordan',surname:'Example',dob:'1990-01-02',marital:'Married',correspondence_lang:'English',mail_no:'123',mail_street:'Example Road',mail_city:'Ottawa',mail_country:'Canada',mail_region:'Ontario',mail_postal:'A1A 1A1',res_same:'Yes'});
    Object.assign(record.adults[1].data,{given:'Taylor',surname:'Sample',dob:'1991-03-04',marital:'Married',accompanying:'Yes'});
    globalThis.chrome={tabs:{query:async()=>[{id:123,url:location.origin+'/en/application/dashboard'}],onActivated:{addListener(){}}}};
    window.setupCalls=0;window.formCalls=0;
    window.drivePRSetup=async ({bind,title,record})=>{window.setupCalls++;window.setupInput=[title,record.adults[1].data.accompanying];const pin={id:123,draft:'424242',role:'applicant'};bind(pin);return pin};
    window.drivePR=async()=>{window.formCalls++;throw Error('Forms must stay blocked')};
    setupJourney({source:()=>record,reset:()=>{},esc:s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'),dl:()=>{}});
  }''')
  page.locator('#runLauncher button').click()
  page.locator('[data-run=newPR]').wait_for()
  assert page.locator('[data-run=newPR]').is_disabled()
  assert page.locator('[data-run=fill],[data-run=compare],#setupTitle,#setupSpouse,#confirmCreate').count()==0
  page.locator('#confirmCase').check()
  assert page.locator('[data-run=newPR]').is_enabled()
  assert page.get_by_role('button',name='Start PR application',exact=True).count()==1
  page.locator('[data-run=newPR]').click()
  page.wait_for_function("document.querySelector('#prstatus')?.textContent.includes('Profile setup is complete')")
  assert page.evaluate('()=>[window.setupCalls,window.formCalls]')==[1,0]
  title,answer=page.evaluate('()=>window.setupInput')
  assert title.startswith('PR-') and len(title)==23 and answer=='Yes'
  assert page.locator('[data-run=fill]').is_disabled()
  assert not requests,requests
  print('PASS side-panel setup-only path requires approval and does not enter forms with missing answers (mock controller)')
  # Older reviewed data with a missing spouse answer cannot invent Yes.
  # The one missing fact is then collected through case review, not setup.
  page.close();page=ctx.new_page()
  page.goto(HOST+'/en/application/dashboard')
  page.route(HOST+'/en/application/copilot-48.png',lambda route:route.fulfill(path=str(ROOT/'extension/copilot-48.png'),content_type='image/png'))
  page.set_content('<div id="journey" hidden></div><div id="runLauncher"><button>Local PR agent</button></div><div id="app"></div><div id="launch"></div>')
  for filename in ['schema.js','core.js','agent.js','agent-run.js','journey.js']:
   page.add_script_tag(content=(ROOT/'extension'/filename).read_text())
  page.evaluate('''() => {
    const record=IR.empty();
    IR.configure(record,{program:'pnp',marital:'Married',partner:true,count:0,label:'Synthetic older intake'});
    Object.assign(record.adults[0].data,{given:'Jordan',surname:'Example',dob:'1990-01-02',marital:'Married',correspondence_lang:'English',mail_no:'123',mail_street:'Example Road',mail_city:'Ottawa',mail_country:'Canada',mail_region:'Ontario',mail_postal:'A1A 1A1',res_same:'Yes'});
    Object.assign(record.adults[1].data,{given:'Taylor',surname:'Sample',dob:'1991-03-04',marital:'Married'});
    globalThis.chrome={tabs:{query:async()=>[{id:123,url:location.origin+'/en/application/dashboard'}],onActivated:{addListener(){}}}};
    window.setupCalls=[];
    window.drivePRSetup=async ({bind,title,record})=>{window.setupCalls.push([title,record.adults[1].data.accompanying]);const pin={id:123,draft:'424242',role:'applicant'};bind(pin);return pin};
    setupJourney({source:()=>record,reset:()=>{},esc:s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'),dl:()=>{}});
  }''')
  page.locator('#runLauncher button').click()
  page.locator('[data-run=newPR]').wait_for()
  page.locator('#confirmCase').check()
  assert page.locator('[data-run=newPR]').is_disabled()
  assert page.evaluate('()=>window.setupCalls')==[]
  page.locator('#caseCorrections summary').click()
  page.locator('#caseCorrections label').filter(has_text='Will this spouse or partner accompany the principal applicant to Canada?').locator('select').select_option('No')
  page.get_by_role('button',name='Recheck answers',exact=True).click()
  page.locator('#confirmCase').check()
  assert page.locator('[data-run=newPR]').is_enabled()
  page.get_by_role('button',name='Start PR application',exact=True).click()
  page.wait_for_function("document.querySelector('#prstatus')?.textContent.includes('Profile setup is complete')")
  assert page.evaluate('()=>window.setupCalls.length===1 && window.setupCalls[0][1]==="No"')
  print('PASS older intake without accompaniment blocks creation; case correction accepts explicit No and starts without setup dropdown')
  # Streamlined workflow: no separate review action or optional navigation
  # toggles. The actual driver is covered by navigation_candidate.js;
  # these assertions check what the side panel sends and renders.
  page.close();page=ctx.new_page()
  page.goto(HOST+'/en/application/dashboard')
  page.route(HOST+'/en/application/copilot-48.png',lambda route:route.fulfill(path=str(ROOT/'extension/copilot-48.png'),content_type='image/png'))
  page.set_content('<div id="journey" hidden></div><div id="runLauncher"><button>Local PR agent</button></div><div id="app"></div><div id="launch"></div>')
  for filename in ['schema.js','core.js','agent.js','agent-run.js','journey.js']:
   page.add_script_tag(content=(ROOT/'extension'/filename).read_text())
  page.evaluate('''() => {
    const record=IR.empty();
    IR.configure(record,{program:'pnp',marital:'Single',partner:false,count:0,label:'Synthetic run'});
    Object.assign(record.adults[0].data,{given:'Jordan',surname:'Example',dob:'1990-01-02',marital:'Single'});
    // Isolate UI behavior from the separately tested intake validator.
    IR.issues=()=>({items:[]});
    window.runCalls=[];
    window.activeRoute='/en/application/case/424242';
    globalThis.chrome={tabs:{query:async()=>[{id:123,url:location.origin+window.activeRoute}],onActivated:{addListener(fn){window.routeChanged=fn;}}}};
    window.drivePR=async ({bind,plan,review,save,addRows,revisit,pin})=>{
      if(pin?.draft!=='424242'||pin.id!==123||pin.role!=='applicant')throw Error('Wrong active draft pin');
      window.runCalls.push([review,save,addRows,revisit]);
      bind({id:123,draft:'424242',role:'applicant'});
      if(window.runCalls.length===1)throw Error('Synthetic temporary pause');
      for(const form of ['IMM 0008','IMM 5406','IMM 5669','IMM 5562'])plan.done.add(form+'|');
      plan.completed=true;
      return 'All four recognized digital forms completed. Nothing was submitted.';
    };
    setupJourney({source:()=>record,reset:()=>{},esc:s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'),dl:()=>{}});
  }''')
  page.locator('#runLauncher button').click()
  page.locator('[data-run=fill]').wait_for()
  assert page.locator('[data-run=compare],[data-run=newPR],#verifyPages,#allowRows,#allowSave,#prAsk').count()==0
  assert page.locator('[data-run=fill]').count()==1
  assert page.locator('[data-run=fill]').is_disabled()
  assert page.evaluate('()=>window.runCalls.length')==0
  page.locator('#confirmCase').check()
  page.get_by_role('button',name='Run PR agent',exact=True).click()
  page.wait_for_function("document.querySelector('#prstatus')?.textContent.includes('Synthetic temporary pause')")
  assert page.locator('#confirmCase').is_checked()
  assert page.get_by_role('button',name='Resume PR agent',exact=True).is_enabled()
  assert page.locator('[data-run=compare]').count()==0
  page.get_by_role('button',name='Resume PR agent',exact=True).click()
  page.wait_for_function("document.querySelector('#prstatus')?.textContent.includes('All four recognized')")
  assert page.get_by_text('Draft completed',exact=True).count()==1
  assert page.locator('[data-run=fill],[data-run=compare],[data-run=newPR],#confirmCase').count()==0
  assert page.locator('#pauseHistory').text_content().count('Synthetic temporary pause')==1
  assert page.locator('.measure > div:nth-child(2) b').text_content()=='4'
  assert page.evaluate('()=>window.runCalls')==[[False,True,True,False],[False,True,True,False]]
  page.get_by_role('button',name='Disconnect draft',exact=True).click()
  page.locator('[data-run=fill]').wait_for()
  assert not page.locator('#confirmCase').is_checked()
  assert page.locator('[data-run=fill]').is_disabled()
  page.evaluate("()=>{activeRoute='/en/application/dashboard';routeChanged();}")
  page.locator('[data-run=newPR]').wait_for()
  assert page.locator('[data-run=fill]').count()==0
  assert not page.locator('#confirmCase').is_checked()
  page.evaluate("()=>{activeRoute='/en/application/case/424242/imm0008/page3';routeChanged();}")
  page.locator('[data-run=fill]').wait_for()
  assert page.locator('[data-run=newPR]').count()==0
  page.evaluate("()=>{activeRoute='/en/application/case/424242/signature';routeChanged();}")
  page.get_by_text('Connect to PR Portal',exact=True).wait_for()
  assert page.locator('[data-run=newPR],[data-run=fill]').count()==0
  assert not requests,requests
  print('PASS one run action; approval required, preserved on technical pause, automatic save/rows/readback path, completed state, and disconnect resets approval')
  ctx.close();browser.close()

if __name__=='__main__':run()
