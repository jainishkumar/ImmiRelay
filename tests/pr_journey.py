"""Uses the installed build and a signed, fictional intake. No live IRCC access.
After one run command, the test observes requests and field events only.
"""
import json
from pathlib import Path

def exercise_pr(cx,panel,base,shortcut,case,unlock):
    casepath=base/'family.immirelay'
    encrypted=panel.evaluate("""async ([txt,pw])=>{
      const c=await IR.unseal(txt,pw,true);
      delete c.handoff;
      IR.configure(c,{program:'pnp',marital:'Married',partner:true,count:0,label:'Local test'});
      const [p,s]=c.adults;
      p.data.marital='Married';
      s.data={...p.data,given:'Morgan',surname:'Sample'};
      s.rows=structuredClone(p.rows);
      s.rows.personal[0].activity='Coordinator';
      s.rows.parents[0].name='Cameron Sample';
      s.rows.travel[0].destination='Bonn, Germany';
      if(IR.issues(c).items.length)throw Error(JSON.stringify(IR.issues(c).items));
      delete s.data.q13;
      return IR.seal(c,pw);
    }""",[Path(case).read_text(),unlock])
    casepath.write_text(encrypted)
    def click(name):panel.locator('[data-run="'+name+'"]').click()
    def open_case():
        panel.locator('#runLauncher button').click()
        panel.locator('#prfile').set_input_files(casepath)
        panel.locator('#prpass').fill(unlock)
        click('open')
        panel.locator('#confirmCase').wait_for()
        panel.locator('#confirmCase').check()
        assert panel.locator('[data-run=fill]').is_disabled()
        assert 'same passport number' in panel.locator('#journey').inner_text()
        panel.locator('#journey summary').filter(has_text='open prompts').click()
        panel.locator('#edit0').select_option('No')
        click('revise')
        panel.locator('#confirmCase').check()
        assert panel.locator('[data-run=fill]').is_enabled()
    def finish():
        try:panel.locator('#confirmCase').wait_for(state='attached',timeout=42000)
        except Exception:
            print(panel.locator('#prstatus').inner_text(),flush=True)
            raise
        return panel.locator('#prstatus').inner_text()
    def field(k,title,t='text',v=''):
        return f'<label for="{k}">{title}</label><input id="{k}" type="{t}" value="{v}">'
    def person(who,section,fields):
        return '<fieldset><legend>'+who+'</legend>'+(('<section><h3>'+section+'</h3>'+fields+'</section>') if section else fields)+'</fieldset>'
    bad=[]
    def route(r):
        u=r.request.url
        if u.endswith('/favicon.ico'):r.abort();return
        if u not in sites or r.request.method!='GET':bad.append(u);r.abort();return
        visits.append(u)
        r.fulfill(body='<!doctype html><meta charset="UTF-8"><header>'+heading+
            '</header><main>'+sites[u]+'</main>',content_type='text/html; charset=utf-8')
    cx.route('https://**/*',route)
    for rep in (False,True):
        heading='Representative PR Portal' if rep else 'My applications'
        home='https://prson-srpel.apps.cic.gc.ca/en/'+('rep/' if rep else '')+'application/8492106/'
        page=cx.new_page()
        events=[]
        page.on('console',lambda e:events.append(e.text) if e.text.startswith('TEST ') else None)
        script="""<script>document.addEventListener('change',e=>console.log('TEST '+e.target.id+'='+e.target.value))</script>"""
        visits=[]
        pa,sp='Principal applicant','Spouse / partner'
        links=''.join('<li><a href="'+home+f+'">IMM '+f+'</a></li>' for f in ['0008','5406','5669','5562'])
        if rep:
            links=links.replace('<a href="'+home+'5406">IMM 5406</a>','<button type="button" onclick="location.href=\''+home+'5406\'">Additional Family Information (IMM 5406)</button>')
        back='<a href="'+home+'">Back to application forms</a>'
        sites={
            home:'<h1>Application forms</h1><ul>'+links+'</ul><a href="'+home+'submit">Submit</a>',
            home+'0008':'<h1>IMM 0008</h1>'+person(pa,'',field('surname','Family name(s)')+field('dob','Date of birth','date'))+
                person(sp,'',field('given','Given names'))+'<a href="'+home+'0008/contact">Next</a>',
            home+'0008/contact':'<h1>IMM 0008</h1>'+person(pa,'',field('job','Current occupation'))+
                '<button type="button" onclick="location.href=\''+home+'\'">Save and continue</button>',
            home+'5406':'<h1>IMM 5406</h1>'+person(pa,'Parent 1',field('parent1','Full name'))+person(sp,'Parent 1',field('parent2','Full name'))+back,
            home+'5669':'<h1>IMM 5669</h1>'+person(sp,'Personal history 1',field('activity','Activity')+field('start','From','month'))+back,
            home+'5562':'<h1>IMM 5562</h1>'+person(sp,'Trip 1',field('trip','City and country')+field('departure','Departure date','date'))+back,
        }
        sites={k:v+script for k,v in sites.items()}
        page.goto(home);page.bring_to_front();page.wait_for_timeout(450);shortcut();page.wait_for_timeout(650)
        open_case()
        # This fixture intentionally resets on every GET. Persistence is tested separately.
        panel.locator('#verifyPages').uncheck()
        panel.locator('#allowSave').check()
        click('fill')
        status=finish()
        print('Navigation stop:',status,'/ visits:',len(visits),'events:',len(events),flush=True)
        assert 'end of the recognized form links' in status,(status,panel.locator('#prlog').inner_text())
        assert visits==[home,home+'0008',home+'0008/contact',home,home+'5406',home,home+'5669',home,home+'5562',home],visits
        assert sorted(events)==sorted('TEST '+v for v in ['surname=Example','dob=1990-08-19','given=Morgan','job=Analyst',
            'parent1=Taylor Example','parent2=Cameron Sample','activity=Coordinator','start=2016-01','trip=Bonn, Germany','departure=2024-01-02']),events
        with panel.expect_download() as f:click('report')
        text=f.value.path().read_text()
        report=json.loads(text)
        assert report['pagesChecked']==5 and [s['entered'] for s in report['forms']]==[4,2,2,2],report
        assert not any(s in text for s in ['8492106','Example','Morgan','2016','Bonn','Canada','http'])
        assert not bad,bad
        print('PASS installed PR run',heading,'one command, 5 form screens, 10 verified entries, 4 IMM forms, 2 adults, minimized report',flush=True)
        if not rep:
            def start(path,choice='fill'):
                if panel.locator('[data-run=detach]').count():click('detach')
                page.goto(home+path);page.bring_to_front();page.wait_for_timeout(300)
                panel.locator('#confirmCase').check()
                click(choice)
                reason=finish()
                print('PR check',path,choice,reason,flush=True)
                return reason
            events.clear()
            assert 'Review stops' in start('0008','compare')
            assert not events and page.url.endswith('contact')
            assert 'Save requires' in start('0008/contact') and page.url.endswith('contact')
            sites[home+'0008']=sites[home+'0008'].replace('value=""','value="Conflict"',1)
            events.clear()
            assert 'differs' in start('0008') and not events and not page.locator('#given').input_value()
            sites[home+'0008']=sites[home+'0008'].replace('value="Conflict"','value=""').replace('IMM 0008','IMM 0008 · Signature')
            assert 'Protected step' in start('0008') and not events
            sites[home+'0008']=sites[home+'0008'].replace(' · Signature','').replace('8492106','2384900')
            assert 'No safe next action' in start('0008') and page.url==home+'0008' and not bad
            from profile_entry import markup, answers
            sites[home+'profile']=markup('applicant').split('<fieldset><legend>Residential address</legend>')[0]+'<button>Save and continue</button></form></main>'
            assert 'Multiple application areas' in start('profile')
            assert not page.locator('#given').input_value()
            sites[home+'profile']=sites[home+'profile'].split('<main>',1)[1].split('</main>',1)[0]
            reason=start('profile')
            assert 'No safe next action' in reason,(reason,panel.locator('#prlog').inner_text())
            expected={**answers,'dob':'1990/08/19','correspondence_lang':'fr','mail_region':'ON','mail_country':'CA'}
            for k,v in expected.items():
                if k!='res_same':assert page.locator('#'+k).input_value()==v,k
            assert page.locator('#no').is_checked() and not page.title()
            print('PASS PR run matched 14 profile controls with a dependent province menu and untouched default submit button',flush=True)
            print('PASS review has zero writes, separate save permission, mismatch, signature stop and wrong-draft link rejected',flush=True)
        panel.once('dialog',lambda d:d.accept())
        click('close')
        assert not panel.locator('#journey').inner_text()
        page.close()
    cx.unroute('https://**/*',route)
