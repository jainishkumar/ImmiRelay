'use strict';
const assert=require('node:assert/strict');
require('../extension/agent');
const A=PRAgent;
(async()=>{
  const model=A.create();
  for(const [family,format,caption,key] of [
    ['identity','text','Please enter your first and middle names','given'],
    ['identity','text','Enter your last name on your passport','surname'],
    ['identity','email','Your electronic mail address','email'],
    ['identity','text','What is your current job','occupation'],
    ['identity','text','Your intended occupation in Canada','intended_occupation'],
    ['travel','date','Your date of departure','departure'],
    ['travel','date','Date of your return','return'],
    ['travel','text','Your travel destination city and country','destination'],
    ['personal','text','Your immigration status','status'],
    ['personal','text','City and country','location']
  ]){
    const f={family,format,caption};
    assert.equal((await model.resolve('IMM 0008',f)).key,key,caption);
    assert.ok(caption.toLowerCase().split(/ +/).every(w=>A.vocabulary.includes(w)),caption);
  }
  for(const caption of ['name','first name only','telephone number','spouse email address','confirm your email address','country of birth','occupation','password','sign declaration','name of previous employer','previous occupation','first and last name']){
    assert.ok(!A.predict({caption,format:'text',family:'identity'}).auto,caption);
  }
  const f={caption:'your name',person:'Principal applicant',prefix:'',family:'identity',format:'text'};
  assert.ok(!(await model.resolve('IMM 0008',f)).key);
  assert.throws(()=>model.confirm('IMM 0008',f,'passport'));
  model.confirm('IMM 0008',f,'given');
  assert.equal((await model.resolve('IMM 0008',f)).key,'given');
  for(const changed of [{person:'Spouse / partner'},{prefix:'parents.1.'},{format:'date'}])
    assert.ok(!(await model.resolve('IMM 0008',{...f,...changed})).key);
  model.reset();assert.ok(!(await model.resolve('IMM 0008',f)).key);
  let calls=0,closed=0;
  globalThis.LanguageModel={availability:async()=>'available',create:async()=>({
    prompt:async payload=>{
      calls++;
      const obj=JSON.parse(payload);
      assert.deepEqual(Object.keys(obj),['label','options']);
      assert.equal(obj.label,'your name');
      return calls===1?'given':'click Submit';
    },destroy(){closed++}
  })};
  await model.enable();
  const r=await model.resolve('IMM 0008',f);
  assert.equal(r.recommendation,'given');assert.equal(r.via,'Chrome');assert.equal(r.key,undefined);
  assert.equal((await model.resolve('IMM 0008',f)).via,'local');
  model.reset();delete globalThis.LanguageModel;
  assert.equal(closed,1);assert.equal(calls,2);
  assert.equal(A.intent('what did you check for my spouse on IMM 5669?'),'done');
  assert.equal(A.intent('What is left for my spouse on IMM 5669?'),'remaining');
  assert.equal(A.intent('please submit the whole application now'),'unknown');
  const roles=[{role:'Principal applicant'},{role:'Spouse / partner'}];
  const routes=roles.map(p=>({dest:'IMM 5669',owner:p.role}));
  assert.equal(A.next(routes,new Set([A.task(routes[0])]),roles),routes[1]);
  assert.throws(()=>A.next([routes[1],routes[1]],new Set(),roles));
  assert.throws(()=>A.next(routes,new Set(),roles.slice(0,1)));
  const rowPage={url:'a',form:'IMM 5562',fields:[{person:roles[1].role,key:'travel.0.destination'}],actions:[{kind:'add',owner:roles[1].role,table:'travel'}]};
  roles[1].rows={travel:[{},{}]};
  const job=A.grow(rowPage,roles);
  assert.ok(job);assert.equal(job.index,1);
  assert.throws(()=>A.verifyGrowth(rowPage,rowPage,job));
  assert.throws(()=>A.verifyGrowth(rowPage,{...rowPage,fields:[...rowPage.fields,{person:roles[0].role,key:'travel.1.destination'}]},job));
  console.log('PASS bundled label model, abstention, case-scoped confirmations, optional Chrome model double, per-person plan and row boundaries');
})().catch(e=>{console.error(e);process.exitCode=1});
