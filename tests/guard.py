"""No government connection. Playwright fulfills every request in memory."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
 page=b.new_page()
 fn=Path('extension/target.js').read_text()
 host='https://prson-srpel.apps.cic.gc.ca'
 page.route('**/*',lambda r:r.fulfill(status=200,body=doc,content_type='text/html; charset=utf-8'))
 def scan():return page.evaluate('('+fn+')(null)')
 def put(s,k='surname',value='Morgan',role=None):
  return page.evaluate('a=>('+fn+')(a)',dict(token=s['token'],role=role or s['role'],key=k,value=value,compare=dict(dob='1998-02-28',given='Alex')))
 fields=''.join('<div><label for="%s">%s</label><div><input id="%s" type="text" %s></div></div>'%(id,label,id,attrs) for id,label,attrs in [('name','Family name(s)','maxlength="12"'),('given','Given name(s)',''),('birth','Date of birth (YYYY/MM/DD)','placeholder="YYYY/MM/DD"')])
 profile='<h1>Your profile</h1><p>Principal applicant</p><fieldset>'+fields+'</fieldset>'
 base='<h1>IMM 0008</h1><fieldset><legend>Principal applicant</legend><label for="name">Family name *</label><input id="name" maxlength="20"><label for="unk">Declaration</label><input id="unk"></fieldset>'
 for role,title in [('applicant','My applications'),('representative','Your applications dashboard')]:
  doc=title+profile
  page.goto(host+'/en/application/profile/fixture')
  s=scan();assert s['role']==role and len(s['fields'])==3
  assert put(s,role='unknown').get('error')
  assert put(scan(),value='A'*13).get('error')
  assert put(scan(),'dob','1998-02-29').get('error')
  assert put(scan(),'dob','1998-02-28')['verified']
  assert page.locator('#birth').input_value()=='1998/02/28'
  assert put(scan(),'given','Alex')['verified']
  assert put(scan())['verified']
  assert 'Morgan' not in str(scan()) and '1998' not in str(scan())
  assert put(scan(),value='Unexpected').get('error')
  assert page.locator('#name').input_value()=='Morgan'
  # Profile dates render a literal empty mask. Never accept partial entries.
  doc=title+profile.replace('placeholder="YYYY/MM/DD"','placeholder="YYYY/MM/DD" value="____/__/__"')
  page.goto(host+'/en/application/profile/fixture')
  date=page.locator('#birth')
  def date_entry(s):return next(f for f in s['fields'] if f['key']=='dob')
  s=scan()
  assert date_entry(s)['available'], 'The exact empty profile date mask should be available'
  assert date.input_value()=='____/__/__'
  date.fill('19__/__/__')
  assert put(s,'dob','1998-02-28').get('error') and date.input_value()=='19__/__/__'
  for existing in ('1998/0_/__','1998/02/2_','1998/02/28','____-__-__','____/__/__ ','YYYY/MM/DD'):
   date.fill(existing)
   s=scan()
   assert not date_entry(s)['available']
   assert put(s,'dob','1998-02-28').get('error') and date.input_value()==existing
  date.fill('____/__/__')
  page.locator('#name').fill('____/__/__')
  assert not next(f for f in scan()['fields'] if f['key']=='surname')['available']
  page.locator('#name').fill('')
  assert put(scan(),'dob','1996-02-29')['verified']
  assert date.input_value()=='1996/02/29'
  assert not date_entry(scan())['available']
  assert not page.locator('#name').input_value() and not page.locator('#given').input_value()
  for restrict in ('readonly','disabled','aria-readonly="true"'):
   doc=title+profile.replace('placeholder="YYYY/MM/DD"','placeholder="YYYY/MM/DD" value="____/__/__" '+restrict)
   page.goto(host+'/en/application/profile/fixture')
   assert not date_entry(scan())['available']
  doc=title+'<h1>IMM 0008</h1><fieldset><legend>Principal applicant</legend>'+fields.replace('placeholder="YYYY/MM/DD"','placeholder="YYYY/MM/DD" value="____/__/__"')+'</fieldset>'
  page.goto(host+'/en/application/fixture')
  assert not date_entry(scan())['available']
  print('PASS '+role+' profile only: exact empty date mask, partial and existing date protection, approval after rescan, leap day and disabled controls')
  doc=title+base;page.goto(host+'/en/application/fixture')
  s=scan();assert len(s['fields'])==1
  assert put(s)['verified'] and not page.locator('#unk').input_value()
  page.locator('#name').fill('')
  assert put(s).get('error')
  s=scan();page.locator('#name').evaluate("e=>e.replaceWith(e.cloneNode())")
  assert put(s).get('error')
  s=scan();page.locator('label').first.evaluate("e=>e.textContent='Changed question'")
  assert put(s).get('error') and not page.locator('#name').input_value()
  print('PASS synthetic '+role+' profile, date conversion, IMM 0008, no overwrite, no replay or stale nodes')
 for bad in [base.replace('Principal applicant','Spouse'),base.replace('Declaration','Surname'),base.replace('id="name"','hidden id="name"'),base+'<input type="password">',base+'<dialog open>Stop</dialog>',profile.replace('YYYY/MM/DD','DD/MM/YYYY'),profile+profile]:
  doc='My applications'+bad;page.goto(host+'/en/application/profile/fixture')
  assert scan().get('error'),bad
 for url in ['https://example.org/en/application/fixture',host+'/en/application/dashboard',host+'/en/rep/login',host+'/en/application/submit',host+'/fr/application/fixture']:
  doc='My applications'+base;page.goto(url);assert scan().get('error')
 doc=base;page.goto(host+'/en/application/fixture')
 assert scan()['role']=='unknown' and put(scan()).get('error')
 doc='My applications'+base+'<div style="position:fixed;inset:0;background:white"></div>'
 page.goto(host+'/en/application/fixture');assert put(scan()).get('error') and not page.locator('#name').input_value()
 print('PASS blocked wrong origins, roles, unsupported steps, duplicate, hidden, obscured and ambiguous controls')
 doc='<h1>Your applications dashboard</h1>'+''.join('<label>'+label+'</label>' for label in ['Program under which you are applying','Category you’re applying under:',"Client's email","Confirm client's email",'Custom application title:'])+'<input type="email" value="do-not-return@example.invalid">'
 page.goto(host+'/en/application/new')
 creation=scan()
 assert creation.get('manual') and not creation['fields'] and 'example.invalid' not in str(creation)
 assert put({'token':'no','role':'representative'}).get('error')
 print('PASS representative setup recognized, client email kept manual')
 b.close()
