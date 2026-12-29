"""Isolated dev packages. Do not overwrite the public release."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import base64, hashlib, json, sys
ROOT=Path(__file__).resolve().parents[1]
out=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else ROOT/'candidate-output'
out.mkdir(parents=True,exist_ok=True)
w=ROOT/'web'; e=ROOT/'extension'
base='https://jainishkumar.github.io/ImmiRelay/preview/v0.15.0/'
config=({"office":base+"ImmiRelay.html","intake":base+"intake.html"} if "--mock-hosted" in sys.argv else {})
def standalone(client=False,source=None,hosted=False):
    h=(w/'index.html').read_text().replace('<link rel="stylesheet" href="style.css">','<style>'+(w/'style.css').read_text()+'</style>')
    order=['logos','schema','core','relay']+(['checklist-pdf','client'] if client else ['keys','workspace'])+['app']
    scripts=[(w/(n+'.js')).read_text() for n in order]
    if hosted:h=h.replace('<title>','<meta name="robots" content="noindex,nofollow"><title>')
    if not client:h=h.replace('<title>','<meta name="referrer" content="no-referrer"><title>')
    if client:
        h=h.replace('<title>','<meta name="referrer" content="no-referrer"><meta name="ir-invite" content="IR_OFFLINE_PACKET"><title>')
    else:
        scripts.insert(0,'globalThis.IMMIRELAY_HOSTED='+json.dumps(config,separators=(',',':'))+';globalThis.CLIENT_SOURCE="'+base64.b64encode(source).decode()+'";')
    assert all('</script' not in js.lower() for js in scripts)
    hashes=["'sha256-"+base64.b64encode(hashlib.sha256(js.encode()).digest()).decode()+"'" for js in scripts]
    h=h[:h.index('<script src=')]+''.join('<script>'+js+'</script>' for js in scripts)+'</body></html>'
    h=h.replace("style-src 'self' 'unsafe-inline' file:; img-src 'self' data: file:;", "style-src 'unsafe-inline'; img-src data:; frame-src 'none'; worker-src 'none';")
    h=h.replace("default-src 'self' file:; script-src 'self' file:;", "default-src 'none'; script-src "+' '.join(hashes)+';')
    return h.encode()
client=standalone(client=True)
(out/'intake-v0.15.0-dev.html').write_bytes(client)
(out/'ImmiRelay-v0.15.0-dev.html').write_bytes(standalone(source=client))
(out/'hosted').mkdir(exist_ok=True)
(out/'hosted'/'intake.html').write_bytes(standalone(client=True,hosted=True))
(out/'hosted'/'ImmiRelay.html').write_bytes(standalone(source=client,hosted=True))
files=['background.js','core.js','manifest.json','schema.js','sidepanel.html','style.css','portal-step.js','agent.js','agent-run.js','pr-setup.js','journey.js','journey.css','pr-rules.js']+[f'copilot-{n}.png' for n in (16,24,32,48,128)]
manifest=json.loads((e/'manifest.json').read_text())
assert manifest['version']=='0.15.0'
assert set(manifest['permissions'])=={'scripting','activeTab','sidePanel'}
assert not set(manifest).intersection({'host_permissions','optional_host_permissions','externally_connectable'})
with ZipFile(out/'Portal-Copilot-v0.15.0-dev.zip','w',compression=ZIP_DEFLATED) as z:
    for name in files:
        z.writestr('Portal-Copilot/'+name,(e/name).read_bytes())
    z.writestr('DEVELOPMENT-PREVIEW.txt','Development candidate. Not a public release. PNP live flow was previously completed; this candidate requires live regression. Other pathways have structured intake and offline practice only; live entry is not verified or enabled. Independent security assessment is pending. Disable older unpacked Portal Copilot versions. Extract this ZIP and select the Portal-Copilot folder containing manifest.json in Chrome Load unpacked. Version 0.15.0. The v0.15.0 and earlier v0.12.4 case files are compatible. Never submit a test draft. No client data is included.')
with ZipFile(out/'Portal-Copilot-v0.15.0-dev.zip') as z:
    assert not z.testzip()
print('PASS candidate archive and both self-contained CSP-hashed intake pages generated')
