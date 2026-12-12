// EightMax 5.19, rule B0: without the option model:'pf-5.19-v1' the preflop chart model is the model of 5.18.
//   node pf519_identity.js <web directory of the 5.18 source> [iterations]
// Runs the chart model of this source and of the 5.18 source side by side, each in its own process: the packed
// strategies and the exploitability after the same number of iterations for three configurations, and the
// exploitability of every packaged chart (8 and 6 seats). Prints one line per case and exits 1 on a difference.
'use strict';
const cp = require('child_process'), path = require('path');
if (process.argv[2] === '--child') {
  const web = process.argv[3], it = +process.argv[4];
  for (const l of ['lib_cards', 'lib_eval', 'lib_pots', 'lib_icm', 'lib_information', 'lib_checkpoint', 'lib_eqdata', 'lib_pushfold', 'lib_fgs', 'lib_deep', 'lib_deeplib', 'lib_deeplib6']) require(path.join(web, l + '.js'));
  const EM = globalThis.EM, crypto = require('crypto'), sha = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16), out = {};
  const cases = { 'eight seats 40 bb': { n: 8, stack: 40, ...EM.MTT_ANTE }, 'six seats 100 bb, no ante': { n: 6, stack: 100, anteType: 'none', ante: 0 },
    'four seats, unequal stacks, ICM': { n: 4, stacks: [30, 18, 45, 22], ...EM.MTT_ANTE, icm: { payouts: [50, 30, 20], others: [25, 40] } } };
  for (const [k, c] of Object.entries(cases)) { const m = EM.DeepTree(c); m.iterate(it); const p = m.pack(); out[k] = { nodes: m.nodes.length, pack: sha(p), length: p.length, exploitability: m.exploitability() }; }
  for (const [tag, DL] of [['8', EM.DEEP_LIB], ['6', EM.DEEP_LIB6]]) for (const S of DL.depths) {
    let s = DL.data[S], o = ''; for (let i = 0; i < s.length; i++) { if (s[i] === '.') { o += s[i + 1].repeat(DL.alph.indexOf(s[i + 2]) + 4); i += 2; } else o += s[i]; }
    const m = EM.DeepTree({ ...DL.base, stack: S }); m.load(o); out['packaged chart, ' + tag + ' seats, ' + S + ' bb'] = { nodes: m.nodes.length, pack: sha(m.pack()), length: o.length, exploitability: m.exploitability() };
  }
  process.stdout.write(JSON.stringify(out));
} else {
  const base = path.resolve(process.argv[2]), it = +process.argv[3] || 60, here = path.resolve(__dirname, '../web');
  const run = (web) => JSON.parse(cp.execFileSync(process.execPath, [__filename, '--child', web, String(it)], { maxBuffer: 1 << 26 }));
  const a = run(base), b = run(here); let bad = 0;
  for (const k of Object.keys(a)) {
    const same = JSON.stringify(a[k]) === JSON.stringify(b[k]); if (!same) bad++;
    console.log((same ? 'identical  ' : 'DIFFERENT  ') + k + ': ' + a[k].nodes + ' nodes, packed strategies ' + a[k].pack + ', exploitability ' + a[k].exploitability);
  }
  console.log(bad ? bad + ' of ' + Object.keys(a).length + ' cases DIFFER' : Object.keys(a).length + ' of ' + Object.keys(a).length + ' cases identical (' + it + ' iterations for the three trained cases)');
  process.exit(bad ? 1 : 0);
}
