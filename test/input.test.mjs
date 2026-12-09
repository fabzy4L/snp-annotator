import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseRsids } from '../lib/input.js';

test('RSID200.csv: 200 rows, 3 repeated, so 197 unique ids and 0 invalid', () => {
  const text = readFileSync(new URL('../examples/RSID200.csv', import.meta.url), 'utf8');
  const { ids, invalid } = parseRsids(text);
  assert.equal(ids.length, 197);
  assert.equal(invalid.length, 0);
});

test('no header works', () => {
  assert.deepEqual(parseRsids('rs1\nrs2\n').ids, ['rs1', 'rs2']);
});

test('header skipped', () => {
  assert.deepEqual(parseRsids('refsnp_id\r\nRS5\r\n').ids, ['rs5']);
});

test('duplicates dropped, order kept', () => {
  assert.deepEqual(parseRsids('rs2\nrs1\nRS2\n rs1 \n').ids, ['rs2', 'rs1']);
});

test('invalid values collected, empty lines skipped', () => {
  const r = parseRsids('rs1\nabc\n\n   \nrs2,extra\n');
  assert.deepEqual(r.ids, ['rs1', 'rs2']);
  assert.deepEqual(r.invalid, ['abc']);
});
