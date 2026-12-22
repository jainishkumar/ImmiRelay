"""Profile entry integration checks. Only in-memory, intercepted test pages."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import os, subprocess, sys
root=Path(__file__).resolve().parents[1]
host='https://prson-srpel.apps.cic.gc.ca'
url=host+'/en/application/profile/fixture'
answers={'surname':'Example','given':'Jean','dob':'1990-08-19','correspondence_lang':'French',
         'mail_box':'57','mail_unit':'5B','mail_no':'319','mail_street':'Example Avenue',
         'mail_city':'Ottawa','mail_country':'Canada','mail_region':'Ontario','mail_postal':'A1A 1A1',
         'mail_district':'East','res_same':'No'}
def labelled(k,label,body=None):
    return '<div><label for="'+k+'"><span>'+label+'</span></label>'+ (body if body else '<input id="'+k+'">')+'</div>'
def markup(role):
    return ('<!doctype html><style>div {padding:12px} input,select {display:block;} input[type=radio]{display:inline}</style>'+
      ('My applications' if role=='applicant' else 'Your applications dashboard')+
      '<main><h1>Your profile</h1><p>Principal applicant</p><form onsubmit="event.preventDefault();document.title=\'Unexpected submission\'">'+
      '<fieldset>'+labelled('correspondence_lang','Preferred language of correspondence','<select id="correspondence_lang"><option value="">Select</option><option value="en">English</option><option value="fr">French</option></select>')+
      labelled('surname','Family name(s)')+labelled('given','Given name(s)')+
      labelled('dob','Date of birth (YYYY/MM/DD)','<input id="dob" placeholder="YYYY/MM/DD" value="____/__/__">')+
      '</fieldset><fieldset><legend>Mailing address</legend>'+
      ''.join(labelled(k,l) for k,l in [('mail_box','P.O. Box'),('mail_unit','Apt./Unit'),('mail_no','Street no.'),('mail_street','Street Name'),('mail_city','City/Town')])+
      labelled('mail_country','Country','<select id="mail_country" onchange="mail_region.disabled=false;mail_region.selectedIndex=0"><option value="">Select</option><option value="CA">Canada</option></select>')+
      labelled('mail_region','Province/State','<select id="mail_region" disabled><option value="">Select</option><option value="ON">Ontario</option></select>')+
      labelled('mail_postal','Postal Code')+labelled('mail_district','District')+'</fieldset>'+
      '<fieldset><span>Residential address same as mailing address?</span>'+
      '<input type="radio" id="yes" name="same"><label for="yes">Yes</label>'+
      '<input type="radio" id="no" name="same"><label for="no">No</label></fieldset>'+
      '<fieldset><legend>Residential address</legend>'+labelled('other','Street Name')+'</fieldset>'+
      '<input type="checkbox" id="declaration"><button>Save and continue</button></form></main>')
def verify(page):
    expect={**answers,'dob':'1990/08/19','correspondence_lang':'fr','mail_region':'ON','mail_country':'CA'}
    for k,v in expect.items():
        if k!='res_same': assert page.locator('#'+k).input_value()==v,k
    assert page.locator('#no').is_checked() and not page.locator('#yes').is_checked()
    assert not page.locator('#other').input_value() and not page.locator('#declaration').is_checked()
    assert not page.title()
def run():
  with TemporaryDirectory() as tmp,sync_playwright() as pw:
    archive=Path(tmp)/'verification.zip'
    subprocess.run([sys.executable,'build.py','--verification',str(archive)],check=True)
    with ZipFile(archive) as z:
      fn=z.read('Portal-Copilot/target.js').decode()
      copilot=z.read('Portal-Copilot/copilot.js').decode()
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    p=b.new_page(viewport={'width':850,'height':530})
    p.set_default_timeout(4000)
    p.route('**/*',lambda r:r.fulfill(body=markup(role),content_type='text/html; charset=utf-8'))
    def scan():return p.evaluate('('+fn+')(null)')
    def place(s,keys,values=answers,cmp=None):
        data=[dict(key=k,value=values[k]) for k in keys]
        return p.evaluate('a=>('+fn+')(a)',dict(token=s['token'],role=s['role'],batch=data,compare=cmp or {}))
    for role in ('applicant','representative'):
      p.goto(url)
      s=scan()
      assert len(s['fields'])==14 and s['role']==role
      keys=[f['key'] for f in s['fields'] if f['available']]
      assert len(keys)==13 and 'mail_region' not in keys
      assert place(s,keys)==dict(verified=True,count=13,attempted=13,selected=13)
      assert place(s,keys).get('error')
      assert place(scan(),['mail_region'],cmp=answers)['verified']
      verify(p)
      assert all(not f['available'] for f in scan()['fields'])
      print('PASS',role,'13 profile answers, then dependent province, no declaration, residential street change or save.')
    p.goto(url)
    for bad in [{'mail_country':'Can'},{'correspondence_lang':'German'},{'mail_no':' 10'},{'dob':'1991-02-29'},{'res_same':'Unsure'}]:
      assert place(scan(),['surname',*bad],{**answers,**bad}).get('error')
      assert not p.locator('#surname').input_value()
    for keys in [['surname','surname'],['surname','declaration'],['surname','mail_region'],['surname','other']]:
      assert place(scan(),keys,{**answers,'declaration':'yes','other':'Example'}).get('error')
    p.locator('#surname').fill('Another')
    assert place(scan(),['given'],cmp=answers).get('error') and not p.locator('#given').input_value()
    p.goto(url);s=scan()
    p.locator('#mail_city').fill('Existing')
    assert place(s,['mail_city','mail_street']).get('error') and not p.locator('#mail_street').input_value()
    p.goto(url);s=scan();p.evaluate('globalThis.__immiRelayPending.expiry = -1')
    assert place(s,['surname']).get('error')
    p.goto(url);p.evaluate('() => {surname.oninput=()=>{mail_city.value="Already set"}}')
    assert place(scan(),['surname','mail_city','mail_street'])==dict(verified=False,count=1,attempted=1,selected=3)
    assert not p.locator('#mail_street').input_value() and p.locator('#mail_city').input_value()=='Already set'
    p.goto(url);p.evaluate('() => {surname.onchange=()=>{setTimeout(()=>surname.value="",90)}}')
    assert place(scan(),['surname'])==dict(verified=False,count=0,attempted=1,selected=1)
    print('PASS preflight stops mismatched identity, invalid and duplicate answers, wrong address, expiry, mid-fill change and delayed rejection.')
    # The real offline intake must export a shareable encrypted file containing structured fields.
    p=b.new_page();p.set_default_timeout(5000)
    p.goto((root/'docs'/'ImmiRelay.html').as_uri())
    p.locator('#program').select_option('pnp')
    p.get_by_role('button',name='Create / update case').click()
    for k in ('surname','given','dob'):p.locator('[data-key="'+k+'"]').first.fill(answers[k])
    p.get_by_role('button',name='PR Portal profile').click()
    for k,v in list(answers.items())[3:]:
        el=p.locator('[data-key="'+k+'"]')
        if k in ('res_same','correspondence_lang'):el.select_option(v)
        else:el.fill(v)
    p.get_by_role('button',name='Share answers').click()
    for sel in ['#password','#confirmPassword']:p.locator(sel).fill('Testing-passphrase-2026')
    with p.expect_download() as dl:p.locator('[data-action="modalgo|share"]').click()
    out=Path(tmp)/'example.immirelay';dl.value.save_as(out)
    assert 'Example Avenue' not in out.read_text()
    assert p.evaluate("""async ([file,values])=>{
      const c=await IR.unseal(file,'Testing-passphrase-2026',true);
      return c.handoff==='answers' && !c.attachments.length && Object.entries(values).every(([k,v])=>c.adults[0].data[k]===v)
    }""",[out.read_text(),answers])
    print('PASS offline intake through encrypted answers-only export and all 14 profile answers verified on reopen.')
    b.close()
if __name__=='__main__':run()
