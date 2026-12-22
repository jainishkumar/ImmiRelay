'use strict';
const assert=require('node:assert/strict');
for (const f of ['schema','core','relay','keys'])require('../web/'+f+'.js');
require('../qa/cases.js');
(async()=>{
  const pass='Testing this disposable backup only';
  const details={firm:'Test firm',consultant:'Sample',licence:'',email:'',logo:''};
  const one=await FirmKeys.create(details,pass);
  await assert.rejects(FirmKeys.open(one.backup,'wrong'));
  await assert.rejects(FirmKeys.open(one.backup,'not a recovery code',pass));
  const firm=await FirmKeys.open(one.backup,pass);
  const other=await FirmKeys.open((await FirmKeys.create(details,pass)).backup,pass);
  const reset=await FirmKeys.open(one.backup,one.recovery,pass+' replacement');
  const restore=await FirmKeys.open(reset.backup,pass+' replacement');
  assert.equal(restore.code,firm.code);
  assert.notEqual(firm.code,other.code);
  await assert.rejects(FirmKeys.open(reset.backup,pass));
  const dest='https://firm.example.invalid/intake.html';
  const token=await FirmKeys.invite(firm,dest,['employment']);
  const invitation=await Relay.readInvitation(token,dest);
  for(const url of ['http://untrusted.invalid/client.html','https://a.example/client.html?x=1','https://a.invalid/a.html#unsafe','https://u@a.invalid/file.html'])
    await assert.rejects(FirmKeys.invite(firm,url,[]));
  for(const endpoint of ['offline',dest+'-moved'])
    await assert.rejects(Relay.readInvitation(token,endpoint));
  const [body,sig]=token.split('.');
  const data=Relay.string(Relay.decode(body));
  assert(!data.includes(pass) && !data.includes(one.recovery));
  for(const bad of [token+'.',token.slice(0,-8),Relay.encode(Relay.text(data.replace('Test firm','Other firm')))+'.'+sig])
    await assert.rejects(Relay.readInvitation(bad,dest));
  console.log('PASS key backup and recovery, wrong unlocks, invalid destinations and modified invitations');
  const plans=new Set();
  let people=0;
  for(let i=0;i<36;i++){
    const c=ImmiQA.make(i);
    assert(c.demo);
    // Stand-in local return. This object is never opened on a government site.
    delete c.demo;
    c.documents={}; c.attachments=[];
    c.collection={requests:['employment'],conditions:{translation:'Yes',changed:'No'},status:{}};
    const list=IR.checklist(c),rows=list.map(x=>x.label).join(' ');
    assert.equal(new Set(list.map(x=>x.key)).size,list.length);
    assert.equal(list.filter(x=>x.key.endsWith('-birth')).length,c.adults.length+c.children.length);
    assert.equal(list.filter(x=>x.key.endsWith('-marriage')).length,Number(['Married','Separated'].includes(c.marital)));
    assert(!/Atlantic|Quebec|caregiver/.test(rows));
    assert.equal(list.filter(x=>x.key.endsWith('-employment')).length,1);
    c.collection.status[list[0].key]='Requested';
    plans.add(rows);
    const sealed=await Relay.sealReturn(invitation,c);
    assert.deepEqual(await FirmKeys.readReturn(restore,sealed),c);
    people+=c.adults.length+c.children.length;
    if(i===0){
      assert(!rows.includes('Death certificate') && !rows.includes('Previous marriage'));
      assert.notEqual(sealed,await Relay.sealReturn(invitation,c));
      await assert.rejects(FirmKeys.readReturn(other,sealed));
      const x=JSON.parse(sealed);
      for(const bad of [{...x,body:x.body.substring(4)},{...x,iv:x.iv.slice(2)},{...x,extra:1},
        {...x,wrapped:x.wrapped.slice(4)},{...x,code:'other'}])await assert.rejects(FirmKeys.readReturn(firm,JSON.stringify(bad)));
      const staff=IR.handoff(c);
      assert(!staff.collection&&!staff.attachments.length);
      assert.deepEqual(await IR.unseal(await IR.seal(c,pass),pass),c);
      for(const invalid of [{...c,handoff:'answers'},{...c,documents:{[list[0].key]:'Received'}},
        {...c,collection:{...c.collection,status:{[list[0].key]:'Received'}}},
        {...c,collection:{...c.collection,requests:['not_supported']}},{...c,attachments:[{}]}])
        await assert.rejects(Relay.sealReturn(invitation,invalid));
    }
  }
  assert(plans.size>=5);
  console.log('PASS 36/36 encrypted round trips,',people,'profiles,',plans.size,'distinct checklist label sequences. Wrong keys, malformed records and modified returns rejected.');
})().catch(e=>{console.error(e);process.exit(1)});
