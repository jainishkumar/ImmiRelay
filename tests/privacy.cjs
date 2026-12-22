const assert = require('node:assert/strict');
require('../web/schema.js');
require('../web/core.js');
const sample = IR.empty(),
  p = sample.adults[0];
p.data = {
  given: 'Review',
  surname: 'Person',
  dob: '1993-01-01',
  siblings_answer: 'Yes',
  passport: 'NEVER_INCLUDE_THIS_NUMBER',
};
p.rows.personal = [
  { from: '2016-01', to: '2021-06', activity: 'Student' },
  { from: '2021-09', to: '', activity: 'Employed' },
];
const q = IR.followUp(sample, p.id);
assert(q.includes('July 2021 through August 2021') && q.includes('sibling'));
assert(!q.includes('Person') && !q.includes('NEVER_INCLUDE'));
assert.equal(IR.followUp(sample, 'unknown'), '');
const bytes = new TextEncoder().encode('%PDF-1.4 synthetic');
sample.attachments = [
  { name: 'fixture.pdf', owner: 'Person', category: 'Identity', size: bytes.length, data: IR.b64(bytes) },
];
sample.documents = { '102-0': 'Received' };
IR.validateCase(sample);
function reject(change) {
  const c = structuredClone(sample);
  change(c);
  assert.throws(() => IR.validateCase(c));
}
reject((c) => (c.schema = 'incompatible'));
reject((c) => (c.adults[0].role = 'Dependent 1'));
reject((c) => (c.adults[0].data.dob = '2012-02-31'));
reject((c) => (c.adults[0].data.surname = 'x'.repeat(12001)));
reject((c) => (c.adults[0].rows.personal[0].from = '2023-00'));
reject((c) => (c.adults[0].rows.personal = Array(501).fill({})));
reject((c) => (c.adults[0].data.extra = 'unknown'));
reject((c) => (c.adults[0].rows.personal[0].unexpected = 'value'));
reject((c) => (c.adults[0].id = c.id));
reject((c) => (c.modules = JSON.parse('{"__proto__":{"data":{},"rows":{}}}')));
reject((c) => (c.documents['102-0'] = 'yes'));
reject((c) => (c.attachments[0].name = '../a.pdf'));
reject((c) => (c.attachments[0].name = 'evil.png'));
reject((c) => (c.attachments[0].size = 1200));
reject((c) => (c.attachments[0].owner = 'x\nname'));
reject((c) => (c.attachments[0].name = 'a\u202ejpg.pdf'));
reject((c) => (c.attachments = Array(101).fill(c.attachments[0])));
reject((c) => (c.handoff = 'answers'));
console.log('PASS 18 invalid record cases rejected; follow-ups omit identifiers and substantive answers');
(async () => {
  const pass = 'synthetic passphrase for testing only';
  const full = await IR.seal(sample, pass);
  await assert.rejects(IR.unseal(full, pass, true), /attachment/);
  const shared = await IR.seal(IR.handoff(sample), pass);
  const copy = await IR.unseal(shared, pass, true);
  assert.deepEqual(copy.attachments, []);
  assert.deepEqual(copy.documents, {});
  assert.equal(copy.adults[0].data.given, 'Review');
  assert.equal(sample.attachments.length, 1);
  for (const blob of [
    '{}',
    'null',
    'not JSON',
    JSON.stringify({ ...JSON.parse(shared), salt: 'x' }),
    JSON.stringify({ ...JSON.parse(shared), extra: true }),
  ]) {
    await assert.rejects(IR.unseal(blob, pass));
  }
  console.log(
    'PASS reviewer copy with no documents, full case retained, panel refuses attachments, envelope shape enforced',
  );
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
