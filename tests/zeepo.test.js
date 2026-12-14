const test = require('node:test');
const assert = require('node:assert');
const { installStubs, removeStubs } = require('./stubs.js');
const Zeepo = require('../src/Zeepo.js');

test('mapContact builds a Lead with Dates', () => {
  const lead = Zeepo.mapContact({
    id: 'c1', firstName: 'Ann', lastName: 'Lee', email: 'a@x.com', phone: '555',
    dateAdded: '2026-12-13T10:00:00.000Z', lastActivity: 1765630800000
  });
  assert.strictEqual(lead.id, 'c1');
  assert.strictEqual(lead.name, 'Ann Lee');
  assert.strictEqual(lead.email, 'a@x.com');
  assert.ok(lead.dateAdded instanceof Date);
  assert.ok(lead.lastContact instanceof Date);
  assert.strictEqual(lead.lastContact.getTime(), 1765630800000);
});

test('mapContact prefers contactName; missing lastActivity -> null', () => {
  const lead = Zeepo.mapContact({ id: 'c2', contactName: 'Bo Ray', firstName: 'x',
    dateAdded: '2026-12-13T10:00:00.000Z' });
  assert.strictEqual(lead.name, 'Bo Ray');
  assert.strictEqual(lead.lastContact, null);
});

test('mapContact accepts ISO lastActivity', () => {
  const lead = Zeepo.mapContact({ id: 'c3', firstName: 'Cy', dateAdded: '2026-12-13T10:00:00Z',
    lastActivity: '2026-12-13T12:00:00Z' });
  assert.strictEqual(lead.name, 'Cy');
  assert.strictEqual(lead.lastContact.toISOString(), '2026-12-13T12:00:00.000Z');
});

test('mapTask builds a Task with Date', () => {
  const t = Zeepo.mapTask({ title: 'Call', dueDate: '2026-12-14T15:00:00Z', completed: false }, 'Ann Lee');
  assert.strictEqual(t.title, 'Call');
  assert.strictEqual(t.contactName, 'Ann Lee');
  assert.ok(t.dueDate instanceof Date);
});

test('fetchLeads throws clearly when token missing', () => {
  installStubs({ props: {} });
  assert.throws(() => Zeepo.fetchLeads(), /ZEEPO_TOKEN/);
  removeStubs();
  installStubs({ props: { ZEEPO_TOKEN: 't' } });
  assert.throws(() => Zeepo.fetchLeads(), /ZEEPO_LOCATION_ID/);
  removeStubs();
});

test('fetchLeads maps, skips completed tasks, uses cache', () => {
  const calls = [];
  const recent = new Date(Date.now() - 3600000).toISOString();
  installStubs({ props: { ZEEPO_TOKEN: 't', ZEEPO_LOCATION_ID: 'L' }, fetch: (url, o) => {
    calls.push({ url, o });
    const body = url.indexOf('/tasks') !== -1
      ? { tasks: [{ title: 'A', dueDate: '2026-12-14T15:00:00Z', completed: false },
                  { title: 'B', dueDate: '2026-12-14T15:00:00Z', completed: true }] }
      : { contacts: [{ id: 'c1', firstName: 'Ann', lastName: 'Lee', dateAdded: recent }] };
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify(body) };
  } });
  const r = Zeepo.fetchLeads();
  assert.strictEqual(r.leads.length, 1);
  assert.strictEqual(r.tasks.length, 1);
  assert.strictEqual(r.tasks[0].contactName, 'Ann Lee');
  assert.ok(calls[0].o.headers.Authorization === 'Bearer t');
  assert.strictEqual(calls[0].o.headers.Version, '2021-07-28');
  const n = calls.length;
  const r2 = Zeepo.fetchLeads(); // cached
  assert.strictEqual(calls.length, n);
  assert.ok(r2.leads[0].dateAdded instanceof Date);
  assert.ok(r2.tasks[0].dueDate instanceof Date);
  removeStubs();
});

test('fetchLeads: no sort params, per-location cache key, task failure tolerated', () => {
  const urls = [];
  const recent = new Date(Date.now() - 3600000).toISOString();
  const st = installStubs({ props: { ZEEPO_TOKEN: 't', ZEEPO_LOCATION_ID: 'L9' }, fetch: (url) => {
    urls.push(url);
    if (url.indexOf('/tasks') !== -1) return { getResponseCode: () => 500, getContentText: () => '' };
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify(
      { contacts: [{ id: 'c1', firstName: 'Ann', dateAdded: recent }] }) };
  } });
  const origErr = console.error; const logged = [];
  console.error = (...a) => logged.push(a);
  try {
    const r = Zeepo.fetchLeads();
    assert.ok(!/sortBy|sortOrder/.test(urls[0]));
    assert.strictEqual(r.leads.length, 1);
    assert.strictEqual(r.tasks.length, 0);
    assert.strictEqual(r.tasksFailed, true);
    assert.strictEqual(logged.length, 1);
    assert.ok(st.cache['zeepo_v1_L9']);
    assert.strictEqual(Zeepo.fetchLeads().tasksFailed, true); // revived from cache
  } finally { console.error = origErr; removeStubs(); }
});
