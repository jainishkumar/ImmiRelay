from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile, zipfile, json, time
ROOT=Path(__file__).resolve().parents[1]; results=[]
def ok(name):results.append(name);print('PASS',name,flush=True)
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=__import__('os').getenv('CHROME','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
 context=browser.new_context(viewport={'width':1440,'height':900},accept_downloads=True)
 page=context.new_page();page.set_default_timeout(4000); errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto((ROOT/'web/index.html').as_uri())
 page.wait_for_selector('h1');assert page.locator('h1').inner_text()=='Set up an immigration case';ok('Offline web app opens')
 page.locator('#program').select_option('family');page.locator('#marital').select_option('Married');page.locator('#count').fill('2')
 page.get_by_role('button',name='Create / update case').click();assert page.locator('[data-action^="person|"]').count()==4
 page.get_by_role('button',name='Program questions').click();assert page.get_by_role('button',name='Sponsor and file details').count()==1;ok('Conditional sponsorship modules + 4 family profiles')
 page.get_by_role('button',name='Case setup').click();page.on('dialog',lambda d:d.accept());page.get_by_role('button',name='Load fictional demo').click();assert page.locator('[data-key=surname]').input_value()=='Morgan';ok('Synthetic case loads')
 page.get_by_role('button',name='Review & validate').click();assert page.get_by_text('Uncovered months: 2021-07 through 2021-08').count()==1;assert page.get_by_text('Sibling details required').count()==1;ok('Timeline gaps and missing sibling detected')
 page.get_by_role('button',name='Practice portal').click();page.get_by_role('button',name='Scan practice form').click();assert page.get_by_text('6 / 6 fields matched').count()==1
 page.get_by_role('button',name='Approve and fill matched fields').click();assert page.locator('[data-sim=old-0]').input_value()=='Morgan';assert page.get_by_text('Read-back verified').count()==1;ok('Six mapped practice fields populated and verified')
 page.get_by_role('button',name='Simulate layout change').click();assert page.get_by_text('6 / 6 fields matched').count()==1
 page.get_by_role('button',name='Introduce unknown question').click();assert page.get_by_text('6 / 7 fields matched').count()==1
 page.get_by_role('button',name='Approve and fill matched fields').click();assert page.locator('[data-sim=changed-0]').input_value()=='Morgan';assert page.locator('[data-sim=new-question]').input_value()=='';ok('Reordered/relabeled fields recover; unknown declaration remains blank')
 page.get_by_role('button',name='Save encrypted').click();page.locator('#password').fill('Demo-password-2026');page.locator('#confirmPassword').fill('Demo-password-2026')
 with page.expect_download() as dl:page.get_by_role('button',name='Encrypt & download').click()
 fn=Path(tempfile.gettempdir())/'immirelay-test.immirelay';dl.value.save_as(fn);raw=fn.read_text();assert 'Morgan' not in raw and 'passport' not in raw
 page.get_by_role('button',name='Open case').click();page.locator('#casefile').set_input_files(str(fn));page.locator('#password').fill('wrong-password');page.get_by_role('button',name='Decrypt & open').click();page.get_by_text('Unable to open case.',exact=False).wait_for()
 page.locator('#password').fill('Demo-password-2026');page.get_by_role('button',name='Decrypt & open').click();page.get_by_text('Encrypted case opened').wait_for();assert page.locator('[data-key=surname]').input_value()=='Morgan';ok('Encrypted export, wrong password rejection and exact import')
 page.get_by_role('button',name='Documents').click();pdf=Path(tempfile.gettempdir())/'fictional-sample.pdf';import fitz
 d=fitz.open();pg=d.new_page();pg.insert_text((72,72),'FICTIONAL TEST DOCUMENT - NOT AN ID');d.save(pdf);d.close()
 page.locator('#attachments').set_input_files(str(pdf));page.get_by_text('fictional-sample.pdf',exact=True).wait_for();withdl=page.expect_download()
 with withdl as d:page.get_by_role('button',name='Export renamed upload ZIP').click()
 z=Path(tempfile.gettempdir())/'immirelay-test.zip';d.value.save_as(z)
 with zipfile.ZipFile(z) as zz:assert zz.testzip() is None; names=zz.namelist();assert len(names)==2;assert zz.read(names[1])==pdf.read_bytes()
 ok('Document attach + ZIP export preserves exact document bytes')
 page.get_by_role('button',name='Filing assistant').click();assert page.locator('[data-copy="Morgan"]').count()>=1;ok('Field-by-field copy assistant displays imported values')
 assert not errors,errors
 page.screenshot(path=str(ROOT/'tests/desktop-review.png'));context.close();browser.close()
 # Check real installed unpacked extension; Chrome extension runs in Chromium headless new.
 prof=tempfile.mkdtemp();ext=str(ROOT/'extension')
 cx=p.chromium.launch_persistent_context(prof,executable_path=__import__('os').getenv('CHROME','/usr/bin/chromium'),headless=True,ignore_default_args=['--disable-extensions'],args=['--no-sandbox','--disable-extensions-except='+ext,'--load-extension='+ext])
 worker=cx.service_workers[0] if cx.service_workers else cx.wait_for_event('serviceworker',timeout=15000);eid=worker.url.split('/')[2]
 sp=cx.new_page();sp.goto('chrome-extension://'+eid+'/sidepanel.html');sp.wait_for_selector('h1');assert sp.locator('h1').inner_text()=='Filing assistant'
 sp.get_by_role('button',name='Open case').click();sp.locator('#casefile').set_input_files(str(fn));sp.locator('#password').fill('Demo-password-2026');sp.get_by_role('button',name='Decrypt & open').click();sp.get_by_text('Encrypted case opened').wait_for();assert sp.locator('[data-copy="Morgan"]').count()>=1
 ok('Installed Chromium Manifest V3 extension opens and imports the encrypted case')
 sp.get_by_text('Practice form',exact=True).click()
 sp.locator('[data-action=scan]').click()
 sp.locator('[data-action=fill]').click()
 assert sp.locator('[data-sim=old-0]').input_value()=='Morgan'
 sp.locator('[data-action=change]').click()
 sp.locator('[data-action=unknown]').click()
 sp.locator('[data-action=fill]').click()
 assert sp.locator('[data-sim=new-question]').input_value()==''
 assert sp.locator('[data-sim=changed-0]').input_value()=='Morgan'
 ok('Portal Copilot approval, changed labels, unknown question')
 sp.on('dialog',lambda d:d.accept())
 sp.locator('[data-action=clear]').click()
 assert not sp.locator('[data-copy=Morgan]').count()
 ok('Session cleared in extension')
 sp.screenshot(path=str(ROOT/'tests/extension-review.png'));cx.close()
 # Data integrity and matching guards
 print('TOTAL',len(results),'passed')
(ROOT/'tests/test-results.json').write_text(json.dumps({'passed':results,'note':'Synthetic data; simulator and local app tested. Not live IRCC automation, Chrome Store review, or security audit.'},indent=2))
