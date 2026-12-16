const test = require('node:test');
const assert = require('node:assert');
const { monthProgress } = require('../src/Goals.js');

const now = new Date(2026, 11, 14);
const policies = [
  { date: new Date(2026, 11, 1), ap: 1000 },
  { date: new Date(2026, 11, 14), ap: 2000 },
  { date: new Date(2026, 10, 30), ap: 5000 },
];
const recruits = [
  { committedDate: new Date(2026, 11, 2), licensed: true },
  { committedDate: new Date(2026, 11, 5), licensed: false },
  { committedDate: new Date(2026, 11, 9), licensed: false },
  { committedDate: new Date(2026, 10, 20), licensed: true },
];
const settings = { apGoal: 30000, recruitGoal: 5 };

test('sums AP only for current month (Nov 30 excluded)', () => {
  assert.strictEqual(monthProgress(policies, recruits, settings, now).apWritten, 3000);
});
test('same month in a different year is excluded', () => {
  const p = [{ date: new Date(2025, 11, 14), ap: 999 }];
  assert.strictEqual(monthProgress(p, [], settings, now).apWritten, 0);
});
test('apPct is whole-number percent', () => {
  const r = monthProgress(policies, recruits, settings, now);
  assert.strictEqual(r.apPct, 10);
  assert.strictEqual(r.apGoal, 30000);
});
test('apGoal 0 or missing -> apPct null', () => {
  assert.strictEqual(monthProgress(policies, recruits, { apGoal: 0, recruitGoal: 5 }, now).apPct, null);
  assert.strictEqual(monthProgress(policies, recruits, {}, now).apPct, null);
  assert.strictEqual(monthProgress(policies, recruits, {}, now).recruitPct, null);
});
test('recruits: committed and licensed count only this month', () => {
  const r = monthProgress(policies, recruits, settings, now);
  assert.strictEqual(r.committed, 3);
  assert.strictEqual(r.licensed, 1);
  assert.strictEqual(r.recruitGoal, 5);
  assert.strictEqual(r.recruitPct, 60);
});
test('monthLabel is full month name', () => {
  assert.strictEqual(monthProgress([], [], settings, now).monthLabel, 'December');
});

test('pacePct: share of the month elapsed by end of today', () => {
  const { monthProgress } = require('../src/Goals.js');
  const pace = (now) => monthProgress([], [], { apGoal: 1, recruitGoal: 1 }, now).pacePct;
  assert.strictEqual(pace(new Date(2026, 11, 16, 9)), 52);  // 16/31
  assert.strictEqual(pace(new Date(2026, 11, 1, 0)), 3);    // 1/31
  assert.strictEqual(pace(new Date(2026, 11, 31, 23)), 100);
  assert.strictEqual(pace(new Date(2027, 1, 14)), 50);      // Feb, 28 days
});
