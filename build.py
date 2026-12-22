from pathlib import Path
import json,sys
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED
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
h=h.replace("style-src 'self' 'unsafe-inline' file:; img-src 'self' data: file:;", "style-src 'unsafe-inline'; img-src data:; frame-src 'none'; worker-src 'none';")
h=h.replace("default-src 'self' file:; script-src 'self' file:;", "default-src 'none'; script-src "+' '.join(hashes)+';')
Path('docs/ImmiRelay.html').write_text(h)
with ZipFile('docs/ImmiRelay.zip','w') as z:
 for f in ['ImmiRelay.html','START-HERE.txt']:
  z.writestr(ZipInfo(f),Path('docs',f).read_bytes(),compress_type=ZIP_DEFLATED)
for name in ['logos.js','schema.js','core.js','app.js','style.css']:
 Path('extension',name).write_bytes((w/name).read_bytes())

# Only these files ship. Never include development profiles or workspace files.
sources = ["app.js","background.js","copilot.js","core.js","logos.js","manifest.json",
           "schema.js","sidepanel.html","style.css","target.js","rows.js"] + [
           f"copilot-{n}.png" for n in (16,24,32,48,128)]
def package(filename, verification=False):
 with ZipFile(filename,"w") as z:
  for name in sorted(sources):
   data = Path("extension",name).read_bytes()
   if verification and name=="manifest.json":
    m=json.loads(data)
    m["version"]="0.6.0"
    m["version_name"]="0.6.0 supervised entry"
    m["name"]="ImmiRelay | Portal Copilot · Entry check"
    m["description"]="Developed by Flownex. Review and fill selected blank Non-Express Entry PNP profile fields and numbered rows in test drafts."
    m["action"]["default_title"]="Portal Copilot | Entry check 0.6.0"
    data=json.dumps(m,indent=2).encode()
   if verification and name=="app.js":
    data=data.replace(b"v0.5.0<br>", b"v0.6.0<br>")
   if verification and name=="copilot.js":
    if data.count(b"const DRAFT_VERIFICATION = false;")!=1:
     raise ValueError("Expected a single verification switch")
    data=data.replace(b"const DRAFT_VERIFICATION = false;",b"const DRAFT_VERIFICATION = true;")
    data=data.replace(b'Verification build',b'Verification build 0.6.0')
   z.writestr(ZipInfo("Portal-Copilot/"+name),data,compress_type=ZIP_DEFLATED)
package("docs/Portal-Copilot.zip")
if len(sys.argv)==3 and sys.argv[1]=="--verification":
 out=Path(sys.argv[2]).resolve()
 if Path.cwd().resolve() in out.parents:
  raise SystemExit("Use a private directory outside this project for the verification build")
 package(out,True)
paths=['ImmiRelay.zip','Portal-Copilot.zip','ImmiRelay.html']
Path("docs/SHA256SUMS.txt").write_text("".join(hashlib.sha256(Path("docs",p).read_bytes()).hexdigest()+"  "+p+"\n" for p in paths))
