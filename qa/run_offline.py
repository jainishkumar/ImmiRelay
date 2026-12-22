import os
from playwright.sync_api import sync_playwright
from pathlib import Path
base=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
 p=b.new_page();p.goto((base/'docs'/'ImmiRelay.html').as_uri())
 for js in ['cases.js','check.js']:p.evaluate('()=>{'+(base/'qa'/js).read_text()+'}')
 test=p.evaluate("""()=>ImmiQA.specs.map((a,i)=>ImmiQA.runCase(ImmiQA.make(i),i))""")
 print(len(test),'scenarios,',sum(len(x['warnings'])>0 for x in test),'flagged')
 print(sum(x['read'] for x in test),'read',sum(x['blank'] for x in test),'empty')
 for i in range(4):
  print(test[0]['forms'][i]['form'],sum(len(x['forms'][i]['people']) for x in test),sum(x['forms'][i]['read'] for x in test))
 b.close()
