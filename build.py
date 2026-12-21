from pathlib import Path
import hashlib,base64
w=Path('web')
h=(w/'index.html').read_text().replace('<link rel="stylesheet" href="style.css">','<style>'+(w/'style.css').read_text()+'</style>')
hashes=[]
for n in ['schema','core','app']:
 js=(w/(n+'.js')).read_text()
 hashes.append("'sha256-"+base64.b64encode(hashlib.sha256(js.encode()).digest()).decode()+"'")
 h=h.replace('<script src="'+n+'.js"></script>','<script>'+js+'</script>')
h=h.replace("default-src 'self' file:; script-src 'self' file:;", "default-src 'none'; script-src "+' '.join(hashes)+';')
Path('docs/ImmiRelay.html').write_text(h)
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED
with ZipFile('docs/ImmiRelay.zip','w') as z:
 for f in ['ImmiRelay.html','START-HERE.txt']:
  z.writestr(ZipInfo(f),Path('docs',f).read_bytes(),compress_type=ZIP_DEFLATED)
for name in ['schema.js','core.js','app.js','style.css']:
 Path('extension',name).write_bytes((w/name).read_bytes())

with ZipFile('docs/Portal-Copilot.zip','w') as z:
 for file in sorted(Path('extension').iterdir()):
  if file.is_file() and file.suffix in {'.html','.css','.js','.json','.png'}:
   z.writestr(ZipInfo('Portal-Copilot/'+file.name),file.read_bytes(),compress_type=ZIP_DEFLATED)
