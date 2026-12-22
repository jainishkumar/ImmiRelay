# Exercise shipped functions against intercepted, network-disabled synthetic forms only.
from pathlib import Path
from zipfile import ZipFile
from playwright.async_api import async_playwright
import asyncio,html,collections,json
from itertools import groupby
h=html.escape
import os,sys,subprocess
from tempfile import TemporaryDirectory
root=Path(__file__).resolve().parents[1]
site='https://prson-srpel.apps.cic.gc.ca/en/application/synthetic-fixture'
tally=collections.Counter()
with TemporaryDirectory() as temp:
 archive=Path(temp)/'candidate.zip'
 subprocess.run([sys.executable,'build.py','--verification',str(archive)],check=True)
 print('Entry engine ZIP SHA-256',__import__('hashlib').sha256(archive.read_bytes()).hexdigest(),flush=True)
 with ZipFile(archive) as z:
  fns={k:z.read('Portal-Copilot/'+k+'.js').decode() for k in ['target','rows']}
async def main():
 async with async_playwright() as w:
  b=await w.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
  lab=await b.new_page()
  await lab.goto((root/'docs/household-tests.html').as_uri())
  cases=await lab.evaluate("""()=>ImmiQA.specs.map((s,i)=>{let c=ImmiQA.make(i);return {bad:IR.issues(c).items.length>0, people:ImmiQA.all(c).map(p=>({who:p.role,
   forms:ImmiQA.forms.map(form=>({form,items:ImmiQA.targetRows(c,p,form).filter(f=>
       form==='IMM 0008'?p===c.adults[0]&&['surname','given','dob'].includes(f.key):f.key.includes('.'))}))}))}})""")
  jobs=asyncio.Queue()
  for role in ['applicant','representative']:
   for number,c in enumerate(cases,1):
    if c['bad']:
     tally['review records skipped '+role]+=1
     continue
    for p in c['people']:
     for form in p['forms']:
      if form['items']:jobs.put_nowait((number,role,p['who'],form))
  async def worker():
   page=await b.new_page(viewport=dict(width=1250,height=770))
   await page.context.set_offline(True)
   async def route(r):
    if r.request.url==site:await r.fulfill(body=body,content_type='text/html; charset=utf-8')
    else:await r.abort()
   await page.route('**/*',route)
   while not jobs.empty():
    try:num,role,who,form=jobs.get_nowait()
    except asyncio.QueueEmpty:return
    name=form['form'];items=form['items'];identity=name=='IMM 0008'
    expected={f['key']:f['value'] for f in items if f['value'] and f['value']!='Present'}
    if not expected:continue
    title='My applications' if role=='applicant' else 'Your applications dashboard'
    body=title+'<main><h1>'+name+'</h1><fieldset><legend>'+h(who)+'</legend>'
    for section,fields in groupby(items,key=lambda x:x['section']):
     if not identity:body+='<fieldset><legend>'+h(section)+'</legend>'
     for f in list(fields)[::-1]:
      k=f['key'];field=h(k)
      label={'given':'Given name(s)','surname':'Family name(s)','dob':'Date of birth'}.get(k,f['label'])
      body+='<div><label for="'+field+'">'+h(label)+'</label>'
      fieldType=f['type']
      if fieldType=='textarea':body+='<textarea id="'+field+'"></textarea>'
      else:body+='<input id="'+field+'" type="'+(fieldType if fieldType in ['date','month','email'] else 'text')+'">'
      body+='</div>'
     if not identity:body+='</fieldset>'
    body+='<label for="untouched">Declaration</label><input id="untouched"></fieldset></main>'
    await page.goto(site)
    js=fns['target' if identity else 'rows']
    arg='req' if identity else 'spec,req'
    result=await page.evaluate("""async a=>{const go= (req) => ("""+js+""")("""+arg.replace('spec','a.spec')+""");const s=go(null);
      if(s.error)return s;
      const batch=s.fields.filter(f=>f.available&&a.expected[f.key]).map(f=>({key:f.key,value:a.expected[f.key]}));
      if(batch.length!==Object.keys(a.expected).length)return {error:'unmatched',keys:Object.keys(a.expected).filter(k=>!batch.find(b=>b.key===k))};
      const r=await go({batch,token:s.token,role:a.role});
      if(r.error||!r.verified)return r;
      for(let [k,v] of Object.entries(a.expected))if(document.getElementById(k).value!==v)return {error:k};
      if(document.getElementById('untouched').value)return {error:'declaration'};
      return {ok:true,fields:r.count};
     }""",{'role':role,'expected':expected,'spec':{'form':name,'person':who}})
    if not result.get('ok'):print('FAIL',num,role,who,name,result,flush=True);tally['failed']+=1
    else:tally[role+' '+name+' checks']+=1;tally[role+' '+name+' fields']+=result['fields']
    jobs.task_done()
   await page.close()
  print('Starting',jobs.qsize(),'synthetic form groups',flush=True)
  await asyncio.gather(*(worker() for i in range(5)))
  await b.close()
  print(json.dumps(dict(tally),sort_keys=True),flush=True)
  assert not tally['failed']
  assert sum(v for k,v in tally.items() if k.endswith('checks'))==270
  assert sum(v for k,v in tally.items() if k.endswith('fields'))==5248
asyncio.run(main())
