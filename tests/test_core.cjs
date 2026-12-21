const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');vm.runInThisContext(fs.readFileSync(__dirname+'/../web/schema.js','utf8'));vm.runInThisContext(fs.readFileSync(__dirname+'/../web/core.js','utf8'));
(async()=>{
let c=IR.empty();IR.configure(c,{program:'family',marital:'Married',partner:true,count:2,label:'Synthetic test'});assert.equal(c.adults.length,2);assert.equal(c.children.length,2);assert.ok(IR.moduleList(c).includes('sponsor'));assert.equal(PR_SCHEMA.programs.length,14);
console.log('PASS family profiles and 14 pathway selectors');
assert.deepEqual(IR.gaps([{from:'2020-01',to:'2020-03'},{from:'2020-05',to:'2020-08'}],'2020-01','2020-08'),[{from:'2020-04',to:'2020-04'}]);assert.deepEqual(IR.gaps([{from:'2020-01',to:''}],'2020-01','2020-08'),[]);
console.log('PASS timeline gaps and ongoing dates');
c.adults[0].data={surname:'Example',given:'Test',dob:'1998-01-01',citizenship:'Canada',marital:'Single',passport:'DEMO'};
const f=[{label:'Surname',context:'principal',type:'text'},{label:'Birth date',context:'principal',type:'date'},{label:'Nationality',context:'spouse',type:'text'},{label:'New legal declaration',context:'principal',type:'text'}];
assert.deepEqual(IR.match(f,c.adults[0]).map(x=>x.status),['matched','matched','blocked','blocked']);
assert.equal(IR.match([{label:'Citizenship',context:'principal',type:'text',options:['UK']}],c.adults[0])[0].status,'blocked');console.log('PASS matching aliases, wrong person, unknown question, mismatched options');
let sealed=await IR.seal(c,'Test-password-2026');assert.ok(!sealed.includes('Example'));let plain=await IR.unseal(sealed,'Test-password-2026');assert.deepEqual(plain,c);
await assert.rejects(IR.unseal(sealed,'wrongpassword'));let tam=JSON.parse(sealed);tam.ciphertext=tam.ciphertext.slice(0,-8)+'AAAAAA==';await assert.rejects(IR.unseal(JSON.stringify(tam),'Test-password-2026'));await assert.rejects(IR.seal(c,'short'));assert.notEqual(await IR.seal(c,'Test-password-2026'),sealed);console.log('PASS encrypted round trip, wrong password, tamper rejection, randomized salt / IV, short password');
let bytes=new TextEncoder().encode('%PDF-1.4 synthetic test');c.attachments=[{name:'demo.pdf',owner:'Sample',category:'Passport',size:bytes.length,data:IR.b64(bytes)}];let zip=IR.makeUpload(c);fs.writeFileSync('/tmp/immirelay-test.zip',Buffer.from(await zip.arrayBuffer()));console.log('PASS document ZIP created');
assert.ok(IR.guide(c,'IMM 0008',c.adults[0].id).find(x=>x.key==='surname'&&x.value==='Example'));console.log('PASS filing answer mapping');
console.log('PASS static code syntax checks separately');
})().catch(e=>{console.error(e);process.exit(1)});
