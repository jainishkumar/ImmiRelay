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
BASE='<style>main,fieldset,div,section{padding:6px}label,input,select{display:block}</style><nav><a href="/en/application/dashboard">My applications</a></nav>'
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
HUB=document('<h2>Application forms</h2><h2>Declaration</h2><h2>Fee payment</h2><div>Category you’re applying under: Provincial Nominee Program (PNP)</div><div>Custom application title: '+TITLE+'</div><div>Application status: Initiated</div><h3>Digital Forms for Provincial Nominee Program (PNP)</h3><table>'+''.join(f'<tr><td>IMM {n}</td><td>In progress</td><td><button type="button">Edit IMM {n}</button></td></tr>' for n in ['0008','5406','5669','5562'])+'</table><input type="file"><button type="button">Submit application</button><button type="button">Upload IMM 0008 SCH4</button>')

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
  # Existing title prevents another creation.
  paths['/en/application/dashboard']=DASH.replace('</main>',f'<a href="/en/application/case/{DRAFT}">View {TITLE}</a></main>')
  page.goto(HOST+'/en/application/dashboard');req.update(draft='',allowCreate=True)
  s=page.evaluate('(a)=>('+js[js.index('function prSetupStep'):js.index('// Driver uses')].strip()+')(a)',req)
  assert 'already exists' in s.get('error',''),s
  print('PASS same title cannot create duplicate application')
  ctx.close();browser.close()

if __name__=='__main__':run()
