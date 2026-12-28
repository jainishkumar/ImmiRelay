"""Read the deployed static site and compare bytes without executing any download."""
from hashlib import sha256
import json
from pathlib import Path
from time import sleep
from urllib.request import Request, urlopen
from urllib.error import URLError

ROOT = Path(__file__).resolve().parents[1]
BASE = 'https://jainishkumar.github.io/ImmiRelay/'
PUBLIC = ROOT / 'docs'


def targets():
    version = json.loads((ROOT / 'release/current.json').read_text())['version']
    stem = 'Portal-Copilot-v' + version
    return [
        'intake-v' + json.loads((ROOT / 'release/current.json').read_text())['intake'] + '.html',
        'index.html', 'install.html', 'case-review.html', 'privacy.html',
        'household-tests.html', 'ImmiRelay.html', 'ImmiRelay-Primary.svg',
        'Portal-Copilot.svg', 'ImmiRelay-Logos.zip', 'ImmiRelay.zip',
        stem + '.zip', stem + '-Field-Guide.pdf', 'Portal-Copilot.zip',
        'Portal-Copilot-Field-Guide.pdf', 'SHA256SUMS.txt',
        'github-preview.png', 'favicon.svg', 'favicon-08.svg', 'portal-copilot.svg', 'ImmiRelay-Reverse.svg',
        'media/extensions.png', 'media/agent-start.png', 'media/side-panel.png',
        'media/intake-controls.png', 'media/field-review.png',
        'media/ImmiRelay-RCIC-Carousel.pdf', 'media/ImmiRelay-Carousel.zip',
        'media/setup.jpg', 'media/demo.jpg', 'media/installed-test.mp4',
        'media/setup.mp4', 'media/demo.mp4', 'media/ImmiRelay-Videos-and-Logos.zip',
        *[f'media/Schedule-A-{i:02d}.jpg' for i in range(1,8)],
    ]


def verify(name):
    expected = (PUBLIC / name).read_bytes()
    url = BASE if name == 'index.html' else BASE + name
    request = Request(url, headers={'Cache-Control': 'no-cache', 'Accept-Encoding': 'identity'})
    with urlopen(request, timeout=10) as response:
        if response.status != 200 or response.geturl() != url:
            raise ValueError('unexpected response or redirect')
        result = response.read(len(expected) + 1)
    if result != expected:
        raise ValueError('the public copy differs from the checked-out file')
    print('PASS', name, len(result), 'bytes', sha256(result).hexdigest(), flush=True)


def main():
    # A push starts the Pages build independently. Retry only outstanding files.
    pending = targets()
    for attempt in range(12):
        for name in pending.copy():
            try:
                verify(name)
            except (URLError, OSError, ValueError) as problem:
                print('Pending', name, str(problem)[:140], flush=True)
            else:
                pending.remove(name)
        if not pending:
            print('All public pages and release files match the checked-out commit.')
            return
        if attempt != 11:
            sleep(15)
    raise SystemExit('Check Pages deployment and caching for ' + ', '.join(pending))


if __name__ == '__main__':
    main()
