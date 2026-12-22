(() => {
 const Q=ImmiQA;
 const at=id=>document.getElementById(id);
 const el=(tag,t,container,cls='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=t;container.append(e);return e;};
 at('logo').src=BRAND['ImmiRelay-Primary'];
 const names=['Application','Schedule A','Family','Travel'];
 let i=5,form=0,person=0,record,review;
 function status(text,bad=false){at('verdict').className='note'+(bad?' warn':'');at('verdict').textContent=text;}
 function pick(){
  record=Q.make(i);
  review=Q.verifyCase(record,i);
  at('quick').value=i;
  [...at('cases').children].forEach((e,j)=>e.setAttribute('aria-pressed',String(i===j)));
  at('caption').textContent='Case '+Q.pad(i+1)+' · '+Q.all(record).length+' people';
  at('title').textContent=Q.specs[i][0];
  status(review.length?'Expected review · '+review.map(x=>x.person+' – '+x.message).join(' / '):'Ready to test · The sample has no core intake warnings.',review.length>0);
  form=Q.specs[i][1].form?Q.forms.indexOf('IMM '+Q.specs[i][1].form):0;
  person=0;pickForm();
 }
 function pickForm(){
  const candidates=Q.all(record).filter(p=>form===0||Q.adult(record,p));
  if(person>=candidates.length)person=0;
  const people=at('people');people.replaceChildren();
  candidates.forEach((p,j)=>people.add(new Option(IR.personName(p)+' · '+p.role,j)));
  people.value=person;
  [...at('tabs').children].forEach((e,j)=>e.setAttribute('aria-pressed',String(form===j)));
  draw(false);
 }
 function draw(fill){
  const p=Q.all(record).filter(p=>form===0||Q.adult(record,p))[person];
  const dest=at('dest');dest.replaceChildren();
  let count=0,skips=0,section=null,group;
  const add=(rows)=>{
   for(const {f,e} of rows){
    if(f.section!==section){
      section=f.section;group=el('section','',dest);el('h3',section,group);
    }
    const label=el('label',f.label,group,'entry'+(f.value?'':' empty'));
    if(!fill)e.value='';
    if(!f.value){skips++;e.setAttribute('placeholder','No source answer');}
    else count++;
    label.append(e);
   }
  };
  if(fill)Q.runCase(record,i,(name,who,rows)=>{if(name===Q.forms[form]&&p===who)add(rows);});
  else add(Q.targetRows(record,p,Q.forms[form]).map(f=>({f,e:Q.control(f)})));
  at('details').textContent=fill?count+' read back · '+skips+' left blank':count+' available · '+skips+' without answers';
  at('place').textContent=fill?'Repeat local fill':'Fill local fields';
  dest.scrollTop=0;
 }
 Q.forms.forEach((name,j)=>{
   const btn=el('button',name,at('tabs')); el('small',names[j],btn);
   btn.onclick=()=>{form=j;pickForm();};
 });
 Q.specs.forEach(([title,s],j)=>{
  const b=el('button','',at('cases'),'case');el('span',Q.pad(j+1),b);el('b',title,b);
  if(s.fault)el('small','Review expected · IMM '+s.form,b);
  b.onclick=()=>{i=j;pick();};
  at('quick').add(new Option(Q.pad(j+1)+' · '+title,j));
 });
 at('quick').onchange=()=>{i=+at('quick').value;pick();};
 at('people').onchange=()=>{person=+at('people').value;draw(false);};
 at('place').onclick=()=>draw(true);
 at('save').onclick=async()=>{
   const caseNo=Q.pad(i+1);
   const data=await IR.seal(IR.handoff(record),'ImmiRelay-Examples-2026');
   const a=document.createElement('a');
   a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));
   a.download='ImmiRelay-TEST-'+caseNo+'.immirelay';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
 };
 const tick=()=>new Promise(r=>setTimeout(r,1));
 at('run').onclick=async()=>{
  const b=at('run');b.disabled=true;
  let ok=0,read=0,blank=0,flags=0,people=0;
  try{
   for(let k=0;k<Q.specs.length;k++){
    b.textContent='Running '+(k+1)+' / '+Q.specs.length;await tick();
    const c=Q.make(k);
    const v=Q.runCase(c,k);
    read+=v.read;blank+=v.blank;flags+=Number(v.warnings.length>0);people+=Q.all(c).length;ok++;
   }
   const stats=at('stats');stats.replaceChildren();
   for(const [v,t] of [[ok+' / '+Q.specs.length,'Expected outcomes'],[people,'People tested'],[read.toLocaleString('en-CA'),'Local answers checked'],[flags+' / 12','Planned errors caught']]){
    const div=el('div','',stats);el('b',v,div);el('small',t,div);
   }
   draw(true);
   if(!review.length)status('All four local guides checked. '+blank+' empty source answers stayed blank across the suite. Select a form or person to inspect the sample.');
  }catch(e){status('Check stopped at case '+(ok+1)+'. '+e.message,true);}
  finally{b.disabled=false;b.textContent='Run 36 cases again';}
 };
 pick();
})();
