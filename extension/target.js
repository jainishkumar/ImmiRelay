// Runs in Chrome's isolated world. Never reads field values out of the page.
function inspectPrincipal(request) {
  const path = location.pathname;
  const allowed = location.origin === 'https://prson-srpel.apps.cic.gc.ca' &&
    /^\/en\/(?:rep\/)?application(?:s)?(?:\/|$)/.test(path);
  if (!allowed || window !== top || document.querySelector('input[type=password]')) return {error:'Unsupported page'};
  const visible = node => node.getClientRects().length && node.checkVisibility({opacityProperty:true, visibilityProperty:true});
  // The applicant profile is a different form. Report only fixed, recognized
  // field names. No values or page text leave the tab in this branch.
  if (/your profile/i.test(document.body.innerText) &&
      /principal applicant/i.test(document.body.innerText) &&
      !/\bIMM\s*0008\b/i.test(document.body.innerText)) {
    if (request) return {error:'Profile is read-only'};
    const expected=['Family name(s)','Given name(s)','Date of birth (YYYY/MM/DD)'];
    const candidates=[...document.querySelectorAll('fieldset')].filter(visible).filter(box=>{
      const controls=[...box.querySelectorAll('input[type=text],input:not([type])')].filter(visible);
      if(controls.length!==3||controls.some(x=>x.disabled||x.readOnly))return false;
      const labels=controls.map(input=>{
        const group=input.parentElement?.parentElement;
        if(!group||group.querySelectorAll('input').length!==1)return null;
        const found=[...group.querySelectorAll('label')].filter(visible).map(x=>x.innerText.trim()).filter(x=>expected.includes(x));
        return found.length===1?found[0]:null;
      });
      return expected.every(name=>labels.includes(name));
    });
    return candidates.length===1?{profile:expected}:{error:'Applicant profile layout is ambiguous. Review manually.'};
  }
  const headings = [...document.querySelectorAll('h1,h2,h3,legend')].filter(visible);
  const principal = headings.filter(el=>/^principal applicant$/i.test(el.innerText.trim()));
  if (principal.length !== 1 || !headings.some(el=>/\bIMM\s*0008\b/i.test(el.innerText))) return {error:'Expected IMM 0008 and a unique principal applicant section'};
  const scope = principal[0].closest('fieldset, section');
  if (!scope || headings.some(el=>scope.contains(el)&&/spouse|partner|depend[ae]nt|parent|declaration|signature/i.test(el.innerText))) return {error:'Unclear applicant context'};
  const list = [...scope.querySelectorAll('input')].filter(el=>visible(el)&&['text','date'].includes(el.type)&&!el.disabled&&!el.readOnly&&el.labels?.length===1&&visible(el.labels[0]));
  const describe = (el,index)=>({id:String(index),label:el.labels[0].innerText.replace(/\s*(?:\*|\(required\))\s*$/i,'').trim(),context:'principal',type:el.type,empty:el.value==='',max:el.maxLength});
  const fields = list.map(describe);
  if (!request) return {fields};
  if (JSON.stringify(fields)!==request.snapshot) return {error:'Form changed. Scan again.'};
  const key=fields[Number(request.id)];
  const eligible = [/^(family name|surname|last name)$/i,/^(given names?|first and middle names)$/i,/^(date of birth|birth date)$/i];
  const pattern=eligible.find(p=>p.test(key?.label));
  if (!pattern || fields.filter(f=>pattern.test(f.label)).length!==1 ||
      (key.type==='date')!==(pattern===eligible[2])) return {error:'Unapproved or ambiguous question'};
  const el=list[Number(request.id)];
  if (!el || !el.isConnected || !visible(el) || el.value || !request.value || el.maxLength>=0&&el.maxLength<request.value.length) return {error:'Destination changed or nonempty'};
  const copy=el.cloneNode(false); copy.value=request.value;
  if (copy.value!==request.value || !copy.validity.valid) return {error:'Value incompatible with field'};
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,request.value);
  el.dispatchEvent(new Event('input',{bubbles:true}));
  el.dispatchEvent(new Event('change',{bubbles:true}));
  return {verified:el.isConnected&&el.value===request.value};
}
