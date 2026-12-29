'use strict';
// Local synthetic fixtures only. This test deliberately never imports live customer data.
const assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
require('../web/schema.js');require('../web/core.js');require('../web/relay.js');require('../web/keys.js');
const root=path.resolve(process.argv[2]||'../QA27/pack'),out=path.resolve(process.argv[3]||'../candidate-0.15.0-output/qa');
const password='ImmiRelay-QA-Only-2026!';
const entries=fs.readdirSync(root).filter(x=>/^\d\d-/.test(x));assert.equal(entries.length,27);
const sample={surname:'Tester',given:'Jordan',aliases:'None',dob:'1986-07-18',birth_country:'Canada',uci:'QA-000000',status_date:'2010-03-01',status_proof:'QA synthetic status record',residence:'18 Example Road, Ottawa, Ontario, Canada',mailing:'Same as residential',phone:'613-555-0100',email:'qa@example.invalid',marital:'Married',union_date:'2021-06-10',first_contact:'2020-05-12, online',meeting:'2020-09-10, Ottawa',cohabitation:'2021-06-10 to present, Ottawa',communication:'English, daily phone and in-person',support:'Joint household expenses',future:'Settle together in Canada',guardian:'QA parent / legal guardian',consent_explanation:'Fictional custody order and consent record',dependency:'Dependent child, fictional documented parent relationship',care:'Lives with legal guardian',community:'QA selected community',issuer:'Fictional issuing authority',reference:'QA reference only',issued:'2026-11-01',expires:'2027-11-01',employer:'Example Community Services Ltd.',offer_reference:'QA offer 001',noc:'12200',hours:'40',wage:'28 CAD/hour',location:'Fictional workplace in intended community',work_evidence:'QA employment letters for qualifying period',settlement_plan:'2026-11-15, example settlement provider',funds:'CAD 35000, fictional savings',language:'QA language test, four scores documented',education:'QA credential and transcript',csq_number:'QA-CSQ-001',csq_date:'2026-10-01',csq_stream:'Fictional selected stream',csq_members:'Principal applicant and declared family',destination:'Montréal',business_type:'Fictional selected category',approval:'QA approval reference',investment:'CAD 150000, synthetic record',source:'Documented fictional business savings',ownership:'QA business ownership records',plan:'Fictional business plan',origin:'Fictional origin details recorded in existing case',current_country:'Current country per fictional case',claim:'Fictional protection circumstances for testing only',family:'All members declared in synthetic household',contact:'qa@example.invalid',organization:'Example Refugee Support Organization',representative:'Jordan Tester',role:'Authorized fictional representative',address:'18 Example Road, Ottawa',date:'2026-10-01',settlement:'Fictional Toronto settlement plan',requestor:'Jordan Tester',landing_date:'2022-01-01',relationship:'Spouse / parent as applicable to synthetic case',request_date:'2026-03-01',family_location:'Fictional overseas household',decision_authority:'Fictional protection authority',decision_date:'2026-08-01',decision_reference:'QA decision only',grounds:'Synthetic individualized humanitarian circumstances',establishment:'Synthetic establishment evidence',child_impact:'Fictional child care and education impact',hardship:'Synthetic hardship evidence only',safe_contact:'qa@example.invalid',facts:'Synthetic confidential test narrative',basis:'Fictional permit grounds',first_date:'2020-10-01',current_expiry:'2027-10-01',landing_place:'Toronto',copr:'QA-COPR-001',card_number:'QA-CARD-001',card_issued:'2022-02-01',card_expiry:'2026-12-01',outside_country:'Egypt',travel_date:'2027-01-15',street:'18 Example Road',city:'Ottawa',region:'Ontario',country:'Canada',postal:'K1A 0B1',activity:'Employed',institution:'Example Employer',from:'2022-01-01',to:'',expiry:'2027-10-01',conditions:'Fictional permit conditions'};
function answer(f,mid,c,variant){
 if(f.k==='cosigner')return variant?'Yes':'No';
 if(f.k==='outside')return c.pathway==='prtd'?'Yes':'No';
 if(f.k==='previous_card'||f.k==='identified'||f.k==='met'||f.k==='cohabiting'||f.k==='family_knows'||f.k==='safe_to_contact'||f.k==='declared'||f.k==='both_parents')return 'Yes';
 if(f.k==='children')return c.children.length?'Yes':'No';
 if(f.k==='adoption')return c.pathway==='adopted'?'Yes':'No';
 if(f.k==='parents_deceased')return c.pathway==='orphan'?'Yes':'No';
 if(f.k==='absent')return c.pathway==='prtd'?'Yes':'No';
 if(f.k==='status'&&f.t==='select')return 'Canadian citizen';
 if(f.k==='reason'&&mid==='pr_status_v2')return c.pathway==='prtd'?'PRTD':'Renewal';
 if(f.k==='applicant_type')return c.pathway==='adopted'?'Adopted child':c.pathway==='orphan'?'Orphaned relative':'Biological child';
 if(f.k==='adoption_stage')return 'Completed';
 if(f.t==='yesno')return 'No';
 if(f.t==='select')return f.o[0];
 if(f.t==='date')return sample[f.k]||'2026-01-01';
 if(f.t==='number')return sample[f.k]||'3';
 return sample[f.k]||('QA fictional '+f.l.toLowerCase());
}
function upgrade(c,variant=false){
 assert(c.demo===true);
 for(const mid of IR.reviewModules(c)){
  const sec=PR_SCHEMA.modules[mid],m=c.modules[mid]??={data:{},rows:{}};
  for(const f of sec.fields)if(IR.condition(f,m.data)){m.data[f.k]=answer(f,mid,c,variant);if(f.detail&&m.data[f.k]==='Yes')m.data[f.k+'_details']='Fictional supporting evidence for this test.';
  }
  for(const t of sec.tables)if(t.requiredReview&&IR.condition(t,m.data)){m.rows[t.k]=[Object.fromEntries(t.columns.map(f=>[f.k,answer(f,mid,c,variant)]))];}
 }
 // Cosigner module is activated after sponsor answer.
 if(variant&&IR.reviewModules(c).includes('cosigner_v2')){
  const sec=PR_SCHEMA.modules.cosigner_v2,m=c.modules.cosigner_v2={data:{},rows:{}};
  for(const f of sec.fields)if(IR.condition(f,m.data))m.data[f.k]=answer(f,'cosigner_v2',c,variant);
 }
 if(c.program==='prcard'){
  const m=c.modules.pr_residency_v2,st=c.modules.pr_status_v2.data;
  st.landing_date='2022-01-01';
  for(const t of ['addresses','work']){m.rows[t][0].from=st.landing_date;m.rows[t][0].to='';}
  if(c.pathway==='prtd'){m.rows.trips=[{departure:'2026-11-01',return:'',country:'Egypt',reason:'Family visit',category:'Ordinary absence',evidence:'QA travel records'}];m.rows.addresses=[{...m.rows.addresses[0],to:'2026-10-31'},{...m.rows.addresses[0],from:'2026-11-01',to:'',country:'Egypt',city:'Cairo',region:'Cairo',postal:'',street:'18 Fictional Street'}];}
 }
 IR.validateCase(c);return c;
}
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const results=[],registry=[];
 const key=await FirmKeys.create({firm:'QA Test Firm',consultant:'Test reviewer',email:'qa@example.invalid',licence:'',logo:''},'QA-Firm-Password-2026!');
 const firm=await FirmKeys.open(key.backup,'QA-Firm-Password-2026!');
 for(const [i,name] of entries.entries()){
  const c=upgrade(JSON.parse(fs.readFileSync(path.join(root,name,name+'.json'))),i%2===0);
  const base=IR.practiceWorkflow(c),heal=IR.practiceWorkflow(c,{fault:'label'});
  assert.equal(base.failures.length,0,name);assert.equal(heal.checked,base.checked,name);assert(heal.recovered.length>0,name);
  assert.equal(IR.practiceWorkflow(c,{fault:'reorder'}).checked,base.checked,name);
  for(const fault of ['duplicate','conflict','unknown','length'])assert(IR.practiceWorkflow(c,{fault}).failures.length>0,name+' '+fault);
  assert.equal(base.submitted,false);assert.equal(heal.submitted,false);
  const formatting=structuredClone(c);formatting.adults[0].data.surname='  '+formatting.adults[0].data.surname+'  ';
  assert(IR.practiceWorkflow(formatting,{fault:'length-recover'}).recovered.some(x=>x.includes('field limit')),name+' length recovery');
  const review=IR.pathwayReview(c);assert.equal(review.items.length,0,name+' '+JSON.stringify(review.items));
  const token=await FirmKeys.invite(firm,'offline',[],c.id,c.pathway||'pnp'),inv=await Relay.readInvitation(token,'offline');
  assert.equal(inv.pathway,c.pathway||'pnp');
  // The transport test uses an isolated disposable envelope. Demo datasets
  // themselves must remain blocked from real client returns/live portal entry.
  let returned=structuredClone(c);delete returned.demo;returned.collection={conditions:{},requests:[],status:{}};returned.documents={};returned.attachments=[];
  const envelope=await Relay.sealReturn(inv,returned),decoded=await FirmKeys.readReturn(firm,envelope);
  assert.deepEqual(decoded,returned);
  await assert.rejects(Relay.sealReturn(inv,{...returned,demo:true}));
  const raw=await IR.seal(c,password),restored=await IR.unseal(raw,password,true);assert.deepEqual(restored,c);assert.equal(restored.demo,true);
  fs.mkdirSync(path.join(out,name),{recursive:true});fs.writeFileSync(path.join(out,name,name+'.immirelay'),raw);fs.writeFileSync(path.join(out,name,name+'.json'),JSON.stringify(c,null,2));
  const rows=IR.pathwayQuestions(c).map(({value,...q})=>({...q,key:q.key.replace(/person\.[^.]+/,'person.'+q.role),sourcePath:q.sourcePath.replace(/person\.[^.]+/,'person.'+q.role)}));
  registry.push({branch:IR.pathway(c).id,title:IR.pathway(c).title,mode:IR.pathway(c).automation,questions:rows,checklist:IR.checklist(c).map(({person,...d})=>d)});
  results.push({branch:c.pathway||'pnp',mapped:base.questionCount,readBack:base.checked,structuredFindings:review.items.length,coreFindings:base.findings.length,conflictGuards:4,recoveries:heal.recovered.length,offline:base.completed});
  console.log('PASS',name,base.questionCount,'mapped,',base.checked,'read back,',base.findings.length,'review findings; encrypted round trip and 4 stop guards');
 }
 fs.writeFileSync(path.join(out,'question-mapping.json'),JSON.stringify(registry,null,2));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));
 fs.writeFileSync(path.join(out,'README.txt'),'Fictional QA cases only. All case files carry demo=true. Import in Portal Copilot v0.15.0 for offline practice; NEVER enter in a real IRCC draft. Password: '+password+'\nQuestion mapping identifies intake-to-form review groups, not verified live DOM selectors. Read-back and fault checks are simulated.\n');
 console.log('PASS all 27 encrypted invitations + return transport + demo file handoff + offline field readback and guard tests');
})().catch(e=>{console.error(e);process.exitCode=1});
