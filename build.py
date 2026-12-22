from pathlib import Path
import hashlib,base64
w=Path('web')
# The web, offline and extension views share the same two outlined wordmarks.
def data_asset(name):
 return 'data:image/svg+xml;base64,'+base64.b64encode(Path('brand',name+'.svg').read_bytes()).decode()
for name, dest in [('ImmiRelay-Reverse','ImmiRelay-Reverse'),('Portal-Copilot-Icon','portal-copilot'),('ImmiRelay-Icon','favicon'),('ImmiRelay-Primary','ImmiRelay-Primary'),('Portal-Copilot','Portal-Copilot')]:
 Path('docs',dest+'.svg').write_bytes(Path('brand',name+'.svg').read_bytes())
(w/'logos.js').write_text("const BRAND="+__import__('json').dumps({k:data_asset(k) for k in ['ImmiRelay-Primary','Portal-Copilot']})+";")

h=(w/'index.html').read_text().replace('<link rel="stylesheet" href="style.css">','<style>'+(w/'style.css').read_text()+'</style>')
hashes=[]
for n in ['logos','schema','core','app']:
 js=(w/(n+'.js')).read_text()
 hashes.append("'sha256-"+base64.b64encode(hashlib.sha256(js.encode()).digest()).decode()+"'")
 h=h.replace('<script src="'+n+'.js"></script>','<script>'+js+'</script>')
h=h.replace("default-src 'self' file:; script-src 'self' file:;", "default-src 'none'; script-src "+' '.join(hashes)+';')
Path('docs/ImmiRelay.html').write_text(h)
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED
with ZipFile('docs/ImmiRelay.zip','w') as z:
 for f in ['ImmiRelay.html','START-HERE.txt']:
  z.writestr(ZipInfo(f),Path('docs',f).read_bytes(),compress_type=ZIP_DEFLATED)
for name in ['logos.js','schema.js','core.js','app.js','style.css']:
 Path('extension',name).write_bytes((w/name).read_bytes())

with ZipFile('docs/Portal-Copilot.zip','w') as z:
 for file in sorted(Path('extension').iterdir()):
  if file.is_file() and file.suffix in {'.html','.css','.js','.json','.png'}:
   z.writestr(ZipInfo('Portal-Copilot/'+file.name),file.read_bytes(),compress_type=ZIP_DEFLATED)
