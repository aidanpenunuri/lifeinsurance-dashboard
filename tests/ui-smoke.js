// UI smoke check (run with `npm run smoke`; not part of `npm test`).
// Needs Playwright (preinstalled here; elsewhere `npm i -D playwright`).
const { chromium } = require('playwright');
const path = require('path');
const assert = require('assert');

const data = {
  progress: { apWritten: 3000, apGoal: 30000, apPct: 10, committed: 4, licensed: 2, recruitGoal: 6, recruitPct: 67, pacePct: 52, monthLabel: 'December' },
  events: [{ time: '10:00', title: 'John Smith — needs analysis' }, { time: '1:30', title: 'Maria Lopez — app review' }],
  priorities: [1, 2, 3, 4, 5].map(i => ({ text: 'Priority item ' + i + ' — call back lead', kind: 'lead' })),
  recruits: [{ row: 2, name: 'Alex Kim', licensed: true }, { row: 3, name: 'Sam Ortiz', licensed: false }],
  warnings: ['Leads unavailable']
};

const STATUSES = ['New', 'Appointment Scheduled', 'Follow up', 'Sold', 'Old', 'Blocked'];
const contacts = [];
for (let i = 0; i < 150; i++) {
  contacts.push({ id: 'z' + i, origin: 'zeepo', name: 'Contact ' + i, phone: '(480) 555-' + String(1000 + i), email: i === 1 ? 'c1@example.com' : '', address: i === 1 ? '12 Main St, Mesa AZ' : '', dob: '', leadSource: 'Facebook', dateAdded: '2026-12-03', addedLabel: 'Dec 3', status: i % 10 === 0 ? 'Sold' : i === 2 ? 'Follow up' : 'New', notes: '', followUp: i === 2 ? '2026-12-18' : '', followUpLabel: i === 2 ? 'Dec 18' : '' });
}
contacts[7].name = 'Jane Doe'; contacts[7].phone = '(602) 555-0142';
const soldCount = contacts.filter(c => c.status === 'Sold').length;
data.contactsData = { contacts, statuses: STATUSES, warnings: ['Leads unavailable'] };

const stub = (d) => `
  window.__calls = [];
  window.google = { script: { get run() {
    var s = {}, ok, fail;
    var h = { withSuccessHandler: function (f) { ok = f; return h; }, withFailureHandler: function (f) { fail = f; return h; } };
    var data = ${JSON.stringify(d)};
    ['getContacts','saveContact','addContact','getDashboardData','previewPolicy','savePolicy','saveRecruit','saveGoals','setRecruitLicensed'].forEach(function (n) {
      h[n] = function () {
        var args = [].slice.call(arguments); window.__calls.push([n].concat(args));
        var res = n === 'getDashboardData' ? data : n === 'getContacts' ? data.contactsData :
          n === 'saveContact' ? Object.assign({}, data.contactsData.contacts.filter(function (c) { return c.id === args[0].id; })[0], args[0], { followUpLabel: args[0].followUp ? 'Dec 20' : '' }) :
          n === 'addContact' ? Object.assign({ id: 'm-1', origin: 'manual', address: '', dob: '', leadSource: '', dateAdded: '2026-12-16', addedLabel: 'Dec 16', status: 'New', followUp: '', followUpLabel: '' }, args[0]) : n === 'previewPolicy' ? { ap: 1800, client: 'Jane Doe' } : null;
        setTimeout(function () { ok && ok(res); }, 0);
      };
    });
    return h;
  } } };`;

(async () => {
  const browser = await chromium.launch();
  const file = 'file://' + path.resolve(__dirname, '../src/Index.html');
  const shots = path.resolve(__dirname, '../screenshots');
  try {
    for (const [w, h, name] of [[390, 844, 'mobile'], [1280, 900, 'desktop']]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      page.on('pageerror', e => { throw e; }); await page.addInitScript(stub(data));
      await page.goto(file);
      await page.waitForSelector('#events li');
      assert.strictEqual(await page.textContent('#apWritten'), '$3,000');
      assert.strictEqual(await page.textContent('#apGoal'), '$30,000');
      assert.strictEqual(await page.textContent('#apPct'), '10% · behind pace');
      assert.ok(await page.$eval('#apPct', e => e.classList.contains('behind')));
      assert.strictEqual(await page.getAttribute('#apPace', 'visibility'), 'visible');
      assert.ok(await page.textContent('.gauge .label') === 'AP Written');
      assert.strictEqual(await page.getAttribute('#apArc', 'stroke-dasharray'), '10 100');
      assert.strictEqual(await page.textContent('#recruitPct'), '67% · on pace');
      assert.strictEqual(await page.getAttribute('#recruitArc', 'stroke-dasharray'), '67 100');
      assert.strictEqual(await page.locator('#events li').count(), 2);
      assert.strictEqual(await page.locator('#priorities li').count(), 5);
      assert.ok((await page.textContent('#licensed')).includes('2 licensed'));
      assert.ok(await page.isVisible('#warnings'));
      assert.strictEqual(await page.locator('#recruitItems input:checked').count(), 1);

      if (name === 'mobile') {
        await page.click('#btnPolicy');
        assert.ok(await page.isDisabled('#policySave'));
        await page.fill('#raw', 'Jane Doe $150/mo');
        await page.click('#btnRead');
        await page.waitForFunction(() => document.getElementById('ap').value === '1800');
        assert.strictEqual(await page.inputValue('#client'), 'Jane Doe');
        assert.ok(await page.isEnabled('#policySave'));
        await page.fill('#ap', '0');
        assert.ok(await page.isDisabled('#policySave'));
        await page.fill('#ap', '1800');
        await page.screenshot({ path: path.join(shots, 'mobile-form.png') });
        await page.click('#policySave');
        await page.waitForFunction(() => !document.getElementById('policyForm').classList.contains('open'));
        const call = await page.evaluate(() => window.__calls.filter(c => c[0] === 'savePolicy')[0]);
        assert.strictEqual(typeof call[1].ap, 'number');
        assert.strictEqual(call[1].ap, 1800);

        // goals editor: prefilled from current goals, saves numbers
        await page.click('#btnGoals');
        assert.strictEqual(await page.inputValue('#goalAp'), '30000');
        assert.strictEqual(await page.inputValue('#goalRecruits'), '6');
        await page.fill('#goalAp', '40000');
        await page.screenshot({ path: path.join(shots, 'mobile-goals.png') });
        await page.click('#goalsSave');
        await page.waitForFunction(() => !document.getElementById('goalsForm').classList.contains('open'));
        const g = await page.evaluate(() => window.__calls.filter(c => c[0] === 'saveGoals')[0]);
        assert.deepStrictEqual(g[1], { apGoal: 40000, recruitGoal: 6 });

        // contacts tab
        assert.ok(await page.isVisible('#viewToday'));
        await page.click('#tabContacts');
        assert.ok(!(await page.isVisible('#viewToday')));
        await page.waitForSelector('#cList .crow');
        assert.strictEqual(await page.locator('#cList .crow').count(), 100);
        assert.ok(await page.isVisible('#cMore'));
        await page.click('#cMore');
        assert.strictEqual(await page.locator('#cList .crow').count(), 150);
        assert.ok(!(await page.isVisible('#cMore')));
        assert.ok((await page.textContent('#cChips')).includes('Sold ' + soldCount));
        await page.fill('#cSearch', '602555');
        assert.strictEqual(await page.locator('#cList .crow').count(), 1);
        assert.ok((await page.textContent('#cList .crow')).includes('(602) 555-0142'));
        await page.fill('#cSearch', 'jane');
        assert.strictEqual(await page.locator('#cList .crow').count(), 1);
        await page.fill('#cSearch', '');
        await page.click('#cChips .chip:has-text("Sold")');
        assert.strictEqual(await page.locator('#cList .crow').count(), soldCount);
        await page.click('#cChips .chip:has-text("All")');
        await page.screenshot({ path: path.join(shots, 'mobile-contacts.png') });

        // expand a row, set Follow up + date, save
        await page.click('#cList .crow[data-id="z1"] .line');
        assert.strictEqual(await page.locator('.cdet').count(), 1);
        assert.ok(await page.isDisabled('.cdet .primary'));
        assert.ok(!(await page.isVisible('.cdet input[type=date]')));
        assert.strictEqual(await page.getAttribute('.cdet a[href^="tel:"]', 'href'), 'tel:(480) 555-1001');
        await page.fill('.cdet textarea', 'called, no answer');
        await page.click('.cdet .sts button:has-text("Follow up")');
        assert.ok(await page.isVisible('.cdet input[type=date]'));
        await page.fill('.cdet input[type=date]', '2026-12-20');
        assert.ok(await page.isEnabled('.cdet .primary'));
        await page.screenshot({ path: path.join(shots, 'mobile-contact-open.png') });
        await page.click('.cdet .primary');
        await page.waitForSelector('.cdet .saved');
        const sc = await page.evaluate(() => window.__calls.filter(c => c[0] === 'saveContact')[0]);
        assert.deepStrictEqual(sc[1], { id: 'z1', status: 'Follow up', followUp: '2026-12-20', notes: 'called, no answer' });
        assert.ok((await page.textContent('#cList .crow[data-id="z1"] .pill')).includes('Follow up · Dec 20'));

        // add contact
        await page.click('#btnAddContact');
        assert.ok(await page.isDisabled('#addSave'));
        await page.fill('#aName', 'New Person');
        await page.fill('#aPhone', '555-1212');
        await page.click('#addSave');
        await page.waitForFunction(() => !document.getElementById('addForm').classList.contains('open'));
        const ac = await page.evaluate(() => window.__calls.filter(c => c[0] === 'addContact')[0]);
        assert.strictEqual(ac[1].name, 'New Person');
        assert.ok((await page.textContent('#cList .crow')).includes('New Person'));
        await page.click('#tabToday');
        assert.ok(await page.isVisible('#viewToday'));
      }
      await page.screenshot({ path: path.join(shots, name + '.png'), fullPage: true });
      await ctx.close();
    }

    // empty states + null pct
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const empty = { progress: { apWritten: 0, apGoal: 0, apPct: null, committed: 0, licensed: 0, recruitGoal: 0, recruitPct: null, monthLabel: 'December' },
      events: [], priorities: [], recruits: [], warnings: [] };
    await page.addInitScript(stub(empty));
    await page.goto(file);
    await page.waitForSelector('#events li');
    assert.strictEqual(await page.textContent('#events li'), 'No appointments today');
    assert.strictEqual(await page.textContent('#priorities li'), 'Nothing urgent — nice.');
    assert.strictEqual(await page.textContent('#apPct'), '—');
    assert.strictEqual(await page.getAttribute('#apPace', 'visibility'), 'hidden');
    assert.strictEqual(await page.evaluate(() => getComputedStyle(document.getElementById('apArc')).opacity), '0');
    assert.ok(!(await page.isVisible('#warnings')));
    await page.screenshot({ path: path.join(shots, 'mobile-empty.png'), fullPage: true });
    console.log('UI smoke OK');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
