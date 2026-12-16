const test = require('node:test');
const assert = require('node:assert');
const { installStubs, removeStubs } = require('./stubs.js');
const Zeepo = require('../src/Zeepo.js');

test('mapContact maps full contact', () => {
  const c = Zeepo.mapContact({
    id: 'c1', firstName: 'Ann', lastName: 'Lee', email: 'a@x.com', phone: '555',
    address1: '12 Main St', city: 'Mesa', state: 'AZ', postalCode: '85201',
    dateOfBirth: '1980-05-17T00:00:00.000Z', source: 'Facebook',
    dateAdded: '2026-12-13T10:00:00.000Z'
  });
  assert.strictEqual(c.id, 'c1');
  assert.strictEqual(c.name, 'Ann Lee');
  assert.strictEqual(c.address, '12 Main St, Mesa, AZ 85201');
  assert.strictEqual(c.dob, '1980-05-17');
  assert.strictEqual(c.leadSource, 'Facebook');
  assert.ok(c.dateAdded instanceof Date);
  assert.strictEqual(c.lastContact, undefined);
});

test('mapContact handles blanks, plain dob, contactName', () => {
  const c = Zeepo.mapContact({ id: 'c2', contactName: 'Bo Ray', firstName: 'x',
    city: 'Mesa', state: 'AZ', dateOfBirth: '1975-01-02' });
  assert.strictEqual(c.name, 'Bo Ray');
  assert.strictEqual(c.address, 'Mesa, AZ');
  assert.strictEqual(c.dob, '1975-01-02');
  assert.strictEqual(c.leadSource, '');
  assert.strictEqual(c.dateAdded, null);
  const d = Zeepo.mapContact({ id: 'c3' });
  assert.strictEqual(d.address, '');
  assert.strictEqual(d.dob, '');
});

test('fetchContacts throws clearly when token missing', () => {
  installStubs({ props: {} });
  assert.throws(() => Zeepo.fetchContacts(), /ZEEPO_TOKEN/);
  removeStubs();
  installStubs({ props: { ZEEPO_TOKEN: 't' } });
  assert.throws(() => Zeepo.fetchContacts(), /ZEEPO_LOCATION_ID/);
  removeStubs();
});

function mk(n, from, day) {
  const a = [];
  for (let i = 0; i < n; i++) a.push({ id: 'c' + (from + i), firstName: 'N' + (from + i),
    dateAdded: new Date(Date.UTC(2026, 0, day || 1, 0, 0, from + i)).toISOString() });
  return a;
}
const ok = (body) => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify(body) });

test('pages through all contacts, GET only, no tasks, newest first', () => {
  const calls = [];
  installStubs({ props: { ZEEPO_TOKEN: 't', ZEEPO_LOCATION_ID: 'L' }, fetch: (url, o) => {
    calls.push({ url, o });
    if (url.indexOf('startAfterId=x') === -1) return ok({ contacts: mk(100, 0), meta: { startAfterId: 'x', startAfter: 123 } });
    return ok({ contacts: mk(37, 100), meta: { startAfterId: 'y', startAfter: 456 } });
  } });
  const r = Zeepo.fetchContacts();
  assert.strictEqual(r.contacts.length, 137);
  assert.strictEqual(calls.length, 2);
  assert.ok(calls[1].url.indexOf('startAfterId=x&startAfter=123') !== -1);
  assert.ok(calls[0].url.indexOf('limit=100') !== -1);
  assert.ok(calls.every(c => c.o.method === 'get' && c.url.indexOf('/tasks') === -1));
  assert.strictEqual(calls[0].o.headers.Authorization, 'Bearer t');
  assert.strictEqual(r.contacts[0].id, 'c136'); // newest first
  removeStubs();
});

test('stops at 50 pages max', () => {
  let n = 0;
  installStubs({ props: { ZEEPO_TOKEN: 't', ZEEPO_LOCATION_ID: 'L' }, fetch: () => {
    n++; return ok({ contacts: mk(100, n * 100), meta: { startAfterId: 'x' + n, startAfter: n } });
  } });
  const r = Zeepo.fetchContacts();
  assert.strictEqual(n, 50);
  assert.strictEqual(r.contacts.length, 5000);
  assert.strictEqual(r.truncated, true);
  assert.strictEqual(Zeepo.fetchContacts().truncated, true); // survives cache round-trip
  assert.strictEqual(n, 50);
  removeStubs();
});

test('stops when no meta.startAfterId', () => {
  let n = 0;
  installStubs({ props: { ZEEPO_TOKEN: 't', ZEEPO_LOCATION_ID: 'L' }, fetch: () => {
    n++; return ok({ contacts: mk(100, 0), meta: {} });
  } });
  Zeepo.fetchContacts();
  assert.strictEqual(n, 1);
  removeStubs();
});

test('large result is chunked across cache keys and revived', () => {
  let n = 0;
  const st = installStubs({ props: { ZEEPO_TOKEN: 't', ZEEPO_LOCATION_ID: 'L9' }, fetch: () => {
    n++;
    const page = mk(100, (n - 1) * 100);
    page.forEach(c => { c.address1 = 'x'.repeat(400); });
    return ok(n < 6 ? { contacts: page, meta: { startAfterId: 'x' + n, startAfter: n } } : { contacts: page.slice(0, 5) });
  } });
  const r = Zeepo.fetchContacts();
  assert.strictEqual(r.contacts.length, 505);
  const count = Number(st.cache['zeepo_v2_L9_n']);
  assert.ok(count >= 2);
  for (let i = 0; i < count; i++) {
    assert.ok(st.cache['zeepo_v2_L9_' + i]);
    assert.ok(st.cache['zeepo_v2_L9_' + i].length <= 25000);
  }
  const calls = n;
  const r2 = Zeepo.fetchContacts();
  assert.strictEqual(n, calls);
  assert.strictEqual(r2.contacts.length, 505);
  assert.ok(r2.contacts[0].dateAdded instanceof Date);
  removeStubs();
});

test('missing chunk in cache falls back to refetch', () => {
  let n = 0;
  const st = installStubs({ props: { ZEEPO_TOKEN: 't', ZEEPO_LOCATION_ID: 'L' }, fetch: () => { n++; return ok({ contacts: mk(3, 0) }); } });
  Zeepo.fetchContacts();
  delete st.cache['zeepo_v2_L_0'];
  Zeepo.fetchContacts();
  assert.strictEqual(n, 2);
  removeStubs();
});

test('non-ASCII names round-trip through chunked cache; no startAfter=undefined', () => {
  const urls = [];
  const st = installStubs({ props: { ZEEPO_TOKEN: 't', ZEEPO_LOCATION_ID: 'L' }, fetch: (url) => {
    urls.push(url);
    if (urls.length === 1) {
      const page = mk(100, 0);
      page.forEach(c => { c.firstName = 'José Muñoz ' + c.id; c.address1 = '\u00e9'.repeat(300); });
      return ok({ contacts: page, meta: { startAfterId: 'x' } });
    }
    return ok({ contacts: [] });
  } });
  const origErr = console.error; const logged = [];
  console.error = (...a) => logged.push(a);
  try {
    const r = Zeepo.fetchContacts();
    assert.ok(urls[1].indexOf('startAfter=') === -1 || urls[1].indexOf('startAfterId=x') !== -1);
    assert.ok(!/undefined/.test(urls[1]));
    assert.ok(Number(st.cache['zeepo_v2_L_n']) >= 2);
    const r2 = Zeepo.fetchContacts();
    assert.strictEqual(urls.length, 2);
    assert.strictEqual(r2.contacts.length, 100);
    assert.ok(r2.contacts.some(c => c.name.indexOf('José Muñoz') === 0));
    assert.strictEqual(logged.length, 0);
  } finally { console.error = origErr; removeStubs(); }
});

test('cache write failure is logged, result still returned', () => {
  installStubs({ props: { ZEEPO_TOKEN: 't', ZEEPO_LOCATION_ID: 'L' }, fetch: () => ok({ contacts: mk(2, 0) }) });
  global.CacheService = { getScriptCache: () => ({ get: () => null, getAll: () => ({}),
    putAll: () => { throw new Error('too big'); } }) };
  const origErr = console.error; const logged = [];
  console.error = (...a) => logged.push(a);
  try {
    assert.strictEqual(Zeepo.fetchContacts().contacts.length, 2);
    assert.strictEqual(logged.length, 1);
    assert.strictEqual(logged[0][0], 'Zeepo cache write failed');
  } finally { console.error = origErr; removeStubs(); }
});

test('truncated: meta.total larger than fetched; false for complete results (also from cache)', () => {
  installStubs({ props: { ZEEPO_TOKEN: 't', ZEEPO_LOCATION_ID: 'L' }, fetch: () => ok({ contacts: mk(10, 0), meta: { total: 25 } }) });
  assert.strictEqual(Zeepo.fetchContacts().truncated, true);
  removeStubs();
  installStubs({ props: { ZEEPO_TOKEN: 't', ZEEPO_LOCATION_ID: 'L' }, fetch: () => ok({ contacts: mk(10, 0), meta: { total: 10 } }) });
  assert.strictEqual(Zeepo.fetchContacts().truncated, false);
  assert.strictEqual(Zeepo.fetchContacts().truncated, false);
  removeStubs();
});
