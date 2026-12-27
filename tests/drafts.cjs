'use strict';
const assert = require('node:assert/strict');
require('../extension/schema');
require('../extension/core');
require('../extension/drafts');
require('../extension/assistant');
require('../extension/entry');
const D=Desk,A=DeskAI;
const secret='Synthetic phrase x19 for test';
const put=(d,g,k,v)=>D.change(d,D.schema(d).find(x=>x.id===g),0,k,v);
const start=async()=>{
  const c=IR.empty();
  c.adults[0].data={surname:'Example',given:'Test',dob:'1992-05-13',passport:'SYNTHETIC999',email:'test@example.invalid'};
  c.adults[0].rows.travel=[{departure:'2020-10-02',return:'2020-11-11',destination:'Sampleland',reason:'Visit'}];
  const handoff=await IR.unseal(await IR.seal(IR.handoff(c),secret),secret,true);
  assert.throws(()=>D.fromCase(c,'ee'));
  assert.throws(()=>D.blank('ita'));
  assert.throws(()=>D.blank('__proto__'));
  assert.throws(()=>D.blank('other'));
  const original=D.fromCase(handoff,'ee');
  put(original,'eligibility','speaking','8.5');
  for(const key of Object.keys(D.titles)){
    const d=key==='ita'?D.promote(original):D.fromCase(handoff,key);
    assert.equal(d.sections.person[0].surname,'Example');
    if(key==='ita'){
      assert.equal(d.sections.eligibility[0].speaking,'8.5');
      put(d,'eligibility','speaking','7');
      assert.equal(original.sections.eligibility[0].speaking,'8.5');
      put(d,'invitation','issued','2026-01-20');
      put(d,'invitation','deadline','2026-01-05');
      assert.ok(D.review(d).errors.length);
    }
    if(key==='trv'){
      put(d,'visit','host','Yes');put(d,'visit','contact','A sample host');
      assert.ok(D.list(d).some(x=>x.startsWith('Host')));
      put(d,'visit','host','No');
      assert.ok(!('contact' in d.sections.visit[0]));
      put(d,'visit','end','2030-03-05');put(d,'visit','start','2030-03-06');
      assert.ok(D.review(d).errors.length);
      put(d,'visit','start','2030-01-06');
    }
    if(d.sections.personal){
      d.sections.personal=[{from:'2023-01',to:'2023-04',current:'No'},{from:'2023-08',current:'Yes'}];
      assert.ok(D.review(d).checks.some(x=>x.includes('gap')));
    }
    put(d,'household','dependants','1');
    assert.ok(D.review(d).missing.some(x=>x.key==='kids'));
    put(d,'review','refusal','Yes');
    assert.ok(D.list(d).some(x=>x.includes('decisions')));
    assert.equal(A.respond(d,'what is missing').intent,'missing');
    assert.ok(A.respond(d,'next').field);
    assert.ok(A.respond(d,'ask client').text.includes('secure channel'));
    assert.doesNotMatch(A.context(d),/Example|SYNTHETIC999|1992|test@example/i);
    const bytes=await D.seal(d,secret);
    assert.doesNotMatch(bytes,/SYNTHETIC999|Example/);
    assert.deepEqual(await D.open(bytes,secret),d);
    await assert.rejects(D.open(bytes,secret+'wrong'));
    await assert.rejects(D.open(bytes.slice(0,-25)+'XX'+bytes.slice(-23),secret));
    await assert.rejects(IR.unseal(bytes,secret));
    const tampered=structuredClone(d);
    tampered.sections.person[0].dob='2023-02-29';
    assert.throws(()=>D.validate(tampered));
    tampered.sections.person[0]={unrecognized:'Reject'};
    assert.throws(()=>D.validate(tampered));
    console.log('PASS',key,'review, local assistant, encrypted restore, schema and file boundaries');
  }
  for(const [q,intent] of [['find gaps and check dates','review'],['which documents should we gather','docs'],['where do I start','steps'],['help me fill this','next'],['is this private','privacy'],['apply for citizenship on my behalf','unknown']])assert.equal(A.predict(q),intent,q);
  assert.equal(await A.status(),'unavailable');
  let destroyed=0,queued,finish;
  const mock={destroy(){destroyed++},async prompt(message){queued=message;return new Promise(res=>{finish=res})}};
  globalThis.LanguageModel={availability:async()=> 'available',create:async()=>mock};
  assert.ok(await A.enable(()=>{}));
  const waiting=A.ask(original,'How do I start?');
  assert.doesNotMatch(queued,/SYNTHETIC999|Example|1992/);
  A.stop();finish('Old message');await assert.rejects(waiting);
  assert.equal(destroyed,1);
  assert.ok(!DeskEntry.target('pr','https://prson-srpel.apps.cic.gc.ca.invalid/en/application/new'));
  assert.ok(!DeskEntry.target('ee','https://onlineservices-servicesenligne.cic.gc.ca.invalid/eapp/apply'));
  original.sample=true;
  assert.throws(()=>DeskEntry.schema(original,D.schema(original)[0],0));
  console.log('PASS deterministic local classification, optional model interface double and stale-session isolation');
};
start().catch(err=>{console.error(err);process.exitCode=1;});
