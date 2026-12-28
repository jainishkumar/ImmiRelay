'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
for(const path of ['extension/schema.js','extension/core.js','extension/agent-run.js','web/relay.js','web/keys.js'])vm.runInThisContext(fs.readFileSync(path,'utf8'),{filename:path});
(async()=>{
 const record=IR.empty(),person=record.adults[0];assert.equal(prDerivedAnswer(record,person,'spouse_given').value,'');assert.equal(prDerivedAnswer(record,person,'previous_residence_answer').value,'');
 assert.equal(prDerivedAnswer(record,person,'passport_valid').value,'');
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
   const returnFile=await Relay.sealReturn(invitation,c);assert(!returnFile.includes('Synthetic'));
   const restored=await FirmKeys.readReturn(firm,returnFile);assert.deepEqual(restored,c);
   const copy=IR.handoff(restored);assert.equal(copy.collection,undefined);assert.equal(copy.attachments.length,0);
   const encrypted=await IR.seal(copy,password);assert.deepEqual(await IR.unseal(encrypted,password,true),copy);
   await assert.rejects(()=>Relay.readInvitation(token,'https://wrong.example.invalid/'));
   console.log('PASS invitation signature, encrypted client return, office decrypt and Copilot export:',partner?'couple':'single',count,'children');
 }
})().catch(e=>{console.error(e.stack);process.exitCode=1});
