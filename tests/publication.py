"""Check files that RCICs actually get, without fetching any client records."""
from pathlib import Path
from zipfile import ZipFile
import re, json, sys, hashlib, io
from html.parser import HTMLParser
from urllib.parse import urlsplit
import fitz

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from website.render import public_view, marketing, META, LIVE_PAGES, SITE
doc=root/'docs'
for name in LIVE_PAGES:
    assert (doc/(name+'.html')).read_text()==marketing(name),name
    assert SITE['preview_version'] in (doc/(name+'.html')).read_text(),('preview version',name)
assert SITE['archive_version']==json.loads((root/'release/current.json').read_text())['version']
assert b'<rect' not in (root/'brand/ImmiRelay-Primary.svg').read_bytes()

release=json.loads((root/'release/current.json').read_text())
ver=release['version']
intake=release['intake']
name=f'Portal-Copilot-v{ver}'
zipname=name+'.zip'
pdfname=name+'-Field-Guide.pdf'

def hashed(data):
    return hashlib.sha256(data).hexdigest()
def check_sums(text,read,expected):
    entries=[s.split('  ',1) for s in text.splitlines()]
    assert len(entries)==len(expected) and {n for h,n in entries}==expected
    for h,n in entries:
        assert h==hashed(read(n)),n

kit=(doc/zipname).read_bytes()
guide=(doc/pdfname).read_bytes()
assert kit==(doc/'Portal-Copilot.zip').read_bytes()
assert guide==(doc/'Portal-Copilot-Field-Guide.pdf').read_bytes()
assert hashed(guide)==release['guide_sha256']
with fitz.open(stream=guide,filetype='pdf') as pdf:
    assert len(pdf)>=4 and all(ver in p.get_text() for p in pdf)
    assert sum(len(list(p.widgets())) for p in pdf)>=16
    body=' '.join(p.get_text() for p in pdf)
    assert 'public website offers a read-only extension' not in body
    assert all(token in body for token in ['0008','5669','5406','5562',intake,zipname])
check_sums((doc/'SHA256SUMS.txt').read_text(),lambda n:(doc/n).read_bytes(),
           {zipname,pdfname,f'intake-v{intake}.html','ImmiRelay-Logos.zip','Portal-Copilot.zip','Portal-Copilot-Field-Guide.pdf','ImmiRelay.html','ImmiRelay.zip'})
with ZipFile(doc/'ImmiRelay-Logos.zip') as logos:
    assert len(logos.namelist())==9
    for member in logos.namelist():
        assert member.endswith('.svg') and '/' not in member
        assert logos.read(member)==(root/'brand'/member).read_bytes()
with ZipFile(io.BytesIO(kit)) as z:
    assert not z.testzip()
    paths=z.namelist()
    assert len(paths)==len(set(paths))
    resources={f'intake-v{intake}.html':doc/f'intake-v{intake}.html','START-HERE.html':root/'release/START-HERE.html','ImmiRelay.html':doc/'ImmiRelay.html',
               'Household-tests.html':doc/'household-tests.html','TEST-RESULTS.txt':root/'release/TEST-RESULTS.txt',
               pdfname:doc/pdfname}
    approved_ext={'Portal-Copilot/'+n for n in ('manifest.json','agent.js','agent-run.js','portal-step.js','journey.js','journey.css','pr-rules.js','drafts.js','assistant.js','entry.js','desk.js','desk.css','sidepanel.html','app.js','background.js','copilot.js','core.js','logos.js','schema.js','rows.js','target.js','style.css','copilot-16.png','copilot-24.png','copilot-32.png','copilot-48.png','copilot-128.png')}
    assert set(paths)==set(resources)|approved_ext|{'SHA256SUMS.txt'}
    check_sums(z.read('SHA256SUMS.txt').decode(),z.read,set(paths)-{'SHA256SUMS.txt'})
    for n,p in resources.items():
        data=z.read(n)
        if n=='Household-tests.html':
            # The standalone signed-off exercise remains unchanged in the archive.
            # The hosted exercise has a newer common site shell, but its executable
            # fixture logic must still exactly match the archived exercise.
            assert re.findall(rb'<script[^>]*>[\s\S]*?</script>',data)==re.findall(rb'<script[^>]*>[\s\S]*?</script>',p.read_bytes()),n
            assert p.read_text()==marketing('household-tests'),n
            continue
        if n=='ImmiRelay.html':
            data=public_view(p.stem,data)
        assert data==p.read_bytes(),n
    from base64 import b64encode
    expected_icon=b64encode((root/'brand/ImmiRelay-Icon.svg').read_bytes())
    for screen in ['ImmiRelay.html','Household-tests.html','START-HERE.html',f'intake-v{intake}.html']:
        assert expected_icon in z.read(screen).split(b'</head>',1)[0],screen
    assert (doc/'favicon-08.svg').read_bytes()==(root/'brand/ImmiRelay-Icon.svg').read_bytes()
    for key in META: assert 'href="favicon-08.svg"' in (doc/(key+'.html')).read_text()
    intake_html=z.read('ImmiRelay.html')
    for n in approved_ext:assert z.read(n)==(root/'extension'/Path(n).name).read_bytes(),n
    manifest=json.loads(z.read('Portal-Copilot/manifest.json'))
    assert manifest['version']==ver and ver in manifest['action']['default_title']
    assert ver in z.read('Portal-Copilot/app.js').decode()
    assert 'v'+intake+'<br>' in z.read('ImmiRelay.html').decode()
    js=z.read('Portal-Copilot/copilot.js').decode()
    assert ver in js and 'const DRAFT_VERIFICATION = true;' in js
    assert ver in z.read('START-HERE.html').decode() and pdfname in z.read('START-HERE.html').decode()
    assert release['extension_sha256'] in z.read('TEST-RESULTS.txt').decode()
    for ref in re.findall(r'href="([^"]+)"',z.read('START-HERE.html').decode()):
        if not ref.startswith(('https://','#','data:image/svg+xml;base64,')): assert ref in paths,ref
with ZipFile(doc/'ImmiRelay.zip') as z:
    assert set(z.namelist())=={'ImmiRelay.html','START-HERE.txt'}
    assert z.read('ImmiRelay.html')==intake_html
    assert z.read('START-HERE.txt')==(doc/'START-HERE.txt').read_bytes()
class LocalLinks(HTMLParser):
    def handle_starttag(self,tag,attrs):
        for k,v in attrs:
            if k not in ('href','src','poster') or not v:continue
            u=urlsplit(v)
            if not u.scheme and not u.netloc and u.path:
                assert (doc/u.path).exists(),(file,u.path)

for file in ['README.md','ENTRY-CHECK.md','SECURITY.md','docs/START-HERE.txt',
             'qa/layout.html','release/TEST-RESULTS.txt']+[f'docs/{p}.html' for p in LIVE_PAGES]:
    s=(root/file).read_text()
    assert (SITE['preview_version'] if file in {f'docs/{p}.html' for p in LIVE_PAGES} else ver) in s,('missing version',file)
    if file in ['README.md','ENTRY-CHECK.md','docs/help.html']:
        assert zipname in s and pdfname in s,('download links',file)
    if file in ['docs/index.html','docs/install.html','docs/privacy.html','docs/case-review.html']:
        LocalLinks().feed(s)
    for stale in ['public ZIP cannot initiate','public download on the main site remains read-only',
                  'website still offers the public read-only','The public ZIP reports recognized fields']:
        assert stale.lower() not in s.lower(),(file,stale)
    for v in re.findall(r'Portal-Copilot-v(\d+\.\d+\.\d+)',s):
        allowed={ver,SITE['preview_version']} if file=='README.md' or file in {f'docs/{p}.html' for p in LIVE_PAGES} else {ver}
        assert v in allowed,(file,v,allowed)
for page in LIVE_PAGES:
    file=f'docs/{page}.html'
    LocalLinks().feed((root/file).read_text())
preview=doc/'preview'/('v'+SITE['preview_version'])
check_sums((preview/'SHA256SUMS.txt').read_text(),lambda n:(preview/n).read_bytes(),
           {f"Portal-Copilot-v{SITE['preview_version']}-dev.zip",'ImmiRelay.html','intake.html'})
assert (root/'CHANGELOG.md').read_text().split('## ')[1].startswith(ver+' ')
print('PASS public kit',ver,'and intake',intake,'versions, links, guide, 27 extension payloads, hashes and stable aliases')
