from pathlib import Path
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
import os
from playwright.sync_api import sync_playwright

@contextmanager
def static_site():
 # Exercise same-origin download attributes over HTTP, just like GitHub Pages.
 # File URLs have browser-dependent origin handling. Serve only the public docs.
 handler = partial(SimpleHTTPRequestHandler, directory=str(Path('docs').resolve()))
 with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
  thread = Thread(target=server.serve_forever, daemon=True)
  thread.start()
  try:
   yield f'http://127.0.0.1:{server.server_port}/'
  finally:
   server.shutdown()
   thread.join()

with static_site() as site, sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
 page=b.new_page();page.set_default_timeout(3000)
 base='https://jainishkumar.github.io/ImmiRelay/'
 version=__import__('json').loads(Path('release/current.json').read_text())['version']
 kit=f'Portal-Copilot-v{version}.zip'
 guide=f'Portal-Copilot-v{version}-Field-Guide.pdf'
 errors=[]
 def route(r):
  u=r.request.url
  if u in [base+f'media/Schedule-A-{i:02d}.jpg' for i in range(1,8)] or u in [base,base+'media/agent-start.png',base+'media/extensions.png',base+'media/field-review.png',base+'media/side-panel.png',base+'media/intake-controls.png',base+'install.html',base+'privacy.html',base+'case-review.html',base+kit,base+guide,base+'media/demo.jpg',base+'media/setup.jpg',base+'media/demo.mp4',base+'media/setup.mp4',base+'portal-copilot.svg',base+'favicon.svg',base+'favicon-08.svg',base+'Portal-Copilot.svg',base+'ImmiRelay-Primary.svg',base+'github-preview.png',base+'ImmiRelay-Reverse.svg',base+'ImmiRelay.html',base+'ImmiRelay.zip']:
   return r.fulfill(path=str(Path('docs')/(u[len(base):] or 'index.html')))
  errors.append(u);r.abort()
 page.route('**/*',route)
 page.on('pageerror',lambda e:errors.append(str(e)))
 for path in ['', 'install.html','case-review.html','privacy.html']:
  page.goto(base+path)
  for width in [375,1360]:
   page.set_viewport_size({'width':width,'height':850})
   assert page.evaluate('document.documentElement.scrollWidth')<=width,(path,width)
  if path in ['', 'install.html']:
   direct=b.new_page(accept_downloads=True)
   direct.set_default_timeout(10000)
   assert direct.goto(site+path).ok
   for name in [kit,guide]:
    anchor='a[download][href="'+name+'"]'
    assert page.locator(anchor).count()>0
    with direct.expect_download() as get:
     direct.locator(anchor).first.click()
    assert get.value.path().read_bytes()==Path('docs',name).read_bytes()
    assert name==get.value.suggested_filename
   direct.close()
   print('PASS ZIP + guide downloads, mobile and desktop layouts',path or 'homepage')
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
import sys
sys.path.insert(0,str(Path.cwd()))
from website.render import embedded_art
for name in ['ImmiRelay-Primary','Portal-Copilot']:
 asset=Path('brand',name+'.svg').read_bytes()
 assert Path('docs',name+'.svg').read_bytes()==asset
 assert b64encode(asset) in Path('docs/ImmiRelay.html').read_bytes()
 assert b64encode(embedded_art(name)) in ZipFile('docs/Portal-Copilot.zip').read('Portal-Copilot/logos.js')
for page in ['docs/index.html','README.md','docs/ImmiRelay.html','docs/START-HERE.txt']:
 assert 'Non-Express Entry PR Portal' in Path(page).read_text()
assert 'href="install.html"' in Path('docs/index.html').read_text()
assert 'manifest.json' in Path('docs/install.html').read_text()
assert Path('docs/media/extensions.png').stat().st_size>4000

assert 'Non-Express Entry PNP' in Path('extension/manifest.json').read_text()

# Website navigation is shared by the six public pages. Check the rendered
# geometry and the actual controls so a stale or merely decorative link fails.
with static_site() as site, sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
 tab=b.new_page()
 tab.set_default_timeout(4500)
 exceptions=[]
 shapes={}
 tab.on('pageerror',lambda e:exceptions.append(str(e)))
 for path in ['','install.html','case-review.html','privacy.html','household-tests.html','ImmiRelay.html']:
  assert tab.goto(site+path).ok
  assert tab.locator('.ir-header .ir-get[download]').get_attribute('href')==kit
  assert tab.locator('.ir-footer a[download][href="'+guide+'"]').count()==1
  for w in [1440,1024,768,390,320]:
   tab.set_viewport_size({'width':w,'height':850})
   assert tab.evaluate('document.documentElement.scrollWidth')<=w,(path,w)
   current=tab.evaluate("""() => ['.ir-header','.ir-header .ir-wordmark img','.ir-header .ir-get'].map(s=>{
       const el=document.querySelector(s), r=el.getBoundingClientRect();
       return [r.x,r.y,r.width,r.height].map(Math.round)})""")
   assert current==shapes.setdefault(w,current),(path,w,current,shapes[w])
  tab.locator('.ir-mobile summary').click()
  assert tab.locator('.ir-mobile nav').is_visible()
  assert tab.locator('.ir-mobile nav a[href="install.html"]').is_visible()
  tab.locator('.ir-mobile summary').click()
  if not path:
   for ref,label in [('form8','Generic application'),('form69','Schedule A'),('form06','Additional family'),('form62','Travel history')]:
    tab.locator('label[for="'+ref+'"]').click()
    assert tab.locator('.form-select section:visible h2').inner_text()==label
  if path=='case-review.html':
   for n in range(1,8):
    tab.locator(f'label[for="page-{n}"]').click()
    assert tab.locator('figure:visible img').get_attribute('src')==f'media/Schedule-A-{n:02}.jpg'
  if path=='install.html':
   for link in tab.locator('.toc nav a').all():
    dest=link.get_attribute('href')
    target=tab.locator(dest)
    assert target.count()==1
   tab.locator('.toc nav a[href="#forms"]').click()
   assert tab.locator('#forms:target .forms h3').count()==4
 assert not exceptions,exceptions
 b.close()
 print('PASS six matching public headers, five viewport sizes, mobile menus, four form selectors, guide links and seven case pages.')
