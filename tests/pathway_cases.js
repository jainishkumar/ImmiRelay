// Test-only fictional intake generation. No network access, real identifiers,
// or live portal writes. Every generated record carries demo=true.
'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('node:path');
for(const name of ['extension/schema.js','extension/core.js','extension/portal-step.js','extension/agent-run.js'])vm.runInThisContext(fs.readFileSync(name,'utf8'),{filename:name});
const S=PR_SCHEMA,paths=S.pathways;
const expected={
 Economic:['Francophone Community Immigration Pilot','Rural Community Immigration Pilot','Provincial Nominee Program (PNP)','Quebec Skilled Workers Program','Quebec Selected Investor Program','Quebec Entrepreneur Program','Quebec Self-Employed Persons Program','Atlantic Immigration Program'],
 Family:['Spouse','Common-law Partner','Conjugal Partner','Dependent Child','Other Relative','Adopted child/Child to be adopted in Canada','Orphaned sibling/nephew/niece/grandchild'],
 Refugee:['Government Assisted Refugees Program','One-year window of opportunity (OYW)','The Private Sponsorship of Refugees (PSR) program','In Canada - Protected Person'],
 Other:['In Canada - Humanitarian and Compassionate Considerations','FV - In-Canada - Humanitarian and Compassionate Considerations','Permit Holder Class']
};
for(const [group,labels] of Object.entries(expected))assert.deepEqual([...new Set(paths.filter(p=>p.group===group).map(p=>p.category))].sort(),[...labels].sort());
assert.equal(paths.length,27);assert.equal(new Set(paths.map(p=>p.id)).size,27);
assert.equal(paths.filter(p=>p.liveStatus==='verified-pnp').length,1);
assert.deepEqual(paths.filter(p=>p.situation).map(p=>p.situation),['I am in Canada','I am outside Canada']);
assert.equal(paths.filter(p=>p.category==='Spouse'||p.category==='Common-law Partner').length,4);
assert.equal(paths.filter(p=>p.sponsorGroup).length,2);
const orgs=S.modules.portal_referral.fields.find(f=>f.k==='referral_org').o;
assert.equal(orgs.length,6);
const rosterVariants=['single','married-accompanying','married-non-accompanying','common-law','parent-two-minors','couple-minor-adult','divorced','widowed','separated','annulled'];
function shape(variant){
 const marital=variant.startsWith('married')||variant==='couple-minor-adult'?'Married':variant==='common-law'?'Common-law':({divorced:'Divorced',widowed:'Widowed',separated:'Separated',annulled:'Annulled'})[variant]||'Single';
 return {marital,partner:marital==='Married'||marital==='Common-law',count:variant==='parent-two-minors'||variant==='couple-minor-adult'?2:0};
}
function make(casePath,variant='single',n=1,org=orgs[0]){
 const s=shape(variant),c=IR.empty(),selection=IR.pathwayChoice(casePath.id==='pnp'?'pnp':'pathway:'+casePath.id);
 if(casePath.id.startsWith('spouse-'))Object.assign(s,{marital:'Married',partner:false});
 if(casePath.id.startsWith('common-law-'))Object.assign(s,{marital:'Common-law',partner:false});
 if(casePath.id==='conjugal')Object.assign(s,{marital:'Single',partner:false});
 if(casePath.program==='prcard')Object.assign(s,{marital:'Single',partner:false,count:0});
 IR.configure(c,{...selection,...s,label:'QA ONLY — '+casePath.id+' — '+variant});c.demo=true;
 for(const [i,p] of [...c.adults,...c.children].entries()){
  const child=p.role.startsWith('Dependent'),adultDependent=child&&variant==='couple-minor-adult'&&p.role==='Dependent 2';
  Object.assign(p.data,{surname:'QAFictional',given:['Test Principal','Test Partner','Test Child One','Test Child Two'][i],dob:child?(adultDependent?'2004-05-21':'2017-06-21'):(i?'1992-04-13':'1990-03-11'),birthplace:'Ottawa, Canada',citizenship:'Canada',marital:child?'Single':s.marital,accompanying:i&&variant==='married-non-accompanying'?'No':'Yes',passport:'QA-NEVER-FILE-'+n+'-'+i,passport_country:'Canada',passport_expiry:'2030-05-01'});
  if(child)p.data.relationship='Child';
  // For non-Canadian fictional PR applicants use a consistent foreign nationality.
  Object.assign(p.data,{birthplace:'Example City, India',citizenship:'India',passport_country:'India'});
  if(child&&!adultDependent)continue;
  Object.assign(p.data,{address:'123 Fictional Road, Ottawa, ON, A1A 1A1, Canada',residence_status:'Canada / Worker',occupation:'Administrative Assistant',intended_occupation:'Administrative Assistant',mother_tongue:'Hindi',languages:'English',national_id:'No',siblings_answer:'No',children_answer:c.children.length&&!child?'Yes':'No',travel_answer:'No',org_answer:'No',gov_answer:'No',mil_answer:'No',education_level:'Bachelor’s degree',primary_years:'5',secondary_years:'7',college_years:'4',other_years:'0'});
  for(let q=1;q<=13;q++)p.data['q'+q]='No';
  const start=IR.historyStart(p.data.dob);
  p.rows={parents:[{relationship:'Father',name:'QA Father',surname:'QAFictional',given:'QA Father',dob:'1960-03-01',address:'Example City, India'},{relationship:'Mother',name:'QA Mother',surname:'QAFictional',given:'QA Mother',maiden:'QAMaiden',dob:'1962-05-01',address:'Example City, India'}],
   education:[{from:adultDependent?'2022-09':'2008-09',to:adultDependent?'2025-06':'2012-06',institution:'Example International College',location:'Example City, India',credential_type:'Bachelor’s degree',field_of_study:'Business Administration'}],
   personal:[{from:start,to:'',activity:'Administrative Assistant, full-time',organization:'Example International Company',location:'Ottawa, Canada',status:'Worker'}],
   addresses:[{from:start,to:'',address:'123 Fictional Road, Ottawa, ON, A1A 1A1, Canada',street:'123 Fictional Road',city:'Ottawa',region:'Ontario',postal:'A1A 1A1',country:'Canada'}]};
  if(p.data.children_answer==='Yes')p.rows.children=c.children.map((ch,j)=>({name:'QA Child '+(j+1),relation:'Child',dob:j?'2004-05-21':'2017-06-21',birthplace:'Example City, India',marital:'Single',address:'Ottawa, Canada'}));
  if(i===0&&casePath.program==='pnp')Object.assign(p.data,{correspondence_lang:'English',interview_lang:'English',interpreter_requested:'No',intended_province:'Ontario',intended_city:'Ottawa',mail_no:'123',mail_street:'Fictional Road',mail_city:'Ottawa',mail_country:'Canada',mail_region:'Ontario',mail_postal:'A1A 1A1',res_same:'Yes',phone_type:'Cellular',email_contact_answer:'No',email:'qa@example.invalid',phone:'6135550100'});
 }
 const module=(mid,values)=>{assert(S.modules[mid]);c.modules[mid]={data:values,rows:{}}};
 if(casePath.program==='family')module('sponsor',{sponsor_full_surname_and_given_names_aliases:'QA Sponsor — fictional Canadian citizen',class_and_relationship_in_canada_family_class_parent_grandparent_child_other_etc:casePath.subcategory||casePath.category,sponsored_person_full_name_date_of_birth_and_relationship_to_sponsor:'Test Principal; fictional; '+casePath.category});
 if(casePath.program==='regional')module('regional',{province_community_and_program_stream_recommendation_or_endorsement_number_and_date:'QA ONLY: simulated '+casePath.category+' recommendation'});
 if(casePath.program==='business')module('business',{exact_business_stream_and_approval_commitment_reference:'QA ONLY: simulated '+casePath.category});
 if(casePath.program==='prcard')module('prcard',{application_reason_renew_replace_lost_stolen_damaged_first_card_if_requested_prtd_abroad:casePath.id==='prtd'?'QA simulated PRTD request':'QA simulated expired card renewal'});
 if(casePath.referralRequired)module('portal_referral',{authorized_referral_partner:'Yes',referral_surname:'QANotARealPartner',referral_given:'Test Only',referral_org:org});
 IR.validateCase(c);
 return c;
}
(async()=>{
 const tests=paths.map((p,i)=>make(p,rosterVariants[i%rosterVariants.length],i+1));
 const pnp=paths.find(p=>p.id==='pnp');
 tests.push(...rosterVariants.map((v,i)=>make(pnp,v,100+i)));
 const gar=paths.find(p=>p.id==='gar');
 tests.push(...orgs.slice(1).map((o,i)=>make(gar,'single',200+i,o)));
 for(const c of tests){
  const p=IR.pathway(c);assert.equal(p.program,c.program);assert(c.demo);
  assert.equal(IR.pathwayChoice(IR.pathwayValue(c)).pathway,p.id);
  assert.equal(IR.pathwayTitle(c),p.title);
  const copy=IR.handoff(c);assert(copy.demo);assert.equal(copy.pathway,p.id);assert.equal(copy.handoff,'answers');
  const pass='QA-only-not-for-production-123';
  const opened=await IR.unseal(await IR.seal(copy,pass),pass,true);
  assert.equal(opened.pathway,p.id);assert.equal(opened.demo,true);assert.equal(opened.adults.length,c.adults.length);assert.equal(opened.children.length,c.children.length);
  if(c.program==='family'){assert(IR.moduleList(c).includes('sponsor'));assert(c.modules.sponsor);if(['child','adopted','orphan','relative'].includes(p.id))assert(!IR.moduleList(c).includes('ceremony'));}
  if(c.program==='prcard'){assert.equal(p.manualForm,'IMM 5444');assert.equal(IR.guide(c,'IMM 0008',c.adults[0].id).length,0);}
  if(p.referralRequired){assert(IR.moduleList(c).includes('portal_referral'));assert(!IR.moduleList(c).includes('refugee_sponsor'));}
  // Every PNP variant exercises the same real length preflight as the live controller.
  if(c.program==='pnp'){
   const pre=prKnownLengthPreflight(c);
   assert.equal(pre.issues.length,0,JSON.stringify(pre));
  }
  assert.throws(()=>IR.validateCase({...c,pathway:'unknown-pathway'}));
 }
 const legacy=IR.empty();IR.validateCase(legacy);assert.equal(IR.pathway(legacy).id,'pnp');
 const mismatch=make(pnp);assert.throws(()=>IR.validateCase({...mismatch,pathway:'spouse-inland'}));
 const referral=make(gar);referral.modules.portal_referral.data.authorized_referral_partner='No';assert(IR.issues(referral).items.some(x=>x.sectionId==='portal_referral'));
 if(process.argv[2]){
  const out=path.resolve(process.argv[2]);fs.mkdirSync(out,{recursive:true});
  for(const [i,c] of tests.entries())fs.writeFileSync(path.join(out,'QA-'+String(i+1).padStart(2,'0')+'.json'),JSON.stringify(c,null,2));
  fs.writeFileSync(path.join(out,'README.txt'),'SYNTHETIC TEST CASES ONLY. Every record is demo=true and not eligible for live entry. These are test fixtures, not immigration applications, eligibility findings, or verified official questionnaires. Never upload or submit to IRCC.\n');
 }
 console.log('PASS 27 exact portal branch registrations, '+tests.length+' synthetic intake cases, 10 PNP household variants, all 6 referral organization options; encrypted handoff round trips and test-only marker preserved');
})().catch(e=>{console.error(e);process.exitCode=1;});
