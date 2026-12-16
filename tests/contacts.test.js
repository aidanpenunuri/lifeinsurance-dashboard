const test = require('node:test');
const assert = require('node:assert');
const { CONTACT_STATUSES, mergeContacts, applyEdit } = require('../src/Contacts.js');

const z = (id, d) => ({ id, name: 'N' + id, phone: '1', email: 'e', address: 'a', dob: 'd', leadSource: 'ls', dateAdded: d });

test('CONTACT_STATUSES order', () => {
  assert.deepStrictEqual(CONTACT_STATUSES, ['New', 'Appointment Scheduled', 'Follow up', 'Sold', 'Old', 'Blocked']);
});

test('mergeContacts: defaults, records, manual, sort, bad status, sheet-only zeepo record kept', () => {
  const fu = new Date(2026, 5, 1);
  const recs = [
    { row: 2, id: 'a', source: 'zeepo', status: 'Follow up', notes: 'n', followUp: fu },
    { row: 3, id: 'm-1', source: 'manual', name: 'Man', phone: '9', email: 'm@x', dateAdded: new Date(2026, 0, 5), status: 'Sold', notes: 'x', followUp: null },
    { row: 4, id: 'b', source: 'zeepo', status: 'Bogus', notes: '', followUp: null },
    { row: 5, id: 'gone', source: 'zeepo', status: 'Sold', notes: '', followUp: null }
  ];
  const out = mergeContacts([z('a', new Date(2026, 0, 1)), z('b', new Date(2026, 0, 9)), z('c', null)], recs);
  assert.deepStrictEqual(out.map(c => c.id), ['b', 'm-1', 'a', 'c', 'gone']);
  const by = id => out.filter(c => c.id === id)[0];
  assert.strictEqual(by('a').status, 'Follow up');
  assert.strictEqual(by('a').notes, 'n');
  assert.strictEqual(by('a').followUp, fu);
  assert.strictEqual(by('a').origin, 'zeepo');
  assert.strictEqual(by('b').status, 'New');
  assert.strictEqual(by('c').status, 'New');
  assert.strictEqual(by('c').notes, '');
  assert.strictEqual(by('c').followUp, null);
  const g = by('gone');
  assert.strictEqual(g.origin, 'zeepo');
  assert.strictEqual(g.status, 'Sold');
  assert.strictEqual(g.address, '');
  assert.strictEqual(g.leadSource, '');
  const m = by('m-1');
  assert.strictEqual(m.origin, 'manual');
  assert.strictEqual(m.name, 'Man');
  assert.strictEqual(m.leadSource, '');
  assert.strictEqual(m.address, '');
  assert.strictEqual(m.dob, '');
  assert.strictEqual(m.status, 'Sold');
});

test('applyEdit: clears followUp unless Follow up; rejects unknown status', () => {
  const c = Object.assign(z('a', new Date(2026, 0, 1)), { origin: 'zeepo' });
  const d = new Date(2026, 6, 1);
  const sold = applyEdit(null, c, { status: 'Sold', notes: 'k', followUp: d });
  assert.strictEqual(sold.followUp, null);
  assert.strictEqual(sold.id, 'a');
  assert.strictEqual(sold.source, 'zeepo');
  assert.strictEqual(sold.name, 'Na');
  assert.strictEqual(sold.notes, 'k');
  const fu = applyEdit({ row: 7 }, c, { status: 'Follow up', followUp: d });
  assert.strictEqual(fu.followUp, d);
  assert.strictEqual(fu.row, 7);
  assert.strictEqual(fu.notes, '');
  assert.throws(() => applyEdit(null, c, { status: 'Nope' }));
});
