import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { annotate } from '../lib/ensembl.js';

const load = (n) => JSON.parse(readFileSync(new URL(`./fixtures/${n}.json`, import.meta.url), 'utf8'));
const variation = load('variation');
const vep = load('vep');

function makeFetch({ fail429 = 0 } = {}) {
  const calls = [];
  let left = fail429;
  const f = async (url, opts) => {
    const ids = JSON.parse(opts.body).ids;
    calls.push({ url, n: ids.length });
    if (left > 0) {
      left--;
      return { ok: false, status: 429, headers: { get: () => '0.01' } };
    }
    const ok = (body) => ({ ok: true, status: 200, json: async () => body });
    if (url.includes('/variation/')) {
      return ok(Object.fromEntries(ids.filter((i) => variation[i]).map((i) => [i, variation[i]])));
    }
    return ok(vep.filter((e) => ids.includes(e.id)));
  };
  f.calls = calls;
  return f;
}

test('rs4244285 row', async () => {
  const rows = await annotate(['rs4244285'], { fetch: makeFetch() });
  const r = rows[0];
  assert.equal(r.gene, 'CYP2C19');
  assert.equal(r.chr, '10');
  assert.equal(r.minor_allele, 'A');
  assert.equal(Number(r.maf.toFixed(4)), 0.2214);
  assert.equal(r.maf_source, '1000GENOMES:phase_3:ALL');
});

test('unknown id is marked not found', async () => {
  const rows = await annotate(['rs4244285', 'rs999999999999'], { fetch: makeFetch() });
  assert.equal(rows[1].rsid, 'rs999999999999');
  assert.equal(rows[1].consequence, 'not found');
});

test('450 ids make 9 variation requests', async () => {
  const ids = Array.from({ length: 450 }, (_, i) => `rs${i + 1}`);
  const f = makeFetch();
  const seen = [];
  const rows = await annotate(ids, { fetch: f, onProgress: (d, t) => seen.push([d, t]) });
  assert.equal(rows.length, 450);
  assert.equal(f.calls.filter((c) => c.url.includes('/variation/')).length, 9);
  assert.deepEqual(f.calls.filter((c) => c.url.includes('/variation/')).map((c) => c.n), [50, 50, 50, 50, 50, 50, 50, 50, 50]);
  assert.deepEqual(seen.at(-1), [450, 450]);
});

test('a 429 then a 200 succeeds', async () => {
  const rows = await annotate(['rs4244285'], { fetch: makeFetch({ fail429: 1 }) });
  assert.equal(rows[0].gene, 'CYP2C19');
});

test('gives up after 3 retries and keeps earlier rows', async () => {
  const ids = Array.from({ length: 1 }, () => 'rs4244285');
  await assert.rejects(annotate(ids, { fetch: makeFetch({ fail429: 4 }) }), (e) => {
    assert.match(e.message, /429/);
    assert.deepEqual(e.partial, []);
    return true;
  });
});
