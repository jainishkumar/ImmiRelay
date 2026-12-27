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
    # Keep a single local draft open across setup, manual progression,
    # application creation on the offline test page and subsequent sections.
    # The official site is never contacted. The only click that advances the
    # specimen is issued by the human-role test driver.
    for route,program,sequence in [
      ('ee','Apply for Express Entry',[
        ('eligibility','Eligibility','test','Language test','Example Test'),
        ('person','Personal details','surname','Family name','Example'),
        ('passport','Passport details','passport','Passport number','TEST999'),
        ('profile','Settlement funds','funds','Settlement funds (CAD)','4200')]),
      ('trv','Visitor visa',[
        ('setup','Application information','caseid','Case ID','8127'),
        ('person','Client information','given','Given names','Taylor'),
        ('passport','Passport details','passport','Passport number','TEST777'),
        ('visit','Details of visit to Canada','funds','Funds available (CAD)','2700')])]:
        create(route)
        for group,_,key,_,value in sequence:
            panel.locator('#section').select_option(group)
            field(key).fill(value)
        click('portal')
        page=cx.new_page()
        url='https://onlineservices-servicesenligne.cic.gc.ca/eapp/application/'+route
        data[url]='<header>APR portal</header><h1>Start</h1><button id="start">Open test application</button>'
        page.goto(url);page.bring_to_front()
        page.locator('#start').click()
        page.wait_for_timeout(450);shortcut();page.wait_for_timeout(680)
        for i,(group,section,key,caption,value) in enumerate(sequence):
            if i and route=='ee':program='Express Entry profile'
            markup=f"""<header>APR portal</header><h1>{program}</h1><h2>{section}</h2>
            <label for="dest">{caption}</label><input id="dest">
            <input id="existing" value="Leave alone"><input id="other">
            <button id="advance">Continue test</button>"""
            # Each test screen mounts in the same tab. Simulate a site's own
            # state, including a fresh DOM after explicit user navigation.
            page.evaluate("""html=>{
                window.attempts=0;window.records=window.records||[];
                document.body.innerHTML=html;
                document.querySelector('#advance').onclick=()=>{
                    window.attempts++;
                    window.records.push(document.querySelector('#dest').value);
                    document.body.textContent='Test draft '+window.records.length;
                }
            }""",markup)
            panel.locator('#section').select_option(group)
            check_one(page,key,value)
            assert page.evaluate('window.records.length')==i
            page.locator('#advance').click()
        assert page.evaluate('window.records')==[step[-1] for step in sequence]
        click('clear');page.close()
        print('PASS installed multi-screen setup and person, passport and funds continuity',route,flush=True)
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
        # Contract matrix for each offered worksheet mapping. Only the label
        # variants supplied below are tested. This is separate from the
        # human-layout simulation and from the installed permissions test.
        page.goto(url)
        for script in ['drafts.js','entry.js']:
            page.add_script_tag(content=Path('extension',script).read_text())
        contracts=page.evaluate("""() => {
          const samples={dob:'1995-01-31',passport_issue:'2023-04-12',passport_expiry:'2098-03-04',
            testdate:'2024-09-30',departure:'2025-09-01',return:'2025-09-05',start:'2028-01-14',end:'2028-02-01'};
          const entries=[];
          for(const route of Object.keys(Desk.titles)){
            const d=Desk.blank(route,true);
            for(const g of Desk.schema(d)){
              if(g.repeat)d.sections[g.id].push({});
              for(const field of g.fields){
                if(!field.aliases.length || route==='pr' && field.key!=='title')continue;
                const value=samples[field.key]||({integer:'6007',people:'2',hours:'40',score:'7.5',money:'3015.00',noc:'21232'})[field.type]||'Example';
                Desk.change(d,g,0,field.key,value);
              }
              const spec=DeskEntry.schema(d,g,0);
              if(spec.fields.length)entries.push([spec,d.sections[g.id][0]]);
            }
          }
          return entries;
        }""")
        programs={'pr':'New application','ee':'Express Entry profile','ita':'Express Entry application for permanent residence','trv':'Visitor visa'}
        sections={'setup':'Application information','eligibility':'Eligibility','person':'Personal information',
                  'passport':'Passport details','work':'Work history','study':'Education','profile':'Settlement funds',
                  'travel':'Travel history','visit':'Visit details'}
        checked={}
        for spec,values in contracts:
            key=spec['route']
            tag=('Application details' if key=='pr' else sections[spec['group']])
            doc='<header>'+('Representative PR Portal' if key=='pr' else 'APR portal')+'</header><h1>'+programs[key]+'</h1><h2>'+tag+'</h2><fieldset><legend>Entry 1</legend>'
            for dest in spec['fields']:
                name=dest['key']
                kind='date' if dest['date'] else 'text'
                doc+=f"""<label for="i-{name}">{dest['aliases'][0]}</label><input type="{kind}" id="i-{name}"><br>"""
            doc+='</fieldset>'
            page.goto('https://prson-srpel.apps.cic.gc.ca/en/rep/application/new' if key=='pr' else url)
            for dest in spec['fields']:
                name=dest['key']
                state=run()
                assert state.get('token') and any(f['key']==name for f in state['fields']),(key,name,state)
                value=values[name]
                assert run(dict(token=state['token'],key=name,value=value)).get('verified'),(key,name)
                assert page.locator('#i-'+name).input_value()==value
                checked[key]=checked.get(key,0)+1
            assert run().get('error')
        assert checked=={'pr':1,'ee':24,'ita':27,'trv':23},checked
        print('PASS fixture contract matrix, one alias per worksheet mapping',checked,flush=True)
        browser.close()
        print('PASS unauthorized steps, host, role, wrong program, protected or duplicate fields, stale approval, select and replay')
if __name__=='__main__':safety()
