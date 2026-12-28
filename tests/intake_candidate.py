"""Browser exercise for the clean offline invitation + return. Synthetic data only."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
import os, sys, json
out=Path(sys.argv[1]).resolve()
with TemporaryDirectory() as tmp, sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME') or pw.chromium.executable_path,args=['--no-sandbox'])
    ctx=browser.new_context(offline=True,accept_downloads=True)
    errors=[]
    def page():
        q=ctx.new_page();q.on('pageerror',lambda e:errors.append(str(e)));q.on('dialog',lambda d:d.accept());return q
    office=page()
    office.goto((out/'ImmiRelay-v0.12.10-dev.html').as_uri())
    office.locator('[data-action="office"]').first.click()
    office.locator('[data-office="new"]').click()
    office.locator('#firmName').fill('Synthetic Test Firm')
    office.locator('#emailFirm').fill('test@example.invalid')
    pw_text='Synthetic-Test-Password-123'
    office.locator('#master').fill(pw_text);office.locator('#repeat').fill(pw_text)
    office.locator('[data-office="create"]').click()
    office.locator('#recoveryDisplay').wait_for(timeout=30000)
    with office.expect_download() as d: office.locator('[data-office="download"]').click()
    key=Path(tmp)/'synthetic.immikey';d.value.save_as(key)
    office.locator('#keyFile').set_input_files(key)
    office.locator('#master').fill(pw_text);office.locator('#stored').check()
    office.locator('[data-office="unlock"]').click()
    office.locator('[data-office="generate"]').wait_for(timeout=30000)
    office.locator('input[name="delivery"][value="2"]').check()
    office.locator('[data-office="generate"]').click()
    code=office.locator('#firmCode').inner_text()
    with office.expect_download() as d: office.locator('[data-office="portable"]').click()
    invite=Path(tmp)/'Synthetic-Invitation.html';d.value.save_as(invite)
    client=page();client.goto(invite.as_uri())
    client.locator('#verifyCode').fill(code)
    client.locator('#consent').check();client.locator('[data-client="begin"]').click()
    client.locator('#marital').select_option('Married');client.locator('#partner').select_option('yes');client.locator('#count').fill('2')
    client.locator('[data-action="applysetup"]').click()
    client.locator('[data-bind="person"][data-key="given"]').fill('Synthetic')
    client.locator('[data-bind="person"][data-key="surname"]').fill('Client')
    client.locator('nav [data-action="documents"]').click()
    client.locator('#sendConsent').check();client.locator('[data-client="finish"]').click()
    client.locator('[data-client="download"]').wait_for(timeout=30000)
    with client.expect_download() as d: client.locator('[data-client="download"]').click()
    file=Path(tmp)/'synthetic.immirelay';d.value.save_as(file)
    assert 'Synthetic' not in file.read_text()
    office.locator('#clientFile').set_input_files(file);office.locator('[data-office="import"]').click()
    office.locator('[data-action="copilotExport"]').wait_for(timeout=30000)
    with office.expect_download() as d: office.locator('[data-action="copilotExport"]').click()
    copy=Path(tmp)/'synthetic-copilot.immirelay';d.value.save_as(copy)
    password=office.locator('#panelSecret').inner_text()
    assert 'Synthetic' not in copy.read_text()
    # Run the dedicated extension panel against a local file, no real Chrome grant.
    side=page()
    side.add_init_script("globalThis.chrome={tabs:{onActivated:{addListener(){}}}};")
    side.goto((Path(__file__).resolve().parents[1]/'extension'/'sidepanel.html').as_uri())
    side.locator('#prfile').set_input_files(copy);side.locator('#prpass').fill(password)
    side.locator('[data-run="open"]').click()
    side.locator('#confirmCase').wait_for(timeout=30000)
    assert '4 in this case' in side.locator('#journey').inner_text()
    assert not errors,errors
    print('PASS offline browser journey: firm setup, signed invitation, family intake, checklist, encrypted return, office review and Copilot import')
    ctx.close();browser.close()
