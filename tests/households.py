"""Check the actual packaged filing assistant with synthetic encrypted cases.

This run covers the four form views, not a write on a government website.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
import os,subprocess,sys
root=Path(__file__).resolve().parents[1]
def run():
  with TemporaryDirectory() as d,sync_playwright() as pw:
    tmp=Path(d)
    archive=tmp/'operator.zip'
    subprocess.run([sys.executable,'build.py','--verification',str(archive)],check=True)
    with ZipFile(archive) as z:z.extractall(tmp)
    ext=str(tmp/'Portal-Copilot')
    cx=pw.chromium.launch_persistent_context(str(tmp/'empty'),executable_path=os.environ['CHROME'],headless=True,
        ignore_default_args=['--disable-extensions'],args=['--disable-extensions-except='+ext,'--load-extension='+ext])
    try:
      w=cx.service_workers[0] if cx.service_workers else cx.wait_for_event('serviceworker',timeout=12000)
      cx.set_offline(True)
      panel=cx.new_page()
      panel.set_default_timeout(6000)
      panel.goto(w.url.rsplit('/',1)[0]+'/sidepanel.html')
      lab=cx.new_page()
      lab.goto((root/'docs'/'ImmiRelay.html').as_uri())
      for js in ['cases.js','check.js']:lab.evaluate('()=>{'+(root/'qa'/js).read_text()+'}')
      n=lab.evaluate('ImmiQA.specs.length')
      assert n>=36
      total=shown=guard=households=views=0
      for i in range(n):
        # Generate the encrypted shared file using the actual offline intake.
        result=lab.evaluate("""async i=>{
          const c=ImmiQA.make(i);
          const file=await IR.seal(IR.handoff(c),'ImmiRelay-Examples-2026');
          const copy=await IR.unseal(file,'ImmiRelay-Examples-2026',true);
          const q=ImmiQA.runCase(copy,i);
          return {file,n:ImmiQA.all(c).length,guard:q.warnings.length>0,rows:q.read,slots:q.slots,
           people:ImmiQA.all(c).map(p=>({id:p.id,forms:ImmiQA.forms.map(form=>({form,rows:ImmiQA.targetRows(c,p,form).map(r=>[r.label,r.value])}))}))};
        }""",i)
        file=tmp/('TEST-'+str(i+1)+'.immirelay')
        file.write_text(result['file'])
        panel.bring_to_front()
        panel.locator('[data-action="open"]').first.click()
        panel.locator('#casefile').set_input_files(str(file))
        panel.locator('#password').fill('ImmiRelay-Examples-2026')
        panel.locator('[data-action="modalgo|open"]').click()
        panel.locator('[data-action="person|'+result['people'][0]['id']+'"]').first.wait_for(state='attached')
        nslots=nvalues=0
        for person in result['people']:
          panel.locator('[data-action="person|'+person['id']+'"]').first.click()
          for f in person['forms']:
            panel.locator('#form').select_option(f['form'])
            # Inspect all visible values of this person's actual extension view.
            got=panel.locator('#guideRows .rowline').evaluate_all("""els=>els.map(e=>{
              const b=e.querySelector('[data-copy]');
              return [e.querySelector('label').textContent,b.dataset.copy,b.disabled];
            })""")
            expected=[[label,value,not bool(value)] for label,value in f['rows']]
            assert got==expected,(i+1,f['form'],len(got),len(expected))
            assert panel.locator('#authorizeEntry').count()==0
            nslots+=len(got); nvalues+=sum(not z[2] for z in got);views+=1
        assert nslots==result['slots'] and nvalues==result['rows']
        total+=nslots;shown+=nvalues;guard+=int(result['guard']);households+=result['n']
        print('PASS side-panel case',i+1,'people',result['n'],'populated',nvalues,'review',result['guard'],flush=True)
      print('PASS installed household suite',n,'files',guard,'with review findings',households,'people',views,'form selections',total,'answer slots',shown,'populated',flush=True)
    finally:cx.close()
if __name__=='__main__':run()
