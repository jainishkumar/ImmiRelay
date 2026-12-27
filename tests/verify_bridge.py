"""Browser tests with two local pages. Chrome tab APIs are simulated in the
harness and every navigation is fulfilled locally. No install permissions change."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from zipfile import ZipFile
from tempfile import TemporaryDirectory
import os,subprocess,sys
subprocess.run([sys.executable,'tests/publication.py'],check=True)
subprocess.run(['node','tests/drafts.cjs'],check=True)
subprocess.run(['node','tests/agent.cjs'],check=True)
subprocess.run(['node','tests/agent_run.cjs'],check=True)
with TemporaryDirectory() as t,sync_playwright() as pw:
  private=Path(t)/'check.zip'
  subprocess.run([sys.executable,'build.py','--verification',str(private)],check=True)
  browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
  url='https://prson-srpel.apps.cic.gc.ca/en/application/profile/fixture'
  for role in ('applicant','representative'):
    title='My applications' if role=='applicant' else 'Your applications dashboard'
    markup=title+'<h1>Your profile</h1><p>Principal applicant</p><fieldset><label for="name">Family name(s)</label><input id="name"><label for="given">Given name(s)</label><input id="given"><label for="birth">Date of birth (YYYY/MM/DD)</label><input id="birth" placeholder="YYYY/MM/DD"></fieldset><section id="portalControls"></section>'
    markup=markup.replace('placeholder="YYYY/MM/DD"','placeholder="YYYY/MM/DD" value="____/__/__"')
    for file,demo,shared in [('docs/Portal-Copilot.zip',False,False),(private,True,True),('docs/Portal-Copilot.zip',False,True)]:
      tab=browser.new_page()
      tab.set_default_timeout(3000)
      tab.route('**/*',lambda r:r.fulfill(body=markup,content_type='text/html; charset=utf-8'))
      tab.goto(url)
      with ZipFile(file) as zipfile:
        for name in ['target.js','copilot.js']:
          tab.add_script_tag(content=zipfile.read('Portal-Copilot/'+name).decode())
      tab.on('dialog',lambda d:d.accept())
      tab.evaluate('''([demo,shared])=>{
       window.IR={personName:()=> 'Synthetic example'};
       window.whichTab=4;
       window.chrome ||= {};
       window.chrome.tabs={query:async()=>[{url:location.href,id:window.whichTab}]};
       window.chrome.scripting={executeScript: async req=>[{documentId:"test-only",result:await req.func(...req.args)}]};
       attachCopilot({data:{surname:'Example',given:'Test',dob:'1990-01-01'}},{demo,pnp:true,opened:shared});
      }''',[demo,shared])
      scan=tab.get_by_text('Check active form')
      scan.click()
      tab.get_by_text(role+' role',exact=False).first.wait_for()
      assert tab.locator('#birth').input_value()=='____/__/__'
      confirm=tab.locator('#authorizeEntry')
      if demo or not shared:
        assert not confirm.count() and not tab.locator('#name').input_value()
      else:
        action=tab.locator('.entry button')
        assert action.is_disabled()
        confirm.check()
        tab.evaluate('window.whichTab=6')
        action.click()
        assert not tab.locator('#name').input_value()
        scan.click();confirm.check()
        tab.locator('[data-entry="given"]').uncheck()
        assert action.is_disabled()
        confirm.check();action.click()
        tab.get_by_text('2 of 2 read back.',exact=False).first.wait_for()
        assert tab.locator('#name').input_value()=='Example'
        assert not tab.locator('#given').input_value()
        assert tab.locator('#birth').input_value()=='1990/01/01'
        scan.click();confirm.check()
        assert not tab.locator('[data-entry="dob"]').count()
        action.click()
        tab.get_by_text('1 of 1 read back.',exact=False).first.wait_for()
        assert tab.locator('#given').input_value()=='Test'
      tab.close()
    print('PASS simulated '+role+' bridge. Full backup read-only, demo locked, switched tab blocked, selected draft values only.')
  browser.close()

# Run offline only. Install the exact packaged build in an isolated virtual
# desktop on the repository's Linux runner, never on a connected user profile.
from entry_safety import test as safety_test
safety_test()
from profile_entry import run
run()
# Run the installed desktop alongside independent headless tests. No shared
# profiles or interaction with the system display from the headless workers.
def desktop():
  if os.environ.get('GITHUB_ACTIONS') == 'true' and os.environ.get('RUNNER_ENVIRONMENT') == 'github-hosted':
    subprocess.run(['xvfb-run','-a',sys.executable,'tests/installed_entry.py'],check=True)
from concurrent.futures import ThreadPoolExecutor
with ThreadPoolExecutor(max_workers=1) as worker:
  desktop_result=worker.submit(desktop)
  subprocess.run([sys.executable,'tests/desk_browser.py'],check=True)
  if os.environ.get('GITHUB_ACTIONS') == 'true':
    subprocess.run([sys.executable,'tests/row_entry.py'],check=True)
  subprocess.run(['node','tests/invitations.cjs'],check=True)
  subprocess.run([sys.executable,'tests/invitation_flow.py'],check=True)
  if os.environ.get('GITHUB_ACTIONS') == 'true':
    subprocess.run([sys.executable,'tests/households.py'],check=True)
  desktop_result.result()
