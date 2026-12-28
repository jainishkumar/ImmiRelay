from pathlib import Path
from website.render import public_view, write_pages, embedded_art
import json,sys
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED
import hashlib,base64
import io,re
from qa.build import practice_html
from practice.build import build as build_practice
release=json.loads(Path('release/current.json').read_text())
version=release['version']
intake=release['intake']
if not all(re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+',n) for n in (version,intake)):
 raise SystemExit('Invalid release version')
w=Path('web')
# The web, offline and extension views share the same two outlined wordmarks.
def data_asset(name):
 return 'data:image/svg+xml;base64,'+base64.b64encode(embedded_art(name)).decode()
for name, dest in [('ImmiRelay-Reverse','ImmiRelay-Reverse'),('Portal-Copilot-Icon','portal-copilot'),('ImmiRelay-Icon','favicon'),('ImmiRelay-Icon','favicon-08'),('ImmiRelay-Primary','ImmiRelay-Primary'),('Portal-Copilot','Portal-Copilot')]:
 Path('docs',dest+'.svg').write_bytes(Path('brand',name+'.svg').read_bytes())
(w/'logos.js').write_text("const BRAND="+__import__('json').dumps({k:data_asset(k) for k in ['ImmiRelay-Primary','Portal-Copilot']})+";")

def standalone(client=False,source=None):
 h=(w/'index.html').read_text().replace('<link rel="stylesheet" href="style.css">','<style>'+(w/'style.css').read_text()+'</style>')
 order=['logos','schema','core','relay']+(['checklist-pdf','client'] if client else ['keys','workspace'])+['app']
 scripts=[(w/(n+'.js')).read_text() for n in order]
 if client:
  h=h.replace('<title>','<meta name="referrer" content="no-referrer"><meta name="ir-invite" content="IR_OFFLINE_PACKET"><title>')
 else:
  scripts.insert(-1,build_practice(embedded=True))
  scripts.insert(0,'globalThis.CLIENT_SOURCE="'+base64.b64encode(source).decode()+'";')
 hashes=["'sha256-"+base64.b64encode(hashlib.sha256(js.encode()).digest()).decode()+"'" for js in scripts]
 assert all('</script' not in js.lower() for js in scripts)
 h=h[:h.index('<script src=')]+''.join('<script>'+js+'</script>' for js in scripts)+'</body></html>'
 h=h.replace("style-src 'self' 'unsafe-inline' file:; img-src 'self' data: file:;", "style-src 'unsafe-inline'; img-src data:; frame-src 'none'; worker-src 'none';")
 h=h.replace("default-src 'self' file:; script-src 'self' file:;", "default-src 'none'; script-src "+' '.join(hashes)+';')
 return h.encode()

for template in [w/'index.html',Path('qa/layout.html'),Path('release/START-HERE.html')]:
 if data_asset('ImmiRelay-Icon') not in template.read_text():
  raise SystemExit('Tab icon mismatch in '+str(template))
client_html=standalone(client=True)
client_name='intake-v'+intake+'.html'
assert client_name in (w/'workspace.js').read_text()
Path('docs',client_name).write_bytes(client_html)
intake_html=standalone(source=client_html)
with ZipFile('docs/ImmiRelay.zip','w') as z:
 z.writestr(ZipInfo('ImmiRelay.html'),intake_html,compress_type=ZIP_DEFLATED)
 z.writestr(ZipInfo('START-HERE.txt'),Path('docs/START-HERE.txt').read_bytes(),compress_type=ZIP_DEFLATED)
for name in ['logos.js','schema.js','core.js','app.js','style.css']:
 data=(w/name).read_bytes()
 if name=='app.js':
  marker=f'v{intake}<br>'.encode()
  if data.count(marker)!=1:raise SystemExit("Verify the intake version")
  data=data.replace(marker,f'v{version}<br>'.encode())
  # Keep the published, signed v0.8 intake byte-identical. Only the extension
  # receives an in-memory, one-way bridge and the shared session-reset hook.
  for before,after in [
      ('  function resetView() {', '  let desk, journey;\n  function resetView() {\n    journey?.wipe();\n    desk?.wipe();'),
      ('    function expired() {', """    if (panel && typeof setupDesk === 'function') {
      if (typeof setupJourney === 'function') journey=setupJourney({source: () => caseLoaded ? c : null, reset: forget, dl, esc});
      desk = setupDesk({source: () => caseLoaded ? c : null, reset: forget, refresh: render, dl, esc});
    }
    function expired() {""")]:
    if data.count(before.encode())!=1:raise SystemExit('Review the extension session bridge')
    data=data.replace(before.encode(),after.encode())
 Path('extension',name).write_bytes(data)

# Both entry modes use the same audited table headings and column aliases.
row_source=Path('extension/rows.js').read_text()
rules=row_source.split('const configs=',1)[1].split(';',1)[0]
assert 'IMM 5669' in rules and 'IMM 5406' in rules and 'IMM 5562' in rules
Path('extension/pr-rules.js').write_text('// Generated from rows.js by build.py.\nconst PR_ROW_RULES='+rules+';\n')
# Only these files ship. Never include development profiles or workspace files.
sources = ["app.js","background.js","copilot.js","core.js","logos.js","manifest.json",
           "schema.js","sidepanel.html","style.css","target.js","rows.js","drafts.js","assistant.js","entry.js","desk.js","desk.css","portal-step.js","agent.js","agent-run.js","pr-setup.js","journey.js","journey.css","pr-rules.js"] + [
           f"copilot-{n}.png" for n in (16,24,32,48,128)]
def sha(data):
 return hashlib.sha256(data).hexdigest()

def archive(content):
 out=io.BytesIO()
 with ZipFile(out,"w") as z:
  for name in sorted(content):
   z.writestr(ZipInfo(name),content[name],compress_type=ZIP_DEFLATED)
 return out.getvalue()

# Installable payload. The public kit and the isolated CI install must contain
# the same extension files. No separate live flag is turned on during packaging.
payload={"Portal-Copilot/"+name:Path("extension",name).read_bytes() for name in sources}
ext=archive(payload)
if len(sys.argv)==3 and sys.argv[1]=='--verification':
 out=Path(sys.argv[2]).resolve()
 if Path.cwd().resolve() in out.parents:raise SystemExit('Use a temporary path outside the project')
 out.write_bytes(ext)
elif len(sys.argv)>1:
 raise SystemExit('Usage: python build.py [--verification /temporary/path.zip]')

doc=Path('docs')
# Only public, tracked brand assets belong in the logo download.
logos=['ImmiRelay-Primary','ImmiRelay-Reverse','ImmiRelay-Icon','ImmiRelay-Symbol',
       'ImmiRelay-Black','ImmiRelay-White','Portal-Copilot','Portal-Copilot-Reverse','Portal-Copilot-Icon']
(doc/'ImmiRelay-Logos.zip').write_bytes(archive({n+'.svg':Path('brand',n+'.svg').read_bytes() for n in logos}))
guide=(doc/'Portal-Copilot-Field-Guide.pdf').read_bytes()
tag=f'Portal-Copilot-v{version}'
guide_name=tag+'-Field-Guide.pdf'
meta=json.loads(payload['Portal-Copilot/manifest.json'])
if version!=meta['version'] or version not in meta['version_name']:
 raise SystemExit("Release version differs from the Chrome manifest")
if sha(guide)!=release['guide_sha256']:
 raise SystemExit("Review the new PDF and update release/current.json")
# A new release may require an isolated test build before its hash is pinned.
if sha(ext)!=release['extension_sha256'] and len(sys.argv)==1:
 raise SystemExit('Review the new extension ZIP before updating release/current.json: '+sha(ext))
kit=dict(payload)
kit.update({
 'ImmiRelay.html':intake_html,
 client_name:client_html,
 'Household-tests.html':practice_html().encode(),
 'START-HERE.html':Path('release/START-HERE.html').read_bytes(),
 'TEST-RESULTS.txt':Path('release/TEST-RESULTS.txt').read_bytes(),
 guide_name:guide,
})
kit['SHA256SUMS.txt']=''.join(sha(kit[n])+'  '+n+'\n' for n in sorted(kit)).encode()
bundle=archive(kit)
# Stable links keep existing bookmarks valid. Versioned files support pinned
# downloads and avoid serving an earlier release from a client cache.
for name in ['Portal-Copilot.zip',tag+'.zip']:
 (doc/name).write_bytes(bundle)
(doc/guide_name).write_bytes(guide)
# Apply the public navigation only after the offline archives are sealed.
# Updating the website must not change a versioned RCIC kit or its PDF.
write_pages()
(doc/'ImmiRelay.html').write_bytes(public_view('ImmiRelay',kit['ImmiRelay.html']))
(doc/'household-tests.html').write_bytes(public_view('household-tests',kit['Household-tests.html']))
paths=[client_name,'ImmiRelay.zip','ImmiRelay.html','ImmiRelay-Logos.zip','Portal-Copilot.zip','Portal-Copilot-Field-Guide.pdf',tag+'.zip',guide_name]
(doc/'SHA256SUMS.txt').write_text(''.join(sha((doc/name).read_bytes())+'  '+name+'\n' for name in paths))
