# SNP Annotator

Browser tool that annotates rsIDs with the Ensembl REST API. Public repo, MIT, Fabian's.

- Plain HTML, CSS and ES modules. No build step, no npm dependencies, no framework.
- Tests: `node --test` (Node 22, offline, recorded fixtures). `node scripts/smoke.mjs` is the live check.
- Only rsIDs leave the browser. Test data is synthetic or public rsIDs.
- No AI attribution lines in commits.
- Fabian's writing rules apply to README and docs: plain prose, no banned words, no em dashes as rhythm. They are in `blkphx-context/global-rules.md`.
