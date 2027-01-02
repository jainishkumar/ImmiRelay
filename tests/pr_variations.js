'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
for(const path of ['extension/schema.js','extension/core.js','extension/portal-step.js','extension/agent-run.js','web/relay.js','web/keys.js'])vm.runInThisContext(fs.readFileSync(path,'utf8'),{filename:path});
(async()=>{
 const initial=IR.empty(),pass='fictional-only-password-123',sealed=await IR.seal(initial,pass);
 const session=await IR.openCaseSession(sealed,pass,true);
 session.record.label='Updated example';
 const updated=await session.save(session.record),a=JSON.parse(sealed),b=JSON.parse(updated);
 assert.notEqual(a.salt,b.salt);assert.notEqual(a.iv,b.iv);
 assert.equal((await IR.unseal(updated,pass,true)).label,'Updated example');
 await assert.rejects(()=>session.save(IR.empty()),/matching case/);
 await assert.rejects(()=>IR.openCaseSession(updated,'wrong-password',true),/Unable to open/);
 console.log('PASS session save uses the existing case passphrase, fresh salt and IV, and refuses other cases or wrong passwords');
 const record=IR.empty(),person=record.adults[0];assert.equal(prDerivedAnswer(record,person,'spouse_given').value,'');assert.equal(prDerivedAnswer(record,person,'previous_residence_answer').value,'');
 assert.equal(prDerivedAnswer(record,person,'passport_valid').value,'');
 person.data.languages='Both';person.data.test='IELTS General, 2025-01-02';assert.equal(prDerivedAnswer(record,person,'language_ability').value,'Both');assert.equal(prDerivedAnswer(record,person,'language_test_answer').value,'Yes');
 person.data.test='No';assert.equal(prDerivedAnswer(record,person,'language_test_answer').value,'No');
 person.data.test='Not sure whether tested';assert.equal(prDerivedAnswer(record,person,'language_test_answer').value,'');
 person.data.languages='Neither';assert.equal(prDerivedAnswer(record,person,'language_ability').value,'Neither');
 console.log('PASS language choices, explicit test evidence, and ambiguous answers blocked');
 person.data.education_level='Bachelor of Example Studies (BES); 17 whole years recorded for portal.';
 Object.assign(person.data,{primary_years:'5',secondary_years:'7',college_years:'4',other_years:'1'});
 assert.equal(prDerivedAnswer(record,person,'education_level_choice').value,'Bachelor’s Degree');
 assert.equal(prDerivedAnswer(record,person,'education_total_years').value,'17');
 person.data.other_years='2';assert.equal(prDerivedAnswer(record,person,'education_total_years').value,'');
 person.data.education_level='Some education, uncertain level';assert.equal(prDerivedAnswer(record,person,'education_level_choice').value,'');
 person.data.education_level='Master’s Degree';assert.equal(prDerivedAnswer(record,person,'education_level_choice').value,'Master’s Degree');
 person.data.education_level='None';assert.equal(prDerivedAnswer(record,person,'education_level_choice').value,'None');
 person.data.residence_status='Canada/ Worker';person.data.address='123 Example Street, Hamilton, ON, A1A 1A1';
 assert.equal(prFamilyAnswer(record,person,'family_self_address','IMM 5406').value,'Hamilton, Canada');
 person.rows.education=[{from:'2019-09',to:'2023-06',institution:'Example University',location:'Hamilton, ON, Canada',credential:'Bachelor of Biology'}];
 assert.equal(prFamilyAnswer(record,person,'education.0.credential_type','IMM 5669').value,'Bachelor’s degree');
 assert.equal(prFamilyAnswer(record,person,'education.0.field_of_study','IMM 5669').value,'Biology');
 person.rows.education[0].credential='80%/ Example Program';assert.equal(prFamilyAnswer(record,person,'education.0.credential_type','IMM 5669').value,'');
 Object.assign(person.rows.education[0],{credential_type:'College certificate',field_of_study:'Example Program',city_country:'Hamilton, Canada'});
 assert.equal(prFamilyAnswer(record,person,'education.0.credential_type','IMM 5669').value,'College certificate');
 const savedEducation=person.rows.education;
 person.rows.education=[{from:'2019-09',to:'2023-06',institution:'New Hope College of Physiotherapy, Pune, Maharashtra-411001, India Eastern Bay University (EBU)',location:'Pune, Maharashtra-411001, India Eastern Bay University (EBU)',credential_type:'Bachelor’s degree',field_of_study:'Physiotherapy'}];
 assert.equal(prFamilyAnswer(record,person,'education.0.city_country','IMM 5669').value,'Pune, India');
 assert.equal(prFamilyAnswer(record,person,'education.0.institution','IMM 5669').institutionLocation,person.rows.education[0].location);
 const preflight=prKnownLengthPreflight(record);
 assert.equal(preflight.issues.length,0);assert.equal(preflight.checked,2);assert.equal(preflight.adapted,1);
 person.rows.education[0].institution='Distinctive Unabbreviatable School Proper Name With Many Words';
 assert.equal(prKnownLengthPreflight(record).issues.length,1);
 person.rows.education=savedEducation;
 console.log('PASS household preflight shares exact formatting engine and detects unresolved long names before portal entry');
 person.rows.addresses=[{from:'2024-09',to:'',address:'123 Example St, Hamilton, ON, A1A 1A1, Canada'}];
 assert.equal(prFamilyAnswer(record,person,'addresses.0.street','IMM 5669').value,'123 Example St');
 assert.equal(prFamilyAnswer(record,person,'addresses.0.postal','IMM 5669').value,'A1A 1A1');
 person.rows.addresses[0].address='123 Example St Hamilton, ON, A1A 1A1, Canada';
 assert.equal(prFamilyAnswer(record,person,'addresses.0.city','IMM 5669').value,'');
 person.rows.addresses[0].city='Hamilton';assert.equal(prFamilyAnswer(record,person,'addresses.0.city','IMM 5669').value,'Hamilton');
 const originalAddressRows=person.rows.addresses;
 person.rows.addresses=[
   {from:'2024-09',to:'',address:'45- 123 Example St W, Hamilton, ON, A1A 1A1, Canada'},
   {from:'2023-01',to:'2024-09',address:'87 Demo Drive Hamilton, ON, B2B 2B2, Canada'},
   {from:'2021-01',to:'2023-01',address:'12, Sample House, Demo Society, Example Town, Example District, PIN: 388120, Gujarat, India'}
 ];
 Object.assign(person.data,{res_same:'Yes',mail_unit:'45',mail_no:'123',mail_street:'Example Street West',mail_city:'Hamilton',mail_region:'Ontario',mail_country:'Canada',mail_postal:'A1A 1A1'});
 const adr=(i,k)=>prFamilyAnswer(record,person,'addresses.'+i+'.'+k,'IMM 5669');
 assert.equal(adr(0,'street').addressProfile.unit,'45');
 assert.equal(adr(1,'street').value,'87 Demo Drive');assert.equal(adr(1,'city').value,'Hamilton');
 assert.equal(adr(2,'street').value,'12, Sample House, Demo Society, Example Town');
 assert.equal(adr(2,'city').value,'Example District');assert.equal(adr(2,'postal').value,'388120');assert.equal(adr(2,'region').value,'Gujarat');
 assert.equal(adr(1,'street').addressProfile,null);
 person.data.res_same='No';assert.equal(adr(0,'street').addressProfile,null);
 person.rows.addresses=originalAddressRows;
 console.log('PASS reviewed composite addresses, reversed postal/region, explicit city evidence and current-profile unit scope');

 person.rows.personal=[{from:'2023-01',to:'2024-01',activity:'Student',location:'Hamilton, ON, Canada',status:'Student',organization:'Example University'}];
 assert.equal(prFamilyAnswer(record,person,'personal.0.city_country','IMM 5669').value,'Hamilton, Canada');
 person.data.gov_answer='No';assert.equal(prFamilyAnswer(record,person,'gov_answer','IMM 5669').value,'No');
 const month=new Date().getFullYear()+'-'+String(new Date().getMonth()+1).padStart(2,'0');
 const savedPersonal=person.rows.personal;const savedEducationTo=person.rows.education[0].to;
 const ongoing={from:'2023-01',to:'',activity:'Student',location:'Hamilton, ON, Canada',status:'Student',organization:'Example University'};
 person.rows.personal=[ongoing,{...ongoing,to:'2024-01'},{...ongoing,from:'9999-01'},{...ongoing,to:'Unsure'},{from:'2024-01'}];
 assert.equal(prFamilyAnswer(record,person,'personal.0.to_month','IMM 5669').value,month);
 assert.equal(prFamilyAnswer(record,person,'personal.0.to_month','IMM 5669').ongoingEnd,true);
 assert.equal(ongoing.to,'');
 assert.equal(prFamilyAnswer(record,person,'personal.1.to_month','IMM 5669').value,'2024-01');
 assert.equal(prFamilyAnswer(record,person,'personal.2.to_month','IMM 5669').value,'');
 assert.equal(prFamilyAnswer(record,person,'personal.3.to_month','IMM 5669').value,'Unsure');
 assert.equal(prFamilyAnswer(record,person,'personal.4.to_month','IMM 5669').value,'');
 assert.equal(prFamilyAnswer(record,person,'personal.5.to_month','IMM 5669').value,'');
 assert.equal(prFamilyAnswer(record,person,'addresses.0.to_month','IMM 5669').value,month);
 person.rows.addresses.push({...person.rows.addresses[0]});
 assert.equal(prFamilyAnswer(record,person,'addresses.0.to_month','IMM 5669').value,'');
 person.rows.addresses.pop();
 person.rows.education[0].to='';
 assert.equal(prFamilyAnswer(record,person,'education.0.to_month','IMM 5669').value,'');
 // Legacy composite source rows with explicit occupation qualifiers and
 // named institutions can be separated without inventing an employer.
 person.rows.personal=[
  {...ongoing,activity:'Manager, full-time (40 hrs/week), Example Restaurant, Example Owner.',organization:''},
  {...ongoing,activity:'Biology studies, Example University.',organization:''},
  {...ongoing,activity:'Self-employed home visits.',organization:''},
  {...ongoing,activity:'Caregiver, part-time (15 hrs/week), Example Person.',organization:''},
  {...ongoing,activity:'Employment, full-time, working remotely',organization:''},
  {...ongoing,activity:'Settling in Canada, searching for work.',organization:''},
  {...ongoing,activity:'Study, fulltime.',location:'Example College, Pune, Maharashtra-411001, India Example University',organization:''},
  {...ongoing,activity:'Physiotherapy services and actively seeking employment',organization:''},
  {...ongoing,activity:'Worker, full-time, Example Clinic',organization:'Different Hospital'},
  {...ongoing,activity:'Worker, full-time, Example Clinic',organization:'Example Person'}
 ];
 const f=(i,k)=>prFamilyAnswer(record,person,'personal.'+i+'.'+k,'IMM 5669').value;
 assert.equal(f(0,'activity'),'Manager, full-time (40 hrs/week)');assert.equal(f(0,'organization'),'Example Restaurant, Example Owner');
 assert.equal(f(1,'activity'),'Biology studies');assert.equal(f(1,'organization'),'Example University');
 assert.equal(f(2,'organization'),'Self-employed');
 assert.equal(f(3,'organization'),'Example Person');
 assert.equal(f(4,'organization'),'');
 assert.equal(f(5,'organization'),'N/A');
 assert.equal(f(6,'city_country'),'Pune, India');assert.equal(f(6,'organization'),'Example College / Example University');
 assert.equal(f(7,'organization'),'');
 assert.equal(f(8,'organization'),'Different Hospital');assert.equal(f(9,'organization'),'Example Person');
 console.log('PASS deterministic history entry splitting, self-employment, explicit settlement, institution geography and unresolved employer protection');
 const originalEducation=person.rows.education;
 person.rows.education=[{institution:'North A B Jones College of Physiotherapy, Example City, Canada Eastern Bay University (EBU)'}];
 person.rows.personal=[{activity:'Studies, North A B Jones College of Physiotherapy / Eastern Bay University.',organization:'North A B Jones College of Physiotherapy / Eastern Bay University'}];
 const aliases=()=>prFamilyAnswer(record,person,'personal.0.organization','IMM 5669').organizationAliases;
 assert.deepEqual(aliases(),[{name:'Eastern Bay University',short:'EBU'}]);
 person.rows.education[0].institution='Different Bay University (DBU)';
 assert.deepEqual(aliases(),[]);
 person.rows.education[0].institution='Eastern Bay University (DBU)';
 assert.deepEqual(aliases(),[]);
 person.rows.education=originalEducation;
 person.rows.personal=savedPersonal;person.rows.education[0].to=savedEducationTo;
 console.log('PASS blank=present personal and current address end months, exact ended dates, no missing/future/ambiguous dates guessed');
 console.log('PASS Schedule A history split, no guessed complex address, verified government None');
 console.log('PASS exact city/country recovery and structured education; no diploma invented from grades or program names');
 const edu=IR.educationAnswers;
 assert.equal(edu({credential:'82%/ Example Program'}).credential_type,'');
 assert.equal(edu({credential:'82%/ Example Program'}).field_of_study,'Example Program');
 assert.equal(edu({credential:'79%/ ABC (Applied Biology Course)'}).field_of_study,'Applied Biology Course');
 assert.deepEqual(edu({credential:'85%/ 10th Standard (Exam Board)'}),{credential_type:'',field_of_study:''});
 assert.deepEqual(edu({credential:'Grades 1–5'}),{credential_type:'',field_of_study:''});
 assert.equal(edu({credential:'Ontario College Graduate Certificate in Example Studies'}).credential_type,'Ontario College Graduate Certificate');
 assert.equal(edu({credential:'Ontario College Graduate Certificate in Example Studies'}).field_of_study,'Example Studies');
 assert.equal(edu({credential:'College Certificateholder'}).credential_type,'');
 assert.equal(edu({credential_type:'5',field_of_study:'87%'}).credential_type,'');
 assert.equal(edu({credential_type:'5',field_of_study:'87%'}).field_of_study,'');
 assert.equal(edu({credential_type:'10th Standard Certificate',field_of_study:'General studies'}).credential_type,'10th Standard Certificate');
 const multi=IR.empty();IR.configure(multi,{program:'pnp',marital:'Married',partner:true,count:1,label:'Synthetic'});
 for(const p of multi.adults)p.rows.education=[{institution:'Example school',location:'Example City, Canada',from:'2015-01',to:'2016-01',credential:'82%/ Example Program'}];
 multi.children[0].data.dob='2015-01-01';
 assert.equal(IR.issues(multi).items.filter(q=>q.message.includes('exact certificate or diploma issued is missing')).length,2);
 assert.equal(IR.issues(multi).items.filter(q=>q.message.includes('field of study is missing')).length,0);
 assert(IR.issues(multi).items.filter(q=>q.message.includes('exact certificate or diploma issued is missing')).every(q=>q.sectionId==='education'&&q.personId));
 console.log('PASS shared education review across household members, explicit credentials and nonnumeric answers without case-specific rules');

 console.log('PASS verified education levels, total-year agreement, and no guess on conflicting or ambiguous credentials');
 person.data.national_id_expiry='No expiry shown';assert.equal(prDerivedAnswer(record,person,'national_id_expiry').value,'');
 person.data.national_id_portal_no_expiry='3000-01-01';assert.equal(prDerivedAnswer(record,person,'national_id_expiry').value,'3000-01-01');
 person.data.national_id_expiry='2031-01-02';assert.equal(prDerivedAnswer(record,person,'national_id_expiry').value,'2031-01-02');
 person.data.phone='+1 (555) 123-4567';assert.equal(prDerivedAnswer(record,person,'phone_local_number').value,'5551234567');
 assert.equal(prFamilyAnswer(record,person,'family_partner_name','IMM 5406').value,'');
 person.data.travel_answer='No';assert.equal(prFamilyAnswer(record,person,'travel.0.destination','IMM 5562').value,'');
 person.rows.travel=[{departure:'2024-01-03',return:'2024-01-06',destination:'Example, France',reason:'Family visit'}];
 assert.equal(prFamilyAnswer(record,person,'travel.0.duration','IMM 5562').value,'3 days');
 assert.equal(prFamilyAnswer(record,person,'travel.0.from_month','IMM 5562').value,'2024-01');
 assert.equal(prFamilyAnswer(record,person,'travel.0.destination','IMM 5562').value,'Example, France');
 IR.configure(record,{program:'pnp',marital:'Married',partner:true,count:2,label:'Synthetic family'});
 const partner=record.adults[1]; partner.data.given='Taylor';partner.data.surname='Sample';partner.data.marital='Married';partner.data.marriage_presence='Yes';
 assert.equal(prDerivedAnswer(record,person,'spouse_given').value,'Taylor');
 assert.equal(prFamilyAnswer(record,person,'family_partner_marital','IMM 5406').value,'Married - Physically Present');
 partner.data.marriage_presence='No';
 assert.equal(prFamilyAnswer(record,person,'family_partner_marital','IMM 5406').value,'Married - Not Physically Present');
 assert.equal(record.children.length,2);IR.validateCase(record);
 console.log('PASS single/couple/children, explicit national ID expiry, missing answers, phone and travel transformations');
 const sponsorship=IR.empty(); IR.configure(sponsorship,{program:'family',marital:'Married',partner:false,count:1,label:'Synthetic sponsorship'}); sponsorship.modules.sponsor={data:{sponsor_full_surname_and_given_names_aliases:'Example Sponsor'},rows:{}}; IR.validateCase(sponsorship); assert.equal(sponsorship.adults.length,1); assert.ok(PR_SCHEMA.programs.find(p=>p.id==='family').modules.includes('sponsor_eligibility')); assert.ok(PR_SCHEMA.programs.find(p=>p.id==='pgp')); console.log('PASS family sponsorship sponsor module remains separate from applicant roster; PGP category retained');
 // Simulate signed invitations and encrypted returns with synthetic profiles only.
 const password='Synthetic-test-password-only';
 const backup=await FirmKeys.create({firm:'Example QA Firm',consultant:'Test Account',email:'test@example.invalid',licence:'',logo:''},password);
 const firm=await FirmKeys.open(backup.backup,password);
 for(const [dest,partner,count] of [['offline',false,0],['https://test.example.invalid/intake.html',true,0],['https://test.example.invalid/intake.html',true,2]]){
   const token=await FirmKeys.invite(firm,dest,[]);
   const invitation=await Relay.readInvitation(token,dest);
   const c=IR.empty();IR.configure(c,{program:'pnp',marital:partner?'Married':'Single',partner,count,label:'Client intake'});
   c.collection={conditions:{},requests:[],status:{}};c.adults[0].data.given='Synthetic';c.adults[0].data.surname='Client';
   assert(!IR.applicableAdult(c.adults[0],c)[0].fields.some(f=>f.k==='accompanying'));
   if(partner){
     const spouse=c.adults[1];assert(IR.applicableAdult(spouse,c)[0].fields.some(f=>f.k==='accompanying'&&f.r));
     assert(IR.issues(c).items.some(q=>q.personId===spouse.id&&q.message.includes('accompany')));
     spouse.data.accompanying=count?'No':'Yes';
     assert(!IR.issues(c).items.some(q=>q.personId===spouse.id&&q.message.includes('accompany')));
     IR.validateCase(c);
   }

   const returnFile=await Relay.sealReturn(invitation,c);assert(!returnFile.includes('Synthetic'));
   const restored=await FirmKeys.readReturn(firm,returnFile);assert.deepEqual(restored,c);
   const copy=IR.handoff(restored);assert.equal(copy.collection,undefined);assert.equal(copy.attachments.length,0);
   const encrypted=await IR.seal(copy,password);assert.deepEqual(await IR.unseal(encrypted,password,true),copy);
   await assert.rejects(()=>Relay.readInvitation(token,'https://wrong.example.invalid/'));
   console.log('PASS invitation signature, encrypted client return, office decrypt and Copilot export:',partner?'couple':'single',count,'children');
 }
})().catch(e=>{console.error(e.stack);process.exitCode=1});
