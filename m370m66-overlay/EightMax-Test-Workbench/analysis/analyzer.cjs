'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.4: the ANALYZER - one recorded decision to an analysis result (Node only, OFFLINE replay).
 *
 *   record + action index k
 *     -> replay (src/hand-replay.js: HandLedger, cross-checked with the record)            -> decision point (dp)
 *     -> source 'auto':        precomputed chart (analysis/chart-source.cjs) when it matches EXACTLY, otherwise a native calculation
 *        source 'native':      native calculation only
 *        source 'precomputed': chart only (refused with the chart's reasons when nothing matches exactly)
 *        allowApproximation:   only then, when nothing exact is possible, the nearest chart situation, labelled 'approximation'
 *     -> native: src/solver-translate-535.js (spec + node request) -> analysis/mwcli-bridge.cjs train (fixed deals, fixed seeds;
 *        the state is cached by spec SHA-256 + deals) -> --node (the hero hand's average strategy) -> --ev (seeded, must end
 *        'completed') -> engine actions mapped to Workbench actions
 *     -> src/decision-validator.js: every action against the Workbench rules; a failing validation turns the result into
 *        source 'none' / status 'error' with the problems (never shown as a recommendation)
 *     -> src/solver-analysis-result.js result (validated again structurally)
 *
 * API
 *   createAnalyzer(cfg) -> {analyze(record, k, opts), identity({refresh}), verifyResult(result, opts), cache, close()}
 *   verifyResult -> {ok, verdict, numbersVerified, checks, recomputed}: verdict 'verified' only when the numbers were checked too
 *        (a chart result: the lookup repeated bit for bit; a native result: opts.recompute ran the solver again and every hash and
 *        bit matched; a refusal has no numbers), 'structure-verified' when every check passed but the solver numbers were not
 *        re-checked (a native result without recompute), 'rejected' when a check failed. ok is true for both of the first two.
 *     cfg: {root, env, platform, userFolder, workBase, cacheDir, cacheMaxBytes, cacheMaxEntries, deleteCacheOnExit, cache:false,
 *           testProgram:{program, runner, programArgsPrefix, expectedSha256, env} (tests only: the fake CLI; never identityVerified),
 *           testHooks:{beforeValidation(parts, dp)} (tests only: alters a candidate result before the decision validation)}
 *   analyze(record, k, opts) -> Promise<result>   (a one-off analyzer; never rejects)
 *     record: a recorded-hand object or its JSON text. opts: {source:'auto'|'native'|'precomputed', allowApproximation,
 *     limits:{deals, threads, memMiB, timeoutMs, evSamples, evSeed, streams:'shared'|'deal', batchDeals}, evMethod:'auto'|'exact'|'sampled', ev (default true), seed,
 *     menus:'default'|'light', payoff:'chip'|'icm', useCache (default true), embedRecord (default true), signal, onProgress(p), tool}
 *   normaliseRequest(opts) -> {ok, request, problems}; DEFAULTS; BOUNDS; createStateCache(o); stableHashes(result)
 * Every number in a result comes from an engine output or a pinned chart file; nothing is substituted. No process is started here:
 * the bridge starts mwcli.
 *
 * Milestone 6.5 (additive; the 6.4 entry points above behave exactly as before when neither option is given):
 *   cfg.engine          an engine of analysis/engine-manager.cjs (manager.verify(id) / manager.current() .engine): its program is used;
 *                       before every start its program, manifest, listed files and the trust stores are re-checked (size, mtime, inode;
 *                       a change re-verifies it through the manager); the result's solver block names engineId, version, build, label
 *                       ('trusted' | 'dev-override'), capabilities source. An engine whose identity is not verified is refused
 *                       (identity-not-verified) before anything is trained.
 *   cfg.engineManager   a manager: the engine in effect (dev override, selection or default) is resolved at each identity check
 *   createAnalyzer65(cfg) / analyze65(...)   the 6.5 entry points: cfg.engineManager, or a manager made from {root, env, dataDir, platform}
 *   States are cached per engine build in engine mode (with a trainedBy record) and reused only by an engine whose build equals the
 *   state's build or lists it in resultCompatibleWith, and only when the record names a verified trainer of that build (design 2.4). */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const RH = require('../src/recorded-hand.js'), HR = require('../src/hand-replay.js'), T = require('../src/solver-translate-535.js');
const DV = require('../src/decision-validator.js'), R = require('../src/solver-analysis-result.js');
const MB = require('./mwcli-bridge.cjs'), SI = require('./solver-identity.cjs'), CS = require('./chart-source.cjs');
const EM = require('./engine-manager.cjs');   // 0.37.0 Milestone 6.5: engines through the manager (cfg.engine / cfg.engineManager)
const ET = require('./ev-two-stage-0370m66.cjs');   // 0.37.0 Milestone 6.6 (package Q): two-stage EV, EV policy, fallback by action

const APP_ROOT = path.resolve(__dirname, '..');
const TOOL = 'analysis/analyzer.cjs';
const DEFAULTS = Object.freeze({
  source: 'auto', allowApproximation: false, evMethod: 'auto', ev: true, seed: T.DEFAULTS.seed, menus: 'default', payoff: 'chip',
  // 500,000 deals: the first-integration spot trains in about 17 s (2048 MiB; table 740 MiB, state 437 MB) - see
  // tools/first-integration-0370m64.cjs for the measurement; deeper runs need a larger memory argument for that tree.
  // Training streams: 'shared' (default; the reference results) trains on ONE thread whatever threads says (mwcli reports
  // threadsUsed 1; threads still sets the --ev threads). Opt-in 'deal' with batchDeals B (1..64, default 8) trains on the requested
  // threads (mwcli ITER = ceil(deals / B) batches; the state does not depend on the thread count) but is ANOTHER strategy sample than
  // 'shared' (reports/0.37.0-m64/performance.md, first-integration spot, 500k deals deal/8: mwcli 20.8 s at 1 thread, 12.8 s at 2; state
  // 8521d896... at 1 and 2 threads vs shared f69a794b..., the committed first-integration state, also at 1 and 2 threads).
  limits: Object.freeze({ deals: 500000, threads: 2, memMiB: 2048, timeoutMs: 900000, evSamples: 20000, evSeed: 7, streams: 'shared', batchDeals: 1 }),
  evTimeLimitMs: 600000,              // mwcli's own EV time limit (fixed, part of the request; a stop by it gives status partial)
  cache: Object.freeze({ maxBytes: 2 * 1024 * 1024 * 1024, maxEntries: 4 }),
});
const BOUNDS = Object.freeze({
  deals: MB.LIMITS.deals, threads: MB.LIMITS.threads, memMiB: MB.LIMITS.memMiB, timeoutMs: MB.LIMITS.timeoutMs,
  evSamples: Object.freeze({ min: 16, max: 2000000 }), evSeed: Object.freeze({ min: 0, max: 4294967295 }),
  batchDeals: Object.freeze({ min: 1, max: 64 }), streams: Object.freeze({ values: Object.freeze(['shared', 'deal']) }),
});
const DEAL_BATCH_DEFAULT = 8;          // batchDeals when streams is 'deal' and no batchDeals is given
const FALLBACK_HIGH = 0.25;           // the engine's severe share (fallbackSevereShare default)
const UNIFORM_TOLERANCE = 1e-12;     // |p - 1/k| for every action: an untrained (starting-strategy) average row, refused as strategy-not-trained

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const isInt = (v) => Number.isSafeInteger(v);
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');
const nowMs = () => Number(process.hrtime.bigint()) / 1e6;
const ms2 = (x) => Math.round(x * 100) / 100;
const r6 = (x) => (fin(x) ? Math.round(x * 1e6) / 1e6 : null);
const msgOf = (e) => (e && e.message ? e.message : String(e));

// ------------------------------------------------------------------------------------------------------------------- request
/** Checks and completes the request options. {ok, request, problems[]}. */
function normaliseRequest(opts) {
  const o = isObj(opts) ? opts : {}, problems = [];
  const source = o.source === undefined ? DEFAULTS.source : o.source;
  if (!R.REQUEST_SOURCES.includes(source)) problems.push('source must be auto, native or precomputed');
  const allowApproximation = o.allowApproximation === undefined ? DEFAULTS.allowApproximation : o.allowApproximation;
  if (typeof allowApproximation !== 'boolean') problems.push('allowApproximation must be true or false');
  const lim = Object.assign({}, DEFAULTS.limits);
  if (o.limits !== undefined && o.limits !== null && !isObj(o.limits)) problems.push('limits must be an object');
  let batchGiven = false;
  for (const [k, v] of Object.entries(isObj(o.limits) ? o.limits : {})) {
    if (!(k in BOUNDS)) { problems.push('unknown limit ' + k); continue; }
    if (v === undefined || v === null) continue;
    if (k === 'streams') { if (BOUNDS.streams.values.includes(v)) lim.streams = v; else problems.push('limits.streams must be shared or deal'); continue; }
    if (!isInt(v) || v < BOUNDS[k].min || v > BOUNDS[k].max) problems.push('limits.' + k + ' must be a whole number ' + BOUNDS[k].min + '..' + BOUNDS[k].max);
    else { lim[k] = v; if (k === 'batchDeals') batchGiven = true; }
  }
  // batchDeals belongs to the deal streams: 8 by default there; with the shared stream it is 1
  if (lim.streams === 'deal' && !batchGiven) lim.batchDeals = DEAL_BATCH_DEFAULT;
  if (lim.streams !== 'deal' && lim.batchDeals !== 1) problems.push('limits.batchDeals applies only with limits.streams deal (the shared stream trains deal by deal)');
  const evMethod = o.evMethod === undefined ? DEFAULTS.evMethod : o.evMethod;
  if (!['auto', 'exact', 'sampled'].includes(evMethod)) problems.push('evMethod must be auto, exact or sampled');
  const ev = o.ev === undefined ? DEFAULTS.ev : o.ev;
  if (typeof ev !== 'boolean') problems.push('ev must be true or false');
  const seed = o.seed === undefined ? DEFAULTS.seed : o.seed;
  if (!(isInt(seed) && seed >= 0 && seed <= 4294967295)) problems.push('seed must be a whole number 0..4294967295');
  const menus = o.menus === undefined ? DEFAULTS.menus : o.menus;
  if (!['default', 'light'].includes(menus)) problems.push('menus must be default or light');
  const payoff = o.payoff === undefined ? DEFAULTS.payoff : o.payoff;
  if (!['chip', 'icm'].includes(payoff)) problems.push('payoff must be chip or icm');
  const request = { source, allowApproximation: allowApproximation === true, limits: lim, evMethod, ev: ev !== false, seed, menus, payoff };
  // 0.37.0 Milestone 6.6 (package Q, design 3.2 items 1 and 2): evTwoStage / evPolicy (analysis/ev-two-stage-0370m66.cjs). Only when the
  // caller gives one of them (the linked analyzer always does: two-stage on, policy auto); without them the 6.4 / 6.5 EV is unchanged
  // (one run, policy average) and the request block keeps its 6.5 keys.
  if (o.evTwoStage !== undefined || o.evPolicy !== undefined) { const es = ET.normaliseOptions(o.evTwoStage, o.evPolicy); problems.push(...es.problems); request.evStages = es.value; }
  // 0.37.0 Milestone 6.6 (package Q, design 3.2 item 3): rng = the training deal stream seed (spec state.rng; default 1 as in 6.4/6.5). Only when
  // given (tools/stability-0370m66.cjs varies seed AND rng so that K seeds are independent trainings); without it the request keeps its 6.5 keys.
  if (o.rng !== undefined) { if (!(isInt(o.rng) && o.rng >= 1 && o.rng <= 4294967295)) problems.push('rng must be a whole number 1..4294967295'); else request.rng = o.rng; }
  return { ok: problems.length === 0, request, problems };
}

// ---------------------------------------------------------------------------------------------------------------- state cache
/** Trained states cached by spec SHA-256 + deals + training stream mode in <dir> (inside the analysis work base, never in the
 *  application folder). LRU by last use (the meta file's mtime), bounded by maxBytes and maxEntries. Entries: <key>.state + <key>.json.
 *  The stream mode is part of the key ('-deal<B>' for deal streams; shared keeps the plain key) although the spec SHA-256 already
 *  differs: a deal-stream state is another strategy sample and must never answer a shared request. */
function createStateCache(o) {
  const c = o || {};
  const dir = path.resolve(c.dir || path.join(MB.defaultWorkBase(), 'state-cache'));
  const maxBytes = isInt(c.maxBytes) && c.maxBytes > 0 ? c.maxBytes : DEFAULTS.cache.maxBytes;
  const maxEntries = isInt(c.maxEntries) && c.maxEntries > 0 ? c.maxEntries : DEFAULTS.cache.maxEntries;
  const appRoot = path.resolve(c.appRoot || APP_ROOT);
  let refused = null;
  if (MB.isInside(dir, appRoot)) refused = 'Refused: the state cache ' + dir + ' is inside the application folder';
  // Milestone 6.5: in engine mode the stream object also carries engineBuild (key suffix '-b<build>', checked against the entry); 6.4 keys unchanged
  const modeOf = (stream) => { const m = isObj(stream) && stream.streams === 'deal' ? { streams: 'deal', batchDeals: stream.batchDeals } : { streams: 'shared', batchDeals: 1 }; if (isObj(stream) && typeof stream.engineBuild === 'string') m.engineBuild = stream.engineBuild; return m; };
  const keyOf = (specSha256, deals, stream) => { const m = modeOf(stream); return specSha256 + '-' + deals + (m.streams === 'deal' ? '-deal' + m.batchDeals : '') + (m.engineBuild ? '-b' + m.engineBuild : ''); };
  const files = (key) => ({ state: path.join(dir, key + '.state'), meta: path.join(dir, key + '.json') });
  // POSIX: mode 0700, and never used when it belongs to another user or is writable by group / others (planted entries)
  function ensure() {
    if (refused) return { ok: false, message: refused };
    try { fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); const pp = MB.privateDirProblem(dir); return pp ? { ok: false, message: 'state cache not private to this user: ' + pp } : { ok: true }; } catch (e) { return { ok: false, message: msgOf(e) }; }
  }
  function list() {
    try {
      return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => {
        const key = f.slice(0, -5), F = files(key); let st = null, sm = null, meta = null;
        try { sm = fs.statSync(F.meta); st = fs.statSync(F.state); meta = JSON.parse(fs.readFileSync(F.meta, 'utf8')); } catch (e) { /* broken entry */ }
        return { key, bytes: st ? st.size : 0, lastUsed: sm ? sm.mtimeMs : 0, ok: !!(st && meta && meta.stateBytes === st.size), meta };
      });
    } catch (e) { return []; }
  }
  function remove(key) { const F = files(key); for (const f of [F.state, F.meta]) { try { fs.rmSync(f, { force: true }); } catch (e) { /* gone */ } } }
  function evict(keep) {
    const all = list().sort((a, b) => a.lastUsed - b.lastUsed); let total = all.reduce((s, x) => s + x.bytes, 0), n = all.length, removed = 0;
    for (const x of all) { if (!x.ok && x.key !== keep) { remove(x.key); total -= x.bytes; n--; removed++; } }
    for (const x of all) { if (!x.ok || x.key === keep) continue; if (total <= maxBytes && n <= maxEntries) break; remove(x.key); total -= x.bytes; n--; removed++; }
    return removed;
  }
  /** {statePath, meta} or null. */
  function get(specSha256, deals, stream) {
    if (refused || !fs.existsSync(dir) || MB.privateDirProblem(dir)) return null;
    const key = keyOf(specSha256, deals, stream), F = files(key), m = modeOf(stream);
    try {
      const meta = JSON.parse(fs.readFileSync(F.meta, 'utf8')), st = fs.statSync(F.state);
      const mm = modeOf(meta && meta.streams === 'deal' ? meta : null);
      if (!meta || meta.stateBytes !== st.size || meta.specSha256 !== specSha256 || meta.deals !== deals || mm.streams !== m.streams || mm.batchDeals !== m.batchDeals || (meta.engineBuild || null) !== (m.engineBuild || null)) { remove(key); return null; }
      const t = new Date(); fs.utimesSync(F.meta, t, t);
      return { key, statePath: F.state, meta };
    } catch (e) { return null; }
  }
  /** Moves a trained state into the cache. {ok, statePath} or {ok:false, message}. */
  function put(specSha256, deals, fromPath, meta, stream) {
    const e = ensure(); if (!e.ok) return e;
    const key = keyOf(specSha256, deals, stream), F = files(key), m = modeOf(stream);
    try {
      try { fs.renameSync(fromPath, F.state); } catch (err) { fs.copyFileSync(fromPath, F.state); fs.rmSync(fromPath, { force: true }); }
      const tmp = F.meta + '.' + process.pid + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(Object.assign({ key, specSha256, deals, streams: m.streams, batchDeals: m.batchDeals }, m.engineBuild ? { engineBuild: m.engineBuild } : {}, meta))); fs.renameSync(tmp, F.meta);
      evict(key);
      return { ok: true, key, statePath: F.state };
    } catch (err) { remove(key); return { ok: false, message: msgOf(err) }; }
  }
  function clear() { try { if (!refused && fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true }); return !fs.existsSync(dir); } catch (e) { return false; } }
  if (c.deleteOnExit) process.once('exit', clear);
  return Object.freeze({ dir, maxBytes, maxEntries, refused, keyOf, get, put, list, evict, clear, remove });
}

// ---------------------------------------------------------------------------------------------------------------- helpers
function parseRecord(record) {
  if (isObj(record)) return { ok: true, record };
  if (typeof record === 'string') {
    const p = RH.parseJsonl(record, { validate: false, maxRecords: 2 });
    if (p.records.length === 1 && !p.errors.length) return { ok: true, record: p.records[0] };
    return { ok: false, message: p.errors.length ? 'line ' + p.errors[0].line + ': ' + p.errors[0].message : 'expected exactly one record' };
  }
  return { ok: false, message: 'the record must be an object or one JSON line' };
}
function heroOf(dp, extra) {
  const cards = dp.hero.cards, a = T.cardIndex(cards[0]), b = T.cardIndex(cards[1]);
  return Object.assign({ cards: cards.slice(), comboId: T.comboId(Math.min(a, b), Math.max(a, b)), rangeIndex: null, class169: R.heroClassName(cards) }, extra || {});
}
const warn = (code, message, extra) => Object.assign({ code, message: message || R.WARNING_CODES[code] || code }, extra || {});

/** The identity hashes of a result that must not change when it is recomputed. */
function stableHashes(result) {
  const r = result || {}, rp = r.reproducibility || {};
  return { sourceKind: r.source ? r.source.kind : null, specSha256: rp.specSha256 || null, specCanonicalSha256: rp.specCanonicalSha256 || null, stateSha256: rp.stateSha256 || null,
    nodeRequestSha256: rp.nodeRequestSha256 || null, nodeOutputSha256: rp.nodeOutputSha256 || null, nodeOutputSha256Lf: rp.nodeOutputSha256Lf || null, evRequestSha256: rp.evRequestSha256 || null,
    evBits: Array.isArray(rp.evBits) ? rp.evBits.slice() : null, chartSha256: rp.chartSha256 || null,
    actions: (r.actions || []).map((a) => ({ id: a.id, frequency: a.frequency, frequencyBits: fin(a.frequency) ? MB.bitsOf(a.frequency) : null, evBits: fin(a.evBB) ? MB.bitsOf(a.evBB) : null })) };
}

/** The translator options of a (normalised) request: seed, payoff, menus, EV request and the training stream mode. */
function translateOpts(rq) {
  const lim = rq.limits || {}, deal = lim.streams === 'deal';
  return Object.assign({ seed: rq.seed, payoff: rq.payoff, menus: rq.menus === 'light' ? T.MENU_PRESETS.light : undefined, ev: { samples: lim.evSamples, seed: lim.evSeed },
    actionStreams: deal ? 'deal' : undefined, batchDeals: deal ? lim.batchDeals : undefined }, rq.rng !== undefined ? { rng: rq.rng } : {});   // 6.6: rng only when given
}

// ---------------------------------------------------------------------------------------------------------------- analyzer
/** The shown EVs against reproducibility.evBits: native results index the bits by engine slot, chart results by action order.
 *  {ok, detail} or null when the result records no bits. */
function evBitsConsistent(result) {
  const rp = isObj(result.reproducibility) ? result.reproducibility : null, acts = Array.isArray(result.actions) ? result.actions : [];
  if (!rp || !Array.isArray(rp.evBits) || !acts.length) return null;
  const kind = result.source && result.source.kind, bad = [];
  acts.forEach((a, i) => {
    const at = kind === 'native-calculation' ? a.slot : i;
    if (!isInt(at) || at < 0 || at >= rp.evBits.length) { bad.push(a.id + ': no bits at ' + at); return; }
    const want = rp.evBits[at], got = fin(a.evBB) ? MB.bitsOf(a.evBB) : null;
    if (got !== want) bad.push(a.id + ': EV bits ' + got + ' vs recorded ' + want);
  });
  return { ok: bad.length === 0, detail: bad.slice(0, 4).join('; ') };
}
/** approximation actions vs the chart actions found again: frequencies summed in chart order per saved action, EVs per single action. */
function approxBits(saved, chart) {
  const byLabel = new Map((chart || []).map((c) => [c.label, c])), bad = [];
  for (const a of saved || []) {
    const lab = String(a.label || ''), m = lab.lastIndexOf('(chart: '), inner = m >= 0 ? lab.slice(m + 8, -1) : String(a.chartLabel);
    const labels = inner.split(' + '), parts = labels.map((l) => byLabel.get(l));
    if (parts.some((p) => !p)) { bad.push(a.id + ': chart action ' + inner + ' not found again'); continue; }
    let f = 0; for (const p of (chart || []).filter((c) => labels.includes(c.label))) f += p.frequency;
    if (MB.bitsOf(f) !== MB.bitsOf(a.frequency)) bad.push(a.id + ': frequency ' + a.frequency + ' vs ' + f);
    const ev = labels.length === 1 && fin(parts[0].evBB) ? MB.bitsOf(parts[0].evBB) : null, sev = fin(a.evBB) ? MB.bitsOf(a.evBB) : null;
    if (ev !== sev) bad.push(a.id + ': EV ' + a.evBB + ' vs ' + (labels.length === 1 ? parts[0].evBB : 'none (merged)'));
  }
  return { ok: bad.length === 0, detail: bad.slice(0, 4).join('; ') };
}

function createAnalyzer(cfg) {
  const c = isObj(cfg) ? cfg : {};
  const root = path.resolve(c.root || APP_ROOT);
  const workBase = c.workBase ? path.resolve(c.workBase) : MB.defaultWorkBase();
  const cache = c.cache === false ? null : createStateCache({ dir: c.cacheDir || path.join(workBase, 'state-cache'), maxBytes: c.cacheMaxBytes, maxEntries: c.cacheMaxEntries, deleteOnExit: c.deleteCacheOnExit, appRoot: root });
  let idState = null, bridge = null, closed = false;
  const engineMode = !!(c.engine || c.engineManager);   // Milestone 6.5
  let engCur = c.engine || null;   // Milestone 6.5: the engine object verified last (cfg.engine mode re-checks from it)
  // Milestone 6.5: in engine mode the engine is stale when its program, any manifest-listed file, the manifest or a trust store changed
  const engineStale = () => !!(idState && idState.settled && idState.value.ok && idState.value.engine && !idState.value.engine.unchanged());
  const selStamp = () => (c.engineManager && c.engineManager.paths && c.engineManager.paths.selectionFile ? stampOf(c.engineManager.paths.selectionFile) : null);

  /** Size, modification time and inode of the verified program: a cheap check before every later use (time of check vs time of use). */
  const stampOf = (f) => { try { const st = fs.statSync(f); return st.size + ':' + st.mtimeMs + ':' + st.ino; } catch (e) { return null; } };
  /** Locates and verifies the solver program once (again when the last attempt failed, refresh is asked, or the verified program file
   *  changed since: size, modification time or inode differ, so its SHA-256 is checked again before it is started). */
  function identity(o) {
    let refresh = !!(o && o.refresh);
    if (idState && !refresh && idState.settled && !idState.value.ok) idState = null;
    if (idState && !refresh && idState.settled && idState.value.ok && idState.stamp !== stampOf(idState.file)) { refresh = true; idState.value.changed = true; }
    if (idState && !refresh && idState.settled && c.engineManager && idState.selStamp !== selStamp()) refresh = true;   // Milestone 6.5: the selection changed
    if (idState && !refresh && engineStale()) { refresh = true; idState.value.changed = true; }   // Milestone 6.5: a listed file or a trust store changed
    if (idState && !refresh) return idState.promise;
    const st = { settled: false, value: null };
    st.promise = (async () => {
      const t0 = nowMs(); let loc = null, v;
      try {
        if (engineMode) {
          // Milestone 6.5: the engine comes from the engine manager (trusted manifest or the labelled development override)
          const r = c.engine ? await engCur.recheck() : await c.engineManager.current({ refresh });
          if (r.ok && c.engine) engCur = r.engine;
          loc = { ok: !!r.ok, kind: 'engine-manager', how: r.how || (c.engine ? 'given' : null), program: r.ok ? r.engine.program : null };
          if (!r.ok) v = { ok: false, code: r.code || 'engine-none-usable', message: r.message || 'No usable engine', identityVerified: false, program: null };
          else {
            const e = r.engine;
            v = { ok: true, identityVerified: e.identityVerified, program: e.program, sha256: e.programSha256, bytes: e.programBytes, kind: e.devOverride ? 'dev-override' : 'engine-' + e.origin,
              build: e.build, buildIdLine: e.buildIdLine, checks: e.checks, engine: e.summary(), engineObject: e };
          }
        } else if (c.testProgram) {
          const tp = c.testProgram;
          v = await SI.verify(tp.program, { root, testProgram: true, expectedSha256: tp.expectedSha256, runner: tp.runner, programArgsPrefix: tp.programArgsPrefix, env: tp.env });
          loc = { ok: true, program: tp.program, kind: 'test-program' };
        } else {
          loc = SI.locate({ root, env: c.env, platform: c.platform, userFolder: c.userFolder });
          if (!loc.ok) v = { ok: false, code: loc.code, message: loc.message, identityVerified: false, program: null };
          else v = await SI.verify(loc, { root, platform: c.platform });
        }
      } catch (e) { v = { ok: false, code: 'solver-identity-error', message: msgOf(e), identityVerified: false }; }
      if (v.ok && engineMode) bridge = v.engineObject.bridge({ workBase, appRoot: root });
      else if (v.ok) {
        const tp = c.testProgram;
        bridge = MB.create(tp ? { program: tp.program, runner: tp.runner, programArgsPrefix: tp.programArgsPrefix, env: tp.env, workBase, appRoot: root } : { program: v.program, workBase, appRoot: root });
      }
      const eng = v.ok && engineMode ? v.engineObject : null;
      if (eng) delete v.engineObject;
      const value = { ok: !!v.ok, code: v.ok ? null : v.code, message: v.ok ? 'verified' : v.message, locate: loc, verify: v, summary: eng ? engineResultSummary(eng, root) : engineMode ? NO_ENGINE_SUMMARY : SI.summary(v, root), ms: ms2(nowMs() - t0), engine: eng };
      if (v.ok) { st.file = c.testProgram && !engineMode ? c.testProgram.program : v.program; st.stamp = stampOf(st.file); }
      st.selStamp = selStamp();
      st.value = value; st.settled = true; return value;
    })();
    idState = st;
    return st.promise;
  }
  /** Before every later start of the verified program (training, node query, EV query): its file must be unchanged since it was
   *  verified (size, modification time, inode); on a change its identity is verified again and nothing is started unless that holds.
   *  null when the program may be started, else the failed identity value. */
  async function programChanged() {
    if (!idState || !idState.settled || !idState.value.ok || (idState.stamp === stampOf(idState.file) && !engineStale())) return null;
    const v = await identity();
    return v.ok ? null : v;
  }

  // ------------------------------------------------------------------------------------------------------------ result builders
  function baseParts(ctx) {
    return {
      createdBy: { workbench: R.WORKBENCH, tool: ctx.tool },
      solver: ctx.solver || { name: 'EightMax', version: '5.35', build: SI.PINNED.build, program: null, programSha256: null, identityVerified: false, kind: null },
      input: ctx.input, request: ctx.request,
    };
  }
  function finish(ctx, parts) {
    ctx.timing.totalMs = ms2(nowMs() - ctx.t0);
    const res = R.make(Object.assign(baseParts(ctx), parts, { timing: Object.assign({}, ctx.timing), resources: parts.resources || ctx.resources || null }));
    const sv = R.validate(res);
    if (!sv.ok) {   // a structurally broken result is never returned as a recommendation
      const out = R.make(Object.assign(baseParts(ctx), {
        source: { kind: 'none', label: 'No result: the analysis result failed its own format check', detail: { rejected: { sourceKind: res.source && res.source.kind, problems: sv.problems } } },
        coverage: { status: 'error', quality: null, warnings: [] }, errors: [{ code: 'result-invalid', message: sv.problems.slice(0, 6).map((p) => p.code + ': ' + p.message).join('; ') }],
        validation: { ok: false, problems: sv.problems }, timing: Object.assign({}, ctx.timing), resources: null,
      }));
      return out;
    }
    progress(ctx, 'done', res.coverage.status);
    return res;
  }
  function refusal(ctx, status, code, message, detail, more) {
    const m = more || {};
    const parts = {
      source: { kind: 'none', label: (status === 'unsupported' ? 'Unsupported: ' : 'Error: ') + code, detail: Object.assign({ code, reason: message }, detail || {}) },
      node: null, hero: ctx.dp && ctx.dp.ok ? heroOf(ctx.dp) : null, actions: [], betSizes: [], aggregate: null,
      coverage: { status, quality: m.quality || null, warnings: m.warnings || [] },
      reproducibility: m.reproducibility || null,
      errors: [{ code, message }].concat(m.errors || []),
      validation: ctx.dp && ctx.dp.ok ? DV.validate(ctx.dp, { source: { kind: 'none', label: 'none' }, actions: [] }) : { ok: false, problems: [{ code: 'invalid-decision-point', message: 'no valid decision point' }] },
      resources: m.resources || null,
    };
    if (m.solver) ctx.solver = m.solver;
    return finish(ctx, parts);
  }
  /** Validates a candidate (source native / precomputed / approximation) with the decision validator; on failure: error, no actions. */
  function validated(ctx, parts, extraProblems) {
    // tests only (createAnalyzer config, never a request or the service): alter a candidate before the decision validation
    if (c.testHooks && typeof c.testHooks.beforeValidation === 'function') c.testHooks.beforeValidation(parts, ctx.dp);
    const v = DV.validate(ctx.dp, parts), problems = v.problems.concat(extraProblems || []);
    if (problems.length) {
      return refusal(ctx, 'error', 'decision-validation-failed', 'The ' + parts.source.kind + ' output failed the decision validation (' + problems.slice(0, 4).map((p) => p.code).join(', ') + '); it is not shown as a recommendation',
        { attemptedKind: parts.source.kind, attemptedLabel: parts.source.label, rejected: { actions: parts.actions, node: parts.node, problems } },
        { quality: parts.coverage ? parts.coverage.quality : null, warnings: parts.coverage ? parts.coverage.warnings : [], reproducibility: parts.reproducibility, resources: parts.resources,
          errors: problems.slice(0, 20).map((p) => ({ code: p.code, message: p.message })) });
    }
    parts.validation = { ok: true, problems: [] };
    return finish(ctx, parts);
  }
  function progress(ctx, stage, message, extra) {
    if (typeof ctx.onProgress !== 'function') return;
    try { ctx.onProgress(Object.assign({ stage, message: message || stage, atMs: ms2(nowMs() - ctx.t0) }, extra || {})); } catch (e) { /* a progress listener never breaks the analysis */ }
  }

  // ------------------------------------------------------------------------------------------------------------ chart paths
  function chartSolver(L) {
    const s = L.source || {};
    return { name: 'EightMax', version: (s.solver && s.solver.version) || '5.35', build: (s.solver && s.solver.build) || SI.PINNED.build, program: s.file || null, programSha256: s.sha256 || null,
      identityVerified: true, kind: 'chart-file', verifiedBy: 'analysis/chart-source.cjs: pinned SHA-256 of the chart files' };
  }
  function chartDetail(L, extra) {
    const s = L.source || {};
    return Object.assign({ library: s.library, libraryGlobal: s.libraryGlobal, chartId: s.chartId, depth: s.depth, seats: s.seats, model: s.model, modelId: s.modelId, experimental: s.experimental,
      file: s.file, sha256: s.sha256, coreFiles: s.coreFiles, exploitability: s.exploitability, exploitabilityUnit: s.exploitabilityUnit, meta: s.meta, config: s.config, notes: s.notes,
      checks: L.checks || [], alternatives: (L.alternatives || []).map((a) => ({ library: a.source && a.source.library, chartId: a.source && a.source.chartId, label: a.source && a.source.label })),
      notMatched: L.notMatched || null, tried: L.tried || [], recordedAction: L.recordedAction || null,
      evConvention: 'evBB = the chart\'s EV of the action in big blinds relative to folding (fold = 0), from the stored average strategy of the chart model' }, extra || {});
  }
  function chartNode(ctx, L) {
    const dp = ctx.dp, n = L.node || {};
    return { path: (n.line || []).slice(), board: dp.board.slice(), stateId: n.id === undefined ? null : n.id,
      history: (n.path || []).map((p) => ({ historyIndex: p.i, position: p.position, label: p.label, kind: p.kind, toBB: p.toBB })),
      matchesRecordedLine: n.matchesRecordedLine === true, street: dp.street, pot: n.potBB, price: r6(n.heroStreetBetBB + n.toCallBB),
      effectiveStack: r6(dp.effectiveStack / dp.format.bb), toCall: n.toCallBB, rangePct: n.rangePct };
  }
  function precomputedResult(ctx, L) {
    const dp = ctx.dp, bet = dp.hero.streetBet, bb = dp.format.bb;
    ctx.solver = chartSolver(L);
    const actions = L.actions.map((a) => {
      const toChips = a.kind === 'fold' || a.kind === 'check' ? bet : a.toChips;
      return { id: DV.actionId(a.kind, toChips), kind: a.kind, toChips, toBB: toChips === null ? null : toChips / bb, frequency: a.frequency, evBB: fin(a.evBB) ? a.evBB : null, evStdErr: null,
        evStatus: 'precomputed', legal: a.legal === true, label: null, chartLabel: a.label, q63: a.q63, rangeFrequency: a.rangeFrequency };
    });
    for (const a of actions) a.label = R.actionLabel(a);   // the Workbench wording (call / raise TO an amount); the chart's own words stay in chartLabel
    const warnings = (L.warnings || []).map((w) => warn('chart-warning', String(w)));
    if (dp.tournamentContext) warnings.push(warn('icm-context'));
    const parts = {
      source: { kind: 'precomputed-strategy', label: L.source.label, detail: chartDetail(L) },
      node: chartNode(ctx, L), hero: heroOf(dp, { class169: L.heroClass ? L.heroClass.name : R.heroClassName(dp.hero.cards), classIndex: L.heroClass ? L.heroClass.index : null, classReach: L.heroClass ? L.heroClass.reach : null }),
      actions, betSizes: actions.filter((a) => a.kind === 'raise' || a.kind === 'all-in').map((a) => a.toBB),
      aggregate: L.aggregate ? { scope: L.aggregate.scope, rangePct: L.aggregate.rangePct, frequencies: L.aggregate.frequencies.map((f, i) => ({ id: actions[i] ? actions[i].id : null, label: f.label, frequency: f.frequency })), range: L.range || null } : null,
      coverage: { status: 'exact', quality: { visited: null, rowFound: null, keyFound: null, evStatus: 'precomputed', influence: null, maxFallbackShare: null, chart: true }, warnings },
      reproducibility: { specSha256: null, stateSha256: null, nodeOutputSha256: null, evBits: actions.map((a) => (fin(a.evBB) ? MB.bitsOf(a.evBB) : null)), frequencyBits: actions.map((a) => MB.bitsOf(a.frequency)),
        chartSha256: L.source.sha256, chartFile: L.source.file, chartId: L.source.chartId, chartNodeId: L.node.id, coreFiles: L.source.coreFiles, seeds: null },
      resources: null,
    };
    return validated(ctx, parts);
  }
  /** A chart approximation mapped onto the Workbench's legal actions (every mapping step is listed). */
  function approximationResult(ctx, A, why) {
    const dp = ctx.dp, L = dp.legal, bet = dp.hero.streetBet, bb = dp.format.bb, mapping = ((A.approximation && A.approximation.mapping) || []).map((m) => Object.assign({ what: 'situation' }, m));
    ctx.solver = chartSolver(A);
    const byId = new Map(), order = [];
    for (const a of A.actions) {
      let kind = a.kind, to = a.toChips, note = null;
      if (kind === 'fold' && !L.canFold) { kind = 'check'; note = 'fold mapped to check (checking is free here)'; }
      if (kind === 'check' && !L.canCheck) { kind = 'fold'; note = 'check mapped to fold (facing a bet here)'; }
      if (kind === 'call' && !L.canCall) { kind = L.canCheck ? 'check' : 'fold'; note = 'call mapped to ' + kind; }
      if ((kind === 'raise' || kind === 'all-in') && !L.canRaise) { kind = L.canCall ? 'call' : L.canCheck ? 'check' : 'fold'; note = a.kind + ' mapped to ' + kind + ' (raising is not open here)'; }
      if (kind === 'fold' || kind === 'check') to = bet;
      else if (kind === 'call') { if (to !== bet + L.callAmount) note = note || 'chart call to ' + a.toBB + ' bb mapped to the Workbench call to ' + (bet + L.callAmount) / bb + ' bb'; to = bet + L.callAmount; }
      else if (kind === 'all-in') to = L.maxRaiseTo;
      else {
        const want = Math.round(a.toBB * bb), clamped = Math.max(L.minRaiseTo, Math.min(L.maxRaiseTo, want));
        if (clamped !== want) note = 'raise to ' + a.toBB + ' bb clamped to ' + clamped / bb + ' bb (legal range ' + L.minRaiseTo / bb + '..' + L.maxRaiseTo / bb + ' bb)';
        to = clamped; if (to === L.maxRaiseTo) kind = 'all-in';
      }
      const id = DV.actionId(kind, to);
      if (note) mapping.push({ what: 'action', from: a.label, to: id, note });
      if (byId.has(id)) { const x = byId.get(id); x.frequency += a.frequency; x.evBB = null; x.label = x.label.replace(/\)$/, ' + ' + a.label + ')'); mapping.push({ what: 'action', from: a.label, to: id, note: 'merged with another chart action (EV not shown)' }); continue; }
      const act = { id, kind, toChips: to, toBB: to / bb, frequency: a.frequency, evBB: fin(a.evBB) ? a.evBB : null, evStdErr: null, evStatus: 'approximation', legal: true, label: null, chartLabel: a.label, chartToBB: a.toBB };
      act.label = R.actionLabel(act) + ' (chart: ' + a.label + ')';
      byId.set(id, act); order.push(act);
    }
    const warnings = (A.warnings || []).map((w) => warn(/^APPROXIMATION/.test(String(w)) ? 'approximation' : 'chart-warning', String(w)));
    if (!warnings.some((w) => w.code === 'approximation')) warnings.unshift(warn('approximation'));
    const parts = {
      source: { kind: 'approximation', label: 'APPROXIMATION - ' + A.source.label, detail: chartDetail(A, { mapping, rule: A.approximation ? A.approximation.rule : null, why: why || null }) },
      node: chartNode(ctx, A), hero: heroOf(dp, { class169: A.heroClass ? A.heroClass.name : R.heroClassName(dp.hero.cards) }),
      actions: order, betSizes: order.filter((a) => a.kind === 'raise' || a.kind === 'all-in').map((a) => a.toBB),
      aggregate: A.aggregate ? { scope: A.aggregate.scope, rangePct: A.aggregate.rangePct, frequencies: A.aggregate.frequencies } : null,
      coverage: { status: 'approximate', quality: { visited: null, rowFound: null, keyFound: null, evStatus: 'approximation', influence: null, maxFallbackShare: null, chart: true }, warnings },
      reproducibility: { specSha256: null, stateSha256: null, nodeOutputSha256: null, evBits: order.map((a) => (fin(a.evBB) ? MB.bitsOf(a.evBB) : null)), chartSha256: A.source.sha256, chartFile: A.source.file, chartId: A.source.chartId, seeds: null },
    };
    // the chart node is a nearby situation: its pot / price are the chart's, so the node identity checks do not apply to an approximation
    const forCheck = Object.assign({}, parts, { node: undefined });
    const v = DV.validate(dp, forCheck);
    const problems = v.problems.filter((p) => p.code !== 'node-missing');
    if (problems.length) return refusal(ctx, 'error', 'decision-validation-failed', 'The approximation failed the decision validation (' + problems.slice(0, 4).map((p) => p.code).join(', ') + ')',
      { attemptedKind: 'approximation', rejected: { actions: order, problems } }, { errors: problems.slice(0, 20) });
    parts.validation = { ok: true, problems: [] };
    return finish(ctx, parts);
  }

  // ------------------------------------------------------------------------------------------------------------ native path
  // 0.37.0 M6.5 package C (additive): opts.onEngineOutputs(kind, value) receives the translation, the training result and the raw
  // --node / --ev outputs of a native calculation (kind 'translation' | 'train' | 'node' | 'ev'), for the quality checks of the linked
  // analysis and the study tools. Never part of the result; a listener error never changes the analysis.
  function tap(ctx, kind, value) { if (typeof ctx.onEngineOutputs === 'function') { try { ctx.onEngineOutputs(kind, value); } catch (e) { /* ignored */ } } }
  async function nativeResult(ctx) {
    const dp = ctx.dp, rq = ctx.request, lim = rq.limits, bb = dp.format.bb;
    const deadline = ctx.t0 + lim.timeoutMs;
    const remaining = () => Math.floor(deadline - nowMs());
    const aborted = () => ctx.signal && ctx.signal.aborted;
    if (aborted()) return refusal(ctx, 'error', 'analysis-cancelled', 'The analysis was cancelled');
    // identity
    progress(ctx, 'identity', engineMode ? 'verifying the engine in effect (engine manager)' : 'verifying the EightMax 5.35 solver program');
    const t1 = nowMs(), id = await identity(); ctx.timing.identityMs = ms2(nowMs() - t1);
    ctx.solver = Object.assign({}, id.summary, { identityMs: id.ms });
    if (!id.ok) return refusal(ctx, 'error', id.code || 'solver-not-available', id.message || 'The solver program is not available');
    // Milestone 6.5: a native result needs a verified solver identity (R.validate), so an engine whose identity is not verified (an
    // unpinned development override) is refused BEFORE anything is trained, and nothing it made can enter the state cache
    if (id.engine && id.engine.identityVerified !== true) return refusal(ctx, 'error', 'identity-not-verified', 'The engine ' + id.engine.engineId + ' (' + id.engine.label + ', build ' + id.engine.build + ') has no verified identity (' + id.engine.identityBasis + '); nothing is trained with it. Pin it (EIGHTMAX_M65_MWCLI_SHA256 or a trusted manifest) to use it.');
    // translation
    progress(ctx, 'translate', 'translating the decision into an EightMax study (the 5.35 spec format, read by 5.35 and later engines)');
    const tr = T.translate(dp, translateOpts(rq));
    if (!tr.ok) return refusal(ctx, 'unsupported', tr.code, tr.reason, { stage: 'translation', details: tr.details || null });
    tap(ctx, 'translation', tr);
    const stream = { streams: lim.streams === 'deal' ? 'deal' : 'shared', batchDeals: lim.streams === 'deal' ? lim.batchDeals : 1 };
    const specText = JSON.stringify(tr.spec), specSha256 = sha256(specText), specCanonicalSha256 = sha256(tr.specCanonical);
    const nodeReqText = JSON.stringify(tr.node);
    const seeds = { actionSeed: tr.spec.actionSeed, rng: tr.spec.state.rng, actionRng: tr.spec.state.actionRng, evSeed: lim.evSeed, evSamples: lim.evSamples };
    const eng = id.engine || null;   // Milestone 6.5: the manager engine (null on the 6.4 path)
    const repro = { specSha256, specCanonicalSha256, specBytes: Buffer.byteLength(specText), deals: lim.deals, training: { streams: stream.streams, batchDeals: stream.batchDeals, iterations: null, trainingDeals: null }, stateSha256: null, stateBytes: null,
      nodeRequest: tr.node, nodeRequestSha256: sha256(nodeReqText), nodeOutputSha256: null, evRequest: null, evRequestSha256: null, evBits: [], evMethodUsed: null, seeds,
      build: id.verify.build || null, translation: { protocol: tr.spec.protocol, n: tr.spec.n, liveSeats: tr.liveSeats, menus: tr.menus, changes: tr.changes, model: tr.model, steps: tr.steps } };
    if (eng) repro.engine = { engineId: eng.engineId, engineVersion: eng.engineVersion, build: eng.build, label: eng.label, devOverride: eng.devOverride, status: eng.status, apiVersion: eng.apiVersion,
      capabilitiesSource: eng.capabilitiesSource, resultCompatibleWith: eng.resultCompatibleWith.slice(), manifestSha256: eng.manifestSha256, programSha256: eng.programSha256 };
    const quality = { visited: null, rowFound: null, keyFound: null, reachUsesUniform: null, evStatus: rq.ev ? 'not-run' : 'not-requested', evMethod: null, influence: null, maxFallbackShare: null, sampleFallbackShare: null, actionFallbackShare: null };
    const warnings = tr.model.assumptions.map((a) => warn('model-assumption', a));
    const resources = { peakRssMiB: null, stateBytes: null, threadsRequested: lim.threads, threadsUsed: null, streams: stream.streams, batchDeals: stream.batchDeals, trainingDeals: null, tableMiB: null, rows: null, states: null, wallSeconds: null };
    const fail = (code, message, detail) => refusal(ctx, 'error', code, message, Object.assign({ stage: detail && detail.stage }, detail || {}), { quality, warnings, reproducibility: repro, resources });
    if (aborted()) return fail('analysis-cancelled', 'The analysis was cancelled', { stage: 'translate' });
    // 0.37.0 Milestone 6.6 (package Q): the EV policy follows the engine's capabilities; an explicit policy the engine lacks is refused
    // BEFORE anything is trained (engine-feature-missing; never emulated). Without request.evStages: policy average, one run (6.5).
    const evStages = rq.evStages || null, evCaps = ET.evCapabilities(eng);
    const evPol = evStages ? ET.choosePolicy(evStages.policy, evCaps, eng ? 'engine ' + eng.engineId + ' (' + eng.engineVersion + ', build ' + eng.build + ')' : 'the pinned EightMax 5.35 program')
      : { ok: true, policy: 'average', requested: null, source: 'the 6.4 / 6.5 request (no evPolicy)', label: 'average strategy, uniform fallback where a row has no usable average (6.5)' };
    if (rq.ev && !evPol.ok) return refusal(ctx, 'unsupported', evPol.code, evPol.message, { stage: 'ev', requested: evPol.requested, evPolicies: evCaps.policies }, { quality, warnings, reproducibility: repro, resources });
    // state: cache or train
    let statePath = null, jobDir = null, cacheHit = false, trainInfo = null;
    let hit = null;
    if (cache && rq.useCache !== false) {
      if (!eng) hit = cache.get(specSha256, lim.deals, stream);
      // Milestone 6.5 (design 2.4): a state is reused only by its own build or a build that lists it in resultCompatibleWith
      // and only a state trained by an engine with a verified identity (meta.trainedBy, written by the put below)
      else for (const b of [eng.build].concat(eng.resultCompatibleWith)) { const x = cache.get(specSha256, lim.deals, Object.assign({}, stream, { engineBuild: b })); if (x && x.meta.build === b && eng.canReuse(b) && isObj(x.meta.trainedBy) && x.meta.trainedBy.identityVerified === true && x.meta.trainedBy.build === b) { hit = x; break; } }
    }
    if (hit) {
      progress(ctx, 'train', 'trained state found in the cache (' + lim.deals + ' deals)');
      const t2 = nowMs(), h = await MB.sha256File(hit.statePath); ctx.timing.cacheVerifyMs = ms2(nowMs() - t2);
      if (h.ok && h.sha256 === hit.meta.stateSha256) { statePath = hit.statePath; cacheHit = true; trainInfo = hit.meta.train || null; repro.stateSha256 = h.sha256; repro.stateBytes = h.bytes; }
      else cache.remove(hit.key);
    }
    const changed = async (stage) => { const v = await programChanged(); return v ? fail(v.code || 'solver-not-available', 'The solver program file changed after it was verified and failed the new check (' + stage + ' not started): ' + v.message, { stage }) : null; };
    if (!statePath) {
      if (remaining() < 1000) return fail('analysis-timeout', 'The analysis time limit (' + lim.timeoutMs + ' ms) was reached before training', { stage: 'train' });
      { const ch = await changed('train'); if (ch) return ch; }
      progress(ctx, 'train', 'training ' + lim.deals + ' deals (' + (stream.streams === 'deal' ? 'deal streams, batches of ' + stream.batchDeals + ', threads ' + lim.threads : 'shared stream: one training thread') + ', memory ' + lim.memMiB + ' MiB)');
      const t2 = nowMs();
      const tr2 = await bridge.train({ specText }, { deals: lim.deals, threads: lim.threads, memMiB: lim.memMiB, timeoutMs: Math.min(remaining(), MB.LIMITS.timeoutMs.max), signal: ctx.signal, keep: true });
      ctx.timing.trainMs = ms2(nowMs() - t2);
      if (!tr2.ok) tap(ctx, 'train', tr2);   // package C: the study tools record a refused training (e.g. the table limit) too
      if (!tr2.ok) return fail(tr2.code === 'solver-cancelled' && aborted() ? 'analysis-cancelled' : tr2.code, 'Training failed: ' + tr2.message, { stage: 'train', exitCode: tr2.exitCode, stderr: String(tr2.stderr || '').slice(0, 600) });
      const info = tr2.info || {};
      trainInfo = { totalDeals: tr2.totalDeals, iterations: tr2.totalIterations, streams: stream.streams, batchDeals: stream.batchDeals, threadsRequested: lim.threads, threadsUsed: tr2.threadsUsed,
        wallSeconds: tr2.wallSeconds, peakRssMiB: tr2.peakRssMiB, rows: info.rows, states: info.states, tableMiB: info.tableMiB, ms: tr2.ms };
      repro.stateSha256 = tr2.stateSha256; repro.stateBytes = tr2.stateBytes;
      tap(ctx, 'train', tr2);
      if (cache && rq.useCache !== false) {
        const p = cache.put(specSha256, lim.deals, tr2.statePath, Object.assign({ stateSha256: tr2.stateSha256, stateBytes: tr2.stateBytes, build: repro.build, train: trainInfo },
          eng ? { trainedBy: { engineId: eng.engineId, build: eng.build, label: eng.label, identityVerified: eng.identityVerified === true, programSha256: eng.programSha256, manifestSha256: eng.manifestSha256 } } : {}), eng ? Object.assign({}, stream, { engineBuild: eng.build }) : stream);
        bridge.cleanup(tr2.jobDir);
        if (!p.ok) return fail('state-cache-failed', 'The trained state could not be stored: ' + p.message, { stage: 'train' });
        statePath = p.statePath;
      } else { statePath = tr2.statePath; jobDir = tr2.jobDir; }
    }
    resources.stateBytes = repro.stateBytes;
    if (trainInfo) {
      // the deals mwcli trained (deal streams: whole batches, so ceil(deals / B) x B) and its iteration count, as it reported them
      resources.trainingDeals = trainInfo.totalDeals === undefined ? null : trainInfo.totalDeals;
      repro.training.trainingDeals = resources.trainingDeals; repro.training.iterations = trainInfo.iterations === undefined ? (stream.batchDeals === 1 ? resources.trainingDeals : null) : trainInfo.iterations;
    }
    if (trainInfo) Object.assign(resources, { peakRssMiB: trainInfo.peakRssMiB === undefined ? null : trainInfo.peakRssMiB, threadsUsed: trainInfo.threadsUsed === undefined ? null : trainInfo.threadsUsed,
      tableMiB: trainInfo.tableMiB === undefined ? null : trainInfo.tableMiB, rows: trainInfo.rows === undefined ? null : trainInfo.rows, states: trainInfo.states === undefined ? null : trainInfo.states, wallSeconds: trainInfo.wallSeconds === undefined ? null : trainInfo.wallSeconds });
    if (fin(resources.threadsUsed) && resources.threadsUsed < lim.threads) warnings.push(warn('threads-not-used', 'mwcli trained on ' + resources.threadsUsed + ' thread' + (resources.threadsUsed === 1 ? '' : 's') + ' although ' + lim.threads + ' were requested' + (stream.streams === 'shared' ? ' (the default shared action stream trains on one thread; limits.streams "deal" trains on more, as another strategy sample)' : ' (its own choice)')));
    if (cacheHit) { warnings.push(warn('cache-hit', 'The trained state came from the analysis cache (spec ' + specSha256.slice(0, 12) + '..., ' + lim.deals + ' deals, state ' + repro.stateSha256.slice(0, 12) + '...); peak RSS and table size are from that training'
      + (eng && hit && hit.meta.build !== eng.build ? '; it was trained by build ' + hit.meta.build + ', which this engine (build ' + eng.build + ') lists in resultCompatibleWith' : '')
      + (eng && hit && isObj(hit.meta.trainedBy) ? ' (trained by ' + hit.meta.trainedBy.engineId + ', ' + hit.meta.trainedBy.label + ')' : ''))); if (eng && hit) { repro.stateTrainedBy = hit.meta.build; repro.stateTrainedByEngine = Object.assign({}, hit.meta.trainedBy || {}); } }
    try {
      // node
      if (aborted()) return fail('analysis-cancelled', 'The analysis was cancelled', { stage: 'node' });
      if (remaining() < 1000) return fail('analysis-timeout', 'The analysis time limit was reached before the node query', { stage: 'node' });
      { const ch = await changed('node'); if (ch) return ch; }
      progress(ctx, 'node', 'reading the hero decision (mwcli --node)');
      const t3 = nowMs(), nd = await bridge.node({ specText }, statePath, tr.node, { memMiB: lim.memMiB, timeoutMs: Math.min(remaining(), MB.DEFAULTS.timeoutMs.node), signal: ctx.signal });
      ctx.timing.nodeMs = ms2(nowMs() - t3);
      if (!nd.ok) return fail(nd.code === 'solver-cancelled' && aborted() ? 'analysis-cancelled' : nd.code, 'Node query failed: ' + nd.message, { stage: 'node' });
      const out = nd.output; repro.nodeOutputSha256 = nd.outputSha256; repro.nodeOutputSha256Lf = nd.outputSha256Lf || null;
      tap(ctx, 'node', out);
      const chk = T.checkNode(tr, out, {});
      if (!chk.ok) return fail('node-mismatch', 'The engine node is not the recorded decision: ' + chk.problems.slice(0, 4).map((p) => p.code + ' ' + p.message).join('; '), { stage: 'node', problems: chk.problems });
      const it = out.hands.items.find((h) => h.i === tr.heroRangeIndex);
      quality.visited = out.node.visited === true; quality.rowFound = it.row === true; quality.keyFound = !!(it.key && it.key.found); quality.reachUsesUniform = it.reachUsesUniform === true;
      if (!quality.visited) warnings.push(warn('node-not-visited'));
      if (!quality.rowFound) warnings.push(warn('row-missing'));
      if (!quality.keyFound) warnings.push(warn('key-not-found'));
      if (quality.reachUsesUniform) warnings.push(warn('reach-uses-uniform'));
      if (!Array.isArray(it.average)) return fail('no-strategy-row', 'The hero hand ' + dp.hero.cards.join('') + ' has no stored strategy at this node after ' + lim.deals + ' deals: no frequencies to show (raise the deal budget)', { stage: 'node' });
      // An average that is EXACTLY uniform is the engine's starting strategy: the row's average sums were only ever updated while every
      // regret was zero (regret matching then plays 1/k each), so the row has not been trained yet. Those numbers are not a strategy and
      // are never shown as one (the same rule as a missing row; the stored row is kept in the error detail for inspection).
      if (it.average.length >= 2 && it.average.every((p) => fin(p) && Math.abs(p - 1 / it.average.length) <= UNIFORM_TOLERANCE)) {
        return fail('strategy-not-trained', 'The stored average strategy of ' + dp.hero.cards.join('') + ' at this node is exactly uniform (1/' + it.average.length + ' for each of ' + it.average.length +
          ' actions) after ' + lim.deals + ' deals: the engine has recorded only its starting strategy for this row, which is not a strategy; no frequencies are shown (raise the deal budget)',
          { stage: 'node', storedAverage: it.average.slice(), storedCurrent: Array.isArray(it.current) ? it.current.slice() : null });
      }
      const map = T.mapNodeActions(dp, out);
      // EV
      let evOut = null;
      if (rq.ev) {
        if (aborted()) return fail('analysis-cancelled', 'The analysis was cancelled', { stage: 'ev' });
        if (remaining() < 1000) return fail('analysis-timeout', 'The analysis time limit was reached before the EV query', { stage: 'ev' });
        const evReq = { path: tr.node.path.slice(), board: tr.node.board.slice(), hands: [tr.heroRangeIndex], policy: evPol.policy, method: rq.evMethod, samples: lim.evSamples, seed: lim.evSeed,
          timeLimitMs: Math.min(DEFAULTS.evTimeLimitMs, lim.timeoutMs), threads: lim.threads };
        repro.evRequest = evReq; repro.evRequestSha256 = sha256(JSON.stringify(evReq));
        { const ch = await changed('ev'); if (ch) return ch; }
        progress(ctx, 'ev', 'action EVs (mwcli --ev, ' + rq.evMethod + ', seed ' + lim.evSeed + ', ' + lim.evSamples + ' samples' + (evPol.policy !== 'average' ? ', policy ' + evPol.policy : '') + ')');
        // 0.37.0 Milestone 6.6 (package Q, design 3.2 item 1): two-stage EV when request.evStages enables it (the linked analyzer); the
        // judged run's output is used below exactly as the one 6.5 run was; both runs are recorded
        const potBB = tr.spec.rules.pot0 + tr.spec.rules.posted.reduce((x, y) => x + y, 0);
        const t4 = nowMs();
        const stg = await ET.runEvStages({ request: evReq, potBB, heroIndex: tr.heroRangeIndex, caps: evCaps, options: evStages || { enabled: false },
          nonBb: (o2) => ET.nonBbReason(o2, rq.payoff === 'icm' ? 'icm' : 'chip'), remainingMs: remaining, bridgeTimeoutMs: Math.min(remaining(), MB.DEFAULTS.timeoutMs.ev),
          runEv: async (req2, ro) => {
            if (req2 !== evReq) {
              const v = await programChanged(); if (v) return { ok: false, code: v.code || 'solver-not-available', message: 'The solver program file changed after it was verified (second EV run not started): ' + v.message };
              if (aborted()) return { ok: false, code: 'solver-cancelled', message: 'The analysis was cancelled' };
              progress(ctx, 'ev', 'second EV run (independent seed ' + req2.seed + ', ' + req2.samples + ' samples; the first run\'s 95 % half width was above 2 % of the pot)');
            }
            return bridge.ev({ specText }, statePath, req2, { memMiB: lim.memMiB, threads: lim.threads, timeoutMs: Math.max(1000, Math.min(remaining(), ro.timeoutMs)), signal: ctx.signal });
          } });
        const ev = stg.final;
        ctx.timing.evMs = ms2(nowMs() - t4);
        repro.evRequest = stg.finalRequest; repro.evRequestSha256 = sha256(JSON.stringify(stg.finalRequest));
        quality.evPolicy = { used: evPol.policy, requested: evPol.requested, source: evPol.source, label: evPol.label, engineEvPolicies: evCaps.policies.slice(), engineEvPoliciesSource: evCaps.policiesSource };
        if (evStages) {
          quality.evTwoStage = stg.twoStage; quality.evRuns = stg.runs;
          repro.evRuns = stg.runs.map((x) => ({ role: x.role, judged: x.judged, seed: x.seed, samplesRequested: x.samplesRequested, policy: x.policy, status: x.status, requestSha256: x.requestSha256, outputSha256: x.outputSha256, evBits: x.evBits }));
          for (const w of ET.stageWarnings(stg)) warnings.push(warn(w.code, w.message));
        }
        tap(ctx, 'ev-stages', stg);
        if (!ev.ok) {
          if (aborted()) return fail('analysis-cancelled', 'The analysis was cancelled', { stage: 'ev' });
          quality.evStatus = 'error'; warnings.push(warn('ev-unavailable', 'EV query failed (' + ev.code + '): ' + ev.message + '; frequencies are shown without EVs'));
          ctx.extraErrors.push({ code: ev.code, message: 'EV query failed: ' + ev.message });
        } else {
          evOut = ev.output; repro.evOutputSha256 = ev.outputSha256; ctx.evUtility = evOut.utility || null;
          tap(ctx, 'ev', evOut);
          const h = evOut.hands.find((x) => x.i === tr.heroRangeIndex) || evOut.hands[0];
          quality.evStatus = evOut.status; quality.evMethod = h ? h.method || evOut.method : evOut.method;
          const cov = evOut.coverage || {};
          quality.influence = R.INFLUENCE.includes(cov.influence) ? cov.influence : null;
          quality.maxFallbackShare = fin(cov.maxActionFallbackShare) ? cov.maxActionFallbackShare : null;
          quality.sampleFallbackShare = fin(cov.sampleFallbackShare) ? cov.sampleFallbackShare : null;
          quality.actionFallbackShare = h && Array.isArray(h.fallbackShare) ? h.fallbackShare.slice() : null;
          quality.evWarning = typeof cov.warning === 'string' ? cov.warning : null;
          quality.maxCurrentShare = fin(cov.maxActionCurrentShare) ? cov.maxActionCurrentShare : null;   // 6.6: averageThenCurrent (5.37)
          quality.evCoverage = { maxActionFallbackShare: quality.maxFallbackShare, maxActionCurrentShare: quality.maxCurrentShare };
          repro.evMethodUsed = quality.evMethod;
          if (evOut.status !== 'completed' || !h || h.available === false || h.status === 'partial') {
            warnings.push(warn('ev-incomplete', 'The EV calculation ended ' + evOut.status + (h && h.status ? ' (hand ' + h.status + ')' : '') + ': its numbers are not used'));
            ctx.extraErrors.push({ code: 'ev-incomplete', message: 'mwcli --ev status ' + evOut.status + '; EVs withheld' });
            evOut = null;
          } else {
            if (quality.influence === 'substantial') warnings.push(warn('influence-substantial', cov.warning || null));
            else if (quality.influence === 'notable') warnings.push(warn('influence-notable', cov.warning || null));
            const high = (quality.actionFallbackShare || []).map((s, i) => [s, i]).filter(([s]) => fin(s) && s >= FALLBACK_HIGH);
            if (high.length) warnings.push(warn('fallback-share-high', 'EV fallback share >= 25 % for ' + high.map(([s, i]) => (out.actions[i] ? out.actions[i].name + ' ' + out.actions[i].to : 'slot ' + i) + ' (' + (s * 100).toFixed(1) + ' %)').join(', ')));
            repro.evBits = map.actions.map((a) => (Array.isArray(h.evBits) ? h.evBits[a.slot] || null : null));
            evOut = h;
          }
        }
      } else warnings.push(warn('ev-not-run'));
      // actions
      const actions = map.actions.map((a) => {
        const evOk = evOut && Array.isArray(evOut.ev) && fin(evOut.ev[a.slot]);
        return { id: a.id, kind: a.kind, toChips: a.toChips, toBB: a.toChips === null ? null : a.toChips / bb, frequency: it.average[a.slot],
          evBB: evOk ? evOut.ev[a.slot] : null, evStdErr: evOk && Array.isArray(evOut.stdErr) && fin(evOut.stdErr[a.slot]) ? evOut.stdErr[a.slot] : null,
          evStatus: evOk ? 'completed' : quality.evStatus, legal: a.legal, label: null, slot: a.slot, engineName: a.name, engineToBB: a.engineTo, exactChips: a.exactChips, rounded: a.rounded,
          evFromDecisionBB: evOk && Array.isArray(evOut.fromDecision) && fin(evOut.fromDecision[a.slot]) ? evOut.fromDecision[a.slot] : null,
          fallbackShare: evOk && Array.isArray(evOut.fallbackShare) && fin(evOut.fallbackShare[a.slot]) ? evOut.fallbackShare[a.slot] : null };
      });
      for (const a of actions) a.label = R.actionLabel(a);
      // 0.37.0 Milestone 6.6 (package Q, design 3.2 items 2 and 4): per-action average / current shares and the fallback contribution
      for (const a of actions) { const sh = evOut ? ET.actionShares(evOut, a.slot) : { averageShare: null, currentShare: null }; a.averageShare = sh.averageShare; a.currentShare = sh.currentShare; }
      quality.fallbackByAction = evOut ? ET.fallbackByAction(evOut, quality.evCoverage || null, actions, evPol.policy, quality.evTwoStage ? quality.evTwoStage.judged : 'first')
        : { available: false, reason: rq.ev ? 'no completed EV (' + quality.evStatus + ')' : 'EV not requested', policy: evPol.policy, actions: [] };
      quality.currentContinuation = ET.currentContinuation(quality.fallbackByAction);
      if (actions.some((a) => a.rounded)) warnings.push(warn('rounded-size', 'Engine sizes shown in whole chips: ' + actions.filter((a) => a.rounded).map((a) => a.engineToBB + ' bb -> ' + a.toChips + ' chips').join(', ')));
      for (const x of map.notInTree) warnings.push(warn('not-in-tree', x.id + ': ' + x.reason));
      if (dp.tournamentContext && rq.payoff !== 'icm') warnings.push(warn('icm-context'));
      const history = (out.history || []).map((h) => (h.chance ? Object.assign({ chance: true }, h) : Object.assign({}, h)));
      let di = 0; for (const h of history) { if (h.chance) continue; const st = tr.steps[di++]; if (st) { h.historyIndex = st.historyIndex; h.tableSeat = st.tableSeat; h.position = st.position; h.type = st.type; } }
      const parts = {
        source: { kind: 'native-calculation',
          label: (eng ? 'EightMax ' + eng.engineVersion + ' native calculation (' + (eng.devOverride ? 'dev-override, ' : '') + 'engine ' + eng.engineId + ', mwcli build ' + repro.build + ')' : 'EightMax 5.35 native calculation (mwcli build ' + repro.build + ')') + ' / ' + (fin(resources.trainingDeals) ? resources.trainingDeals : lim.deals).toLocaleString('en-US') + ' deals / seed ' + rq.seed + ' / ' + tr.model.payoff + ' / ' + tr.spec.abstraction + ' abstraction / ' + rq.menus + ' menus'
            + (stream.streams === 'deal' ? ' / deal streams (batches of ' + stream.batchDeals + ')' : ''),
          detail: { engine: eng ? 'EightMax ' + eng.engineVersion + ' multiway (mwcli spec protocol ' + tr.spec.protocol + ')' : T.ENGINE, build: repro.build, deals: lim.deals, trainingDeals: resources.trainingDeals, streams: stream.streams, batchDeals: stream.batchDeals, iterations: repro.training.iterations,
            threadsRequested: lim.threads, threadsUsed: resources.threadsUsed, abstraction: tr.spec.abstraction, payoff: tr.model.payoff, protocol: tr.spec.protocol,
            n: tr.spec.n, liveSeats: tr.liveSeats, model: tr.model, menus: tr.menus, changes: tr.changes, recordedAction: tr.recordedAction, cacheHit, train: trainInfo,
            evConvention: evOut && evOut !== null ? 'evBB = the engine\'s action EV in big blinds: net chips of the hero relative to the study root (plus its own ante); evFromDecisionBB adds the chips already committed at this decision' : null,
            evUtility: rq.ev && ctx.evUtility ? ctx.evUtility : null, notInTree: map.notInTree, engineManager: eng ? repro.engine : undefined } },
        node: { path: tr.node.path.slice(), board: dp.board.slice(), stateId: out.node.stateId, history, matchesRecordedLine: chk.ok, street: out.node.street, pot: out.node.pot, price: out.node.price,
          heroStack: out.node.behind[out.node.actor], effectiveStack: r6(dp.effectiveStack / bb), engineEffectiveStack: out.node.effectiveStack, actor: out.node.actor, facing: out.node.facing,
          visited: out.node.visited, notInTree: map.notInTree },
        hero: heroOf(dp, { rangeIndex: tr.heroRangeIndex, rangeSeat: tr.node.rangeSeat, key: it.key || null }),
        actions, betSizes: actions.filter((a) => a.kind === 'raise' || a.kind === 'all-in').map((a) => a.toBB),
        aggregate: out.aggregate ? { scope: 'the hero\'s whole range at this node, engine average strategy (reach-weighted)', frequencies: map.actions.map((a) => ({ id: a.id, frequency: Array.isArray(out.aggregate.average) ? out.aggregate.average[a.slot] : null })),
          rangeMass: out.aggregate.rangeMass, averageCoveredMass: out.aggregate.averageCoveredMass, coverage: out.aggregate.coverage } : null,
        coverage: { status: 'exact', quality, warnings },
        reproducibility: repro, resources,
      };
      if (evOut === null && rq.ev) parts.actions.forEach((a) => { a.evBB = null; a.evStdErr = null; });
      return validated(ctx, parts, map.problems.filter((p) => p.code !== 'engine-action-illegal'));
    } finally {
      if (jobDir) bridge.cleanup(jobDir);
    }
  }

  // ------------------------------------------------------------------------------------------------------------ analyze
  async function analyzeOne(record, k, opts) {
    const o = isObj(opts) ? opts : {};
    const ctx = { t0: nowMs(), tool: o.tool || TOOL, timing: { identityMs: null, trainMs: null, nodeMs: null, evMs: null, lookupMs: null, replayMs: null, cacheVerifyMs: null, totalMs: null },
      signal: o.signal || null, onProgress: o.onProgress, onEngineOutputs: o.onEngineOutputs || null, extraErrors: [], dp: null, solver: null, request: null, input: null, resources: null };
    const nr = normaliseRequest(o);
    ctx.request = Object.assign({}, nr.request, { useCache: o.useCache !== false });
    ctx.input = { recordKey: null, recordSha256: null, actionIndex: isInt(k) && k >= 0 ? k : null, decisionPoint: null, record: null };
    try {
      if (closed) return refusal(ctx, 'error', 'analyzer-closed', 'The analyzer was closed');
      if (!nr.ok) {
        // the result's request block holds valid values only (the defaults); what was asked is kept in source.detail.given
        let given = null; try { given = JSON.parse(JSON.stringify({ source: o.source, allowApproximation: o.allowApproximation, limits: o.limits, evMethod: o.evMethod, ev: o.ev, seed: o.seed, rng: o.rng, menus: o.menus, payoff: o.payoff, evTwoStage: o.evTwoStage, evPolicy: o.evPolicy })); } catch (e) { given = null; }
        ctx.request = Object.assign({}, normaliseRequest({}).request, { useCache: o.useCache !== false });
        return refusal(ctx, 'error', 'invalid-request', 'Invalid request: ' + nr.problems.join('; '), { problems: nr.problems, given });
      }
      progress(ctx, 'replay', 'replaying the recorded hand');
      const t1 = nowMs(), pr = parseRecord(record);
      if (!pr.ok) { ctx.timing.replayMs = ms2(nowMs() - t1); return refusal(ctx, 'error', 'invalid-record', pr.message); }
      const rec = pr.record, rv = RH.validate(rec);
      ctx.input.recordKey = RH.recordKey(rec); ctx.input.recordSha256 = rv.ok ? sha256(RH.toLine(rec)) : null;
      if (o.embedRecord !== false && rv.ok) ctx.input.record = RH.canonical(rec);
      if (!rv.ok) { ctx.timing.replayMs = ms2(nowMs() - t1); return refusal(ctx, 'error', 'invalid-record', 'The record does not validate: ' + rv.errors.slice(0, 4).map((e) => e.code + ' ' + (e.field || '') + ' ' + e.message).join('; '), { errors: rv.errors.slice(0, 20) }); }
      if (!isInt(k) || k < 0) { ctx.timing.replayMs = ms2(nowMs() - t1); return refusal(ctx, 'error', 'invalid-action-index', 'The action index must be a whole number >= 0'); }
      const dp = HR.decisionPoint(rec, k); ctx.timing.replayMs = ms2(nowMs() - t1);
      ctx.dp = dp.ok ? dp : null;
      ctx.input.decisionPoint = R.decisionPointSummary(dp, { tags: dp.ok ? HR.classify(dp) : [] });
      if (!dp.ok) return refusal(ctx, 'error', 'invalid-decision-point', 'The decision point cannot be reconstructed: ' + (dp.problems || []).slice(0, 4).map((p) => p.code + ' ' + p.message).join('; '), { problems: dp.problems });
      const rq = ctx.request;
      let lookup = null;
      if (rq.source === 'auto' || rq.source === 'precomputed') {
        progress(ctx, 'lookup', 'looking for an exact precomputed chart');
        const t2 = nowMs(); lookup = CS.lookup(dp, { includeRange: true, payoff: rq.payoff, root }); ctx.timing.lookupMs = ms2(nowMs() - t2);
        if (lookup.ok) return precomputedResult(ctx, lookup);
        if (rq.source === 'precomputed') {
          if (rq.allowApproximation) {
            const ap = CS.approximate(dp, { allowApproximation: true, root });
            if (ap.ok) return approximationResult(ctx, ap, 'no exact chart: ' + (lookup.reasons || []).join('; '));
            return refusal(ctx, 'unsupported', lookup.code || 'no-exact-precomputed-strategy', 'No exact precomputed strategy and no approximation: ' + (lookup.reasons || []).concat(ap.reasons || [ap.message || ap.code]).join('; '),
              { stage: 'lookup', reasons: lookup.reasons || [], tried: lookup.tried || [], approximation: { code: ap.code, reasons: ap.reasons || null } });
          }
          return refusal(ctx, 'unsupported', lookup.code || 'no-exact-precomputed-strategy', 'No exact precomputed strategy for this decision: ' + (lookup.reasons || [lookup.message || '']).join('; '),
            { stage: 'lookup', reasons: lookup.reasons || [], tried: lookup.tried || [], byLibrary: lookup.byLibrary || null });
        }
      }
      const nat = await nativeResult(ctx);
      if (lookup && !lookup.ok && nat.source && nat.source.detail) nat.source.detail.chartLookup = { code: lookup.code, reasons: lookup.reasons || [], tried: lookup.tried || [] };
      if (lookup && !lookup.ok && nat.source.kind === 'none' && !(rq.allowApproximation && rq.source === 'auto')) {
        nat.errors = nat.errors.concat([{ code: lookup.code || 'no-exact-precomputed-strategy', message: 'No exact precomputed strategy either: ' + (lookup.reasons || [lookup.message || '']).join('; ') }]);
      }
      if (nat.source.kind === 'none' && rq.allowApproximation && rq.source === 'auto' && !/cancelled/.test(nat.errors[0] ? nat.errors[0].code : '')) {
        const ap = CS.approximate(dp, { allowApproximation: true, root });
        if (ap.ok) { ctx.timing.totalMs = null; return approximationResult(ctx, ap, 'native calculation not possible: ' + nat.errors[0].code + ' - ' + nat.errors[0].message); }
      }
      if (ctx.extraErrors.length && nat.source.kind !== 'none') { nat.errors = nat.errors.concat(ctx.extraErrors); }
      return nat;
    } catch (e) {
      return refusal(ctx, 'error', 'analyzer-error', 'Analyzer error: ' + msgOf(e));
    }
  }

  // ------------------------------------------------------------------------------------------------------------ verify a saved result
  /** Re-reconstructs, re-validates and re-derives a saved result; with recompute:true (native) it is recalculated and the hashes compared.
   *  opts: {record (when the result does not embed it), recompute, useCache (recompute; default false = train again), signal, onProgress}. */
  async function verifyResult(result, opts) {
    const o = opts || {}, checks = [], check = (name, ok, detail) => { checks.push({ name, ok: !!ok, detail: detail || '' }); return !!ok; };
    let numbers = null;   // null: no numbers (a refusal); false: not re-checked; true: re-checked bit for bit
    const verdictOf = (ok) => (!ok ? 'rejected' : numbers === false ? 'structure-verified' : 'verified');
    const done = (extra) => { const ok = checks.length > 0 && checks.every((x) => x.ok); return Object.assign({ ok, verdict: verdictOf(ok), numbersVerified: ok ? numbers : false, checks }, extra || {}); };
    try {
      const sv = R.validate(result);
      check('result format and honesty rules', sv.ok, sv.problems.slice(0, 5).map((p) => p.code + ': ' + p.message).join('; '));
      if (!isObj(result) || !isObj(result.input)) { check('input block present', false, 'the result has no input block'); return done(); }
      const recIn = o.record || result.input.record;
      const pr = recIn ? parseRecord(recIn) : { ok: false, message: 'the result does not embed its record and none was given' };
      if (!check('record available', pr.ok, pr.ok ? '' : pr.message)) return done();
      const rec = pr.record, rv = RH.validate(rec);
      if (!check('record validates', rv.ok, rv.ok ? '' : rv.errors.slice(0, 3).map((e) => e.code + ' ' + e.message).join('; '))) return done();
      check('record SHA-256', sha256(RH.toLine(rec)) === result.input.recordSha256, sha256(RH.toLine(rec)) + ' vs ' + result.input.recordSha256);
      check('record key', RH.recordKey(rec) === result.input.recordKey, RH.recordKey(rec) + ' vs ' + result.input.recordKey);
      const k = result.input.actionIndex, dp = HR.decisionPoint(rec, k);
      const dps = R.decisionPointSummary(dp, { tags: dp.ok ? HR.classify(dp) : [] });
      const same = JSON.stringify(dps) === JSON.stringify(result.input.decisionPoint);
      check('decision point reconstructed (HandLedger) and equal to the saved one', dp.ok && same, dp.ok ? (same ? '' : 'the reconstructed decision point differs') : (dp.problems || []).map((p) => p.code).join(', '));
      if (!dp.ok) return done();
      const kind = result.source && result.source.kind, rq = result.request || {};
      if (kind !== 'none') numbers = false;
      // Milestone 6.5: an insufficiently trained result (quality gate 'enforce') is a refusal (source none, no actions) that keeps the
      // figures it withheld in source.detail.withheld; they are shown labelled WITHHELD, so the result carries numbers and is at most
      // 'structure-verified' (the 'verified' of a refusal is for one with no numbers). Neither this check nor --recompute (native
      // results only) re-checks them, and the check list says so
      const withheldActs = kind === 'none' && isObj(result.source.detail) && isObj(result.source.detail.withheld) && Array.isArray(result.source.detail.withheld.actions) ? result.source.detail.withheld.actions : [];
      if (withheldActs.length) numbers = false;
      // the saved numbers agree with their own bit records (reproducibility.evBits: per engine slot for a native result, per action
      // for a chart result); this checks the result's internal consistency, not the solver
      const bitsOk = evBitsConsistent(result);
      if (bitsOk !== null) check('EV bits recorded in reproducibility.evBits equal the shown EVs', bitsOk.ok, bitsOk.detail);
      if (kind !== 'none') {
        // an approximation's node is the chart's nearby situation: as in approximationResult, its node identity checks do not apply
        const v = kind === 'approximation' ? (() => { const x = DV.validate(dp, Object.assign({}, result, { node: undefined })); const pr = x.problems.filter((p) => p.code !== 'node-missing'); return { ok: pr.length === 0, problems: pr }; })() : DV.validate(dp, result);
        check('every action legal (decision validator' + (kind === 'approximation' ? ', actions only: the node is the chart\'s nearby situation' : '') + ')', v.ok, v.problems.slice(0, 5).map((p) => p.code + ': ' + p.message).join('; '));
      } else check('no actions on a refusal', Array.isArray(result.actions) && result.actions.length === 0, '');
      if (kind === 'native-calculation' || (kind === 'none' && result.reproducibility && result.reproducibility.specSha256) || (kind === 'none' && result.source.detail && result.source.detail.stage === 'translation')) {
        const nr = normaliseRequest(Object.assign({}, rq, { useCache: undefined }));
        const tr = T.translate(dp, translateOpts(nr.request));
        if (kind === 'none' && result.source.detail.stage === 'translation') check('translation refused again with the same code', !tr.ok && tr.code === result.source.detail.code, tr.ok ? 'now translates' : tr.code);
        else {
          const rp = result.reproducibility || {};
          check('translation: spec SHA-256 re-derived', tr.ok && sha256(JSON.stringify(tr.spec)) === rp.specSha256, tr.ok ? sha256(JSON.stringify(tr.spec)) + ' vs ' + rp.specSha256 : tr.code);
          check('translation: canonical spec SHA-256 re-derived', tr.ok && sha256(tr.specCanonical) === rp.specCanonicalSha256, '');
          check('translation: node request re-derived', tr.ok && sha256(JSON.stringify(tr.node)) === rp.nodeRequestSha256, '');
        }
      }
      if (kind === 'precomputed-strategy' || kind === 'approximation') {
        const L = kind === 'precomputed-strategy' ? CS.lookup(dp, { includeRange: true, payoff: rq.payoff || 'chip', root }) : CS.approximate(dp, { allowApproximation: true, root });
        const d = result.source.detail || {};
        if (check('chart lookup repeated', L.ok, L.ok ? '' : (L.reasons || [L.code]).join('; '))) {
          check('same chart file (SHA-256)', L.source.sha256 === d.sha256 && L.source.chartId === d.chartId, L.source.sha256 + ' ' + L.source.chartId);
          const fr = (kind === 'precomputed-strategy' ? L.actions.map((a) => [a.label, MB.bitsOf(a.frequency), fin(a.evBB) ? MB.bitsOf(a.evBB) : null]) : null);
          const saved = kind === 'precomputed-strategy' ? result.actions.map((a) => [a.chartLabel, MB.bitsOf(a.frequency), fin(a.evBB) ? MB.bitsOf(a.evBB) : null]) : null;
          if (fr) { if (check('chart frequencies and EVs bit-identical', JSON.stringify(fr) === JSON.stringify(saved), '')) numbers = true; }
          else {
            // an approximation: the chart actions mapped again (merged actions add their frequencies in chart order)
            const ap = approxBits(result.actions, L.actions);
            if (check('approximation: chart frequencies and EVs bit-identical (after the action mapping)', ap.ok, ap.detail)) numbers = true;
          }
        }
      }
      if (kind === 'none' && result.source.detail && result.source.detail.stage === 'lookup') {
        const L = CS.lookup(dp, { payoff: rq.payoff || 'chip', root });
        check('chart lookup refused again with the same reasons', !L.ok && JSON.stringify(L.reasons || []) === JSON.stringify(result.source.detail.reasons || []), L.ok ? 'now found' : '');
      }
      let recomputed = null;
      if (o.recompute && kind === 'native-calculation') {
        const r2 = await analyzeOne(rec, k, Object.assign({}, rq, { source: 'native', useCache: o.useCache === true, signal: o.signal, onProgress: o.onProgress, tool: (result.createdBy && result.createdBy.tool) || TOOL }));
        const a = stableHashes(result), b = stableHashes(r2);
        recomputed = { status: r2.coverage.status, hashes: b, timing: r2.timing, resources: r2.resources, errors: r2.errors };
        check('recomputed: still a native calculation', r2.source.kind === 'native-calculation', r2.errors.map((e) => e.code).join(', '));
        for (const key of ['specSha256', 'stateSha256', 'evRequestSha256']) check('recomputed: ' + key + ' identical', a[key] === b[key], b[key] + ' vs ' + a[key]);
        // the node output compared without its line ends: mwcli.exe (Windows) writes CRLF, the Linux build LF, the JSON is the same. A
        // result saved before Milestone 6.4 round 8 has no nodeOutputSha256Lf: its raw hash is used (LF when it was made on Linux)
        { const la = a.nodeOutputSha256Lf || a.nodeOutputSha256, lb = b.nodeOutputSha256Lf || b.nodeOutputSha256;
          check('recomputed: nodeOutputSha256 identical', la === lb, (a.nodeOutputSha256 === b.nodeOutputSha256 ? 'byte-identical' : la === lb ? 'identical apart from the line ends' : 'different') + ': ' + b.nodeOutputSha256 + ' vs ' + a.nodeOutputSha256); }
        check('recomputed: EV bits identical', JSON.stringify(a.evBits) === JSON.stringify(b.evBits), JSON.stringify(b.evBits));
        if (check('recomputed: actions and frequency bits identical', JSON.stringify(a.actions) === JSON.stringify(b.actions), '')) numbers = true;
      }
      if (withheldActs.length) checks.push({ name: 'withheld figures (' + withheldActs.length + ' action(s) of the insufficiently trained strategy, shown labelled WITHHELD) NOT re-checked, also not with --recompute', ok: true, detail: 'structure verified only', notChecked: true });
      if (kind === 'native-calculation' && !o.recompute) checks.push({ name: 'solver numbers (state, node output, frequencies, EVs) NOT re-checked: run verify-result with --recompute', ok: true, detail: 'structure verified only', notChecked: true });
      return done({ recomputed });
    } catch (e) { checks.push({ name: 'verification error', ok: false, detail: msgOf(e) }); return done(); }
  }

  function close() { closed = true; if (bridge) bridge.cleanupAll(); }

  return Object.freeze({ analyze: analyzeOne, identity, verifyResult, cache, close, config: Object.freeze({ root, workBase, cacheDir: cache ? cache.dir : null, engineMode }), engineManager: c.engineManager || null });
}

/** 0.37.0 Milestone 6.6 (package W1): the solver block when the engine manager has no usable engine. The 6.5 analyzer named the pinned
 *  5.35 program here (SI.summary), so a refusal and the service's "Active solver" row named an engine that was not in use. */
const NO_ENGINE_SUMMARY = Object.freeze({ name: 'EightMax', version: null, build: null, program: null, programSha256: null, kind: 'no-engine', identityVerified: false });
/** Milestone 6.5: the solver block of a result made with a manager engine (app-relative program path, engine identity and label). */
function engineResultSummary(e, root) {
  return Object.freeze({ name: 'EightMax', version: e.engineVersion, build: e.build, program: SI.displayProgram(e.program, root), programSha256: e.programSha256,
    kind: e.devOverride ? 'dev-override' : 'engine-' + e.origin, identityVerified: !!e.identityVerified, engineId: e.engineId, label: e.label, devOverride: e.devOverride,
    status: e.status, apiVersion: e.apiVersion, capabilitiesSource: e.capabilitiesSource, identityBasis: e.identityBasis });
}
/** Milestone 6.5 entry point: an analyzer that always obtains its engine through the engine manager (cfg.engineManager, or one made from
 *  cfg.root / cfg.env / cfg.dataDir / cfg.platform / cfg.engineChildEnv). */
function createAnalyzer65(cfg) {
  const c = isObj(cfg) ? Object.assign({}, cfg) : {};
  if (!c.engine && !c.engineManager) c.engineManager = EM.createManager({ root: c.root, env: c.env, dataDir: c.dataDir, platform: c.platform, childEnv: c.engineChildEnv, workBase: c.workBase });
  delete c.testProgram;   // the 6.5 path never uses the 6.4 test-program hook
  return createAnalyzer(c);
}
async function analyze65(record, k, opts, cfg) {
  const a = createAnalyzer65(cfg || {});
  try { return await a.analyze(record, k, opts); } finally { a.close(); }
}

/** One-off analysis with a fresh analyzer (cache in the default work base unless cfg says otherwise). Never rejects. */
async function analyze(record, k, opts, cfg) {
  const a = createAnalyzer(cfg || {});
  try { return await a.analyze(record, k, opts); } finally { a.close(); }
}

module.exports = Object.freeze({ TOOL, APP_ROOT, DEFAULTS, BOUNDS, DEAL_BATCH_DEFAULT, FALLBACK_HIGH, normaliseRequest, translateOpts, createStateCache, createAnalyzer, analyze, stableHashes, parseRecord,
  createAnalyzer65, analyze65, engineResultSummary });
