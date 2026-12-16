const test = require('node:test');
const assert = require('node:assert');
const { buildPriorities } = require('../src/Priority.js');

const now = new Date(2026, 11, 14, 12, 0);
const hoursAgo = (h) => new Date(now.getTime() - h * 3600 * 1000);
const day = (n) => new Date(2026, 11, 14 + n, 9, 0);
const contact = (o) => Object.assign({
  id: 'x', name: 'Lead', phone: '', email: '', address: '', dob: '', leadSource: '',
  dateAdded: hoursAgo(500), origin: 'zeepo', status: 'New', notes: '', followUp: null,
}, o);

test('appointment matching contact by name', () => {
  const cs = [contact({ name: 'John Smith' })];
  const events = [{ title: 'Call w/ John Smith', start: new Date(2026, 11, 14, 10, 0), guests: [] }];
  assert.deepStrictEqual(buildPriorities(cs, events, now)[0], { kind: 'appt', text: 'Prep for John Smith (10:00)' });
});

test('appointment matching by guest email, afternoon time 12-hour', () => {
  const cs = [contact({ name: 'Ann Lee', email: 'Ann@x.com' })];
  const events = [{ title: 'Meeting', start: new Date(2026, 11, 14, 13, 30), guests: ['ann@x.com'] }];
  assert.strictEqual(buildPriorities(cs, events, now)[0].text, 'Prep for Ann Lee (1:30)');
});

test('overdue follow-up', () => {
  const cs = [contact({ name: 'Jane Doe', status: 'Follow up', followUp: day(-1) })];
  assert.deepStrictEqual(buildPriorities(cs, [], now), [{ kind: 'overdue', text: 'Overdue: follow up with Jane Doe' }]);
});

test('follow-up today included, tomorrow excluded', () => {
  const cs = [
    contact({ id: 'a', name: 'Jane Doe', status: 'Follow up', followUp: day(0) }),
    contact({ id: 'b', name: 'Tom Late', status: 'Follow up', followUp: day(1) }),
  ];
  assert.deepStrictEqual(buildPriorities(cs, [], now), [{ kind: 'followup', text: 'Follow up with Jane Doe' }]);
});

test('Follow up with no date is due today', () => {
  const cs = [contact({ name: 'No Date', status: 'Follow up', followUp: null })];
  assert.deepStrictEqual(buildPriorities(cs, [], now), [{ kind: 'followup', text: 'Follow up with No Date' }]);
});

test('follow-up date ignored when status is not Follow up', () => {
  const cs = [contact({ name: 'Sold Guy', status: 'Sold', followUp: day(-3) })];
  assert.deepStrictEqual(buildPriorities(cs, [], now), []);
});

test('new lead text; status must be New and within 48h', () => {
  const cs = [
    contact({ id: 'a', name: 'Dave R.', dateAdded: hoursAgo(30) }),
    contact({ id: 'b', name: 'Old', dateAdded: hoursAgo(72) }),
    contact({ id: 'c', name: 'Booked', dateAdded: hoursAgo(5), status: 'Appointment Scheduled' }),
    contact({ id: 'd', name: 'Blk', dateAdded: hoursAgo(5), status: 'Blocked' }),
    contact({ id: 'e', name: 'NoDate', dateAdded: null }),
  ];
  assert.deepStrictEqual(buildPriorities(cs, [], now), [{ kind: 'new', text: 'Call back Dave R. — new lead, 30h untouched' }]);
});

test('new lead with appt today is not duplicated', () => {
  const cs = [contact({ name: 'John Smith', dateAdded: hoursAgo(10) })];
  const events = [{ title: 'Call w/ John Smith', start: new Date(2026, 11, 14, 15, 0), guests: [] }];
  const r = buildPriorities(cs, events, now);
  assert.strictEqual(r.length, 1);
  assert.strictEqual(r[0].kind, 'appt');
});

test('follow-up contact with appt today is not duplicated', () => {
  const cs = [contact({ name: 'Jane Doe', status: 'Follow up', followUp: day(-1) })];
  const events = [{ title: 'Jane Doe call', start: new Date(2026, 11, 14, 15, 0), guests: [] }];
  const r = buildPriorities(cs, events, now);
  assert.deepStrictEqual(r.map((x) => x.kind), ['appt']);
});

test('order appt, overdue oldest first, new oldest first, followup; cap 5', () => {
  const cs = [
    contact({ id: '1', name: 'N1', dateAdded: hoursAgo(10) }),
    contact({ id: '2', name: 'N2', dateAdded: hoursAgo(40) }),
    contact({ id: '3', name: 'N3', dateAdded: hoursAgo(20) }),
    contact({ id: '4', name: 'Appt Guy', status: 'Appointment Scheduled' }),
    contact({ id: '5', name: 'F-today', status: 'Follow up', followUp: day(0) }),
    contact({ id: '6', name: 'O-new', status: 'Follow up', followUp: day(-2) }),
    contact({ id: '7', name: 'O-old', status: 'Follow up', followUp: day(-5) }),
  ];
  const events = [{ title: 'Appt Guy call', start: new Date(2026, 11, 14, 9, 0), guests: [] }];
  const r = buildPriorities(cs, events, now);
  assert.strictEqual(r.length, 5);
  assert.deepStrictEqual(r.map((x) => x.kind), ['appt', 'overdue', 'overdue', 'new', 'new']);
  assert.strictEqual(r[1].text, 'Overdue: follow up with O-old');
  assert.strictEqual(r[2].text, 'Overdue: follow up with O-new');
  assert.strictEqual(r[3].text, 'Call back N2 — new lead, 40h untouched');
});

test('future dateAdded clamps hours to 0', () => {
  const out = buildPriorities([contact({ name: 'Fut', dateAdded: hoursAgo(-1) })], [], now);
  assert.match(out[0].text, /0h untouched/);
});

test('title match needs whole-word full name: "Dan" does not match "Lunch with Danielle"', () => {
  const events = [{ title: 'Lunch with Danielle', start: new Date(2026, 11, 14, 12, 0), guests: [] }];
  assert.deepStrictEqual(buildPriorities([contact({ name: 'Dan' })], events, now).filter(p => p.kind === 'appt'), []);
  assert.deepStrictEqual(buildPriorities([contact({ name: 'Dan Ruiz' })], [{ title: 'Lunch with Dan Ruizo', start: new Date(2026, 11, 14, 12, 0), guests: [] }], now).filter(p => p.kind === 'appt'), []);
});

test('title match: "Dan Ruiz" matches "Call Dan Ruiz", case-insensitive', () => {
  const events = [{ title: 'call DAN ruiz!', start: new Date(2026, 11, 14, 9, 0), guests: [] }];
  assert.strictEqual(buildPriorities([contact({ name: 'Dan Ruiz' })], events, now)[0].text, 'Prep for Dan Ruiz (9:00)');
});

test('Blocked and Old contacts never match appointments', () => {
  const events = [{ title: 'Call Dan Ruiz', start: new Date(2026, 11, 14, 9, 0), guests: ['d@x.com'] }];
  ['Blocked', 'Old'].forEach(status => {
    const cs = [contact({ name: 'Dan Ruiz', email: 'd@x.com', status })];
    assert.deepStrictEqual(buildPriorities(cs, events, now), []);
  });
});

test('guest email matches a one-word name, and beats an earlier title match', () => {
  const events = [{ title: 'Meeting Ann Lee', start: new Date(2026, 11, 14, 9, 0), guests: ['dan@x.com'] }];
  const cs = [contact({ id: 'a', name: 'Ann Lee' }), contact({ id: 'b', name: 'Dan', email: 'dan@x.com' })];
  assert.strictEqual(buildPriorities(cs, events, now)[0].text, 'Prep for Dan (9:00)');
});
