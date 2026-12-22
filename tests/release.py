"""Exercise the exact downloadable packages, using only a fabricated record."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
import os,sys
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from website.render import public_view

def verify_file(bundle, path, data):
    local=root/('extension' if bundle=='Portal-Copilot' else 'docs')/Path(path).name
    if bundle=='ImmiRelay' and path=='ImmiRelay.html':
        # The online view wraps the exact offline body in site navigation.
        # Check all bytes, including the added header, styles and footer.
        data=public_view('ImmiRelay',data)
    assert data==local.read_bytes(), (bundle,path)

with TemporaryDirectory() as work, sync_playwright() as playwright:
    folder=Path(work)
    for name in ['ImmiRelay','Portal-Copilot']:
        with ZipFile(root/'docs'/f'{name}.zip') as z:
            assert z.testzip() is None
            for path in z.namelist():
                if name=='Portal-Copilot' and not path.startswith('Portal-Copilot/'):
                    continue  # Kit extras are checked byte-for-byte by publication.py.
                verify_file(name,path,z.read(path))
            z.extractall(folder)
    ext=str(folder/'Portal-Copilot')
    cx=playwright.chromium.launch_persistent_context(
        str(folder/'profile'),executable_path=os.environ['CHROME'],headless=True,
        ignore_default_args=['--disable-extensions'],
        args=['--disable-extensions-except='+ext,'--load-extension='+ext],
        viewport={'width':1280,'height':820},accept_downloads=True,
        record_video_dir=str(folder/'recording'),record_video_size={'width':1280,'height':820})
    worker=cx.service_workers[0] if cx.service_workers else cx.wait_for_event('serviceworker',timeout=15000)
    assert worker.url.startswith('chrome-extension://')
    page=cx.new_page()
    page.set_default_timeout(5500)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:errors.append('Unexpected remote request') if r.url.startswith('http') else None)
    page.on('dialog',lambda d:d.accept())
    def pause(ms=1400):
        # Playback dwell time for the captured walkthrough.
        page.wait_for_timeout(ms)
    def click(action):
        page.locator('[data-action="'+action+'"]').first.click()
        pause()
    page.goto((folder/'ImmiRelay.html').as_uri())
    pause()
    click('demo')
    click('review')
    assert page.get_by_text('Uncovered months:',exact=False).count()
    pause()
    click('save')
    pw='Synthetic-sample-for-testing'
    page.locator('#password').fill(pw)
    page.locator('#confirmPassword').fill(pw)
    pause(800)
    with page.expect_download() as download:
        click('modalgo|save')
    case=folder/'sample.immirelay'
    download.value.save_as(case)
    assert 'Morgan' not in case.read_text()
    click('clear')
    page.goto(worker.url.rsplit('/',1)[0]+'/sidepanel.html')
    assert page.url.startswith('chrome-extension://')
    pause()
    click('open')
    page.locator('#casefile').set_input_files(str(case))
    page.locator('#password').fill(pw)
    pause(900)
    click('modalgo|open')
    assert page.locator('[data-copy="Morgan"]').count()
    page.locator('[data-copy="Morgan"]').first.click()
    page.get_by_text('Answer copied',exact=False).wait_for()
    pause()
    page.get_by_text('Form preview',exact=True).click()
    pause()
    click('scan')
    click('fill')
    assert page.locator('[data-sim=old-0]').input_value()=='Morgan'
    click('change')
    click('unknown')
    click('fill')
    page.locator('[data-sim=new-question]').scroll_into_view_if_needed()
    assert not page.locator('[data-sim=new-question]').input_value()
    assert page.locator('[data-sim=changed-0]').input_value()=='Morgan'
    pause()
    click('clear')
    assert not page.locator('[data-copy="Morgan"]').count()
    assert not errors,errors
    recording=page.video
    page.close()
    recording=Path(recording.path())
    cx.close()
    assert recording.stat().st_size>50000
    (root/'practice-run.webm').write_bytes(recording.read_bytes())
    print('PASS downloaded ZIP to installed Portal Copilot, copy, approval, layout change, blank unknown, clear. No live site touched.')
