from pathlib import Path
import base64,hashlib
root=Path(__file__).resolve().parents[1]

def practice_html():
    script=';\n'.join((root/name).read_text() for name in ['web/logos.js','web/schema.js','web/core.js','qa/cases.js','qa/check.js','qa/lab.js'])
    assert '</script' not in script.lower()
    digest="'sha256-"+base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()+"'"
    page=(root/'qa/layout.html').read_text().replace('SCRIPT_HASH',digest).replace('SCRIPT_CONTENT',script)
    return page

if __name__=='__main__':
    import sys
    sys.path.insert(0,str(root))
    from website.render import public_view
    (root/'docs/household-tests.html').write_bytes(public_view('household-tests',practice_html().encode()))
