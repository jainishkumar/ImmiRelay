"""Capture a fresh disposable Chromium extension manager with our unpacked build.
No user profiles, real websites, signed-in sessions or remote pages."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
out=root/'setup-captures'
out.mkdir(exist_ok=True)
with TemporaryDirectory() as d, sync_playwright() as pw:
    with ZipFile(root/'docs/Portal-Copilot.zip') as archive:
        archive.extractall(d)
    ext=str(Path(d)/'Portal-Copilot')
    cx=pw.chromium.launch_persistent_context(str(Path(d)/'profile'),executable_path=os.environ['CHROME'],headless=True,ignore_default_args=['--disable-extensions'],args=['--no-sandbox','--disable-extensions-except='+ext,'--load-extension='+ext],viewport={'width':1360,'height':850})
    tab=cx.new_page()
    tab.goto('chrome://extensions/')
    tab.get_by_text('ImmiRelay | Portal Copilot · Entry check',exact=True).first.wait_for(timeout=6000)
    tab.screenshot(path=out/'extensions.png')
    toggle=tab.locator('cr-toggle#devMode')
    if toggle.count() and toggle.get_attribute('aria-checked')!='true':
        toggle.click()
    tab.get_by_text('Load unpacked',exact=True).first.wait_for(timeout=4000)
    tab.wait_for_timeout(550)
    tab.screenshot(path=out/'unpacked.png')
    cx.close()
