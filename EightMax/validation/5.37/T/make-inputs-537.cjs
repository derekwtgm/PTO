'use strict';
// EightMax 5.37 package T: writes validation/5.37/T/inputs/ (the fixed inputs that threads-537.cjs, checkpoint-537.cjs
// and the PC script pc-537.ps1 read, so that the Node tools and the PowerShell script measure the same work).
//   preflop8-shared.spec.json  source/tests/fixtures/es-preflop8.json (8 seats, 24.9 bb, preflop root) with
//                              actionStreams "shared" and batchDeals 1 (the shape the Workbench sends); the fixture itself
//                              (actionStreams "deal", batchDeals 16) is read from source/tests/fixtures directly
//   hu-flop-f32.cfg.json       heads-up flop tree "flop-f32" of validation/5.37/S3/hu-cfgs-537.cjs (Ks8d5h, 89.5 MB)
//   hu-m-a.cfg.json            heads-up flop tree "m-a" of the same file (about 417 MiB at the 5.36 estimate)
// usage: node make-inputs-537.cjs [--check]   (--check: exit 1 if a committed input differs from what this writes)
const fs = require('node:fs'), path = require('node:path');
const HERE = __dirname, SRC = path.resolve(HERE, '../../..'), OUT = path.join(HERE, 'inputs');
const { CFGS, BIG } = require('../S3/hu-cfgs-537.cjs');
const pre = JSON.parse(fs.readFileSync(path.join(SRC, 'source/tests/fixtures/es-preflop8.json'), 'utf8'));
pre.actionStreams = 'shared'; pre.batchDeals = 1;
const files = { 'preflop8-shared.spec.json': JSON.stringify(pre), 'hu-flop-f32.cfg.json': JSON.stringify(CFGS['flop-f32']), 'hu-m-a.cfg.json': JSON.stringify(BIG['m-a']) };
let bad = 0;
for (const [n, text] of Object.entries(files)) {
  const p = path.join(OUT, n);
  if (process.argv.includes('--check')) { const same = fs.existsSync(p) && fs.readFileSync(p, 'utf8') === text; if (!same) bad++; console.log((same ? 'same ' : 'DIFFERENT ') + n); }
  else { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(p, text); console.log('wrote ' + n + ' ' + text.length + ' bytes'); }
}
process.exit(bad ? 1 : 0);
