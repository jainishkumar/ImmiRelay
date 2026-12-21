from pathlib import Path
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
 page=b.new_page()
 # All requests are intercepted. There is no connection to a government website.
 doc='<h1>IMM 0008</h1><fieldset><legend>Principal applicant</legend><label for="name">Family name *</label><input id="name" maxlength="20"><label for="unk">Declaration</label><input id="unk"></fieldset>'
 page.route('**/*',lambda r:r.fulfill(status=200,body=doc,content_type='text/html'))
 page.goto('https://prson-srpel.apps.cic.gc.ca/en/application/fixture')
 fn=Path('extension/target.js').read_text()
 def scan():return page.evaluate('('+fn+')(null)')
 def put(snapshot):return page.evaluate('a=>('+fn+')({id:"0",snapshot:JSON.stringify(a),value:"Morgan"})',snapshot['fields'])
 s=scan();assert s['fields'][0]['label']=='Family name'
 assert put(s)['verified'];assert page.locator('#name').input_value()=='Morgan';assert not page.locator('#unk').input_value()
 page.locator('#name').fill('Existing')
 assert put(scan()).get('error');assert page.locator('#name').input_value()=='Existing'
 page.locator('#name').fill('');page.locator('label').first.evaluate("e=>e.textContent='Something else'")
 assert put(s).get('error');assert not page.locator('#name').input_value()
 page.locator('legend').evaluate("e=>e.textContent='Spouse'")
 assert scan().get('error')
 page.goto('https://example.org/en/application/fixture');assert scan().get('error')
 print('PASS isolated page fixture, read-back, occupied field, changed label, spouse, other origin')
 fields=''.join('<div><label>'+label+'</label><div><input type="text" value="Fixture"></div></div>' for label in ['Family name(s)','Given name(s)','Date of birth (YYYY/MM/DD)'])
 doc='<h1>Your profile</h1><h2>Principal applicant</h2><fieldset>'+fields+'</fieldset>'
 page.goto('https://prson-srpel.apps.cic.gc.ca/en/application/profile')
 profile=scan()
 assert len(profile['profile'])==3 and 'Fixture' not in str(profile)
 assert put(s).get('error')
 page.locator('label').first.evaluate("el=>el.textContent='Changed field'")
 assert scan().get('error')
 print('PASS read-only profile, no answers returned, changed question blocked')
 b.close()
