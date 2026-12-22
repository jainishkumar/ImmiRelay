// Independent roster and raw source values for checking the filing assistant.
// Uses local native HTML controls, never a government page or real credentials.
(() => {
 const Q=ImmiQA,S=PR_SCHEMA;
 const formSections={
 'IMM 0008':['identity','contact','profile','national'],
 'IMM 5669':['education','personal','addresses','background','organizations'],
 'IMM 5406':['family'],'IMM 5562':['travel']};
 function targetRows(c,p,form){
  const child=c.children.includes(p);
  let secs=formSections[form].filter(s=>s!=='profile'||c.adults[0]===p).map(id=>S.adult.find(s=>s.id===id));
  if(child){
   if(!Q.adult(c,p))secs=[];
   if(form==='IMM 0008')secs=[S.child,...secs.filter(s=>s.id!=='identity')];
  }
  const dest=[];
  for(const s of secs){
   for(const f of s.fields){
    dest.push({section:s.title,label:f.l,key:f.k,value:p.data[f.k]||'',type:f.t,options:f.o});
    if(f.detail&&p.data[f.k]==='Yes'){
     dest.push({section:s.title,label:'Explanation: '+f.l,key:f.k+'_details',value:p.data[f.k+'_details']||'',type:'textarea'});
    }
   }
   for(const t of s.tables||[]){
    for(const [j,row] of (p.rows[t.k]||[]).entries()){
     for(const f of t.columns)dest.push({section:t.title+' · entry '+(j+1),label:f.l,key:[t.k,j,f.k].join('.'),
       type:f.k==='to'&&!row.to?'text':f.t,value:row[f.k]||((f.k==='to'&&row.from)?'Present':'')});
    }
   }
  }
  return dest;
 }
 function verifyCase(c,i){
  const config=Q.specs[i][1],err=IR.issues(c).items;
  if(!c.demo || c.program!=='pnp')throw Error('Fictional PNP data only.');
  if(config.fault){
    if(!err.some(x=>x.message.toLowerCase().includes(config.rule)))throw Error('Expected issue was missed in case '+(i+1));
  }else if(err.length)throw Error('Unexpected intake warning in case '+(i+1));
  if(c.children.length!==(config.kids||[]).length || c.adults.length!==(config.sp?2:1))throw Error('Roster mismatch');
  c.children.forEach((p,k)=>{if(IR.adultChild(p)!==(config.kids[k]>=18))throw Error('Age rule mismatch');});
  return err;
 }
 function compare(c,p,form,guide){
  const rows=targetRows(c,p,form);
  if(rows.length!==guide.length)throw Error('Unexpected row count in '+form);
  // Use section + field + row identity, never page position or surname alone.
  const byID=new Map(guide.map(r=>[r.section+'|'+r.key,r]));
  if(byID.size!==rows.length)throw Error('Duplicate key within form section');
  for(const f of rows){
   const item=byID.get(f.section+'|'+f.key);
   if(!item||item.label!==f.label||item.value!==f.value||item.form!==form)throw Error('Wrong source for '+form+' '+f.key);
  }
  return rows;
 }
 function control(f){
  let e;
  if(f.type==='select'||f.type==='yesno'){
   e=document.createElement('select');
   for(const s of ['',...(f.type==='yesno'?['Yes','No','Unsure']:f.options)])e.add(new Option(s,s));
  }else if(f.type==='textarea')e=document.createElement('textarea');
  else{
   e=document.createElement('input');
   e.type=['month','date','number'].includes(f.type)?f.type:'text';
  }
  e.setAttribute('aria-label',f.label);
  e.autocomplete='off';
  e.disabled=true;
  return e;
 }
 function runCase(c,i,mount=null){
  const warnings=verifyCase(c,i), report={index:i,warnings,ok:true,forms:[],slots:0,blank:0,read:0};
  for(const form of Q.forms){
   const a={form,people:[],slots:0,blank:0,read:0};
   report.forms.push(a);
   for(const p of Q.all(c)){
    const guide=IR.guide(c,form,p.id);
    const rows=compare(c,p,form,guide);
    if(!rows.length)continue;
    const byID=new Map(guide.map(r=>[r.section+'|'+r.key,r]));
    const checked=[];
    // Reverse the local destination order to detect positional assumptions.
    for(const f of rows.slice().reverse()){
     const e=control(f);
     const item=byID.get(f.section+'|'+f.key);
     if(item.value){
      e.value=item.value;
      e.dispatchEvent(new Event('input',{bubbles:true}));
      e.dispatchEvent(new Event('change',{bubbles:true}));
     }
     if(e.value!==f.value)throw Error('Local read-back mismatch in '+form+' '+f.key);
     a.slots++;
     if(f.value)a.read++;else a.blank++;
     checked.push({f,e});
    }
    a.people.push({name:IR.personName(p),role:p.role,slots:rows.length,read:rows.filter(r=>r.value).length});
    if(mount)mount(form,p,checked.reverse());
   }
   report.read+=a.read;report.blank+=a.blank;report.slots+=a.slots;
  }
  return report;
 }
 Object.assign(Q,{runCase,targetRows,compare,verifyCase,control});
})();
