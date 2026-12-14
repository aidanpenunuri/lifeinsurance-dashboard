const test = require('node:test');
const assert = require('node:assert');
const { buildPriorities } = require('../src/Priority.js');

const now = new Date(2026, 11, 14, 12, 0);
const hoursAgo = (h) => new Date(now.getTime() - h * 3600 * 1000);
const lead = (o) => Object.assign({ id: 'x', name: 'Lead', email: '', phone: '', dateAdded: hoursAgo(500), lastContact: null }, o);

test('appointment matching lead by name', () => {
  const leads = [lead({ name: 'John Smith', dateAdded: hoursAgo(500) })];
  const events = [{ title: 'Call w/ John Smith', start: new Date(2026, 11, 14, 10, 0), guests: [] }];
  const r = buildPriorities(leads, events, [], now);
  assert.deepStrictEqual(r[0], { kind: 'appt', text: 'Prep for John Smith (10:00)' });
});

test('appointment matching by guest email, afternoon time 12-hour', () => {
  const leads = [lead({ name: 'Ann Lee', email: 'Ann@x.com' })];
  const events = [{ title: 'Meeting', start: new Date(2026, 11, 14, 13, 30), guests: ['ann@x.com'] }];
  assert.strictEqual(buildPriorities(leads, events, [], now)[0].text, 'Prep for Ann Lee (1:30)');
});

test('new lead text; excludes old and contacted', () => {
  const leads = [
    lead({ id: 'a', name: 'Dave R.', dateAdded: hoursAgo(30) }),
    lead({ id: 'b', name: 'Old', dateAdded: hoursAgo(72) }),
    lead({ id: 'c', name: 'Touched', dateAdded: hoursAgo(5), lastContact: hoursAgo(1) }),
  ];
  const r = buildPriorities(leads, [], [], now);
  assert.deepStrictEqual(r, [{ kind: 'new', text: 'Call back Dave R. — new lead, 30h untouched' }]);
});

test('new lead with appt today is not duplicated', () => {
  const leads = [lead({ name: 'John Smith', dateAdded: hoursAgo(10) })];
  const events = [{ title: 'Call w/ John Smith', start: new Date(2026, 11, 14, 15, 0), guests: [] }];
  const r = buildPriorities(leads, events, [], now);
  assert.strictEqual(r.length, 1);
  assert.strictEqual(r[0].kind, 'appt');
});

test('tasks: overdue vs due today vs future', () => {
  const tasks = [
    { title: 'Send quote', dueDate: new Date(2026, 11, 13, 9, 0), contactName: 'Bo' },
    { title: 'Follow up', dueDate: new Date(2026, 11, 14, 17, 0), contactName: 'Cy' },
    { title: 'Later', dueDate: new Date(2026, 11, 15, 9, 0), contactName: 'Di' },
  ];
  const r = buildPriorities([], [], tasks, now);
  assert.deepStrictEqual(r, [
    { kind: 'task', text: 'Overdue: Send quote — Bo' },
    { kind: 'task', text: 'Follow up — Cy' },
  ]);
});

test('order and cap of 5', () => {
  const leads = [
    lead({ id: '1', name: 'N1', dateAdded: hoursAgo(10) }),
    lead({ id: '2', name: 'N2', dateAdded: hoursAgo(40) }),
    lead({ id: '3', name: 'N3', dateAdded: hoursAgo(20) }),
    lead({ id: '4', name: 'Appt Guy' }),
  ];
  const events = [{ title: 'Appt Guy call', start: new Date(2026, 11, 14, 9, 0), guests: [] }];
  const tasks = [
    { title: 'T-old', dueDate: new Date(2026, 11, 12), contactName: 'A' },
    { title: 'T-today', dueDate: new Date(2026, 11, 14, 18), contactName: 'B' },
    { title: 'T-older', dueDate: new Date(2026, 11, 10), contactName: 'C' },
  ];
  const r = buildPriorities(leads, events, tasks, now);
  assert.strictEqual(r.length, 5);
  assert.deepStrictEqual(r.map((x) => x.kind), ['appt', 'task', 'task', 'new', 'new']);
  assert.strictEqual(r[1].text, 'Overdue: T-older — C');
  assert.strictEqual(r[3].text, 'Call back N2 — new lead, 40h untouched');
});

test('future dateAdded clamps hours to 0', () => {
  const out = buildPriorities([lead({ name: 'Fut', dateAdded: hoursAgo(-1) })], [], [], now);
  assert.match(out[0].text, /0h untouched/);
});
