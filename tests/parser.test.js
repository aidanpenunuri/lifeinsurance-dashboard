const test = require('node:test');
const assert = require('node:assert');
const { parsePolicyPost } = require('../src/Parser.js');

test('AP label with comma amount', () => {
  assert.strictEqual(parsePolicyPost('AP: $2,400 John Smith').ap, 2400);
});

test('monthly premium /mo is multiplied by 12', () => {
  assert.strictEqual(parsePolicyPost('Jane Doe $150/mo').ap, 1800);
});

test('monthly word is multiplied by 12', () => {
  assert.strictEqual(parsePolicyPost('$150 monthly').ap, 1800);
});

test('MP marker is multiplied by 12', () => {
  assert.strictEqual(parsePolicyPost('$150 MP').ap, 1800);
});

test('annual amount is not multiplied', () => {
  assert.strictEqual(parsePolicyPost('$1,800 annual').ap, 1800);
});

test('no amount returns null ap', () => {
  assert.deepStrictEqual(parsePolicyPost('great day team!'), { ap: null, client: null });
});

test('empty or non-string input returns nulls', () => {
  assert.deepStrictEqual(parsePolicyPost(''), { ap: null, client: null });
  assert.deepStrictEqual(parsePolicyPost(null), { ap: null, client: null });
});

test('AP label wins over other amounts', () => {
  assert.strictEqual(parsePolicyPost('Premium $100/mo\nAP: $2,400').ap, 2400);
});

test('decimal amounts', () => {
  assert.strictEqual(parsePolicyPost('$99.50/mo').ap, 1194);
});

test('first plain amount used otherwise', () => {
  assert.strictEqual(parsePolicyPost('Sold $3,000 today, bonus $500').ap, 3000);
});

test('client from Client: label', () => {
  assert.strictEqual(parsePolicyPost('Client: John Smith\nAP: $2,400').client, 'John Smith');
});

test('client from Name: label, inline segment', () => {
  assert.strictEqual(parsePolicyPost('Name: Jane Doe | AP: $1,200').client, 'Jane Doe');
});

test('client null when unlabelled', () => {
  assert.strictEqual(parsePolicyPost('AP: $2,400 John Smith').client, null);
});

test('digit-adjacent mp counts as monthly', () => {
  assert.strictEqual(parsePolicyPost('$150mp').ap, 1800);
  assert.strictEqual(parsePolicyPost('$150 mp').ap, 1800);
});
