"""Test only generated examples. No live navigation or client file arguments."""
from tempfile import TemporaryDirectory
from pathlib import Path
from playwright.sync_api import sync_playwright
from zipfile import ZipFile
import os,json
from build import build
base=Path(__file__).resolve().parent.parent
out=base/'practice-checks'
out.mkdir(exist_ok=True)
def run():
 with TemporaryDirectory() as tmp,sync_playwright() as pw:
  path=Path(tmp)/'practice.html';build(path)
  b=pw.chromium.launch(executable_path=os.getenv('CHROME'),headless=True)
  ctx=b.new_context(viewport={'width':1360,'height':850},offline=True)
  p=ctx.new_page()
  p.set_default_timeout(5500)
  errors=[]; external=[]
  p.on('pageerror',lambda e: (print('JS error',str(e)[:180],flush=True),errors.append(str(e))))
  p.on('request',lambda r: external.append(r.url) if r.url.startswith(('https:','http:')) else None)
  p.on('console',lambda m: print('Browser',m.text[:144],flush=True) if m.type=='error' else None)
  def capture(name): p.screenshot(path=out/(name+'.png'))
  def fit():
   assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
  def counts():
   with p.expect_download() as e:p.locator('#download').click()
   return json.loads(e.value.path().read_text())
  def last():
   p.locator('#outcome').wait_for(timeout=48000)
   print('Result',p.locator('.summary').inner_text(),flush=True)
   res=counts()
   print('Counts',res,flush=True)
   assert res['complete'] and res['formsVisited']==4 and res['rechecked']==res['entered']==res['supported']>50
   assert res['reopened']==res['opened']==res['plannedScreens']
   assert all(a['visited'] and a['rechecked'] for a in res['forms'])
   assert all(x not in str(res) for x in ('Example','Jordan','example.invalid','Fiction','passphrase','DEMO','file:', 'http:'))
   return res
  try:
   p.goto(path.as_uri());p.locator('#sample').wait_for()
   capture('home');fit()
   pwtext='Example case for practice 8765'
   encrypted=p.evaluate("pw=>IR.seal(ImmiQA.make(2),pw)",pwtext)
   fixture=Path(tmp)/'generated.immirelay'
   fixture.write_text(encrypted)
   p.locator('#file').set_input_files(fixture)
   p.fill('#pw','wrong passphrase');p.click('#open')
   p.get_by_text('Could not open this case.',exact=False).wait_for()
   assert p.locator('#pw').input_value()==''
   p.fill('#pw',pwtext);p.click('#open');p.locator('#run').wait_for()
   capture('ready');fit()
   p.select_option('#pace','0.12');p.click('#run')
   p.wait_for_function("document.querySelectorAll('.wrote').length>1 || !!document.querySelector('#outcome')")
   if p.locator('#pause').count():
    p.click('#pause');capture('entry');p.click('#pause')
   rep=last();capture('results');fit()
   assert rep['entered']==180 and rep['rowsAdded']>=6 and rep['manual']>0
   p.locator('[data-form="2"]').click();p.select_option('#filter','exceptions')
   assert p.locator('#details').get_by_text('Background review',exact=True).count()>0
   p.click('#hide')
   assert 'Jordan' not in p.locator('#details').inner_text()
   p.click('#clear');p.locator('#sample').wait_for()
   assert 'Example' not in p.locator('body').inner_text()
   p.set_viewport_size({'width':390,'height':844});fit();capture('mobile')
   p.click('#sample');fit();p.select_option('#role','applicant');p.select_option('#pace','0.12')
   p.click('#run');ap=last();fit()
   assert ap['entered']==rep['entered']
   p.click('#clear')
   assert not p.evaluate('localStorage.length||sessionStorage.length')
   print('PASS encrypted couple case, both roles, 4 forms, pause, clear, private report, manual flags, no network.',flush=True)
   if (base/'docs/Portal-Copilot-v0.11.1.zip').exists():
    p.set_viewport_size({'width':1360,'height':850})
    with ZipFile(base/'docs/Portal-Copilot-v0.11.1.zip') as z:
     local=Path(tmp)/'ImmiRelay.html'
     local.write_bytes(z.read('ImmiRelay.html'))
    p.goto(local.as_uri())
    p.click('[data-action="open"]');p.set_input_files('#casefile',fixture);p.fill('#password',pwtext)
    p.click('[data-action="modalgo|open"]')
    p.locator('[data-action="fourtest"]').wait_for();capture('workspace');p.click('[data-action="fourtest"]')
    p.select_option('#pace','0.12');p.click('#run')
    assert last()['entered']==rep['entered']
    p.click('#returnHome')
    assert p.locator('[data-action="fourtest"]').count()==1
    p.click('[data-action="fourtest"]');p.click('#run');p.click('#clear')
    assert p.locator('[data-action="fourtest"]').count()==0
    print('PASS original workspace to practice and back without a second import. Clear removes case.',flush=True)
   assert not errors and not external, (errors,external)
  except Exception:
   print('Last view',p.locator('body').inner_text()[:1300],flush=True)
   capture('error')
   raise
  finally:b.close()
if __name__=='__main__':run()
