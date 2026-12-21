from playwright.sync_api import sync_playwright
from pathlib import Path
import os
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
 page=b.new_page();page.set_default_timeout(2400)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.on('request',lambda req:errors.append(req.url) if req.url.startswith('http') else None)
 page.goto((Path(__file__).resolve().parent/'docs/ImmiRelay.html').as_uri())
 for prog in page.locator('#program option').evaluate_all('els=>els.map(e=>e.value)'):
  page.locator('#program').select_option(prog)
  page.locator('#marital').select_option('Married')
  page.locator('#count').fill('2')
  page.locator('[data-action=applysetup]').click()
  assert page.locator('[data-action^="person|"]').count()==4
  page.locator('[data-action^="person|"]').last.click()
  for n in ['program','documents','review','guide','practice','setup']:
   page.locator('[data-action='+n+']').click()
   assert page.locator('.navbtn.active').get_attribute('data-action')==n
  assert not errors,errors
  print('PASS',prog,flush=True)
 b.close()
