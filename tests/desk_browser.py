"""Browser coverage for the packaged release. No DNS or live credentials.
The installed test reuses the existing offline, blank-profile GitHub Actions
harness. Every synthetic URL is fulfilled in process before it is navigated.
"""
from pathlib import Path

def exercise_desk(cx,panel,base,shortcut):
    def click(a):
        panel.locator('[data-desk="'+a+'"]').click()
    def field(k):
        return panel.locator('#drafts [data-answer="'+k+'"]')
    def launch():
        panel.locator('#launch button').click()
    def create(route):
        launch()
        panel.locator('#route').select_option(route)
        click('new')
    def check_one(page,key,value):
        click('scan')
        try:panel.locator('#match').wait_for(timeout=4000)
        except Exception:
            print(panel.locator('#drafts').inner_text()[:850],flush=True)
            raise
        assert panel.locator('#match').input_value()==key
        assert panel.locator('[data-desk=fill]').is_disabled()
        assert not page.locator('#dest').input_value()
        panel.locator('#approve').check()
        click('fill')
        panel.get_by_text('One value read back.',exact=False).wait_for()
        assert page.locator('#dest').input_value()==value
        assert not panel.locator('#approve').count()
        assert page.locator('#existing').input_value()=='Leave alone'
        assert not page.locator('#other').input_value()
        assert page.evaluate('window.attempts')==0
    panel.on('dialog',lambda d:d.accept())
    errors=[]
    panel.on('pageerror',lambda e:errors.append(str(e)))
    # The existing installed test left its reviewed fictional PNP handoff open.
    launch()
    panel.locator('#route').select_option('ee')
    click('reuse')
    panel.locator('#section').select_option('person')
    assert field('surname').input_value()
    click('clear')
    assert not panel.locator('[data-copy="Example Avenue"]').count()
    print('PASS open handoff to application worksheet, separate memory and clear',flush=True)
    data={}
    def mocked(r):
        if r.request.url in data and r.request.method=='GET':
            return r.fulfill(body=data[r.request.url],content_type='text/html; charset=utf-8')
        r.abort()
    cx.route('https://**/*',mocked)
    fixtures=[
        ('pr','New application','setup','Application details','title','Custom application title','Test package','text'),
        ('ee','Apply for Express Entry','eligibility','Language test results','speaking','Speaking score','7.5','text'),
        ('ita','Express Entry application for permanent residence','passport','Passport details','passport_expiry','Passport expiry date','2036-02-28','date'),
        ('trv','Visitor visa','setup','Application information','caseid','Case ID','7354','text'),
        ('trv','Visitor visa','visit','Details of visit to Canada','purpose','Purpose of visit','Tourism','text'),
        ('ee','Express Entry profile','work','Work history','activity','Job title','Example role','text'),
        ('trv','Temporary resident visa','person','Personal information','surname','Family name','Example','text')]
    for n,(route,program,group,section,key,caption,value,kind) in enumerate(fixtures):
        create(route)
        if n==0:
            click('assistant')
            click('q0')
            panel.locator('#reply').fill(value)
            click('answer')
            click('edit')
            assert field(key).input_value()==value
            click('save')
            pw='Synthetic-local-only-2345'
            for s in ['#pass','#repeat']:panel.locator(s).fill(pw)
            with panel.expect_download() as download:click('download')
            file=base/'worksheet.irwork'
            download.value.save_as(file)
            assert value not in file.read_text()
            click('clear');launch()
            panel.locator('#file').set_input_files(file)
            panel.locator('#unlock').fill(pw)
            click('open')
            assert field(key).input_value()==value
            print('PASS conversational next question, encrypted save, clear and reopen',flush=True)
        else:
            panel.locator('#section').select_option(group)
            if group=='work':click('add')
            field(key).fill(value)
        click('review')
        assert 'Passport and relevant status' in panel.locator('#drafts').inner_text()
        click('portal')
        url=('https://prson-srpel.apps.cic.gc.ca/en/rep/application/new' if route=='pr' else
             'https://onlineservices-servicesenligne.cic.gc.ca/eapp/application/fixture'+str(n))
        data[url]=f"""<!doctype html><html lang="en"><header>{'Representative PR Portal' if route=='pr' else 'Authorized Paid Representative Portal'}</header>
          <h1>{program}</h1><h2>{section}</h2>
          <form onsubmit="window.attempts++;return false">
          <fieldset><legend>Entry 1</legend><label for="dest">{caption} (required)</label><input id="dest" type="{kind}">
          <label for="existing">Given names</label><input id="existing" value="Leave alone">
          <label for="other">Unknown</label><input id="other"></fieldset>
          <button>Submit</button></form><script>window.attempts=0</script></html>"""
        page=cx.new_page()
        page.goto(url);page.bring_to_front();page.wait_for_timeout(430)
        shortcut();page.wait_for_timeout(700)
        if n==0:
            click('scan')
            panel.locator('#approve').check()
            page.locator('#dest').evaluate('e=>e.replaceWith(e.cloneNode())')
            click('fill')
            panel.get_by_text('Page changed',exact=False).wait_for()
            assert not page.locator('#dest').input_value()
        check_one(page,key,value)
        if n==1:
            click('edit');click('ita')
            panel.locator('#section').select_option('eligibility')
            assert field(key).input_value()==value
        print('PASS installed extension • offline worksheet creation, approval, isolated field entry and read-back',route,group,key,flush=True)
        click('clear')
        page.close()
    assert not errors,errors
    assert not panel.locator('#drafts').inner_text()
    print('PASS new workflow controls cleared and no browser errors',flush=True)

def safety():
    from playwright.sync_api import sync_playwright
    import os
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
        page=browser.new_page()
        fn=Path('extension/entry.js').read_text().split('globalThis.DeskEntry=')[0]
        url='https://onlineservices-servicesenligne.cic.gc.ca/eapp/worksheet'
        html='<header>APR portal</header><h1>Express Entry profile</h1><h2>Eligibility</h2><label for="f">Language test</label><input id="f">'
        page.route('**/*',lambda r:r.fulfill(body=doc,content_type='text/html; charset=utf-8'))
        spec=dict(route='ee',group='eligibility',index=1,repeated=False,fields=[dict(key='test',aliases=['Language test'],date=False)])
        def run(req=None):
            return page.evaluate('([s,r])=>('+fn+')(s,r)',[spec,req])
        def put(s):return run(dict(token=s['token'],key='test',value='Example'))
        for doc in [html+'<input type="password">', html.replace('APR portal','Other portal'),html+'<h2>Declaration</h2>',
                    html.replace('Express Entry profile','Visitor visa'),html+'<label for="dup">Language test</label><input id="dup">',
                    html.replace('id="f"','id="f" disabled'),html.replace('id="f"','id="f" readonly'),
                    html.replace('id="f"','id="f" hidden'),html.replace('id="f"','id="f" value="untouched"'),
                    html.replace('Language test','Different question'),html+'<h2>Spouse</h2>']:
            page.goto(url)
            assert run().get('error'),doc
        doc=html
        for wrong in [url.replace('gc.ca','gc.ca.invalid'),url+'/payment',url+'/review',url+'/login']:
            page.goto(wrong);assert run().get('error')
        page.goto(url)
        s=run();assert s['token'] and 'Example' not in str(s)
        page.locator('#f').fill('existing')
        assert put(s)['error'] and page.locator('#f').input_value()=='existing'
        page.locator('#f').fill('')
        s=run();page.evaluate('globalThis.__desk09.time-=50000')
        assert put(s)['error']
        s=run();page.locator('label').evaluate('e=>e.textContent="New"')
        assert put(s)['error']
        doc=html.replace('<input id="f">','<select id="f"><option value="">Select</option><option value="1">Example</option></select>')
        page.goto(url);s=run();assert put(s)['verified'] and page.locator('#f').input_value()=='1'
        assert put(s)['error']
        browser.close()
        print('PASS unauthorized steps, host, role, wrong program, protected or duplicate fields, stale approval, select and replay')
if __name__=='__main__':safety()
