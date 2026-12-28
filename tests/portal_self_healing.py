"""Candidate adapter regression tests. All pages are fulfilled locally; no IRCC connection or client data."""
from pathlib import Path
from html import escape
from playwright.sync_api import sync_playwright
import os

ROOT=Path(__file__).resolve().parents[1]
HOST='https://prson-srpel.apps.cic.gc.ca'
DRAFT='123456'
BASE='<style>main,fieldset,div{padding:4px}input,label{display:block}</style>My applications'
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
        s=step();assert s['draft']==DRAFT and len(s['actions'])==1 and s['actions'][0]['dest']=='IMM 0008',s
        open_fixture(html,'/en/application/case/'+DRAFT+'/submission')
        assert step().get('error')
        print('PASS same-draft navigation only; protected submission and cross-draft links denied');checks+=1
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
