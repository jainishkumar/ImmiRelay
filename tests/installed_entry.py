"""Exercise the packaged MV3 action in an ephemeral, offline CI desktop.

The operator ZIP is unmodified. Only use a fresh GitHub Actions virtual display.
All browser requests are intercepted in memory before loading the specimen page.
"""
from pathlib import Path
import os,sys,subprocess,ctypes as ct,json,hashlib
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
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
    assert m['version']=='0.5.0' and not m.get('host_permissions') and not m.get('content_scripts')
    print('Entry test artifact SHA-256',hashlib.sha256(archive.read_bytes()).hexdigest(),flush=True)
    cx=pw.chromium.launch_persistent_context(str(base/'profile'),headless=False,executable_path=os.environ['CHROME'],
        ignore_default_args=['--disable-extensions'],args=['--disable-extensions-except='+str(ext),'--load-extension='+str(ext),
        '--disable-background-networking','--no-first-run'],viewport={'width':1040,'height':700})
    try:
        worker=cx.service_workers[0] if cx.service_workers else cx.wait_for_event('serviceworker',timeout=12000)
        assert worker.url.startswith('chrome-extension://')
        def route(r):
            if r.request.url==url and r.request.method=='GET': r.fulfill(body=markup(role),content_type='text/html; charset=utf-8')
            else:r.abort()
        cx.route('https://**/*',route)
        cx.route('http://**/*',lambda r:r.abort())
        cx.set_offline(True)
        # Use the packaged page, the encrypted handoff and its actual UI.
        panel=cx.new_page()
        panel.set_default_timeout(6000)
        panel.goto(worker.url.rsplit('/',1)[0]+'/sidepanel.html')
        assert panel.evaluate('chrome.runtime.getManifest().version')=='0.5.0'
        case=base/'fixture.immirelay'
        case.write_text(panel.evaluate("""async data=>{
          const c=IR.empty();
          IR.configure(c,{program:'pnp',marital:'Single',partner:false,count:0,label:'Local CI fixture'});
          c.adults[0].data=data;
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
            page.close()
    finally:
        cx.close()
