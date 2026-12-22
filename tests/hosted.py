from pathlib import Path
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
 page=b.new_page();page.set_default_timeout(3000)
 base='https://jainishkumar.github.io/ImmiRelay/'
 errors=[]
 def route(r):
  u=r.request.url
  if u in [base,base+'media/extensions.png',base+'media/demo.jpg',base+'media/setup.jpg',base+'media/demo.mp4',base+'media/setup.mp4',base+'portal-copilot.svg',base+'favicon.svg',base+'Portal-Copilot.svg',base+'ImmiRelay-Primary.svg',base+'github-preview.png',base+'ImmiRelay-Reverse.svg',base+'ImmiRelay.html',base+'ImmiRelay.zip']:
   return r.fulfill(path=str(Path('docs')/(u[len(base):] or 'index.html')))
  errors.append(u);r.abort()
 page.route('**/*',route)
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(base)
 assert page.locator("#videos video[controls]").count()==2
 for video in page.locator("#videos video").all():
  for key in ["poster","src"]:assert (Path("docs")/video.get_attribute(key)).is_file()
 page.get_by_role("link",name="Try a sample case →").click()
 assert page.locator('[data-key=surname]').input_value()=='Morgan'
 for n in ['intake','documents','program','guide','review','practice']:
  page.locator('[data-action='+n+']').click()
  assert not page.locator('input[type=file],input[type=password],[data-bind]:enabled').count()
 page.locator('[data-action=scan]').click();page.locator('[data-action=fill]').click()
 assert page.locator('[data-sim=old-0]').input_value()=='Morgan'
 assert page.get_by_text("Get offline tool").get_attribute("href")=="ImmiRelay.zip"
 assert not errors,errors
 print('Hosted fixture passed. No unexpected requests or editable case fields.')
from pathlib import Path
from base64 import b64encode
from zipfile import ZipFile
for name in ['ImmiRelay-Primary','Portal-Copilot']:
 asset=Path('brand',name+'.svg').read_bytes()
 assert Path('docs',name+'.svg').read_bytes()==asset
 assert b64encode(asset) in Path('docs/ImmiRelay.html').read_bytes()
 assert b64encode(asset) in ZipFile('docs/Portal-Copilot.zip').read('Portal-Copilot/logos.js')
for page in ['docs/index.html','README.md','docs/ImmiRelay.html','docs/START-HERE.txt','extension/manifest.json']:
 assert 'Non-Express Entry PR Portal' in Path(page).read_text()
assert 'href="install.html"' in Path('docs/index.html').read_text()
assert 'manifest.json' in Path('docs/install.html').read_text()
assert Path('docs/media/extensions.png').stat().st_size>4000
