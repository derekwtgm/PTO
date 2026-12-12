'use strict';
// REPRO 6.4: load the pinned 5.35 chart files myself in a fresh vm context (no Workbench code, no scratch script)
// and read the BB node after UTG..HJ fold, CO Raise 2, BTN fold, SB fold at 8-max 25 bb (EM.DEEP_LIB, chart 5.18).
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const web = process.argv[2];
const PIN = { // notes B 1.2
  'lib_cards.js': '3596a30a64b6151a2207df7846565678cdcd5e8c1f45be489d8a8344a26f9ba4',
  'lib_eqdata.js': '262739adae5c9b729a3ee4e06f32fc7d25e97619cae988dce06a7eb5fad1ac5f',
  'lib_pots.js': '0960700b71c9c906a6cf5cbde47eeda12c8eb521bc1a02ea3363a39585a4dd9b',
  'lib_icm.js': '70188196e231565e8e6bc07929da39c390354600ee90a3ec7b8d08becadc21c7',
  'lib_pushfold.js': '5bcbadf3ccab23523a0f35e6b1a3cbfe9e554041761f32295e0bbc8a62168191',
  'lib_deep.js': '933fcf5342cd0cae6033e70946f8d8238a03001ebaa6ff170f4ed287ffd84374',
  'lib_deeplib.js': '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383',
};
const ctx = { console, atob, btoa, Math, Float64Array, Float32Array, Int32Array, Uint8Array, Uint16Array, Uint32Array, Int8Array, Int16Array, Array, Object, Map, Set, JSON, Number, String, Error, Infinity, NaN, isFinite };
ctx.globalThis = ctx; vm.createContext(ctx);
const hashes = {};
for (const f of Object.keys(PIN)) {
  const buf = fs.readFileSync(path.join(web, f));
  const h = crypto.createHash('sha256').update(buf).digest('hex');
  hashes[f] = h === PIN[f];
  if (h !== PIN[f]) { console.log(JSON.stringify({ ok: false, file: f, sha256: h })); process.exit(1); }
  vm.runInContext(buf.toString('utf8'), ctx, { filename: f });
}
const EM = ctx.EM, DL = EM.DEEP_LIB;
const unrle = (s) => { let o = ''; for (let i = 0; i < s.length; i++) { if (s[i] === '.') { o += s[i + 1].repeat(DL.alph.indexOf(s[i + 2]) + 4); i += 2; } else o += s[i]; } return o; };
const S = 25;
const cfg = Object.assign({}, DL.base, { stack: S });
const m = EM.DeepTree(cfg);
m.load(unrle(DL.data[S])); m.evaluate();
const line = ['Fold', 'Fold', 'Fold', 'Fold', 'Raise 2', 'Fold', 'Fold'];
const id = m.follow(line);
const v = m.view(id);
// 169-class index: k = r*13 + c, rank index 0 = ace; r<c suited, r>c offsuit
const R = 'AKQJT98765432';
const cls = (k) => { const r = Math.floor(k / 13), c = k % 13; return r === c ? R[r] + R[c] : r < c ? R[r] + R[c] + 's' : R[c] + R[r] + 'o'; };
const k55 = R.indexOf('5') * 13 + R.indexOf('5');
// combos per class for the range totals
const combos = (k) => { const r = Math.floor(k / 13), c = k % 13; return r === c ? 6 : r < c ? 4 : 12; };
let mass = 0; const tot = v.actions.map(() => 0);
for (let k = 0; k < 169; k++) { const w = combos(k) * v.reach[k]; mass += w; v.actions.forEach((a, i) => { tot[i] += w * v.freq[i][k]; }); }
const out = {
  hashesPinned: hashes, base: DL.base, meta: DL.meta[S], depths: DL.depths, modelId: m.model || null,
  sizes: m.sizes, nodes: m.nodes ? m.nodes.length : null, dead: Array.from(m.dead), stacks: Array.from(m.stacks),
  rootPot: m.view(0).pot, positions: m.positions,
  bbNode: { id, type: v.type, position: v.position, x: v.x, toCall: v.toCall, pot: v.pot, lvl: v.lvl, rangePct: v.rangePct,
    actions: v.actions.map((a, i) => ({ kind: a.kind, to: a.to, label: a.label, pct: a.pct, myCombosTotal: tot[i] / mass })) },
  hero55: { classIndex: k55, cls: cls(k55), reach: v.reach[k55], freq: v.actions.map((a, i) => v.freq[i][k55]), q63: v.actions.map((a, i) => Math.round(v.freq[i][k55] * 63)), ev: v.actions.map((a, i) => v.ev[i][k55]) },
  coRaise: (() => { const c = m.view(m.follow(['Fold', 'Fold', 'Fold', 'Fold'])); return { position: c.position, actions: c.actions.map(a => [a.label, a.to, a.pct]) }; })(),
  allClasses: Array.from({ length: 169 }, (_, k) => [cls(k), v.actions.map((a, i) => v.freq[i][k]), v.actions.map((a, i) => v.ev[i][k])]),
};
// silent-substitution probe: does the same data load into a 2.5-open or other configs without error?
const probe = (c) => { try { const t = EM.DeepTree(Object.assign({}, DL.base, c)); t.load(unrle(DL.data[S])); return { loaded: true, sizes: t.sizes }; } catch (e) { return { loaded: false, err: String(e.message).slice(0, 80) }; } };
out.probes = { stack24: probe({ stack: 24 }), anteNone: probe({ stack: 25, anteType: 'none' }), open25: probe({ stack: 25, sizes: { open: 2.5, sbOpen: 3, iso: 3, m3ip: 2.75, m3oop: 3.5, m4: 2.3 } }) };
console.log(JSON.stringify(out));
