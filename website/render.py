"""Build all public views from the same navigation, design tokens and footer."""
from pathlib import Path
from base64 import b64encode
import json, re

ROOT = Path(__file__).resolve().parents[1]
DIR = ROOT/'website'
DOC = ROOT/'docs'
DATA = json.loads((ROOT/'release/current.json').read_text())
VERSION = DATA['version']
INTAKE = DATA['intake']
KIT = f'Portal-Copilot-v{VERSION}.zip'
GUIDE = f'Portal-Copilot-v{VERSION}-Field-Guide.pdf'
GH = 'https://github.com/jainishkumar/ImmiRelay'
PAGES = [
    ('index', 'Overview', './'),
    ('install', 'Setup guide', 'install.html'),
    ('household-tests', 'Practice', 'household-tests.html'),
    ('case-review', 'Case review', 'case-review.html'),
    ('privacy', 'Privacy', 'privacy.html'),
]
META = {
    'index': ('ImmiRelay | PR Portal, Express Entry and TRV tools for RCICs', 'Send a signed invitation, review an encrypted household return and download Portal Copilot v@VERSION@ with a step-by-step guide.'),
    'install': ('Set up Portal Copilot v@VERSION@ | ImmiRelay', 'Step-by-step instructions for Chrome, encrypted intake, supported form fields and review for a Non-Express Entry PNP file.'),
    'case-review': ('Schedule A case review | ImmiRelay', 'Look for a gap in personal history in a Non-Express Entry PNP case, draft a follow-up question and check the address history.'),
    'privacy': ('Privacy and permissions | ImmiRelay', 'What stays on your device, how Portal Copilot checks a field and how to remove local copies of a file.'),
}
PATHS = {
    'download':'M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
    'arrow':'M4 12h16m-6-6 6 6-6 6',
    'up':'M12 20V4m-6 6 6-6 6 6',
    'document':'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Zm0 0v6h6M8 12h8m-8 4h6',
    'secure':'M12 2C9 4 5 5 3.5 5v6c0 5 3.5 9 8.5 11 5-2 8.5-6 8.5-11V5C19 5 15 4 12 2ZM8.5 12l2.3 2.4 4.9-5.1',
    'check':'m5 12 4 4L19 6',
    'folder':'M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 10h18',
    'window':'M3 5h18v14H3ZM3 9h18m-6 0v10',
    'lock':'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5Zm7 4v3',
    'review':'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Zm-2 4.5 6 6M8 10l2 2 3-3',
    'menu':'M3 6h18M3 12h18M3 18h18',
    'close':'M5 5l14 14M5 19 19 5',
    'book':'M12 6q-5-3-10-1v14q5-2 10 1 5-3 10-1V5q-5-2-10 1Zm0 0v14',
    'person':'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-2a6 5 0 0 1 6-5h4a6 5 0 0 1 6 5v2',
    'list':'M10 5h10M10 12h10M10 19h10M3 5l1 1 2-2M3 12l1 1 2-2M3 19l1 1 2-2',
    'link':'M7 17 18 6M8 6h10v10',
    'info':'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Zm-10-1v5m0-9v.3',
}
def icon(name):
    return f'<svg aria-hidden="true" class="ir-icon" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="{PATHS[name]}"/></svg>'

def expand(text):
    for tag, word in [('KIT',KIT),('GUIDE',GUIDE),('VERSION',VERSION),('INTAKE',INTAKE),('GITHUB',GH)]:
        text=text.replace('@'+tag+'@', word)
    return re.sub(r'@icon:([a-z]+)@',lambda m:icon(m[1]),text)

def embedded_art(name):
    # Preserve the exact packaged logo encoding for the released intake and
    # extension. Their existing navy sidebar uses a white logo plate.
    data=(ROOT/'brand'/(name+'.svg')).read_bytes()
    if name=='ImmiRelay-Primary' and VERSION=='0.7.0':
        data=data.replace(b'><g ', b'><rect width="746" height="148" fill="white"/><g ',1)
    return data

def logo_file(asset, inline):
    if not inline:
        return asset+'.svg'
    return 'data:image/svg+xml;base64,'+b64encode((ROOT/'brand'/(asset+'.svg')).read_bytes()).decode()

def elements(page, inline=False):
    def nav():
        items=[]
        for key,label,url in PAGES:
            active = ' aria-current="page"' if key==page else ''
            items.append(f'<a href="{url}"{active}>{label}</a>')
        return ''.join(items)
    mark=logo_file('ImmiRelay-Primary',inline)
    logo=f'<a class="ir-wordmark" href="./" aria-label="ImmiRelay home"><img alt="ImmiRelay" width="746" height="148" src="{mark}"></a>'
    header=expand(f'''<div class="ir-header" id="top">
<a class="ir-skip" href="#content">Skip to content</a>
<div class="ir-frame ir-row">{logo}
<nav class="ir-links" aria-label="Main">{nav()}</nav>
<a href="@KIT@" download class="ir-get">@icon:download@<span>Download<span class="ir-get-extra"> kit</span></span></a>
<details class="ir-mobile"><summary aria-label="Menu">@icon:menu@@icon:close@</summary>
<nav aria-label="Mobile">{nav()}<a href="ImmiRelay.html">Sample intake</a><a href="./#videos">Videos</a><a href="@GITHUB@">GitHub @icon:link@</a></nav></details>
</div></div>''')
    footer=expand(f'''<footer class="ir-footer"><div class="ir-frame">
<div class="ir-foot-grid"><div>{logo}<p>Developed by <b>Flownex</b><br>Free RCIC tools for PR, Express Entry and TRV.</p></div>
<div><b>Tools</b><a href="@KIT@" download>Portal Copilot v@VERSION@</a><a href="ImmiRelay.zip" download>Local workspace v@INTAKE@</a><a href="ImmiRelay.html">Sample intake</a><a href="household-tests.html">Practice cases</a></div>
<div><b>Learn</b><a href="install.html">Setup guide</a><a href="@GUIDE@" download>PDF checklist</a><a href="case-review.html">Case review</a><a href="./#videos">Videos</a></div>
<div><b>Project</b><a href="privacy.html">Privacy</a><a href="@GITHUB@">GitHub @icon:link@</a><a href="@GITHUB@/blob/main/CHANGELOG.md">Release notes</a><a href="SHA256SUMS.txt">SHA-256 checksums</a></div></div>
<div class="ir-end"><span>Independent of IRCC and the Government of Canada.</span><a href="#top">Back to top @icon:up@</a></div></div></footer>''')
    return header,footer

def css(name):
    return '<style>\n'+(DIR/(name+'.css')).read_text()+'</style>'

def public_view(page, payload):
    """Wrap hosted tools after packaging. Keep the signed-off ZIPs self-contained."""
    head,foot=elements(page,True)
    code=payload.decode()
    assert code.count('rel="icon"')==1 and logo_file('ImmiRelay-Icon',True) in code
    before=head+'<div id="content" class="ir-workspace" tabindex="-1">'
    code=code.replace('</head>',css('shell')+css('tools')+'</head>',1)
    code=code.replace('<body>',f'<body class="ir-tool tool-{page}">'+before,1)
    code=code.replace('</body>','</div>'+foot+'</body>')
    return code.encode()

# The public website is a separate release channel from the signed archived kit.
# Marketing templates contain the page-specific content; masthead/footer and
# CSS are shared across every hosted information page.
SITE = json.loads((DIR/'site-release.json').read_text())
LIVE_PAGES = tuple(SITE['pages'])

def marketing(page):
    from hashlib import sha256
    source = (DIR/'live-pages'/(page+'.html')).read_text()
    header = (DIR/'live-masthead.html').read_text()
    footer = (DIR/'live-footer.html').read_text()
    source = source.replace('@SITE_MASTHEAD@', header).replace('@SITE_FOOTER@', footer)
    source = source.replace('@SITE_SHELL_CSS@', (DIR/'live-shell.css').read_text())
    source = source.replace('@SITE_CONTENT_CSS@', (DIR/'live-content.css').read_text())
    source = source.replace('@SITE_LOGO@', logo_file('ImmiRelay-Primary', page=='household-tests'))
    source = source.replace('@SITE_REVISION@', SITE['revision']).replace('@SITE_PREVIEW@', SITE['preview_version'])
    source = re.sub(r'@ACTIVE:([a-z-]+)@', lambda m: ' aria-current="page"' if m[1]==page else '', source)
    if '@SITE_REDIRECT_HASH@' in source:
        script = re.search(r'<script>(if\(location\.hash[\s\S]*?)</script>', source).group(1)
        digest = b64encode(sha256(script.encode()).digest()).decode()
        source = source.replace('@SITE_REDIRECT_HASH@', digest)
    assert not re.search(r'@SITE_[A-Z_]+@|@ACTIVE:[a-z-]+@', source), page
    return source

def write_pages():
    for page in LIVE_PAGES:
        (DOC/(page+'.html')).write_text(marketing(page))
