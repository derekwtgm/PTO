'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.4: PRECOMPUTED STRATEGIES from the EightMax 5.35 chart libraries (Node only, offline).
 *
 * The libraries are the unchanged solver files solvers/eightmax-5.35/web/lib_*.js. load() reads every needed file ONCE, checks its
 * SHA-256 and size against the constants below (and against solvers/eightmax-5.35/IDENTITY.json when present) and only then evaluates
 * the bytes it hashed in a fresh vm context (JavaScript built-ins only, no require/process/fs/network, no eval). Nothing is written.
 *
 * lookup(dp) answers a Workbench decision point (src/hand-replay.js) from a chart ONLY when the hand is exactly the chart's game:
 * players dealt, ante type and amount, small blind, all stacks equal to a chart depth, rake/straddle (cash), every amount on the path
 * equal to a chart action within 1e-9 BB, the same line (who folded, who entered) and the model's limits (e.g. at most 3 players in a
 * pot). EightMax's own DeepTree.load() checks only the tree shape and accepts e.g. the 25 BB data in a tree with no ante, a 0.125 ante or
 * 24/26 BB stacks (notes B 0.4, the silent-substitution hazard); this module therefore checks every part of the configuration itself,
 * then also checks the tree it built (sizes, model id, antes, stacks, root pot) and the node state (pot, price, every street bet).
 * The rake cap compared is the one the hand is raked with (rake.capsByPlayers[players dealt in] when given, else rake.cap). A hero
 * class the chart never brings to the node (reach 0) has no stored strategy there (the codec default is fold): refused, not answered.
 * Anything else is refused with code 'no-exact-precomputed-strategy' and every reason. approximate(dp, {allowApproximation:true}) maps
 * to the nearest chart and labels the result 'approximation' with the full mapping; lookup() never calls it.
 * Frequencies are the stored 6-bit values; EVs (BB, relative to folding, chip EV) are computed by the library itself (DeepTree evaluate /
 * PushFold results). Every result carries gtoClaim:false and accuracyVerified:false. Nothing here throws to callers. */
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), crypto = require('node:crypto');

const APP_ROOT = path.resolve(__dirname, '..');
const FOLDER = 'solvers/eightmax-5.35';
const WEB_DIR = FOLDER + '/web';
const IDENTITY_FILE = FOLDER + '/IDENTITY.json';
const SOLVER = Object.freeze({ name: 'EightMax', version: '5.35', build: '2e68f567199245a4' });
const EPS = 1e-9;
const CODES = Object.freeze({
  noMatch: 'no-exact-precomputed-strategy', hashMismatch: 'chart-file-hash-mismatch', fileMissing: 'chart-file-missing',
  identityMismatch: 'chart-identity-mismatch', loadFailed: 'chart-load-failed', invalidDp: 'invalid-decision-point',
  notAllowed: 'approximation-not-allowed', noApprox: 'no-approximation', unknownLibrary: 'unknown-chart-library', internal: 'chart-lookup-error',
});

// SHA-256 and size of every chart file (EightMax-Windows-5.35.zip members EightMax/source/web/*, notes B 1.2)
const pin = (bytes, sha256) => Object.freeze({ bytes, sha256 });
const PINNED_FILES = Object.freeze({
  'lib_cards.js': pin(6993, '3596a30a64b6151a2207df7846565678cdcd5e8c1f45be489d8a8344a26f9ba4'),
  'lib_eqdata.js': pin(76803, '262739adae5c9b729a3ee4e06f32fc7d25e97619cae988dce06a7eb5fad1ac5f'),
  'lib_pots.js': pin(6070, '0960700b71c9c906a6cf5cbde47eeda12c8eb521bc1a02ea3363a39585a4dd9b'),
  'lib_icm.js': pin(19226, '70188196e231565e8e6bc07929da39c390354600ee90a3ec7b8d08becadc21c7'),
  'lib_pushfold.js': pin(19069, '5bcbadf3ccab23523a0f35e6b1a3cbfe9e554041761f32295e0bbc8a62168191'),
  'lib_deep.js': pin(52379, '933fcf5342cd0cae6033e70946f8d8238a03001ebaa6ff170f4ed287ffd84374'),
  'lib_charts.js': pin(137346, '807840ea7f3eff14b1075d271ea895aa226db31c766ea233030fbc30be73e319'),
  'lib_charts6.js': pin(79037, '6359168c0d6c506114c2749f4f6ed1a1549379d7dfb6c44eea95ef7f8a069705'),
  'lib_deeplib.js': pin(263384, '310e3a3492c35c8d46b7a69c49265d07a61acbb71982bfeb3fc8def367b74383'),
  'lib_deeplib6.js': pin(135560, '3dc6519c5e289927ed4663e90149b1e7ef3ce2fc74c58b9c90bf05516dcc9e65'),
  'lib_deeplib519.js': pin(636894, '952903f3bddc2fd2ba9b79d0141f5b4894900ad3d0bc826124261fe1908fd582'),
  'lib_deeplib520.js': pin(200189, '901c30a781b2130b581a775e5b537ec2dec796545aec4d8d432c0dd0a7283cce'),
  'lib_deeplib528.js': pin(202689, '563694e62909feb2fcc67ad593382b149c4079bd2ac7d31943b64c83895fd928'),
  'lib_deeplib531.js': pin(34099, '874dd0e881346cb17f5285f1a6162a5811537eace356fa61fb86ea7cc9987772'),
  'lib_deeplib535.js': pin(34993, 'e72c048c88ee6f589612d5141ce528d7b882937f2c377340609500d0a44f2697'),
});
// evaluation order of the shared engine files (notes B 7.1); chart data files follow
const CORE_FILES = Object.freeze(['lib_cards.js', 'lib_eqdata.js', 'lib_pots.js', 'lib_icm.js', 'lib_pushfold.js', 'lib_deep.js']);

// ------------------------------------------------------------------ the expected tree sizes (written from notes B 2.4 / lib_deep.js, checked)
function sizes518(S) {
  return { open: S <= 30 ? 2 : S <= 60 ? 2.2 : 2.3, sbOpen: 3, iso: S <= 30 ? 3 : 3.5, m3ip: S <= 40 ? 2.75 : 3, m3oop: S <= 40 ? 3.5 : 4, m4: 2.3 };
}
const sizesCash = () => ({ open: 2.5, sbOpen: 3, iso: 4, m3ip: 3, m3oop: 4, m4: 2.3, m5: 2.2 });

const NOTE = Object.freeze({
  model518: 'Model: the EightMax 5.18 preflop tree (lib_deep.js DeepTree, no model id), solved by vector CFR over the 169 hand classes with pairwise card removal; a near-equilibrium of this simplified MODEL game, not of full no-limit hold\'em.',
  limits518: 'Model limits: at most 3 players enter a pot; players who have not put money in voluntarily fold to 3-bets; only the small blind may limp; cold calls only by a single cold caller or the big blind closing a 3-way pot; fixed sizes per depth.',
  flop518: 'Pots that see a flop without an all-in are valued by an equity-realization estimate (fitted in 2.5 to 80 flop solves at 25 and 60 BB), not by a postflop solve; all-ins use exact equities; 3-way pots combine pairwise estimates.',
  storage: 'Frequencies are the stored 6-bit values (step 1/63, about 1.6%); classes that never reach the node are stored as fold. EVs are recomputed by the library (BB relative to folding).',
  chip: 'Chip EV (big blinds); no ICM, no bounties, no future hands.',
  noGto: 'No claim of game-theory optimality and no verified accuracy: this is the stated chart of a model (EightMax: "no percentage of GTO is stated").',
  pushfold: 'Model: push/fold Nash equilibrium (lib_pushfold.js): first in is all-in or fold; facing an all-in, call or fold; the first caller ends the action (all-ins are heads-up); exact all-in equities; folded players\' cards are random (not removed).',
  pushfoldMenu: 'The hand allows more than the model (limps, smaller raises); the push/fold chart answers only all-in or fold (first in) and call or fold (facing the all-in).',
  r2: 'Model pf-5.31-fs-v1-r2 (EightMax 5.35 round 2, experimental, not shown first): the 5.18 rules (at most 3 players in a pot); 7 heads-up pots valued with flop solves on flopset-5.32-v1 (34.27% of deals), every other pot keeps the 5.18 estimate.',
  r1: 'Model pf-5.31-fs-v1 (EightMax 5.33 round 1, experimental, not shown first): the 5.18 rules; 7 heads-up pots valued with flop solves on flopset-5.32-v1 (37.44% of deals), every other pot keeps the 5.18 estimate.',
  m519: 'Model pf-5.19-v1 (experimental, not shown first): up to 4 players in a pot, cold calls and cold 4-bets; the "solved" variant replaces the estimate of 3 heads-up pots by flop-solve values; its correction rounds did not converge.',
  cash: 'Cash model: no ante; rake 5% capped at 3 BB on pots that see a flop (no flop no drop; all-in pots min(cap, 5% of the pot)); postflop rake through a growth factor; postflop play is the 5.18 estimate, fitted at 25 and 60 BB with an ante (cash depths 100-250 BB lie beyond it).',
  cash528: 'Rake growth by pot type (cash-5.28-pt-v1): limped 2.4, single-raised 2.4, 3-bet 1.856 (measured on one pot), 4-bet and above 2.4 (not measured).',
  cash520: 'Rake growth 2.4 for every pot (cash-5.20-v1), measured on button-versus-big-blind pots at 100 and 200 BB.',
});

// ------------------------------------------------------------------ library registry
const DEEP_DEPTHS = Object.freeze([15, 20, 25, 30, 40, 50, 60, 80, 100]);
const PF_DEPTHS = Object.freeze(Array.from({ length: 23 }, (_, i) => i + 3));
const CASH_DEPTHS = Object.freeze([100, 150, 200, 250]);
const lib = (o) => Object.freeze(Object.assign({ experimental: false, defaultOrder: true, rake: null, engineModel: null, modelId: null, variant: null }, o));
const LIBRARIES = Object.freeze({
  '8max-518': lib({ id: '8max-518', global: 'DEEP_LIB', file: 'lib_deeplib.js', type: 'deep', classification: 'tournament', seats: [8], depths: DEEP_DEPTHS, ante: 0.1, model: '5.18', labelModel: 'chart 5.18', shownFirst: true, title: 'chart 5.18 (8-max, classic ante 0.1 BB per dealt seat, chip EV)', notes: ['model518', 'limits518', 'flop518', 'storage', 'chip', 'noGto'] }),
  '8max-pushfold': lib({ id: '8max-pushfold', global: 'CHARTS', file: 'lib_charts.js', type: 'pushfold', classification: 'tournament', seats: [8], depths: PF_DEPTHS, ante: 0.1, model: 'push/fold', labelModel: 'push/fold chart', shownFirst: true, title: 'push/fold chart (8-max, classic ante 0.1 BB per dealt seat, chip EV)', notes: ['pushfold', 'pushfoldMenu', 'storage', 'chip', 'noGto'] }),
  '6max-518': lib({ id: '6max-518', global: 'DEEP_LIB6', file: 'lib_deeplib6.js', type: 'deep', classification: 'tournament', seats: [6], depths: DEEP_DEPTHS, ante: 0.1, model: '5.18', labelModel: 'chart 5.18', shownFirst: true, title: 'chart 5.18 (6-max, classic ante 0.1 BB per dealt seat, chip EV)', notes: ['model518', 'limits518', 'flop518', 'storage', 'chip', 'noGto'] }),
  '6max-535': lib({ id: '6max-535', global: 'DEEP_LIB535', file: 'lib_deeplib535.js', type: 'deep-solved', classification: 'tournament', seats: [6], depths: Object.freeze([25]), ante: 0.1, model: 'pf-5.31-fs-v1-r2', modelId: 'pf-5.31-fs-v1-r2', engineModel: 'pf-5.19-v1', maxIn: 3, cold: false, experimental: true, shownFirst: false, labelModel: 'chart pf-5.31-fs-v1-r2 (R2, experimental)', title: 'chart pf-5.31-fs-v1-r2 (R2, 6-max, classic ante 0.1 BB per dealt seat, chip EV, experimental)', notes: ['r2', 'limits518', 'flop518', 'storage', 'chip', 'noGto'] }),
  '6max-pushfold': lib({ id: '6max-pushfold', global: 'CHARTS6', file: 'lib_charts6.js', type: 'pushfold', classification: 'tournament', seats: [6], depths: PF_DEPTHS, ante: 0.1, model: 'push/fold', labelModel: 'push/fold chart', shownFirst: true, title: 'push/fold chart (6-max, classic ante 0.1 BB per dealt seat, chip EV)', notes: ['pushfold', 'pushfoldMenu', 'storage', 'chip', 'noGto'] }),
  'cash-528': lib({ id: 'cash-528', global: 'DEEP_LIB528', file: 'lib_deeplib528.js', type: 'cash', classification: 'cash', seats: [8, 6], depths: CASH_DEPTHS, ante: 0, model: 'cash-5.28-pt-v1', modelId: 'cash-5.28-pt-v1', engineModel: 'cash-5.28-pt-v1', rake: Object.freeze({ rate: 0.05, cap: 3 }), maxIn: 3, cold: false, shownFirst: true, labelModel: 'cash chart cash-5.28-pt-v1', title: 'cash chart cash-5.28-pt-v1 (no ante, rake 5% capped at 3 BB, chip EV)', notes: ['model518', 'limits518', 'cash', 'cash528', 'storage', 'chip', 'noGto'] }),
  'cash-520': lib({ id: 'cash-520', global: 'DEEP_LIB520', file: 'lib_deeplib520.js', type: 'cash', classification: 'cash', seats: [8, 6], depths: CASH_DEPTHS, ante: 0, model: 'cash-5.20-v1', modelId: 'cash-5.20-v1', engineModel: 'cash-5.20-v1', rake: Object.freeze({ rate: 0.05, cap: 3 }), maxIn: 3, cold: false, shownFirst: false, labelModel: 'cash chart cash-5.20-v1', title: 'cash chart cash-5.20-v1 (no ante, rake 5% capped at 3 BB, chip EV)', notes: ['model518', 'limits518', 'cash', 'cash520', 'storage', 'chip', 'noGto'] }),
  // experimental charts, tried only when asked for by id (opts.libraries)
  '8max-519r': lib({ id: '8max-519r', global: 'DEEP_LIB519', file: 'lib_deeplib519.js', type: 'deep-519', variant: 'rules', classification: 'tournament', seats: [8], depths: Object.freeze([25, 100]), ante: 0.1, model: 'pf-5.19-v1 rules', modelId: 'pf-5.19-v1', engineModel: 'pf-5.19-v1', maxIn: 4, cold: true, experimental: true, defaultOrder: false, shownFirst: false, labelModel: 'chart pf-5.19-v1 rules (experimental)', title: 'chart pf-5.19-v1 rules (8-max, classic ante 0.1 BB, chip EV, experimental)', notes: ['m519', 'flop518', 'storage', 'chip', 'noGto'] }),
  '8max-519s': lib({ id: '8max-519s', global: 'DEEP_LIB519', file: 'lib_deeplib519.js', type: 'deep-519', variant: 'solved', classification: 'tournament', seats: [8], depths: Object.freeze([25, 100]), ante: 0.1, model: 'pf-5.19-v1 solved', modelId: 'pf-5.19-v1', engineModel: 'pf-5.19-v1', maxIn: 4, cold: true, experimental: true, defaultOrder: false, shownFirst: false, labelModel: 'chart pf-5.19-v1 solved (experimental)', title: 'chart pf-5.19-v1 solved (8-max, classic ante 0.1 BB, chip EV, experimental)', notes: ['m519', 'flop518', 'storage', 'chip', 'noGto'] }),
  '6max-531': lib({ id: '6max-531', global: 'DEEP_LIB531', file: 'lib_deeplib531.js', type: 'deep-solved', classification: 'tournament', seats: [6], depths: Object.freeze([25]), ante: 0.1, model: 'pf-5.31-fs-v1', modelId: 'pf-5.31-fs-v1', engineModel: 'pf-5.19-v1', maxIn: 3, cold: false, experimental: true, defaultOrder: false, shownFirst: false, labelModel: 'chart pf-5.31-fs-v1 (R1, experimental)', title: 'chart pf-5.31-fs-v1 (R1, 6-max, classic ante 0.1 BB, chip EV, experimental)', notes: ['r1', 'limits518', 'flop518', 'storage', 'chip', 'noGto'] }),
});
const DEFAULT_LIBRARIES = Object.freeze(Object.values(LIBRARIES).filter((l) => l.defaultOrder).map((l) => l.id));
// The cash libraries assume (lib_deeplib520/528.js): 8 or 6 seats dealt, equal stacks 100/150/200/250 BB, SB 0.5 / BB 1, no ante,
// no straddle (no straddled chart is shipped), rake 5% of the pot capped at 3 BB, taken only when a flop is seen (no flop no drop).
// A Workbench cash hand with exactly that configuration matches; any other rake, cap, straddle, ante or depth is refused.

// ------------------------------------------------------------------ small helpers
const round9 = (x) => (Number.isFinite(x) ? Math.round(x * 1e9) / 1e9 : null);
const fmtBB = (x) => (!Number.isFinite(x) ? String(x) : Math.abs(x * 10 - Math.round(x * 10)) < 1e-9 ? x.toFixed(1) : String(+x.toFixed(6)));
const eq = (a, b) => Math.abs(a - b) <= EPS;
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const relFile = (f) => WEB_DIR + '/' + f;
const KIND_FOLD = 0, KIND_CALL = 1, KIND_RAISE = 2, KIND_JAM = 3;   // EM.DEEP_KIND (checked at load)
const RANKS = '23456789TJQKA', SUITS = 'cdhs', GRID = 'AKQJT98765432';
function cardId(s) { if (typeof s !== 'string' || s.length !== 2) return -1; const r = RANKS.indexOf(s[0]), u = SUITS.indexOf(s[1]); return r < 0 || u < 0 ? -1 : r * 4 + u; }
/** The 169-class index k = row*13 + col (index 0 = ace): pair row==col, suited row<col, offsuit row>col (notes B 2.1). */
function handClass(cards) {
  const a = cardId(cards && cards[0]), b = cardId(cards && cards[1]);
  if (a < 0 || b < 0 || a === b) return null;
  const hi = 12 - Math.max(a >> 2, b >> 2), lo = 12 - Math.min(a >> 2, b >> 2), suited = (a & 3) === (b & 3);
  const k = hi === lo ? hi * 13 + hi : suited ? hi * 13 + lo : lo * 13 + hi;
  const name = hi === lo ? GRID[hi] + GRID[hi] : GRID[hi] + GRID[lo] + (suited ? 's' : 'o');
  return { index: k, name, combos: hi === lo ? 6 : suited ? 4 : 12, cards: [cards[0], cards[1]] };
}
function unrle(s, alph) {
  let o = '';
  for (let i = 0; i < s.length; i++) { if (s[i] === '.') { o += s[i + 1].repeat(alph.indexOf(s[i + 2]) + 4); i += 2; } else o += s[i]; }
  return o;
}
const ms = (t0) => Number(process.hrtime.bigint() - t0) / 1e6;
const plain = (x) => JSON.parse(JSON.stringify(x));   // inner-realm values to outer-realm JSON data
// a deep copy made in this realm: the libraries run in their own vm context, whose arrays and objects have that context's prototypes
function host(x) {
  if (Array.isArray(x) || ArrayBuffer.isView(x)) return Array.from(x, host);
  if (x && typeof x === 'object') { const o = {}; for (const k of Object.keys(x)) o[k] = host(x[k]); return o; }
  return x;
}

// A pure-JS atob for the vm context (lib_pushfold.js decodes the equity table with it); the outer realm's atob is not shared.
const ATOB_SRC = '(function (g) { var A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/", M = {}; for (var i = 0; i < 64; i++) M[A[i]] = i;\n' +
  ' g.atob = function (s) { s = String(s).replace(/[\\t\\n\\f\\r ]+/g, ""); if (s.length % 4 === 0) s = s.replace(/==?$/, "");\n' +
  '  if (s.length % 4 === 1 || /[^A-Za-z0-9+\\/]/.test(s)) throw new Error("atob: not base64");\n' +
  '  var o = [], b = 0, n = 0; for (var j = 0; j < s.length; j++) { b = ((b & 0xffff) << 6) | M[s[j]]; n += 6; if (n >= 8) { n -= 8; o.push(String.fromCharCode((b >> n) & 255)); } }\n' +
  '  return o.join(""); }; })(globalThis);';

// ------------------------------------------------------------------ identity record cross-check
function identityProblems(root) {
  const file = path.join(root, IDENTITY_FILE);
  if (!fs.existsSync(file)) return { present: false, problems: [] };
  let rec; try { rec = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return { present: true, problems: ['IDENTITY.json is not readable JSON: ' + e.message] }; }
  const p = [];
  if (!rec || rec.version !== SOLVER.version || rec.build !== SOLVER.build) p.push('IDENTITY.json names version ' + (rec && rec.version) + ' build ' + (rec && rec.build) + ', pinned ' + SOLVER.version + ' build ' + SOLVER.build);
  const listed = new Map(((rec && rec.bundledFiles) || []).map((f) => [f.path, f]));
  for (const [f, v] of Object.entries(PINNED_FILES)) {
    const e = listed.get('web/' + f);
    if (!e) p.push('IDENTITY.json does not list web/' + f);
    else if (e.sha256 !== v.sha256 || e.bytes !== v.bytes) p.push('IDENTITY.json web/' + f + ' sha256 ' + e.sha256 + ' / ' + e.bytes + ' B differs from the pinned ' + v.sha256 + ' / ' + v.bytes + ' B');
  }
  return { present: true, problems: p };
}

// ------------------------------------------------------------------ load
function filesFor(ids) { const s = new Set(CORE_FILES); for (const id of ids) s.add(LIBRARIES[id].file); return [...s]; }

/** Loads the chart libraries. opts: {root, webDir, libraries:[ids]}. Returns a source {ok:true, ...methods} or {ok:false, code, message, problems}. */
function load(opts) {
  const o = opts || {}, t0 = process.hrtime.bigint();
  const root = path.resolve(o.root || APP_ROOT), webDir = path.resolve(o.webDir || path.join(root, WEB_DIR));
  const ids = o.libraries ? [...new Set(o.libraries)] : DEFAULT_LIBRARIES.slice();
  const unknown = ids.filter((id) => !LIBRARIES[id]);
  if (unknown.length) return fail(CODES.unknownLibrary, 'Unknown chart library ' + unknown.join(', ') + ' (known: ' + Object.keys(LIBRARIES).join(', ') + ')', unknown);
  const idp = identityProblems(root);
  if (idp.problems.length) return fail(CODES.identityMismatch, 'solvers/eightmax-5.35/IDENTITY.json does not match the pinned chart files', idp.problems);
  const files = filesFor(ids), checked = [], texts = [];
  for (const f of files) {
    const p = path.join(webDir, f);
    let buf; try { buf = fs.readFileSync(p); } catch (e) { return fail(CODES.fileMissing, 'Cannot read chart file ' + f + ': ' + e.code, [p]); }
    const h = sha256(buf), want = PINNED_FILES[f];
    if (h !== want.sha256 || buf.length !== want.bytes) return fail(CODES.hashMismatch, 'Chart file ' + f + ' is not the pinned EightMax 5.35 file (sha256 ' + h + ', ' + buf.length + ' B; pinned ' + want.sha256 + ', ' + want.bytes + ' B)', [f]);
    checked.push(Object.freeze({ file: relFile(f), sha256: h, bytes: buf.length }));
    texts.push([f, buf.toString('utf8')]);   // the bytes that were hashed are the bytes evaluated
  }
  let EM, context;
  try {
    const sandbox = {};
    vm.createContext(sandbox, { name: 'eightmax-5.35-charts', codeGeneration: { strings: false, wasm: false } });
    vm.runInContext(ATOB_SRC, sandbox, { filename: 'chart-source-atob.js', timeout: 10000 });
    for (const [f, text] of texts) vm.runInContext(text, sandbox, { filename: relFile(f), timeout: 30000 });
    EM = sandbox.EM;
    const K = EM && EM.DEEP_KIND;
    if (!K || K.FOLD !== KIND_FOLD || K.CALL !== KIND_CALL || K.RAISE !== KIND_RAISE || K.JAM !== KIND_JAM) throw new Error('EM.DEEP_KIND differs');
    for (const id of ids) if (!EM[LIBRARIES[id].global]) throw new Error('EM.' + LIBRARIES[id].global + ' missing after loading ' + LIBRARIES[id].file);
    // the context's atob must decode the equity table exactly as Node's base64 decoder does
    const viaContext = vm.runInContext('atob(EM.EQ_B64)', sandbox, { timeout: 10000 }), viaNode = Buffer.from(EM.EQ_B64, 'base64').toString('latin1');
    if (viaContext !== viaNode) throw new Error('the context atob differs from Node base64 on EM.EQ_B64');
    const g = vm.runInContext('[typeof require, typeof process, typeof module, typeof fetch, typeof globalThis.Buffer].join(",")', sandbox);
    if (g !== 'undefined,undefined,undefined,undefined,undefined') throw new Error('the chart context exposes host objects: ' + g);
    context = { name: 'eightmax-5.35-charts', hostGlobals: 'none (require, process, module, fetch, Buffer undefined)', codeGeneration: 'no eval / new Function / wasm', equityTableSha256: sha256(Buffer.from(viaContext, 'latin1')) };
  } catch (e) { return fail(CODES.loadFailed, 'The chart libraries could not be evaluated: ' + e.message, [e.message]); }
  const loadMs = ms(t0);
  return makeSource(EM, { root, webDir, ids, checked, loadMs, identityPresent: idp.present, context });
}
function fail(code, message, problems) { return { ok: false, code, message, problems: problems || [], reasons: [message], gtoClaim: false, accuracyVerified: false }; }

// ------------------------------------------------------------------ the source object
// a long-running service would otherwise keep every chart-depth tree it ever built (about 60 MiB each, measured 182 -> 599.5 MiB over
// 7 trees): the least recently used trees beyond MAX_TREES are dropped and rebuilt on demand (136-798 ms each)
const MAX_TREES = 4;
function makeSource(EM, info) {
  const trees = new Map(), pfCache = new Map();
  const shaOf = (f) => PINNED_FILES[f].sha256;

  /** The chart's tree configuration (as EightMax app.js deepLib / cashLib build it) and data string. */
  function chartSpec(L, n, S) {
    const G = EM[L.global];
    if (L.type === 'deep') return { cfg: Object.assign({}, G.base, { stack: S }), data: G.data[S], alph: G.alph, meta: G.meta[S], solved: null };
    if (L.type === 'deep-solved') { const c = G.charts[S]; return { cfg: Object.assign({}, G.base, { stack: S, solved: c.solved }), data: c.data, alph: G.alph, meta: c.meta, solved: c.solved }; }
    if (L.type === 'deep-519') { const c = G.charts[S][L.variant]; return { cfg: Object.assign({}, G.base, { stack: S }, c.solved ? { solved: c.solved } : {}), data: c.data, alph: G.alph, meta: c.meta, solved: c.solved || null }; }
    if (L.type === 'cash') { const c = G.charts[n][S]; return { cfg: Object.assign({}, G.base, { n, stack: S }), data: c.data, alph: G.alph, meta: c.meta, solved: null }; }
    throw new Error('not a tree chart: ' + L.id);
  }
  /** Builds (and caches) a chart tree and checks it IS the library's configuration (the hazard guard on our own side). */
  function tree(L, n, S, withData) {
    const key = L.id + '|' + n + '|' + S;
    let t = trees.get(key);
    if (t) { trees.delete(key); trees.set(key, t); }   // most recently used last
    if (!t) {
      const spec = chartSpec(L, n, S), t0 = process.hrtime.bigint();
      const m = EM.DeepTree(spec.cfg), p = [];
      const wantSizes = L.type === 'cash' ? sizesCash() : sizes518(S);
      if (JSON.stringify(plain(m.sizes)) !== JSON.stringify(wantSizes)) p.push('tree sizes ' + JSON.stringify(plain(m.sizes)) + ' != expected ' + JSON.stringify(wantSizes));
      if ((m.model == null ? null : m.model) !== L.engineModel) p.push('tree model ' + m.model + ' != ' + L.engineModel);
      if (m.n !== n || !m.stacks.every((x) => x === S)) p.push('tree stacks ' + JSON.stringify(plain(m.stacks)) + ' != ' + n + ' x ' + S);
      if (!Array.from(m.dead).every((d) => eq(d, L.ante))) p.push('tree antes ' + JSON.stringify(Array.from(m.dead)) + ' != ' + L.ante);
      if (L.maxIn != null && (m.maxIn !== L.maxIn || m.cold !== L.cold)) p.push('tree maxIn/cold ' + m.maxIn + '/' + m.cold + ' != ' + L.maxIn + '/' + L.cold);
      if (spec.solved && m.solvedPots !== Object.keys(spec.solved).length) p.push('solved pots ' + m.solvedPots + ' != ' + Object.keys(spec.solved).length);
      if (L.type === 'cash' && (m.straddle !== false || !m.rake || m.rake.rate !== L.rake.rate || m.rake.cap !== L.rake.cap)) p.push('cash tree straddle/rake differ: ' + JSON.stringify(plain({ s: m.straddle, r: m.rake })));
      if (!eq(m.nodes[0].pot, n * L.ante + 1.5)) p.push('root pot ' + m.nodes[0].pot + ' != ' + (n * L.ante + 1.5));
      if (p.length) throw new Error('chart tree check failed for ' + key + ': ' + p.join('; '));
      t = { key, L, n, S, m, spec, loaded: false, buildMs: ms(t0) };
      trees.set(key, t);
      while (trees.size > MAX_TREES) trees.delete(trees.keys().next().value);
    }
    if (withData && !t.loaded) {
      const t0 = process.hrtime.bigint();
      t.m.load(unrle(t.spec.data, t.spec.alph));   // throws if the data does not fit the tree
      t.m.evaluate();
      t.loaded = true; t.loadMs = ms(t0);
    }
    return t;
  }
  /** Push/fold profile + library EVs (app.js libSolution). */
  function pushfold(L, S) {
    const key = L.id + '|' + S;
    if (pfCache.has(key)) return pfCache.get(key);
    const CH = EM[L.global], n = CH.n, AL = {}, s = CH.data[S], NC = 169;
    for (let i = 0; i < 64; i++) AL[CH.alph[i]] = i;
    if (s.length !== (n - 1 + n * (n - 1) / 2) * NC) throw new Error('push/fold data length ' + s.length + ' does not fit ' + n + ' seats');
    const row = (i) => Array.from({ length: NC }, (_, h) => AL[s[i * NC + h]]);
    const chartIndex = (i, j) => { if (j < 0) return i; let k = n - 1; for (let a = 0; a < n - 1; a++) for (let b = a + 1; b < n; b++) { if (a === i && b === j) return k; k++; } return -1; };
    const jam = [], call = [];
    for (let i = 0; i < n - 1; i++) jam.push(row(chartIndex(i, -1)));
    for (let i = 0; i < n - 1; i++) { call.push([]); for (let j = 0; j < n; j++) call[i].push(j > i ? row(chartIndex(i, j)) : null); }
    const t0 = process.hrtime.bigint();
    const solver = EM.PushFold({ n, stacks: Array(n).fill(S), anteType: CH.anteType, ante: CH.ante });
    solver.load({ jam: jam.map((r) => Float64Array.from(r, (q) => q / 63)), call: call.map((r) => r.map((x) => (x ? Float64Array.from(x, (q) => q / 63) : null))) });
    const res = solver.results();
    const out = { n, S, jamQ: jam, callQ: call, res, posted: plain(res.posted), meta: plain(CH.meta[S]), ms: ms(t0) };
    pfCache.set(key, out);
    return out;
  }

  // the library's own DeepTree.load() on a configuration that differs from the chart: does it notice? (demonstrates notes B 0.4)
  function hazardProbe(id, depth, override) {
    const L = LIBRARIES[id];
    if (!L || L.type === 'pushfold' || !info.ids.includes(id)) return { ok: false, message: 'hazardProbe needs a loaded tree chart' };
    const n = L.seats[0], spec = chartSpec(L, n, depth), cfg = Object.assign({}, spec.cfg, override || {});
    try { const m = EM.DeepTree(cfg); m.load(unrle(spec.data, spec.alph)); return { ok: true, loaded: true, rootPot: round9(m.nodes[0].pot), cfg: plain(Object.assign({}, cfg, { solved: undefined })) }; }
    catch (e) { return { ok: true, loaded: false, error: e.message, cfg: plain(Object.assign({}, cfg, { solved: undefined })) }; }
  }
  const src = {
    ok: true, solver: SOLVER, files: info.checked, libraries: info.ids.slice(), loadMs: info.loadMs, identityRecordPresent: info.identityPresent,
    root: info.root, webDir: info.webDir, context: info.context,
    lookup: (dp, opts) => lookupWith(src, dp, opts),
    approximate: (dp, opts) => approximateWith(src, dp, opts),
    coverage: (opts) => coverageWith(src, opts),
    hazardProbe,
    _tree: tree, _dropTree: (key) => trees.delete(key), _treeKeys: () => [...trees.keys()], _pushfold: pushfold, _shaOf: shaOf,
    _classCheck: (k) => ({ name: EM.CLASS_NAMES[k], combos: EM.CLASS_NCOMBOS ? EM.CLASS_NCOMBOS[k] : null }),
    _emClassOf: (a, b) => EM.classOf(a, b), _positions: (n) => plain(EM.pfPositions(n)),
  };
  return Object.freeze(src);
}

// ------------------------------------------------------------------ decision point checks shared by lookup and approximate
function dpProblems(dp) {
  const p = [];
  if (!dp || typeof dp !== 'object') return ['the decision point is missing'];
  if (dp.kind !== 'eightmax-workbench-decision-point') p.push('not a Workbench decision point (kind ' + dp.kind + ')');
  if (dp.ok !== true) p.push('the decision point is not valid (ok false: ' + (dp.problems || []).map((x) => x.code || x).join(', ') + ')');
  const f = dp.format || {};
  if (!(f.bb > 0) || !Array.isArray(dp.seats) || !dp.hero || !Array.isArray(dp.history) || !dp.legal) p.push('the decision point lacks format, seats, hero, history or legal');
  return p;
}
function seatIndex(dp) { const m = new Map(); dp.seats.forEach((s, i) => m.set(s.seat, i)); return m; }
const between = (a, w, x, n) => { const d = (y) => ((y - a) % n + n) % n; return d(w) > 0 && d(w) < d(x); };
const descAct = (h, u) => (h.type === 'raise' ? 'raise to ' + fmtBB(h.to / u) + ' BB' + (h.allIn ? ' (all-in)' : '') : h.type === 'call' ? 'call' + (h.to != null ? ' to ' + fmtBB(h.to / u) + ' BB' : '') + (h.allIn ? ' (all-in)' : '') : h.type);

/** Configuration reasons for a library (exact). Returns {reasons, depth|null, n, startsBB}. */
function configReasons(L, dp, opts) {
  const r = [], f = dp.format, u = f.bb, n = f.dealtIn;
  if (dp.street !== 'preflop') r.push('street ' + dp.street + ': the precomputed charts cover preflop decisions only');
  if (f.classification !== L.classification) r.push((f.classification === 'cash' ? 'a cash game' : 'a tournament') + ' is not in a ' + L.classification + ' chart');
  if (!L.seats.includes(n)) r.push('players dealt ' + n + ' not in chart (chart: ' + L.seats.join(' or ') + ' dealt)');
  if (dp.seats.length !== n || dp.seats.some((s) => s.dealtIn === false)) r.push('the seat list does not hold exactly the ' + n + ' dealt-in players');
  if (!eq(f.sb / u, 0.5)) r.push('small blind ' + fmtBB(f.sb / u) + ' BB not in chart (chart: 0.5 BB)');
  const anteBB = f.ante / u;
  if (L.ante > 0) {
    if (f.anteType !== 'individual') r.push('ante type ' + f.anteType + ' not in chart (chart: classic ante 0.1 BB per dealt seat)');
    else if (!eq(anteBB, L.ante)) r.push('ante ' + fmtBB(anteBB) + ' BB not in chart (chart: classic ante 0.1 BB per dealt seat)');
  } else if (f.anteType !== 'none' || f.ante !== 0) r.push('ante ' + f.anteType + ' ' + fmtBB(anteBB) + ' BB not in chart (cash chart: no ante)');
  // what each seat actually posted
  const nn = dp.seats.length;
  if (!f.straddle && f.anteType !== 'big-blind') dp.seats.forEach((s, i) => {
    const wantBlind = i === nn - 1 ? f.bb : i === nn - 2 ? f.sb : 0, wantAnte = f.anteType === 'individual' ? f.ante : f.anteType === 'big-blind' ? (i === nn - 1 ? f.ante : 0) : 0;
    if (s.blind !== wantBlind || s.ante !== wantAnte) r.push(s.position + ' posted ante ' + fmtBB(s.ante / u) + ' + blind ' + fmtBB(s.blind / u) + ' BB, not the full ' + fmtBB(wantAnte / u) + ' + ' + fmtBB(wantBlind / u) + ' BB');
  });
  if (nn >= 2 && (dp.seats[nn - 2].seat !== dp.sbSeat || dp.seats[nn - 1].seat !== dp.bbSeat)) r.push('the blinds are not the last two seats in preflop order');
  if (f.straddle || dp.straddleSeat >= 0) r.push('straddle ' + (f.straddle ? fmtBB(f.straddle.amount / u) + ' BB ' : '') + 'not in chart (no straddled chart is shipped)');
  if (L.classification === 'tournament' && f.rake) r.push('rake not in a tournament chart');
  if (L.rake && f.classification === 'cash') {
    const rk = f.rake;
    if (!rk) r.push('no rake: not in chart (chart: rake 5% capped at 3 BB, no flop no drop)');
    else {
      // the cap this hand is raked with (the ledger): capsByPlayers[players dealt in] when given (0 = no cap), else cap
      const cbp = rk.capsByPlayers, own = cbp !== null && typeof cbp === 'object' && Object.prototype.hasOwnProperty.call(cbp, String(n));
      const cap = own ? cbp[String(n)] : rk.cap;
      if (!eq(rk.percent, L.rake.rate * 100)) r.push('rake ' + rk.percent + '% not in chart (chart: ' + L.rake.rate * 100 + '%)');
      if (!(cap > 0)) r.push('rake without a cap' + (own ? ' for ' + n + ' players dealt in (rake.capsByPlayers)' : '') + ' not in chart (chart: capped at ' + L.rake.cap + ' BB)');
      else if (!eq(cap / u, L.rake.cap)) r.push('rake cap ' + fmtBB(cap / u) + ' BB' + (own ? ' for ' + n + ' players dealt in (rake.capsByPlayers)' : '') + ' not in chart (chart: ' + fmtBB(L.rake.cap) + ' BB)');
      if (rk.noFlopNoDrop !== true) r.push('rake taken without a flop (no flop no drop off) not in chart (chart: no flop no drop)');
      if (cbp !== undefined && cbp !== null && (typeof cbp !== 'object' || Array.isArray(cbp))) r.push('rake.capsByPlayers is not a map of player counts to caps');
      else if (own && cap !== rk.cap) r.push('rake caps by number of players not in chart (chart: one cap of ' + fmtBB(L.rake.cap) + ' BB; this hand: ' + n + ' dealt in, cap ' + (cap > 0 ? fmtBB(cap / u) + ' BB' : 'none') + ')');
    }
  }
  if (opts && opts.payoff === 'icm') r.push('payoff ICM requested: the charts value chips (chip EV); no ICM chart exists');
  const starts = dp.seats.map((s) => s.startStack / u), equal = starts.every((x) => x === starts[0]);
  let depth = null;
  if (!equal) r.push('stacks not equal (' + starts.map(fmtBB).join(', ') + ' BB): the charts need equal stacks');
  else if (!L.depths.some((d) => eq(d, starts[0]))) r.push('stack ' + fmtBB(starts[0]) + ' BB not a chart depth (chart depths: ' + L.depths.join(', ') + ' BB)');
  else depth = L.depths.find((d) => eq(d, starts[0]));
  return { reasons: r, depth, n, starts };
}
const nearestDepth = (L, x) => L.depths.reduce((b, d) => (Math.abs(d - x) < Math.abs(b - x) ? d : b), L.depths[0]);

// ------------------------------------------------------------------ walking a chart tree along the recorded line
function kindName(a, toCall) { return a.kind === KIND_FOLD ? 'fold' : a.kind === KIND_CALL ? (toCall < EPS ? 'check' : 'call') : a.kind === KIND_RAISE ? 'raise' : 'all-in'; }
function matchExact(nd, h, u) {
  const to = h.to != null ? h.to / u : null;
  if (h.type === 'fold') return nd.acts.find((a) => a.kind === KIND_FOLD) || null;
  if (h.type === 'check') return nd.toCall < EPS ? nd.acts.find((a) => a.kind === KIND_CALL) || null : null;
  if (h.type === 'call') return to != null && nd.toCall >= EPS ? nd.acts.find((a) => a.kind === KIND_CALL && eq(a.to, to)) || null : null;
  if (h.type === 'raise') return to != null ? nd.acts.find((a) => (a.kind === KIND_RAISE || a.kind === KIND_JAM) && eq(a.to, to)) || null : null;
  return null;
}
function matchNearest(nd, h, u) {
  const to = h.to != null ? h.to / u : null;
  if (h.type === 'fold') return nd.acts.find((a) => a.kind === KIND_FOLD) || null;
  if (h.type === 'check' || h.type === 'call') return nd.acts.find((a) => a.kind === KIND_CALL) || null;
  if (h.type === 'raise') {
    const jam = nd.acts.find((a) => a.kind === KIND_JAM), raises = nd.acts.filter((a) => a.kind === KIND_RAISE);
    if (h.allIn) return jam || raises[raises.length - 1] || null;
    if (!raises.length) return jam || null;
    return raises.reduce((b, a) => (Math.abs(a.to - to) < Math.abs(b.to - to) ? a : b), raises[0]);
  }
  return null;
}
function mismatchReason(m, nd, h, u, L, pos) {
  const opts = nd.acts.map((a) => a.label).join(', ');
  if (h.type === 'raise') {
    if (nd.lvl === 0 && !nd.acts.some((a) => a.kind === KIND_CALL && a.label === 'Check')) {
      const open = nd.acts.find((a) => a.kind === KIND_RAISE);
      if (open && !h.allIn) return pos + ' open size ' + fmtBB(h.to / u) + ' BB not in chart (chart opens ' + fmtBB(open.to) + ' BB)';
    }
    return pos + ' ' + descAct(h, u) + ' not in chart (chart options here: ' + opts + ')';
  }
  if (h.type === 'call' && !nd.acts.some((a) => a.kind === KIND_CALL)) {
    if (nd.lvl === 0) return pos + ' open-limp not in the chart model (only the small blind may limp; chart options here: ' + opts + ')';
    return pos + ' call not in the chart model (at most ' + (L.maxIn || 3) + ' players per pot; cold calls only by a single cold caller or the big blind closing a 3-way pot; chart options here: ' + opts + ')';
  }
  return pos + ' ' + descAct(h, u) + ' not in chart (chart options here: ' + opts + ')';
}
/** Follows the recorded preflop line through a chart tree. mode 'exact' | 'nearest'. */
function walkTree(m, dp, u, L, mode) {
  const n = m.n, idx = seatIndex(dp), P = m.positions, hist = dp.history.filter((h) => h.street === 'preflop');
  const reasons = [], path = [], line = [], mapping = [];
  let id = 0, prevX = -1;
  const posOf = (i) => (dp.seats[i] ? dp.seats[i].position : '?');
  for (const h of hist) {
    const w = idx.get(h.seat), nd = m.nodes[id], pos = posOf(w);
    if (w === undefined) { reasons.push('action ' + h.i + ' by seat ' + h.seat + ', who is not dealt in'); break; }
    if (nd.type === 1 || nd.type === 2) { reasons.push('the chart line ends (' + (nd.type === 1 ? 'everyone else has folded' : 'the pot goes to the flop or is all-in') + ') before ' + pos + ' ' + descAct(h, u)); break; }
    const x = nd.x;
    if (w !== x) {
      if (h.type === 'fold' && between(prevX, w, x, n)) { path.push({ i: h.i, position: pos, chartPosition: P[w], chartSeat: w, tableSeat: h.seat, label: 'Fold', kind: 'fold', toBB: null, auto: 'model-fold' }); continue; }
      const why = between(prevX, w, x, n) ? 'the chart model folds ' + pos + ' here (players who have not entered the pot fold to 3-bets; at most ' + (L.maxIn || 3) + ' players per pot)' : 'the chart expects ' + posOf(x) + ' to act next';
      reasons.push(pos + ' ' + descAct(h, u) + ' not in the chart model: ' + why);
      break;
    }
    if (nd.type === 3) {
      if (h.type !== 'fold') { reasons.push(pos + ' ' + descAct(h, u) + ' not in the chart model (a cold caller facing a squeeze folds in this model)'); break; }
      path.push({ i: h.i, position: pos, chartPosition: P[x], chartSeat: x, tableSeat: h.seat, label: 'Fold', kind: 'fold', toBB: null, auto: 'model-fold' });
      id = nd.child; prevX = x; continue;
    }
    let a = matchExact(nd, h, u);
    if (!a && mode === 'nearest') {
      a = matchNearest(nd, h, u);
      if (a) mapping.push({ what: 'action', i: h.i, position: pos, from: descAct(h, u), to: a.label + (a.kind === KIND_FOLD ? '' : ' (' + fmtBB(a.to) + ' BB)') });
    }
    if (!a) { reasons.push(mismatchReason(m, nd, h, u, L, pos)); break; }
    path.push({ i: h.i, position: pos, chartPosition: P[x], chartSeat: x, tableSeat: h.seat, label: a.label, kind: kindName(a, nd.toCall), toBB: a.kind === KIND_FOLD ? null : round9(a.to) });
    line.push(a.label);
    id = a.child; prevX = x;
  }
  if (reasons.length) return { ok: false, reasons, path, line, mapping };
  const hx = idx.get(dp.hero.seat), nd = m.nodes[id], hpos = dp.hero.position;
  if (nd.type === 3 && nd.x === hx) return { ok: false, reasons: ['the chart model folds ' + hpos + ' here without a decision (a cold caller facing a squeeze folds)'], path, line, mapping };
  if (nd.type !== 0) return { ok: false, reasons: ['the chart line ends before ' + hpos + ' decides (the model folds ' + hpos + ' without a decision)'], path, line, mapping };
  if (nd.x !== hx) {
    const why = between(prevX, hx, nd.x, n) ? 'the chart model folds ' + hpos + ' here without a decision (players who have not entered the pot fold to 3-bets; at most ' + (L.maxIn || 3) + ' players per pot)' : 'the chart\'s next decision is ' + posOf(nd.x) + ', not ' + hpos;
    return { ok: false, reasons: [why], path, line, mapping };
  }
  return { ok: true, id, path, line, mapping, hx };
}

/** Node state of the chart against the decision point (exact): pot, price, hero's stack, every street bet. */
function stateReasons(m, id, dp, u) {
  const nd = m.nodes[id], r = [], x = nd.x;
  if (!eq(nd.pot, dp.pot / u)) r.push('chart pot ' + fmtBB(nd.pot) + ' BB differs from the hand\'s pot ' + fmtBB(dp.pot / u) + ' BB');
  if (!eq(nd.toCall, dp.legal.callAmount / u)) r.push('chart price ' + fmtBB(nd.toCall) + ' BB differs from the hand\'s call amount ' + fmtBB(dp.legal.callAmount / u) + ' BB');
  dp.seats.forEach((s, i) => { if (!eq(nd.cb[i], s.streetBet / u)) r.push('chart bet of ' + s.position + ' ' + fmtBB(nd.cb[i]) + ' BB differs from the hand\'s ' + fmtBB(s.streetBet / u) + ' BB'); });
  const behind = m.stacks[x] - m.dead[x] - nd.cb[x];
  if (!eq(behind, dp.hero.stack / u)) r.push('chart stack behind ' + fmtBB(behind) + ' BB differs from the hand\'s ' + fmtBB(dp.hero.stack / u) + ' BB');
  return r;
}

// ------------------------------------------------------------------ results
function legalFlag(kind, toBB, dp, u) {
  const L = dp.legal, c = toBB == null ? null : toBB * u, ci = c == null ? null : Math.round(c);
  const whole = c == null || Math.abs(c - ci) < 1e-6;
  if (!whole) return { legal: false, toChips: null, why: 'not a whole number of chips (' + c + ')' };
  if (kind === 'fold') return { legal: !!L.canFold, toChips: null };
  if (kind === 'check') return { legal: !!L.canCheck, toChips: null };
  if (kind === 'call') return { legal: !!L.canCall && ci === dp.hero.streetBet + L.callAmount, toChips: ci };
  if (kind === 'all-in') {
    if (ci === dp.hero.streetBet + L.callAmount && !L.canRaise) return { legal: !!L.canCall, toChips: ci };
    return { legal: !!L.canRaise && ci === L.maxRaiseTo, toChips: ci };
  }
  return { legal: !!L.canRaise && ci >= L.fullMinRaiseTo && ci <= L.maxRaiseTo, toChips: ci };
}
function sourceBlock(src, L, n, S, meta, kind) {
  const ex = meta ? (meta.ex != null ? meta.ex : null) : null;
  const sizes = L.type === 'pushfold' ? null : L.type === 'cash' ? sizesCash() : sizes518(S);
  const label = ['EightMax ' + SOLVER.version, L.labelModel, n + '-max ' + (L.ante > 0 ? 'classic ante 0.1 BB per dealt seat' : 'no ante, rake 5% capped at 3 BB'), S + ' BB', 'chip EV']
    .concat(ex != null ? ['exploitability ' + ex + ' bb/hand of the model'] : []).join(' / ');
  return {
    kind, library: L.id, libraryGlobal: 'EM.' + L.global, chartId: L.id + '@' + (L.type === 'cash' ? n + 'max-' : '') + S, depth: S, seats: n,
    model: L.model, modelId: L.modelId, engineModel: L.engineModel, experimental: L.experimental, shownFirst: L.shownFirst,
    file: relFile(L.file), sha256: src._shaOf(L.file), coreFiles: CORE_FILES.map((f) => ({ file: relFile(f), sha256: src._shaOf(f) })),
    exploitability: ex, exploitabilityUnit: 'bb per hand (model game)', meta: meta ? plain(meta) : null,
    config: { n, anteType: L.ante > 0 ? 'classic' : 'none', ante: L.ante, sb: 0.5, bb: 1, stack: S, sizes, rake: L.rake ? plain(L.rake) : null, straddle: false, payoff: 'chip-ev' },
    solver: SOLVER, label, notes: L.notes.map((k) => NOTE[k]),
  };
}
function deepResult(src, L, t, walk, dp, u, opts) {
  const m = t.m, w = m.view(walk.id), hc = handClass(dp.hero.cards), k = hc.index, chk = src._classCheck(k), warnings = [];
  if (chk.name !== hc.name || src._emClassOf(cardId(hc.cards[0]), cardId(hc.cards[1])) !== k) throw new Error('hand class ' + hc.name + ' (' + k + ') != library ' + chk.name);
  const reach = w.reach[k];   // reach 0 is refused by matchLibrary (the stored frequencies would be the codec default, not a strategy)
  const actions = w.actions.map((a, i) => {
    const kind = kindName(a, w.toCall), toBB = kind === 'fold' || kind === 'check' ? null : round9(a.to), lf = legalFlag(kind, toBB, dp, u);
    if (!lf.legal) warnings.push('chart action ' + a.label + ' is not a legal Workbench action here' + (lf.why ? ' (' + lf.why + ')' : ''));
    const q = Math.round(w.freq[i][k] * 63);
    return { index: i, label: a.label, kind, toBB, toChips: lf.toChips, allIn: a.kind === KIND_JAM || (a.kind === KIND_CALL && a.label === 'Call all-in'),
      frequency: w.freq[i][k], q63: q, evBB: i === 0 ? 0 : round9(w.ev[i][k]), rangeFrequency: round9(a.pct / 100), legal: lf.legal };
  });
  const follow = m.follow(walk.line);
  if (follow !== walk.id) throw new Error('library follow(line) gives node ' + follow + ', the walk gave ' + walk.id);
  const out = {
    node: { id: walk.id, line: walk.line.slice(), path: walk.path, actor: { chartSeat: w.x, chartPosition: w.position, tableSeat: dp.hero.seat, position: dp.hero.position },
      potBB: round9(w.pot), toCallBB: round9(w.toCall), level: w.lvl, heroStreetBetBB: round9(m.nodes[walk.id].cb[w.x]), rangePct: round9(w.rangePct),
      actions: actions.map((a) => ({ label: a.label, kind: a.kind, toBB: a.toBB, rangeFrequency: a.rangeFrequency })), matchesRecordedLine: true },
    actions, heroClass: Object.assign(hc, { reach: round9(reach) }),
    aggregate: { scope: 'hero\'s whole range at this node (reach-weighted)', rangePct: round9(w.rangePct), frequencies: actions.map((a) => ({ label: a.label, kind: a.kind, frequency: a.rangeFrequency })) },
    warnings,
  };
  if (opts && opts.includeRange) out.range = { classes: Array.from({ length: 169 }, (_, i) => src._classCheck(i).name), frequency: w.actions.map((a, i) => Array.from(w.freq[i])), evBB: w.actions.map((a, i) => (i === 0 ? new Array(169).fill(0) : Array.from(w.ev[i], round9))), reach: Array.from(w.reach) };
  return out;
}

/** Push/fold: follow the line (folds, one all-in, folds, the hero). */
function walkPushfold(dp, u, S, n) {
  const idx = seatIndex(dp), hist = dp.history.filter((h) => h.street === 'preflop'), L = S - 0.1, reasons = [], line = [], path = [];
  let jammer = -1, caller = -1;
  const f1 = (x) => (Math.round(x * 10) / 10).toString();
  for (const h of hist) {
    const w = idx.get(h.seat), pos = dp.seats[w] ? dp.seats[w].position : '?';
    if (caller >= 0) { reasons.push('after ' + dp.seats[caller].position + ' calls the all-in the push/fold model ends the action (no overcalls); ' + pos + ' ' + descAct(h, u) + ' is not in it'); break; }
    if (h.type === 'fold') { line.push('Fold'); path.push({ i: h.i, position: pos, chartSeat: w, tableSeat: h.seat, label: 'Fold', kind: 'fold', toBB: null }); continue; }
    if (jammer < 0) {
      if (h.type === 'raise' && h.allIn && eq(h.to / u, L)) { jammer = w; line.push('All-in ' + f1(L)); path.push({ i: h.i, position: pos, chartSeat: w, tableSeat: h.seat, label: 'All-in ' + f1(L), kind: 'all-in', toBB: round9(L) }); continue; }
      reasons.push(h.type === 'raise' ? pos + ' raise to ' + fmtBB(h.to / u) + ' BB is not all-in (push/fold model: first in is all-in ' + fmtBB(L) + ' BB or fold)' : pos + ' ' + descAct(h, u) + ' not in the push/fold model (first in is all-in or fold)');
      break;
    }
    if (h.type === 'call' && eq(h.to / u, L)) { caller = w; line.push('Call all-in'); path.push({ i: h.i, position: pos, chartSeat: w, tableSeat: h.seat, label: 'Call all-in', kind: 'call', toBB: round9(L) }); continue; }
    reasons.push(pos + ' ' + descAct(h, u) + ' not in the push/fold model (facing an all-in: call or fold)'); break;
  }
  if (reasons.length) return { ok: false, reasons };
  const hx = idx.get(dp.hero.seat);
  if (caller >= 0) return { ok: false, reasons: ['the push/fold model ends the action at the first call (no overcalls); ' + dp.hero.position + ' faces an all-in and a call'] };
  if (jammer < 0 && hx === n - 1) return { ok: false, reasons: ['the big blind has no first-in decision in the push/fold model'] };
  return { ok: true, jammer, hx, line, path };
}
function pushfoldResult(src, L, pf, walk, dp, u, S, opts) {
  const n = pf.n, hc = handClass(dp.hero.cards), k = hc.index, chk = src._classCheck(k), Lv = S - 0.1, warnings = [];
  if (chk.name !== hc.name || src._emClassOf(cardId(hc.cards[0]), cardId(hc.cards[1])) !== k) throw new Error('hand class ' + hc.name + ' (' + k + ') != library ' + chk.name);
  const first = walk.jammer < 0, r = first ? pf.res.jam[walk.hx] : pf.res.call[walk.jammer][walk.hx], q = first ? pf.jamQ[walk.hx] : pf.callQ[walk.jammer][walk.hx];
  const f1 = (x) => (Math.round(x * 10) / 10).toString();
  const heroBlind = walk.hx === n - 1 ? 1 : walk.hx === n - 2 ? 0.5 : 0;
  const pot = n * 0.1 + 1.5 + (first ? 0 : Lv - (walk.jammer === n - 1 ? 1 : walk.jammer === n - 2 ? 0.5 : 0)), toCall = first ? 1 - heroBlind : Lv - heroBlind;
  const st = [];
  if (!eq(pot, dp.pot / u)) st.push('push/fold pot ' + fmtBB(pot) + ' BB differs from the hand\'s pot ' + fmtBB(dp.pot / u) + ' BB');
  if (!eq(toCall, dp.legal.callAmount / u)) st.push('push/fold price ' + fmtBB(toCall) + ' BB differs from the hand\'s call amount ' + fmtBB(dp.legal.callAmount / u) + ' BB');
  if (st.length) return { ok: false, reasons: st };
  const lbl = first ? ['Fold', 'All-in ' + f1(Lv)] : ['Fold', 'Call all-in'], kinds = first ? ['fold', 'all-in'] : ['fold', 'call'];
  const pct = r.pct / 100;
  const actions = lbl.map((label, i) => {
    const toBB = i === 0 ? null : round9(Lv), lf = legalFlag(kinds[i], toBB, dp, u);
    if (!lf.legal) warnings.push('chart action ' + label + ' is not a legal Workbench action here' + (lf.why ? ' (' + lf.why + ')' : ''));
    const qq = i === 0 ? 63 - q[k] : q[k];
    return { index: i, label, kind: kinds[i], toBB, toChips: lf.toChips, allIn: i === 1, frequency: qq / 63, q63: qq, evBB: i === 0 ? 0 : round9(r.ev[k]), rangeFrequency: round9(i === 0 ? 1 - pct : pct), legal: lf.legal };
  });
  if (first) warnings.push(NOTE.pushfoldMenu);
  const out = {
    node: { id: first ? 'jam:' + walk.hx : 'call:' + walk.jammer + ':' + walk.hx, line: walk.line.slice(), path: walk.path, actor: { chartSeat: walk.hx, chartPosition: src._positions(n)[walk.hx], tableSeat: dp.hero.seat, position: dp.hero.position },
      potBB: round9(pot), toCallBB: round9(toCall), level: first ? 0 : 1, heroStreetBetBB: heroBlind, rangePct: 100,
      actions: actions.map((a) => ({ label: a.label, kind: a.kind, toBB: a.toBB, rangeFrequency: a.rangeFrequency })), matchesRecordedLine: true },
    actions, heroClass: Object.assign(hc, { reach: 1 }),
    aggregate: { scope: 'all hands of hero (the push/fold model has no earlier action of hero)', rangePct: 100, frequencies: actions.map((a) => ({ label: a.label, kind: a.kind, frequency: a.rangeFrequency })) },
    warnings,
  };
  if (opts && opts.includeRange) out.range = { classes: Array.from({ length: 169 }, (_, i) => src._classCheck(i).name), frequency: [Array.from(q, (x) => (63 - x) / 63), Array.from(q, (x) => x / 63)], evBB: [new Array(169).fill(0), Array.from(r.ev, round9)], reach: new Array(169).fill(1) };
  return { ok: true, out };
}
function recordedVsChart(dp, out, u, nd) {
  const ra = dp.recordedAction;
  if (!ra) return null;
  const h = { type: ra.type, to: ra.to, allIn: false };
  let a = null;
  if (nd) { const c = matchExact(nd, h, u); if (c) a = out.actions.find((x) => x.label === c.label) || null; }
  else a = out.actions.find((x) => (ra.type === 'fold' ? x.kind === 'fold' : ra.to != null && x.toBB != null && eq(x.toBB, ra.to / u) && x.kind !== 'fold')) || null;
  return { type: ra.type, toBB: ra.to == null ? null : round9(ra.to / u), inChart: !!a, chartLabel: a ? a.label : null, frequency: a ? a.frequency : null, evBB: a ? a.evBB : null };
}

/** One library against a decision point. mode 'exact' | 'nearest'. */
function matchLibrary(src, L, dp, opts, mode, forced) {
  const u = dp.format.bb, cr = forced ? { reasons: [], depth: forced.depth, n: dp.format.dealtIn } : configReasons(L, dp, opts);
  const reasons = cr.reasons.slice(), checks = [];
  // the line is walked only when the table is the chart's (players, street, game type; a straddle changes the action order)
  const n = cr.n, seatsOk = L.seats.includes(n) && dp.seats.length === n && dp.street === 'preflop' && dp.format.classification === L.classification && !dp.format.straddle && !(dp.straddleSeat >= 0);
  if (!seatsOk) return { ok: false, reasons };
  const exactDepth = cr.depth != null, S = exactDepth ? cr.depth : nearestDepth(L, dp.seats.map((s) => s.startStack / u).reduce((a, b) => a + b, 0) / n);
  const tag = exactDepth ? '' : 'line (checked against the nearest chart depth ' + S + ' BB): ';
  if (L.type === 'pushfold') {
    const pf = src._pushfold(L, S), wk = walkPushfold(dp, u, S, n);
    if (!wk.ok) reasons.push(...wk.reasons.map((x) => tag + x));
    if (reasons.length) return { ok: false, reasons };
    const pr = pushfoldResult(src, L, pf, wk, dp, u, S, opts);
    if (!pr.ok) return { ok: false, reasons: pr.reasons };
    const out = pr.out;
    out.source = sourceBlock(src, L, n, S, pf.meta, mode === 'exact' ? 'precomputed-strategy' : 'approximation');
    out.recordedAction = recordedVsChart(dp, out, u, null);
    return { ok: true, out, ms: pf.ms };
  }
  let t;
  try { t = src._tree(L, n, S, false); } catch (e) { return { ok: false, reasons: reasons.concat(['chart tree could not be built: ' + e.message]), error: true }; }
  const wk = walkTree(t.m, dp, u, L, mode);
  if (!wk.ok) reasons.push(...wk.reasons.map((x) => tag + x));
  if (reasons.length) return { ok: false, reasons, mapping: wk.mapping };
  if (mode === 'exact') { const sr = stateReasons(t.m, wk.id, dp, u); if (sr.length) return { ok: false, reasons: sr }; }
  try { src._tree(L, n, S, true); } catch (e) { return { ok: false, reasons: ['chart data could not be loaded into its tree: ' + e.message], error: true }; }
  const out = deepResult(src, L, t, wk, dp, u, opts);
  // reach 0: the chart has no strategy for the hero's class here (classes that never reach a node are stored as fold): not an answer
  if (!(out.heroClass.reach > 0)) return { ok: false, reasons: [tag + 'hero\'s class ' + out.heroClass.name + ' never reaches this node in the chart (reach 0): the chart holds no strategy for it here (its stored frequencies are the codec default, fold), so no precomputed strategy is given'], reach0: true };
  out.source = sourceBlock(src, L, n, S, t.spec.meta, mode === 'exact' ? 'precomputed-strategy' : 'approximation');
  out.recordedAction = recordedVsChart(dp, out, u, mode === 'exact' ? t.m.nodes[wk.id] : null);
  if (mode !== 'exact') out.mapping = wk.mapping;
  return { ok: true, out, ms: (t.buildMs || 0) + (t.loadMs || 0) };
}

function candidates(dp, opts) {
  if (opts && Array.isArray(opts.libraries) && opts.libraries.length) return opts.libraries.slice();
  const c = dp.format.classification, n = dp.format.dealtIn;
  const all = DEFAULT_LIBRARIES.filter((id) => LIBRARIES[id].classification === c);
  const fit = all.filter((id) => LIBRARIES[id].seats.includes(n));
  return fit.length ? fit : all;
}
const CHECKS_EXACT = (r) => [
  'chart files: SHA-256 and size equal to the pinned EightMax 5.35 files (' + (CORE_FILES.length + 1) + ' files)',
  'players dealt ' + r.source.seats + ' = chart', 'ante, small blind, straddle and rake = chart (' + (r.source.config.anteType === 'classic' ? 'classic ante 0.1 BB per dealt seat' : 'no ante, rake 5% capped at 3 BB, no flop no drop') + ')',
  'all stacks ' + r.source.depth + ' BB = a chart depth', 'every action on the path is a chart action (amounts within 1e-9 BB) and the line is the chart\'s line',
  'the chart node state equals the hand (pot, price, every street bet, hero\'s stack)', 'the chart tree has the expected sizes, model, antes, stacks and root pot',
];

function lookupWith(src, dp, opts) {
  const t0 = process.hrtime.bigint(), o = opts || {};
  try {
    const dpp = dpProblems(dp);
    if (dpp.length) return refusal(CODES.invalidDp, dpp, {}, []);
    const ids = candidates(dp, o), byLibrary = {}, hits = [];
    for (const id of ids) {
      const L = LIBRARIES[id];
      if (!L) { byLibrary[id] = ['unknown chart library']; continue; }
      if (!src.libraries.includes(id)) { byLibrary[id] = ['library not loaded (load it with libraries:[\'' + id + '\'])']; continue; }
      const r = matchLibrary(src, L, dp, o, 'exact');
      if (r.ok) hits.push(r); else byLibrary[id] = r.reasons;
    }
    if (!hits.length) return refusal(CODES.noMatch, null, byLibrary, ids, ms(t0));
    const best = hits[0].out;
    const tc = dp.tournamentContext;
    if (tc && Array.isArray(tc.payouts) && tc.payouts.length) best.warnings.push('the hand has an ICM context (payouts); this chart values chips (chip EV), not prize equity');
    return host(Object.assign({ ok: true, kind: 'precomputed-strategy', exact: true, gtoClaim: false, accuracyVerified: false }, best, {
      checks: CHECKS_EXACT(best),
      alternatives: hits.slice(1).map((h) => ({ library: h.out.source.library, chartId: h.out.source.chartId, model: h.out.source.model, label: h.out.source.label, actions: h.out.actions, aggregate: h.out.aggregate, node: { line: h.out.node.line, id: h.out.node.id } })),
      notMatched: byLibrary, tried: ids, ms: round9(ms(t0)),
    }));
  } catch (e) {
    return refusal(CODES.internal, ['chart lookup failed: ' + e.message], {}, [], ms(t0));
  }
}
function refusal(code, reasons, byLibrary, tried, t) {
  const flat = reasons ? reasons.slice() : [];
  if (!reasons) for (const [id, rs] of Object.entries(byLibrary)) for (const x of rs) flat.push('[' + id + '] ' + x);
  return host({ ok: false, code, kind: 'none', reasons: flat, byLibrary, tried, gtoClaim: false, accuracyVerified: false, ms: t == null ? null : round9(t) });
}

// ------------------------------------------------------------------ approximation (explicit only)
function approximateWith(src, dp, opts) {
  const o = opts || {}, t0 = process.hrtime.bigint();
  if (o.allowApproximation !== true) return refusal(CODES.notAllowed, ['approximate() runs only with allowApproximation:true; lookup() never approximates'], {}, []);
  try {
    const dpp = dpProblems(dp);
    if (dpp.length) return refusal(CODES.invalidDp, dpp, {}, []);
    const f = dp.format, u = f.bb, n = f.dealtIn, reasons = [];
    if (dp.street !== 'preflop') reasons.push('street ' + dp.street + ': the charts cover preflop decisions only (no approximation of a postflop spot)');
    const id = o.library || (f.classification === 'cash' ? 'cash-528' : n === 8 ? '8max-518' : n === 6 ? '6max-518' : null);
    const L = id ? LIBRARIES[id] : null;
    if (!L) reasons.push('players dealt ' + n + ': no chart for this number of players (charts: 8 or 6), not mapped');
    else {
      if (L.type === 'pushfold') reasons.push('approximation maps to the tree charts only (not ' + id + ')');
      if (!L.seats.includes(n)) reasons.push('players dealt ' + n + ' cannot be mapped to ' + id + ' (' + L.seats.join(' or ') + ' dealt)');
      if (L.classification !== f.classification) reasons.push('a ' + f.classification + ' hand is not mapped to a ' + L.classification + ' chart');
      if (f.straddle || dp.straddleSeat >= 0) reasons.push('a straddled hand cannot be mapped (the straddle changes the action order)');
      if (!src.libraries.includes(id)) reasons.push('library ' + id + ' not loaded');
    }
    if (reasons.length) return refusal(CODES.noApprox, reasons, {}, [], ms(t0));
    // the configuration that differs (each is a mapping entry)
    const cr = configReasons(L, dp, o), mapping = [];
    const hero = dp.hero.startStack / u, others = dp.seats.filter((s) => s.seat !== dp.hero.seat).map((s) => s.startStack / u);
    const eff = Math.min(hero, Math.max(...others)), depth = nearestDepth(L, eff);
    for (const r of cr.reasons) if (!/^stack|^stacks/.test(r)) mapping.push({ what: 'configuration', from: r, to: 'the chart\'s value' });
    if (cr.depth == null || cr.depth !== depth) mapping.push({ what: 'stack', from: cr.starts.map(fmtBB).join(', ') + ' BB (effective ' + fmtBB(eff) + ' BB)', to: depth + ' BB (nearest chart depth)' });
    const r = matchLibrary(src, L, dp, o, 'nearest', { depth });
    if (!r.ok) return refusal(CODES.noApprox, r.reasons.map((x) => 'cannot map: ' + x), {}, [], ms(t0));
    const out = r.out;
    out.source.kind = 'approximation';
    out.node.matchesRecordedLine = out.mapping.length === 0;
    const all = mapping.concat(out.mapping);
    out.warnings.unshift('APPROXIMATION: the chart answers a nearby situation, not this hand (' + all.length + ' mapped item' + (all.length === 1 ? '' : 's') + ')');
    delete out.mapping;
    return host(Object.assign({ ok: true, kind: 'approximation', exact: false, gtoClaim: false, accuracyVerified: false }, out, {
      approximation: { library: id, depth, mapping: all, rule: 'depth = the chart depth nearest to the effective stack (ties: the smaller); each off-chart action = the chart action of the same kind with the nearest amount (an all-in maps to the chart all-in)' },
      ms: round9(ms(t0)),
    }));
  } catch (e) { return refusal(CODES.internal, ['approximation failed: ' + e.message], {}, [], ms(t0)); }
}

// ------------------------------------------------------------------ coverage (what the pinned libraries can answer exactly)
function coverageWith(src, opts) {
  const o = opts || {}, ids = o.libraries || src.libraries, rows = [];
  for (const id of ids) {
    const L = LIBRARIES[id];
    for (const n of L.seats) for (const S of L.depths) {
      const t0 = process.hrtime.bigint();
      if (L.type === 'pushfold') {
        const pf = src._pushfold(L, S), P = src._positions(n);
        rows.push({ library: id, file: relFile(L.file), sha256: src._shaOf(L.file), type: L.type, classification: L.classification, n, depth: S, model: L.model, experimental: L.experimental, shownFirst: L.shownFirst,
          exploitability: pf.meta.ex, iterations: pf.meta.it, decisions: (n - 1) + n * (n - 1) / 2, positions: P,
          lines: { firstInJam: P.slice(0, n - 1), callVsJam: (n - 1) * n / 2 }, ms: round9(ms(t0)) });
        continue;
      }
      const t = src._tree(L, n, S, false), m = t.m;
      if (o.load !== false) { m.load(unrle(t.spec.data, t.spec.alph)); t.dataChecked = true; }
      const P = m.positions, byPos = {}, byLevel = [0, 0, 0, 0, 0], term = { foldOut: 0, flopHU: 0, flop3: 0, flop4: 0, allIn: 0 };
      const facing = { unopened: 0, vsLimp: 0, vsOpen: 0, vs3bet: 0, vs4bet: 0, vs5bet: 0 };
      for (const nd of m.nodes) {
        if (nd.type === 0) {
          byPos[P[nd.x]] = (byPos[P[nd.x]] || 0) + 1; byLevel[Math.min(nd.lvl, 4)]++;
          if (nd.lvl === 0) { if (nd.acts.some((a) => a.label === 'Check')) facing.vsLimp++; else facing.unopened++; }
          else facing[['', 'vsOpen', 'vs3bet', 'vs4bet', 'vs5bet'][Math.min(nd.lvl, 4)]]++;
        } else if (nd.type === 1) term.foldOut++;
        else if (nd.type === 2) { if (nd.allIn) term.allIn++; else if (nd.players.length === 2) term.flopHU++; else if (nd.players.length === 3) term.flop3++; else term.flop4++; }
      }
      // standard spots: first in from every position; the big blind facing a single open of every position
      const firstIn = [], bbVsOpen = [];
      for (let i = 0; i < n - 1; i++) {
        const fold = Array(i).fill('Fold'), id0 = m.follow(fold), v = id0 >= 0 ? m.nodes[id0] : null;
        if (!v || v.type !== 0) continue;
        firstIn.push(P[i] + ': ' + v.acts.map((a) => a.label).join(' | '));
        const open = v.acts.find((a) => a.kind === KIND_RAISE) || v.acts.find((a) => a.kind === KIND_JAM);
        if (!open) continue;
        const bbId = m.follow(fold.concat([open.label], Array(n - 2 - i).fill('Fold')));
        if (bbId >= 0 && m.nodes[bbId].type === 0 && m.nodes[bbId].x === n - 1) bbVsOpen.push('BB vs ' + P[i] + ' ' + open.label + ': ' + m.nodes[bbId].acts.map((a) => a.label).join(' | '));
      }
      rows.push({ library: id, file: relFile(L.file), sha256: src._shaOf(L.file), type: L.type, classification: L.classification, n, depth: S, model: L.model, experimental: L.experimental, shownFirst: L.shownFirst,
        exploitability: t.spec.meta.ex != null ? t.spec.meta.ex : null, iterations: t.spec.meta.it != null ? t.spec.meta.it : t.spec.meta.iterations,
        nodes: m.nodes.length, decisions: m.decisions, positions: plain(P), sizes: plain(m.sizes), maxIn: m.maxIn, rootPot: round9(m.nodes[0].pot),
        decisionsByPosition: byPos, decisionsByLevel: byLevel, facing, terminals: term, firstIn, bbVsOpen, dataFits: !!t.dataChecked, ms: round9(ms(t0)) });
      if (!o.keepTrees) src._dropTree && src._dropTree(t.key);
    }
  }
  return host({ ok: true, solver: SOLVER, files: src.files, rows });
}

// ------------------------------------------------------------------ module-level default source
const cache = new Map();
function sourceFor(opts) {
  const o = opts || {}, ids = o.libraries ? [...new Set([...DEFAULT_LIBRARIES, ...o.libraries.filter((x) => LIBRARIES[x])])] : DEFAULT_LIBRARIES.slice();
  const key = JSON.stringify([o.root || APP_ROOT, o.webDir || null, ids]);
  if (!cache.has(key)) cache.set(key, load({ root: o.root, webDir: o.webDir, libraries: ids }));
  return cache.get(key);
}
/** lookup(dp, {root, webDir, libraries, payoff, includeRange}) with a cached source. Never throws. */
function lookup(dp, opts) { const s = sourceFor(opts); return s.ok ? s.lookup(dp, opts) : Object.assign({}, s); }
/** approximate(dp, {allowApproximation:true, library}) with a cached source. Never throws. */
function approximate(dp, opts) { if (!opts || opts.allowApproximation !== true) return refusal(CODES.notAllowed, ['approximate() runs only with allowApproximation:true; lookup() never approximates'], {}, []); const s = sourceFor(opts); return s.ok ? s.approximate(dp, opts) : Object.assign({}, s); }

module.exports = Object.freeze({
  CODES, SOLVER, PINNED_FILES, CORE_FILES, LIBRARIES, DEFAULT_LIBRARIES, WEB_DIR, IDENTITY_FILE, APP_ROOT, MAX_TREES,
  load, lookup, approximate, handClass, unrle, sizes518, sizesCash, identityProblems, fmtBB,
});
