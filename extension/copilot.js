const DRAFT_VERIFICATION = false;
// A fresh toolbar click gives temporary access to a single active page.
function attachCopilot(principal, context) {
 const allowWrite = false;
 const root=document.getElementById('portalControls');
 if(!root)return;
 const output=document.createElement('div');
 output.setAttribute('role','status');
 const scan=document.createElement('button');
 scan.className='btn primary small';
 scan.textContent='Check active form';
 root.append(scan,output);
 const fail=()=>output.textContent='Access unavailable. Click the extension icon on the intended application tab. No automatic retries.';
 async function target(){
  const [t]=await chrome.tabs.query({active:true,currentWindow:true});
  if(!t?.url?.startsWith('https://prson-srpel.apps.cic.gc.ca/en/'))throw Error();
  return t;
 }
 scan.onclick=async()=>{
  scan.disabled=true;
  try{
   output.replaceChildren();
   const tab=await target();
   const [frame]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:inspectPrincipal,args:[null]});
   if(!root.isConnected)return;
   if(frame?.result?.profile){
    output.textContent='Profile detected · read only. '+frame.result.profile.join(' · ')+'. Check the date format manually. No answers were transferred.';
    return;
   }
   if(!frame?.documentId||!frame?.result?.fields){output.textContent=frame?.result?.error||'No supported form.';return}
   const fields=frame.result.fields;
   const rows=IR.match(fields,principal);
   const ready=rows.filter(r=>['given','surname','dob'].includes(r.key)&&r.status==='matched'&&r.empty&&rows.filter(o=>o.key===r.key).length===1);
   output.textContent=ready.length+' unique blank identity field(s). '+((allowWrite&&DRAFT_VERIFICATION)?'Verify before filling.':'Read-only preview. Practice answers stay here.');
   if(!allowWrite||!DRAFT_VERIFICATION)return;
   for(const row of ready){
    const action=document.createElement('button');
    action.className='btn small';
    action.textContent='Review '+row.label;
    action.onclick=async()=>{
     output.replaceChildren();
     try{
      if(!confirm('Verify principal applicant '+IR.personName(principal)+' and the intended application. Fill only '+row.label+' with '+row.value+'? A portal may auto-save.'))return;
      const current=await target();
      if(current.id!==tab.id||current.url!==tab.url||!root.isConnected)throw Error();
      const [done]=await chrome.scripting.executeScript({target:{tabId:tab.id,documentIds:[frame.documentId]},func:inspectPrincipal,args:[{snapshot:JSON.stringify(fields),id:row.id,value:row.value}]});
      output.textContent=done?.result?.verified?'Field value checked. Verify it visually. Saving is not confirmed.':done?.result?.error||'Unable to verify. Check manually.';
     }catch{fail()}
    };
    output.append(action);
   }
  }catch{fail()}finally{scan.disabled=false}
 };
}
