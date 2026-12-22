"""Run signed invitations from the distributed kit on isolated, fictional pages.

The fixture HTTPS URLs are intercepted before the first navigation. No cookies,
accounts, government requests or delivery services are used.
"""
import os, tempfile
from pathlib import Path
from zipfile import ZipFile

import fitz
from playwright.sync_api import sync_playwright
from profile_entry import answers

ROOT = Path(__file__).resolve().parents[1]
HOST = "https://jainishkumar.github.io/ImmiRelay/intake-v0.8.0.html"
FIRM = "https://intake.example.invalid/ask.html"
PASS = "Example office test only 0726"

def click(page, key, kind="action"):
    if key.startswith('section|') and page.locator('#clientSection').is_visible():
        page.select_option('#clientSection',key.split('|')[1])
    else:
        page.locator(f'[data-{kind}="{key}"]').first.click()

def save(page, folder, key, kind):
    with page.expect_download(timeout=9000) as job:
        click(page, key, kind)
    dest=folder/job.value.suggested_filename
    job.value.save_as(dest)
    return dest

def enter(page,data,bind="person"):
    for k,v in data.items():
        field=page.locator(f'[data-bind="{bind}"][data-key="{k}"]')
        if field.evaluate('el=>el.tagName')=='SELECT':
            field.select_option(v)
        else:
            field.fill(v)

def row(page, table, items):
    click(page,'rowadd|person|'+table)
    enter(page,items,'person|'+table+'|0')

def complete(page):
    click(page,'section|identity')
    enter(page,dict(surname=answers['surname'],given=answers['given'],dob=answers['dob'],
        birthplace='Example Town, UK',citizenship='United Kingdom',passport='LOCAL-TEST',
        passport_country='United Kingdom',passport_expiry='2032-01-01'))
    click(page,'section|contact')
    address='319 Example Avenue, Ottawa, Ontario'
    enter(page,dict(address=address,residence_status='Worker',occupation='Analyst',mother_tongue='French',languages='Both'))
    click(page,'section|profile')
    enter(page,{k:v for k,v in answers.items() if k not in ['surname','given','dob']})
    click(page,'section|national')
    enter(page,dict(national_id='No'))
    click(page,'section|family')
    enter(page,dict(siblings_answer='No',children_answer='No'))
    row(page,'parents',dict(name='Taylor Example',relationship='Mother',maiden='Sample',dob='1960-03-12',address='Example Town, UK'))
    click(page,'rowadd|person|parents')
    enter(page,dict(name='Jordan Example',relationship='Father',dob='1959-05-01',address='Example Town, UK'),'person|parents|1')
    click(page,'section|education')
    row(page,'education',{'from':'2009-09','to':'2012-06','institution':'Example College','location':'Sample, UK','credential':'Diploma'})
    click(page,'section|personal')
    row(page,'personal',{'from':'2016-01','activity':'Analyst','organization':'Example Studio','location':'Ottawa, Canada','status':'Worker'})
    click(page,'section|addresses')
    row(page,'addresses',{'from':'2016-01','address':address})
    click(page,'section|travel')
    enter(page,dict(travel_answer='Yes'))
    row(page,'travel',{'departure':'2024-01-02','return':'2024-01-05','destination':'Lyon, France','reason':'Visit, four days'})
    click(page,'section|background')
    enter(page,{'q'+str(i):'No' for i in range(1,14)})
    click(page,'section|organizations')
    enter(page,dict(org_answer='No',gov_answer='No',mil_answer='No'))
    click(page,'nextsec')
    click(page,'module|pnp')
    enter(page,dict(province_territory_and_exact_nomination_stream='Ontario sample only'),'module')

def exercise(pw,folder,mode,archive,preview=False):
    """Return the actual staff export and its generated password for installed tests."""
    with ZipFile(archive) as kit:
        kit.extractall(folder)
    errors=[]
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    office=browser.new_page(viewport={'width':1300,'height':960})
    path=(folder/'ImmiRelay.html').as_uri()
    def watch(page):
        page.on('dialog',lambda dialog:dialog.accept())
        page.on('pageerror',lambda ex:errors.append(str(ex)))
        page.set_default_timeout(8000)
    watch(office)
    office.route('https://**/*',lambda r:(errors.append('unexpected workspace request'),r.abort()))
    office.goto(path)
    click(office,'office')
    click(office,'new','office')
    office.fill('#firmName','Example Immigration Practice')
    office.fill('#consultant','A. Example')
    office.fill('#emailFirm','hello@example.invalid')
    office.fill('#licence','TEST')
    if mode==1:
        office.set_input_files('#firmLogo',str(ROOT/'extension/copilot-48.png'))
    office.fill('#master',PASS)
    office.fill('#repeat',PASS)
    click(office,'create','office')
    recovery=office.inner_text('#recoveryDisplay')
    key=save(office,folder,'download','office')
    assert PASS not in key.read_text() and recovery not in key.read_text()
    office.set_input_files('#keyFile',key)
    office.check('#stored')
    office.fill('#master',PASS)
    click(office,'unlock','office')
    office.locator('[name=delivery]').nth(mode).check()
    if mode==1:
        deployed=save(office,folder,'template','office')
        assert deployed.read_bytes()==(ROOT/'docs/intake-v0.8.0.html').read_bytes()
        office.fill('#hostPath',FIRM)
    else:deployed=folder/'intake-v0.8.0.html'
    office.check('[name=request][value=language]')
    if preview:
        office.locator('.deliveryModes').locator('..').screenshot(path=str(preview/'invite-card.png'))
    click(office,'generate','office')
    code=office.inner_text('#firmCode')
    if mode==2:
        target=save(office,folder,'portable','office').as_uri()
    else:
        target=office.input_value('#signedLink')
        assert target.startswith((HOST,FIRM)[mode]+'#ir8=') and code not in target
    if preview:
        office.locator('.deliveryModes').screenshot(path=str(preview/'modes.png'))
        office.locator('#customHost').evaluate('el=>el.parentElement.scrollIntoView()')
        office.screenshot(path=str(preview/'workspace.png'),full_page=True)
    if mode==0:
        # An invalid or missing signed packet must not enable the questionnaire.
        denied=browser.new_page()
        denied.route('**/*',lambda r:r.fulfill(path=str(deployed),content_type='text/html; charset=utf-8'))
        denied.context.set_offline(True)
        for bad in [HOST,target[:-9],target.replace(HOST,FIRM)]:
            denied.goto(bad)
            denied.get_by_text('Invitation unavailable',exact=True).wait_for(timeout=4000)
            assert not denied.locator('input,textarea,select').count()
        denied.close()
    client=browser.new_page(viewport={'width':390 if mode==0 else 1160,'height':870})
    watch(client)
    requests=[]
    def route(r):
        if r.request.url.startswith('file:'): r.continue_()
        elif r.request.url in [HOST,FIRM] and r.request.method=='GET':
            requests.append(r.request.url)
            r.fulfill(path=str(deployed),content_type='text/html; charset=utf-8')
        else:
            errors.append('unexpected client request')
            r.abort()
    client.route('**/*',route)
    client.context.set_offline(True)
    def begin():
        client.goto(target)
        client.wait_for_selector('#verifyCode')
        client.check('#consent')
        client.fill('#verifyCode','0000')
        click(client,'begin','client')
        assert client.locator('#marital').count()==0
        client.fill('#verifyCode',code)
        click(client,'begin','client')
    begin()
    if mode==1:
        client.select_option('#marital','Married')
        client.fill('#count','1')
    if mode==2:client.select_option('#marital','Divorced')
    click(client,'applysetup')
    if mode==0:complete(client)
    else:
        enter(client,dict(surname='Example',given='Jean',dob=answers['dob']))
        if mode==1:
            client.locator('[data-action^="person|"]').nth(1).click()
            enter(client,dict(surname='Household',given='Sample',dob='1992-01-01'))
            client.locator('[data-action^="person|"]').nth(2).click()
            enter(client,dict(surname='Child',given='Test',dob='2018-10-01',relationship='Adopted',accompanying='Yes'))
    if preview:
        click(client,'intake')
        click(client,'section|identity')
        client.screenshot(path=str(preview/'details.png'),full_page=True)
    click(client,'review')
    if mode==0: assert client.get_by_text('0 items to check',exact=True).count()
    click(client,'documents')
    for condition in ['translation','registry','receipt','changed']:
        client.select_option('[data-condition="'+condition+'"]','Yes' if condition=='translation' else 'No')
    client.locator('[data-ready]').first.select_option('I have it')
    client.locator('[data-ready]').last.select_option('I need help')
    assert client.evaluate('document.documentElement.scrollWidth<=innerWidth')
    if preview:client.screenshot(path=str(preview/'checklist.png'),full_page=True)
    draft=save(client,folder,'draft','client')
    secret=client.inner_text('#draftCode')
    assert 'Jean' not in draft.read_text()
    click(client,'exit','client')
    client.goto('about:blank')
    begin()
    click(client,'resume','client')
    client.set_input_files('#savedDraft',draft)
    client.fill('#draftPassword',secret)
    click(client,'read','client')
    client.locator('#savedDraft').wait_for(state='detached')
    click(client,'applysetup')
    assert client.input_value('[data-key=surname]')=='Example'
    click(client,'documents')
    assert client.locator('[data-ready]').first.input_value()=='I have it'
    pdf=save(client,folder,'pdf','client')
    with fitz.open(pdf) as doc:
        content=' '.join(' '.join(p.get_text() for p in doc).split())
        assert 'Jean' not in content and 'Example' not in content and 'I have it' in content
        assert 'Language test' in content and 'French translation' in content
        if mode==0: assert 'Previous marriage' not in content and 'Death certificate' not in content
        assert 'Atlantic' not in content and 'Quebec' not in content
        assert ('Legal adoption' in content)==(mode==1)
        assert ('Marriage certificate for the current' in content)==(mode==1)
        if preview: doc[0].get_pixmap().save(preview/'pdf.png')
    client.check('#sendConsent')
    click(client,'finish','client')
    ret=save(client,folder,'download','client')
    if preview:client.screenshot(path=str(preview/'finish.png'))
    raw=ret.read_text()
    assert 'immirelay-return-v8' in raw and 'Jean' not in raw and 'I have it' not in raw
    assert requests==([] if mode==2 else [(HOST,FIRM)[mode]]*2),requests
    assert client.evaluate('!localStorage.length && !sessionStorage.length')
    client.close(run_before_unload=False)
    # Reopen the key file in a clean local session. Also test independent recovery.
    office.reload()
    click(office,'office')
    if mode==2:
        click(office,'recover','office')
        office.fill('#recovery',recovery)
        office.set_input_files('#keyFile',key)
        office.fill('#master',PASS+' new')
        office.fill('#repeat',PASS+' new')
        click(office,'restore','office')
        key=save(office,folder,'download','office')
        office.check('#stored')
    office.set_input_files('#keyFile',key)
    office.fill('#master',PASS+(' new' if mode==2 else ''))
    click(office,'unlock','office')
    office.set_input_files('#clientFile',ret)
    click(office,'import','office')
    office.wait_for_selector('[data-action=copilotExport]')
    click(office,'documents')
    assert 'Client reported I have it' in office.inner_text('body')
    assert office.locator('[data-doc]').first.input_value()=='Not reviewed'
    click(office,'review')
    result=save(office,folder,'copilotExport','action')
    unlock=office.inner_text('#panelSecret')
    assert not errors,errors
    browser.close()
    print('PASS',('hosted','firm','offline')[mode],'signed invitation, UI answers, draft and resume, PDF, encrypted return, firm import, staff export',flush=True)
    return result,unlock

def run():
    with tempfile.TemporaryDirectory() as d,sync_playwright() as pw:
        for mode in range(3):
            tmp=Path(d)/str(mode)
            screen=Path(os.environ['CAPTURE']) if os.environ.get('CAPTURE') and mode==0 else False
            case,code=exercise(pw,tmp,mode,ROOT/'docs/Portal-Copilot.zip',screen)
            browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
            panel=browser.new_page(viewport={'width':430,'height':840})
            panel.set_default_timeout(5500)
            panel.goto((tmp/'Portal-Copilot/sidepanel.html').as_uri())
            click(panel,'open')
            panel.set_input_files('#casefile',case)
            panel.fill('#password',code)
            click(panel,'modalgo|open')
            panel.wait_for_selector('[data-copy="Example"]',state='attached')
            for form in ['IMM 0008','IMM 5669','IMM 5406','IMM 5562']:
                panel.select_option('#form',form)
                if mode==0:
                    expected={'IMM 0008':'Jean','IMM 5669':'Analyst','IMM 5406':'Taylor Example','IMM 5562':'Lyon, France'}[form]
                    assert panel.locator('[data-copy="'+expected+'"]').count(),form
            browser.close()
            print('PASS packaged four-form viewer for mode',mode,flush=True)
if __name__=='__main__': run()
