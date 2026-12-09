# SNP Annotator

A browser tool that annotates a list of rsIDs. Upload a CSV with rsIDs in the first column and it
returns a table with chromosome, position, alleles, minor allele and its frequency, gene,
consequence and phenotypes. The table sorts by clicking a header, filters per column, has a global
search, and exports the filtered rows to CSV.

![Screenshot](screenshot.png)

## Run it

It is plain HTML, CSS and ES modules, with no build step and no npm dependencies. ES modules need a
static server:

```
python3 -m http.server
```

Then open `http://localhost:8000/` and choose a file. `examples/RSID200.csv` has 200 rows (197
unique rsIDs).

## Tests

```
node --test
node scripts/smoke.mjs
```

`node --test` runs offline against recorded Ensembl responses (Node 22). `scripts/smoke.mjs` drives
the page with Playwright against the live Ensembl API, uploads the example file and replaces
`screenshot.png`. Behind an HTTP proxy, Node needs `NODE_USE_ENV_PROXY=1`.

## What leaves the browser

Only rsIDs, sent to the Ensembl REST API (`rest.ensembl.org`). The file and the results stay in the
browser.

## How it annotates

The page annotates up to 1,000 rsIDs per file. A longer file, such as a whole raw DNA export, is cut
to its first 1,000, and the page says so: at 50 per request that limit is already 20 requests per
pass. The page is meant for SNP lists, not whole genomes.

Rsids go to Ensembl 50 at a time, one request at a time, in two passes. The first pass fills the
table: position, alleles, minor allele, MAF, consequence, and the gene from VEP. The second pass
adds phenotypes, because that response is large. It lists entries from ClinVar, OMIM and Orphanet
as `trait (source)`, then `+N other` for the distinct entries from other sources, mostly GWAS catalog
associations. The progress line names the pass. If you export before the second pass finishes, the
file name ends in `_partial`. On HTTP 429 the app waits for `Retry-After` (2 seconds if absent) and
retries up to 3 times.

## Where MAF comes from

The minor allele is the allele with the second-highest frequency in `1000GENOMES:phase_3:ALL`. If
that population has no data for the variant, `gnomADg:ALL` is used, and otherwise the cells stay
blank. The `maf_source` column says which one was used. Ensembl's top-level `MAF` field now comes
back empty, so the older R version of this tool probably shows blank MAF values today.

## Original

This started as an R Shiny app that used biomaRt. It is in the `DATA_ANALYTICS` repository under
`bioinformatics/snp_annotator/`.

## Licence

MIT, see `LICENSE`.
