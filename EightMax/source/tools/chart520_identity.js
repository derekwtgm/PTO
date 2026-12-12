// EightMax 5.20, plan rule B0(c): without a model and with model pf-5.19-v1 the preflop chart model is the model of
// 5.19, bit for bit (the option model:'cash-5.20-v1' is new code beside it).
//   node chart520_identity.js [web directory of the 5.19 source] [iterations]
// The 5.19 web directory defaults to $EM_OLD519_WEB or /home/user/old519/source/web. Each web directory runs in its own
// process with the same harness:
//   - the 21 recorded cases of the 5.18 model (tools/pf519_identity.js --child: three trained configurations and every
//     packaged 5.18 chart, 8 and 6 seats), also compared with validation/5.19/chart-model-of-5.18.json when present;
//   - model pf-5.19-v1 with maxIn 3 and 4, cold on and off, each without and with solved values (8 seats, 40 bb), trained
//     the same number of iterations, and every chart of lib_deeplib519.js (rules and solved) loaded.
// Compared: the tree sizes, the exploitability (exactly, through JSON) and pack(): for the 5.18-model cases the first 16 hex
// digits of its SHA-256 (as pf519_identity.js and the recorded file of 5.19 give it); for the pf-5.19-v1 cases the full
// SHA-256, with the exploitability bits (IEEE-754 hex). Exit 1 on any difference.
'use strict';
const cp = require('child_process'), path = require('path'), fs = require('fs'), crypto = require('crypto');
const NC = 169;
const hex = (x) => { const b = Buffer.alloc(8); b.writeDoubleBE(x); return b.toString('hex'); };
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
if (process.argv[2] === '--child519') {
  const web = process.argv[3], it = +process.argv[4];
  for (const l of ['lib_cards', 'lib_eval', 'lib_pots', 'lib_icm', 'lib_information', 'lib_checkpoint', 'lib_eqdata', 'lib_pushfold', 'lib_fgs', 'lib_deep', 'lib_deeplib', 'lib_deeplib6', 'lib_deeplib519']) require(path.join(web, l + '.js'));
  const EM = globalThis.EM, L = EM.DEEP_LIB519, MODEL = 'pf-5.19-v1', out = {};
  const unrle = (s) => { let o = ''; for (let i = 0; i < s.length; i++) { if (s[i] === '.') { o += s[i + 1].repeat(L.alph.indexOf(s[i + 2]) + 4); i += 2; } else o += s[i]; } return o; };
  const row = (m, p) => { const ex = m.exploitability(); return { nodes: m.nodes.length, decisions: m.decisions, solvedPots: m.solvedPots, pack: sha(p), length: p.length, exploitability: ex, bits: hex(ex) }; };
  // solved values for the first two heads-up single-raised pots without an all-in of a tree (node order), fixed numbers
  const solvedFor = (m) => {
    const out = {}; let k = 0;
    for (const nd of m.nodes) {
      if (nd.type !== 2 || nd.players.length !== 2 || nd.allIn || nd.line.filter(e => e.kind >= 2).length !== 1) continue;
      out[nd.key] = {}; for (const p of nd.players) out[nd.key][p] = Array.from({ length: NC }, (_, h) => Math.round(0.05 * Math.sin(h + 7 * k + p) * 1e4) / 1e4);
      if (++k === 2) break;
    }
    return out;
  };
  for (const maxIn of [3, 4]) for (const cold of [false, true]) for (const withSolved of [false, true]) {
    const cfg = { n: 8, stack: 40, ...EM.MTT_ANTE, model: MODEL, maxIn, cold };
    if (withSolved) cfg.solved = solvedFor(EM.DeepTree(cfg));
    const m = EM.DeepTree(cfg); m.iterate(it);
    out['pf-5.19-v1, 8 seats 40 bb, maxIn ' + maxIn + ', cold ' + (cold ? 'on' : 'off') + (withSolved ? ', solved values for two pots' : ', no solved values')] = row(m, m.pack());
  }
  for (const S of L.depths) for (const kind of ['rules', 'solved']) {
    const c = L.charts[S][kind], m = EM.DeepTree({ ...L.base, stack: S, ...(c.solved ? { solved: c.solved } : {}) }), d = unrle(c.data);
    m.load(d); out['lib_deeplib519 chart, ' + S + ' bb, ' + kind] = row(m, m.pack());
  }
  process.stdout.write(JSON.stringify(out));
} else {
  const old = path.resolve(process.argv[2] || process.env.EM_OLD519_WEB || '/home/user/old519/source/web'), it = +process.argv[3] || 10;
  const here = path.resolve(__dirname, '../web'), root = path.resolve(__dirname, '../..');
  if (!fs.existsSync(path.join(old, 'lib_deep.js'))) { console.error('No 5.19 web directory at ' + old); process.exit(2); }
  const run = (args) => new Promise((res, rej) => cp.execFile(process.execPath, args, { maxBuffer: 1 << 26 }, (e, so, se) => (e ? rej(new Error(se || e.message)) : res(JSON.parse(so)))));
  (async () => {
    const t0 = Date.now();
    let bad = 0, total = 0;
    const cmp = (tag, a, b) => {
      for (const k of Object.keys(a)) {
        total++; const same = JSON.stringify(a[k]) === JSON.stringify(b[k]); if (!same) bad++;
        console.log((same ? 'identical  ' : 'DIFFERENT  ') + tag + k + ': ' + a[k].nodes + ' nodes, packed ' + a[k].pack + ', exploitability ' + a[k].exploitability + (same ? '' : '   new: ' + JSON.stringify(b[k])));
      }
      for (const k of Object.keys(b)) if (!(k in a)) { total++; bad++; console.log('DIFFERENT  ' + tag + k + ': only in the new source'); }
    };
    const [a518, b518] = await Promise.all([old, here].map(w => run([path.join(__dirname, 'pf519_identity.js'), '--child', w, '60'])));
    console.log('5.18 model (no option), 5.19 source against this source (packed: the first 16 hex digits of the SHA-256 of pack()):'); cmp('', a518, b518);
    const rec = path.join(root, 'validation/5.19/chart-model-of-5.18.json');
    if (fs.existsSync(rec)) {
      const want = JSON.parse(fs.readFileSync(rec, 'utf8'));
      if (Object.keys(want).length !== 21) { bad++; console.log('DIFFERENT  the recorded file has ' + Object.keys(want).length + ' cases, not 21'); }
      console.log('5.18 model, the 21 recorded cases (' + path.relative(root, rec) + ') against this source (packed: the first 16 hex digits of the SHA-256):'); cmp('recorded: ', want, b518);
    } else console.log('(the recorded cases ' + rec + ' are not here: compared with the 5.19 source only)');
    const [a519, b519] = await Promise.all([old, here].map(w => run([__filename, '--child519', w, String(it)])));
    console.log('model pf-5.19-v1 (' + it + ' iterations), 5.19 source against this source (packed: the full SHA-256 of pack()):'); cmp('', a519, b519);
    console.log(bad ? bad + ' of ' + total + ' comparisons DIFFER' : total + ' of ' + total + ' comparisons identical (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)');
    process.exit(bad ? 1 : 0);
  })().catch(e => { console.error(e.stack || String(e)); process.exit(2); });
}
