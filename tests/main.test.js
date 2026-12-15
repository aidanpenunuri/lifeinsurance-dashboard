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
  const orig = Zeepo.fetchLeads;
  Zeepo.fetchLeads = () => { throw new Error('boom'); };
  const origErr = console.error; const logged = [];
  console.error = (...a) => logged.push(a);
  try {
    Main.savePolicy({ client: 'Ann', ap: 1800, raw: 'x' });
    Main.saveRecruit({ name: 'Bo' });
    const d = Main.getDashboardData();
    assert.ok(d.warnings.includes('Leads unavailable'));
    assert.strictEqual(logged.length, 1);
    assert.strictEqual(logged[0][0], 'Zeepo/priorities failed');
    assert.strictEqual(d.progress.apWritten, 1800);
    assert.strictEqual(d.progress.committed, 1);
    assert.deepStrictEqual(d.events, [{ time: '10:00', title: 'Standup' }]);
    assert.deepStrictEqual(d.priorities, []);
    assert.strictEqual(d.recruits.length, 1);
    assert.strictEqual(d.recruits[0].name, 'Bo');
    assert.strictEqual(d.recruits[0].licensed, false);
    assert.strictEqual(typeof d.recruits[0].row, 'number');
    assert.deepStrictEqual(JSON.parse(JSON.stringify(d)), d);
  } finally { console.error = origErr; Zeepo.fetchLeads = orig; removeStubs(); }
});

test('getDashboardData: priorities from leads, plain JSON', () => {
  installStubs({ calendarEvents: [] });
  const orig = Zeepo.fetchLeads;
  Zeepo.fetchLeads = () => ({
    leads: [{ id: '1', name: 'New Guy', email: '', phone: '', dateAdded: new Date(Date.now() - 5 * 3600000), lastContact: null }],
    tasks: [] });
  try {
    const d = Main.getDashboardData();
    assert.strictEqual(d.warnings.length, 0);
    assert.strictEqual(d.priorities.length, 1);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(d)), d);
  } finally { Zeepo.fetchLeads = orig; removeStubs(); }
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

test('getDashboardData: tasksFailed -> "Tasks unavailable" warning, leads still used', () => {
  installStubs({ calendarEvents: [] });
  const orig = Zeepo.fetchLeads;
  Zeepo.fetchLeads = () => ({
    leads: [{ id: '1', name: 'New Guy', email: '', phone: '', dateAdded: new Date(Date.now() - 5 * 3600000), lastContact: null }],
    tasks: [], tasksFailed: true });
  try {
    const d = Main.getDashboardData();
    assert.deepStrictEqual(d.warnings, ['Tasks unavailable']);
    assert.strictEqual(d.priorities.length, 1);
  } finally { Zeepo.fetchLeads = orig; removeStubs(); }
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
