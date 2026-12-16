#!/usr/bin/env node
'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.6 (package P review finding 7): compares two index.json files written by
 * tools/hu-cfg-export-0370m66.cjs (e.g. two runs of the same cells), cell by cell: the cfg SHA-256 (the cfg bytes), the verdict, every
 * check status and the --estimate-with memMB figures. Wall times and the timeouts derived from them are measurements and not compared.
 * Starts no process.
 *   node tools/hu-cfg-compare-0370m66.cjs --a INDEX.json --b INDEX.json [--label-a TEXT] [--label-b TEXT] [--out FILE.json]
 * Exit 0 when every cell of both is the same in those fields, 1 otherwise, 2 usage. */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const TOOL = 'tools/hu-cfg-compare-0370m66.cjs', FORMAT = 'eightmax-hu-cfg-compare';
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

/** The compared fields of one cell. */
function factsOf(c) {
  return { cfgSha256: c.cfgSha256 || null, verdict: c.verdict || null, checks: (c.checks || []).map((k) => k.id + ' ' + k.status),
    estimates: (c.estimates || []).map((e) => (e.label || '?') + ' ' + e.build + ' ' + e.memMB) };
}
/** compare(a, b) -> {cells: [{id, same, differs: [field]}], same: n, differ: n, onlyA: [], onlyB: [], allSame} */
function compare(a, b) {
  const A = new Map((a.cells || []).map((c) => [c.id, c])), B = new Map((b.cells || []).map((c) => [c.id, c]));
  const cells = [], onlyA = [...A.keys()].filter((k) => !B.has(k)), onlyB = [...B.keys()].filter((k) => !A.has(k));
  for (const [id, ca] of A) {
    if (!B.has(id)) continue;
    const fa = factsOf(ca), fb = factsOf(B.get(id)), differs = Object.keys(fa).filter((k) => JSON.stringify(fa[k]) !== JSON.stringify(fb[k]));
    cells.push({ id, cfgSha256: fa.cfgSha256, same: differs.length === 0, differs });
  }
  const same = cells.filter((c) => c.same).length;
  return { cells, same, differ: cells.length - same, onlyA, onlyB, allSame: same === cells.length && !onlyA.length && !onlyB.length && cells.length > 0 };
}

function main(argv) {
  const o = {};
  try {
    for (let i = 0; i < argv.length; i++) {
      const a = argv[i], v = argv[i + 1]; if (v === undefined) throw new Error(a + ' needs a value'); i++;
      if (a === '--a') o.a = v; else if (a === '--b') o.b = v; else if (a === '--label-a') o.la = v; else if (a === '--label-b') o.lb = v; else if (a === '--out') o.out = v; else throw new Error('unknown argument ' + a);
    }
    if (!o.a || !o.b) throw new Error('--a INDEX.json and --b INDEX.json are required');
  } catch (e) { process.stderr.write('usage: ' + e.message + '\n'); return 2; }
  const ta = fs.readFileSync(o.a), tb = fs.readFileSync(o.b), a = JSON.parse(ta), b = JSON.parse(tb);
  const side = (label, t, x) => ({ label: label || null, indexSha256: sha(t), created: x.created || null, engine: x.engine ? x.engine.build : null, cells: (x.cells || []).length });
  const r = Object.assign({ format: FORMAT, version: 1, tool: TOOL, compared: 'per cell: cfgSha256 (the cfg bytes), verdict, check statuses, --estimate-with memMB; NOT wall times or derived timeouts',
    a: side(o.la, ta, a), b: side(o.lb, tb, b) }, compare(a, b));
  const text = JSON.stringify(r, null, 1) + '\n';
  if (o.out) fs.writeFileSync(path.resolve(o.out), text);
  process.stdout.write('RESULT: ' + (r.allSame ? 'SAME' : 'DIFFERENT') + ' ' + r.same + ' of ' + r.cells.length + ' cells the same\n');
  return r.allSame ? 0 : 1;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = Object.freeze({ TOOL, FORMAT, factsOf, compare, main });
