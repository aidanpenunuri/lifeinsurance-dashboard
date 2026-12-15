const test = require('node:test');
const assert = require('node:assert');
const { installStubs, removeStubs } = require('./stubs.js');
const Sheet = require('../src/Sheet.js');

test('setupSheet: creates tabs, drops Sheet1, sets time zone, logs tz and URL', () => {
  const st = installStubs();
  try {
    Sheet.setupSheet();
    assert.deepStrictEqual(Object.keys(st.sheets).sort(), ['Policies', 'Recruits', 'Settings']);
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
