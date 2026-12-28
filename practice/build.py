"""Build the standalone, file-only practice tool from the public 0.11.0 ZIP."""
import base64, hashlib, json, sys
from pathlib import Path
from zipfile import ZipFile
here=Path(__file__).resolve().parent
root=here.parent
def build(out=None,embedded=False):
    zipfile=root/'docs/Portal-Copilot-v0.11.0.zip'
    assert hashlib.sha256(zipfile.read_bytes()).hexdigest()=='2afc725cb7306c484585da84b04d812b290adcbf0dda2526df97b5c0048e43f9'
    with ZipFile(zipfile) as source:
        def js(name):
            return source.read('Portal-Copilot/'+name+'.js').decode().strip()
        core='\n'.join(js(t) for t in ['schema','core','logos','pr-rules','agent'])
        # Check parity of the relevant functions in the published 0.11.0
        # source and the patch build. No transport or access changes ship to Chrome.
        for name in ('core','schema','portal-step','agent','agent-run','journey','pr-rules'):
            assert js(name)==(root/'extension'/(name+'.js')).read_text().strip(),name
        run=js('agent-run')
        step=js('portal-step')
        assert 'location.assign(action.e.href)' in step and step.count('e.href')==4
        # Replace only the transport. The local page cannot target a browser tab.
        step=step.replace('action.e.href','pathFor(action.e)').replace('route(e.href)','route(pathFor(e))').replace('e.href===here','pathFor(e)===here')
        assert 'e.href' not in step
        remote='https://prson-srpel.apps.cic.gc.ca'
        assert step.count(remote)==run.count(remote)==1
        step=step.replace(remote,'https://practice.invalid')
        run=run.replace(remote,'https://practice.invalid')
        # The local adapter performs no real browser API calls. Script retains
        # the controller's original per-pass limits and field checks.
        checks=js('journey').split('  function findings(){')[1].split('  function corrections(){')[0]
        checks='  function findings(){'+checks
    source=(here/'app.js').read_text()
    lab=source.replace('/* ENGINE */',step+'\n'+run).replace('/* CHECKS */',checks)
    if embedded:
        shared='\n'.join((root/'extension'/(name+'.js')).read_text() for name in ('pr-rules','agent'))
        css=json.dumps((here/'design.css').read_text())
        script='(()=>{\n"use strict";\nconst isEmbedded=true,theme='+css+';\n'+shared+'\n'+lab+'\n})();'
        assert not any(s in script for s in ('</script',remote,'localStorage','sessionStorage','XMLHttpRequest','fetch(','eval(','new Function(','sendBeacon('))
        return script
    bundle='(()=>{\n"use strict";\n'+'const isEmbedded=false,theme="";\n'+core+'\n'+(root/'qa/cases.js').read_text()+'\n'+lab+'\n})();'
    assert not any(s in bundle for s in ('</script',remote,'localStorage','sessionStorage','XMLHttpRequest','fetch(','eval(','new Function(','sendBeacon('))
    css=(here/'design.css').read_text().strip()
    def digest(s):return base64.b64encode(hashlib.sha256(s.encode()).digest()).decode()
    html=(here/'shell.html').read_text().replace('@@CODEHASH@@',digest(bundle)).replace('@@CODE@@',bundle).replace('@@CSS@@',css)
    html=html.replace('@@ICON@@','data:image/svg+xml;base64,'+base64.b64encode((root/'brand/ImmiRelay-Icon.svg').read_bytes()).decode())
    out.write_bytes(html.encode())
    print('Practice build',len(html),hashlib.sha256(out.read_bytes()).hexdigest(),flush=True)
if __name__=='__main__':build(Path(sys.argv[1] if len(sys.argv)>1 else 'ImmiRelay-Four-Form-Practice.html'))
