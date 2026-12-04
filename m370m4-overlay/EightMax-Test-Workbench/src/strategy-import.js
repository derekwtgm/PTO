/* EightMax Test Workbench 0.37.0 Milestone 4: offline strategy import and inspection.
 *
 * Reads strategy data an EightMax engine wrote and turns it into one inspection document (schema "eightmax-strategy-inspection") that the
 * Engine Management panel shows and strategy-validate.js checks. Every reader is independent of the engine's code (written from the
 * formats' documentation, native/MW-PROTOCOL.md, and checked against the engine's own node queries in the tests).
 *
 *   format id                       reader
 *   eightmax-study-result-v1        full: decision, positions, stacks, hand, board, actions with sizes, frequencies, EVs, intervals,
 *                                   budgets (convergence), tolerance, quality, statistical warnings, completion
 *   eightmax-native-state-emmw4/c4  full structure: header, CRC32, betting states, rows (regrets and average-strategy weights). Hole cards
 *                                   and ranges need the study's spec (spec protocol 4/5 JSON, given as the companion file); bet amounts and
 *                                   action names are NOT stored in a state (action slots only) and are reported as unavailable
 *   eightmax-study-fixture-v1       full: table, positions, stacks, ranges (parsed and cross-checked with the native spec), bet sizes,
 *                                   utility, decision and legal actions. A fixture defines a study; it holds no strategy
 *   eightmax-study-checkpoint-v1    manifest: identity, status, plan, jobs; bodySha256 verified
 *   eightmax-analytics-1            convergence evaluations (NashConv or its bounds), trend, stop reason, limitations
 *   eightmax-training-v1            EMCP36 envelope: block hashes verified, metadata, inner native checkpoint recognised (not decoded)
 *   eightmax-native-state-legacy,   recognised by magic and reported as not decoded by this release
 *   eightmax-compressed-state-emz1
 *   eightmax-native-spec            the spec protocol 4/5 study definition (companion of a state)
 *
 * RULES: the original bytes are never changed (the inspection records their SHA-256 and size; tools/strategy-import-0370m4.cjs copies
 * originals byte for byte and verifies the copy). Missing information is reported as missing - nothing is approximated or filled in.
 * Pure: no file system, network or timers; SHA-256 is injected (crypto.subtle in the page, node:crypto in tools and tests).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WorkbenchStrategyImport = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SCHEMA = 'eightmax-strategy-inspection', SCHEMA_VERSION = 1, READER_VERSION = '0.37.0-m4-1';
  const RANKS = '23456789TJQKA', SUITS = 'cdhs';
  const AVAILABILITY_ITEMS = Object.freeze(['preflop', 'postflop', 'positions', 'stacks', 'ranges', 'frequencies', 'expectedValues', 'betSizes', 'boards', 'multiway', 'icm', 'cash', 'convergence', 'validation']);
  const STREET_BY_LEN = Object.freeze({ 0: 'preflop', 3: 'flop', 4: 'turn', 5: 'river' });
  const SIZE_KINDS = Object.freeze({ 0: 'all-in', 1: 'geometric', 2: 'pot fraction', 3: 'raise multiple', 4: 'absolute (BB)' });
  const LEGACY_MAGICS = Object.freeze(['EMMW1', 'EMMW3', 'EMMWG', 'EMMC1', 'EMMC3', 'EMMCG']);
  class ImportError extends Error { constructor(code, message) { super(message); this.name = 'ImportError'; this.code = code; } }

  const cardName = (id) => Number.isInteger(id) && id >= 0 && id < 52 ? RANKS[id >> 2] + SUITS[id & 3] : null;
  function parseCard(s) { if (typeof s !== 'string' || s.length !== 2) return null; const r = RANKS.indexOf(s[0].toUpperCase()), u = SUITS.indexOf(s[1].toLowerCase()); return r < 0 || u < 0 ? null : r * 4 + u; }
  function parseCards(s) { if (typeof s !== 'string') return null; const t = s.replace(/\s+/g, ''); if (t.length % 2) return null; const out = []; for (let i = 0; i < t.length; i += 2) { const c = parseCard(t.slice(i, i + 2)); if (c === null) return null; out.push(c); } return out; }
  /**
   * Range text in the ENGINE'S OWN notation (mirrors EightMax source/web/lib_cards.js parseRange and lib_river.js, read-only reference):
   * tokens separated by spaces, commas or semicolons; "random" / "any"; exact combinations ("AsKd"); pairs ("TT", "22+", "TT-77");
   * suited / offsuit classes ("AKs", "KQo", "AK", "A5s+", "A5s-A2s", "KTo-K7o"); an optional weight after ":" (a value above 1 is a
   * percentage; capped at 1). A later token OVERWRITES the weight an earlier token gave a combination. Weights are kept in single
   * precision as the engine stores them. The engine's hand list keeps every combination with weight > 0 that does not use a board card,
   * in its combination order; so does this function (pass the board). Returns { combos: [{cards, weight}], errors, repeated }.
   * "repeated" lists exact combinations written explicitly more than once (a duplicate record in the text).
   */
  const GR = 'AKQJT98765432';
  let PAIR_INDEX = null, CLASS_OF = null;
  function comboTables() {
    if (PAIR_INDEX) return;
    PAIR_INDEX = new Int16Array(52 * 52).fill(-1); CLASS_OF = []; const C = [];
    let k = 0; for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) { PAIR_INDEX[a * 52 + b] = k; PAIR_INDEX[b * 52 + a] = k; C.push([a, b]); k++; }
    const classOf = (c1, c2) => { let r1 = c1 >> 2, r2 = c2 >> 2; const suited = (c1 & 3) === (c2 & 3); if (r1 < r2) { const t = r1; r1 = r2; r2 = t; } const hi = 12 - r1, lo = 12 - r2; if (r1 === r2) return hi * 13 + hi; return suited ? hi * 13 + lo : lo * 13 + hi; };
    for (let c = 0; c < 169; c++) CLASS_OF.push([]); C.forEach(([a, b], i) => CLASS_OF[classOf(a, b)].push(i)); comboTables.C = C;
  }
  function parseRangeText(text, board) {
    comboTables();
    const errors = [], w = new Float32Array(1326), explicit = new Map(), repeated = [];
    const gi = (ch) => GR.indexOf(ch.toUpperCase()), setClass = (cls, val) => { for (const i of CLASS_OF[cls]) w[i] = val; };
    const apply = (tok, val) => {
      if (/^(random|any)$/i.test(tok)) { w.fill(val); return; }
      let m = /^([2-9TJQKA][cdhs])([2-9TJQKA][cdhs])$/i.exec(tok);
      if (m) { const a = parseCard(m[1]), b = parseCard(m[2]); if (a === null || b === null || a === b) throw new Error('"' + tok + '" is not a valid combination'); const i = PAIR_INDEX[a * 52 + b]; if (explicit.has(i)) repeated.push(tok); explicit.set(i, tok); w[i] = val; return; }
      m = /^([2-9TJQKA])([2-9TJQKA])([so]?)-([2-9TJQKA])([2-9TJQKA])([so]?)$/i.exec(tok);
      if (m) {
        const a1 = gi(m[1]), a2 = gi(m[2]), b1 = gi(m[4]), b2 = gi(m[5]), su = (m[3] || m[6] || '').toLowerCase();
        if (a1 === a2 && b1 === b2) { for (let r = Math.min(a1, b1); r <= Math.max(a1, b1); r++) setClass(r * 13 + r, val); return; }
        const hiA = Math.min(a1, a2), loA = Math.max(a1, a2), hiB = Math.min(b1, b2), loB = Math.max(b1, b2);
        if (hiA === loA || hiB === loB) throw new Error('"' + tok + '" is not a valid range');
        const list = [];
        if (hiA === hiB) { for (let k = Math.min(loA, loB); k <= Math.max(loA, loB); k++) if (k > hiA) list.push([hiA, k]); }
        else if (loA - hiA === loB - hiB) { const g = loA - hiA; for (let h = Math.min(hiA, hiB); h <= Math.max(hiA, hiB); h++) list.push([h, h + g]); }
        else throw new Error('"' + tok + '" is not a valid range');
        for (const [h, l] of list) { if (su !== 'o') setClass(h * 13 + l, val); if (su !== 's') setClass(l * 13 + h, val); }
        return;
      }
      m = /^([2-9TJQKA])([2-9TJQKA])([so]?)(\+?)$/i.exec(tok);
      if (m) {
        const a = gi(m[1]), b = gi(m[2]), su = m[3].toLowerCase(), plus = m[4] === '+';
        if (a === b) { if (su) throw new Error('"' + tok + '": pairs have no suit'); if (plus) for (let r = 0; r <= a; r++) setClass(r * 13 + r, val); else setClass(a * 13 + a, val); return; }
        const hi = Math.min(a, b), lo = Math.max(a, b), ks = plus ? Array.from({ length: lo - hi }, (_, t) => hi + 1 + t) : [lo];
        for (const k of ks) { if (su !== 'o') setClass(hi * 13 + k, val); if (su !== 's') setClass(k * 13 + hi, val); }
        return;
      }
      throw new Error('"' + tok + '" could not be read');
    };
    if (typeof text !== 'string' || !text.trim()) return { combos: [], errors: ['empty range'], repeated };
    for (const t0 of text.split(/[\s,;]+/).filter(Boolean)) {
      let tok = t0, val = 1; const ci = tok.indexOf(':');
      if (ci >= 0) { val = parseFloat(tok.slice(ci + 1)); if (!(val >= 0)) { errors.push('"' + t0 + '" has an invalid weight'); continue; } if (val > 1) val /= 100; if (val > 1) val = 1; tok = tok.slice(0, ci); }
      try { apply(tok, val); } catch (e) { errors.push(e.message); }
    }
    const blocked = new Set(Array.isArray(board) ? board : []), combos = [];
    comboTables.C.forEach(([a, b], i) => { if (w[i] > 0 && !blocked.has(a) && !blocked.has(b)) combos.push({ cards: [a, b], weight: w[i] }); });
    return { combos, errors, repeated };
  }

  let CRC_TABLE = null;
  function crc32(bytes) { if (!CRC_TABLE) { CRC_TABLE = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC_TABLE[n] = c >>> 0; } } let c = 0xffffffff; for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8); return ((c ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0'); }
  const td = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8', { fatal: false }) : null;
  const utf8 = (b) => td ? td.decode(b) : Buffer.from(b).toString('utf8');
  const ascii = (b, a, n) => { let s = ''; for (let i = a; i < a + n && i < b.length; i++) s += String.fromCharCode(b[i]); return s; };
  const toBytes = (x) => x instanceof Uint8Array ? x : (typeof x === 'string' ? (typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(x) : new Uint8Array(Buffer.from(x))) : new Uint8Array(x));

  /** Identify a file's format from its first bytes and, for JSON, its format / schema field. Returns { formatId, magic, json, error }. */
  function detect(bytes, name = '') {
    const b = toBytes(bytes), m5 = ascii(b, 0, 5), m8 = ascii(b, 0, 8);
    if (m5 === 'EMMW4') return { formatId: 'eightmax-native-state-emmw4', magic: 'EMMW4' };
    if (m5 === 'EMMC4') return { formatId: 'eightmax-native-state-emmc4', magic: 'EMMC4' };
    if (LEGACY_MAGICS.includes(m5)) return { formatId: 'eightmax-native-state-legacy', magic: m5 };
    if (ascii(b, 0, 4) === 'EMZ1') return { formatId: 'eightmax-compressed-state-emz1', magic: 'EMZ1' };
    if (m8 === 'EMCP36\r\n') return { formatId: 'eightmax-training-v1', magic: 'EMCP36' };
    let i = 0; while (i < b.length && (b[i] === 0x20 || b[i] === 0x0a || b[i] === 0x0d || b[i] === 0x09 || b[i] === 0xef || b[i] === 0xbb || b[i] === 0xbf)) i++;
    if (b[i] === 0x7b) {
      let j; try { j = JSON.parse(utf8(b)); } catch (e) { return { formatId: null, error: { code: 'corrupted-json', message: (name || 'The file') + ' starts like JSON but does not parse: ' + e.message } }; }
      if (j && j.format === 'EightMax study result') return { formatId: 'eightmax-study-result-v1', json: j, version: j.formatVersion };
      if (j && j.format === 'EightMax study fixture') return { formatId: 'eightmax-study-fixture-v1', json: j, version: j.formatVersion };
      if (j && j.format === 'EightMax study checkpoint') return { formatId: 'eightmax-study-checkpoint-v1', json: j, version: j.formatVersion };
      if (j && j.format === 'EightMax training') return { formatId: 'eightmax-training-v1', json: j, version: j.version };
      if (j && j.schema === 'eightmax-analytics/1') return { formatId: 'eightmax-analytics-1', json: j, version: 1 };
      if (j && typeof j.schema === 'string' && /^eightmax-analytics\//.test(j.schema)) return { formatId: null, json: j, error: { code: 'unsupported-format-version', message: 'Analytics schema ' + j.schema + ' is not supported (supported: eightmax-analytics/1)' } };
      if (j && (j.protocol === 4 || j.protocol === 5) && Array.isArray(j.hands) && j.rules) return { formatId: 'eightmax-native-spec', json: j, version: j.protocol };
      if (j && typeof j.format === 'string' && /^EightMax /.test(j.format)) return { formatId: null, json: j, error: { code: 'unsupported-format', message: 'EightMax format "' + j.format + '" has no reader in this release' } };
      return { formatId: null, json: j, error: { code: 'unrecognised-file', message: (name || 'The file') + ' is JSON but not an EightMax strategy format' } };
    }
    return { formatId: null, error: { code: 'unrecognised-file', message: (name || 'The file') + ' is not a recognised EightMax strategy file (magic "' + m5.replace(/[^\x20-\x7e]/g, '.') + '")' } };
  }

  const avail = (status, detail) => ({ status, detail });   // status: available | partial | not-in-file | needs-companion | not-decoded | not-applicable
  function blank(formatId, original) {
    const a = {}; for (const k of AVAILABILITY_ITEMS) a[k] = avail('not-in-file', 'Not recorded in this file');
    return { schema: SCHEMA, schemaVersion: SCHEMA_VERSION, readerVersion: READER_VERSION, formatId, original, engine: { version: null, build: null, source: 'not-recorded' }, game: {}, content: {}, records: [], availability: a, parseIssues: [], decoded: false };
  }

  // ---------------- study result v1 ----------------
  function readStudyResult(j, out) {
    out.decoded = true;
    out.formatVersion = j.formatVersion;
    if (j.formatVersion !== 1) { out.parseIssues.push({ code: 'unsupported-format-version', message: 'Study result format version ' + j.formatVersion + ' (supported: 1)' }); out.decoded = false; return; }
    out.engine = { version: j.version || null, build: j.build || null, source: 'file', calculationVersion: j.calculationVersion || null };
    const fx = j.fixture || {}, d = fx.description || {};
    const variants = Array.isArray(j.variants) ? j.variants : [];
    const firstDecision = variants[0] && variants[0].decision || {};
    const stacks = d.stacksBB && typeof d.stacksBB === 'object' ? d.stacksBB : null;
    const util = d.utility || (variants[0] && variants[0].utility) || {};
    out.game = { players: stacks ? Object.keys(stacks).length : null, positions: stacks ? Object.keys(stacks) : null, stacksBB: stacks, effectiveStacksBB: d.effectiveStacksBB ?? null,
      heroSeat: d.heroSeat ?? null, heroPosition: d.heroPosition || null, heroHand: d.heroHand || null, board: typeof d.board === 'string' ? d.board : null, utility: util.model || null,
      table: fx.table || null, payouts: d.payouts || null, betSizes: d.betSizes || null, legalActions: d.legalActions || null, actionHistory: d.actionHistory || null, abstraction: d.abstraction || null, street: firstDecision.street || null };
    out.content = { fixtureId: fx.id || null, title: fx.title || null, completion: j.completion || null, tolerance: j.tolerance || null, uncertainty: j.uncertainty ? { method: j.uncertainty.method || null } : null,
      statisticalWarnings: Array.isArray(j.statisticalWarnings) ? j.statisticalWarnings : [], run: j.run ? { seeds: j.run.seeds, budgetsDeals: j.run.budgetsDeals, preset: j.run.preset, preliminary: j.run.preliminary } : null, variants: [] };
    for (const v of variants) {
      const dec = v.decision || {}, budgets = Array.isArray(v.budgets) ? v.budgets : [];
      const vs = { name: v.name, change: v.change || '', utility: v.utility || null, decision: { seat: dec.seat, seatName: dec.seatName, hand: dec.hand, board: dec.board, street: dec.street, potBB: dec.potBB, toCallBB: dec.toCallBB, behindBB: dec.behindBB, committedBB: dec.committedBB, history: dec.history, actions: dec.actions, stateId: dec.stateId, path: dec.path },
        budgets: budgets.map((b) => ({ budgetDeals: b.budgetDeals, complete: b.complete, seeds: b.seeds, completedSeeds: b.completedSeeds, meetsTolerance: b.meetsTolerance, verdict: b.verdict, verdictText: b.verdictText, bestAction: b.bestAction ?? null, quality: b.quality ? { mean: b.quality.mean, ci95: b.quality.ci95, kind: b.quality.kind || null } : null,
          actions: (b.actions || []).map((a) => ({ label: a.label, frequency: a.frequency ? { mean: a.frequency.mean, sd: a.frequency.sdAcrossSeeds, ci95: a.frequency.ci95, n: a.frequency.n, min: a.frequency.min, max: a.frequency.max } : null, ev: a.ev ? { mean: a.ev.mean, sd: a.ev.sdAcrossSeeds, ci95: a.ev.ci95, n: a.ev.n } : null })) })),
        firstBudgetMeetingTolerance: v.firstBudgetMeetingTolerance ?? null, lastCompleteBudget: v.lastCompleteBudget ?? null, qualityMetric: v.qualityMetric ? { kind: v.qualityMetric.kind, unit: v.qualityMetric.unit, name: v.qualityMetric.name } : null, toleranceSummary: v.toleranceSummary || null };
      out.content.variants.push(vs);
      for (const b of vs.budgets) out.records.push({ variant: v.name, budgetDeals: b.budgetDeals, node: { stateId: dec.stateId ?? null, path: dec.path || null, street: dec.street || null, board: dec.board || [], actor: dec.seat, seatName: dec.seatName || null },
        hand: { text: dec.hand || null, cards: parseCards(dec.hand || '') }, actions: (dec.actions || []).map((a) => ({ slot: a.slot, label: a.label, name: a.name, toBB: a.to })),
        frequencies: b.actions.map((a) => a.frequency ? a.frequency.mean : null), evs: b.actions.map((a) => a.ev ? a.ev.mean : null), labels: b.actions.map((a) => a.label), complete: b.complete });
    }
    const A = out.availability, streets = new Set(variants.map((v) => v.decision && v.decision.street).filter(Boolean));
    A.preflop = streets.has('preflop') ? avail('available', 'Preflop decision') : avail('not-applicable', 'The study starts on the ' + [...streets].join('/'));
    A.postflop = [...streets].some((s) => s !== 'preflop') ? avail('available', [...streets].filter((s) => s !== 'preflop').join(', ') + ' decision') : avail('not-applicable', 'Preflop study');
    A.positions = stacks ? avail('available', Object.keys(stacks).join(', ')) : avail('not-in-file', 'No positions in the fixture description');
    A.stacks = stacks ? avail('available', Object.entries(stacks).map(([k, v]) => k + ' ' + v).join(', ') + ' BB') : avail('not-in-file', 'No stacks');
    A.ranges = d.rangeWeights ? avail('partial', 'Described in text only (' + String(d.rangeWeights).slice(0, 80) + '); the combination lists are in the fixture (.emfix.json)') : avail('needs-companion', 'Ranges are in the study fixture, not in the result');
    A.frequencies = avail('partial', 'Hero hand only: mean average-strategy frequency per action across seeds, with 95% intervals, per budget. Other hands are not in a study result.');
    A.expectedValues = out.records.some((r) => r.evs.some((x) => typeof x === 'number')) ? avail('partial', 'Hero hand only, per action, in ' + (util.unit || 'BB')) : avail('not-in-file', 'No EVs');
    A.betSizes = variants.some((v) => v.decision && Array.isArray(v.decision.actions) && v.decision.actions.some((a) => typeof a.to === 'number')) ? avail('available', 'Action amounts ("to", BB) of the decision; the full size menu is described in text (betSizes)') : avail('not-in-file', 'No sizes');
    A.boards = d.board && d.board !== 'none (preflop)' ? avail('available', d.board) : avail('not-applicable', 'Preflop (no board)');
    A.multiway = out.game.players > 2 ? avail('available', out.game.players + ' players') : avail('not-applicable', 'Heads-up');
    A.icm = variants.some((v) => v.utility && v.utility.model === 'icm') ? avail('available', 'ICM utility' + (d.payouts ? ' (payouts ' + (d.payouts.places || []).join('/') + ')' : '')) : avail('not-applicable', 'Utility ' + (util.model || 'unknown'));
    A.cash = variants.some((v) => v.utility && /cash/.test(v.utility.model || '')) ? avail('available', 'Cash utility') : avail('not-applicable', 'Tournament study');
    A.convergence = avail('available', 'Budgets ' + (j.run && j.run.budgetsDeals || []).join(', ') + ' deals; tolerance, quality and verdict per budget');
    A.validation = avail('available', 'Completion "' + (j.completion && j.completion.status) + '"; ' + out.content.statisticalWarnings.length + ' statistical warning(s)');
  }

  // ---------------- native states EMMW4 / EMMC4 ----------------
  function readNativeState(b, out, spec) {
    const issues = out.parseIssues, issue = (code, message) => issues.push({ code, message });
    const magic = ascii(b, 0, 5), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    out.content = { magic, header: null, crc: null, states: [], rowCount: 0, trailingBytes: 0, truncated: false };
    if (b.length < 16 || ascii(b, 5, 3) !== '\0\0\0') { issue('corrupted-state', 'The state is too short or its magic is damaged'); out.content.truncated = true; return; }
    const hl = dv.getUint32(8, true);
    if (12 + hl > b.length) { issue('truncated-state', 'The header length ' + hl + ' runs past the end of the file'); out.content.truncated = true; return; }
    let h; try { h = JSON.parse(utf8(b.subarray(12, 12 + hl))); } catch (e) { issue('corrupted-state', 'The state header is not JSON: ' + e.message); return; }
    out.content.header = h;
    const body = b.subarray(12 + hl), crc = crc32(body);
    out.content.crc = { stored: h.rowCrc32 || null, computed: crc, ok: !!h.rowCrc32 && h.rowCrc32 === crc };
    if (!h.rowCrc32) issue('no-checksum', 'The header has no rowCrc32');
    else if (h.rowCrc32 !== crc) issue('checksum-mismatch', 'CRC32 of the states and rows is ' + crc + ', the header says ' + h.rowCrc32 + ' (the file is damaged or was modified)');
    let o = 12 + hl; const need = (n) => { if (o + n > b.length) { out.content.truncated = true; return false; } return true; };
    if (!need(4)) { issue('truncated-state', 'No state count'); return; }
    const sc = dv.getUint32(o, true); o += 4;
    if (sc > 50000000 || !need(sc * 9)) { issue('truncated-state', 'The state table (' + sc + ' states) runs past the end of the file'); out.content.truncated = true; return; }
    const states = new Array(sc);
    for (let i = 0; i < sc; i++, o += 9) states[i] = { id: i, parent: dv.getUint32(o, true), slot: b[o + 4], kind: b[o + 5], actor: b[o + 6], streetLen: b[o + 7], actions: b[o + 8] };
    out.content.states = states;
    if (!need(4)) { issue('truncated-state', 'No row count'); return; }
    const rc = dv.getUint32(o, true); o += 4; out.content.rowCount = rc;
    const rows = []; let truncated = false;
    for (let r = 0; r < rc; r++) {
      if (!need(12)) { truncated = true; break; }
      const st = dv.getUint32(o, true), hi = dv.getUint16(o + 4, true), pub = [b[o + 6], b[o + 7], b[o + 8], b[o + 9], b[o + 10]], k = b[o + 11]; o += 12;
      if (!need(16 * k)) { truncated = true; break; }
      const regrets = [], weights = []; for (let a = 0; a < k; a++, o += 8) regrets.push(dv.getFloat64(o, true)); for (let a = 0; a < k; a++, o += 8) weights.push(dv.getFloat64(o, true));
      rows.push({ state: st, handIndex: hi, publicCards: pub, k, regrets, weights });
    }
    if (truncated) { issue('truncated-state', 'Only ' + rows.length + ' of ' + rc + ' rows are complete: the file is truncated'); out.content.truncated = true; }
    out.content.trailingBytes = b.length - o; if (o < b.length) issue('trailing-bytes', (b.length - o) + ' unexpected byte(s) after the last row');
    out.content.rows = rows; out.decoded = true;
    out.engine = { version: null, build: null, source: 'not-recorded', note: 'Native state files record no engine version or build (the 5.24 and 5.25 engines write identical bytes for the same study). Identify the engine from the study result, the checkpoint manifest or the engine folder.' };
    out.game = { cash: magic === 'EMMC4', payoffModel: h.payoffModel || (magic === 'EMMC4' ? 'cash (unspecified)' : null), specProtocol: h.specProtocol ?? null, iterations: h.iterations ?? null, trainingDeals: h.trainingDeals ?? null, studyId: h.studyId || null };
    // spec (companion): seats, ranges, board, rules
    let sp = null;
    if (spec) {
      sp = spec; Object.defineProperty(out, '_spec', { value: spec, enumerable: false });
      if (sp.studyId && h.studyId && sp.studyId !== h.studyId) issue('spec-mismatch', 'The companion spec belongs to study ' + sp.studyId + ', the state to ' + h.studyId);
      out.game.players = sp.n; out.game.board = Array.isArray(sp.board) ? sp.board.map(cardName) : null; out.game.stacksBB = sp.rules && sp.rules.stacks; out.game.ownAnte = sp.rules && sp.rules.ownAnte; out.game.posted = sp.rules && sp.rules.posted;
      out.game.icm = !!sp.icm; out.game.rake = sp.cash && sp.cash.rake || null; out.game.straddle = sp.cash && sp.cash.straddle || null; out.game.sizes = sp.rules && sp.rules.sizes ? describeSizes(sp.rules.sizes) : null;
      out.game.rangeSizes = Array.isArray(sp.hands) ? sp.hands.map((hs) => hs.length) : null;
    }
    const pathOf = (i) => { const p = []; let s = states[i], guard = 0; while (s && s.parent !== 0xffffffff && guard++ < 10000) { p.unshift(s.slot === 7 ? 'next-street' : s.slot); s = states[s.parent]; } return p; };
    for (const r of rows) {
      const s = states[r.state], tot = r.weights.reduce((a, x) => a + (x > 0 ? x : 0), 0);
      const hs = sp && s && Array.isArray(sp.hands) && sp.hands[s.actor] ? sp.hands[s.actor][r.handIndex] : null;
      out.records.push({ node: { stateId: r.state, path: s ? pathOf(r.state) : null, street: s ? STREET_BY_LEN[s.streetLen] || null : null, board: r.publicCards.filter((c) => c > 0).map((c) => c - 1), actor: s ? s.actor : null },
        hand: { index: r.handIndex, cards: hs ? [hs[1], hs[2]] : null, weight: hs ? hs[3] : null }, actions: Array.from({ length: r.k }, (_, a) => ({ slot: a, label: 'slot ' + a, toBB: null })),
        frequencies: tot > 0 ? r.weights.map((x) => x / tot) : null, weightSum: tot, evs: null });
    }
    const A = out.availability, lens = new Set(states.map((s) => s.streetLen));
    A.preflop = lens.has(0) ? avail('available', 'Preflop states') : avail('not-applicable', 'No preflop states');
    A.postflop = [...lens].some((l) => l > 0) ? avail('available', [...lens].filter((l) => l > 0).map((l) => STREET_BY_LEN[l]).join(', ') + ' states') : avail('not-applicable', 'Preflop only');
    A.frequencies = avail('available', 'Average strategy (normalised average-strategy weights) for every stored row: ' + rows.length + ' rows');
    A.expectedValues = avail('not-in-file', 'Native states store regrets and average-strategy sums only; EVs are not stored (they need the engine)');
    A.betSizes = sp ? avail('partial', 'The size menu from the spec (' + Object.keys(sp.rules.sizes || {}).map((k) => STREET_BY_LEN[k]).join(', ') + '); the amount of each action is not stored (slots only)') : avail('needs-companion', 'Bet sizes are in the study spec; the state stores action slots only');
    A.positions = sp ? avail('partial', sp.n + ' seats numbered 0..' + (sp.n - 1) + '; position names are not stored') : avail('needs-companion', 'Seat count and stacks are in the study spec');
    A.stacks = sp ? avail('available', (sp.rules.stacks || []).join(', ') + ' BB') : avail('needs-companion', 'Stacks are in the study spec');
    A.ranges = sp ? avail('available', sp.hands.map((hs, i) => 'seat ' + i + ': ' + hs.length).join(', ') + ' combinations') : avail('needs-companion', 'Rows refer to hands by index; the cards are in the study spec');
    A.boards = avail('available', 'Public cards per row');
    A.multiway = sp ? (sp.n > 2 ? avail('available', sp.n + ' players') : avail('not-applicable', 'Heads-up')) : avail('needs-companion', 'Player count is in the spec');
    A.icm = sp ? (sp.icm ? avail('available', 'ICM payouts in the spec') : avail('not-applicable', 'No ICM')) : avail('needs-companion', 'Payoff model is in the spec');
    A.cash = magic === 'EMMC4' ? avail('available', 'Cash state (' + (h.payoffModel || '?') + ')' + (sp && sp.cash ? ', rake ' + JSON.stringify(sp.cash.rake || null) + (sp.cash.straddle ? ', straddle ' + JSON.stringify(sp.cash.straddle) : '') : '')) : avail('not-applicable', 'Tournament state');
    A.convergence = avail('partial', h.iterations + ' iterations, ' + h.trainingDeals + ' training deals; no exploitability measurement is stored');
    A.validation = avail('available', 'CRC32 ' + (out.content.crc.ok ? 'verified' : 'NOT verified'));
  }
  function describeSizes(sizes) { const o = {}; for (const [k, v] of Object.entries(sizes || {})) o[STREET_BY_LEN[k] || k] = { cap: v.cap, bets: (v.bets || []).map(([kind, val]) => ({ kind: SIZE_KINDS[kind] || 'unknown kind ' + kind, value: val })), raises: (v.raises || []).map(([kind, val]) => ({ kind: SIZE_KINDS[kind] || 'unknown kind ' + kind, value: val })) }; return o; }

  // ---------------- study fixture v1 ----------------
  function readFixture(j, out) {
    out.formatVersion = j.formatVersion;
    if (j.formatVersion !== 1) { out.parseIssues.push({ code: 'unsupported-format-version', message: 'Study fixture format version ' + j.formatVersion + ' (supported: 1)' }); return; }
    out.decoded = true;
    const t = j.table || {}, d = j.description || {}, vs = Array.isArray(j.variants) ? j.variants : [];
    out.game = { players: t.players ?? null, smallBlind: t.smallBlind, bigBlind: t.bigBlind, antePerPlayer: t.antePerPlayer, unit: t.unit, stacksBB: d.stacksBB || null, positions: d.stacksBB ? Object.keys(d.stacksBB) : null, heroPosition: d.heroPosition || null, heroHand: d.heroHand || null,
      board: d.board || null, utility: d.utility && d.utility.model || null, payouts: d.payouts || null, betSizes: d.betSizes || null, legalActions: d.legalActions || null };
    out.content = { id: j.id, title: j.title, kind: j.kind || null, companionOf: j.companionOf || null, variants: vs.map((v) => ({ name: v.name, change: v.change || '', utility: v.utility || null, spot: v.spot ? { study: v.spot.study, anteType: v.spot.anteType, payoff: v.spot.payoff, seats: (v.spot.seats || []).map((s) => ({ name: s.name, stack: s.stack, range: s.range })) } : null, nativeSpec: v.nativeSpec || null, ranges: v.ranges || [], decision: v.decision || null })) };
    out.engine = { version: null, build: null, source: 'not-recorded', note: 'A study fixture is a study definition; it records no engine build' };
    const A = out.availability, st = new Set(vs.map((v) => v.decision && v.decision.street).filter(Boolean));
    A.preflop = st.has('preflop') ? avail('available', 'Preflop study definition') : avail('not-applicable', 'Starts on the ' + [...st].join('/'));
    A.postflop = [...st].some((s) => s !== 'preflop') ? avail('available', 'Postflop study definition') : avail('not-applicable', 'Preflop study');
    A.positions = d.stacksBB ? avail('available', Object.keys(d.stacksBB).join(', ')) : avail('not-in-file', 'No positions');
    A.stacks = d.stacksBB ? avail('available', 'Stacks in BB') : avail('not-in-file', 'No stacks');
    A.ranges = vs.some((v) => (v.ranges || []).length) ? avail('available', 'Explicit combinations with weights per seat') : avail('not-in-file', 'No ranges');
    A.frequencies = avail('not-in-file', 'A fixture defines a study and holds no strategy (open its study result or state)');
    A.expectedValues = avail('not-in-file', 'A fixture holds no EVs');
    A.betSizes = d.betSizes ? avail('available', 'Size menu per street (text) and the native size lists') : avail('not-in-file', 'No sizes');
    A.boards = d.board && !/none/.test(d.board) ? avail('available', d.board) : avail('not-applicable', 'Preflop');
    A.multiway = t.players > 2 ? avail('available', t.players + ' players at the table') : avail('not-applicable', 'Heads-up');
    A.icm = vs.some((v) => v.utility && v.utility.model === 'icm') ? avail('available', 'ICM variant(s)') : avail('not-applicable', 'No ICM');
    A.cash = vs.some((v) => v.nativeSpec && v.nativeSpec.cash) ? avail('available', 'Cash spec') : avail('not-applicable', 'Tournament');
    A.convergence = avail('not-in-file', 'A fixture has no results');
    A.validation = avail('available', 'Structure and ranges are checked by the validator');
  }

  // ---------------- checkpoint manifest v1 ----------------
  async function readCheckpoint(j, text, out, sha256) {
    out.formatVersion = j.formatVersion;
    if (j.formatVersion !== 1) { out.parseIssues.push({ code: 'unsupported-format-version', message: 'Checkpoint format version ' + j.formatVersion + ' (supported: 1)' }); return; }
    out.decoded = true;
    const body = j.body || {};
    out.engine = { version: body.version || null, build: body.build || null, source: 'file', calculationVersion: body.calculationVersion || null };
    // bodySha256 covers the body exactly as written (the text after "body": up to the closing brace of the document)
    const i = text.indexOf('"body":'), end = text.lastIndexOf('}');
    let check = { stored: j.bodySha256 || null, computed: null, ok: false, method: 'raw body text' };
    if (i >= 0 && end > i) { const raw = text.slice(i + 7, end); check.computed = await sha256(toBytes(raw)); check.ok = check.computed === j.bodySha256; }
    else check.method = 'body not found';
    if (!check.ok) out.parseIssues.push({ code: 'checksum-mismatch', message: 'The checkpoint body SHA-256 does not match bodySha256 (damaged, modified or re-serialised)' });
    out.content = { bodySha256: check, sequence: body.sequence, status: body.status, statusReason: body.statusReason, elapsedSeconds: body.elapsedSeconds, resumeCount: body.resumeCount, studyFingerprint: body.studyFingerprint, plan: body.plan ? { seeds: body.plan.seeds, budgetsDeals: body.plan.budgetsDeals, variants: Array.isArray(body.plan.variants) ? body.plan.variants.length : body.plan.variants } : null, jobs: Array.isArray(body.jobs) ? body.jobs.length : null };
    const A = out.availability;
    A.convergence = avail('partial', 'Study progress: status ' + body.status + ', ' + (Array.isArray(body.jobs) ? body.jobs.length : 0) + ' job(s) measured');
    A.validation = avail('available', 'bodySha256 ' + (check.ok ? 'verified' : 'NOT verified'));
    A.frequencies = avail('partial', 'Per-job measurements; the strategy itself is in the study result written when the study completes');
    A.expectedValues = avail('partial', 'Per-job measurements');
  }

  // ---------------- analytics ----------------
  function readAnalytics(j, out) {
    out.decoded = true; out.formatVersion = 1;
    out.engine = { version: j.version || null, build: j.build || null, source: 'file', tool: j.tool || null };
    const g = j.game || {}, ev = Array.isArray(j.evaluations) ? j.evaluations : [];
    out.game = { players: g.players ?? null, street: g.stage || null, utility: g.utility || null, studyId: g.studyId || null, specSha256: g.specSha256 || null };
    const pick = (e) => { const r = { index: e.index, updates: e.updates, trainingDeals: e.trainingDeals }; for (const k of ['nashConv', 'nashConvLower', 'nashConvUpper', 'exploitability', 'quality']) if (k in e) r[k] = e[k]; return r; };
    out.content = { status: j.status, started: j.started, trainer: j.trainer ? { estimator: j.trainer.estimator, weighting: j.trainer.weighting, regretMatching: j.trainer.regretMatching } : null, evaluations: ev.map(pick), evaluationKeys: ev[0] ? Object.keys(ev[0]) : [], stop: j.stop || null, trend: j.trend || null, limitations: j.limitations || [] };
    const A = out.availability;
    A.convergence = avail('available', ev.length + ' evaluation(s); stop: ' + (j.stop && j.stop.reason) + (j.trend ? '; log-log slope ' + Number(j.trend.logLogSlope).toFixed(3) : ''));
    A.validation = avail('partial', 'Measurement limitations are listed by the engine');
    A.multiway = g.players > 2 ? avail('available', g.players + ' players') : avail('not-applicable', 'Heads-up');
    A.icm = g.utility === 'icm' ? avail('available', 'ICM') : avail('not-applicable', 'Utility ' + (g.utility || 'unknown'));
  }

  // ---------------- training (.emstudy, EMCP36) ----------------
  async function readTraining(b, out, sha256) {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), issue = (code, message) => out.parseIssues.push({ code, message });
    if (b.length < 24) { issue('truncated-file', 'The training file is too short'); return; }
    const ver = dv.getUint32(8, true), ml = dv.getUint32(12, true), total = Number(dv.getBigUint64(16, true));
    if (ver !== 1) { issue('unsupported-format-version', 'EMCP36 container version ' + ver + ' (supported: 1)'); return; }
    if (24 + ml > b.length) { issue('truncated-file', 'The metadata runs past the end of the file'); return; }
    let meta; try { meta = JSON.parse(utf8(b.subarray(24, 24 + ml))); } catch (e) { issue('corrupted-file', 'Training metadata is not JSON'); return; }
    out.formatVersion = meta.version;
    if (meta.format !== 'EightMax training' || meta.version !== 1) issue('unsupported-format-version', 'Training metadata "' + meta.format + '" version ' + meta.version + ' (supported: EightMax training 1)');
    const BLOCK = 256 * 1024, count = Math.ceil(total / BLOCK); let o = 24 + ml, done = 0, bad = 0, firstInner = null;
    const manifest = [b.subarray(0, 24 + ml)];
    for (let k = 0; k < count; k++) {
      if (o + 40 > b.length) { issue('truncated-file', 'Block ' + k + ' of ' + count + ' is missing'); break; }
      const raw = dv.getUint32(o, true), stored = dv.getUint32(o + 4, true), want = Array.from(b.subarray(o + 8, o + 40), (x) => x.toString(16).padStart(2, '0')).join('');
      manifest.push(b.subarray(o, o + 40)); o += 40;
      if (o + stored > b.length) { issue('truncated-file', 'Block ' + k + ' is truncated'); break; }
      let data; try { data = unpack(b.subarray(o, o + stored), raw); } catch (e) { issue('corrupted-file', 'Block ' + k + ': ' + e.message); bad++; o += stored; continue; }
      o += stored; done += raw; if (!firstInner) firstInner = data.subarray(0, 8);
      if ((await sha256(data)) !== want) { bad++; issue('checksum-mismatch', 'Block ' + k + ' does not match its SHA-256'); }
    }
    let manOk = null;
    if (o + 32 <= b.length) { const parts = manifest.reduce((n, p) => n + p.length, 0), all = new Uint8Array(parts); let w = 0; for (const p of manifest) { all.set(p, w); w += p.length; } manOk = (await sha256(all)) === Array.from(b.subarray(o, o + 32), (x) => x.toString(16).padStart(2, '0')).join(''); if (!manOk) issue('checksum-mismatch', 'The container manifest hash does not match'); o += 32; }
    else issue('truncated-file', 'The container has no closing manifest hash');
    if (o !== b.length && manOk !== null) issue('trailing-bytes', (b.length - o) + ' unexpected byte(s) at the end');
    out.decoded = true;
    out.engine = { version: null, build: null, source: 'not-recorded', writer: meta.writer || null, engineFamily: meta.engine || null };
    const inner = firstInner ? ascii(firstInner, 0, 5) : null;
    out.content = { container: 'EMCP36 v1', engine: meta.engine, writer: meta.writer, cfg: meta.cfg ? { dealt: meta.cfg.dealt, stacks: meta.cfg.stacks, preflop: meta.cfg.preflop, streets: meta.cfg.streets, board: meta.cfg.board, ranges: meta.cfg.ranges } : null, stateKind: meta.state && meta.state.kind, blocks: count, bytes: total, unpackedBytes: done, badBlocks: bad, manifestHashOk: manOk, innerMagic: inner };
    out.game = { players: meta.cfg && meta.cfg.dealt || null, stacksBB: meta.cfg && meta.cfg.stacks || null };
    const A = out.availability;
    A.frequencies = avail('not-decoded', 'The inner native checkpoint (' + (inner || '?') + ') is recognised but not decoded by this release');
    A.stacks = meta.cfg && meta.cfg.stacks ? avail('available', meta.cfg.stacks.join(', ')) : A.stacks;
    A.betSizes = meta.cfg && meta.cfg.streets ? avail('partial', 'Size menu from the training configuration (text)') : A.betSizes;
    A.validation = avail('available', 'Block hashes ' + (bad ? bad + ' bad' : 'verified') + ', manifest ' + (manOk ? 'verified' : 'not verified'));
  }
  function unpack(src, n) { if (src.length === n) return src; const out = new Uint8Array(n); let i = 0, w = 0; while (i < src.length) { const c = src[i++], len = 1 + (c & 127); if (len > n - w) throw new Error('Invalid compressed block'); if (c < 128) { if (len > src.length - i) throw new Error('Truncated compressed block'); out.set(src.subarray(i, i + len), w); i += len; } w += len; } if (w !== n) throw new Error('Incomplete compressed block'); return out; }

  // ---------------- native spec ----------------
  function readSpec(j, out) {
    out.decoded = true; out.formatVersion = j.protocol;
    out.game = { players: j.n, board: Array.isArray(j.board) ? j.board.map(cardName) : null, stacksBB: j.rules && j.rules.stacks, icm: !!j.icm, cash: !!j.cash, rake: j.cash && j.cash.rake || null, straddle: j.cash && j.cash.straddle || null, sizes: j.rules ? describeSizes(j.rules.sizes) : null, rangeSizes: Array.isArray(j.hands) ? j.hands.map((h) => h.length) : null, studyId: j.studyId || null };
    out.content = { protocol: j.protocol, baseProtocol: j.baseProtocol ?? null, algorithm: j.algorithm, studyId: j.studyId || null };
    const A = out.availability;
    A.stacks = avail('available', (j.rules && j.rules.stacks || []).join(', ') + ' BB'); A.ranges = avail('available', 'Explicit combinations per seat');
    A.betSizes = avail('available', 'Size menu per street'); A.frequencies = avail('not-in-file', 'A spec defines a study; the strategy is in its state');
    A.cash = j.cash ? avail('available', 'Cash spec (protocol ' + j.protocol + ')') : avail('not-applicable', 'Tournament');
    A.icm = j.icm ? avail('available', 'ICM') : avail('not-applicable', 'No ICM');
  }

  /**
   * Inspect one file. file: { name, bytes (Uint8Array | ArrayBuffer | string) }. options: { sha256 (required, async), spec (companion native
   * spec object, for states) }. Returns the inspection document; never throws for bad content (problems are in parseIssues).
   */
  async function inspect(file, options = {}) {
    if (typeof options.sha256 !== 'function') throw new ImportError('no-hash-function', 'inspect needs options.sha256');
    const bytes = toBytes(file.bytes), original = { name: file.name || null, bytes: bytes.length, sha256: await options.sha256(bytes), preserved: true };
    const det = detect(bytes, file.name);
    const out = blank(det.formatId, original);
    if (!det.formatId) { out.parseIssues.push(det.error); out.recognised = false; return out; }
    out.recognised = true;
    try {
      switch (det.formatId) {
        case 'eightmax-study-result-v1': readStudyResult(det.json, out); break;
        case 'eightmax-native-state-emmw4': case 'eightmax-native-state-emmc4': readNativeState(bytes, out, options.spec || null); break;
        case 'eightmax-study-fixture-v1': readFixture(det.json, out); break;
        case 'eightmax-study-checkpoint-v1': await readCheckpoint(det.json, utf8(bytes), out, options.sha256); break;
        case 'eightmax-analytics-1': readAnalytics(det.json, out); break;
        case 'eightmax-training-v1': if (det.magic) await readTraining(bytes, out, options.sha256); else { out.parseIssues.push({ code: 'not-decoded', message: 'A bare training JSON (without its EMCP36 container) is recognised but not decoded' }); } break;
        case 'eightmax-native-spec': readSpec(det.json, out); break;
        default: {
          out.content = { magic: det.magic };
          for (const k of AVAILABILITY_ITEMS) out.availability[k] = avail('not-decoded', det.magic + ' files are recognised but not decoded by this release');
          out.parseIssues.push({ code: 'not-decoded', message: det.magic + ' is a recognised EightMax format that this release does not decode; nothing is shown in its place' });
        }
      }
    } catch (e) { out.parseIssues.push({ code: 'reader-failure', message: 'The ' + det.formatId + ' reader failed: ' + e.message }); out.decoded = false; }
    return out;
  }

  /** Pair states with their spec by file name (x.state + x.spec.json) and inspect a batch. */
  async function inspectBatch(files, options = {}) {
    const specs = new Map();
    for (const f of files) if (/\.spec\.json$/i.test(f.name || '')) { try { specs.set(f.name.replace(/\.spec\.json$/i, ''), JSON.parse(utf8(toBytes(f.bytes)))); } catch (e) { /* reported by its own inspection */ } }
    const out = [];
    for (const f of files) { const base = (f.name || '').replace(/\.state$/i, ''); out.push(await inspect(f, { ...options, spec: /\.state$/i.test(f.name || '') ? specs.get(base) || null : null })); }
    return out;
  }

  return Object.freeze({ SCHEMA, SCHEMA_VERSION, READER_VERSION, AVAILABILITY_ITEMS, STREET_BY_LEN, SIZE_KINDS, LEGACY_MAGICS, ImportError, cardName, parseCard, parseCards, parseRangeText, crc32, detect, inspect, inspectBatch, describeSizes });
});
