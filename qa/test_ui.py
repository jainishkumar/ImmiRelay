from playwright.sync_api import sync_playwright
from pathlib import Path
import os
root=Path(__file__).resolve().parents[1]
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
 p=b.new_page(viewport=dict(width=1160,height=900))
 errors=[];calls=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('request',lambda r:calls.append(r.url) if r.url.startswith('http') else None)
 p.set_default_timeout(10000)
 p.goto((root/'docs/household-tests.html').as_uri())
 p.locator('#run').click();p.get_by_text('36 / 36',exact=True).wait_for()
 assert '12 / 12' in p.locator('#stats').inner_text()
 for j in range(4):
  p.locator('#tabs button').nth(j).click()
  assert p.locator('#people option').count()==(4 if j==0 else 2)
  p.locator('#people').select_option(index=1)
  p.locator('#place').click()
  print('PASS',p.locator('#tabs button').nth(j).inner_text().splitlines()[0],p.locator('#details').inner_text())
 p.locator('#cases button').nth(33).click()
 assert 'Travel details required' in p.locator('#verdict').inner_text()
 p.set_viewport_size(dict(width=390,height=768))
 assert p.evaluate('document.body.scrollWidth')<=390
 with p.expect_download() as dl:p.locator('#save').click()
 assert dl.value.suggested_filename=='ImmiRelay-TEST-34.immirelay'
 text=Path(dl.value.path()).read_text()
 assert p.evaluate("""async text=>{const c=await IR.unseal(text,'ImmiRelay-Examples-2026',true);return c.demo&&c.handoff==='answers'&&c.attachments.length===0&&IR.issues(c).items.some(x=>x.message.includes('Travel details required'))}""",text)
 assert not errors and not calls,(errors,calls)
 print('PASS mobile width, error scenario, encrypted demo download, zero remote requests')
 b.close()
