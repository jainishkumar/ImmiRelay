"""Browser tests with two local pages. Chrome tab APIs are simulated in the
harness and every navigation is fulfilled locally. No install permissions change."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from zipfile import ZipFile
from tempfile import TemporaryDirectory
import os,subprocess,sys
with TemporaryDirectory() as t,sync_playwright() as pw:
  private=Path(t)/'check.zip'
  subprocess.run([sys.executable,'build.py','--verification',str(private)],check=True)
  browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
  url='https://prson-srpel.apps.cic.gc.ca/en/application/profile/fixture'
  for role in ('applicant','representative'):
    title='My applications' if role=='applicant' else 'Your applications dashboard'
    markup=title+'<h1>Your profile</h1><p>Principal applicant</p><fieldset><label for="name">Family name(s)</label><input id="name"><label for="given">Given name(s)</label><input id="given"><label for="birth">Date of birth (YYYY/MM/DD)</label><input id="birth" placeholder="YYYY/MM/DD"></fieldset><section id="portalControls"></section>'
    for file,demo in [('docs/Portal-Copilot.zip',False),(private,True),(private,False)]:
      tab=browser.new_page()
      tab.set_default_timeout(3000)
      tab.route('**/*',lambda r:r.fulfill(body=markup,content_type='text/html; charset=utf-8'))
      tab.goto(url)
      with ZipFile(file) as zipfile:
        for name in ['target.js','copilot.js']:
          tab.add_script_tag(content=zipfile.read('Portal-Copilot/'+name).decode())
      tab.on('dialog',lambda d:d.accept())
      tab.evaluate('''demo=>{
       window.IR={personName:()=> 'Synthetic example'};
       window.whichTab=4;
       window.chrome ||= {};
       window.chrome.tabs={query:async()=>[{url:location.href,id:window.whichTab}]};
       window.chrome.scripting={executeScript: async req=>[{documentId:"test-only",result:await req.func(...req.args)}]};
       attachCopilot({data:{surname:'Example',given:'Test',dob:'1990-01-01'}},{demo,pnp:true,opened:true});
      }''',demo)
      scan=tab.get_by_text('Check active form')
      scan.click()
      tab.get_by_text(role+' role',exact=False).first.wait_for()
      confirm=tab.locator('input[type=checkbox]')
      if demo or file!=private:
        assert not confirm.count() and not tab.locator('#name').input_value()
      else:
        action=tab.get_by_text('Review Family name(s)')
        assert action.is_disabled()
        confirm.check()
        tab.evaluate('window.whichTab=6')
        action.click()
        assert not tab.locator('#name').input_value()
        scan.click();confirm.check();action.click()
        tab.get_by_text('Value read back.',exact=False).first.wait_for()
        assert tab.locator('#name').input_value()=='Example'
        assert not tab.locator('#given').input_value()
        assert not tab.locator('#birth').input_value()
      tab.close()
    print('PASS simulated '+role+' bridge. Public read-only, demo locked, switched tab blocked, one approved draft value.')
  browser.close()
