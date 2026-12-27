"""Offline-only tests for the actual scripts and report from the operator ZIP.

The dedicated browser has no connection. A small bridge reproduces tab grants
for deterministic UI tests. installed_entry.py covers real extension grants.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import json, os, re, subprocess, sys
from playwright.sync_api import sync_playwright
from profile_entry import url, markup
from row_entry import fixture_url

def check_archive(z):
    names=z.namelist()
    assert len(names)==len(set(names))==25 and not z.testzip()
    assert all(n.startswith('Portal-Copilot/') and '..' not in n for n in names)
    m=json.loads(z.read('Portal-Copilot/manifest.json'))
    assert m['manifest_version']==3 and m['version']=='0.10.0'
    assert set(m['permissions'])=={'scripting','activeTab','sidePanel','clipboardWrite'}
    assert not set(m).intersection({'host_permissions','optional_host_permissions','optional_permissions',
        'externally_connectable','content_scripts','web_accessible_resources','update_url'})
    policy=m['content_security_policy']['extension_pages']
    assert "connect-src 'none'" in policy and "script-src 'self'" in policy and "form-action 'none'" in policy
    for n in names:
        if n.endswith('.js'):
            code=z.read(n).decode()
            assert not re.search(r'\b(fetch|eval|WebSocket|XMLHttpRequest|sendBeacon|requestSubmit|submit|readText)\s*\(',code),n
            assert not re.search(r'\b(localStorage|sessionStorage|indexedDB|chrome\.storage|document\.cookie)\b',code),n
    print('PASS operator permissions, local resource policy and outbound, storage, submission and clipboard-read API checks')

def row_html(form,heading,fields,person='Spouse / partner'):
    def row(number,title,pre=''):
        body='<section role="group"><h3>'+title+'</h3>'
        for key,label,fmt in fields:
            uid=key+str(number)
            body+=f'<label for="{uid}">{label}</label><input id="{uid}" placeholder="{fmt}">'
        return body+pre+'</section>'
    return ('<!doctype html>My applications<main><h1>'+form+'</h1><fieldset><legend>'+person+
            '</legend><label for="existing">Family name(s)</label><input id="existing" value="Example">'+
            row(2,heading+' – Entry 2')+row(1,heading+' #1')+
            row(3,heading+' (3)','<input value="Private Canopy">')+
            '</fieldset><button onclick="document.title=\'changed\'">Submit</button></main>')

def test():
 with TemporaryDirectory() as d,sync_playwright() as pw:
    archive=Path(d)/'operator.zip'
    subprocess.run([sys.executable,'build.py','--verification',str(archive)],check=True)
    with ZipFile(archive) as z:
        check_archive(z)
        scripts=[z.read('Portal-Copilot/'+name+'.js').decode() for name in ['target','rows','copilot']]
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    tab=browser.new_page(accept_downloads=True)
    tab.set_default_timeout(5000)
    tab.context.set_offline(True)
    html=''
    calls=[]
    def route(r):
        if r.request.url in (url,fixture_url) and r.request.method=='GET':
            r.fulfill(body=html+'<div id="portalControls"></div>',content_type='text/html; charset=utf-8')
        else:
            calls.append('blocked')
            r.abort()
    tab.route('**/*',route)
    def load(body,form='IMM 0008',answers=None):
        nonlocal html
        html=body
        tab.goto(url if form=='IMM 0008' else fixture_url)
        for script in scripts:tab.add_script_tag(content=script)
        tab.evaluate("""([form,answers])=>{
            window.IR={personName:()=> 'Private Canopy Example'};
            window.chrome ||= {};
            window.tabID=19;
            window.requests=[];
            chrome.tabs={query:async()=>[{url:location.href,id:tabID}]};
            chrome.scripting={executeScript:async req=>{
                requests.push(JSON.stringify(req.args));
                return [{documentId:'privatePage',result:await req.func(...req.args)}];
            }};
            const name='Private Canopy Example', pa='Principal applicant',sp='Spouse / partner';
            const person=form==='IMM 0008'?pa:sp;
            attachCopilot({data:{surname:'Example',given:'Private Canopy',dob:'1988-03-04'}},{
                form,person,pnp:true,opened:true,answers,roster:[{role:pa,name:person===pa?name:'Other Example'},
                    {role:sp,name:person===sp?name:'Other Example'}]});
        }""",[form,answers or []])
        tab.get_by_role('button',name='Check active form').click()
    def report():
        with tab.expect_download() as got:tab.locator('#cpDownload').click()
        assert got.value.suggested_filename=='Portal-Copilot-report.json'
        raw=got.value.path().read_text()
        assert all(x not in raw for x in ['1988','Example','Canopy','spouse','privatePage','https','surname','dob','token','passport','existing','change_me','Activity'])
        obj=json.loads(raw)
        assert set(obj)==set('version surface portal outcome matched skipped selected attempted readBack failed unconfirmed'.split())
        return obj
    pick=tab.locator('#cpPerson')
    approve=tab.locator('#authorizeEntry')
    fill=tab.locator('.entry button')
    def confirm(who='Principal applicant'):
        pick.select_option(who)
        approve.check()
        assert fill.is_enabled()
    load(markup('applicant'))
    assert approve.is_disabled()
    pick.select_option('Spouse / partner')
    assert approve.is_disabled() and fill.is_disabled() and report()['outcome']=='person_mismatch'
    confirm()
    pick.select_option('Spouse / partner')
    assert not approve.is_checked() and fill.is_disabled()
    confirm()
    tab.wait_for_function('requests.length>=2')
    assert tab.evaluate('requests.every(v=>!v.includes("Canopy")&&!v.includes("1988")&&!v.includes("Example"))')
    assert fill.is_enabled()
    tab.locator('#cpAllFields').uncheck()
    assert not approve.is_checked() and not tab.locator('[data-entry]:checked').count()
    tab.locator('[data-entry="given"]').check()
    assert tab.locator('#cpAllFields').evaluate('e=>e.indeterminate') and fill.is_disabled()
    approve.check()
    assert fill.inner_text()=='Fill 1 selected field'
    tab.locator('#given').evaluate("el=>el.replaceWith(el.cloneNode())")
    tab.get_by_text('Approval cleared.',exact=False).wait_for()
    assert not fill.count() and report()['outcome']=='changed'
    assert not tab.locator('#surname').input_value()
    print('PASS household selection, approval reset, value-free watch and automatic stale-control rejection')
    for edit in ["tabID=18","document.getElementById('mail_country').options[1].value='changed'",
                 "history.pushState({},'',location.pathname+'?change_me')"]:
        load(markup('representative'))
        confirm()
        tab.evaluate(edit)
        tab.get_by_text('Approval cleared.',exact=False).wait_for()
        assert not fill.count() and not tab.locator('#surname').input_value()
    print('PASS automatic invalidation on tab, option value and route changes')
    load(markup('applicant'))
    tab.locator('#surname').evaluate("e=>e.onchange=()=>{e.value=''}")
    confirm()
    fill.click()
    tab.get_by_text('0 of 3 read back.',exact=False).first.wait_for()
    assert 'Failed · Family name(s)' in tab.locator('#portalControls output').inner_text()
    assert not tab.locator('#given').input_value()
    result=report()
    assert result['attempted']==result['failed']==1 and result['outcome']=='partial' and result['skipped']==13
    bad=tab.evaluate("""()=>copilotReport({kind:location.href,role:'privatePage',state:'Private Canopy',failed:NaN,
        ok:1e10,skipped:{name:'secret'},selected:-3,unknown:[],url:location.href,answers:document.body.innerText})""")
    assert all(bad[k]=='unknown' for k in ('surface','portal','outcome'))
    assert sum(v for v in bad.values() if isinstance(v,int))==0
    print('PASS partial rejection stopped, failed control identified and report restricted to fixed enums and counts')
    for prefix,heading,first,second,fields in (
        ('travel','Trip',['2018-01-01','One, Canada'],['2023-03-31','Two, Peru'],
         [('departure','Date of departure','YYYY/MM/DD'),('destination','City and country','')]),
        ('personal','Activity',['2019-02','Studio One'],['2021-04','Studio Two'],
         [('from','From','YYYY/MM'),('organization','Name of employer or school','')]),
        ('addresses','Address',['2018-09','One Example Street'],['2023-01','Two Example Road'],
         [('from','From','YYYY/MM'),('address','Full address','')])):
        form='IMM 5562' if prefix=='travel' else 'IMM 5669'
        body=row_html(form,heading,fields)
        data=[dict(form=form,key=f'{prefix}.{i}.{col[0]}',value=v) for i,answer in enumerate([first,second,first]) for col,v in zip(fields,answer)]
        load(body,form,data)
        assert tab.locator('[data-entry]').count()==4
        assert not tab.locator('[data-entry*=".2."]').count()
        confirm('Spouse / partner')
        toggle=tab.locator('[data-cp-row="'+prefix+'.1"]')
        toggle.uncheck()
        assert not approve.is_checked() and tab.locator('[data-entry]:checked').count()==2
        toggle.check()
        confirm('Spouse / partner')
        fill.click()
        tab.get_by_text('4 of 4 read back.',exact=False).first.wait_for()
        for num,values in [(1,first),(2,second)]:
            for idx,field in enumerate(fields):
                expected=values[idx].replace('-','/') if not idx else values[idx]
                assert tab.locator('#'+field[0]+str(num)).input_value()==expected
                assert not tab.locator('#'+field[0]+'3').input_value()
        assert not tab.title()
        r=report()
        assert r['matched']==r['readBack']==4 and r['skipped']==2 and r['failed']==0 and r['outcome']=='read_back'
        print('PASS',prefix,'reversed numbered rows, explicit slash format, whole-row toggle, existing row skipped')
    load(body.replace('value="Example"','value="Other"'),form,data)
    confirm('Spouse / partner')
    fill.click()
    tab.get_by_text('Existing details do not match',exact=False).first.wait_for()
    assert not tab.locator('#from1').input_value() and not tab.locator('#from2').input_value()
    assert report()['outcome']=='blocked'
    load(body.replace('<h3>Address #1</h3>','<h3>Address #1</h3><fieldset><legend>Principal applicant</legend></fieldset>'),form,data)
    assert not approve.count() and report()['outcome']=='unsupported'
    load(body,form,data)
    confirm('Spouse / partner')
    tab.locator('#from2').evaluate("e=>e.onchange=()=>document.getElementById('address2').value='Preserve'")
    fill.click()
    tab.get_by_text('Stopped.',exact=False).first.wait_for()
    assert tab.locator('#address2').input_value()=='Preserve'
    assert not tab.locator('#from1').input_value()
    assert not calls
    print('PASS conflicting identity, mixed sections and mid-fill populated controls blocked, zero outside requests')
    browser.close()
if __name__=='__main__':test()
