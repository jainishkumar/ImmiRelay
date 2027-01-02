"""Candidate adapter regression tests. All pages are fulfilled locally; no IRCC connection or client data."""
from pathlib import Path
from html import escape
from playwright.sync_api import sync_playwright
import os

ROOT=Path(__file__).resolve().parents[1]
HOST='https://prson-srpel.apps.cic.gc.ca'
DRAFT='123456'
BASE='<meta charset="utf-8"><style>main,fieldset,div{padding:4px}input,label{display:block}</style>My applications'
def field(id,label,kind='text',double=False):
    return f'<div><label for="{id}">{escape(label)}</label>'+ (f'<label for="{id}">{escape(label)}</label>' if double else '')+f'<input id="{id}" type="{kind}"></div>'
def group(legend,entries): return '<fieldset><legend>'+legend+'</legend>'+entries+'</fieldset>'
def form(title,body): return BASE+'<main><h1>'+title+'</h1>'+body+'</main>'
def named_rows(form_id, heading, fields): return form(form_id, group('Principal applicant',group(heading,fields)))
FIXTURES=[
 ('IMM 0008', form('IMM 0008',group('Principal applicant',field('new_2','Given names')+field('new_1','Surname')+field('new_3','Date of birth','date'))+
     group('Spouse / partner',field('spouse_2','Given name(s)')+field('spouse_1','Family name(s)')+field('spouse_3','Birth date','date'))),
  {'Principal applicant|surname':'Example','Principal applicant|given':'Jordan','Principal applicant|dob':'1991-01-01',
   'Spouse / partner|surname':'Sample','Spouse / partner|given':'Taylor','Spouse / partner|dob':'1992-02-02'}),
 ('IMM 5406',named_rows('IMM 5406','Parent 1',field('renamed_parent_2','Full legal name')+field('renamed_parent_1','Relationship')),
  {'Principal applicant|parents.0.relationship':'Mother','Principal applicant|parents.0.name':'Fictional Parent'}),
 ('IMM 5669',named_rows('IMM 5669','Activity 1',field('renamed_history_3','Activity or job title')+field('renamed_history_2','From','month')+field('renamed_history_1','Name of employer or school')),
  {'Principal applicant|personal.0.activity':'Student','Principal applicant|personal.0.from':'2020-01','Principal applicant|personal.0.organization':'Example College'}),
 ('IMM 5562',named_rows('IMM 5562','Travel entry 1',field('changed_trip_3','Destination (city, country)')+field('changed_trip_1','Date of departure','date')+field('changed_trip_2','Date of return','date')),
  {'Principal applicant|travel.0.departure':'2024-03-01','Principal applicant|travel.0.return':'2024-03-04','Principal applicant|travel.0.destination':'Paris, France'})
]
def run():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROME') or pw.chromium.executable_path,args=['--no-sandbox'])
        ctx=browser.new_context(offline=True)
        page=ctx.new_page()
        current={'markup':''}
        unexpected=[]
        def route(r):
            if r.request.url.startswith(HOST+'/en/application/') and r.request.is_navigation_request():
                r.fulfill(body=current['markup'],content_type='text/html')
            else:
                unexpected.append(r.request.url);r.abort()
        ctx.route('**/*',route)
        def open_fixture(html,path='/en/application/case/'+DRAFT):
            current['markup']=html;page.goto(HOST+path)
            for file in ['pr-rules.js','agent.js','portal-step.js']:
                page.add_script_tag(content=(ROOT/'extension'/file).read_text())
        def step(data=None):
            return page.evaluate('a=>prStep({...a,rules:PR_ROW_RULES,limits:PRAgent.limits,vocabulary:PRAgent.vocabulary})',data or {})
        def packet(scan,answers,operation='fill',mappings=None):
            keys=[f['person']+'|'+(f['prefix']+mappings[str(i)] if f.get('caption') and mappings else f['key']) for i,f in enumerate(scan['fields'])]
            return {'token':scan['token'],'operation':operation,'answers':[answers[k] for k in keys],
                    'missing':[],'mappings':mappings or {}}
        checks=0
        for formid,html,answers in FIXTURES:
            open_fixture(html)
            scan=step()
            assert scan.get('form')==formid and scan.get('blocked')==0, scan
            expected=set(answers)
            assert {f['person']+'|'+f['key'] for f in scan['fields']}==expected,scan
            result=step(packet(scan,answers))
            assert result['changed']==len(expected) and not result.get('interrupted'),result
            result=step(packet(step(),answers,'compare'))
            assert result['matched']==len(expected) and not result['conflicts'],result
            print('PASS',formid,'reordered controls, renamed IDs, label alternatives, role scope and readback:',len(expected),'fields')
            checks+=1
        # Exact reported post-finish overlay: never interact with a dialog,
        # and only allow read-only settling of the pinned draft.
        fhtml=form('IMM 0008',group('Principal applicant',field('sn','Family name(s)'))+'<dialog open>Working…</dialog>')
        open_fixture(fhtml)
        waiting=step({'draft':DRAFT,'role':'applicant','transitionRead':True})
        assert waiting.get('code')=='transition-wait',waiting
        assert not step({'draft':DRAFT,'role':'applicant'}).get('code')
        assert not step({'draft':'999999','role':'applicant','transitionRead':True}).get('code')
        assert page.locator('dialog').is_visible()
        assert page.locator('#sn').input_value()==''
        page.locator('dialog').evaluate('(e)=>e.remove()')
        assert not step({'draft':DRAFT,'role':'applicant','transitionRead':True}).get('error')
        print('PASS transient modal: same pinned draft read-only retry, persistent/mismatched draft blocked');checks+=1
        # Screenshot regression: persistent green success announcement
        # inside the main area, with a uniquely labeled X control.
        hub='<h1>Application forms</h1><p>Category: Provincial Nominee Program (PNP)</p><p>Application status: Initiated</p><h3>Digital Forms for Provincial Nominee Program (PNP)</h3><table>'+''.join(f'<tr><td>IMM {n}</td><td>Required</td><td>{"Ready to submit" if n=="0008" else "Not started"}</td><td><button id="start{n}" type="button" onclick="window.navigated=true">{"Edit" if n=="0008" else "Start"} IMM {n}</button></td></tr>' for n in ['0008','5406','5669','5562'])+'</table><button id="finalSubmit" onclick="window.submitted=true">Submit application</button>'
        success='<div id="notice" role="alert"><strong>Success</strong><button aria-label="Close" type="button" onclick="this.parentElement.remove()">×</button><p>The application was successfully updated.</p></div>'
        open_fixture(BASE+'<main>'+success+hub+'</main>')
        scan=step({'draft':DRAFT,'role':'applicant'});assert scan.get('successNotice') and scan.get('liveHub'),scan
        assert scan['hubReady']==['IMM 0008'],scan
        assert step({'draft':DRAFT,'role':'applicant','operation':'move','token':scan['token'],'index':1}).get('code')=='transition-wait'
        assert page.locator('#notice').is_visible()
        scan=step({'draft':DRAFT,'role':'applicant'})
        got=step({'draft':DRAFT,'role':'applicant','operation':'dismissSuccess','token':scan['token']});assert got.get('dismissed'),got
        assert not page.locator('#notice').count() and not page.evaluate('!!window.navigated || !!window.submitted')
        scan=step({'draft':DRAFT,'role':'applicant'});assert not scan.get('successNotice') and scan['hubReady']==['IMM 0008'],scan
        assert [a['dest'] for a in scan['actions']]==['IMM 0008','IMM 5406','IMM 5669','IMM 5562']
        print('PASS persistent success alert: close exact toast only, verify unchanged hub and all four form links');checks+=1
        # Live overview uses required markers and implicit submit-type
        # buttons. The row status and control must be independently proven.
        variant_hub=hub.replace('<td>IMM 0008</td>','<td>* IMM 0008 (required)</td>').replace('<td>IMM 5406</td>','<td>* IMM 5406 (required)</td>').replace('id="start5406" type="button"','id="start5406" aria-label="Start Additional Family Information (IMM 5406)"').replace('>Start IMM 5406</button>','>Start<br>IMM 5406</button>').replace('>Start IMM 5669</button>','>Start</button>')
        open_fixture(BASE+'<main>'+variant_hub+'</main>')
        scan=step({'draft':DRAFT,'role':'applicant'});assert scan['hubReady']==['IMM 0008'],scan
        assert [a['dest'] for a in scan['actions']]==['IMM 0008','IMM 5406','IMM 5669','IMM 5562'],scan
        assert step({'draft':DRAFT,'role':'applicant','operation':'move','token':scan['token'],'index':1}).get('moved')
        assert page.evaluate('!!window.navigated && !window.submitted')
        print('PASS required row markers, generic row-scoped Start, accessible form caption and implicit button type; exact digital form only');checks+=1
        # The status should remain readable with a disabled or missing action.
        open_fixture(BASE+'<main>'+hub.replace('id="start0008"','id="start0008" disabled').replace('id="start5406"','id="start5406" disabled')+'</main>')
        sc=step({'draft':DRAFT,'role':'applicant'});assert sc['liveHub'] and sc['hubReady']==['IMM 0008'],sc
        assert [a['dest'] for a in sc['actions']]==['IMM 5669','IMM 5562'],sc
        page.locator('#start5406').evaluate('e=>e.disabled=false')
        sc=step({'draft':DRAFT,'role':'applicant'});assert 'IMM 5406' in [a['dest'] for a in sc['actions']],sc
        print('PASS Ready status independent of disabled edit; delayed next Start becomes uniquely available');checks+=1
        for suspect in [
            hub.replace('id="start5406"','id="start5406" aria-label="Start IMM 5669"'),
            hub.replace('>Start IMM 5406</button>','>Start IMM 5406</button><button>Start IMM 5406</button>'),
            hub.replace('>Start IMM 5406</button>','>Start IMM 5406</button>').replace('id="start5406" type="button"','id="start5406" type="button" formaction="/submission"'),
            hub.replace('<button id="start5406" type="button" onclick="window.navigated=true">Start IMM 5406</button>','<a href="/en/application/case/999999/imm5406">Start IMM 5406</a>')
        ]:
            open_fixture(BASE+'<main>'+suspect+'</main>')
            sc=step({'draft':DRAFT,'role':'applicant'})
            assert sc['liveHub'] and 'IMM 5406' not in [a['dest'] for a in sc['actions']],sc
            assert not page.evaluate('!!window.navigated || !!window.submitted')
        print('PASS conflicting accessible name, duplicate form action, unsafe submit target and cross-draft anchor excluded');checks+=1
        # Reconstruct the observed responsive live overview with hidden
        # copies, exact required marker cells and implicit submit buttons.
        alternate=hub.split('<table>',1)[1].split('</table>',1)[0].replace('Ready to submit','There is no data to display').replace('Not started','There is no data to display')
        alternate=alternate.replace('id="start','disabled id="hidden')
        responsive=variant_hub.replace('</table>','</table><table style="display:none">'+alternate+'</table><table style="display:none">'+alternate.replace('id="hidden','id="hidden2')+'</table>',1)
        open_fixture(BASE+'<main>'+responsive+'</main>')
        sc=step({'draft':DRAFT,'role':'applicant'});assert sc['liveHub'] and [a['dest'] for a in sc['actions']]==['IMM 0008','IMM 5406','IMM 5669','IMM 5562'],sc
        assert sc['hubDiagnostics']['IMM 5406']['reason']=='available'
        assert step({'draft':DRAFT,'role':'applicant','operation':'move','token':sc['token'],'index':1}).get('moved')
        assert page.evaluate('!!window.navigated && !window.submitted')
        print('PASS actual-layout responsive copies and implicit Start/Edit controls are isolated from hidden duplicate rows');checks+=1
        # Temporary visible empty responsive row is ignored only if it has
        # explicit no-data status and no enabled control.
        placeholder='<table><tr><td>* IMM 5406 (required)</td><td>There is no data to display</td><td><button disabled>Start IMM 5406</button></td></tr></table>'
        open_fixture(BASE+'<main>'+hub+placeholder+'</main>')
        sc=step({'draft':DRAFT,'role':'applicant'});assert sc['liveHub'] and sc['hubDiagnostics']['IMM 5406']['reason']=='available',sc
        open_fixture(BASE+'<main>'+hub+placeholder.replace('disabled','')+'</main>')
        assert step({'draft':DRAFT,'role':'applicant'}).get('error')
        print('PASS explicit inert placeholder is ignored; an enabled alternative row is ambiguous');checks+=1
        # An accessible icon-only control needs a complete matching form
        # name; a hidden/contradictory or generic label is not enough.
        icon=hub.replace('id="start5406" type="button"','id="start5406" type="button" aria-label="Start IMM 5406"').replace('>Start IMM 5406</button>','><svg width="18" height="18" aria-hidden="true"><circle cx="9" cy="9" r="3"/></svg></button>')
        open_fixture(BASE+'<main>'+icon+'</main>')
        sc=step({'draft':DRAFT,'role':'applicant'});assert sc['hubDiagnostics']['IMM 5406']['reason']=='available',sc
        assert step({'draft':DRAFT,'role':'applicant','operation':'move','token':sc['token'],'index':1}).get('moved')
        open_fixture(BASE+'<main>'+icon.replace('aria-label="Start IMM 5406"','aria-label="Start"')+'</main>')
        sc=step({'draft':DRAFT,'role':'applicant'});assert sc['hubDiagnostics']['IMM 5406']['reason']=='unrecognized',sc
        print('PASS icon-only exact accessible form action supported; unlabeled generic icon rejected');checks+=1
        # Refresh approval is a read-only capability, tied to a verified
        # completed form and exact next row. No clicks occur when issued.
        stalled=hub.replace('id="start5406"','id="start5406" disabled')
        open_fixture(BASE+'<main>'+stalled+'</main>')
        sc=step({'draft':DRAFT,'role':'applicant'});assert sc['hubRefreshSafe'] and sc['hubDiagnostics']['IMM 5406']['reason']=='disabled',sc
        proof={'draft':DRAFT,'role':'applicant','operation':'prepareHubRefresh','token':sc['token'],'nextForm':'IMM 5406','completedForms':['IMM 0008']}
        assert step(proof).get('refreshAllowed')
        assert not page.evaluate('!!window.navigated || !!window.submitted')
        # Guard rejects stale token, mismatched draft, unverified completion,
        # editable or selected file controls, conflicting and form-associated actions.
        for markup,extra in [
            (stalled,{'completedForms':['IMM 5669']}),
            (stalled,{'draft':'999999'}),
            (stalled+'<input type="text" value="unsaved">',{}),
            (stalled+'<form><button>Other action</button></form>',{}),
            (hub.replace('>Start IMM 5406</button>','>Start IMM 5406</button><button>Start IMM 5406</button>'),{}),
            (hub.replace('>Start IMM 5406</button>','>Start IMM 5406</button>').replace('id="start5406" type="button"','id="start5406" type="submit" form="unsafe"')+'<form id="unsafe" action="/submission"></form>',{})
        ]:
            open_fixture(BASE+'<main>'+markup+'</main>')
            sc=step({'draft':DRAFT,'role':'applicant'})
            if sc.get('token'):
                result=step({**proof,'token':sc['token'],**extra})
                assert not result.get('refreshAllowed'),result
            assert not page.evaluate('!!window.navigated || !!window.submitted')
        print('PASS refresh guard verifies completed status, clean overview, unique stalled action and same draft; unsafe routes never clicked');checks+=1
        # A warning, confirmation, altered message or foreign draft remains protected.
        for markup in [success.replace('was successfully updated.','could not be updated.'),success+'<div role="alert">Check your answers before continuing.</div>',success+'<dialog open>Leave page? Unsaved changes.</dialog>']:
            open_fixture(BASE+'<main>'+markup+hub+'</main>')
            scan=step({'draft':DRAFT,'role':'applicant'});assert scan.get('error'),scan
            assert page.locator('#notice').is_visible() and not page.evaluate('!!window.navigated || !!window.submitted')
        open_fixture(BASE+'<main>'+success+hub+'</main>')
        assert step({'draft':'999999','role':'applicant','transitionRead':True}).get('error')
        assert page.locator('#notice').is_visible()
        print('PASS unknown warning, Leave dialog and different draft never dismissed');checks+=1
        # A live masked DOB may expose the same caption twice; only identical labels are accepted.
        dob=field('fresh_dob','Date of birth (YYYY/MM/DD)',double=True).replace('type="text"','type="text" placeholder="YYYY/MM/DD" value="____/__/__"')
        open_fixture(form('Your profile','<p>Principal applicant</p>'+dob),'/en/application/profile/'+DRAFT)
        scan=step();assert scan.get('blocked')==0 and scan['fields'][0]['key']=='dob',scan
        result=step(packet(scan,{'Principal applicant|dob':'1990-03-15'})); assert result['changed']==1,result
        assert page.locator('#fresh_dob').input_value()=='1990/03/15'
        print('PASS duplicated identical DOB labels and correct masked formatting');checks+=1
        # Active dependant editor duplicated visible ID: refuse rather than pick first.
        open_fixture(form('Your profile','<p>Principal applicant</p>'+dob+group('Add spouse or dependent information',dob)),'/en/application/profile/'+DRAFT)
        assert 'Duplicate visible control' in step().get('error','')
        assert page.locator('#fresh_dob').count()==2
        assert page.locator('#fresh_dob').first.input_value()=='____/__/__'
        print('PASS ambiguous principal/dependant DOB is stopped');checks+=1
        # Different labels on the same field are not considered equivalent.
        open_fixture(form('Your profile','<p>Principal applicant</p>'+field('mixed','Family name(s)')+'<label for="mixed">Given name(s)</label>'),'/en/application/profile/'+DRAFT)
        assert step().get('error')
        print('PASS inconsistent visible labels abstain');checks+=1
        # Paraphrase recognized via bundled vocabulary, not arbitrary ID.
        open_fixture(form('IMM 0008',group('Principal applicant',field('renamed','Last name on passport'))))
        scan=step();assert scan.get('blocked')==0,scan
        f=scan['fields'][0]; assert f.get('caption')
        mapped=page.evaluate('f=>PRAgent.predict(f).auto',f)
        assert mapped=='surname',mapped
        r=step(packet(scan,{'Principal applicant|surname':'Example'},mappings={'0':mapped}))
        assert r['changed']==1,r
        print('PASS safe caption paraphrase auto-mapping');checks+=1
        # Unknown field stays blocked before entry.
        open_fixture(form('IMM 0008',group('Principal applicant',field('known','Surname')+field('unknown','Mystery legal certification field'))))
        scan=step();assert scan.get('blocked')==1,scan
        r=step(packet(scan,{'Principal applicant|surname':'Example'}))
        assert r.get('error') and not page.locator('#known').input_value()
        print('PASS new unsupported question prevents writes');checks+=1
        # Changing a visible field, even with the same apparent target, invalidates the scan.
        open_fixture(form('IMM 0008',group('Principal applicant',field('some_id','Surname'))))
        scan=step();page.locator('#some_id').evaluate("e=>e.id='changed_after_scan'")
        r=step(packet(scan,{'Principal applicant|surname':'Example'}))
        assert r.get('error') and not page.locator('#changed_after_scan').input_value()
        print('PASS stale scan rejected after live layout drift');checks+=1
        # The new case prefix must neither permit submitted routes nor cross-draft navigation.
        html=form('Your application','<a href="/en/application/imm0008/'+DRAFT+'">IMM 0008</a>'+
                  '<a href="/en/application/case/999999/imm0008">IMM 0008</a>'+
                  '<a href="/en/application/case/'+DRAFT+'/submission">IMM 5406</a>')
        open_fixture(html)
        assert 'still loading' in step().get('error',''), 'Generic live case headings cannot authorize form navigation'
        linkhub=hub.replace('<button id="start0008" type="button" onclick="window.navigated=true">Edit IMM 0008</button>',
                            '<a href="/en/application/case/'+DRAFT+'/imm0008/page2">Edit IMM 0008</a>')
        linkhub=linkhub.replace('<button id="start5406" type="button" onclick="window.navigated=true">Start IMM 5406</button>',
                               '<a href="/en/application/case/999999/imm5406">Start IMM 5406</a>')
        open_fixture(BASE+'<main>'+linkhub+'</main>')
        s=step();assert s['draft']==DRAFT and {a['dest'] for a in s['actions']}=={'IMM 0008','IMM 5669','IMM 5562'},s
        open_fixture(html,'/en/application/case/'+DRAFT+'/submission')
        assert step().get('error')
        print('PASS verified overview and same-draft links only; generic live hub, protected submission and cross-draft links denied');checks+=1
        # Observed IRCC travel page uses pageId only, with a submit-type
        # Save and continue button. Never treat general submission as save.
        travel=form('Supplementary information - Your travels',
            group('Principal applicant',group('Trip 1',field('live_trip','Destination (city, country)')))+
            '<button type="submit">Save and continue</button><button type="submit">Submit application</button>')
        path='/en/application/case/'+DRAFT+'/imm5562?pageId=page2'
        open_fixture(travel,path)
        scan=step();assert scan.get('form')=='IMM 5562' and scan.get('blocked')==0,scan
        assert len(scan['actions'])==1 and scan['actions'][0]['kind']=='save',scan
        for suffix in ['&submit=true','&pageId=page3','&documentId=123','&formId=123']:
            open_fixture(travel,path+suffix);assert step().get('error'),suffix
        print('PASS verified travel route, exact save control, rejected unexpected query and submission');checks+=1
        # Actual IMM 0008 page2: application-level fields without a role
        # fieldset, no-type Save button, dependent city menu, province code.
        details=form('Generic application form for Canada (IMM 0008)',
            '<h2>Application details</h2>'+
            '<label for="corr5">Correspondence</label><select id="corr5" disabled><option value="0: null">Select</option><option selected value="1: 01">English</option><option value="2: 02">French</option></select>'+
            '<label for="lang5">Interview</label><select id="lang5"><option value="0: null">Select</option><option value="123: 001">English</option></select>'+
            '<label for="int5">Interpreter requested</label><select id="int5"><option value="0: null">Select</option><option value="1: true">Yes</option><option value="2: false">No</option></select>'+
            '<label for="prov5">Province/Territory</label><select id="prov5"><option value="0: null">Select</option><option value="9: 06">ON</option></select>'+
            '<label for="city5">City/Town</label><select id="city5"></select>'+
            '<button>Save and continue</button><button>Submit application</button>'+
            '<script>document.getElementById("prov5").addEventListener("change",()=>{const c=document.getElementById("city5");c.disabled=false;c.add(new Option("Select","0: null"));c.add(new Option("Hamilton, ON","14: 448"));});</script>')
        # Reported regression: Angular first renders the exact header and
        # "Application details", before any input. Never call it the hub.
        page2='/en/application/case/'+DRAFT+'/imm0008/page2'
        for empty in [form('Generic application form for Canada (IMM 0008)','<h2>Application details</h2>'),
                      form('Application details',''),
                      form('Generic application form for Canada (IMM 0008)','<h2>Application details</h2><label for="corr5">Correspondence</label><select id="corr5"><option>English</option></select>')]:
            open_fixture(empty,page2)
            pending=step({'draft':DRAFT,'role':'applicant','transitionRead':True})
            assert 'still loading' in pending.get('error','') and not pending.get('liveHub'),pending
        open_fixture(BASE+'<main>'+hub+'</main>',page2)
        wrong=step({'draft':DRAFT,'role':'applicant','transitionRead':True})
        assert 'still loading' in wrong.get('error','') and not wrong.get('liveHub'),wrong
        print('PASS heading-only, partial controls and stale overview DOM on IMM 0008 page2 never become a hub');checks+=1
        open_fixture(details,'/en/application/case/'+DRAFT+'/imm0008/page2')
        a={'Principal applicant|correspondence_lang':'English','Principal applicant|interview_lang':'English',
           'Principal applicant|interpreter_requested':'No','Principal applicant|intended_province':'Ontario','Principal applicant|intended_city':'Hamilton'}
        scan=step();assert scan['blocked']==0 and scan['regionWaiting'] and scan['waitTrigger']=='intended_province',scan
        res=step(packet(scan,a));assert res['changed']==1 and res['rescan'] and page.locator('#prov5').input_value()=='9: 06',res
        scan=step();assert not scan['regionWaiting'] and len(scan['fields'])==5,scan
        res=step(packet(scan,a));assert res['changed']==3 and res['matched']==2 and res['inherited']==[0],res
        proof=step(packet(step(),a,'compare'));assert proof['matched']==5 and len(proof['adapted'])>=2,proof
        scan=step();assert len(scan['actions'])==1 and scan['actions'][0]['kind']=='save',scan
        assert page.locator('#corr5').is_disabled() and page.locator('#corr5').input_value()=='1: 01'
        print('PASS exact live IMM 0008 select codes, inherited disabled English, dynamic city, five verified answers, exact save only');checks+=1
        # Wrong province suffix must not be silently adopted.
        open_fixture(details.replace("Hamilton, ON","Hamilton, BC"),'/en/application/case/'+DRAFT+'/imm0008/page2')
        res=step(packet(step(),a));assert res['rescan'],res
        scan=step();res=step(packet(scan,a));assert res['blank'] and res['changed']==0,res
        print('PASS incompatible city/province combination is not guessed');checks+=1
        # Live IMM 0008 contact structure: Angular renders the form heading
        # before controls, and a verified "Alternate Telephone Number" group
        # used to be mistaken for a different person.
        cpath='/en/application/case/'+DRAFT+'/imm0008/page4'
        chead='Generic application form for Canada (IMM 0008)'
        open_fixture(form(chead,'<h2>Contact information</h2>'),cpath)
        assert 'still loading' in step().get('error','')
        print('PASS heading-only contact page requests bounded read-only recovery, not manual entry');checks+=1
        open_fixture(form(chead,'<h2>Personal details</h2>'),'/en/application/case/'+DRAFT+'/imm0008/page3')
        assert 'still loading' in step().get('error','')
        print('PASS first reported Personal details heading-only pause is retryable');checks+=1
        def radio_pair(name,id1,id2,labels=('Yes','No'),checked='',disabled=False):
            return ''.join(f'<input type="radio" name="{name}" id="{i}" '+('checked ' if i==checked else '')+('disabled ' if disabled else '')+f'><label for="{i}">{escape(l)}</label>' for i,l in zip((id1,id2),labels))
        def dropdown(id,label,options,selected='',disabled=False):
            return f'<label for="{id}">{label}</label><select id="{id}" '+('disabled' if disabled else '')+'>'+''.join(f'<option value="{v}" '+('selected' if v==selected else '')+f'>{escape(l)}</option>' for v,l in options)+'</select>'
        def locked(id,label,value=''):
            return field(id,label).replace('type="text"',f'type="text" disabled value="{escape(value)}"')
        def phone_fields(prefix,radio_name,r1,r2,legend,typ=True):
            return '<fieldset><legend class="visually-hidden">'+legend+'</legend><div><span>'+legend+'</span>'+radio_pair(radio_name,r1,r2,('Canada/US','Other'))+'</div>'+(
            dropdown(prefix+'Type','Type',[('','Select'),('C','Cellular'),('B','Business')]) if typ else '')+field(prefix+'CountryCode','Country Code')+field(prefix+'Number','No.')+field(prefix+'Extension','Ext.')+'<button type="submit">Clear section</button></fieldset>'
        contact=form(chead,'<h2>Contact information</h2>'+group('Current Mailing Address',
            locked('mailingPOBox','P.O. Box')+locked('MailingAptUnit','Apt./Unit','20')+locked('MailingStreetNum','Street no.','500')+
            locked('MailingStreetName','Street Name','Example Road')+locked('MailingCityTown','City/Town','Hamilton')+
            dropdown('MailingCountry','Country',[('','Select'),('CA','Canada')],'CA',True)+
            dropdown('MailingProvinceState','Province/State',[('','Select'),('ON','ON')],'ON',True)+locked('MailingPostalCode','Postal Code','A1A 1A1')+locked('MailingDistrict','District'))+
            '<fieldset><div><span>Residential address same as mailing address?</span>'+radio_pair('radio-same-address','yes','no',checked='yes',disabled=True)+'</div></fieldset>'+
            phone_fields('Primary','primaryPhone','primaryNA','primaryOther','Primary Telephone Number')+
            phone_fields('Alternate','altPhone','altNA','altOther','Alternate Telephone Number')+
            phone_fields('Fax','faxNum','faxNA','faxOther','Fax Number',False)+
            '<fieldset><div><span>Do you want us to contact you using the email address used for this account?</span>'+radio_pair('emailContact','contactYes','contactNo')+'</div></fieldset>'+
            '<div id="emailPlaceholder"></div><button id="saveContact" disabled>Save and continue</button><button type="submit">Submit application</button>'+
            '<script>document.getElementById("primaryNA").addEventListener("change",()=>{const e=document.getElementById("PrimaryCountryCode");e.value="1";e.disabled=true;});document.getElementById("contactNo").addEventListener("change",()=>{document.getElementById("emailPlaceholder").innerHTML=\'<fieldset><legend>If not, please provide the email address we can use to contact you.</legend><label for="Email">Email</label><input id="Email" type="email"></fieldset>\';document.getElementById("Email").addEventListener("input",()=>{document.getElementById("saveContact").disabled=false;});});</script>')
        # IRCC applies a display mask immediately at input (no validation error).
        contact=contact.replace('</main>','<script>document.getElementById("PrimaryNumber").addEventListener("input",e=>{const d=e.target.value.replace(/[^0-9]/g,"");if(d.length===10)e.target.value=d.slice(0,3)+"-"+d.slice(3,6)+"-"+d.slice(6);});</script></main>')
        contact_answers={'mail_box':'','mail_unit':'20','mail_no':'500','mail_street':'Example Road','mail_city':'Hamilton','mail_country':'Canada','mail_region':'Ontario','mail_postal':'A1A 1A1','mail_district':'','res_same':'Yes','phone_region':'Canada/US','phone_type':'Cellular','phone_country_code':'1','phone_local_number':'5551234567','phone_extension':'','alternate_region':'','alternate_type':'','alternate_country_code':'','alternate_number':'','alternate_extension':'','fax_region':'','fax_country_code':'','fax_number':'','fax_extension':'','email_contact_answer':'No','email':'qa@example.invalid'}
        answers={'Principal applicant|'+k:v for k,v in contact_answers.items()}
        open_fixture(contact,cpath)
        sc=step();assert sc['blocked']==0 and len(sc['fields'])==25,sc
        for attempt in range(6):
            sc=step()
            res=step(packet(sc,answers))
            assert not res.get('interrupted') and not res['blank'] and not res['conflicts'],res
            if not res.get('layoutChanged'):break
        else:raise AssertionError('Contact conditional fields did not settle')
        sc=step();assert sc['blocked']==0 and len(sc['fields'])==26,sc
        proof=step(packet(sc,answers,'compare'));assert proof['matched']==14 and not proof['conflicts'] and not proof['blank'],proof
        assert page.locator('#PrimaryCountryCode').input_value()=='1' and page.locator('#PrimaryCountryCode').is_disabled()
        assert page.locator('#Email').input_value()=='qa@example.invalid'
        assert page.locator('#PrimaryNumber').input_value()=='555-123-4567'
        phone_i=next(i for i,f in enumerate(sc['fields']) if f['key']=='phone_local_number')
        assert phone_i in proof['adapted'],proof
        # Resume an already masked number without altering it.
        res=step(packet(step(),answers))
        assert not res.get('interrupted') and not res['conflicts'] and res['changed']==0,res
        # A changed digit is a real conflict; don't accept it as formatting.
        page.locator('#PrimaryNumber').fill('555-123-4568')
        res=step(packet(step(),answers))
        assert res['conflicts'] and res['changed']==0,res
        assert page.locator('#PrimaryNumber').input_value()=='555-123-4568'
        print('PASS masked number resumes with preserved digits; wrong digit is rejected without overwrite');checks+=1
        assert page.locator('#AlternateNumber').input_value()=='' and page.locator('#FaxNumber').input_value()==''
        assert len(sc['actions'])==1 and sc['actions'][0]['kind']=='save',sc
        print('PASS exact contact structure, inherited mailing data, optional alternate/fax, country-code and email redraw, read-back; no submit action');checks+=1
        # A mask that changes a digit must stop subsequent writes.
        wrong_mask=contact.replace('d.slice(6);','d.slice(6,9)+"8";')
        open_fixture(wrong_mask,cpath)
        for attempt in range(6):
            res=step(packet(step(),answers))
            if res.get('rejected') is not None:break
            assert res.get('layoutChanged'),res
        else:raise AssertionError('Wrong-digit readback was not refused')
        assert res['rejection']=='readback' and page.locator('#PrimaryNumber').input_value()=='555-123-4568',res
        assert not page.locator('#contactNo').is_checked()
        print('PASS post-write digit mismatch stops before subsequent fields');checks+=1
        # Unknown controls may not be treated as alternate/optional just
        # because they are on the verified contact route.
        open_fixture(contact.replace('</main>',field('unknownContact','Additional personal declaration code')+'</main>'),cpath)
        sc=step();assert sc['blocked']>0,sc
        res=step(packet(sc,answers));assert res.get('error') and page.locator('#PrimaryNumber').input_value()==''
        print('PASS unrecognized extra contact field stops; known fields untouched');checks+=1
        # Coded country names and a real field length limit.
        passport=form('Generic application form for Canada (IMM 0008)',
            '<h2>Passport</h2><label for="passportNumber">Passport/Travel document number</label><input id="passportNumber" maxlength="9">'+
            '<label for="countryOfIssue">Country of issue</label><select id="countryOfIssue"><option value="">Select</option><option value="18: 356">IND (India)</option></select>'+
            '<label for="issueDate">Issue date (YYYY/MM/DD)</label><input id="issueDate" placeholder="YYYY/MM/DD">'+
            '<label for="expiryDate">Expiry date (YYYY/MM/DD)</label><input id="expiryDate" placeholder="YYYY/MM/DD"><button>Save and continue</button>')
        open_fixture(passport,'/en/application/case/'+DRAFT+'/imm0008/page5')
        p={'Principal applicant|passport':'X12345678','Principal applicant|passport_country':'India','Principal applicant|passport_issue':'2022-01-01','Principal applicant|passport_expiry':'2032-01-01'}
        scan=step();assert scan['blocked']==0 and len(scan['fields'])==4,scan
        too_long=dict(p);too_long['Principal applicant|passport']='X123456789'
        res=step(packet(scan,too_long));assert res['limitFailures'] and res['changed']==0,res
        res=step(packet(step(),p));assert res['changed']==4 and len(res['adapted'])==3,res
        assert page.locator('#countryOfIssue').input_value()=='18: 356'
        assert page.locator('#passportNumber').input_value()=='X12345678'
        assert step(packet(step(),p,'compare'))['matched']==4
        print('PASS coded issuing country, exact date masks, and refuses an overlength ID without truncation');checks+=1
        # Actual IMM 0008 page7: verified principal-only route and the two
        # education/occupation fieldsets. IDs can change; exact labels and
        # groups must still agree. Unknown extras stop before any writes.
        education=form('Generic application form for Canada (IMM 0008)',
            '<h2>Education/occupation detail</h2>'+group('Education information',
            '<label for="educationLevel">Highest level of education</label><select id="educationLevel" aria-required="true"><option value="0: null">Select</option><option value="7: B">Bachelor’s Degree</option><option value="8: M">Master’s Degree</option></select>'+field('numberOfYear','Number of years of education in total'))+
            group('Occupation information',field('currentOccupation','Current occupation')+field('intendedOccupation','Intended occupation'))+'<button>Save and continue</button>')
        edpath='/en/application/case/'+DRAFT+'/imm0008/page7'
        ed={'Principal applicant|education_level_choice':'Bachelor’s Degree','Principal applicant|education_total_years':'17','Principal applicant|occupation':'Example Assistant','Principal applicant|intended_occupation':'Example Technician'}
        for html in (education,education.replace('Bachelor’s Degree',"Bachelor's Degree").replace('educationLevel','renamed_level').replace('numberOfYear','renamed_years').replace('currentOccupation','renamed_current').replace('intendedOccupation','renamed_intended')):
            open_fixture(html,edpath)
            scan=step();assert scan['blocked']==0 and len(scan['fields'])==4,scan
            res=step(packet(scan,ed));assert res['changed']==4,res
            assert step(packet(step(),ed,'compare'))['matched']==4
        print('PASS actual education and occupation section, coded choices and all renamed IDs');checks+=1
        open_fixture(education.replace('</main>',field('extra','Unknown legal declaration')+'</main>'),edpath)
        scan=step();assert scan['blocked']>0,scan
        res=step(packet(scan,ed));assert res.get('error') and not page.locator('#numberOfYear').input_value(),res
        print('PASS extra unknown education control prevents all writes');checks+=1
        open_fixture(education.replace('Number of years of education in total','Other unspecified years'),edpath)
        assert 'Education/occupation controls' in step().get('error','')
        print('PASS missing education mapping is identified by section and never guessed');checks+=1
        # Live language fieldsets and nested custom radio, including a moved
        # section, renamed IDs, and heading drift with invariant question/group content.
        lang=form('Generic application form for Canada (IMM 0008)',
            '<h2>Language detail</h2>'+group('Native language/mother tongue','<label for="nativeLanguage">Native language/mother tongue</label><select id="nativeLanguage" required><option value="0: null">Select</option><option value="42: lang">Gujarati</option></select>')+
            group('Are you able to communicate in English and/or French?', '<label for="language">Language</label><select id="language" required><option value="0: null">Select</option><option value="1: en">English</option><option value="2: fr">French</option><option value="3: both">Both</option><option value="4: neither">Neither</option></select>')+
            '<fieldset><div><span>Have you taken a test from a designated testing agency to assess your English or French skills?</span></div><input type="radio" id="testing-yes" name="testing" required><label for="testing-yes">Yes</label><input type="radio" id="testing-no" name="testing" required><label for="testing-no">No</label></fieldset><button>Save and continue</button>')
        langanswers={'Principal applicant|mother_tongue':'Gujarati','Principal applicant|language_ability':'English','Principal applicant|language_test_answer':'Yes'}
        for html,route in [(lang,'page8'),(lang.replace('Language detail','Language proficiency').replace('nativeLanguage','newNative').replace('testing-yes','changedYes').replace('testing-no','changedNo'),'page12')]:
            open_fixture(html,'/en/application/case/'+DRAFT+'/imm0008/'+route)
            sc=step();assert sc.get('blocked')==0 and len(sc.get('fields',[]))==3,(route,sc)
            res=step(packet(sc,langanswers));assert res['changed']==3,res
            assert step(packet(step(),langanswers,'compare'))['matched']==3
        print('PASS real language fields and nested radio; moved page, renamed IDs and heading recovery');checks+=1
        dep_path='/en/application/case/'+DRAFT+'/imm0008/dependant/'+'a'*24
        listed=[{'role':'Principal applicant','given':'Jordan','surname':'Example','dob':'1990-01-02'},{'role':'Spouse / partner','given':'Taylor','surname':'Sample','dob':'1991-03-04','relation':'Spouse','accompanying':'Yes'}]
        dep_roster=form('Generic application form for Canada (IMM 0008)','<h2>Dependants</h2><table><thead><tr><th>Family name(s)</th><th>Given name(s)</th><th>Date of birth</th><th>Status</th><th>Actions</th></tr></thead><tbody><tr><td>Sample</td><td>Taylor</td><td>1991/03/04</td><td>Complete</td><td><a href="'+dep_path+'" aria-label="Edit Taylor Sample">Edit</a></td></tr></tbody></table><button>Complete and return to application</button><button>Submit application</button>')
        open_fixture(dep_roster,'/en/application/case/'+DRAFT+'/imm0008/page9')
        sc=step({'roster':listed});assert sc.get('depRoster') and [x['kind'] for x in sc['actions']]==['person'],sc
        completed={'roster':listed,'completedPeople':['IMM 0008|Spouse / partner']}
        sc=step(completed);assert [x['kind'] for x in sc['actions']]==['person','finish'] and sc['rosterPeople']==[{'role':'Spouse / partner','status':'complete'}],sc
        assert sc['actions'][0]['owner']=='Spouse / partner' and sc['actions'][0]['targetPath']==dep_path,sc
        missing=dep_roster.replace('<td>Complete</td>','<td>Missing Information</td>').replace('<button>Complete and return to application','<button disabled>Complete and return to application')
        open_fixture(missing,'/en/application/case/'+DRAFT+'/imm0008/page9')
        sc=step(completed);assert [x['kind'] for x in sc['actions']]==['person'] and sc['rosterPeople'][0]['status']=='incomplete',sc
        # A routed anchor must invoke its existing click handler rather than
        # forcing a full-document navigation or bypassing the portal router.
        page.locator('a[aria-label="Edit Taylor Sample"]').evaluate("e=>e.addEventListener('click',event=>{event.preventDefault();window.routerClick=(window.routerClick||0)+1})")
        sc=step(completed)
        r=step({**completed,**packet(sc,{},'move'),'allowSave':True,'index':0})
        assert r.get('moved') and page.evaluate('window.routerClick')==1,r
        assert page.url.endswith('/imm0008/page9')
        print('PASS real routed anchor click, stale completed-person flag, and default-type finish gate');checks+=1
        open_fixture(dep_roster.replace('1991/03/04','1991/03/05'),'/en/application/case/'+DRAFT+'/imm0008/page9')
        assert step({'roster':listed}).get('error')
        open_fixture(dep_roster.replace(dep_path,dep_path.replace(DRAFT,'999999')),'/en/application/case/'+DRAFT+'/imm0008/page9')
        assert step({'roster':listed}).get('error')
        print('PASS verified dependant person route and draft-only finish, rejects wrong date, incomplete row and foreign draft');checks+=1
        personal_dep=form('Generic application form for Canada (IMM 0008)', '<h2>Dependant</h2><h3>Personal Details</h3>'+group('Will this dependant accompany the principal applicant to Canada?', '<input type="radio" name="accompany" id="dependantDetailsForm-accompanyingPA-yes" checked disabled><label for="dependantDetailsForm-accompanyingPA-yes">Yes</label><input type="radio" name="accompany" id="dependantDetailsForm-accompanyingPA-no" disabled><label for="dependantDetailsForm-accompanyingPA-no">No</label>')+group('Relationship to principal applicant','<label for="dependantDetailsForm-relationshipToPA">Relationship type</label><select id="dependantDetailsForm-relationshipToPA" disabled><option selected>Spouse</option></select>')+field('personalDetailsForm-familyName','Family name(s)').replace('type="text"','type="text" disabled value="Sample"')+field('personalDetailsForm-givenName','Given name(s)').replace('type="text"','type="text" disabled value="Taylor"')+group('Birth information',field('personalDetailsForm-dob','Date of birth (YYYY/MM/DD)').replace('type="text"','type="text" disabled value="1991/03/04" placeholder="YYYY/MM/DD"'))+'<button type="submit">Continue</button>')
        open_fixture(personal_dep,dep_path)
        scope={'roster':listed,'owner':'Spouse / partner','ownerPath':dep_path}
        sc=step(scope);assert sc.get('sectionOwner')=='Spouse / partner' and sc['blocked']==0,sc
        locked_dep_answers={'Spouse / partner|surname':'Sample','Spouse / partner|given':'Taylor','Spouse / partner|dob':'1991-03-04'}
        res=step({**scope,**packet(sc,locked_dep_answers,'compare')});assert res['matched']==3 and len(res['inherited'])==3,res
        open_fixture(personal_dep.replace('1991/03/04','1991/03/05'),dep_path);assert step(scope).get('error')
        open_fixture(personal_dep.replace('<option selected>Spouse</option>','<option selected>Child</option>'),dep_path);assert step(scope).get('error')
        print('PASS verified locked spouse identity, inherited answers and relationship discrepancy stops');checks+=1
        # Model the real focus lifecycle: a field's DOM value is distinct
        # from a form model committed on blur. Earlier fixtures only checked
        # the immediate DOM value, which could conceal a discarded save.
        height=group('Physical characteristics',field('personalDetailsForm-heightInCM','Height (in cm)').replace('type="text"','type="text" onfocus="this.dataset.focused=1" onblur="if(this.dataset.focused)this.dataset.committed=this.value"'))
        lifecycle=personal_dep.replace('<button type="submit">Continue</button>',height+'''<button type="submit" onclick="document.body.dataset.saved=document.querySelector('#personalDetailsForm-heightInCM').dataset.committed||''">Continue</button><button>Save and continue</button>''')
        open_fixture(lifecycle,dep_path)
        sc=step(scope);assert sc['depSection']=='personal' and not sc['personTerminal'] and len(sc['actions'])==1,sc
        answers={**locked_dep_answers,'Spouse / partner|height':'160'}
        res=step({**scope,**packet(sc,answers)});assert res['changed']==1,res
        assert page.locator('#personalDetailsForm-heightInCM').get_attribute('data-committed')=='160'
        sc=step(scope)
        res=step({**scope,**packet(sc,answers,'move'),'index':0,'allowSave':True});assert res.get('moved'),res
        assert page.locator('body').get_attribute('data-saved')=='160'
        print('PASS dependant input uses native focus/blur before Continue; only observed intermediate action is permitted');checks+=1
        spouse_lang=lang.replace('<h2>Language detail</h2>','<h2>Dependant</h2><h3>Language Details</h3>').replace('<button>Save and continue</button>','<button type="submit">Go back</button><button type="submit">Continue</button>')
        open_fixture(spouse_lang,dep_path);assert step({'roster':listed}).get('error')
        scope={'roster':listed,'owner':'Spouse / partner','ownerPath':dep_path}
        sc=step(scope);assert sc.get('sectionOwner')=='Spouse / partner' and len(sc['actions'])==1 and sc['actions'][0]['kind']=='save',sc
        answers={k.replace('Principal applicant','Spouse / partner'):v for k,v in langanswers.items()};answers['Spouse / partner|language_test_answer']='No'
        res=step({**scope,**packet(sc,answers)});assert res['changed']==3,res
        assert step({**scope,**packet(step(scope),answers,'compare')})['matched']==3
        print('PASS same-route dependant language, no ambiguous owner, exact Continue only and correct spouse answers');checks+=1
        last=form('Generic application form for Canada (IMM 0008)','<h2>Dependant</h2><h3>National Identity Document</h3>'+group('Do you have a national identity document?','<input type="radio" name="nic" id="NICYes"><label for="NICYes">Yes</label><input type="radio" name="nic" id="NICNo" checked><label for="NICNo">No</label>')+'<button>Continue</button><button onclick="document.body.dataset.finalSaved=1">Save and continue</button><button>Submit application</button>')
        open_fixture(last,dep_path)
        sc=step(scope);assert sc['depSection']=='national' and sc['personTerminal'] and len(sc['actions'])==1 and sc['actions'][0]['kind']=='save',sc
        res=step({**scope,**packet(sc,{'Spouse / partner|national_id':'No'},'move'),'index':0,'allowSave':True});assert res.get('moved'),res
        assert page.locator('body').get_attribute('data-final-saved')=='1'
        print('PASS final dependant save requires exact Save and continue; other Continue and Submit controls excluded');checks+=1
        travel_b=form('Supplementary information - Your travels','<h2>Section B: Your spouse or common-law partner</h2><input id="haveNotTravelled" type="checkbox"><label for="haveNotTravelled">Did not travel</label><button type="submit">Save and continue</button>')
        open_fixture(travel_b,'/en/application/case/'+DRAFT+'/imm5562?pageId=page3')
        roster_scope={'roster':listed};sc=step(roster_scope);assert sc.get('blocked')==0 and sc['fields'][0]['person']=='Spouse / partner',sc
        res=step({**roster_scope,**packet(sc,{'Spouse / partner|travel_answer':'No'})});assert res['changed']==1,res
        travel_c=form('Supplementary information - Your travels','<h2>Section C: Your dependant children 18 years or older</h2><input id="haveNotTravelled" type="checkbox"><label for="haveNotTravelled">Did not travel</label>'+field('trip-givenName-0','Given name(s)')+'<button type="submit">Complete and return to application</button><button type="submit">Submit application</button>')
        open_fixture(travel_c,'/en/application/case/'+DRAFT+'/imm5562?pageId=page4')
        sc=step(roster_scope);assert sc.get('blocked')==0 and not sc['fields'] and [a['kind'] for a in sc['actions']]==['finish'],sc
        assert step({'roster':listed+[{'role':'Dependent 1','dob':'1990-01-01','given':'Adult','surname':'Child'}]}).get('error')
        print('PASS spouse travel/no trips and empty adult-child section; refuses unverified adult-child entries and submission');checks+=1
        limits_travel=form('Supplementary information - Your travels','<h2>Section A: Principal applicant (yourself)</h2>'+group('Trip 1',field('trip-length-0','Length (for example: 6 days)')+field('trip-purpose-0','Purpose of travel (for example: business)'))+'<button type="submit">Save and continue</button>')
        open_fixture(limits_travel,'/en/application/case/'+DRAFT+'/imm5562?pageId=page2')
        ta={'Principal applicant|travel.0.duration':'approximately 10+ hours','Principal applicant|travel.0.purpose':'Family visit- Grandfather’s Surgery'}
        sc=step();assert [f['limit'] for f in sc['fields']]==[16,31],sc
        res=step(packet(sc,ta));assert res['changed']==2 and len(res['adapted'])==2,res
        assert page.locator('#trip-length-0').input_value()=='Approx. 10+ hrs' and page.locator('#trip-purpose-0').input_value()=="Visit for grandfather's surgery"
        assert step(packet(step(),ta,'compare'))['matched']==2
        print('PASS Angular-only travel length limits; preserve meaning rather than truncate');checks+=1
        fam_path='/en/application/case/'+DRAFT+'/imm5406?documentId=12345&formId='+'b'*24+'&pageId=page4'
        fam_scope={'roster':listed,'owner':'Spouse / partner','ownerRef':'12345|'+'b'*24}
        fam=form('Additional family information','<h2>Section C: Siblings</h2>'+group('Siblings 1',field('relationship0','Relationship')+field('fullName0','Full name')+field('countryOfBirth0','Country/territory of birth'))+'<button type="button">Add another</button><button type="submit">Save and continue</button>')
        open_fixture(fam,fam_path);assert step({'roster':listed,'owner':'Spouse / partner','ownerRef':'12345|'+'c'*24}).get('error')
        sc=step(fam_scope);assert sc.get('blocked')==0 and all(f['person']=='Spouse / partner' for f in sc['fields']),sc
        fa={'Spouse / partner|siblings.0.relation':'Brother','Spouse / partner|siblings.0.name':'Example Sibling','Spouse / partner|siblings.0.birth_country':'India'}
        res=step({**fam_scope,**packet(sc,fa)});assert res['changed']==3,res
        print('PASS real sibling row mapping across query-page changes, rejects mismatched person document');checks+=1
        # A no-children section on the observed Family form can contain one
        # blank placeholder row. Only an explicit reviewed No bypasses it.
        child=form('Additional family information',group('Child 1',field('relationship0','Relationship')+field('fullName0','Full name'))+'<button type="submit">Save and continue</button>')
        childpath=fam_path.replace('page4','page3')
        nochild=[listed[0],{**listed[1],'childrenAnswer':'No','childRows':0}]
        open_fixture(child,childpath);sc=step({**fam_scope,'roster':nochild});assert not sc.get('error') and not sc['fields'],sc
        open_fixture(child.replace('id="fullName0"','id="fullName0" value="Existing child"'),childpath);assert step({**fam_scope,'roster':nochild}).get('error')
        print('PASS explicit no-children answer permits blank placeholder only; unexpected existing child protected');checks+=1
        # All eleven actual Schedule A questions must match their specific
        # semantic question and choice group, with the same verified person ID.
        questions=[('isConvictedInCanada','been convicted of a crime or offence in Canada for which a pardon has not been granted under the Criminal Records Act of Canada?'),('isConvictedOutsideCanada','been convicted of or are currently charged with, on trial for, or party to a crime or offence, or subject of any criminal proceedings in any other country or territory?'),('isClaimedRefugeeProtection','made previous claims for refugee protection in Canada or at a Canadian visa office abroad, in any other country(ies) or territory(ies), or with the United Nations High Commissioner for Refugees (UNHCR)?'),('isRefusedRefugeeOrVisa','been refused refugee status, an immigrant or permanent resident visa (including a Certificat de Sélection du Québec [CSQ] or application to the Provincial Nominee Program) or a visitor or temporary resident visa, for Canada or any other country or territory?'),('isOrderedToLeaveCountry','been refused admission to, or ordered to leave, Canada or any other country or territory?'),('isWarCriminal','been involved in an act of genocide, in a war crime or in the commission of a crime against humanity?'),('isCommittedActOfViolence','used, planned or advocated the use of armed struggle or violence to reach political, religious or social objectives?'),('isAssociatedWithViolentGroup','been associated with a group that used, uses, or advocated or advocates the use of armed struggle or violence to reach political, religious or social objectives?'),('isMemberOfCriminalOrg','been a member of an organization that is or was engaged in an activity that is part of a pattern of criminal activity?'),('isDetainedOrJailed','been detained, incarcerated or put in jail?'),('isPhysicalOrMentalDisorder','had any serious disease or physical or mental disorder?')]
        questionnaire=form('Schedule A (Background/Declaration)','<h2>Section B: Questionnaire</h2>'+''.join(f'<fieldset><div>{i}. {escape(q)}</div><input type="radio" name="{name}" id="{name}_yes"><label for="{name}_yes">Yes</label><input type="radio" name="{name}" id="{name}_no"><label for="{name}_no">No</label></fieldset>' for i,(name,q) in enumerate(questions,1))+'<label for="additionalDetails">If your answer to any of these questions is yes, please provide details below (maximum 679 characters):</label><textarea id="additionalDetails"></textarea><button type="submit">Save and continue</button>')
        spath='/en/application/case/'+DRAFT+'/imm5669?documentId=12345&formId='+'b'*24+'&pageId=page3'
        open_fixture(questionnaire,spath);sc=step(fam_scope);assert sc.get('blocked')==0 and len(sc['fields'])==12,sc
        qa={'Spouse / partner|q'+str(i):'No' for i in range(1,12)};qa['Spouse / partner|questionnaire_details']=''
        res=step({**fam_scope,**packet(sc,qa)});assert res['changed']==11,res
        assert step({**fam_scope,**packet(step(fam_scope),qa,'compare')})['matched']==11
        open_fixture(questionnaire.replace('had any serious disease or physical or mental disorder?','Different question?'),spath);assert step(fam_scope).get('error')
        print('PASS 11 exact Schedule A questionnaire questions and no writes for changed legal question');checks+=1
        ec=form('Schedule A (Background/Declaration)','<h2>Section C: Education</h2>'+group('Give the number of years of school you successfully completed for each of the following levels of education:',field('elementarySchoolYears','Elementary/primary school'))+group('Education 1',field('from0','From (YYYY/MM)').replace('type="text"','type="text" placeholder="YYYY/MM/DD"')+field('to0','To (YYYY/MM)').replace('type="text"','type="text" placeholder="YYYY/MM/DD"')+field('nameOfInstitution0','Name of institution')+field('cityAndCountry0','City and country/territory')+field('typeOfDiploma0','Type of certificate or diploma issued')+field('fieldOfStudy0','Field of study'))+'<button type="button">Add another</button><button type="submit">Save and continue</button>')
        open_fixture(ec,spath.replace('page3','page4'));sc=step(fam_scope);assert sc.get('blocked')==0 and len(sc['fields'])==7,sc
        ed2={'Spouse / partner|primary_years':'5','Spouse / partner|education.0.from_month':'2019-09','Spouse / partner|education.0.to_month':'2023-06','Spouse / partner|education.0.institution':'Example University','Spouse / partner|education.0.city_country':'Hamilton, Canada','Spouse / partner|education.0.credential_type':'Bachelor’s degree','Spouse / partner|education.0.field_of_study':'Biology'}
        missing=dict(ed2);missing['Spouse / partner|education.0.credential_type']='';res=step({**fam_scope,**packet(sc,missing)});assert res['blank'] and not res['changed'],res
        res=step({**fam_scope,**packet(step(fam_scope),ed2)});assert res['changed']==7,res
        assert page.locator('#from0').input_value()=='2019/09'
        print('PASS exact Schedule A education controls, wrong portal month placeholder and no inferred credential');checks+=1
        # Live field limit is Angular-only. A name/location split is exact;
        # unrelated existing values are never overwritten.
        long=dict(ed2);long['Spouse / partner|education.0.institution']='Example College, Hamilton, ON, Canada'
        open_fixture(ec,spath.replace('page3','page4'));sc=step(fam_scope)
        res=step({**fam_scope,**packet(sc,long)});assert res['changed']==7,res
        assert page.locator('#nameOfInstitution0').input_value()=='Example College'
        # Recover an exact old value entered by the previous build.
        page.locator('#nameOfInstitution0').fill(long['Spouse / partner|education.0.institution'])
        res=step({**fam_scope,**packet(step(fam_scope),long)});assert res['changed']==1,res
        assert page.locator('#nameOfInstitution0').input_value()=='Example College'
        # Match the screenshot's visible custom max-length validation.
        page.locator('#nameOfInstitution0').fill(long['Spouse / partner|education.0.institution'])
        page.evaluate("""() => {
          const e=document.querySelector('#nameOfInstitution0');
          e.setAttribute('aria-invalid','true');
          const warning=document.createElement('span');warning.setAttribute('role','alert');warning.textContent='The maximum character length is 24 characters.';e.parentElement.append(warning);
          e.addEventListener('input',()=>{if(e.value.length<=24){e.removeAttribute('aria-invalid');warning.remove();}});
        }""")
        res=step({**fam_scope,**packet(step(fam_scope),long)});assert res['changed']==1,res
        assert page.locator('#nameOfInstitution0').input_value()=='Example College'
        page.locator('#nameOfInstitution0').fill('Different College')
        res=step({**fam_scope,**packet(step(fam_scope),long)});assert res['conflicts'] and not res['changed'],res
        print('PASS 24-character institution constraint, exact prior-value repair and unrelated conflict preservation');checks+=1
        # Full repeated school-address suffix and explicitly supplied
        # university acronym, as found in legacy composite education rows.
        composite=dict(ed2)
        loc='Pune, Maharashtra-411001, India Eastern Bay University (EBU)'
        composite['Spouse / partner|education.0.institution']='New Hope College of Physiotherapy, '+loc
        composite['Spouse / partner|education.0.city_country']='Pune, India'
        def composite_packet(scan,ans,operation='fill',location=loc):
            return {**fam_scope,**packet(scan,ans,operation),'institutionLocations':[location if f['key'] in ('education.0.institution','education.0.city_country') else '' for f in scan['fields']]}
        open_fixture(ec,spath.replace('page3','page4'));sc=step(fam_scope)
        res=step(composite_packet(sc,composite));assert res['changed']==7 and res['lengthAdapted'],res
        val=page.locator('#nameOfInstitution0').input_value();assert len(val)<=24 and 'EBU' in val and 'New Hope' in val,val
        res=step(composite_packet(step(fam_scope),composite,'compare'));assert res['matched']==7,res
        page.locator('#nameOfInstitution0').fill(composite['Spouse / partner|education.0.institution'])
        res=step(composite_packet(step(fam_scope),composite));assert res['changed']==1,res
        assert page.locator('#nameOfInstitution0').input_value()==val
        page.locator('#nameOfInstitution0').fill('Different College')
        res=step(composite_packet(step(fam_scope),composite));assert res['conflicts'] and not res['changed'],res
        open_fixture(ec,spath.replace('page3','page4'));sc=step(fam_scope)
        res=step(composite_packet(sc,composite,location='Wrong City, Maharashtra-411001, India Eastern Bay University (EBU)'));assert res['blank'] and not res['changed'],res
        print('PASS composite education length repair, exact source location required, university identifier retained, saved representation rechecked');checks+=1
        # Legacy short school descriptions, already saved before upgrading.
        # Require matching dates, location, credential and study. Restore
        # richer verified source without rewriting unrelated controls.
        open_fixture(ec,spath.replace('page3','page4'));sc=step(fam_scope)
        res=step(composite_packet(sc,composite));assert res['changed']==7,res
        page.locator('#nameOfInstitution0').fill('New Hope Physio')
        res=step(composite_packet(step(fam_scope),composite));assert res['changed']==1 and res['legacyRepaired'],res
        assert page.locator('#nameOfInstitution0').input_value()==val
        page.locator('#nameOfInstitution0').fill('New Hope Physio')
        page.locator('#from0').fill('2018/09')
        res=step(composite_packet(step(fam_scope),composite));assert res['conflicts'] and not res['changed'],res
        assert page.locator('#nameOfInstitution0').input_value()=='New Hope Physio'
        # Same school and date history, with prior school-only label and
        # a town explicitly present beside the district in source location.
        school_loc='National Highway, near bridge, Demo Town, Example District, Gujarat 388120, India'
        school={**ed2,'Spouse / partner|education.0.institution':'Example High School 228, '+school_loc,'Spouse / partner|education.0.city_country':'Example District, India'}
        open_fixture(ec,spath.replace('page3','page4'));sc=step(fam_scope)
        res=step(composite_packet(sc,school,location=school_loc));assert res['changed']==7,res
        page.locator('#nameOfInstitution0').fill('Example High School')
        page.locator('#cityAndCountry0').fill('Demo Town, India')
        res=step(composite_packet(step(fam_scope),school,location=school_loc));assert res['changed']==1 and res['legacyRepaired'],res
        assert '228' in page.locator('#nameOfInstitution0').input_value() and page.locator('#cityAndCountry0').input_value()=='Demo Town, India'
        res=step(composite_packet(step(fam_scope),school,'compare',location=school_loc));assert res['matched']==7,res
        page.locator('#nameOfInstitution0').fill('Example High School')
        page.locator('#cityAndCountry0').fill('Different Town, India')
        res=step(composite_packet(step(fam_scope),school,location=school_loc));assert res['conflicts'] and not res['changed'],res
        print('PASS legacy school abbreviation resume, full row proof, school number restored, explicit prior locality preserved and genuine changes rejected');checks+=1



        # Reported live 17-character diploma validator is hidden in the HTML.
        # Test both a new entry and repairing the exact previously rejected
        # value. Other answers and ordinary warnings must not be overwritten.
        cert=dict(ed2);cert['Spouse / partner|education.0.credential_type']='Ontario College Certificate'
        open_fixture(ec,spath.replace('page3','page4'));sc=step(fam_scope)
        ci=next(i for i,f in enumerate(sc['fields']) if f['key']=='education.0.credential_type')
        assert sc['fields'][ci]['limit']==17,sc
        res=step({**fam_scope,**packet(sc,cert)});assert res['changed']==len(cert) and ci in res['lengthAdapted'] and not res['lengthRepaired'],res
        val=page.locator('#typeOfDiploma0').input_value();assert val=='Ontario Coll Cert' and len(val)<=17,val
        assert step({**fam_scope,**packet(step(fam_scope),cert,'compare')})['matched']==len(cert)
        page.locator('#typeOfDiploma0').fill(cert['Spouse / partner|education.0.credential_type'])
        page.evaluate("""() => {
          const e=document.querySelector('#typeOfDiploma0');
          e.setAttribute('aria-invalid','true');
          const warning=document.createElement('span');warning.setAttribute('role','alert');warning.textContent='The maximum character length is 17 characters.';e.parentElement.append(warning);
          e.addEventListener('input',()=>{if(e.value.length<=17){e.removeAttribute('aria-invalid');warning.remove();}});
        }""")
        sc=step(fam_scope);assert not sc.get('error'),sc
        res=step({**fam_scope,**packet(sc,cert)});assert res['changed']==1 and ci in res['lengthAdapted'] and ci in res['lengthRepaired'],res
        assert page.locator('#typeOfDiploma0').input_value()==val
        assert step({**fam_scope,**packet(step(fam_scope),cert,'compare')})['matched']==len(cert)
        print('PASS hidden 17-character credential constraint, new entry and exact invalid prior-value repair');checks+=1
        for full,short in [('Ontario College Graduate Certificate','ON Coll Grad Cert'),('Secondary School Certificate','Sec School Cert.'),('Higher Secondary Certificate','Higher Sec Cert.')]:
            open_fixture(ec,spath.replace('page3','page4'));alt=dict(ed2);alt['Spouse / partner|education.0.credential_type']=full
            sc=step(fam_scope);result=step({**fam_scope,**packet(sc,alt)})
            assert result['changed']==len(alt) and page.locator('#typeOfDiploma0').input_value()==short,result
            assert step({**fam_scope,**packet(step(fam_scope),alt,'compare')})['matched']==len(alt)
        # An unidentified credential cannot be truncated to an apparent award.
        open_fixture(ec,spath.replace('page3','page4'));alt=dict(ed2);alt['Spouse / partner|education.0.credential_type']='Unrecognized Academic Award With Ambiguous Meaning'
        sc=step(fam_scope);result=step({**fam_scope,**packet(sc,alt)})
        assert result['limitFailures'] and not result['changed'] and page.locator('#typeOfDiploma0').input_value()=='',result
        # A different existing answer stays unchanged, even if also overlong.
        open_fixture(ec,spath.replace('page3','page4'));page.locator('#typeOfDiploma0').fill('Unrelated Existing Certificate')
        result=step({**fam_scope,**packet(step(fam_scope),cert)})
        assert result['conflicts'] and not result['changed'] and page.locator('#typeOfDiploma0').input_value()=='Unrelated Existing Certificate',result
        print('PASS distinct college and high-school award abbreviations; unknown credential and existing discrepancies protected');checks+=1
        # A new portal-only limit surfaces AFTER the first field write. The
        # controller must observe it, retain it after the warning disappears,
        # and re-read the same shortened answer without a second save.
        open_fixture(ec,spath.replace('page3','page4'))
        study=dict(ed2);study['Spouse / partner|education.0.field_of_study']='Human Factors and Ergonomics'
        page.evaluate("""() => {
          const e=document.querySelector('#fieldOfStudy0');
          e.addEventListener('input',()=>{
            e.parentElement.querySelector('[role=alert]')?.remove();
            if(e.value.length>17){e.setAttribute('aria-invalid','true');const w=document.createElement('span');w.setAttribute('role','alert');w.textContent='The maximum character length is 17 characters.';e.parentElement.append(w);}
            else e.removeAttribute('aria-invalid');
          });
        }""")
        sc=step(fam_scope);res=step({**fam_scope,**packet(sc,study)})
        assert res.get('lengthRecovery',{}).get('limit')==17 and res.get('interrupted'),res
        learned={**fam_scope,'lengthRules':{'IMM 5669|education.#.field_of_study':17}}
        sc=step(learned);assert not sc.get('error'),sc
        res=step({**learned,**packet(sc,study)})
        assert res['changed']==1 and res['lengthAdapted'] and len(page.locator('#fieldOfStudy0').input_value())<=17,res
        assert step({**learned,**packet(step(learned),study,'compare')})['matched']==len(study)
        page.evaluate("()=>{const w=document.createElement('div');w.setAttribute('role','alert');w.textContent='Review the other answers';document.querySelector('main').append(w)}")
        assert step(learned).get('error')
        print('PASS field-specific late length warning re-scan, learned limit retained, same-answer repair and unrelated warning block');checks+=1

        dh=form('Schedule A (Background/Declaration)','<h2>Section D: Personal history</h2>'+group('Personal history 1',field('from0','From (YYYY/MM)')+field('to0','To (YYYY/MM)')+field('activity0','Activity')+field('cityAndCountry0','City/town and country/territory')+field('status0','Status in country or territory')+field('nameOfEmployerOrSchool0','Name of company, employer, school, facility (as applicable)'))+'<button type="button">Add another</button><button type="submit">Save and continue</button>')
        dp=spath.replace('page3','page5')
        open_fixture(dh,dp);sc=step(fam_scope);assert sc.get('blocked')==0 and len(sc['fields'])==6,sc
        hist={f'Spouse / partner|personal.0.{k}':v for k,v in [('from_month','2019-09'),('to_month','2023-06'),('activity','Student'),('city_country','Hamilton, Canada'),('status','Student'),('organization','Example University')]}
        res=step({**fam_scope,**packet(sc,hist)});assert res['changed']==6,res
        assert step({**fam_scope,**packet(step(fam_scope),hist,'compare')})['matched']==6
        print('PASS Schedule A personal history, exact labels, month format and verified owner');checks+=1
        # Known Activity limit and dynamically discovered constraints use
        # the same field-aware path, including a red previously rejected
        # value and a fresh extension session without learned metadata.
        personal=dict(hist);personal['Spouse / partner|personal.0.activity']='Physiotherapy Assistant, full-time'
        personal['Spouse / partner|personal.0.organization']='Example International University'
        open_fixture(dh,dp)
        page.evaluate("""() => {
          for(const [id,max] of [['activity0',21],['nameOfEmployerOrSchool0',24]]) {
            const e=document.querySelector('#'+id);
            const validate=()=>{e.parentElement.querySelector('[role=alert]')?.remove();if(e.value.length>max){e.setAttribute('aria-invalid','true');const w=document.createElement('span');w.setAttribute('role','alert');w.textContent='The maximum character length is '+max+' characters.';e.parentElement.append(w);}else e.removeAttribute('aria-invalid');};
            e.addEventListener('input',validate);
          }
          const a=document.querySelector('#activity0');a.value='Physiotherapy Assistant, full-time';a.dispatchEvent(new Event('input',{bubbles:true}));
        }""")
        sc=step(fam_scope);assert not sc.get('error'),sc
        result=step({**fam_scope,**packet(sc,personal)})
        assert result.get('lengthRecovery',{}).get('limit')==24,result
        assert page.locator('#activity0').input_value()=='Physio Assistant, FT'
        learned={**fam_scope,'lengthRules':{'IMM 5669|personal.#.organization':24}}
        sc=step(learned);result=step({**learned,**packet(sc,personal)})
        assert result['changed']==1 and result['lengthAdapted'],result
        assert len(page.locator('#nameOfEmployerOrSchool0').input_value())<=24
        # No maxlength attribute or error remains. A restart can still match
        # only the exact approved equivalent, not an unrelated existing value.
        restarted=step({**fam_scope,**packet(step(fam_scope),personal,'compare')})
        assert restarted['matched']==len(personal) and restarted['lengthAdapted'],restarted
        page.locator('#activity0').fill('Other role')
        result=step({**fam_scope,**packet(step(fam_scope),personal)})
        assert result['conflicts'] and result['changed']==0,result
        assert page.locator('#activity0').input_value()=='Other role'
        open_fixture(dh,dp)
        fresh=step({**fam_scope,**packet(step(fam_scope),personal)})
        assert fresh['changed']==len(personal) and page.locator('#activity0').input_value()=='Physio Assistant, FT',fresh
        print('PASS activity 21-character repair, late employer limit, restart readback, conflicting value protection, and fresh entry');checks+=1
        # A 27-character validator applies to every organization row.
        # A previously rejected intake narrative is still the exact source,
        # so recover that value only, retaining all three activities.
        organization=dict(hist);organization['Spouse / partner|personal.0.organization']='settling in, studying and seeking employment'
        open_fixture(dh,dp)
        page.evaluate("""() => {
          const e=document.querySelector('#nameOfEmployerOrSchool0');
          e.addEventListener('input',()=>{
            e.parentElement.querySelector('[role=alert]')?.remove();
            if(e.value.length>27){e.setAttribute('aria-invalid','true');const w=document.createElement('span');w.setAttribute('role','alert');w.textContent='The maximum character length is 27 characters.';e.parentElement.append(w);}else e.removeAttribute('aria-invalid');
          });
          e.value='settling in, studying and seeking employment';e.dispatchEvent(new Event('input',{bubbles:true}));
        }""")
        sc=step(fam_scope);oi=next(i for i,f in enumerate(sc['fields']) if f['key']=='personal.0.organization')
        assert sc['fields'][oi]['limit']==27,sc
        res=step({**fam_scope,**packet(sc,organization)})
        assert res['changed']==6 and oi in res['lengthAdapted'],res
        assert page.locator('#nameOfEmployerOrSchool0').input_value()=='Settling/study/job search'
        assert step({**fam_scope,**packet(step(fam_scope),organization,'compare')})['matched']==6
        open_fixture(dh,dp);compound=dict(hist)
        compound['Spouse / partner|personal.0.organization']='North A B Jones College of Physiotherapy / Eastern Bay University'
        sc=step(fam_scope);oi=next(i for i,f in enumerate(sc['fields']) if f['key']=='personal.0.organization')
        aliases=[[] for f in sc['fields']];aliases[oi]=[{'name':'Eastern Bay University','short':'EBU'}]
        r=step({**fam_scope,**packet(sc,compound),'organizationAliases':aliases})
        assert r['changed']==6 and page.locator('#nameOfEmployerOrSchool0').input_value()=='North AB Jones Phys Clg/EBU',r
        assert step({**fam_scope,**packet(step(fam_scope),compound,'compare'),'organizationAliases':aliases})['matched']==6
        print('PASS 27-character organization repair, explicit multi-institution alias, fresh entry and readback');checks+=1
        # Resume on an empty personal history row with one genuinely
        # absent source answer: enter five verified values, never guess or save.
        open_fixture(dh,dp)
        known=dict(hist);known['Spouse / partner|personal.0.organization']=''
        sc=step(fam_scope);idx=next(i for i,f in enumerate(sc['fields']) if f['key']=='personal.0.organization')
        req={**fam_scope,**packet(sc,known),'missing':[idx]}
        res=step(req)
        assert res['changed']==5 and res['blank']==[idx],res
        assert page.locator('#activity0').input_value()=='Student'
        assert page.locator('#nameOfEmployerOrSchool0').input_value()==''
        sc=step(fam_scope);res=step({**fam_scope,**packet(sc,known,'move'),'missing':[idx],'allowSave':True,'index':next(i for i,a in enumerate(sc['actions']) if a['kind']=='save')})
        assert not res.get('moved'),res
        open_fixture(dh,dp);page.locator('#activity0').fill('Different existing role')
        sc=step(fam_scope);res=step({**fam_scope,**packet(sc,known),'missing':[idx]})
        assert res['conflicts'] and not res['changed'],res
        print('PASS empty personal history resumes verified fields despite missing employer; no guess, no save, no conflicting overwrite');checks+=1
        # Live personal-history controls use a YYYY/MM/DD placeholder but
        # the visible caption and actual blank mask require YYYY/MM.
        masked=dh.replace('id="from0" type="text"','id="from0" type="text" placeholder="YYYY/MM/DD" value="____/__"').replace('id="to0" type="text"','id="to0" type="text" placeholder="YYYY/MM/DD" value="____/__"')
        open_fixture(masked,dp)
        sc=step(fam_scope);ongoing=dict(hist)
        from datetime import date
        month=date.today().strftime('%Y-%m')
        ongoing['Spouse / partner|personal.0.to_month']=month
        res=step({**fam_scope,**packet(sc,ongoing)});assert res['changed']==len(ongoing),res
        assert page.locator('#to0').input_value()==month.replace('-','/')
        assert step({**fam_scope,**packet(step(fam_scope),ongoing,'compare')})['matched']==len(ongoing)
        page.locator('#to0').fill('2024/01')
        res=step({**fam_scope,**packet(step(fam_scope),ongoing)});assert res['conflicts'] and res['changed']==0,res
        assert page.locator('#to0').input_value()=='2024/01'
        print('PASS live personal history month mask, ongoing month and unrelated existing date protection');checks+=1
        eo=form('Schedule A (Background/Declaration)','<h2>Section E: Membership and association with organizations</h2>'+field('noneSelected','None','checkbox')+group('Membership 1',field('from0','From (YYYY/MM)')+field('to0','To (YYYY/MM)')+field('nameOfOrganization0','Name of organization')+field('typeOfOrganization0','Type of organization')+field('activities0','Activities and/or positions held within organization')+field('cityAndCountry0','City and country/territory'))+'<button type="button">Add another</button><button type="submit">Save and continue</button>')
        ep=spath.replace('page3','page6')
        noorg={**fam_scope,'roster':[listed[0],{**listed[1],'orgAnswer':'No','orgRows':0}]}
        open_fixture(eo,ep);sc=step(noorg);assert sc.get('blocked')==0 and len(sc['fields'])==1,sc
        res=step({**noorg,**packet(sc,{'Spouse / partner|org_answer':'No'})});assert res['changed']==1,res
        assert page.locator('#noneSelected').is_checked()
        open_fixture(eo.replace('id="nameOfOrganization0"','id="nameOfOrganization0" value="Existing organization"'),ep);assert step(noorg).get('error')
        print('PASS Schedule A explicit None only and existing-membership conflict protection');checks+=1
        for number,title,table,caption,labels in [
            ('7','Section F: Government positions','gov','Government positions 1',['From (YYYY/MM)','To (YYYY/MM)','Country/territory and level of jurisdiction (national, regional, municipal)','Department/branch','Activity and/or positions held']),
            ('8','Section G: Military and paramilitary service','mil','Military and paramilitary service 1',['Name of country or territory','Branch of service, unit numbers and names of your commanding officers','From (YYYY/MM)','To (YYYY/MM)','Rank(s)','Reason for end of service','Dates and places of any active combat:'])]:
            layout=form('Schedule A (Background/Declaration)','<h2>'+title+'</h2>'+field('noneSelected','None','checkbox')+group(caption,''.join(field('history'+str(i),l) for i,l in enumerate(labels)))+'<button type="submit">Save and continue</button>')
            pth=spath.replace('page3','page'+number)
            scope={**fam_scope,'roster':[listed[0],{**listed[1],table+'Answer':'No',table+'Rows':0}]}
            open_fixture(layout,pth);sc=step(scope);assert sc.get('blocked')==0 and len(sc['fields'])==1,sc
            res=step({**scope,**packet(sc,{'Spouse / partner|'+table+'_answer':'No'})});assert res['changed']==1,res
            assert page.locator('#noneSelected').is_checked()
            print('PASS exact Schedule A',table,'None and verified owner');checks+=1
        ad=form('Schedule A (Background/Declaration)','<h2>Section H: Addresses</h2>'+group('Address 1',field('from0','From (YYYY/MM)')+field('to0','To (YYYY/MM)').replace('type="text"','type="text" disabled value="2026/12"')+field('street0','Street and number').replace('type="text"','type="text" disabled value="123 Example St"')+field('city0','City or town').replace('type="text"','type="text" disabled value="Hamilton"')+field('province0','Province, state or district').replace('type="text"','type="text" disabled value="ON"')+field('country0','Country or territory').replace('type="text"','type="text" disabled value="Canada"')+field('postal0','Postal code or zip code').replace('type="text"','type="text" disabled value="A1A 1A1"'))+'<button type="button">Add another</button><button type="submit">Save and continue</button>')
        ap=spath.replace('page3','page9')
        open_fixture(ad,ap);sc=step(fam_scope);assert sc.get('blocked')==0 and len(sc['fields'])==7 and sc['fields'][1]['currentAddressEnd'],sc
        a2={f'Spouse / partner|addresses.0.{k}':v for k,v in [('from_month','2024-09'),('to_month','2026-12'),('street','123 Example St'),('city','Hamilton'),('region','ON'),('country','Canada'),('postal','A1A 1A1')]}
        different={**a2,'Spouse / partner|addresses.0.street':'Wrong Street'}
        res=step({**fam_scope,**packet(sc,different)});assert len(res['conflicts'])==1 and res['changed']==0,res
        res=step({**fam_scope,**packet(step(fam_scope),a2)});assert res['changed']==1 and len(res['inherited'])==6,res
        open_fixture(ad.replace(field('from0','From (YYYY/MM)'),'') ,ap);assert step(fam_scope).get('error')
        print('PASS inherited address values, exact month, no overwrite and missing field protection');checks+=1
        # Same inherited building, with separately stored apartment. The
        # original reviewed full street is preserved, and no locked field
        # is ever edited. Require the full row and exact independent profile.
        unit_answers={**a2,'Spouse / partner|addresses.0.street':'45- 123 Example St W','Spouse / partner|addresses.0.region':'Ontario','Spouse / partner|addresses.0.postal':'A1A1A1'}
        unit_profile={'unit':'45','number':'123','street':'Example Street West','city':'Hamilton','region':'Ontario','country':'Canada','postal':'A1A 1A1'}
        unit_layout=ad.replace('123 Example St','123 Example Street West')
        def unit_packet(scan,answers,proof):
            return {**fam_scope,**packet(scan,answers),'addressProfiles':[proof if f['key']=='addresses.0.street' else None for f in scan['fields']]}
        open_fixture(unit_layout,ap);sc=step(fam_scope)
        res=step(unit_packet(sc,unit_answers,unit_profile))
        assert res['changed']==1 and len(res['inheritedUnit'])==1 and not res['conflicts'],res
        assert page.locator('#street0').is_disabled() and page.locator('#street0').input_value()=='123 Example Street West'
        for layout,answers,proof in [
            (unit_layout,unit_answers,None),
            (unit_layout,unit_answers,{**unit_profile,'unit':'46'}),
            (unit_layout,unit_answers,{**unit_profile,'number':'124'}),
            (unit_layout.replace('A1A 1A1','B2B 2B2'),unit_answers,unit_profile),
            (unit_layout.replace('disabled value="123 Example Street West"','value="123 Example Street West"'),unit_answers,unit_profile),
            (unit_layout.replace('2026/12','2026/11'),unit_answers,unit_profile),
            (unit_layout,{**unit_answers,'Spouse / partner|addresses.0.street':'46-123 Example St W'},unit_profile)
        ]:
            open_fixture(layout,ap);sc=step(fam_scope)
            res=step(unit_packet(sc,answers,proof))
            assert res['conflicts'] and not res['changed'] and not res['inheritedUnit'],res
        print('PASS inherited unit projection with full profile proof; wrong unit, building, postal, month, editable street and absent proof stop');checks+=1
        # Historical row uses the same known 100-character street limit.
        # Recover whitespace-only formatting without removing an address
        # component; the earlier inherited row must remain unchanged.
        street='Unit 45- 123 Example Residential Building, North Example Circle, near Demo- Sample Road, Example Town X'
        assert len(street)==103
        second=group('Address 2',field('from1','From (YYYY/MM)')+field('to1','To (YYYY/MM)')+field('street1','Street and number')+field('city1','City or town')+field('province1','Province, state or district')+field('country1','Country or territory')+field('postal1','Postal code or zip code'))
        two_rows=ad.replace('<button type="button">Add another</button>',second+'<button type="button">Add another</button>')
        historical={**a2,**{f'Spouse / partner|addresses.1.{k}':v for k,v in [('from_month','2022-09'),('to_month','2024-09'),('street',street),('city','Example City'),('region','Gujarat'),('country','India'),('postal','388120')]}}
        open_fixture(two_rows,ap);sc=step(fam_scope)
        si=next(i for i,f in enumerate(sc['fields']) if f['key']=='addresses.1.street')
        assert sc['fields'][si]['limit']==100,sc
        res=step({**fam_scope,**packet(sc,historical)});assert res['changed']==8 and si in res['lengthAdapted'],res
        fitted=page.locator('#street1').input_value();assert len(fitted)==100 and ''.join(fitted.split())==''.join(street.split()),fitted
        res=step({**fam_scope,**packet(step(fam_scope),historical,'compare')});assert res['matched']==14,res
        page.locator('#street1').fill(street)
        res=step({**fam_scope,**packet(step(fam_scope),historical)});assert res['changed']==1 and si in res['lengthAdapted'],res
        page.locator('#street1').fill(fitted.replace('45','46'))
        res=step({**fam_scope,**packet(step(fam_scope),historical)});assert res['conflicts'] and not res['changed'],res
        assert page.locator('#street0').is_disabled() and page.locator('#street0').input_value()=='123 Example St'
        print('PASS 100-character historical address, old overlength repair, exact readback, changed-unit protection');checks+=1


        # Locked inherited fields must not be unlocked or overwritten, even if
        # their existing answer differs or is a placeholder.
        for value,expected in [('2: 02','conflicts'),('0: null','blank')]:
            open_fixture(details,'/en/application/case/'+DRAFT+'/imm0008/page2')
            page.locator('#corr5').evaluate('(el,v)=>el.value=v',value)
            scan=step()
            res=step(packet(scan,a));assert res[expected] and not res['changed'],res
            assert page.locator('#corr5').input_value()==value and page.locator('#corr5').is_disabled()
        print('PASS mismatched or blank inherited answer stops without altering locked or other fields');checks+=1
        # Portal-owned placeholder with nonempty internal value is not an answer.
        wait=details.replace('>ON</option>',' selected>ON</option>').replace('<select id="city5"></select>','<select id="city5"><option value="0: null">Select</option></select>')
        open_fixture(wait,'/en/application/case/'+DRAFT+'/imm0008/page2')
        scan=step();assert scan['regionWaiting'],scan
        res=step(packet(scan,a));assert res.get('rescan') and res['changed']==0,res
        assert page.locator('#prov5').input_value()=='9: 06'
        print('PASS already selected province waits for placeholder-only city list without editing again');checks+=1
        # Transient route/header uncertainty is read-only, never role inference.
        open_fixture(details.replace('My applications',''),'/en/application/case/'+DRAFT+'/imm0008/page2')
        assert 'still loading' in step({'role':'applicant'}).get('error','')
        assert page.locator('#prov5').input_value()=='0: null'
        open_fixture(details.replace('My applications','Representative portal'),'/en/application/case/'+DRAFT+'/imm0008/page2')
        assert 'role changed' in step({'role':'applicant'}).get('error','')
        print('PASS transient header recognized, real account-role mismatch rejected');checks+=1
        # Actual person roster uses default-type Edit buttons containing the
        # person's full name. Select by exact reviewed name AND birth date.
        household=[{'role':'Principal applicant','given':'Jordan','surname':'Example','dob':'1990-01-02'},
                   {'role':'Spouse / partner','given':'Taylor','surname':'Sample','dob':'1991-03-04'}]
        table='<h2>Before you get started</h2><table><thead><tr><th>Full name</th><th>Date of birth</th><th>Actions</th></tr></thead><tbody><tr><td>Taylor Sample</td><td>1991/03/04</td><td><button>Edit<br>Taylor Sample</button></td></tr><tr><td>Jordan Example</td><td>1990/01/02</td><td><button>Edit<br>Jordan Example</button></td></tr></tbody></table><button>Complete and return to application</button>'
        for fid,title in [('5406','Additional family information'),('5669','Schedule A (Background/Declaration)')]:
            open_fixture(form(title,table),'/en/application/case/'+DRAFT+'/imm'+fid)
            scan=step({'roster':household});assert scan['rosterPage'] and len(scan['actions'])==2,scan
            assert [a['owner'] for a in scan['actions']]==['Spouse / partner','Principal applicant'],scan
            assert all(a['kind']=='person' for a in scan['actions']),scan
            wrong=[dict(household[0],dob='1990-01-03'),household[1]]
            assert step({'roster':wrong}).get('error')
        print('PASS both live person rosters matched exact names and birth dates despite reordered rows; no completion action');checks+=1
        assert not unexpected,unexpected
        ctx.close();browser.close()
        print('PASS',checks,'offline fixture scenarios; no external requests, no real applicant data.')
if __name__=='__main__': run()
