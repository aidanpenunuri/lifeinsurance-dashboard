const test = require('node:test');
const assert = require('node:assert');
const { installStubs, removeStubs } = require('./stubs.js');
const Zeepo = require('../src/Zeepo.js');
const Main = require('../src/Main.js');

function ev(title, h, m, allDay) {
  const start = new Date(); start.setHours(h, m, 0, 0);
  return { getTitle: () => title, getStartTime: () => start, isAllDayEvent: () => !!allDay,
    getGuestList: () => [{ getEmail: () => 'g@x.com' }] };
}

test('getDashboardData: Zeepo failure -> warning, still progress + events, plain JSON', () => {
  installStubs({ calendarEvents: [ev('Standup', 10, 0), ev('Holiday', 0, 0, true)] });
  const orig = Zeepo.fetchContacts;
  Zeepo.fetchContacts = () => { throw new Error('boom'); };
  const origErr = console.error; const logged = [];
  console.error = (...a) => logged.push(a);
  try {
    Main.savePolicy({ client: 'Ann', ap: 1800, raw: 'x' });
    Main.saveRecruit({ name: 'Bo' });
    const d = Main.getDashboardData();
    assert.ok(d.warnings.includes('Leads unavailable'));
    assert.strictEqual(logged.length, 1);
    assert.strictEqual(logged[0][0], 'Zeepo contacts failed');
    assert.strictEqual(d.progress.apWritten, 1800);
    assert.strictEqual(d.progress.committed, 1);
    assert.deepStrictEqual(d.events, [{ time: '10:00', title: 'Standup' }]);
    assert.deepStrictEqual(d.priorities, []);
    assert.strictEqual(d.recruits.length, 1);
    assert.strictEqual(d.recruits[0].name, 'Bo');
    assert.strictEqual(d.recruits[0].licensed, false);
    assert.strictEqual(typeof d.recruits[0].row, 'number');
    assert.deepStrictEqual(JSON.parse(JSON.stringify(d)), d);
  } finally { console.error = origErr; Zeepo.fetchContacts = orig; removeStubs(); }
});

test('getDashboardData: priorities from contacts, plain JSON', () => {
  installStubs({ calendarEvents: [] });
  const orig = Zeepo.fetchContacts;
  Zeepo.fetchContacts = () => ({
    contacts: [{ id: '1', name: 'New Guy', email: '', phone: '', dateAdded: new Date(Date.now() - 5 * 3600000) }] });
  try {
    const d = Main.getDashboardData();
    assert.strictEqual(d.warnings.length, 0);
    assert.strictEqual(d.priorities.length, 1);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(d)), d);
  } finally { Zeepo.fetchContacts = orig; removeStubs(); }
});

test('savePolicy rejects non-positive / non-finite ap', () => {
  installStubs();
  try {
    assert.throws(() => Main.savePolicy({ client: 'A', ap: 0, raw: '' }));
    assert.throws(() => Main.savePolicy({ client: 'A', ap: null, raw: '' }));
    assert.throws(() => Main.savePolicy({ client: 'A', ap: NaN, raw: '' }));
    assert.throws(() => Main.savePolicy({ client: 'A', ap: -5, raw: '' }));
  } finally { removeStubs(); }
});

test('saveRecruit rejects empty name; setRecruitLicensed toggles by row', () => {
  installStubs();
  const origErr = console.error; console.error = () => {}; // Zeepo unconfigured here
  try {
    assert.throws(() => Main.saveRecruit({ name: '  ' }));
    Main.saveRecruit({ name: 'Bo' });
    Main.saveRecruit({ name: 'Cy' });
    const d1 = Main.getDashboardData();
    const cy = d1.recruits.find(r => r.name === 'Cy');
    Main.setRecruitLicensed(cy.row, true);
    const d2 = Main.getDashboardData();
    assert.strictEqual(d2.progress.licensed, 1);
    assert.strictEqual(d2.recruits.find(r => r.name === 'Cy').licensed, true);
    assert.strictEqual(d2.recruits.find(r => r.name === 'Bo').licensed, false);
  } finally { console.error = origErr; removeStubs(); }
});

test('previewPolicy delegates to parser; doGet serves Index', () => {
  installStubs();
  try {
    const p = Main.previewPolicy('nothing here');
    assert.strictEqual(p.ap, null);
    assert.strictEqual(Main.doGet().file, 'Index');
  } finally { removeStubs(); }
});

test('saveGoals: saves numbers, shows up in progress; rejects bad input', () => {
  installStubs({ calendarEvents: [] });
  const origErr = console.error; console.error = () => {};
  try {
    Main.saveGoals({ apGoal: 30000, recruitGoal: 6 });
    const p = Main.getDashboardData().progress;
    assert.strictEqual(p.apGoal, 30000);
    assert.strictEqual(p.recruitGoal, 6);
    Main.saveGoals({ apGoal: 0, recruitGoal: 0 }); // zero allowed (means "no goal")
    assert.throws(() => Main.saveGoals({ apGoal: -1, recruitGoal: 6 }));
    assert.throws(() => Main.saveGoals({ apGoal: '30000', recruitGoal: 6 }));
    assert.throws(() => Main.saveGoals({ apGoal: 30000, recruitGoal: NaN }));
    assert.throws(() => Main.saveGoals(null));
  } finally { console.error = origErr; removeStubs(); }
});

function zc(over) {
  return Object.assign({ id: 'z1', name: 'Zed', phone: '602', email: 'z@x', address: '', dob: '', leadSource: 'FB',
    dateAdded: new Date(2026, 11, 3) }, over || {});
}

test('getContacts: Zeepo down + manual contact -> 1 contact, Leads unavailable, plain JSON', () => {
  installStubs();
  const orig = Zeepo.fetchContacts;
  Zeepo.fetchContacts = () => { throw new Error('boom'); };
  const origErr = console.error; console.error = () => {};
  try {
    Main.addContact({ name: 'Ann', phone: '602' });
    const r = Main.getContacts();
    assert.strictEqual(r.contacts.length, 1);
    assert.deepStrictEqual(r.warnings, ['Leads unavailable']);
    assert.deepStrictEqual(r.statuses, ['New', 'Appointment Scheduled', 'Follow up', 'Sold', 'Old', 'Blocked']);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(r)), r);
  } finally { console.error = origErr; Zeepo.fetchContacts = orig; removeStubs(); }
});

test('saveContact: persists status, follow-up label, Sold clears follow-up', () => {
  installStubs();
  const orig = Zeepo.fetchContacts;
  Zeepo.fetchContacts = () => ({ contacts: [zc()] });
  try {
    const first = Main.getContacts().contacts[0];
    assert.strictEqual(first.status, 'New');
    assert.strictEqual(first.addedLabel, 'Dec 3');
    assert.strictEqual(first.dateAdded, '2026-12-03');
    assert.strictEqual(first.followUp, '');
    assert.strictEqual(first.leadSource, 'FB');
    const cj = Main.saveContact({ id: 'z1', status: 'Follow up', notes: 'call', followUp: '2026-12-18' });
    assert.strictEqual(cj.followUp, '2026-12-18');
    assert.strictEqual(cj.followUpLabel, 'Dec 18');
    const again = Main.getContacts().contacts[0];
    assert.strictEqual(again.status, 'Follow up');
    assert.strictEqual(again.notes, 'call');
    assert.strictEqual(again.followUpLabel, 'Dec 18');
    const sold = Main.saveContact({ id: 'z1', status: 'Sold', notes: 'call', followUp: '2026-12-18' });
    assert.strictEqual(sold.followUp, '');
    assert.strictEqual(sold.followUpLabel, '');
    assert.strictEqual(Main.getContacts().contacts[0].status, 'Sold');
  } finally { Zeepo.fetchContacts = orig; removeStubs(); }
});

test('saveContact: unknown id, bad status, bad dates throw', () => {
  installStubs();
  const orig = Zeepo.fetchContacts;
  Zeepo.fetchContacts = () => ({ contacts: [zc()] });
  try {
    assert.throws(() => Main.saveContact({ id: 'nope', status: 'New' }), /Unknown contact/);
    assert.throws(() => Main.saveContact({ id: 'z1', status: 'Bogus' }));
    assert.throws(() => Main.saveContact({ id: 'z1', status: 'Follow up', followUp: '12/18' }));
    assert.throws(() => Main.saveContact({ id: 'z1', status: 'Follow up', followUp: '2026-02-31' }));
    assert.strictEqual(Main.saveContact({ id: 'z1', status: 'Follow up', followUp: '' }).followUp, '');
  } finally { Zeepo.fetchContacts = orig; removeStubs(); }
});

test('addContact: blank name throws; valid adds New manual contact', () => {
  installStubs();
  const orig = Zeepo.fetchContacts;
  Zeepo.fetchContacts = () => ({ contacts: [] });
  try {
    assert.throws(() => Main.addContact({ name: ' ' }));
    const cj = Main.addContact({ name: ' Ann ', phone: '602' });
    assert.strictEqual(cj.name, 'Ann');
    assert.strictEqual(cj.status, 'New');
    assert.strictEqual(cj.origin, 'manual');
    assert.strictEqual(Main.getContacts().contacts[0].id, cj.id);
  } finally { Zeepo.fetchContacts = orig; removeStubs(); }
});

test('getDashboardData: Follow up contact due today appears in priorities', () => {
  installStubs({ calendarEvents: [] });
  const orig = Zeepo.fetchContacts;
  Zeepo.fetchContacts = () => ({ contacts: [zc({ dateAdded: new Date(2020, 0, 1) })] });
  try {
    Main.saveContact({ id: 'z1', status: 'Follow up', followUp: '' });
    const d = Main.getDashboardData();
    assert.strictEqual(d.priorities.length, 1);
  } finally { Zeepo.fetchContacts = orig; removeStubs(); }
});

test('saveContact/addContact take the script lock and release it', () => {
  const st = installStubs();
  const orig = Zeepo.fetchContacts;
  Zeepo.fetchContacts = () => ({ contacts: [zc()] });
  try {
    Main.saveContact({ id: 'z1', status: 'New' });
    Main.addContact({ name: 'Ann' });
    assert.deepStrictEqual(st.lockCalls, ['wait:10000', 'release', 'wait:10000', 'release']);
  } finally { Zeepo.fetchContacts = orig; removeStubs(); }
});

test('Zeepo outage: previously saved zeepo Follow up still listed, in priorities, and saveable', () => {
  installStubs({ calendarEvents: [] });
  const orig = Zeepo.fetchContacts;
  const origErr = console.error; console.error = () => {};
  try {
    Zeepo.fetchContacts = () => ({ contacts: [zc({ dateAdded: new Date(2020, 0, 1) })] });
    Main.saveContact({ id: 'z1', status: 'Follow up', followUp: '' });
    Zeepo.fetchContacts = () => { throw new Error('boom'); };
    const r = Main.getContacts();
    assert.deepStrictEqual(r.warnings, ['Leads unavailable']);
    assert.strictEqual(r.contacts.length, 1);
    assert.strictEqual(r.contacts[0].id, 'z1');
    assert.strictEqual(r.contacts[0].origin, 'zeepo');
    assert.strictEqual(r.contacts[0].name, 'Zed');
    assert.strictEqual(r.contacts[0].status, 'Follow up');
    const d = Main.getDashboardData();
    assert.strictEqual(d.priorities.length, 1);
    assert.match(d.priorities[0].text, /Zed/);
    const saved = Main.saveContact({ id: 'z1', status: 'Sold', notes: 'done' });
    assert.strictEqual(saved.status, 'Sold');
    assert.strictEqual(Main.getContacts().contacts[0].notes, 'done');
  } finally { console.error = origErr; Zeepo.fetchContacts = orig; removeStubs(); }
});

test('getContacts: truncated Zeepo result -> warning', () => {
  installStubs();
  const orig = Zeepo.fetchContacts;
  Zeepo.fetchContacts = () => ({ contacts: [zc()], truncated: true });
  try {
    assert.deepStrictEqual(Main.getContacts().warnings, ['Showing first 5,000 Zeepo contacts']);
  } finally { Zeepo.fetchContacts = orig; removeStubs(); }
});

test('saveContact: Zeepo fetch happens before the lock is taken', () => {
  const st = installStubs();
  const orig = Zeepo.fetchContacts;
  let lockAtFetch = null;
  Zeepo.fetchContacts = () => { lockAtFetch = st.lockCalls.length; return { contacts: [zc()] }; };
  try {
    Main.saveContact({ id: 'z1', status: 'New' });
    assert.strictEqual(lockAtFetch, 0);
    assert.deepStrictEqual(st.lockCalls, ['wait:10000', 'release']);
  } finally { Zeepo.fetchContacts = orig; removeStubs(); }
});
