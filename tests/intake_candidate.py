"""Browser exercise for the clean offline invitation + return. Synthetic data only."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
import os, sys, json
out=Path(sys.argv[1]).resolve()
hosted="--hosted" in sys.argv
base="https://jainishkumar.github.io/ImmiRelay/preview/v0.15.3/"
with TemporaryDirectory() as tmp, sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME') or pw.chromium.executable_path,args=['--no-sandbox'])
    ctx=browser.new_context(offline=not hosted,accept_downloads=True)
    network=[]
    if hosted:
        def route(r):
            url=r.request.url
            if url in [base+"ImmiRelay.html",base+"intake.html"]:
                network.append((r.request.method,url));r.fulfill(path=out/"hosted"/url.rsplit("/",1)[1],content_type="text/html")
            else:
                network.append((r.request.method,url));r.abort()
        ctx.route("https://**/*",route);ctx.route("http://**/*",route)
    errors=[]
    def page():
        q=ctx.new_page();q.on('pageerror',lambda e:errors.append(str(e)));q.on('dialog',lambda d:d.accept());return q
    office=page()
    office.goto(base+'ImmiRelay.html' if hosted else (out/'ImmiRelay-v0.15.3-dev.html').as_uri())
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
    office.locator('#caseLabel').wait_for(timeout=30000)
    office.locator('#caseLabel').fill('Synthetic case')
    office.locator('#caseProgram').select_option('pnp')
    office.locator('[data-office="caseNew"]').click()
    office.locator('[data-office="generate"]').wait_for(timeout=30000)
    if hosted:
        assert office.locator('input[name="delivery"][value="0"]').is_checked()
    else:
        office.locator('input[name="delivery"][value="2"]').check()
    office.locator('[data-office="generate"]').click()
    code=office.locator('#firmCode').inner_text()
    client=page()
    if hosted:
        invite=office.locator('#signedLink').input_value()
        assert invite.startswith(base+'intake.html#ir8=') and 'Synthetic case' not in invite
        client.goto(base+'intake.html')
        assert client.get_by_text('Invitation unavailable',exact=True).is_visible()
        # Opening the full signed link in a fresh tab is intentional: a live
        # intake rejects fragment changes instead of switching case identity.
        client.close();client=page()
        client.goto(invite)
    else:
        with office.expect_download() as d: office.locator('[data-office="portable"]').click()
        invite=Path(tmp)/'Synthetic-Invitation.html';d.value.save_as(invite)
        client.goto(invite.as_uri())
    client.locator('#verifyCode').fill(code)
    client.locator('#consent').check();client.locator('[data-client="begin"]').click()
    client.locator('#marital').select_option('Married');client.locator('#partner').select_option('yes');client.locator('#count').fill('2')
    client.locator('[data-action="applysetup"]').click()
    client.locator('[data-bind="person"][data-key="given"]').fill('Synthetic')
    client.locator('[data-bind="person"][data-key="surname"]').fill('Client')
    assert client.locator('[data-bind="person"][data-key="accompanying"]').count()==0
    # The actual spouse page collects a confirmed Yes/No; no default.
    client.get_by_role('button',name='Spouse / partner',exact=True).click()
    spouse_status=client.locator('[data-bind="person"][data-key="accompanying"]')
    assert spouse_status.is_visible() and spouse_status.input_value()==''
    spouse_status.select_option('No')
    client.get_by_role('button',name='Synthetic Client',exact=True).click()
    assert client.locator('[data-bind="person"][data-key="accompanying"]').count()==0
    client.get_by_role('button',name='Spouse / partner',exact=True).click()
    assert spouse_status.input_value()=='No'

    # Build a complete fictional draft using the same local encryption
    # format, then exercise the actual client Resume and Return UI.
    raw=client.evaluate("""async () => {
      const offline=location.protocol==='file:';
      const token=offline?document.querySelector('meta[name=ir-invite]').content:location.hash.slice(5);
      const f=await Relay.readInvitation(token,offline?'offline':location.href.split('#')[0]);
      const c=IR.empty();c.id=f.caseRef;c.label='Draft '+f.code;
      c.collection={conditions:{},requests:[...f.requests],status:{}};
      const a=c.adults[0],d=a.data;
      Object.assign(d,{surname:'Example',given:'Jordan',dob:'1990-01-02',birthplace:'Ottawa, Canada',citizenship:'Canada',marital:'Single',passport:'FAKE1234',passport_country:'Canada',passport_expiry:'2030-01-01',address:'123 Fictional Road, Ottawa, ON, A1A 1A1, Canada',residence_status:'Canada / Citizen',occupation:'Analyst',mother_tongue:'English',languages:'English',national_id:'No',siblings_answer:'No',children_answer:'No',travel_answer:'No',org_answer:'No',gov_answer:'No',mil_answer:'No'});
      for(let i=1;i<=13;i++)d['q'+i]='No';
      const from=IR.historyStart(d.dob);
      a.rows={parents:[{relationship:'Father',name:'Example Father',address:'Ottawa, Canada'},{relationship:'Mother',name:'Example Mother',maiden:'Example',address:'Ottawa, Canada'}],personal:[{from,to:'',activity:'Analyst',location:'Ottawa, Canada',status:'Citizen',organization:'Example'}],addresses:[{from,to:'',address:d.address}],education:[{from:'2008-09',to:'2012-04',institution:'Example College',location:'Ottawa, Canada',credential:'Bachelor of Arts',credential_type:'Bachelor’s degree',field_of_study:'Arts',city_country:'Ottawa, Canada'}]};
      if(IR.issues(c).items.length)throw Error(JSON.stringify(IR.issues(c).items));
      return await IR.seal(c,'Synthetic-Draft-123');
    }""")
    draft=Path(tmp)/'example.immidraft';draft.write_text(raw)
    client.locator('[data-client="resume"]').click()
    client.locator('#savedDraft').set_input_files(draft)
    client.locator('#draftPassword').fill('Synthetic-Draft-123')
    client.locator('[data-client="read"]').click()
    client.locator('#marital').wait_for(timeout=30000)
    assert client.locator('#marital').input_value()=='Single'
    client.locator('[data-action="applysetup"]').click()
    client.locator('nav [data-action="documents"]').click()
    client.locator('#sendConsent').check();client.locator('[data-client="finish"]').click()
    client.locator('[data-client="download"]').wait_for(timeout=30000)
    with client.expect_download() as d: client.locator('[data-client="download"]').click()
    file=Path(tmp)/'synthetic.immirelay';d.value.save_as(file)
    assert 'Synthetic' not in file.read_text()
    office.locator('#clientFile').set_input_files(file);office.locator('[data-office="import"]').click()
    office.locator('#approveCheck').wait_for(timeout=30000)
    assert office.locator('#approveCheck').is_enabled()
    office.locator('#approveCheck').check()
    office.locator('[data-office="approve"]').click()
    office.locator('[data-office="export"]').wait_for(timeout=30000)
    with office.expect_download() as d: office.locator('[data-office="export"]').click()
    copy=Path(tmp)/'synthetic-copilot.immirelay';d.value.save_as(copy)
    password=office.locator('#panelSecret').inner_text()
    assert 'Synthetic' not in copy.read_text()
    # Run the dedicated extension panel against a local file, no real Chrome grant.
    side=page()
    side.add_init_script("globalThis.chrome={tabs:{onActivated:{addListener(){}}}};")
    side.goto((Path(__file__).resolve().parents[1]/'extension'/'sidepanel.html').as_uri())
    side.locator('#prfile').set_input_files(copy);side.locator('#prpass').fill(password)
    side.locator('[data-run="open"]').click()
    side.get_by_role('heading',name='Jordan Example').wait_for(timeout=30000)
    assert 'Jordan' in side.locator('#journey').inner_text()
    # Same unlocked case can be saved twice without creating a second
    # passphrase. New encryption salt/IV, existing file password works.
    case_password='Fictional-Case-Passphrase-152'
    office.get_by_role('button',name='Save case',exact=True).click()
    office.locator('#password').fill(case_password);office.locator('#confirmPassword').fill(case_password)
    with office.expect_download() as d: office.get_by_role('button',name='Encrypt & download',exact=True).click()
    first=Path(tmp)/'first.immirelay';d.value.save_as(first)
    office.get_by_role('button',name='Save case',exact=True).click()
    assert office.locator('#password,#confirmPassword').count()==0
    with office.expect_download() as d: office.get_by_role('button',name='Encrypt & download',exact=True).click()
    second=Path(tmp)/'second.immirelay';d.value.save_as(second)
    assert json.loads(first.read_text())['salt']!=json.loads(second.read_text())['salt']
    assert office.evaluate("async ([a,b,p])=>(await IR.unseal(a,p)).id===(await IR.unseal(b,p)).id",[first.read_text(),second.read_text(),case_password])
    print('PASS same-case repeated encrypted save: no new password, fresh salt, original passphrase')
    office.locator('[data-action="office"]').first.click()
    with office.expect_download() as d: office.get_by_role('button',name='Save encrypted vault',exact=True).click()
    vault=Path(tmp)/'case.immivault';d.value.save_as(vault);assert 'Synthetic case' not in vault.read_text()
    office.locator('[data-office="lock"]').click()
    office.locator('#keyFile').set_input_files(key);office.locator('#master').fill(pw_text)
    office.locator('[data-office="unlock"]').click()
    office.locator('#vaultFile').set_input_files(vault)
    office.locator('[data-office="vaultOpen"]').click()
    office.get_by_text('Synthetic case',exact=True).wait_for(timeout=30000)
    assert not errors,errors
    if hosted:
        assert all(m=='GET' and u in [base+'ImmiRelay.html',base+'intake.html'] for m,u in network),network
    print('PASS '+('hosted HTTPS' if hosted else 'offline')+' browser journey: firm setup, signed invitation, family intake, checklist, encrypted return, office review and Copilot import')
    ctx.close();browser.close()
