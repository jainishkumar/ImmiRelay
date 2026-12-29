// Pure synthetic regression for the exact engine injected in the portal.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const s=fs.readFileSync('extension/portal-step.js','utf8'),start=s.indexOf('  function descriptiveVariants(');
const end=s.indexOf('  for(const [i,f] of fields.entries()){',start);
assert(start>=0&&end>start);
const fn=vm.runInNewContext(s.slice(start,end)+'\ndescriptiveVariants');
const activity='personal.0.activity',org='personal.0.organization',status='personal.0.status';
const cases=[
 [activity,'Physiotherapy Assistant, full-time',21,'Physio Assistant, FT'],
 [activity,'Manager, full-time (40 hrs/week)',21],
 [activity,'PSW/caregiver, part-time (20–25 hrs/week)',21],
 [activity,'Personal Support Worker program',21],
 [activity,'Human Factors and Ergonomics program',21],
 [activity,'Self-employed physiotherapist, home visits.',21],
 [activity,'Physiotherapy training',21],
 [activity,'Bachelor of Physiotherapy studies',21],
 [activity,'Settling in Canada, searching for work, preparing for driving test and initial settlement activities.',21],
 [activity,'Part-time home-based physiotherapy services and actively seeking employment.',21],
 [activity,'Physiotherapy Assistant, full-time, Example Clinic',21],
 [activity,'Assistant Cook, full-time',21],
 [activity,'Employed as PT, full time',21],
 [activity,'Newly arrived in Canada',21],
 ['occupation','Senior Administrative Assistant',21],
 ['intended_occupation','Electrical Engineering Technician',24],
 [org,'Example International University',24],
 [org,'settling in, studying and seeking employment',27,'Settling/study/job search'],
 [org,'Unemployed and looking for work',23,'unemployed/job search'],
 [org,'Orchid Physiotherapy Centre, River Hospital',27,'Orchid Physio Ctr/River Hsp'],
 [org,'North A B Jones College of Physiotherapy / Eastern Bay University',27,'North AB Jones Phys Clg/EBU',{organizationAliases:[{name:'Eastern Bay University',short:'EBU'}]}],
 [org,'North A B Jones College of Physiotherapy / Eastern Bay University (EBU)',27,'North AB Jones Phys Clg/EBU'],
 [org,'Parental leave and self-study',27],
 [org,'Example Restaurant, Jordan Example',21,'Example Restaurant'],
 [org,'1234567 Ontario Inc. (Example Clinic)',21,'1234567 Ontario Inc.'],
 [org,'Jordan Example and Taylor Sample',21,'Example Clinic',{activity:'Caregiver, full-time, Example Clinic'}],
 ['education.0.institution','Example College, Hamilton, ON, Canada',24,'Example College',{cityCountry:'Hamilton, Canada'}],
 ['education.0.credential_type','Ontario College Certificate',17,'Ontario Coll Cert'],
 ['education.0.field_of_study','Human Factors and Ergonomics',17,'Hum Factors&Ergo'],
 ['personal.1.city_country','New York, United States of America',21],
 [status,'PGWP application/maintained status.',14],
 [status,'PGWP application/maintained status to 2020-01-27; PGWP from 2020-01-28.',14],
 [status,'client-reported maintained status until 2020-03-03; SOWP from 2020-03-04.',14],
 [status,'SOWP then client-reported maintained status.',14],
 ['travel.0.duration','approximately 12 hours',16],
 ['last_entry_place','Toronto Pearson International Airport',30,'Toronto Pearson Airport']
];
for(const [key,raw,max,want,ctx] of cases){const a=fn(key,raw,ctx||{}),v=a.find(x=>x.length<=max);assert(v,JSON.stringify([key,raw,max,a]));if(want)assert.equal(v,want);assert.equal(a[0],raw);assert(a.every(x=>typeof x==='string'&&x));}
for(const key of ['surname','given','national_id','passport','uci','addresses.0.street','org.0.name','gov.0.department_name','mil.0.branch','personal.0.from_month','questionnaire_details','family_self_address']){
 const raw='Example International Long Reference';assert.deepEqual([...fn(key,raw)], [raw],key);
}
assert(!fn(status,'Unverified or possibly denied permit application').includes('Worker'));
assert(!fn(status,'PGWP application/maintained status to 2020-01-27; PGWP from 2020-03-01.').some(v=>v.length<=21));
assert(!fn(org,'Example Hospital / Different University').includes('Example Hospital'));
assert(!fn(org,'settling in, studying and not seeking employment').includes('Settling/study/job search'));
assert(!fn(org,'settling in, studying and seeking employment with Example Company').includes('Settling/study/job search'));
assert(!fn(org,'Different Hospital',{activity:'Caregiver, full-time, Example Clinic'}).includes('Example Clinic'));
assert(!fn(org,'North A B Jones College of Physiotherapy / Eastern Bay University',{organizationAliases:[{name:'Different Bay University',short:'DBU'}]}).some(v=>v.length<=27));
assert(!fn(org,'North A B Jones College of Physiotherapy / Eastern Bay University',{organizationAliases:[{name:'Eastern Bay University',short:'DBU'}]}).some(v=>v.length<=27));
assert(!fn(activity,'Unknown invented very long unusual job title with no meaning').some(v=>v.length<=21));
// Exact repeated address suffixes in a separate location cell may be
// separated, but named affiliations, school numbers, and other institutions
// must not be discarded. All examples are synthetic.
const ekey='education.0.institution';
const samples=[
 ['New Hope College of Physiotherapy, Pune, Maharashtra-411001, India Eastern Bay University (EBU)','Pune, Maharashtra-411001, India Eastern Bay University (EBU)','Pune, India',24],
 ['Example High School 228, National Highway, near bridge, Pune, Maharashtra 411001, India','National Highway, near bridge, Pune, Maharashtra 411001, India','Pune, India',24],
 ['ABC Example Vidyamandir, Example Town,Pune,Maharashtra-411001,India','Example Town, Pune, Maharashtra-411001, India','Pune, India',24]
];
for(const [name,loc,city,max] of samples){
 const variants=fn(ekey,name,{cityCountry:city,institutionLocation:loc}),fit=variants.find(x=>x.length<=max);
 assert(fit,JSON.stringify(variants));assert.equal(variants[0],name);
 if(name.includes('EBU'))assert(fit.includes('EBU'));
 if(name.includes('228'))assert(fit.includes('228'));
 assert(!fn(ekey,name,{cityCountry:'Wrong City, India',institutionLocation:loc}).some(x=>x.length<=max));
}
assert(!fn(ekey,'Example College, Different University, Pune, Maharashtra-411001, India',{cityCountry:'Pune, India',institutionLocation:'Pune, Maharashtra-411001, India'}).some(x=>x==='Example College'));
console.log('PASS composite education names, geographic repeat proof, literal affiliation acronym, school-number preservation, incompatible location protection');
const affLoc='Pune, Maharashtra-411001, India Eastern Bay University (EBU)',affName='New Hope College of Physiotherapy, '+affLoc;
const affCtx={cityCountry:'Pune, India',institutionLocation:affLoc};
assert(fn(ekey,affName,{...affCtx,legacyRecovery:true}).includes('New Hope Physio'));
assert(!fn(ekey,affName,affCtx).includes('New Hope Physio'));
assert(!fn(ekey,affName,{...affCtx,cityCountry:'Wrong City, India',legacyRecovery:true}).includes('New Hope Physio'));
const schoolLoc='National Highway, near bridge, Demo Town, Example District, Gujarat 388120, India',schoolName='Example High School 228, '+schoolLoc;
const schoolCtx={cityCountry:'Example District, India',institutionLocation:schoolLoc};
assert(fn(ekey,schoolName,{...schoolCtx,legacyRecovery:true}).includes('Example High School'));
assert(!fn(ekey,schoolName,schoolCtx).includes('Example High School'));
assert(fn(ekey,schoolName,schoolCtx).find(v=>v.length<=24).includes('228'));
assert(!fn(ekey,'Branch Primary School-4, '+schoolLoc,{...schoolCtx,legacyRecovery:true}).includes('Branch Primary School'));
assert(fn('education.0.city_country','Example District, India',{institutionLocation:schoolLoc,existingOnly:true}).includes('Demo Town, India'));
assert(!fn('education.0.city_country','Example District, India',{institutionLocation:schoolLoc}).includes('Demo Town, India'));
assert(!fn('education.0.city_country','Wrong District, India',{institutionLocation:schoolLoc,existingOnly:true}).includes('Demo Town, India'));
assert(!fn('education.0.city_country','Example District, India',{institutionLocation:'Example Road, Example District, Gujarat, India',existingOnly:true}).includes('Example Road, India'));
assert(fn(ekey,'Knowledge Example High School College, Pune, Maharashtra, India',{cityCountry:'Pune, India',institutionLocation:'Pune, Maharashtra, India'}).includes('Knowledge Example High Sch Coll'));
console.log('PASS legacy school-only repair candidates are separate from new entry, preserve school numbers and match only explicit source locality');

console.log('PASS '+cases.length+' length scenarios across activity, occupation, status, employer, institution, education, location and travel; protected factual fields remain untouched');
// Exercise the exact injected address comparison with mocked control values;
// no real applicant data, no browser or network required.
const addressStart=s.indexOf('  const addressText='),addressEnd=s.indexOf('  const invalidField=',addressStart);
assert(addressStart>=0&&addressEnd>addressStart);
const addressCheck=vm.runInNewContext('(scope)=>{const {fields,nodes,req}=scope;const scheduleH=true,scheduleC=false,appContact=false,unlocked=n=>!n.locked,getValue=n=>n.value,inheritedUnit=new Set();'+s.slice(addressStart,addressEnd)+';return {sameAnswer,inheritedUnit};}');
const profile={unit:'45',number:'123',street:'Example Street West',city:'Hamilton',region:'Ontario',postal:'A1A 1A1',country:'Canada'};
const values=['45- 123 Example St W','Hamilton','Ontario','A1A1A1','Canada','2026-12'];
const live=['123 Example Street West','Hamilton','ON','A1A 1A1','Canada','2026/12'];
const keys=['street','city','region','postal','country','to_month'];
const checkAddress=(a=values,b=live,p=profile,editable=false,row='0')=>{
 const fields=keys.map(key=>({key:'addresses.'+row+'.'+key,person:'Principal applicant',currentAddressEnd:key==='to_month'}));
 const nodes=b.map((value,i)=>({value,locked:!(editable&&i===0)}));
 return addressCheck({fields,nodes,req:{answers:a,addressProfiles:[p]}});
};
let c=checkAddress();assert(c.sameAnswer(0,live[0],values[0]));assert(c.inheritedUnit.has(0));
for(const [a,b,p,editable,row] of [
 [values,live,null], [values,live,{...profile,unit:'46'}],
 [values,['124 Example Street West',...live.slice(1)],profile],
 [values,live.map((v,i)=>i===3?'B2B 2B2':v),profile],
 [values,live.map((v,i)=>i===5?'2026/11':v),profile],
 [values,live,profile,true], [values,live,profile,false,'1'],
 [['46-123 Example St W',...values.slice(1)],live,profile]
]){
 c=checkAddress(a,b,p,editable,row);assert(!c.sameAnswer(0,b[0],a[0]));assert(!c.inheritedUnit.size);
}
c=checkAddress();assert(c.sameAnswer(2,'ON','Ontario'));assert(c.sameAnswer(3,'A1A 1A1','A1A1A1'));assert(!c.sameAnswer(3,'A1A 1A2','A1A1A1'));
console.log('PASS inherited address projection, independent unit/building evidence, region and postal equivalence, negative address protections');
// Every non-whitespace character, including separators, unit and building
// numbers, is preserved. An unfit address still fails closed.
const longStreet='Unit 45- 123 Example Residential Building, North Example Circle, near Demo- Sample Road, Example Town X';
assert.equal(longStreet.length,103);
const streetVariants=fn('addresses.4.street',longStreet),streetFit=streetVariants.find(x=>x.length<=100);
assert.equal(streetFit.length,100);
assert(streetVariants.every(v=>v.replace(/\s/g,'')===longStreet.replace(/\s/g,'')));
assert(!fn('addresses.4.street',longStreet).some(x=>x.length<=95));
const indiaExpected=[longStreet,'Example City','Gujarat','388120','India','2024-09'];
const indiaLive=[streetFit,'Example City','Gujarat','388120','India','2024/09'];
c=checkAddress(indiaExpected,indiaLive,null,true,'4');
assert(c.sameAnswer(0,streetFit,longStreet));
assert(!c.sameAnswer(0,streetFit.replace('45','46'),longStreet));
assert(!c.sameAnswer(0,streetFit.replace('123','124'),longStreet));
assert(!c.sameAnswer(0,streetFit.replace('Circle','Road'),longStreet));
console.log('PASS 103-to-100 street formatting, exact non-whitespace preservation, learned-limit safety and real-address difference protection');

