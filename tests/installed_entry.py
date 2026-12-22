"""Exercise the packaged MV3 action in an ephemeral, offline CI desktop.

The operator ZIP is unmodified. Only use a fresh GitHub Actions virtual display.
All browser requests are intercepted in memory before loading the specimen page.
"""
from pathlib import Path
import os,sys,subprocess,ctypes as ct,json,hashlib
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
from row_entry import cases,rowdoc,checkpage,fixture_url
from profile_entry import root, url, markup, answers, verify
if not (os.environ.get('GITHUB_ACTIONS')=='true' and os.environ.get('RUNNER_ENVIRONMENT')=='github-hosted'
    and os.environ.get('DISPLAY','').startswith(':') and 'xvfb' in os.environ.get('XAUTHORITY','')):
    sys.exit('Use a disposable GitHub-hosted Xvfb test desktop only.')
def shortcut():
    # Invoke the public Chrome action just as a user of the test profile would.
    x=ct.CDLL('libX11.so.6');test=ct.CDLL('libXtst.so.6')
    x.XOpenDisplay.argtypes=[ct.c_char_p];x.XOpenDisplay.restype=ct.c_void_p
    display=ct.c_void_p(x.XOpenDisplay(None))
    assert display
    # Keep keyboard focus within Chromium on a window-manager-free Xvfb screen.
    test.XTestFakeMotionEvent(display,-1,380,280,ct.c_ulong(15))
    x.XSync(display,0)
    codes=[x.XKeysymToKeycode(display,ct.c_ulong(sym)) for sym in (0xffe3,0xffe1,ord('y'))]
    assert all(codes)
    for down,seq in [(1,codes),(0,reversed(codes))]:
        for k in seq:assert test.XTestFakeKeyEvent(display,k,down,ct.c_ulong(15))
    x.XSync(display,0);x.XCloseDisplay(display)
with TemporaryDirectory() as t,sync_playwright() as pw:
    base=Path(t)
    archive=base/'operator.zip'
    subprocess.run([sys.executable,'build.py','--verification',str(archive)],check=True)
    with ZipFile(archive) as z:
        assert z.testzip() is None
        z.extractall(base)
    ext=base/'Portal-Copilot'
    fn=(ext/'target.js').read_text()
    m=json.loads((ext/'manifest.json').read_text())
    assert m['version']=='0.7.0' and not m.get('host_permissions') and not m.get('content_scripts')
    print('Entry test artifact SHA-256',hashlib.sha256(archive.read_bytes()).hexdigest(),flush=True)
    cx=pw.chromium.launch_persistent_context(str(base/'profile'),headless=False,executable_path=os.environ['CHROME'],
        ignore_default_args=['--disable-extensions'],args=['--disable-extensions-except='+str(ext),'--load-extension='+str(ext),
        '--disable-background-networking','--no-first-run'],viewport={'width':1040,'height':700})
    try:
        worker=cx.service_workers[0] if cx.service_workers else cx.wait_for_event('serviceworker',timeout=12000)
        assert worker.url.startswith('chrome-extension://')
        def route(r):
            if r.request.url==url and r.request.method=='GET': r.fulfill(body=markup(role),content_type='text/html; charset=utf-8')
            elif r.request.url==fixture_url and r.request.method=='GET':r.fulfill(body=specimen,content_type='text/html; charset=utf-8')
            else:r.abort()
        cx.route('https://**/*',route)
        cx.route('http://**/*',lambda r:r.abort())
        cx.set_offline(True)
        # Use the packaged page, the encrypted handoff and its actual UI.
        panel=cx.new_page()
        panel.set_default_timeout(6000)
        panel.goto(worker.url.rsplit('/',1)[0]+'/sidepanel.html')
        assert panel.evaluate('chrome.runtime.getManifest().version')=='0.7.0'
        case=base/'fixture.immirelay'
        case.write_text(panel.evaluate("""async data=>{
          const c=IR.empty();
          IR.configure(c,{program:'pnp',marital:'Single',partner:false,count:0,label:'Local CI fixture'});
          const a=c.adults[0];
          a.data={...data,marital:'Single',birthplace:'Example Town, UK',citizenship:'United Kingdom',
            passport:'LOCAL-TEST',passport_country:'United Kingdom',passport_expiry:'2032-01-01',
            address:'319 Example Avenue, Ottawa, Ontario',residence_status:'Worker',occupation:'Analyst',
            mother_tongue:'French',languages:'Both',national_id:'No',siblings_answer:'No',children_answer:'No',
            travel_answer:'Yes',org_answer:'No',gov_answer:'No',mil_answer:'No'};
          for(let i=1;i<=13;i++)a.data['q'+i]='No';
          a.rows={
            personal:[{from:'2016-01',to:'',activity:'Analyst',organization:'Example Studio',location:'Ottawa, Canada',status:'Worker'}],
            addresses:[{from:'2016-01',to:'',address:a.data.address}],
            education:[{from:'2009-09',to:'2012-06',institution:'Example College',location:'Sample, UK',credential:'Diploma'}],
            parents:[{name:'Taylor Example',relationship:'Mother',maiden:'Sample',dob:'1960-03-12',address:'Example Town, UK'},
              {name:'Jordan Example',relationship:'Father',dob:'1959-05-01',address:'Example Town, UK'}],
            travel:[{departure:'2024-01-02',return:'2024-01-05',destination:'Lyon, France',reason:'Visit, four days'}]
          };
          if(IR.issues(c).items.length)throw Error('Unexpected validation result on CI sample');
          return await IR.seal(IR.handoff(c),'Test-passphrase-2026');
        }""",answers))
        panel.locator('[data-action="open"]').first.click()
        panel.locator('#casefile').set_input_files(str(case))
        panel.locator('#password').fill('Test-passphrase-2026')
        panel.locator('[data-action="modalgo|open"]').click()
        panel.locator('[data-copy="Example Avenue"]').first.wait_for(state='attached')
        assert panel.locator('[data-copy="Example Avenue"]').count()==1
        print('PASS installed operator ZIP imported encrypted attached-file-free intake.',flush=True)
        # Use the action's one-tab grant. The foreground page stays on an
        # intercepted specimen. Invoke the exact bundled inspector in its isolated
        # world using Chrome's own scripting API, with no added origin permissions.
        print("CI shortcut",panel.evaluate("async()=> (await chrome.commands.getAll()).map(c=>[c.name,c.shortcut])"),flush=True)
        for role in ('applicant','representative'):
            page=cx.new_page()
            page.goto(url);page.bring_to_front();page.wait_for_timeout(700)
            assert page.title()=='' and page.locator('#surname').count()==1
            print("Before action",role, page.evaluate("() => [document.hasFocus(),document.visibilityState]"),flush=True)
            shortcut();page.wait_for_timeout(1200)
            print("After action",role,page.evaluate("() => [document.hasFocus(),document.visibilityState]"),panel.evaluate("""async()=>[
                (await chrome.tabs.query({active:true,currentWindow:true})).map(t=>Boolean(t.url)),
                (await chrome.runtime.getContexts({contextTypes:['SIDE_PANEL']})).length]"""),flush=True)
            run="""async ({url,req,doc})=>{
              const [t]=await chrome.tabs.query({active:true,currentWindow:true});
              if(t.url!==url)throw new Error('Chrome action grant unavailable on fixture');
              const [r]=await chrome.scripting.executeScript({
                target:{tabId:t.id,...(doc?{documentIds:[doc]}:{})},
                func:"""+fn+""",args:[req]});
              return {res:r.result,doc:r.documentId};
            }"""
            for n in (13,1):
                info=panel.evaluate(run,dict(url=url,req=None,doc=None))
                s=info['res']
                assert s.get('role')==role,s.get('error')
                batch=[dict(key=f['key'],value=answers[f['key']]) for f in s['fields'] if f['available']]
                assert len(batch)==n
                req=dict(token=s['token'],role=role,batch=batch,compare={f['key']:answers[f['key']] for f in s['fields'] if f['compare']})
                result=panel.evaluate(run,dict(url=url,req=req,doc=info['doc']))['res']
                assert result.get('verified') and result['count']==n,result
            verify(page)
            print('PASS installed Chrome action, temporary access, isolated-script entry and read-back for',role,'offline test layout.',flush=True)
            # Repeat through the bundled sidepanel.html controls. It is loaded as an
            # extension tab for Playwright while the intended specimen stays active.
            # No calls to the inspector or Chrome API are made by this second check.
            page.reload()
            page.bring_to_front()
            assert not page.locator('#surname').input_value()
            proof=root/'setup-captures'
            proof.mkdir(exist_ok=True)
            for n in (13,1):
                panel.get_by_role('button',name='Check active form').click(timeout=6000)
                try:
                    panel.locator('#authorizeEntry').wait_for(state='attached',timeout=5500)
                except Exception:
                    print('Side panel check status',panel.locator('#portalControls output').inner_text()[:130],flush=True)
                    raise
                assert panel.locator('[data-entry]').count()==n
                button=panel.locator('#portalControls .entry button')
                assert button.is_disabled()
                panel.locator('#authorizeEntry').check()
                assert button.is_enabled()
                button.click()
                panel.get_by_text(f'{n} of {n} read back.',exact=False).first.wait_for(state='attached',timeout=5500)
                print('Verified packaged UI',role,n,'of',n,'read back',flush=True)
                if n==1:
                    panel.locator('#portalControls').screenshot(path=proof/f'{role}-local-ui.png')
            verify(page)
            print('PASS encrypted handoff to packaged check, approval, two fills and read-back',role,flush=True)
            # Only intercepted fixtures. Switch the person/form via the package controls.
            for spec in cases:
                specimen=rowdoc(role,spec)
                page.goto(fixture_url);page.bring_to_front()
                panel.locator('#form').select_option(spec[0])
                panel.get_by_role('button',name='Check active form').click()
                try:
                    panel.locator('#authorizeEntry').wait_for(state='attached',timeout=5500)
                except Exception:
                    print('Row check status',panel.locator('#portalControls output').inner_text()[:140],flush=True)
                    raise
                n=len(spec[3])
                assert panel.locator('[data-entry]').count()==n
                panel.locator('#authorizeEntry').check()
                panel.locator('#portalControls .entry button').click()
                panel.get_by_text(f'{n} of {n} read back.',exact=False).first.wait_for(state='attached',timeout=5500)
                checkpage(page,spec)
                print('PASS installed row entry',role,spec[0],spec[1],n,'fields',flush=True)
            # The principal applicant IMM 0008 identity section uses the initial
            # protected name and date matcher independently of the other rows.
            specimen=(('My applications' if role=='applicant' else 'Your applications dashboard')+
                '<main><h1>IMM 0008</h1><fieldset><legend>Principal applicant</legend>'+
                '<label for="name">Family name(s)</label><input id="name">'+
                '<label for="given">Given name(s)</label><input id="given">'+
                '<label for="birth">Date of birth</label><input type="date" id="birth">'+
                '<label for="untouched">Declaration</label><input id="untouched"></fieldset></main>')
            page.goto(fixture_url);page.bring_to_front()
            panel.locator('#form').select_option('IMM 0008')
            panel.get_by_role('button',name='Check active form').click()
            panel.locator('#authorizeEntry').check()
            panel.locator('#portalControls .entry button').click()
            panel.get_by_text('3 of 3 read back.',exact=False).first.wait_for(state='attached',timeout=5500)
            assert page.locator('#name').input_value()==answers['surname']
            assert page.locator('#given').input_value()==answers['given']
            assert page.locator('#birth').input_value()==answers['dob']
            assert not page.locator('#untouched').input_value()
            print('PASS installed IMM 0008 identity',role,'3 fields',flush=True)
            with panel.expect_download(timeout=8000) as artifact:
                panel.locator('#cpDownload').click()
            report=json.loads(artifact.value.path().read_text())
            assert report==dict(version='0.7.0',portal=role,surface='IMM 0008',outcome='read_back',
                matched=3,skipped=0,failed=0,selected=3,attempted=3,readBack=3,unconfirmed=0)
            page.reload()
            page.bring_to_front()
            panel.get_by_role('button',name='Check active form').click()
            panel.locator('#authorizeEntry').check()
            page.locator('#birth').evaluate('e=>e.replaceWith(e.cloneNode())')
            panel.get_by_text('Approval cleared.',exact=False).first.wait_for(state='attached',timeout=9000)
            assert not panel.locator('#authorizeEntry').count()
            assert not page.locator('#name').input_value()
            print('PASS installed report export and automatic layout change handling',role,flush=True)
            page.close()
    finally:
        cx.close()
