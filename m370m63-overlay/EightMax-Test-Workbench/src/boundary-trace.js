/* EightMax Test Workbench 0.37.0 Milestone 6.1: hand-boundary trace (measurement and evidence only; it changes no decision, no reading and
 * no input).
 *
 * The local acceptance of 6 December 2026 (one-table eight-max tournament) ended with a seating contradiction that persisted through the
 * recovery after move / resize, focus loss and host outage: the tracker had recorded seat 7 with 630 chips when hand 13 was settled, and
 * the first reading of hand 14 showed seat 7 eliminated. Nothing recorded which frames were read across that boundary, which readings were
 * accepted, or what the tracker held. This ring buffer keeps, per table, the most recent readings (a compact summary of the observation,
 * accepted or refused with the issue codes, and the tracker's seating model after it) and the last few captured images. When a reading is
 * refused with seating-contradiction (or another code the caller names) the buffer is DUMPED once per hand: the entries, the frames as PNG
 * and the tracker state, so the first divergence between the simulator's own record and what the Workbench read can be located.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./frame-pool.js'));
  else root.WorkbenchBoundaryTrace = factory(root.WorkbenchFramePool);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (FP) {
  'use strict';
  // 0.37.0 M6.3: the frames kept here hold their own reference (frame-pool.js): a pooled raw frame stays intact while the trace keeps it and
  // goes back to the pool when the trace lets it go (shifted out, released). Frames that are not pooled are unaffected.
  const ref = (img) => (FP ? FP.ref(img) : img), unref = (img) => { if (FP) FP.unref(img); };
  // 0.37.0 M6.2: a caller that also dumps 'frame-mismatch' (a reading that does not match the frame its status strip names: two frames
  // combined, or a misread) gets at most two of those per table, so
  // they never use up the dumps a seating contradiction needs
  const DEFAULTS = Object.freeze({ entries: 48, frames: 6, dumpCodes: ['seating-contradiction'], maxDumps: 6, maxDumpsByCode: Object.freeze({ 'frame-mismatch': 2 }) });
  const seatSummary = (s) => (s ? [s.stack === undefined ? null : s.stack, s.bet === undefined ? null : s.bet, s.total === undefined ? null : s.total, s.folded ? 1 : 0, s.sittingOut ? 1 : 0] : null);
  /** The observation fields the tracker uses, without images or recogniser internals. seats: [stack, bet, total, folded, sittingOut]. */
  function summarizeObservation(o) {
    if (!o) return null;
    return { hand: o.hand, street: o.street, board: Array.isArray(o.board) ? o.board.length : null, button: o.button, pot: o.pot, actor: o.actor, status: o.status, currentBet: o.currentBet,
      simRevision: o.simRevision === undefined ? null : o.simRevision, simPlaying: typeof o.simPlaying === 'boolean' ? o.simPlaying : null, seq: o.seq === undefined ? null : o.seq, seats: Array.isArray(o.seats) ? o.seats.map(seatSummary) : null };
  }
  /** The tracker's seating model (HandStateEngine.tour): what a seating cross-check compares against. */
  function trackerSummary(engine) {
    if (!engine || !engine.tour) return null; const T = engine.tour;
    return { mode: T.mode, lastSettled: T.lastSettled ? { hand: T.lastSettled.hand, stacks: T.lastSettled.stacks.slice() } : null, lastOpening: T.lastOpening ? { hand: T.lastOpening.hand, button: T.lastOpening.button, participants: T.lastOpening.participants.slice() } : null,
      seats: (T.seats || []).map((s) => s.status + (s.eliminatedAfterHand !== null && s.eliminatedAfterHand !== undefined ? '@' + s.eliminatedAfterHand : '')), handsOpened: T.handsOpened, handsSettled: T.handsSettled,
      paused: !!engine.paused, pauseReason: engine.pauseReason || null, lastEvents: (T.events || []).slice(-6).map((e) => ({ kind: e.kind, hand: e.hand, seat: e.seat })) };
  }
  class BoundaryTrace {
    constructor(table, o = {}) { this.table = table; this.opt = { ...DEFAULTS, ...o }; this.entries = []; this.frames = []; this.seq = 0; this.dumps = []; this.dumpedHands = new Set(); }
    /** One reading: kind 'look' | 'confirm'; result = HandStateEngine.ingest() result (or null when recognition refused the frame). */
    note(kind, { frameId = null, at = Date.now(), observation = null, result = null, recognition = null, image = null, engine = null, lifecycle = null } = {}) {
      const e = { seq: ++this.seq, kind, at, frameId, lifecycle, obs: summarizeObservation(observation), accepted: result ? !!result.accepted : false,
        issues: result && !result.accepted ? (result.issues || []).slice(0, 3).map((i) => ({ code: i.code, detail: String(i.detail || i.message || '').slice(0, 240) })) : [],
        recognition: recognition ? String(recognition).slice(0, 200) : null, tracker: trackerSummary(engine) };
      this.entries.push(e); if (this.entries.length > this.opt.entries) this.entries.shift();
      if (image && image.width && image.data) { this.frames.push({ seq: e.seq, frameId, image: ref(image) }); if (this.frames.length > this.opt.frames) unref(this.frames.shift().image); }
      const code = e.issues.map((i) => i.code).find((c) => this.opt.dumpCodes.includes(c)), hand = e.obs ? e.obs.hand : null;
      const perCode = code && this.opt.maxDumpsByCode && Number.isFinite(this.opt.maxDumpsByCode[code]) ? this.opt.maxDumpsByCode[code] : Infinity;
      if (code && this.dumps.length < this.opt.maxDumps && this.dumps.filter((x) => x.reason === code).length < perCode && !this.dumpedHands.has(code + ':' + hand)) { this.dumpedHands.add(code + ':' + hand); return this.dump(code, hand); }
      return null;
    }
    /** The buffer as evidence. encode(image) -> Buffer (PNG) is supplied by the caller (image-codec encodePng); frames stay references until then. */
    dump(reason, hand, encode) {
      const d = { format: 'eightmax-m61-boundary-trace', version: 1, table: this.table, reason, hand, at: new Date().toISOString(), entries: this.entries.map((x) => ({ ...x })), frames: this.frames.map((f) => ({ seq: f.seq, frameId: f.frameId, image: ref(f.image) })) };
      this.dumps.push(d); return d;
    }
    /** Drops every captured image (the trace of a disposed table must not keep its frames alive: 6 frames of a table window are several MB,
     *  and a long run disposes a table per tournament). Entries stay; a dump that was already written keeps its file. */
    release() { for (const f of this.frames) unref(f.image); this.frames = []; for (const d of this.dumps) this.releaseDump(d); }
    /** 0.37.0 M6.3: a dump's frames once its file is written (the entries stay). */
    releaseDump(d) { BoundaryTrace.releaseDump(d); }
    static releaseDump(d) { if (!d || !Array.isArray(d.frames)) return; for (const f of d.frames) unref(f.image); d.frames = []; }
    /** Serialisable copy: frames encoded as PNG (base64) when an encoder is given, otherwise only their sizes. */
    static serialize(d, encode) {
      return { ...d, frames: d.frames.map((f) => ({ seq: f.seq, frameId: f.frameId, width: f.image.width, height: f.image.height, png: encode ? Buffer.from(encode(f.image)).toString('base64') : null })) };
    }
  }
  return { BoundaryTrace, summarizeObservation, trackerSummary, DEFAULTS };
});
