export const COLUMNS = [
  'rsid', 'chr', 'position', 'alleles', 'minor_allele', 'maf',
  'maf_source', 'gene', 'consequence', 'phenotypes',
];

const BASE = 'https://rest.ensembl.org';
const BATCH = 200;
const MAX_RETRIES = 3;
const MAF_POPS = ['1000GENOMES:phase_3:ALL', 'gnomADg:ALL'];

const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));

async function post(path, ids, fetchFn) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetchFn(BASE + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ ids }),
    });
    if (res.status === 429 && attempt < MAX_RETRIES) {
      const wait = Number(res.headers && res.headers.get && res.headers.get('Retry-After'));
      await sleep(Number.isFinite(wait) && wait > 0 ? wait : 2);
      continue;
    }
    if (!res.ok) throw new Error(`Ensembl ${path.split('?')[0]}: HTTP ${res.status}`);
    return res.json();
  }
}

// Minor allele = allele with the second-highest frequency in the first
// population (1000 Genomes, then gnomAD genomes) that has data.
export function minorAllele(populations) {
  for (const pop of MAF_POPS) {
    const rows = (populations || [])
      .filter((p) => p.population === pop && typeof p.frequency === 'number')
      .sort((a, b) => b.frequency - a.frequency);
    if (rows.length >= 2) {
      return { minor_allele: rows[1].allele, maf: rows[1].frequency, maf_source: pop };
    }
  }
  return { minor_allele: '', maf: '', maf_source: '' };
}

function phenotypeText(list) {
  const seen = new Set();
  const out = [];
  for (const p of list || []) {
    if (!p.trait) continue;
    const entry = p.source ? `${p.trait} (${p.source})` : p.trait;
    if (!seen.has(entry)) { seen.add(entry); out.push(entry); }
  }
  return out.join('; ');
}

function geneText(vepEntry) {
  const genes = (vepEntry && vepEntry.transcript_consequences || [])
    .map((t) => t.gene_symbol).filter(Boolean);
  return [...new Set(genes)].join(';');
}

function buildRow(id, v, vepEntry) {
  if (!v) {
    return { rsid: id, chr: '', position: '', alleles: '', minor_allele: '', maf: '',
      maf_source: '', gene: '', consequence: 'not found', phenotypes: '' };
  }
  const m = (v.mappings || [])[0] || {};
  const minor = minorAllele(v.populations);
  return {
    rsid: id,
    chr: m.seq_region_name ?? '',
    position: m.start ?? '',
    alleles: m.allele_string ?? '',
    minor_allele: minor.minor_allele,
    maf: minor.maf,
    maf_source: minor.maf_source,
    gene: geneText(vepEntry),
    consequence: v.most_severe_consequence || (vepEntry && vepEntry.most_severe_consequence) || '',
    phenotypes: phenotypeText(v.phenotypes),
  };
}

// Annotates rsIDs, 200 per request, one request at a time. On a failure
// after retries the error carries the rows done so far in `partial`.
export async function annotate(ids, { fetch: fetchFn = globalThis.fetch, onProgress } = {}) {
  const rows = [];
  for (let i = 0; i < ids.length; i += BATCH) {
    const chunk = ids.slice(i, i + BATCH);
    try {
      const variation = await post('/variation/homo_sapiens?phenotypes=1&pops=1', chunk, fetchFn);
      const vep = await post('/vep/human/id', chunk, fetchFn);
      const vepById = new Map((Array.isArray(vep) ? vep : []).map((e) => [e.id, e]));
      for (const id of chunk) rows.push(buildRow(id, variation[id], vepById.get(id)));
    } catch (err) {
      err.partial = rows;
      throw err;
    }
    if (onProgress) onProgress(rows.length, ids.length);
  }
  return rows;
}
