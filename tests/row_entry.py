"""Local row fixtures only. The network never serves or receives a test record."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
fixture_url='https://prson-srpel.apps.cic.gc.ca/en/application/local-fixture'
cases=[
 ('IMM 5669','Personal history 1','personal.0',[
  ('from','From','month','2016-01'),('activity','Activity','text','Analyst'),
  ('organization','Name of employer or school','text','Example Studio'),
  ('location','City and country','text','Ottawa, Canada'),('status','Immigration status','text','Worker')]),
 ('IMM 5406','Parent 1','parents.0',[
  ('name','Full name','text','Taylor Example'),('relationship','Relationship','text','Mother'),
  ('maiden','Family name at birth','text','Sample'),('dob','Date of birth','date','1960-03-12')]),
 ('IMM 5562','Trip 1','travel.0',[
  ('departure','Date of departure','date','2024-01-02'),('return','Date of return','date','2024-01-05'),
  ('destination','Destination (city and country)','text','Lyon, France'),('reason','Purpose / transit / duration','text','Visit, four days')]),
 ('IMM 5669','Education history 1','education.0',[
  ('from','From','month','2009-09'),('to','To','month','2012-06'),('institution','Name of institution','text','Example College')]),
 ('IMM 5669','Address history 1','addresses.0',[
  ('from','From','month','2016-01'),('address','Full address','text','319 Example Avenue, Ottawa, Ontario')]),
]
def rowdoc(role,case,person='Principal applicant',extra=''):
 form,heading,_,rows=case
 title='My applications' if role=='applicant' else 'Your applications dashboard'
 html='<!doctype html><style>div{padding:4px}input{margin-left:8px}</style>'+title+'<main><h1>'+form+'</h1><fieldset><legend>'+person+'</legend><fieldset><legend>'+heading+'</legend>'
 for key,question,kind,_ in reversed(rows):
  html+=f'<div><label for="f-{key}">{question}</label><input type="{kind}" id="f-{key}"></div>'
 html+='<div><label for="unmapped">Declaration</label><input id="unmapped"></div></fieldset>'+extra+'</fieldset><button onclick="document.title=\'unexpected\'">Save and continue</button></main>'
 return html
def checkpage(page,case):
 for k,_,_,expected in case[3]:
  assert page.locator('#f-'+k).input_value()==expected,(case[0],k)
 assert not page.locator('#unmapped').input_value() and not page.title()
def test():
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
  page=b.new_page();page.context.set_offline(True)
  page.route('**/*',lambda r:r.fulfill(body=html,content_type='text/html; charset=utf-8'))
  api=Path('extension/rows.js').read_text()
  def start(s=None):return page.evaluate('([ctx,req])=>('+api+')(ctx,req)',[s or spec,None])
  def place(scan,batch=None):
   data=batch or [dict(key=case[2]+'.'+k,value=v) for k,_,_,v in case[3]]
   return page.evaluate('([ctx,req])=>('+api+')(ctx,req)',[spec,{'batch':data,'token':scan.get('token','x'),'role':role}])
  for role in ['applicant','representative']:
   for j,case in enumerate(cases):
    for person in (['Principal applicant','Spouse / partner','Dependent 1'] if j<3 else ['Principal applicant']):
     spec=dict(form=case[0],person=person)
     html=rowdoc(role,case,person);page.goto(fixture_url)
     wrong=start(dict(form='IMM 0008',person=person));assert wrong.get('error')
     wrong=start(dict(form=case[0],person='Dependent 2'));assert wrong.get('error')
     s=start();assert s.get('role')==role and len(s['fields'])==len(case[3]),s
     assert place(s)['verified'];checkpage(page,case)
     assert place(s).get('error')
     assert not any(f['available'] for f in start()['fields'])
    print('PASS',role,case[0],case[1],'read-back, wrong person, wrong form, locked existing answers')
  role='applicant';case=cases[2];spec=dict(form='IMM 5562',person='Principal applicant')
  for extra in ['<fieldset><legend>Trip 1</legend><input></fieldset>','<section><h3>Travel history 1</h3></section>']:
   html=rowdoc(role,case,extra=extra);page.goto(fixture_url);assert start().get('error')
  html=rowdoc(role,case);page.goto(fixture_url);s=start()
  page.locator('#f-departure').fill('2020-01-01')
  assert place(s).get('error') and not page.locator('#f-return').input_value()
  assert not any(f['available'] for f in start()['fields'])
  page.goto(fixture_url);s=start();page.locator('label').first.evaluate("e=>e.textContent='Other purpose'")
  assert place(s).get('error') and not page.locator('#f-return').input_value()
  page.goto(fixture_url);s=start();assert place(s,[dict(key='travel.0.departure',value='2024-02-31')]).get('error')
  page.goto(fixture_url);s=start();assert place(s,[dict(key='declaration',value='Yes')]).get('error')
  page.goto('https://example.invalid/en/application/local-fixture');assert start().get('error')
  print('PASS duplicate row, changed label, invalid date, partial row, declaration and wrong origin blocked')
  b.close()
if __name__=='__main__':test()
