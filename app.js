import { parseRsids } from './lib/input.js';
import { annotate, annotatePhenotypes, COLUMNS } from './lib/ensembl.js';

const $ = (id) => document.getElementById(id);
export const MAX_IDS = 1000;
const state = { phenoDone: true, ids: [], rows: [], sortCol: null, sortDir: 1, filters: {}, search: '' };

export function mafClass(maf) {
  if (maf === '' || maf == null || Number.isNaN(Number(maf))) return '';
  const m = Number(maf);
  return m < 0.05 ? 'maf-rare' : m <= 0.2 ? 'maf-low' : 'maf-common';
}

function setStatus(text, isError = false) {
  const s = $('status');
  s.textContent = text;
  s.className = isError ? 'error' : '';
}

function visibleRows() {
  const q = state.search.trim().toLowerCase();
  let rows = state.rows.filter((r) => {
    for (const [col, val] of Object.entries(state.filters)) {
      if (val && !String(r[col]).toLowerCase().includes(val.toLowerCase())) return false;
    }
    if (q && !COLUMNS.some((c) => String(r[c]).toLowerCase().includes(q))) return false;
    return true;
  });
  const col = state.sortCol;
  if (col) {
    const num = (v) => (v === '' ? NaN : Number(v));
    rows = [...rows].sort((a, b) => {
      const x = a[col], y = b[col];
      if (x === '' && y !== '') return 1;
      if (y === '' && x !== '') return -1;
      const nx = num(x), ny = num(y);
      const c = !Number.isNaN(nx) && !Number.isNaN(ny)
        ? nx - ny
        : String(x).localeCompare(String(y), undefined, { numeric: true });
      return c * state.sortDir;
    });
  }
  return rows;
}

function buildHeader() {
  const head = $('results').tHead;
  head.innerHTML = '';
  const names = document.createElement('tr');
  const filters = document.createElement('tr');
  filters.className = 'filters';
  for (const col of COLUMNS) {
    const th = document.createElement('th');
    th.className = 'sortable';
    th.textContent = col;
    th.dataset.col = col;
    th.addEventListener('click', () => {
      if (state.sortCol === col) state.sortDir = -state.sortDir;
      else { state.sortCol = col; state.sortDir = 1; }
      renderBody();
    });
    names.appendChild(th);
    const fth = document.createElement('th');
    const input = document.createElement('input');
    input.type = 'text';
    input.dataset.col = col;
    input.setAttribute('aria-label', `Filter ${col}`);
    input.addEventListener('input', () => { state.filters[col] = input.value; renderBody(); });
    fth.appendChild(input);
    filters.appendChild(fth);
  }
  head.append(names, filters);
}

function renderBody() {
  for (const th of $('results').tHead.querySelectorAll('th.sortable')) {
    th.setAttribute('aria-sort', th.dataset.col === state.sortCol
      ? (state.sortDir === 1 ? 'ascending' : 'descending') : 'none');
  }
  const body = $('results').tBodies[0];
  body.innerHTML = '';
  const frag = document.createDocumentFragment();
  for (const r of visibleRows()) {
    const tr = document.createElement('tr');
    for (const col of COLUMNS) {
      const td = document.createElement('td');
      td.dataset.col = col;
      const v = r[col];
      if (col === 'maf' && v !== '') {
        td.textContent = Number(v).toFixed(4);
        td.className = mafClass(v);
      } else {
        td.textContent = v;
        if (col === 'phenotypes') td.className = 'pheno';
      }
      tr.appendChild(td);
    }
    frag.appendChild(tr);
  }
  body.appendChild(frag);
  $('export').disabled = state.rows.length === 0;
}

function csvCell(v) {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function exportCsv() {
  const lines = [COLUMNS.join(',')];
  for (const r of visibleRows()) lines.push(COLUMNS.map((c) => csvCell(r[c])).join(','));
  const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  const partial = state.phenoDone ? '' : '_partial';
  a.download = `snp_annotation_${new Date().toISOString().slice(0, 10)}${partial}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function onFile() {
  const f = $('file').files[0];
  if (!f) return;
  const { ids, invalid } = parseRsids(await f.text());
  // Each 50 rsIDs is one Ensembl request (two passes), so a whole raw DNA file would take hours.
  state.ids = ids.slice(0, MAX_IDS);
  $('annotate').disabled = ids.length === 0;
  const skipped = invalid.length ? `, ${invalid.length} skipped as invalid` : '';
  setStatus(ids.length > MAX_IDS
    ? `${ids.length.toLocaleString()} rsIDs read${skipped}. That is more than ${MAX_IDS.toLocaleString()}, the most this page annotates at once, so only the first ${MAX_IDS.toLocaleString()} will be sent. This page is for SNP lists, not whole raw DNA files.`
    : `${ids.length} rsIDs read${skipped}.`, ids.length > MAX_IDS);
}

async function onAnnotate() {
  $('annotate').disabled = true;
  state.rows = [];
  state.phenoDone = false;
  renderBody();
  const total = state.ids.length;
  setStatus(`annotated 0 of ${total}`);
  try {
    state.rows = await annotate(state.ids, {
      onProgress: (done, all, rows) => { state.rows = rows; setStatus(`annotated ${done} of ${all}`); renderBody(); },
    });
  } catch (err) {
    state.rows = err.partial || [];
    setStatus(`${err.message}. Kept ${state.rows.length} annotated rows.`, true);
    renderBody();
    $('annotate').disabled = false;
    return;
  }
  renderBody();
  const found = state.rows.filter((r) => r.consequence !== 'not found').map((r) => r.rsid);
  const byId = new Map(state.rows.map((r) => [r.rsid, r]));
  setStatus(`annotated ${total} of ${total}, phenotypes 0 of ${found.length}`);
  try {
    await annotatePhenotypes(found, {
      onBatch: (part) => { for (const [id, text] of part) byId.get(id).phenotypes = text; renderBody(); },
      onProgress: (done, all) => setStatus(`annotated ${total} of ${total}, phenotypes ${done} of ${all}`),
    });
    state.phenoDone = true;
    setStatus(`done: ${total} rsIDs annotated, phenotypes ${found.length} of ${found.length}`);
  } catch (err) {
    setStatus(`${err.message}. Phenotypes are incomplete; export is marked partial.`, true);
  }
  renderBody();
  $('annotate').disabled = false;
}

buildHeader();
renderBody();
$('file').addEventListener('change', onFile);
$('annotate').addEventListener('click', onAnnotate);
$('export').addEventListener('click', exportCsv);
$('search').addEventListener('input', (e) => { state.search = e.target.value; renderBody(); });
