/* EightMax Test Workbench 0.36.2 Milestone 4.0: ACTION TIMELINE - where the time of one automated action goes.
 *
 * One ActionTimeline per decision records the monotonic time (performance.now(), milliseconds) of each pipeline stage:
 *   capture-queued, capture-begin, capture-end, recognition-begin, recognition-end, state-validated, decision-ready, submitted,
 *   enqueued, lease-acquired, target-verified, move-begin, move-end, click-done, driver-ack, lease-released, confirm-begin,
 *   state-confirmed, action-released
 * A stage is recorded once (the first mark wins); a stage that did not happen (an action refused before input, a confirmation that
 * never started) stays absent, so every interval below is computed only from the marks that exist - nothing is estimated.
 * The input driver reports its own phases (queue wait, checks, movement, pre-click wait, focus, double-click guard, hold, input
 * drain) relative to the start of its operation; they are placed on this clock between the request and the reply (driverPhases()).
 * Measurement only: nothing here changes what the pipeline does, and a timeline never authorises anything.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WorkbenchActionTimeline = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const mono = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const STAGES = Object.freeze([
    ['capture-queued', 'Capture request queued'], ['capture-begin', 'Capture begins'], ['capture-end', 'Capture completes'],
    ['recognition-begin', 'Screen recognition begins'], ['recognition-end', 'Recognition completes'], ['state-validated', 'Game state validated'],
    ['decision-ready', 'Strategy decision available'], ['submitted', 'Decision submitted to the scheduler'], ['enqueued', 'Decision enters the queue'],
    ['lease-acquired', 'Input lease acquired'], ['target-verified', 'Target window verified (fresh capture inside the lease)'], ['wager-begin', 'Wager entry begins (raises only)'], ['wager-end', 'Wager typed and read back'], ['move-begin', 'Cursor movement begins'],
    ['move-end', 'Cursor reaches the destination'], ['click-done', 'Mouse button pressed and released'], ['driver-ack', 'Driver acknowledgement received'],
    ['lease-released', 'Input lease released'], ['confirm-begin', 'Action confirmation begins'], ['state-confirmed', 'Simulator state change confirmed'],
    ['action-released', 'Action state released']]);
  const STAGE_NAMES = Object.freeze(STAGES.map((s) => s[0]));
  /** Intervals reported for every action: [name, from stage, to stage, meaning]. */
  const INTERVALS = Object.freeze([
    ['captureQueueMs', 'capture-queued', 'capture-begin', 'waiting for a host request slot before the capture'],
    ['captureMs', 'capture-begin', 'capture-end', 'capture request, transfer and image decoding'],
    ['recognitionMs', 'recognition-begin', 'recognition-end', 'screen recognition of the frame'],
    ['validationMs', 'recognition-end', 'state-validated', 'hand-state reconstruction and validation'],
    ['decisionMs', 'state-validated', 'decision-ready', 'strategy decision'],
    ['submitMs', 'decision-ready', 'submitted', 'executor checks before submission'],
    ['enqueueMs', 'submitted', 'enqueued', 'submission to queue entry'],
    ['queueWaitMs', 'enqueued', 'lease-acquired', 'waiting for the single cursor (scheduler queue)'],
    ['revalidationMs', 'lease-acquired', 'target-verified', 'fresh capture inside the lease: same frame, same window rectangle'],
    ['wagerMs', 'wager-begin', 'wager-end', 'raise only: move to the amount field, click, clear, type, read back'],
    ['preMoveMs', 'target-verified', 'move-begin', 'lifecycle guard, driver request, driver queue and identity checks (a raise includes its wager entry: wagerMs)'],
    ['moveMs', 'move-begin', 'move-end', 'cursor movement'],
    ['clickMs', 'move-end', 'click-done', 'pre-click wait, window raise, double-click guard, button hold'],
    ['ackMs', 'click-done', 'driver-ack', 'input drain and driver reply'],
    ['leaseTailMs', 'driver-ack', 'lease-released', 'work after the reply that still holds the lease (settle in the lease)'],
    ['settleOutsideMs', 'lease-released', 'confirm-begin', 'settle after the lease was released (cursor free for other tables)'],
    ['confirmMs', 'confirm-begin', 'state-confirmed', 'confirmation: captures until the simulator shows the action'],
    ['releaseMs', 'state-confirmed', 'action-released', 'bookkeeping after the confirmation'],
    // derived spans
    ['leaseOccupancyMs', 'lease-acquired', 'lease-released', 'exclusive cursor time used by this action'],
    ['inputServiceMs', 'lease-acquired', 'driver-ack', 'lease start to driver acknowledgement'],
    ['schedulingDelayM32Ms', 'enqueued', 'target-verified', 'Milestone 3.2 "scheduling delay" definition (queue wait + in-lease revalidation)'],
    ['actionLatencyMs', 'capture-end', 'state-confirmed', 'frame captured to action confirmed (Milestone 3.2 "action latency")'],
    ['endToEndMs', 'capture-queued', 'action-released', 'whole action from the capture request'],
  ]);
  const INTERVAL_NAMES = Object.freeze(INTERVALS.map((i) => i[0]));

  class ActionTimeline {
    constructor(o = {}) { this.table = o.table === undefined ? null : o.table; this.id = o.id === undefined ? null : o.id; this.now = o.now || mono; this.marks = Object.create(null); this.info = Object.create(null); this.closed = false; }
    /** Record a stage once; t defaults to now. Unknown stage names are refused (typos would silently lose measurements). */
    mark(stage, t) { if (!STAGE_NAMES.includes(stage)) throw new Error('Unknown timeline stage ' + stage); if (this.marks[stage] === undefined && Number.isFinite(t === undefined ? (t = this.now()) : t)) this.marks[stage] = t; return this; }
    has(stage) { return this.marks[stage] !== undefined; }
    at(stage) { return this.marks[stage] === undefined ? null : this.marks[stage]; }
    set(key, value) { this.info[key] = value; return this; }
    /**
     * Driver phases (milliseconds from the start of the driver's operation) placed between the request (sentAt) and the reply
     * (repliedAt): the transport time not spent in the driver is split evenly between the two directions. Marks move-begin,
     * move-end and click-done when the driver reported them; returns the placed phases (or null when the reply had none).
     */
    driverPhases(sentAt, repliedAt, phases) {
      if (!phases || !Number.isFinite(sentAt) || !Number.isFinite(repliedAt)) return null;
      const q = Number(phases.queueMs) || 0, total = Number(phases.totalMs) || 0, transport = Math.max(0, repliedAt - sentAt - q - total), opStart = sentAt + transport / 2 + q;
      const p = (k) => (Number.isFinite(Number(phases[k])) ? opStart + Number(phases[k]) : null);
      const mb = p('moveStartMs'), me = p('moveEndMs'), cd = p('clickDoneMs');
      if (mb !== null) this.mark('move-begin', mb); if (me !== null) this.mark('move-end', me); if (cd !== null) this.mark('click-done', cd);
      this.info.driver = { queueMs: q, totalMs: total, transportMs: +transport.toFixed(2), ...phases };
      return this.info.driver;
    }
    /** {interval: ms} for every interval whose two marks exist (and are ordered). */
    durations() {
      const out = {};
      for (const [name, a, b] of INTERVALS) { const x = this.marks[a], y = this.marks[b]; if (x !== undefined && y !== undefined && y >= x - 0.5) out[name] = +Math.max(0, y - x).toFixed(2); }
      return out;
    }
    toJSON() { const t0 = this.marks['capture-queued'] !== undefined ? this.marks['capture-queued'] : Math.min(...Object.values(this.marks)); const rel = {}; for (const s of STAGE_NAMES) if (this.marks[s] !== undefined) rel[s] = +(this.marks[s] - t0).toFixed(2); return { table: this.table, id: this.id, stages: rel, durations: this.durations(), info: this.info }; }
  }

  /** Percentile statistics (nearest rank), the same definition the Milestone 3.2 reports used. */
  function stats(a) {
    const v = (a || []).filter(Number.isFinite); if (!v.length) return { n: 0 };
    const s = v.slice().sort((x, y) => x - y), q = (p) => s[Math.min(s.length - 1, Math.max(0, Math.ceil(p / 100 * s.length) - 1))], mean = s.reduce((x, y) => x + y, 0) / s.length;
    return { n: s.length, mean: +mean.toFixed(2), p50: +q(50).toFixed(2), p90: +q(90).toFixed(2), p95: +q(95).toFixed(2), p99: +q(99).toFixed(2), max: +s[s.length - 1].toFixed(2), min: +s[0].toFixed(2) };
  }

  /** The driver phases the summary reports (0.37.0 M6.2: also the only driver values a kept record carries). */
  const DRIVER_KEYS = Object.freeze(['queueMs', 'checkMs', 'moveMs', 'postMoveMs', 'preClickMs', 'focusMs', 'guardMs', 'holdMs', 'drainMs', 'totalMs', 'transportMs']);
  const NI = INTERVAL_NAMES.length, ND = DRIVER_KEYS.length, C_TABLE = 0, C_OUTCOME = 1, C_DRIVER = 2, C_D = 3, C_DRV = C_D + NI, C_GUARD = C_DRV + ND, COLS = C_GUARD + 1, CHUNK = 256;

  /**
   * Collects finished timelines (bounded) and summarises every interval overall and per table.
   * 0.37.0 M6.2 (round 7): a kept record is one row of numbers in a Float64Array chunk of 256 rows: the table and the outcome as indexes
   * into short lists, every interval (NaN when it did not happen), whether the driver replied, the eleven driver phases converted exactly as
   * the summary converts them (Number(x)) and the guard time - about 300 bytes per action instead of about 2.3 KB of objects, so a long
   * run no longer keeps a record object per action. summary() reads the same numbers and returns exactly what the object store returned;
   * add() still returns the record object (a table log keeps its durations); items builds record objects from the kept numbers on demand.
   */
  class TimelineAggregator {
    constructor(o = {}) { this.max = o.max || 20000; this.dropped = 0; this.now = o.now || mono; this.startedAt = this.now(); this._chunks = []; this._head = 0; this._n = 0; this._tables = []; this._tableIdx = new Map(); this._outcomes = []; this._outcomeIdx = new Map(); }
    /** Number of kept records. */
    get length() { return this._n; }
    /** The kept records as objects, oldest first (built on demand; the driver part holds the eleven reported phases). */
    get items() { const out = []; for (let i = 0; i < this._n; i++) out.push(this._record(i)); return out; }
    _intern(list, index, v) { let k = index.get(v); if (k === undefined) { k = list.length; list.push(v); index.set(v, k); } return k; }
    _record(i) {
      const p = this._head + i, a = this._chunks[(p / CHUNK) | 0], o = (p % CHUNK) * COLS, d = {};
      for (let k = 0; k < NI; k++) { const v = a[o + C_D + k]; if (!Number.isNaN(v)) d[INTERVAL_NAMES[k]] = v; }
      let driver = null; if (a[o + C_DRIVER] === 1) { driver = {}; for (let k = 0; k < ND; k++) { const v = a[o + C_DRV + k]; if (!Number.isNaN(v)) driver[DRIVER_KEYS[k]] = v; } }
      const g = a[o + C_GUARD];
      return { table: this._tables[a[o + C_TABLE]], outcome: this._outcomes[a[o + C_OUTCOME]], d, driver, info: { guardMs: Number.isNaN(g) ? undefined : g } };
    }
    add(tl, outcome) {
      if (!tl || tl.closed) return; tl.closed = true;
      const rec = { table: tl.table, outcome: outcome || null, d: tl.durations(), driver: tl.info.driver || null, info: { guardMs: tl.info.driver ? tl.info.driver.guardMs : undefined } };
      const p = this._head + this._n, c = (p / CHUNK) | 0; if (c >= this._chunks.length) this._chunks.push(new Float64Array(CHUNK * COLS));
      const a = this._chunks[c], o = (p % CHUNK) * COLS;
      a[o + C_TABLE] = this._intern(this._tables, this._tableIdx, rec.table); a[o + C_OUTCOME] = this._intern(this._outcomes, this._outcomeIdx, rec.outcome); a[o + C_DRIVER] = rec.driver ? 1 : 0;
      for (let k = 0; k < NI; k++) { const v = rec.d[INTERVAL_NAMES[k]]; a[o + C_D + k] = typeof v === 'number' ? v : NaN; }
      for (let k = 0; k < ND; k++) a[o + C_DRV + k] = rec.driver ? Number(rec.driver[DRIVER_KEYS[k]]) : NaN;
      a[o + C_GUARD] = typeof rec.info.guardMs === 'number' ? rec.info.guardMs : NaN;
      this._n++;
      if (this._n > this.max) { this._head++; this._n--; this.dropped++; if (this._head >= CHUNK) { this._chunks.shift(); this._head -= CHUNK; } }
      return rec;
    }
    summary(o = {}) {
      const rows = [], byTable = new Map(), want = o.outcome ? this._outcomeIdx.get(o.outcome) : null;
      if (!o.outcome || want !== undefined) for (let i = 0; i < this._n; i++) {
        const p = this._head + i, a = this._chunks[(p / CHUNK) | 0], off = (p % CHUNK) * COLS; if (o.outcome && a[off + C_OUTCOME] !== want) continue;
        rows.push(i); const t = this._tables[a[off + C_TABLE]]; if (!byTable.has(t)) byTable.set(t, []); byTable.get(t).push(i);
      }
      const col = (list, c) => { const v = new Array(list.length); for (let j = 0; j < list.length; j++) { const p = this._head + list[j]; v[j] = this._chunks[(p / CHUNK) | 0][(p % CHUNK) * COLS + c]; } return v; };
      const sum = (list) => { const out = { actions: list.length }; for (let k = 0; k < NI; k++) { const s = stats(col(list, C_D + k)); if (s.n) out[INTERVAL_NAMES[k]] = s; }
        const drv = list.filter((i) => { const p = this._head + i; return this._chunks[(p / CHUNK) | 0][(p % CHUNK) * COLS + C_DRIVER] === 1; });
        if (drv.length) { out.driver = {}; for (let k = 0; k < ND; k++) { const s = stats(col(drv, C_DRV + k)); if (s.n) out.driver[DRIVER_KEYS[k]] = s; } }
        return out; };
      const perTable = {}; for (const [t, list] of [...byTable.entries()].sort((a, b) => a[0] - b[0])) perTable[t] = sum(list);
      return { format: 'eightmax-action-timeline-summary', version: 1, stages: STAGES.map(([id, label]) => ({ id, label })), intervals: INTERVALS.map(([id, from, to, meaning]) => ({ id, from, to, meaning })), overall: sum(rows), perTable, droppedOldest: this.dropped };
    }
  }
  return { STAGES, STAGE_NAMES, INTERVALS, INTERVAL_NAMES, DRIVER_KEYS, ActionTimeline, TimelineAggregator, stats };
});
