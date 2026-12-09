// Records raw Ensembl REST responses for the test fixtures.
// Usage: node web/scripts/record_fixtures.mjs
// Behind an HTTP proxy (cloud sessions), run with NODE_USE_ENV_PROXY=1.
import { writeFileSync } from 'node:fs';

const IDS = ['rs4244285', 'rs429358', 'rs7412', 'rs1801133', 'rs9923231', 'rs999999999999'];
const BASE = 'https://rest.ensembl.org';
const out = new URL('../test/fixtures/', import.meta.url);

async function post(path, body) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(BASE + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 1000 * Number(res.headers.get('retry-after') || 2)));
      continue;
    }
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${await res.text()}`);
    return res.json();
  }
  throw new Error(`${path}: rate limited`);
}

const variation = await post('/variation/homo_sapiens?phenotypes=1&pops=1', { ids: IDS });
const vep = await post('/vep/human/id', { ids: IDS });
writeFileSync(new URL('variation.json', out), JSON.stringify(variation, null, 1));
writeFileSync(new URL('vep.json', out), JSON.stringify(vep, null, 1));
console.log('variation keys:', Object.keys(variation).join(', '));
console.log('vep entries:', vep.length);
