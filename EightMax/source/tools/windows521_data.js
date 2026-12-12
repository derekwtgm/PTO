'use strict';
// EightMax 5.21: writes the reference files of the Windows section "fixes 5.21" (validate_windows521.ps1):
//   validation/5.21/windows/import/<fixture>.spec.json   the exact text EightMax.exe is given at /api/mw/init (fix 1)
//   validation/5.21/windows/hu521.json                   the four heads-up presets of plan.json (no rake): the body of
//                                                         /api/build, and the JavaScript core's double evaluation at
//                                                         every checkpoint (pct and the interval [-BR1, BR0]) (fix 4)
// import521.json (the identifiers) is written by tools/import521_record.js with the Linux host.
//   node tools/windows521_data.js <release root>
// The JavaScript core is deterministic (double arithmetic): its rows here are those of tools/hu521.js, core "js".
const fs = require('fs'), path = require('path');
process.env.EXTRA_LIBS = 'lib_wasm.js,lib_postflop.js';
const EM = require('./loadlib');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..', '..')), out = path.join(root, 'validation/5.21/windows');
fs.mkdirSync(path.join(out, 'import'), { recursive: true });
const fx = id => JSON.parse(fs.readFileSync(path.join(root, 'source/studies', id + '.emfix.json'), 'utf8').replace(/^﻿/, ''));
for (const id of ['pko6-bb-call-small', 'fgs4-bubble-bb-call-small', 'satfield-bb-call-small', 'icm6-bb-call-small'])
  fs.writeFileSync(path.join(out, 'import', id + '.spec.json'), JSON.stringify({ ...fx(id).variants[0].nativeSpec, tableLimitMiB: 256 }));
// the presets of tools/hu521.js (its own functions, taken from its text so that they cannot differ)
const src = fs.readFileSync(path.join(__dirname, 'hu521.js'), 'utf8');
const P0 = 6, PRESETS = ['Ks7d2c', 'Qh8s4d', 'Jc9c3h', 'Td6s5s'], R = '23456789TJQKA', S = 'cdhs', card = (t) => 4 * R.indexOf(t[0]) + S.indexOf(t[1]);
const range = new Function('return ' + src.match(/function range\(seed, board\) \{[\s\S]*?\n\}/)[0])();
const FAST = eval('(' + src.match(/const FAST = (\{[^\n]*\});/)[1] + ')');
const presetCfg = new Function('card', 'PRESETS', 'P0', 'range', 'FAST', 'return ' + src.match(/function presetCfg\(name\) \{[\s\S]*?\n\}/)[0])(card, PRESETS, P0, range, FAST);
const CPS = [1, 5, 10, 30, 100, 300, 1000], spots = [];
for (const name of PRESETS) {
  const cfg = presetCfg(name), g = EM.PostflopGame(EM.postflopEngineCfg({ ...cfg, engine: 'js' })), js = [];
  for (const cp of CPS) { g.iterate(cp - g.iterations); const d = g.check64(); js.push({ it: cp, pct: d.pct, interval: d.interval }); }
  spots.push({ name, build: JSON.stringify({ ...cfg, gpu: 0, compress: 0 }), js });
  console.error(name + ': ' + js.map(r => r.it + ':' + r.pct.toFixed(5)).join(' '));
}
fs.writeFileSync(path.join(out, 'hu521.json'), JSON.stringify({ tool: 'windows521_data.js', what: 'the JavaScript core (double arithmetic) on the four presets of validation/5.21/plan.json fix 4, no rake: pct and the interval [-BR1, BR0] of its double evaluation (check64) after each checkpoint', P0, checkpoints: CPS, spots }, null, 1) + '\n');
