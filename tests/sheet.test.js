const test = require('node:test');
const assert = require('node:assert');
const { installStubs, removeStubs } = require('./stubs.js');
const Sheet = require('../src/Sheet.js');

test('setupSheet: creates tabs, drops Sheet1, sets time zone, logs tz and URL', () => {
  const st = installStubs();
  try {
    Sheet.setupSheet();
    assert.deepStrictEqual(Object.keys(st.sheets).sort(), ['Contacts', 'Policies', 'Recruits', 'Settings']);
    assert.deepStrictEqual(st.sheets.Contacts[0], ['id', 'source', 'name', 'phone', 'email', 'dateAdded', 'status', 'notes', 'followUp', 'updated']);
    assert.strictEqual(st.getTz(), 'America/New_York');
    assert.ok(st.logs.some(l => /America\/New_York/.test(l)));
    assert.ok(st.logs.some(l => /docs\.google\.com/.test(l)));
    const n = st.logs.length;
    Sheet.readPolicies(); // internal calls must not spam the log
    assert.strictEqual(st.logs.length, n);
  } finally { removeStubs(); }
});

test('readSettings: trims, case-insensitive, accepts spaced names', () => {
  const st = installStubs();
  try {
    Sheet.setupSheet();
    st.sheets.Settings.length = 1;
    st.sheets.Settings.push(['AP Goal ', 5000], [' recruit goal', 4]);
    assert.deepStrictEqual(Sheet.readSettings(), { apGoal: 5000, recruitGoal: 4 });
    st.sheets.Settings.length = 1;
    st.sheets.Settings.push(['apgoal', 7], ['RecruitGoal', 2]);
    assert.deepStrictEqual(Sheet.readSettings(), { apGoal: 7, recruitGoal: 2 });
  } finally { removeStubs(); }
});

test('writeSettings: updates existing goal rows (any spelling), adds missing ones', () => {
  const st = installStubs();
  try {
    Sheet.setupSheet();
    st.sheets.Settings.length = 1;
    st.sheets.Settings.push(['AP Goal ', 5000], ['note', 'keep me']);
    Sheet.writeSettings({ apGoal: 30000, recruitGoal: 6 });
    assert.deepStrictEqual(Sheet.readSettings(), { apGoal: 30000, note: 'keep me', recruitGoal: 6 });
    assert.strictEqual(st.sheets.Settings.length, 4); // header + 3 rows, no duplicate apGoal
  } finally { removeStubs(); }
});

test('upsertContactRecord: same id twice -> one row, updated values', () => {
  const st = installStubs();
  try {
    Sheet.setupSheet();
    const base = { id: 'z1', source: 'zeepo', name: 'A', phone: '1', email: 'a@x', dateAdded: new Date(2026, 0, 2),
      status: 'New', notes: '', followUp: null };
    Sheet.upsertContactRecord(base);
    Sheet.upsertContactRecord(Object.assign({}, base, { status: 'Follow up', notes: 'hi', followUp: new Date(2026, 1, 3), row: 99 }));
    assert.strictEqual(st.sheets.Contacts.length, 2);
    const recs = Sheet.readContactRecords();
    assert.strictEqual(recs.length, 1);
    assert.strictEqual(recs[0].row, 2);
    assert.strictEqual(recs[0].status, 'Follow up');
    assert.strictEqual(recs[0].notes, 'hi');
    assert.strictEqual(recs[0].followUp.getTime(), new Date(2026, 1, 3).getTime());
    assert.strictEqual(recs[0].dateAdded.getTime(), new Date(2026, 0, 2).getTime());
    assert.ok(recs[0].updated instanceof Date);
  } finally { removeStubs(); }
});

test('appendManualContact: m-id, manual source, New status, returns rec with row', () => {
  const st = installStubs();
  try {
    Sheet.setupSheet();
    const r = Sheet.appendManualContact({ name: 'Ann' });
    assert.match(r.id, /^m-\d+$/);
    assert.strictEqual(r.source, 'manual');
    assert.strictEqual(r.status, 'New');
    assert.strictEqual(r.row, 2);
    assert.strictEqual(r.phone, '');
    assert.ok(r.dateAdded instanceof Date);
    assert.strictEqual(Sheet.readContactRecords()[0].name, 'Ann');
  } finally { removeStubs(); }
});

test('Contacts tab: id, phone, notes columns are plain text', () => {
  const st = installStubs();
  try {
    Sheet.setupSheet();
    assert.deepStrictEqual(st.formats.Contacts, [{ col: 1, fmt: '@' }, { col: 4, fmt: '@' }, { col: 8, fmt: '@' }]);
  } finally { removeStubs(); }
});

test('upsertContactRecord: writing past the 1000-row grid grows the sheet; text format on row', () => {
  const st = installStubs();
  try {
    Sheet.setupSheet();
    const rows = st.sheets.Contacts;
    while (rows.length < 1000) rows.push(['x' + rows.length, 'manual', 'n']);
    assert.strictEqual(st.maxRows('Contacts'), 1000);
    const r = Sheet.upsertContactRecord({ id: 'z-new', source: 'zeepo', name: 'Z', phone: '+1602', status: 'New' });
    assert.strictEqual(r.row, 1001);
    assert.ok(st.maxRows('Contacts') >= 1001);
    assert.strictEqual(Sheet.readContactRecords().filter(c => c.id === 'z-new')[0].phone, '+1602');
    const f = st.formats.Contacts.slice(-3);
    assert.deepStrictEqual(f, [{ col: 1, fmt: '@' }, { col: 4, fmt: '@' }, { col: 8, fmt: '@' }]);
  } finally { removeStubs(); }
});
