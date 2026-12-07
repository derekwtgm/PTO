/* EightMax Test Workbench 0.35.0: SIMULATOR CONTROLS - screen capture -> recognition -> state -> decision -> validation ->
 * visible input -> capture again -> confirmation, for windows of the operator's OWN simulator (or the bundled test table).
 *
 *   Capture       desktop host /api/capture/frame (PrintWindow or Windows Graphics Capture; the operator consented per window)
 *   Recognise     the calibrated table reader (vision-ocr ImageObserver) + the status strip when the profile has one
 *   Reconstruct   HandStateEngine (refuses inconsistent readings; pauses the table)
 *   Decide        SolverService (EightMax decisions) or, only where allowed, a labelled SCRIPTED policy
 *   Validate      TestExecutor (study/simulation/qa modes, freshness, legality, duplicates, authorisation)
 *   Input         UiAutomationAdapter -> WindowsUiDriver -> desktop host -> EightMaxInput.exe, inside ONE scheduler lease
 *   Confirm       new captures until the frame changes, then confirmAction(before, after): confirmed / rejected / ambiguous /
 *                 timed-out / cancelled. Anything but confirmed pauses the table; nothing is ever re-sent blindly.
 * No input is sent unless the reading is complete and fresh; uncertain recognition is a reason to wait, never to guess.
 *
 * 0.36.2 Milestone 2 - window lifecycle (src/window-lifecycle.js). ROOT CAUSE of the operator's 592 rejected frames / 801 target-lost
 * events: look() turned EVERY capture failure into "no reading yet" and run() (started with run(Infinity), stopOnPause:false) retried
 * every idlePollMs (120 ms) forever, without asking whether the window still existed. Now every failure is classified, a suspected loss
 * is confirmed with the input driver (window-info: same handle, process id, process start time, class), confirmed loss is TERMINAL
 * (capture revoked locally, queued/running input cancelled through the scheduler, driver authorisation revoked, run() returns),
 * temporary failures back off (250 ms .. 4 s) and are bounded, and the table returns to ACTIVE only after the identity is verified
 * again and fresh readings are reconstructed. Every decision carries a lifecycle token; a click is refused at the last moment if the
 * lifecycle moved on (lease revoked, guard fails, identity re-checked from window-info).
 *
 * 0.36.2 Milestone 3 - gameplay reliability. The hand tracker now follows hands that start with ELIMINATED players (hand-state.js);
 * for the bundled controlled fixture (a tournament: chips carry over) it runs with tournament rules 'strict', so every opening is
 * also checked against the previous settled hand (stacks, button movement, seating). Every step result is classified into ONE
 * gameplay condition (GAMEPLAY below: waiting for a valid hand, reconstruction failure, elimination, chip accounting, strategy
 * unavailable, capture unavailable, target lost, emergency stop, manual override, input confirmation failure, tournament finished),
 * shown separately on the dashboard and written to the diagnostics only when it CHANGES (counters keep the totals). After an untracked
 * hand or an interruption no decision is taken until the tracker has verified fresh readings ('verifying'); a finished tournament
 * ends run() normally (lifecycle STOPPED, cause tournament-complete), it is not a stall.
 *
 * 0.36.2 Milestone 3.2 - window loss while gameplay is paused (the operator's T5 failure, 2026-11-24). An action the simulator did not
 * apply paused the table's GAMEPLAY (executor pause; lifecycle still ACTIVE); every later step returned before the periodic identity
 * check and run() made no host request, so when the window was closed the registration stayed ACTIVE and the scheduler never invalidated
 * it. Now a WindowHealthMonitor (window-lifecycle.js) keeps verifying the registered identity on its own timer in every non-terminal
 * state - paused, safety-paused, stopped, recovering - and a confirmed loss takes the normal terminal path (TARGET_LOST, capture
 * revoked, scheduler registration invalidated, queued input rejected, running input cancelled, driver authorisation revoked) whether the
 * table was playing or paused. The monitor never resumes gameplay or authorises input. An action that was delivered but not applied
 * ("no state change") now SAFETY_PAUSES the table (cause input-rejected) instead of leaving a gameplay pause behind an ACTIVE lifecycle,
 * and every input that was sent but not confirmed leaves a complete evidence record (unconfirmedInputs; section 4.4 of the brief).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'), require('./hand-state.js'), require('./solver-service.js'), require('./test-executor.js'), require('./execution-adapters.js'), require('./vision-ocr.js'), require('./sim-display.js'), require('./image-codec.js'), require('./status-strip.js'), require('./windows-input-driver.js'), require('./input-scheduler.js'), require('./input-geometry.js'), require('./input-motion.js'), require('./full-hand.js'), require('./window-lifecycle.js'), require('./action-timeline.js'), require('./recognition-check.js'), require('./frame-pool.js'), require('./raw-capture.js'), require('./frame-stamp.js'));
  else root.WorkbenchSimulatorControls = factory(root.EightMax, root.WorkbenchHandState, root.WorkbenchSolverService, root.WorkbenchExecutor, root.WorkbenchExecutionAdapters, root.WorkbenchVisionOcr, root.WorkbenchSimDisplay, root.WorkbenchImageCodec, root.WorkbenchStatusStrip, root.WorkbenchInputDriver, root.WorkbenchInputScheduler, root.WorkbenchInputGeometry, root.WorkbenchInputMotion, root.WorkbenchFullHand, root.WorkbenchWindowLifecycle, root.WorkbenchActionTimeline, root.WorkbenchRecognitionCheck, root.WorkbenchFramePool, root.WorkbenchRawCapture, root.WorkbenchFrameStamp);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (EM, HS, SS, EX, XA, OCR, SIM, IC, STRIP, DRV, SCH, G, M, FH, LC, TL, RC, FP, RAW, FSTAMP) {
  'use strict';
  const mono = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const ok = (v, m) => { if (!v) throw new Error(m); };
  const b64 = (s) => (typeof Buffer !== 'undefined' ? Buffer.from(s, 'base64') : Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));

  /**
   * Authenticated client of the local desktop host (same session token as the dashboard). Bounded concurrency.
   * 0.36.2 M4.0: one RESERVED slot (beyond maxConcurrent) for priority requests - the emergency stop, stop, cancellations and the input
   * commands and revalidation capture of the job holding the cursor lease - so they never wait behind other tables' captures.
   * Priority requests also take a free normal slot first and are served before normal waiters. slotWait statistics are measured.
   */
  const PRIORITY_ROUTES = new Set(['/api/input/estop', '/api/input/stop']);
  class HostApi {
    // 0.37.0 M6.3: rawFetch - the transport of raw frames (POST /api/capture/raw, raw-capture.js). Default: in Node the pooled socket reader
    // (RAW.rawFetch), in a browser page the page's own fetch (RAW.viaFetch). A caller that supplies its own fetch (a test, a fake host)
    // gets raw frames only when it supplies rawFetch too; rawFetch: null turns raw frames off (every capture is a PNG, as before).
    constructor({ origin = 'http://127.0.0.1:48713', token, fetch: f, rawFetch, maxConcurrent = 6, timeoutMs = 30000, reservedPriority = 1, priorityLane = true }) { ok(typeof token === 'string' && /^[a-f0-9]{64}$/.test(token), 'Desktop session token required'); this.origin = origin; this.token = token; this.f = f || fetch;
      this.rf = rawFetch !== undefined ? rawFetch : f ? null : RAW ? (RAW.available ? RAW.rawFetch : typeof fetch === 'function' ? RAW.viaFetch(fetch) : null) : null; this.slots = maxConcurrent; this.waiters = []; this.timeoutMs = timeoutMs; this.priorityLane = priorityLane !== false; this.reserved = this.priorityLane ? Math.max(0, reservedPriority | 0) : 0; this.pwaiters = []; this.waitMs = { normal: [], priority: [] }; this.counts = { normal: 0, priority: 0, reservedUsed: 0 }; }
    _slot(priority) {
      if (this.slots > 0) { this.slots--; return Promise.resolve('n'); }
      if (priority && this.reserved > 0) { this.reserved--; this.counts.reservedUsed++; return Promise.resolve('r'); }
      return new Promise((r) => (priority ? this.pwaiters : this.waiters).push(r));
    }
    _free(kind) {
      if (kind === 'x') return;   // the emergency stop used no slot
      if (kind === 'r') { const w = this.pwaiters.shift(); if (w) w('r'); else this.reserved++; return; }
      const w = this.pwaiters.shift() || this.waiters.shift(); if (w) w('n'); else this.slots++;
    }
    /** 0.36.2 M4.0: slot-wait statistics (milliseconds) of normal and priority requests. */
    slotStats() { const st = SCH.stats; return { normal: st(this.waitMs.normal.slice()), priority: st(this.waitMs.priority.slice()), counts: { ...this.counts } }; }
    async _slotted(path, o, fn) {
      // the emergency stop never waits for a slot (the host accepts 8 connections; this client uses at most maxConcurrent + 1 otherwise)
      // priorityLane:false = exactly Milestone 3.2 (one FIFO queue for every request; used by the compat-3.2 comparison runs)
      const priority = this.priorityLane && (o.priority === true || PRIORITY_ROUTES.has(path)), t0 = mono(); const kind = this.priorityLane && path === '/api/input/estop' ? 'x' : await this._slot(priority); const waited = mono() - t0;
      const wl = priority ? this.waitMs.priority : this.waitMs.normal; wl.push(waited); if (wl.length > 5000) wl.shift(); this.counts[priority ? 'priority' : 'normal']++;
      if (typeof o.onSlot === 'function') { try { o.onSlot(mono(), waited); } catch (e) { /* measurement only */ } }
      try { return await fn(); } finally { this._free(kind); }
    }
    async request(path, body, timeoutMs, o = {}) {
      ok(/^\/api\/(input\/(command|status|estop|restart|stop|settings)|capture\/(windows|monitors|open|frame|close)|desktop\/(health|launch))$/.test(path), 'Route not used by Simulator Controls: ' + path);
      return this._slotted(path, o, async () => {
        const ctl = typeof AbortController === 'function' ? new AbortController() : null, timer = ctl ? setTimeout(() => ctl.abort(), (timeoutMs || this.timeoutMs) + 5000) : null;
        try {
          const r = await this.f(this.origin + path, { method: body === undefined ? 'GET' : 'POST', headers: { 'X-EightMax-Session': this.token, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl ? ctl.signal : undefined, cache: 'no-store' });
          const text = await r.text(); let v; try { v = JSON.parse(text); } catch (e) { throw new Error('Host returned invalid JSON for ' + path); }
          if (!r.ok) { const e = new Error(v && v.error || 'Host refused ' + path); e.code = v && v.code; e.status = r.status; throw e; }
          return v;
        } finally { if (timer) clearTimeout(timer); }
      });
    }
    /**
     * 0.37.0 M6.3: one raw frame (POST /api/capture/raw) through the same slots, priority lane and timeout as request(). Resolves to
     * {meta, image}: meta = the capture's metadata (meta.ok false: a refused capture, no image), image = a pooled frame the caller owns
     * (one reference; FP.unref when done). A refusal of the request itself throws like request() (e.status 404 / code unknown-route: a
     * host without the route).
     */
    async requestRaw(path, body, timeoutMs, o = {}) {
      ok(path === '/api/capture/raw', 'Route not used for raw frames: ' + path); ok(typeof this.rf === 'function', 'Raw frames are not available in this client');
      return this._slotted(path, o, async () => {
        const ctl = typeof AbortController === 'function' ? new AbortController() : null, timer = ctl ? setTimeout(() => ctl.abort(), (timeoutMs || this.timeoutMs) + 5000) : null;
        try {
          const r = await this.rf(this.origin + path, { method: 'POST', headers: { 'X-EightMax-Session': this.token, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined, cache: 'no-store' });
          if (r && r.ok && r.frame) return r.frame;
          let v = null; try { v = JSON.parse(await r.text()); } catch (e) { const x = new Error('Host returned invalid JSON for ' + path); x.status = r && r.status; throw x; }
          const e = new Error(v && v.error || 'Host refused ' + path); e.code = v && v.code; e.status = r.status; throw e;
        } finally { if (timer) clearTimeout(timer); }
      });
    }
  }
  /** 0.36.2 M4.0: driver commands that use the priority slot (input of the lease holder, cancellations). Read-only queries do not. */
  const PRIORITY_COMMANDS = new Set(['move-click', 'click', 'double-click', 'move', 'enter-text', 'focus', 'key', 'type', 'clear-field', 'mouse-down', 'mouse-up', 'cancel', 'cancel-all', 'estop', 'release-all']);
  /** A DriverSession whose commands travel through the host broker. */
  function hostSession(api) {
    const t = DRV.hostTransport((path, msg) => api.request(path, msg, msg.timeoutMs, { priority: PRIORITY_COMMANDS.has(msg && msg.cmd) }).catch((e) => ({ ok: false, code: e.code || 'host-error', error: e.message })));
    const s = new DRV.DriverSession(t); s.helloed = true; return s;
  }

  /** Window capture through the host: returns {ok, image, bounds, title, frameId, at} after decoding and size checks. */
  class HostWindowCapture {
    // 0.37.0 M6.3: o.transport 'auto' (default: raw frames when the HostApi has a raw transport and the method is print-window / screen-copy,
    // else PNG) or 'png' (always /api/capture/frame). A host without the raw route (404) or a capture it does not offer raw
    // (raw-unsupported) switches this capture to PNG for good (rawFallback says why); nothing else changes between the two transports.
    constructor(api, target, o = {}) { this.api = api; this.target = { kind: 'window', hwnd: target.hwnd, pid: target.pid, title: target.title, method: o.method || 'print-window' }; this.opened = false; this.frames = 0; this.failures = 0; this.decode = o.decode || (async (png) => IC.decodePng(b64(png))); this.transport = o.transport === 'png' ? 'png' : 'auto'; this.rawFrames = 0; this.rawFallback = null; this.waits = { requests: 0, changed: 0, polls: 0 }; }
    /** True when the next capture travels as raw pixels. */
    get raw() { return this.transport !== 'png' && !!(this.api && typeof this.api.rf === 'function') && this.target.method !== 'windows-graphics-capture'; }
    async open() { if (this.revoked) return { ok: false, code: 'target-lost', reason: this.revoked }; const r = await this.api.request('/api/capture/open', { target: this.target, consent: true }); this.opened = !!(r && r.ok); return r; }
    /** 0.36.2 M2: after a confirmed loss no request for this handle ever reaches the host again (the handle may be reused). */
    revoke(reason) { this.revoked = reason || 'target lost'; }
    /**
     * o (0.36.2 M4.0, optional): region {x, y, width, height} in client pixels - a strip-only capture (the host captures the window as
     * always and returns only that part; a host without region support returns the whole frame, which is equally valid);
     * priority (the request uses the priority slot); timeline (marks capture-begin / capture-end).
     */
    async grab(o = {}) {
      if (this.revoked) { this.refusedLocally = (this.refusedLocally || 0) + 1; return { ok: false, code: 'target-lost', reason: 'capture revoked: ' + this.revoked, local: true }; }
      if (this.inject) { const f = this.inject(); if (f) { this.failures++; return { ok: false, code: f.code || 'injected-transient', reason: f.reason || 'injected fault', minimized: !!f.minimized, injected: true }; } }
      if (this.raw) return this._grabRaw(o);
      const t0 = mono(), tl = o.timeline || null; let slotAt = null, r;
      const body = o.region ? { target: this.target, region: o.region } : { target: this.target };
      try { r = await this.api.request('/api/capture/frame', body, undefined, { priority: o.priority === true, onSlot: (t) => { slotAt = t; if (tl) tl.mark('capture-begin', t); } }); } catch (e) { this.failures++; return { ok: false, code: e.code || 'capture-failed', reason: e.message, requestedAt: t0, failedAt: mono() }; }
      if (!r || r.ok !== true) { this.failures++; return { ok: false, code: r && r.code || 'capture-failed', reason: r && r.reason || 'no frame', minimized: r && r.minimized, requestedAt: t0, failedAt: mono() }; }   // 0.36.2 M3.2: when it was asked and when the failure was known
      const repliedAt = mono(); let image; try { image = await this.decode(r.png); } catch (e) { this.failures++; return { ok: false, code: 'decode-failed', reason: e.message }; }
      if (image.width !== r.width || image.height !== r.height) { this.failures++; return { ok: false, code: 'size-mismatch', reason: 'decoded size differs' }; }
      const crop = r.crop && Number.isInteger(r.crop.width) ? { x: r.crop.x, y: r.crop.y, width: r.crop.width, height: r.crop.height } : null;
      this.frames++; if (crop) this.crops = (this.crops || 0) + 1;   // frames: every successful capture (as before); crops: the strip-only ones among them
      const at = mono(); if (tl) tl.mark('capture-end', at);
      return { ok: true, image, crop, bounds: r.bounds, title: r.title || (r.target && r.target.title), frameId: r.frameId, method: r.method, dpiScale: r.dpiScale, at, captureMs: at - t0, transport: 'png', waited: null,
        timing: { requestedAt: t0, slotAt, repliedAt, decodedAt: at, slotWaitMs: slotAt === null ? null : slotAt - t0, hostMs: Number.isFinite(r.ageMs) ? r.ageMs : null, decodeMs: at - repliedAt } };
    }
    /**
     * 0.37.0 M6.3: the same capture as raw pixels. The frame's image comes from the frame pool: the CALLER owns one reference and drops it
     * (FP.unref) when done; whoever keeps the image longer takes its own reference. o.waitChange {x, y, width, height, checksum, maxWaitMs,
     * pollMs}: the host returns the first capture whose pixels in that rectangle differ from the checksum, or the last one when maxWaitMs
     * has passed (g.waited: {polls, ms, changed, checksum}). Only the raw transport waits; a PNG capture returns at once (g.waited null).
     */
    async _grabRaw(o) {
      const t0 = mono(), tl = o.timeline || null; let slotAt = null, fr;
      const body = { target: this.target }; if (o.region) body.region = o.region; if (o.waitChange) body.waitChange = o.waitChange;
      try { fr = await this.api.requestRaw('/api/capture/raw', body, o.waitChange ? (o.waitChange.maxWaitMs || 0) + 25000 : undefined, { priority: o.priority === true, onSlot: (t) => { slotAt = t; if (tl) tl.mark('capture-begin', t); } }); }
      catch (e) {
        if (e.status === 404 || e.code === 'unknown-route') { this.transport = 'png'; this.rawFallback = { code: e.code || null, status: e.status || null, reason: String(e.message || '').slice(0, 160) }; const { waitChange, ...rest } = o; return this.grab(rest); }
        this.failures++; return { ok: false, code: e.code || 'capture-failed', reason: e.message, requestedAt: t0, failedAt: mono() };
      }
      const m = fr && fr.meta, image = fr && fr.image;
      if (m && m.waited) { this.waits.requests++; this.waits.polls += m.waited.polls || 0; if (m.waited.changed) this.waits.changed++; }
      if (!m || m.ok !== true) {
        if (image) FP.unref(image);
        if (m && m.code === 'raw-unsupported') { this.transport = 'png'; this.rawFallback = { code: m.code, status: 200, reason: String(m.reason || '').slice(0, 160) }; const { waitChange, ...rest } = o; return this.grab(rest); }
        this.failures++; return { ok: false, code: m && m.code || 'capture-failed', reason: m && m.reason || 'no frame', minimized: m && m.minimized, requestedAt: t0, failedAt: mono(), waited: m && m.waited || null };
      }
      if (!image || image.width !== m.width || image.height !== m.height) { if (image) FP.unref(image); this.failures++; return { ok: false, code: 'size-mismatch', reason: 'the raw frame differs from its reported size' }; }
      const crop = m.crop && Number.isInteger(m.crop.width) ? { x: m.crop.x, y: m.crop.y, width: m.crop.width, height: m.crop.height } : null;
      this.frames++; this.rawFrames++; if (crop) this.crops = (this.crops || 0) + 1;
      const at = mono(); if (tl) tl.mark('capture-end', at);
      return { ok: true, image, crop, bounds: m.bounds, title: m.title || (m.target && m.target.title), frameId: m.frameId, method: m.method, dpiScale: m.dpiScale, at, captureMs: at - t0, transport: 'raw', waited: m.waited || null,
        timing: { requestedAt: t0, slotAt, repliedAt: at, decodedAt: at, slotWaitMs: slotAt === null ? null : slotAt - t0, hostMs: Number.isFinite(m.ageMs) ? m.ageMs : null, decodeMs: 0, waitMs: m.waited ? m.waited.ms : null } };
    }
    async close() { try { await this.api.request('/api/capture/close', { target: this.target }); } catch (e) { /* host gone */ } }
  }

  /** The calibrated reader for one table (templates come from the controlled renderer; never from the oracle). */
  const readerCache = new Map(), BASE_WIDTHS = Object.freeze([800, 960, 1280, 1440, 1920]);
  /**
   * 0.36.2 M4.0: templates for the window's EXACT client width as well. A width between the calibrated ones (1024, 1366, 1600 px ...)
   * was read correctly before, but only after a +/-2 px search for every card (2-3x the recognition time); with templates rendered at
   * that width by the same controlled renderer the first comparison matches. Only the extra width is rendered (about 0.2-0.4 s, once per
   * width); its templates are added to a copy of the base set, so the base widths keep exactly the Milestone 3.2 templates.
   */
  function calibrated(seats, width) {
    let base = readerCache.get(seats); if (!base) { base = SIM.calibrate(BASE_WIDTHS, SIM.layoutFor(seats, true)); readerCache.set(seats, base); }
    if (!Number.isInteger(width) || width < 800 || width > 4096 || BASE_WIDTHS.includes(width)) return base;
    const key = seats + '@' + width; let cal = readerCache.get(key);
    if (!cal) { const extra = SIM.calibrate([width], SIM.layoutFor(seats, true)), cards = new OCR.CardTemplates(), glyphs = new OCR.GlyphTemplates(); cards.t = base.cards.t.concat(extra.cards.t); glyphs.t = base.glyphs.t.concat(extra.glyphs.t); cal = { profiles: base.profiles, cards, glyphs, exactWidth: width }; readerCache.set(key, cal); }
    return cal;
  }
  function tableReader(tableId, seats = 8, width) { const cal = calibrated(seats, width); const r = new OCR.ImageObserver({ table: tableId, profiles: cal.profiles, cards: cal.cards, glyphs: cal.glyphs, seats }); r.calibratedWidths = cal.exactWidth ? BASE_WIDTHS.concat([cal.exactWidth]).sort((a, b) => a - b) : BASE_WIDTHS.slice(); return r; }

  const DEFAULTS = Object.freeze({ maxRefusalsInRow: 4, maxObservationAgeMs: 2500, postActionTimeoutMs: 4000, pollMs: 60, decisionWindowMs: 12000, idlePollMs: 120, maxConsecutiveRejects: 40, revalidate: 'capture',
    // 0.36.2 M2 lifecycle: bounded backoff for temporary capture failures, fresh readings needed after an interruption, periodic identity check
    retryBaseMs: 250, retryMaxMs: 4000, maxRetryAttempts: 120, maxUnavailableMs: 300000, recoveryReadings: 2, identityCheckMs: 5000,
    // 0.36.2 M3.2: window-health monitor - identity probe interval while gameplay is paused / stopped / not ACTIVE; evidence per unconfirmed input
    pausedIdentityCheckMs: 1000, stoppedIdentityCheckMs: 5000, activeIdentitySlackMs: 2500, maxUnconfirmedEvidence: 20, evidenceProbeMs: 2500,
    // 0.37.0 M6 (opt-in; the acceptance harnesses turn it on for their PLANNED stops): a stop no longer abandons the confirmation of an
    // action already sent: the table keeps READING (never sending) until the normal confirmation window ends, so the action is confirmed or
    // rejected from the screen and the record says the stop overlapped it (Milestone 5 CI run 47359422143: 6 of 8 'uncertain' actions were
    // applied ~150 ms before the harness stop). Default off: an operator stop keeps the Milestone 3.2 behaviour (uncertain, review required).
    confirmAfterStop: false,
    // 0.36.2 M4.0: input pipeline profile ('compat-3.2' = exactly Milestone 3.2; 'optimized' = see PIPELINE below) and recognition
    // templates for the window's exact width (base widths unchanged)
    pipeline: 'compat-3.2', exactWidthTemplates: true, stripPollMs: 30,
    // 0.36.2 M4.0 deadlineAnchor: 'frame' (default, Milestone 3.2) = the decision deadline counts from the capture the decision was read
    // from. 'change' = from the request of the last capture that still showed the PREVIOUS status-strip revision: the change (the turn)
    // happened after it, so a late first reading cannot push the deadline past a table clock that started with the turn. ONLY for a
    // table that has its own action clock: without one, a decision refused for its deadline is refused again on every reading of the
    // same revision (nothing else moves that table on), and a pause (emergency stop) counts against the deadline.
    deadlineAnchor: 'frame',
    // 0.37.0 M6.3: frameStamp - read the frame stamp of a table with a status strip (frame-stamp.js: torn frames refused, the action journal
    // confirms presses); confirmWait - with raw frames the confirmation asks the host to wait for the strip to change (at most
    // confirmWaitMs per request) and gets that frame whole in the same reply
    frameStamp: true, confirmWait: true, confirmWaitMs: 1000 });
  /**
   * 0.36.2 M4.0: what each input pipeline profile does on the table side (the driver side is DRV.PIPELINE_PROFILES):
   *   revalidate   'full'  - the in-lease revalidation captures the whole window (Milestone 3.2)
   *                'strip' - for a window with a status strip it captures only the strip (same checks: window rectangle unchanged, same
   *                          table, same frame revision); a window without a strip, or a host without region captures, gets 'full'
   *   confirmPoll  'full'  - every confirmation poll captures the whole window (Milestone 3.2)
   *                'strip' - polls capture only the strip until its revision changes; the new frame is then captured whole and read
   *                          completely before anything is confirmed (the same comparison as before)
   */
  const PIPELINE = Object.freeze({ 'compat-3.2': Object.freeze({ revalidate: 'full', confirmPoll: 'full' }), 'optimized': Object.freeze({ revalidate: 'strip', confirmPoll: 'strip' }) });
  const LS = LC.STATES;
  /** 0.36.2 M3: gameplay conditions (title, plain-language explanation). One condition per table at a time. */
  const GAMEPLAY = Object.freeze({
    'starting': ['Starting', 'Reading the table for the first time.'],
    'playing': ['Playing', 'Automated gameplay is running: every reading is verified and every action confirmed.'],
    'waiting-turn': ['Waiting', 'Another player is to act, or no action controls are shown. Nothing to do.'],
    'between-hands': ['Between hands', 'The hand is over; waiting for the next hand to be dealt.'],
    'verifying': ['Verifying fresh readings', 'The hand is recognised again; automated input waits until consecutive fresh readings agree.'],
    'waiting-next-hand': ['Waiting for a valid hand', 'The current hand could not be reconstructed. Automated input is paused until the next verified hand.'],
    'reconstruction-failure': ['Hand reconstruction failure', 'The latest reading contradicts the reconstructed hand. No action is sent; the table waits for a consistent reading or the next hand.'],
    'elimination': ['Player eliminated', 'Player elimination detected. Tournament seating and hand state updated.'],
    'chip-accounting': ['Invalid chip accounting', 'Pot, stacks or settlement do not add up. No action is sent until the chips are consistent.'],
    'strategy-unavailable': ['Strategy unavailable', 'No compatible EightMax strategy decision is available; no scripted decision is substituted. Automation for this table is paused.'],
    'capture-unavailable': ['Capture unavailable', 'The simulator window could not be captured. No action is sent until a fresh reading is verified.'],
    'recognition-failure': ['Table not recognised', 'The captured picture could not be read reliably. No action is sent.'],
    'target-lost': ['Target lost', 'The registered simulator window is gone. Automation for this table has stopped.'],
    'emergency-stop': ['Emergency stop', 'The emergency stop is latched. Nothing resumes by itself.'],
    'manual-override': ['Manual mouse override', 'Manual mouse or keyboard input took over. Automation for this table is paused for safety.'],
    'input-confirmation-failure': ['Input confirmation failure', 'An action could not be confirmed on the screen. It is not repeated; the table is paused for review.'],
    'paused': ['Paused', 'Automation for this table is paused.'],
    'stopped': ['Stopped', 'Automation for this table was stopped.'],
    'tournament-complete': ['Simulator completed', 'Tournament finished. Automated gameplay has stopped normally.'],
  });
  const CHIP_CODES = new Set(['inconsistent-pot', 'inconsistent-stacks', 'bad-settlement', 'inconsistent-start-pot', 'stack-continuity']);

  /**
   * 0.37.0 M6.2 (round 8): a value kept as its JSON text. The table log keeps every action (up to 3,000); each entry held the driver's reply
   * (with the press trace of Milestone 6.1: hit checks, window states, down / up times) and the action's timeline durations as objects -
   * a few dozen small objects; an entry shaped like a Windows one takes about 3.8 KB. All but the newest LOG_DETAIL_LIVE entries now keep
   * these two values as one string each (about 2.5 KB per entry). JSON.stringify of an entry (the diagnostics export) gives exactly the text it gave before; `value` parses it back.
   * In memory only the newest entries' replies are read (the table view shows the last one); the evidence of an unconfirmed or rejected
   * input is built from the reply itself when it happens.
   */
  class PackedJson {
    constructor(json) { this.json = json; }
    get value() { return JSON.parse(this.json); }
    toJSON() { return JSON.parse(this.json); }
  }
  const LOG_DETAIL_LIVE = 20, LOG_PACKED_KEYS = Object.freeze(['input', 'timeline']);
  // 0.37.0 M6.3: the table log keeps its newest LOG_KEEP entries (the memory bound, unchanged: it predates Milestone 5). The entries it lets
  // go are counted (logDropped, in the diagnostics) and handed, oldest first, to an optional observer (option onLogDrop): the acceptance
  // harness keeps a compact copy, so that its cross-check of a window that lived for more than LOG_KEEP actions reads the whole log
  // (Milestone 6.3 development run 47888449702: one window of a 60-minute cash run logged 3,126 actions and the cross-check, reading only
  // the newest 3,000, counted the 126 it no longer saw as applied but not confirmed). Option logKeep (LOG_DETAIL_LIVE..LOG_KEEP) lowers the
  // bound, for tests that let entries go in a short run.
  const LOG_KEEP = 3000;
  /** Packs an entry's driver reply and timeline (in place); a value JSON cannot represent exactly as the export would is left as it is. */
  function packLogDetail(e) {
    if (!e || typeof e !== 'object') return e;
    for (const k of LOG_PACKED_KEYS) {
      const v = e[k]; if (!v || typeof v !== 'object' || v instanceof PackedJson) continue;
      let json; try { json = JSON.stringify(v); } catch (err) { continue; }   // e.g. a cycle: the object stays (nothing is lost)
      if (typeof json === 'string') e[k] = new PackedJson(json);
    }
    return e;
  }

  /**
   * One registered simulator window under automation.
   * o: id, window {hwnd,pid,title,client}, profile (platform profile), api, session, scheduler, authorization, recorder,
   *    decide(state) -> decision | null (EightMax), allowScripted, motion, timing, options,
   *    0.36.2 M2: identity (driver identity record: pid, processStart, className, exe, exeSha256), lifecycle (shared WindowLifecycle of
   *    the registration; created here when absent), registrationId, onLifecycle(ev)
   */
  class SimulatorTable {
    constructor(o) {
      this.id = o.id; this.win = o.window; this.profile = o.profile; this.api = o.api; this.s = o.session; this.sched = o.scheduler; this.rec = o.recorder || null; this.opt = { ...DEFAULTS, ...(o.options || {}) };
      this.capture = new HostWindowCapture(o.api, o.window, { method: o.captureMethod, decode: o.decode });
      // 0.37.0 M6.1: optional hand-boundary trace (boundary-trace.js, given by a test harness; evidence only - it changes no reading or input)
      this.btrace = o.boundaryTrace || null; this.onBoundaryDump = typeof o.onBoundaryDump === 'function' ? o.onBoundaryDump : null;
      // 0.36.2 M3: the bundled controlled fixture runs tournaments (chips carry over): strict tournament rules; other simulators 'auto'
      this.tournamentRules = o.tournamentRules || (o.profile && o.profile.execution && o.profile.execution.controlledFixture === true ? 'strict' : 'auto');
      // 0.36.2 M4.0: input pipeline profile, action timelines (shared aggregator when the caller passes one), exact-width templates
      this.pipelineName = o.pipeline || this.opt.pipeline; ok(PIPELINE[this.pipelineName], 'Unknown input pipeline profile ' + this.pipelineName); this.pipe = PIPELINE[this.pipelineName];
      this.timelines = o.timelines || new TL.TimelineAggregator(); this._tl = null; this._tlSeq = 0;
      this.readerWidth = this.opt.exactWidthTemplates && o.window && o.window.client && Number.isInteger(o.window.client.w) ? o.window.client.w : undefined;
      // 0.37.0 M2: the table format (seat count 2-8, default 8 = unchanged) and its stakes in chips (default 50 / 100 / 10 = unchanged)
      this.seats = o.seats === undefined ? 8 : o.seats; ok(Number.isInteger(this.seats) && this.seats >= 2 && this.seats <= 8, 'Seat count must be 2 to 8');
      this.stakes = o.stakes ? { sb: o.stakes.sb, bb: o.stakes.bb, ante: o.stakes.ante } : null;
      // 0.37.0 M5: a tournament with a blind STRUCTURE (o.tournamentStructure = { anteType, levels: [{sb, bb, ante}] }): the hand tracker
      // infers each hand's level from its opening reading (hand-state.js). Without it: fixed stakes, unchanged.
      this.tourStructure = o.tournamentStructure ? { anteType: o.tournamentStructure.anteType || 'individual', structure: o.tournamentStructure.levels.map((l) => ({ sb: l.sb, bb: l.bb, ante: l.ante })) } : null;
      // 0.37.0 M3: a CASH table (o.cash = sim-cash.js workbenchRules(setup).cash: straddle, rake). Chips are bought, rebought and cashed out
      // between hands and nobody is eliminated, so the tournament seating rules are OFF; the straddle and rake go to the rules engine.
      this.cashRules = o.cash ? { straddle: o.cash.straddle || null, rake: o.cash.rake || null } : null; if (this.cashRules) this.tournamentRules = 'off';
      this.reader = tableReader(o.id, this.seats, this.readerWidth); this.engine = this._freshEngine();
      this.strip = !!(o.profile.layout && o.profile.layout.statusStrip);
      this.lastFrame = null; this.state = null; this.paused = null; this.stopped = false; this.rng = new EM.RNG((o.seed || 1) * 7 + o.id);
      this.decide = o.decide || null; this.allowScripted = !!o.allowScripted;
      // ---- lifecycle ----
      this.identity = o.identity ? { ...o.identity } : LC.identityOf({ hwnd: o.window.hwnd, pid: o.window.pid, title: o.window.title, client: o.window.client });
      this.lc = o.lifecycle || new LC.WindowLifecycle({ identity: this.identity, table: o.id, registrationId: o.registrationId });
      this.registrationId = this.lc.registrationId; this.onLifecycle = o.onLifecycle || null;
      this._offLc = this.lc.on((ev) => { this._diag('lifecycle', { kind: 'transition', from: ev.from, to: ev.to, generation: ev.generation, cause: ev.cause && ev.cause.kind, code: ev.cause && ev.cause.code, reason: ev.cause && ev.cause.reason, operator: !!(ev.cause && ev.cause.operator) }); if (this.rec && this.rec.flush) this.rec.flush(this.id); if (this.onLifecycle) { try { this.onLifecycle(ev, this); } catch (e) { /* UI listener */ } } });
      this.retry = new LC.RetryPolicy({ baseMs: this.opt.retryBaseMs, maxMs: this.opt.retryMaxMs, maxAttempts: this.opt.maxRetryAttempts, maxUnavailableMs: this.opt.maxUnavailableMs });
      this.nextAttemptAt = 0; this.recoveryGood = 0; this.lastIdentityCheck = mono(); this._probing = null; this._activeToken = null; this.lost = null; this.cancellation = null;
      // 0.36.2 M3.2: the window-health monitor verifies the REGISTERED identity in every non-terminal state, also while gameplay is paused;
      // it reports a confirmed loss to targetLost() and nothing else - it never resumes gameplay and never authorises input
      this.health = new LC.WindowHealthMonitor({ lifecycle: this.lc, probe: () => this._probe('health-monitor'), onLoss: (cause) => { this.targetLost(cause); },
        gameplayHeld: () => (this.stopped || this.completed ? 'stopped' : !!this.paused), activeIntervalMs: this.opt.identityCheckMs, activeSlackMs: this.opt.activeIdentitySlackMs, pausedIntervalMs: this.opt.pausedIdentityCheckMs, stoppedIntervalMs: this.opt.stoppedIdentityCheckMs,
        onEvent: (kind, d) => { if (kind !== 'unknown' || (this.health && this.health.unknownInRow === 1)) this._diag('lifecycle', { kind: 'health-' + kind, ...(d || {}) }); } });
      this.unconfirmed = []; this._lastImage = null; this.onUnconfirmed = o.onUnconfirmed || null; this.history = []; this.historyTotal = 0; this._journalExpect = null; this.stampSeen = false; this._lateCheck = null;
      // 0.37.0 M6.3: the log's bound (LOG_KEEP unless a test lowers it), how many entries it let go, and who sees them go
      this.logKeep = Number.isInteger(o.logKeep) && o.logKeep >= LOG_DETAIL_LIVE && o.logKeep < LOG_KEEP ? o.logKeep : LOG_KEEP; this.logDropped = 0; this.onLogDrop = o.onLogDrop || null;
      // 0.36.2 M3.2: the scheduler knows this table's CURRENT registration (a replacement window is a new registration; a lost one stays refused)
      this.schedRegistration = this.sched && typeof this.sched.registerTable === 'function' ? this.sched.registerTable(o.id, this.registrationId) : null;
      const e = o.profile.execution || {}, controls = { ...(o.profile.layout.controls || {}), ...(e.controls || {}) }; this.controls = controls; this.amountField = e.amountField || null;
      this.driver = new DRV.WindowsUiDriver({ session: o.session, hwnd: o.window.hwnd, motion: o.motion, movement: o.movement, timing: o.timing, focusPolicy: o.focusPolicy, expectClient: () => this.lastFrame && this.lastFrame.client, onTrace: (ev) => this._diag('execution', ev),
        identity: o.identity ? () => this.identity : null, raiseSettle: o.raiseSettle === true, raiseMode: o.raiseMode, raiseStableMs: o.raiseStableMs, raiseBeforeMove: o.raiseBeforeMove, raiseRearrive: o.raiseRearrive, guard: () => this._inputGuard(this._activeToken), pipeline: this.pipelineName });
      // 0.36.2 M4.0: `from` (optional) = the cursor point the estimate starts at (a distance-aware scheduling policy asks at dispatch time)
      this.driver.estimateFor = (region, box, wager, from) => { const c = this.lastFrame && this.lastFrame.client; if (!c) return 0; let ms = this.driver.estimateMs(box, c, from); if (wager) ms += this.driver.estimateMs(e.amountField, c) + this.driver.estimateTypingMs(wager.text); return ms; };
      this.adapter = new XA.UiAutomationAdapter({ authorization: o.qaAuthorization, now: () => Date.now(), driver: this.driver, controls, amountField: e.amountField, amountConvention: e.amountConvention, chipUnit: e.chipUnit, scheduler: o.scheduler, deadlineMs: this.opt.decisionWindowMs, controlledFixture: o.profile.verification && o.profile.verification.status === 'controlled-renderer' && e.controlledFixture === true, table: o.id });
      this.executor = new EX.TestExecutor({ stateOf: () => ({ state: this.engine.state, paused: this.engine.paused || !!this.paused, pauseReason: this.engine.pauseReason || this.paused, revision: this.engine.revision }), now: () => Date.now(), maxActionAgeMs: this.opt.decisionWindowMs, hrnow: mono });
      this.executor.setMode('qa', { authorization: o.qaAuthorization }); this.executor.attach(o.id, this.adapter);
      this.m = { frames: 0, rejectedFrames: 0, decisions: 0, scripted: 0, solver: 0, unavailable: 0, attempted: 0, confirmed: 0, rejected: 0, ambiguous: 0, timedOut: 0, cancelled: 0, blocked: 0, deadline: 0, errors: 0, e2e: [], cursor: [], input: [], wait: [], confirmMs: [], focusErrors: 0, driverErrors: 0,
        captureFailuresByCode: {}, transientFailures: 0, lossSignals: 0, uncertain: 0, outcomes: {}, cancelledByLoss: 0, staleDiscarded: 0, recoveries: 0, backoffWaits: 0, probes: 0, manualOverrides: 0, emergencyStops: 0, strategyUnavailable: 0,
        verifyingSteps: 0, handRecoveries: 0, eliminationsSeen: 0, inputRejectedNoChange: 0, scheduleWait: [], unconfirmedEvidence: 0, deadlineAnchorSlackMs: [], changeAgeMs: [],
        // 0.37.0 M6.3: frame stamp and journal (torn / damaged / missing stamps; how confirmations were made; journal findings)
        tornFrames: 0, stampDamaged: 0, stampMissing: 0, confirmedBy: {}, confirmedAfterHandEnd: 0, journalRefused: 0, journalMismatches: 0, journalDuplicates: 0, journalUnclear: 0, unaccountedInputs: 0, stateJournalDisagreements: 0, lateEvidence: {} };
      this.log = [];
      // 0.36.2 M3: gameplay condition (one at a time), per-condition step counts and episode counts, last seating event, completion
      this.gameplay = { code: 'starting', since: Date.now(), detail: null, counts: {}, episodes: { starting: 1 }, lastEvent: null }; this.completed = null;
    }
    _freshEngine() { const e = new HS.HandStateEngine(this.id, { track: true, seats: this.seats || 8, expectedLayout: 'eightmax-' + (this.seats || 8) + 'max-v2', tournament: this.tournamentRules || 'auto', ...(this.stakes || {}), ...(this.tourStructure || {}), ...(this.cashRules ? { cash: true, straddle: this.cashRules.straddle || undefined, rake: this.cashRules.rake || undefined } : {}) }); this._lastEventSeq = 0; this._recoveriesSeen = 0; return e; }
    /** 0.36.2 M3: set the table's gameplay condition; a CHANGE is written once to the diagnostics, repeats only increment counters. */
    _condition(code, detail) {
      const g = this.gameplay; g.counts[code] = (g.counts[code] || 0) + 1;
      if (g.code === code) { if (detail !== undefined && detail !== g.detail && code !== 'playing') g.detail = detail; return; }
      const from = g.code; g.code = code; g.since = Date.now(); g.detail = detail === undefined ? null : detail; g.episodes[code] = (g.episodes[code] || 0) + 1;
      const [title, message] = GAMEPLAY[code] || [code, '']; this._diag('gameplay', { kind: 'condition', from, to: code, title, message, detail: g.detail });
    }
    /** Title, message and facts of the current gameplay condition (dashboard). */
    gameplayStatus() {
      const g = this.gameplay, [title, message] = GAMEPLAY[g.code] || [g.code, ''];
      return { code: g.code, title, message, detail: g.detail, sinceMs: Date.now() - g.since, counts: { ...g.counts }, episodes: { ...g.episodes }, lastEvent: g.lastEvent, tracking: this.engine.trackingStatus(), tournament: this.engine.tournamentStatus(), completed: this.completed };
    }
    /** New verified seating events (eliminations, heads-up, ...) and hand recoveries from the tracker: written once each. */
    _noteTracker() {
      const T = this.engine.tour; let elim = null;
      if (T.eventSeq !== this._lastEventSeq) {   // seating events carry a sequence number (the engine keeps a bounded list)
        for (const e of T.events) {
          if (e.seq <= this._lastEventSeq) continue;
          this._lastEventSeq = e.seq;
          this._diag('gameplay', { kind: 'seating', event: e.kind, seat: e.seat === undefined ? null : e.seat, eventHand: e.hand, detail: e.detail });
          if (e.kind === 'eliminated') { this.m.eliminationsSeen++; elim = e; }
          this.gameplay.lastEvent = { kind: e.kind, hand: e.hand, seat: e.seat === undefined ? null : e.seat, detail: e.detail, at: Date.now() };
        }
        this._lastEventSeq = T.eventSeq;
      }
      const rc = this.engine.tr.recoveries; if (rc > this._recoveriesSeen) { this.m.handRecoveries += rc - this._recoveriesSeen; this._recoveriesSeen = rc; const lr = this.engine.tr.lastRecovery; this._diag('gameplay', { kind: 'hand-recovered', fromHand: lr && lr.fromHand, toHand: lr && lr.toHand, cause: lr && lr.cause }); }
      return elim;
    }
    /** A finished tournament is a normal end of automation for this table (not a stall, not a fault). */
    _finishTournament(end) {
      if (this.completed) return { kind: 'complete', reason: GAMEPLAY['tournament-complete'][1] };
      this.completed = { kind: 'tournament-complete', hand: end.hand, winner: end.winner, source: end.source, at: new Date().toISOString() };
      this._condition('tournament-complete', 'seat ' + end.winner + ' holds every chip after hand ' + end.hand);
      if (!this.lc.terminal && !this.lc.is(LS.STOPPED, LS.SAFETY_PAUSED)) this.lc.transition(LS.STOPPED, { kind: 'tournament-complete', reason: GAMEPLAY['tournament-complete'][1] });
      this.stopped = true; this._activeToken = null;
      return { kind: 'complete', reason: GAMEPLAY['tournament-complete'][1], hand: end.hand, winner: end.winner };
    }
    /** The gameplay condition that explains a step result. */
    _classify(r, v) {
      const k = r.kind, cause = this.lc.cause || {};
      if (k === 'complete') return;   // set by _finishTournament
      if (k === 'lost') return this._condition('target-lost', r.reason || null);
      if (k === 'paused' || k === 'stopped') {
        const why = String(r.reason || this.paused || '');
        if (this.lc.is(LS.SAFETY_PAUSED)) return this._condition(cause.kind === 'emergency-stop' ? 'emergency-stop' : cause.kind === 'manual-override' ? 'manual-override' : cause.kind === 'unconfirmed-input' || cause.kind === 'input-rejected' ? 'input-confirmation-failure' : cause.kind === 'exhausted' || cause.kind === 'configuration' ? 'capture-unavailable' : 'paused', cause.reason || why);
        if (/^no EightMax decision/.test(why)) return this._condition('strategy-unavailable', why);
        return this._condition(k === 'stopped' ? 'stopped' : 'paused', why || null);
      }
      if (k === 'backoff' || (k === 'unavailable' && r.category !== 'strategy-unavailable')) return this._condition('capture-unavailable', r.reason || null);
      if (k === 'unavailable') return this._condition('strategy-unavailable', r.reason || null);
      if (k === 'no-reading') {
        if (v && v.issues && v.issues.length) {
          const ts = this.engine.trackingStatus(), code = v.issues[0].code;
          if (ts.status === 'untracked-hand') return this._condition('waiting-next-hand', 'hand ' + ts.observedHand + ': ' + ts.reasonCode + ' - ' + ts.reason);
          if (CHIP_CODES.has(code)) return this._condition('chip-accounting', code + ': ' + v.issues[0].detail);
          return this._condition('reconstruction-failure', code + ': ' + v.issues[0].detail);
        }
        // a frame discarded because the lifecycle moved on while it was captured (stop, loss, recovery) is not a recognition problem
        if (r.code === 'stale-frame') return this._condition(this.stopped ? 'stopped' : 'verifying', r.reason || null);
        return this._condition('recognition-failure', r.reason || null);
      }
      if (k === 'verifying') return this._condition('verifying', r.reason || null);
      if (k === 'recovering') return this._condition('verifying', r.reason || null);
      if (k === 'stale') return this._condition('verifying', r.reason || null);
      if (k === 'waiting') return this._condition(r.between ? (this.gameplay.code === 'elimination' ? 'elimination' : 'between-hands') : 'waiting-turn', r.between && this.gameplay.code === 'elimination' ? undefined : r.reason || null);
      if (k === 'acted') {
        const e = r.entry || {};
        if (e.status === 'confirmed') return this._condition('playing', null);
        if (this.lc.is(LS.SAFETY_PAUSED)) return this._classify({ kind: 'paused', reason: cause.reason }, v);
        return this._condition(e.status === 'uncertain' || e.status === 'unconfirmed' || e.inputClass === 'rejected-no-change' ? 'input-confirmation-failure' : 'playing', e.reason || null);
      }
      if (k === 'error') return this._condition('paused', r.reason || null);
    }
    _diag(stage, detail) { if (this.rec) { try { this.rec.record(this.id, stage, { hwnd: this.win.hwnd, hand: this.state && this.state.hand, revision: this.engine.revision, ...detail }); } catch (e) { /* bounded recorder */ } } }
    // 0.36.2 M3.2: the scheduler pause names this registration, so a replacement window (new registration) is never blocked by it
    pause(reason) { this.paused = reason; this.executor.pauseTable(this.id, reason); if (this.sched) this.sched.pauseTable(this.id, reason, this.registrationId); this._diag('system', { kind: 'pause', reason }); }
    /** Operator resume. A lost target never resumes; a safety-paused or stopped one goes through RECOVERY_PENDING (fresh readings first). */
    resume() {
      if (this.lc.terminal) return false;
      if (this.completed) return false;   // 0.36.2 M3: a finished tournament does not resume; start a new tournament (new table window)
      this.paused = null; this._journalExpect = null; this.executor.resumeTable(this.id); if (this.sched) this.sched.resumeTable(this.id); this.engine.resume();
      if (this.lc.is(LS.SAFETY_PAUSED, LS.STOPPED)) { const r = this.lc.transition(LS.RECOVERY_PENDING, { kind: 'operator-resume', reason: 'operator resumed the table', operator: true }); if (!r.ok) return false; this._discardStale('operator resume'); this.retry.reset(); this.nextAttemptAt = 0; }
      this._diag('system', { kind: 'resume' }); return true;
    }
    /** Emergency stop / manual override / unconfirmed input: SAFETY_PAUSED; leaving it needs an explicit operator action. */
    safetyPause(kind, reason, extra = {}) {
      if (kind === 'emergency-stop') this.m.emergencyStops++; if (kind === 'manual-override') this.m.manualOverrides++;
      if (!this.lc.terminal) this.lc.transition(LS.SAFETY_PAUSED, { kind, reason, ...extra });
      if (!this.paused) this.pause(reason); this._activeToken = null; return { kind: 'paused', reason };
    }
    /** Interruption: the last reading, frame and decision token are discarded. The hand tracker keeps its history (so a hand in
     *  progress can be followed again) but is paused: like a restored checkpoint it accepts nothing as current until consecutive
     *  fresh readings agree with the screen (HandStateEngine autoResumeAfter), and RECOVERY_PENDING needs opt.recoveryReadings more. */
    _discardStale(why, o = {}) {
      if (this.state || this.lastFrame) this.m.staleDiscarded++; this.state = null; this.lastFrame = null; this.recoveryGood = 0; this._activeToken = null;
      if (o.resetEngine) this.engine = this._freshEngine(); else { this.engine.last = null; this.engine.paused = true; this.engine.pauseReason = 'interrupted (' + why + '); waiting for consistent fresh readings'; this.engine.goodStreak = 0; }
      this._diag('lifecycle', { kind: 'stale-state-discarded', reason: why });
    }

    /* ---------------- lifecycle helpers ---------------- */
    /** One identity probe at a time (concurrent loss signals share it). */
    _probe(by = 'table', o = {}) {
      // 0.36.2 M3.2: a probe that STARTED before the event it must judge (a capture failure that was already known) may have read the window
      // before it closed: wait for it, then ask again (a window closed during an identity probe must not be judged by that probe's answer)
      if (this._probing && o.freshAfter !== undefined && this._probingStartedAt < o.freshAfter) { const prev = this._probing; return prev.then(() => this._probe(by, o), () => this._probe(by, o)); }
      if (!this._probing) {
        this.m.probes++; const t0 = mono(); this._probingStartedAt = t0;
        // 0.36.2 M3.2: every probe is evidence for the health monitor (a table that is playing is not probed twice)
        const p = LC.probeIdentity(this.s, this.identity).then((r) => { if (by !== 'health-monitor' && this.health) this.health.noteProbe(t0, r, false); return r; });
        const q = p.finally(() => { if (this._probing === q) this._probing = null; }); this._probing = q;
      }
      return this._probing;
    }
    /** 0.36.2 M3.2: start the window-health monitor (run() does it; the dashboard may call it for a registered table that is not running). */
    startMonitoring() { if (this.lc.terminal || this._disposed) return false; return this.health.start(); }
    _inputGuard(token) {
      if (this.stopped) return { ok: false, code: 'lifecycle-blocked', reason: 'table stopped' };
      if (!token || !this.lc.valid(token)) return { ok: false, code: this.lc.terminal ? 'target-lost' : 'lifecycle-blocked', reason: 'target is ' + this.lc.state + (this.lc.cause && this.lc.cause.reason ? ' (' + this.lc.cause.reason + ')' : '') + '; the decision belongs to an earlier lifecycle generation' };
      if (this.capture.revoked) return { ok: false, code: 'target-lost', reason: 'capture revoked' };
      return { ok: true };
    }
    /** Confirmed loss: terminal, idempotent. Cancels queued and running input of this registration only. */
    targetLost(cause) {
      this.lc.lossSignals++; this.m.lossSignals++;
      if (this.lc.terminal) return { kind: 'lost', reason: this.lost && this.lost.reason, repeated: true };
      const before = { state: this.lc.state, generation: this.lc.generation, gameplayHeld: !!this.paused || this.stopped || !!this.completed, paused: this.paused || null };
      const r = this.lc.transition(LS.TARGET_LOST, { kind: cause.kind || 'window-closed', code: cause.code || 'target-lost', reason: cause.reason || 'The window no longer exists.', source: cause.source || null });
      if (!r.ok) return { kind: 'lost', refused: r.refused };
      // 0.36.2 M3.2: the state the loss interrupted (ACTIVE, a gameplay pause, SAFETY_PAUSED, STOPPED ...) is kept for the report
      this.lost = { kind: cause.kind || 'window-closed', code: cause.code || 'target-lost', reason: cause.reason || 'The window no longer exists.', at: new Date().toISOString(), source: cause.source || null, previousState: before.state, previousGeneration: before.generation, gameplayHeldAtLoss: before.gameplayHeld, gameplayPauseAtLoss: before.paused };
      if (this.health) this.health.stop('target lost'); this._activeToken = null;
      this.capture.revoke(this.lost.reason);                                   // never capture the old handle again
      this._discardStale('target lost', { resetEngine: true });                 // no decision may use the old state
      this.cancellation = this.sched && this.sched.invalidateTable ? this.sched.invalidateTable(this.id, this.lost.reason, this.registrationId) : { dropped: 0, cancelledRunning: false };
      if (this.cancellation.dropped || this.cancellation.cancelledRunning) this.m.cancelledByLoss += this.cancellation.dropped + (this.cancellation.cancelledRunning ? 1 : 0);
      this.paused = 'target lost: ' + this.lost.reason; this.executor.pauseTable(this.id, this.paused); this.pendingAction = null;
      this._diag('lifecycle', { kind: 'target-lost', code: this.lost.code, reason: this.lost.reason, cancellation: this.cancellation, msSinceLastSuccessfulCapture: this.lc.lastSuccessAt === null ? null : Math.round(mono() - this.lc.lastSuccessAt), identity: this.identity });
      // the driver forgets the authorisation (a reused handle can never inherit it) and any capture session is closed; best effort
      this.cleanup = Promise.all([Promise.resolve().then(() => this.s.request('unregister-target', { hwnd: this.win.hwnd })).catch(() => null), this.capture.close().catch(() => null)]).then(() => true);
      return { kind: 'lost', reason: this.lost.reason };
    }
    /** A capture failed: classify, ask whether the ORIGINAL window still exists, then lost / temporary / configuration. */
    async _captureFailed(g) {
      const cls = LC.classifyCaptureFailure(g.code); this.lc.noteFailure(g.code, g.reason); this.m.captureFailuresByCode[g.code] = (this.m.captureFailuresByCode[g.code] || 0) + 1;
      if (this.lc.terminal) return { kind: 'lost' };
      if (cls.category === 'configuration') return this.safetyPause('configuration', 'capture method unavailable: ' + g.reason, { code: g.code });
      const p = await this._probe('capture', { freshAfter: g.failedAt });   // only a probe that started after the failure was known may judge it
      if (this.lc.terminal) return { kind: 'lost' };
      if (p.exists === false) return this.targetLost({ kind: 'window-closed', code: 'target-lost', reason: 'The window no longer exists (capture: ' + g.code + '; driver: ' + p.code + ').', source: 'capture' });
      if (p.exists === true && !p.matches) return this.targetLost({ kind: 'identity-changed', code: 'identity-changed', reason: 'The window no longer matches the registered simulator: ' + p.problems.join('; '), source: 'capture' });
      const kind = p.exists === true && p.minimized ? 'minimized' : cls.category === 'terminal-candidate' ? (p.exists === true ? 'hidden-or-unreadable' : 'loss-unconfirmed') : cls.kind;
      return this._temporary({ kind, code: g.code, reason: g.reason + (p.exists === null ? ' (window state unknown: ' + p.code + ')' : ''), source: 'capture' });
    }
    /** During revalidation / confirmation: confirm a suspected LOSS only (rate-limited); never counts as a retry attempt. */
    async _checkLoss(g) {
      if (this.lc.terminal) return { kind: 'lost' };
      if (LC.classifyCaptureFailure(g.code).category !== 'terminal-candidate') return null;
      if (this._lastLossCheck !== undefined && mono() - this._lastLossCheck < 250) return null; this._lastLossCheck = mono();
      const p = await this._probe('confirmation', { freshAfter: g.failedAt }); if (this.lc.terminal) return { kind: 'lost' };
      if (p.exists === false) return this.targetLost({ kind: 'window-closed', code: 'target-lost', reason: 'The window no longer exists (capture: ' + g.code + '; driver: ' + p.code + ').', source: 'confirmation' });
      if (p.exists === true && !p.matches) return this.targetLost({ kind: 'identity-changed', code: 'identity-changed', reason: 'The window no longer matches the registered simulator: ' + p.problems.join('; '), source: 'confirmation' });
      return null;
    }
    _temporary(cause) {
      this.m.transientFailures++;
      if (this.lc.is(LS.SAFETY_PAUSED, LS.STOPPED) || this.lc.terminal) return { kind: 'paused', reason: this.paused };
      const r = this.lc.transition(LS.TEMPORARILY_UNAVAILABLE, cause); if (r.ok && r.changed) this._discardStale('capture interrupted: ' + cause.kind);
      const n = this.retry.next(); this.nextAttemptAt = mono() + n.delayMs; this.m.backoffWaits++;
      if (n.exhausted) return this.safetyPause('exhausted', 'capture unavailable for ' + Math.round(n.unavailableMs / 1000) + ' s after ' + n.attempt + ' attempts (last: ' + cause.code + ')', { code: cause.code });
      return { kind: 'unavailable', reason: cause.kind + ': ' + cause.reason, waitMs: n.delayMs, attempt: n.attempt };
    }
    /**
     * 0.36.2 M3.2: EVIDENCE of an input that was sent (or may have been) but was not confirmed - table, registration, window handle and
     * identity fingerprint, action, expected control region, selected screen point, display scaling, client rectangle, foreground state,
     * driver result, scheduler lease, confirmation timeout and what the confirmation saw (polls, status-strip revisions, new frames, the
     * final fresh reading), frame revisions before / after, and the input status. Read-only: it sends no input and resumes nothing; one
     * bounded window-info probe records the window right after the confirmation window (a window that is gone takes the normal terminal
     * path). No session token and no desktop content outside the registered window is kept; the two frames of the window itself are kept
     * in memory only (non-enumerable `images`, so they never enter a JSON log) for a test tool to save.
     */
    async _recordUnconfirmed({ entry, x, decision, st, frame, confirmation, tStart, beforeImage }) {
      const c = confirmation || {}, tr = c.trace || null, inp = x.input || {}, id = this.identity || {}, r1 = (v) => (Number.isFinite(v) ? Math.round(v) : null);
      let after = null;
      if (!this.lc.terminal) {
        let timer = null; const p = await Promise.race([this._probe('evidence'), new Promise((r) => { timer = setTimeout(() => r(null), this.opt.evidenceProbeMs); })]); clearTimeout(timer);
        if (!p) after = { exists: null, code: 'probe-timeout', reason: 'window-info did not answer within ' + this.opt.evidenceProbeMs + ' ms' };
        else if (p.exists === true) after = { exists: true, matches: !!p.matches, foreground: p.window ? p.window.foreground === true : null, minimized: !!p.minimized, visible: p.visible !== false, cloaked: !!p.cloaked, enabled: p.window ? p.window.enabled !== false : null, client: (p.window && p.window.client) || null, dpiScale: p.window ? Number(p.window.dpiScale) || null : null, monitor: p.window && p.window.monitor !== undefined ? p.window.monitor : null };
        else after = { exists: p.exists, code: p.code || null, reason: p.reason || null };
        if (p && p.exists === false) this.targetLost({ kind: 'window-closed', code: 'target-lost', reason: 'The window no longer exists (found while recording an unconfirmed input).', source: 'confirmation-evidence' });
        else if (p && p.exists === true && !p.matches) this.targetLost({ kind: 'identity-changed', code: 'identity-changed', reason: 'The window no longer matches the registered simulator: ' + p.problems.join('; '), source: 'confirmation-evidence' });
      } else after = { exists: false, code: 'target-lost', reason: this.lost && this.lost.reason };
      const fp = [LC.normHwnd(this.win.hwnd), id.pid, id.processStart, id.className, id.exeSha256].join('|'); let h = 0x811c9dc5; for (let i = 0; i < fp.length; i++) { h ^= fp.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
      const sched = x.schedule || null, region = inp.region || null;
      const rec = {
        format: 'eightmax-unconfirmed-input', version: 1, seq: ++this.m.unconfirmedEvidence, at: new Date().toISOString(),
        table: this.id, registrationId: this.registrationId, hwnd: this.win.hwnd, identityFingerprint: ('0000000' + h.toString(16)).slice(-8),
        identity: { pid: id.pid, processStart: id.processStart, className: id.className, exe: id.exe ? String(id.exe).split(/[\\/]/).pop() : null, exeSha256Prefix: id.exeSha256 ? String(id.exeSha256).slice(0, 16) : null },
        hand: st.hand, street: st.street, seat: st.actor, action: entry.action || (entry.intended ? { type: entry.intended.type, amount: entry.intended.amount } : null), decisionSource: decision.source, decisionLabel: decision.label || null,
        inputStatus: entry.inputClass, outcome: entry.outcome || null, status: entry.status, reason: entry.reason, code: x.code || null,
        control: region, expectedRegion: region && this.controls[region] ? { normalized: { ...this.controls[region] }, clickRect: inp.rect || null } : null, selectedPoint: inp.point || null, clickedAt: inp.clickedAt || null, hit: inp.hit || null, hitClass: inp.hitClass || null,
        displayScaling: (after && after.dpiScale) || frame.dpiScale || id.dpiScale || null, clientAtReading: frame.client || null, clientAfter: (after && after.client) || null, windowAfter: after,
        driver: { reported: x.inputSent === true ? 'input completed (driver reply ok)' : x.inputMayHaveHappened ? 'refused or failed after the press may have happened' : 'not sent', plannedMs: inp.plannedMs, actualMs: inp.actualMs, steps: inp.steps, finalError: inp.finalError, distance: inp.distance, doubleClickGuardMs: inp.doubleClickGuardMs, maxObservedLag: inp.maxObservedLag,
          // 0.36.2 M4.0 (evidence, additive): the click reply's pipeline fields - the press guard's view of the press (async state seen, the
          // window and control under the cursor, whether the control took the mouse capture), the capture barrier and the drain - and the
          // wall-clock time of the reply, so the press can be lined up with the simulator's own record
          pipeline: inp.pipeline || null, guardScope: inp.guardScope || null, press: inp.press || null, captureReleased: inp.captureReleased === undefined ? null : inp.captureReleased, captureReleaseMs: inp.captureReleaseMs === undefined ? null : inp.captureReleaseMs,
          drained: inp.drained === undefined ? null : inp.drained, drainMs: inp.drainMs === undefined ? null : inp.drainMs, pressTrace: inp.trace || x.pressTrace || null, repliedAtWallMs: inp.timing && Number.isFinite(inp.timing.repliedAt) ? Math.round(Date.now() - (mono() - inp.timing.repliedAt)) : null },
        scheduler: sched ? { leaseId: sched.leaseId == null ? null : sched.leaseId, waitedMs: r1(sched.waitedMs), runMs: r1(sched.runMs) } : null,
        confirmation: { status: c.status || null, reason: c.reason || null, timeoutMs: this.opt.postActionTimeoutMs, ...(tr || {}) },
        frames: { before: { frameId: frame.frameId === undefined ? null : frame.frameId, revision: frame.strip ? frame.strip.revision : null, ageAtSubmitMs: r1(tStart - frame.at) }, after: tr ? { lastFrameId: tr.lastFrameId, revisionsSeen: tr.revisionsSeen, finalReading: tr.finalReading } : null },
        timeline: { readToSubmitMs: r1(tStart - frame.at), queueWaitMs: sched ? r1(sched.waitedMs) : null, inputRunMs: sched ? r1(sched.runMs) : null, confirmMs: tr ? tr.durationMs : null, totalMs: r1(mono() - tStart) },
        lifecycleAfter: this.lc.state,   // (an acceptance tool grading the controlled fixture adds the fixture's own record to ITS copy)
      };
      // 0.37.0 M6.3: the record holds its own references to its frames (pooled raw frames stay intact until the record lets them go)
      Object.defineProperty(rec, 'images', { value: { before: FP.ref(beforeImage || null), after: FP.ref(this._confirmImage || this._lastImage || null) }, enumerable: false, writable: true });
      const dropImages = (r) => { if (r && r.images) { FP.unref(r.images.before); FP.unref(r.images.after); r.images = null; } };
      this.unconfirmed.push(rec); while (this.unconfirmed.length > this.opt.maxUnconfirmedEvidence) dropImages(this.unconfirmed.shift());
      for (let i = 0; i < this.unconfirmed.length - 4; i++) dropImages(this.unconfirmed[i]);   // frames only for the latest four records
      this._diag('ack', { kind: 'unconfirmed-input', ...JSON.parse(JSON.stringify(rec)) });
      if (this.onUnconfirmed) { try { this.onUnconfirmed(rec, this); } catch (e) { /* tool hook */ } }
      return rec;
    }
    /** 0.37.0 M6.3: an input that was (or may have been) sent and was not confirmed, and whose confirmation reached no journal verdict
     *  (no frame in time: the window minimised, a host outage, a slow capture). The journal of the FIRST stamped frame of the same window
     *  read afterwards - before any further input: the table is paused, and leaving the pause needs fresh readings first - shows whether
     *  the table accepted it. That late evidence is added to the action's record and, if applied, to the action history (marked late).
     *  It changes nothing else: the outcome class stays as it was, the table stays as the operator left it, nothing is repeated. */
    _armLate(entry, rec, x, st, frame, confirmation) {
      this._lateCheck = null;
      if (this.opt.frameStamp === false || !frame || !frame.journal || (confirmation && confirmation.journal)) return;   // no stamp, or the journal already decided
      const a = x.action || entry.intended || null; if (!a || !a.type) return;
      this._lateCheck = { j0: { count: frame.journal.count, refused: frame.journal.refused, hand: frame.journal.hand, seat: frame.journal.seat, control: frame.journal.control, amount: frame.journal.amount }, sent: { seat: st.actor, type: a.type, amount: a.amount },
        hand: st.hand, street: st.street, entry, rec: rec || null, registrationId: this.registrationId, hwnd: LC.normHwnd(this.win.hwnd), at: Date.now() };
    }
    _noteLate(frame) {
      const lc = this._lateCheck; this._lateCheck = null;
      const same = lc.registrationId === this.registrationId && lc.hwnd === LC.normHwnd(this.win.hwnd);
      const jr = same ? FSTAMP.compare(lc.j0, frame.journal, lc.sent, lc.hand) : { status: 'window-replaced', reason: 'another window registration: its journal says nothing about this action' };
      const status = jr.status === 'accepted' ? 'applied' : jr.status === 'none' ? 'not-applied' : jr.status;   // refused / duplicate / mismatch / unclear / window-replaced as they are
      const ev = { status, reason: jr.reason, by: 'journal', journalBefore: { ...lc.j0 }, journal: { ...frame.journal }, frameId: frame.frameId === undefined ? null : frame.frameId, revision: frame.strip ? frame.strip.revision : null,
        afterMs: Date.now() - lc.at, lifecycle: this.lc.state, note: 'late evidence, recorded only: the outcome class is unchanged, the table stays as the operator left it and nothing is repeated' };
      lc.entry.lateEvidence = ev; if (lc.rec) lc.rec.lateEvidence = ev;
      this.m.lateEvidence[status] = (this.m.lateEvidence[status] || 0) + 1;
      if (status === 'applied') { this.history.push({ hand: lc.hand, street: lc.street, seat: lc.sent.seat, type: lc.sent.type, amount: lc.sent.amount === undefined ? null : lc.sent.amount, confirmedBy: 'journal-late', handEnded: null, late: true, journalCount: frame.journal.count, t: Date.now() }); if (this.history.length > 400) this.history.shift(); this.historyTotal = (this.historyTotal || 0) + 1; }
      this._diag('ack', { kind: 'late-evidence', status, reason: jr.reason, hand: lc.hand, seat: lc.sent.seat, type: lc.sent.type, afterMs: ev.afterMs });
      if (this.onLateEvidence) { try { this.onLateEvidence(ev, lc.rec, this); } catch (e) { /* tool hook */ } }
    }
    /** Capture works and a reading was accepted: move REGISTERED / RECOVERY_PENDING towards ACTIVE (identity verified first). */
    async _promote(gen, client, dpiScale) {
      if (this.lc.is(LS.ACTIVE) || this.lc.terminal) return;
      if (this.lc.is(LS.RECOVERY_PENDING)) { this.recoveryGood++; if (this.recoveryGood < this.opt.recoveryReadings) return; }
      else if (!this.lc.is(LS.REGISTERED)) return;
      const p = await this._probe(); if (this.lc.generation !== gen) return;
      if (p.exists === false) { this.targetLost({ kind: 'window-closed', code: 'target-lost', reason: 'The window no longer exists.', source: 'verification' }); return; }
      if (p.exists === true && !p.matches) { this.targetLost({ kind: 'identity-changed', code: 'identity-changed', reason: 'The window no longer matches the registered simulator: ' + p.problems.join('; '), source: 'verification' }); return; }
      if (p.exists !== true) return;                                             // unknown: stay unverified, read again
      const cal = this._calibrationOk(client); if (!cal.ok) { this.safetyPause('calibration', 'calibration no longer fits the window: ' + cal.reason); return; }
      const geometryChanged = !!(this.identity.client && client && (this.identity.client.w !== client.w || this.identity.client.h !== client.h)), scalingChanged = !!(dpiScale && this.identity.dpiScale && Math.abs(dpiScale - this.identity.dpiScale) > 0.001);
      const was = this.lc.state, r = this.lc.transition(LS.ACTIVE, { kind: was === LS.REGISTERED ? 'first-reading' : 'recovered', reason: 'identity verified and ' + (was === LS.REGISTERED ? 'first reading accepted' : this.recoveryGood + ' fresh readings accepted'), geometryChanged, scalingChanged }, { ifGeneration: gen });
      if (r.ok && r.changed) { if (was !== LS.REGISTERED) this.m.recoveries++; this.lastIdentityCheck = mono(); if (geometryChanged || scalingChanged) this._diag('lifecycle', { kind: 'calibration-rechecked', geometryChanged, scalingChanged, client, dpiScale }); }
      // 0.36.2 M4.0: a window that now has another width reads with templates for that width (the controlled renderer draws them)
      if (this.opt.exactWidthTemplates && client && Number.isInteger(client.w) && client.w !== this.readerWidth) { this.readerWidth = client.w; this.reader = tableReader(this.id, this.seats || 8, client.w); }
    }
    _calibrationOk(client) {
      if (!client) return { ok: false, reason: 'no client rectangle' };
      for (const k of ['fold', 'check', 'call', 'raise']) { const b = this.controls[k]; if (!b) return { ok: false, reason: k + ' not calibrated' }; const t = G.regionToScreen(b, client); if (!t.ok) return { ok: false, reason: k + ': ' + t.reason }; }
      if (this.amountField) { const t = G.regionToScreen(this.amountField, client); if (!t.ok) return { ok: false, reason: 'wager field: ' + t.reason }; }
      return { ok: true };
    }

    /** Capture + read + reconstruct. {state, frame} | {reject}. */
    /** 0.36.2 M4.0: a status-strip revision seen in a capture requested at `requestedAt` (monotonic ms). When the revision changes, the change
     *  happened after the last capture that still showed the previous one; that capture's REQUEST time is a strict lower bound (its pixels
     *  were taken after it). */
    _noteRevision(rev, requestedAt) {
      if (!Number.isInteger(rev) || !Number.isFinite(requestedAt)) return; const r = this._rev;
      if (!r || r.value !== rev) this._rev = { value: rev, changedAfterAt: r ? r.lastAt : null, lastAt: requestedAt }; else if (requestedAt > r.lastAt) r.lastAt = requestedAt;
    }
    /** 0.36.2 M4.0: when the decision deadline starts (option deadlineAnchor, see DEFAULTS); never later than the decision frame itself. */
    _deadlineAnchor(frame) {
      const c = frame.changedAfterAt;
      return this.opt.deadlineAnchor === 'change' && Number.isFinite(c) && c <= frame.at ? c : frame.at;
    }
    /** 0.37.0 M6.1: one reading into the hand-boundary trace (when a harness gave one); a dump (seating contradiction) goes to onBoundaryDump. */
    _bt(kind, g, obs, x, recognition) {
      if (!this.btrace) return;
      try { const d = this.btrace.note(kind, { frameId: g.frameId, observation: obs, result: x, recognition, image: g.image, engine: this.engine, lifecycle: this.lc.state }); if (d && this.onBoundaryDump) this.onBoundaryDump(d, this); } catch (e) { /* evidence only: never affects play */ }
    }
    async look() {
      const gen = this.lc.generation;
      // 0.36.2 M4.0: every reading starts a timeline; it is kept only when this reading leads to an action (measurement only)
      const tl = new TL.ActionTimeline({ table: this.id, id: ++this._tlSeq }); tl.mark('capture-queued'); this._tl = tl;
      const g = await this.capture.grab({ timeline: tl }); this.m.frames++;
      // 0.37.0 M6.3: this reading owns the captured frame (a pooled raw frame returns to the pool here; a PNG frame is unaffected)
      try { return await this._lookAt(g, gen, tl); } finally { if (g && g.image) FP.unref(g.image); }
    }
    async _lookAt(g, gen, tl) {
      if (this.lc.terminal) return { reject: 'target lost', code: 'target-lost', lifecycle: { kind: 'lost' } };   // a result that arrived after the loss is discarded
      if (!g.ok) { this.m.rejectedFrames++; this._diag('capture', { ok: false, code: g.code, reason: g.reason }); const f = await this._captureFailed(g); return { reject: 'capture ' + g.code + ': ' + g.reason, code: g.code, lifecycle: f }; }
      if (this.lc.generation !== gen) return { reject: 'the table lifecycle changed while capturing; frame discarded', code: 'stale-frame' };
      this.lc.noteSuccess(); if (this.rec && this.rec.success) this.rec.success(this.id, 'capture');
      if (this.lc.is(LS.TEMPORARILY_UNAVAILABLE)) { this.lc.transition(LS.RECOVERY_PENDING, { kind: 'capture-restored', reason: 'capture works again; verifying identity and reading a fresh state' }); this.retry.reset(); this._discardStale('capture restored'); }
      const client = { x: g.bounds.x, y: g.bounds.y, w: g.bounds.width, h: g.bounds.height }, frame = { client, at: g.at, frameId: g.frameId, title: g.title };
      // 0.36.2 M4.0: a print-window / screen-copy frame IS the client area at physical size; anything else (a DPI-virtualised, scaled or
      // cropped image) is refused, never stretched onto the client rectangle (the other methods return the whole window and are unchanged)
      if ((g.method === 'print-window' || g.method === 'screen-copy') && !g.crop && (g.image.width !== client.w || g.image.height !== client.h)) { this.m.rejectedFrames++; this._diag('capture', { ok: false, code: 'scaled-capture', image: [g.image.width, g.image.height], client: [client.w, client.h] }); return { reject: 'geometry: the captured image is ' + g.image.width + 'x' + g.image.height + ' but the client area is ' + client.w + 'x' + client.h + ' physical pixels', code: 'scaled-capture' }; }
      if (this.win.title && !(g.title || '').startsWith(this.win.title)) return { reject: 'wrong window: the title no longer starts with ' + JSON.stringify(this.win.title) };
      let view = this.profile.layout.heroSeat || 0, rev, playingBit; tl.mark('recognition-begin');
      if (this.strip) { const st = STRIP.read(g.image); if (!st.ok) { this.m.rejectedFrames++; this._diag('recognition', { ok: false, reasons: ['status strip: ' + st.reason] }); return { reject: 'status strip: ' + st.reason }; } if (st.table !== this.id) return { reject: 'wrong table: the window shows table ' + st.table }; view = st.viewSeat; rev = st.revision; playingBit = st.playing; frame.strip = st; this._noteRevision(st.revision, g.timing ? g.timing.requestedAt : g.at); frame.changedAfterAt = this._rev ? this._rev.changedAfterAt : null; }
      // 0.37.0 M6.3: the frame stamp (top edge) must name the strip's revision; its journal goes with the frame (confirmation, duplicates)
      if (this.strip) { const bad = this._stamp(g, frame.strip, frame); if (bad) { this.m.rejectedFrames++; this._diag('recognition', { ok: false, reasons: [bad.reason], code: bad.code }); return { reject: bad.reason, code: bad.code }; }
        if (g.transport === 'raw') { const sr = STRIP.regionPx(g.image.width, g.image.height); if (sr) frame.stripSum = RAW.regionChecksum(g.image, sr); }
        if (frame.journal && this._lateCheck) this._noteLate(frame);
        if (frame.journal && !this._journalExpect) this._journalExpect = { count: frame.journal.count, refused: frame.journal.refused }; }
      const r = this.reader.observe(g.image, { heroSeat: view, capturedAt: Date.now() }); tl.mark('recognition-end');
      if (!r.ok) { this.m.rejectedFrames++; this._bt('look', g, null, null, r.reasons[0]); this._diag('recognition', { ok: false, reasons: r.reasons.slice(0, 3) }); return { reject: 'recognition: ' + r.reasons.slice(0, 2).join('; ') }; }
      if (this.rec && this.rec.success) this.rec.success(this.id, 'recognition');
      if (rev !== undefined) { r.observation.simRevision = rev; r.observation.simPlaying = playingBit; }   // 0.37.0 M6.2: the strip's 'hand in progress' bit (frame identity)
      const x = this.engine.ingest(r.observation); this._bt('look', g, r.observation, x, null);
      if (!x.accepted) { this.m.rejectedFrames++; this._diag('state', { ok: false, issues: x.issues.slice(0, 3) }); return { reject: 'state: ' + x.issues.map((i) => i.code).join(', '), issues: x.issues }; }
      tl.mark('state-validated'); if (g.timing) tl.set('capture', { slotWaitMs: g.timing.slotWaitMs, hostMs: g.timing.hostMs, decodeMs: +g.timing.decodeMs.toFixed(2) });
      this.lastFrame = frame; this.state = x.state; this._lastImage = FP.swap(this._lastImage, g.image); frame.dpiScale = g.dpiScale; this._diag('state', { ok: true, frameId: g.frameId, actor: x.state.actor, status: x.state.status, captureMs: g.captureMs });
      if (!this.lc.is(LS.ACTIVE)) await this._promote(this.lc.generation, client, g.dpiScale);
      return { state: x.state, frame, observation: r.observation, viewSeat: view, timeline: tl };
    }
    /**
     * 0.37.0 M6.3: reads the frame stamp (frame-stamp.js) into frame.journal / frame.stampRevision. Returns a refusal {code, reason} for an
     * inconsistent frame - top and bottom revisions differ (torn-frame), a damaged stamp (stamp-damaged), or no stamp on a table that has
     * shown one (stamp-missing) - else null. A table that has never shown a stamp (a simulator without one) is read as before.
     */
    _stamp(g, strip, frame) {
      if (this.opt.frameStamp === false || !g || !g.image) return null;
      const s = FSTAMP.read(g.image);
      if (s.ok) {
        if (strip && Number.isInteger(strip.revision) && s.revision !== strip.revision) { this.m.tornFrames++; return { code: 'torn-frame', reason: 'inconsistent frame: the top of the capture shows revision ' + s.revision + ' and the bottom ' + strip.revision + ' (two renders in one capture)' }; }
        this.stampSeen = true; if (frame) { frame.journal = s.journal; frame.stampRevision = s.revision; } return null;
      }
      if (!s.absent) { this.m.stampDamaged++; return { code: 'stamp-damaged', reason: 'inconsistent frame: ' + s.reason }; }
      if (this.stampSeen && g.image.width >= FSTAMP.MIN_WIDTH) { this.m.stampMissing++; return { code: 'stamp-missing', reason: 'inconsistent frame: the frame stamp this table shows is missing (' + s.reason + ')' }; }
      return null;
    }
    /** Re-capture inside the lease: the screen must still show the observed frame (same revision, same hand, same actor, same layout). */
    async _revalidate(st, frame, token) {
      if (this.paused) return { ok: false, reason: 'table paused' };
      if (token && !this.lc.valid(token)) return { ok: false, reason: 'target is ' + this.lc.state + ' (lifecycle changed since the reading)' };
      if (mono() - frame.at > this.opt.maxObservationAgeMs) { if (this.opt.revalidate !== 'capture') return { ok: false, reason: 'observation older than ' + this.opt.maxObservationAgeMs + ' ms' }; }
      if (this.opt.revalidate !== 'capture') return { ok: true };
      // 0.36.2 M4.0 optimized profile: a window with a status strip is revalidated from a strip-only capture - the same three checks
      // (window rectangle unchanged, same table, same frame revision) on a fresh capture taken inside the lease, at a fraction of the cost
      const region = this.pipe.revalidate === 'strip' && this.strip && frame.strip && frame.client ? STRIP.regionPx(frame.client.w, frame.client.h) : null;
      const g = await this.capture.grab({ region, priority: this.pipelineName === 'optimized' }); if (!g.ok) { await this._checkLoss(g); return { ok: false, reason: 'capture ' + g.code }; }
      try { return await this._revalidateWith(g, st, frame, token); } finally { if (g.image) FP.unref(g.image); }
    }
    async _revalidateWith(g, st, frame, token) {
      if (this._tl && g.timing) this._tl.set('revalidationCapture', { crop: !!g.crop, slotWaitMs: g.timing.slotWaitMs, hostMs: g.timing.hostMs, decodeMs: +g.timing.decodeMs.toFixed(2) });   // 0.36.2 M4.0 (measurement)
      if (token && !this.lc.valid(token)) return { ok: false, reason: 'target is ' + this.lc.state };
      const c = { x: g.bounds.x, y: g.bounds.y, w: g.bounds.width, h: g.bounds.height }, f = frame.client;
      if (c.x !== f.x || c.y !== f.y || c.w !== f.w || c.h !== f.h) return { ok: false, reason: 'window moved or resized since the reading' };
      if (this.strip) { const s2 = g.crop ? STRIP.readCrop(g.image, g.crop, { width: g.bounds.width, height: g.bounds.height }) : STRIP.read(g.image); if (!s2.ok || s2.revision !== frame.strip.revision || s2.table !== this.id) return { ok: false, reason: 'the table changed since the reading', detail: s2.ok ? (s2.table !== this.id ? 'strip names table ' + s2.table : 'revision ' + frame.strip.revision + ' -> ' + s2.revision) : s2.reason }; }
      if (!this.strip) { const latest=await this._readImage(g); if(!latest.state || latest.state.key!==st.key || latest.state.actor!==st.actor) return {ok:false,reason:'fresh observation differs from the decision state'}; }
      return { ok: true, crop: !!g.crop };
    }
    /** After input: capture until the frame changes, then compare. A window lost after the click makes the action UNCERTAIN.
     *  0.36.2 M3.2: the same logic, plus a trace of what the confirmation saw (polls, failed captures, status-strip revisions, new frames,
     *  unreadable frames, the final reading) - the evidence of an unconfirmed input. A stale observation never confirms anything. */
    async _confirm(sent, before, beforeFrame, deadline, tl) {
      const t0 = mono(), startRev = beforeFrame && beforeFrame.strip ? beforeFrame.strip.revision : null; if (tl) tl.mark('confirm-begin', t0);
      // 0.37.0 M6.3: the journal of the decision frame (frame stamp); with it, a press is confirmed by what the table says it accepted from
      // the window - also when the hand it ended has already given way to the next one (Milestone 6.2 report 5.3)
      const j0 = this.opt.frameStamp !== false && beforeFrame && beforeFrame.journal ? beforeFrame.journal : null;
      this._journalExpect = null;   // set again only by a confirmation that read the journal (otherwise the next reading starts a new baseline)
      const tr = { timeoutMs: this.opt.postActionTimeoutMs, pollMs: this.opt.pollMs, polls: 0, failedCaptures: 0, failureCodes: {}, newFrames: 0, unreadableNewFrames: 0, startRevision: startRev, revisionsSeen: [], firstPollMs: null, lastFrameId: null, finalReading: null, stripPolls: 0,
        transport: null, hostWaits: 0, hostWaitsChanged: 0, hostPolls: 0, tornFrames: 0, journalBefore: j0 ? { count: j0.count, refused: j0.refused } : null, journal: null };
      const done = (r) => { tr.durationMs = Math.round(mono() - t0); r.trace = tr; if (tl && r.confirmed === true) tl.mark('state-confirmed'); return r; };
      const lostAfterInput = (why) => done({ confirmed: false, status: 'uncertain', reason: 'the window was lost after the input was sent' + (why ? ' (' + why + ')' : '') + '; delivery cannot be confirmed', uncertain: true });
      // the journal's verdict on a frame: confirmed / rejected / uncertain (duplicate, mismatch, unclear) - or null: keep reading
      const byJournal = (fs, v, frameId) => {
        const jr = FSTAMP.compare(j0, fs.journal, sent, before.hand); tr.journal = { status: jr.status, count: fs.journal.count, refused: fs.journal.refused, frameId };
        if (jr.status === 'none') return null;   // the press has not reached the table (a change of the screen alone is not this press)
        if (jr.status === 'accepted') {
          const handEnded = !!(v && v.state && v.state.hand !== before.hand), c = v && v.state && !handEnded ? XA.confirmAction(sent, before, v.state) : null;
          if (c && c.status !== 'confirmed') { tr.stateDisagrees = { status: c.status, reason: c.reason }; this.m.stateJournalDisagreements++; }   // recorded, never hidden
          this._journalExpect = { count: fs.journal.count, refused: fs.journal.refused }; this.m.confirmMs.push(mono() - t0); if (handEnded) this.m.confirmedAfterHandEnd++;
          return done({ confirmed: true, status: 'confirmed', observed: c && c.status === 'confirmed' ? c.observed : { seat: sent.seat, type: sent.type, amount: sent.amount, source: 'journal' }, confirmedBy: c && c.status === 'confirmed' ? 'state+journal' : 'journal', handEnded, journal: { ...fs.journal } });
        }
        if (jr.status === 'refused') { this.m.journalRefused++; this._journalExpect = { count: fs.journal.count, refused: fs.journal.refused }; return done({ confirmed: false, status: 'rejected', clean: true, reason: 'the simulator refused the input: ' + jr.reason, refusedBy: 'journal', journal: { ...fs.journal } }); }
        this._journalExpect = null;
        if (jr.status === 'duplicate') { this.m.journalDuplicates++; return done({ confirmed: false, status: 'duplicate', uncertain: true, reason: jr.reason + ' - no input is repeated; review the table', journal: { ...fs.journal } }); }
        if (jr.status === 'mismatch') { this.m.journalMismatches++; return done({ confirmed: false, status: 'mismatch', uncertain: true, reason: jr.reason + ' - review the table', journal: { ...fs.journal } }); }
        this.m.journalUnclear++; return done({ confirmed: false, status: 'ambiguous', uncertain: true, reason: jr.reason, journal: { ...fs.journal } });
      };
      // 0.36.2 M4.0 optimized profile: strip-only polls until the strip shows a new revision; that frame is then captured whole
      const stripRegion = this.pipe.confirmPoll === 'strip' && this.strip && startRev !== null && beforeFrame.client ? STRIP.regionPx(beforeFrame.client.w, beforeFrame.client.h) : null;
      // 0.37.0 M6.3: with raw frames ONE request waits on the host until the strip's pixels change and returns that frame whole
      const waitRect = this.opt.confirmWait !== false && this.strip && startRev !== null && beforeFrame.client && Number.isFinite(beforeFrame.stripSum) ? STRIP.regionPx(beforeFrame.client.w, beforeFrame.client.h) : null;
      let sum = waitRect ? beforeFrame.stripSum : null;
      // strip-only polls are cheap: they poll every stripPollMs (default 30 ms); full-frame polls keep pollMs (the timeout is unchanged)
      const pollMs = stripRegion ? Math.min(this.opt.pollMs, this.opt.stripPollMs) : this.opt.pollMs; tr.pollMs = pollMs;
      while (mono() - t0 < this.opt.postActionTimeoutMs) {
        if (this.lc.terminal) return lostAfterInput();
        if (this.stopped) { if (!this.opt.confirmAfterStop) return done({ confirmed: false, status: 'cancelled', reason: 'stopped' }); if (!tr.stoppedDuring) { tr.stoppedDuring = true; tr.stoppedAtMs = Math.round(mono() - t0); } }
        const waiting = !!(waitRect && this.capture.raw), left = this.opt.postActionTimeoutMs - (mono() - t0); let g = null, g2 = null;
        tr.transport = tr.transport || (waiting ? 'raw-wait' : stripRegion ? 'strip-poll' : 'frame-poll');
        if (waiting) g = await this.capture.grab({ waitChange: { x: waitRect.x, y: waitRect.y, width: waitRect.width, height: waitRect.height, checksum: sum >>> 0, maxWaitMs: Math.max(0, Math.min(this.opt.confirmWaitMs, Math.floor(left) - 20)), pollMs: Math.max(10, this.opt.stripPollMs) } });
        else { await sleep(pollMs); g = await this.capture.grab(stripRegion ? { region: stripRegion } : {}); }
        try {
          tr.polls++; if (tr.firstPollMs === null) tr.firstPollMs = Math.round(mono() - t0);
          if (g.waited) { tr.hostWaits++; tr.hostPolls += g.waited.polls || 0; if (g.waited.changed) tr.hostWaitsChanged++; if (Number.isFinite(g.waited.checksum)) sum = g.waited.checksum; }
          if (!g.ok) { tr.failedCaptures++; tr.failureCodes[g.code] = (tr.failureCodes[g.code] || 0) + 1; const f = await this._checkLoss(g); if (f && f.kind === 'lost') return lostAfterInput(g.code); if (waiting) await sleep(pollMs); continue; }
          if (g.waited && !g.waited.changed) continue;   // the host waited the whole time and the strip did not change
          if (g.crop) {
            tr.stripPolls++; const sc = STRIP.readCrop(g.image, g.crop, { width: g.bounds.width, height: g.bounds.height });
            if (sc.ok && tr.revisionsSeen[tr.revisionsSeen.length - 1] !== sc.revision && tr.revisionsSeen.length < 20) tr.revisionsSeen.push(sc.revision); if (sc.ok) this._noteRevision(sc.revision, g.timing ? g.timing.requestedAt : g.at);
            if (!sc.ok || sc.revision === startRev) continue;
            g2 = await this.capture.grab(); if (!g2.ok) { tr.failedCaptures++; tr.failureCodes[g2.code] = (tr.failureCodes[g2.code] || 0) + 1; const f = await this._checkLoss(g2); if (f && f.kind === 'lost') return lostAfterInput(g2.code); continue; }
          }
          const fr = g2 || g;
          tr.lastFrameId = fr.frameId; this._confirmImage = FP.swap(this._confirmImage, fr.image);
          let st = null;
          if (this.strip) { st = STRIP.read(fr.image); if (st.ok && tr.revisionsSeen[tr.revisionsSeen.length - 1] !== st.revision && tr.revisionsSeen.length < 20) tr.revisionsSeen.push(st.revision); if (st.ok) this._noteRevision(st.revision, fr.timing ? fr.timing.requestedAt : fr.at); if (!st.ok || st.revision === beforeFrame.strip.revision) continue; }
          // 0.37.0 M6.3: a frame whose top and bottom disagree is not read at all; the journal of a consistent one decides first
          let fs = null; if (this.strip && this.opt.frameStamp !== false) { fs = FSTAMP.read(fr.image); if (fs.ok && st && st.ok && fs.revision !== st.revision) { tr.tornFrames++; this.m.tornFrames++; continue; } }
          tr.newFrames++; const v = await this._readImage(fr);
          if (v.state) tr.finalReading = { hand: v.state.hand, actor: v.state.actor, status: v.state.status, actions: v.state.actions.length, frameId: fr.frameId };
          if (j0 && fs && fs.ok) { const r = byJournal(fs, v, fr.frameId); if (r) return r; if (!v.state) tr.unreadableNewFrames++; continue; }
          if (!v.state) { tr.unreadableNewFrames++; continue; }
          const c = XA.confirmAction(sent, before, v.state); this.m.confirmMs.push(mono() - t0);
          if (c.status === 'confirmed') return done({ confirmed: true, status: 'confirmed', observed: c.observed, confirmedBy: 'state' });
          return done({ confirmed: false, status: c.status, reason: c.reason, clean: c.status === 'rejected' });
        } finally { if (g && g.image) FP.unref(g.image); if (g2 && g2.image) FP.unref(g2.image); }
      }
      if (this.lc.terminal) return lostAfterInput();
      // the frame never changed: the simulator ignored the input (rejected) - but say so only if a fresh reading shows the same actor
      const v = await this.look();
      if (v.state) {
        tr.finalReading = { hand: v.state.hand, actor: v.state.actor, status: v.state.status, actions: v.state.actions.length, frameId: v.frame && v.frame.frameId, revision: v.frame && v.frame.strip ? v.frame.strip.revision : null, freshLook: true };
        // 0.37.0 M6.3: the fresh reading's journal first (a press applied late, or refused, is known from it)
        if (j0 && v.frame && v.frame.journal) { const r = byJournal({ journal: v.frame.journal }, v, v.frame.frameId); if (r) return r; }
        const c = XA.confirmAction(sent, before, v.state);
        if (c.status === 'confirmed' && !(j0 && v.frame && v.frame.journal)) return done({ confirmed: true, status: 'confirmed', observed: c.observed, confirmedBy: 'state' });
        if (c.status === 'rejected') return done({ confirmed: false, status: 'rejected', clean: true, reason: 'no change within ' + this.opt.postActionTimeoutMs + ' ms; same actor still to act' });
        // the screen shows such an action but the journal shows no window action: it was not this press (the press may still arrive)
        if (c.status === 'confirmed') return done({ confirmed: false, status: 'ambiguous', uncertain: true, reason: 'the screen shows the action but the journal shows no window action since the reading: it was not this press; review the table' });
      } else tr.finalReading = { freshLook: true, refused: v.reject || null, code: v.code || null };
      if (this.lc.terminal) return lostAfterInput();
      return done({ confirmed: false, status: 'timed-out', reason: 'no reliable reading within ' + this.opt.postActionTimeoutMs + ' ms' });
    }
    async _readImage(g) {
      const client = { x: g.bounds.x, y: g.bounds.y, w: g.bounds.width, h: g.bounds.height };
      // 0.36.2 M3: a reading refused while confirming an action is recorded like any other refused reading (it was silent, so a
      // confirmation that timed out could not be explained afterwards); repeats are coalesced by the diagnostics recorder
      let view = this.profile.layout.heroSeat || 0, rev, playingBit; if (this.strip) { const st = STRIP.read(g.image); if (!st.ok) { this.m.rejectedFrames++; this._diag('recognition', { ok: false, reasons: ['status strip: ' + st.reason], during: 'confirmation' }); return {}; } view = st.viewSeat; rev = st.revision; playingBit = st.playing; }
      const r = this.reader.observe(g.image, { heroSeat: view, capturedAt: Date.now() }); if (!r.ok) { this.m.rejectedFrames++; this._bt('confirm', g, null, null, r.reasons[0]); this._diag('recognition', { ok: false, reasons: r.reasons.slice(0, 3), during: 'confirmation' }); return {}; }
      if (rev !== undefined) { r.observation.simRevision = rev; r.observation.simPlaying = playingBit; } const x = this.engine.ingest(r.observation); this._bt('confirm', g, r.observation, x, null); if (!x.accepted) { this.m.rejectedFrames++; this._diag('state', { ok: false, issues: x.issues.slice(0, 3), during: 'confirmation' }); return {}; }
      this.state = x.state; this.lastFrame = { client, at: g.at, frameId: g.frameId, strip: this.strip ? STRIP.read(g.image) : null }; return { state: x.state };
    }
    async _decision(st) {
      let d = null; if (this.decide) { try { let timer; try { d = await Promise.race([Promise.resolve().then(() => this.decide(st)), new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Decision deadline exceeded')), Math.min(2000, this.opt.decisionWindowMs)); })]); } finally { clearTimeout(timer); } } catch (e) { d = {status: 'unavailable', reason: e.message}; } }
      if (d && d.status === 'ok' && d.source === 'eightmax-study') { this.m.solver++; return d; }
      this.lastDecisionReason = d && d.reason || 'No compatible decision';
      // 0.36.2 M2: "strategy unavailable" is its own diagnostic family - never a capture failure (coalesced when it repeats)
      this.m.unavailable++; this.m.strategyUnavailable++; this._diag('decision', { ok: false, category: 'strategy-unavailable', reason: this.lastDecisionReason, scriptedAllowed: this.allowScripted });
      if (!this.allowScripted) return null;
      if (d && d.status === 'ok' && d.source === 'scripted-fallback') { this.m.scripted++; return d; }
      this.m.scripted++; return FH.scriptedDecision(st, this.rng);
    }
    /** One cycle: read; if this table must act, decide, execute through the scheduler, confirm. 0.36.2 M3: every result is classified. */
    async step() {
      if (this.completed) return { kind: 'complete', reason: GAMEPLAY['tournament-complete'][1], hand: this.completed.hand, winner: this.completed.winner };
      const ctx = {}; let r;
      try { r = await this._step(ctx); } catch (e) { this._condition('paused', 'pipeline error: ' + e.message); throw e; }
      this._classify(r, ctx.v); return r;
    }
    async _step(ctx) {
      if (this.lc.terminal) return { kind: 'lost', reason: this.lost ? this.lost.reason : 'target lost' };
      if (this.stopped) return { kind: 'stopped' }; if (this.paused) return { kind: 'paused', reason: this.paused };
      if (this.lc.is(LS.SAFETY_PAUSED, LS.STOPPED)) return { kind: 'paused', reason: this.lc.state + ': ' + (this.lc.cause.reason || '') };
      if (this.lc.is(LS.TEMPORARILY_UNAVAILABLE) && mono() < this.nextAttemptAt) return { kind: 'backoff', waitMs: this.nextAttemptAt - mono() };
      // healthy tables also confirm their identity periodically (a reused handle never inherits the registration)
      if (this.lc.is(LS.ACTIVE) && mono() - this.lastIdentityCheck >= this.opt.identityCheckMs) {
        this.lastIdentityCheck = mono(); const gen = this.lc.generation, p = await this._probe();
        if (this.lc.generation === gen) { if (p.exists === false) return this.targetLost({ kind: 'window-closed', code: 'target-lost', reason: 'The window no longer exists.', source: 'identity-check' }); if (p.exists === true && !p.matches) return this.targetLost({ kind: 'identity-changed', code: 'identity-changed', reason: 'The window no longer matches the registered simulator: ' + p.problems.join('; '), source: 'identity-check' }); }
      }
      const v = await this.look(); ctx.v = v;
      if (!v.state) {
        const l = v.lifecycle; if (l) return { kind: l.kind === 'lost' ? 'lost' : l.kind === 'paused' ? 'paused' : 'unavailable', reason: l.reason || v.reject, waitMs: l.waitMs };
        // 0.36.2 M3: an untracked hand whose final screen shows one player holding every chip is the end of the tournament
        const ts = v.issues ? this.engine.trackingStatus() : null; if (ts && ts.status === 'tournament-complete') return this._finishTournament(this.engine.tournamentStatus().complete);
        return { kind: 'no-reading', reason: v.reject, issues: v.issues, code: v.code };
      }
      const elim = this._noteTracker();
      if (!this.lc.eligible) return { kind: 'recovering', reason: 'verifying the window before input (' + this.lc.state + ')' };
      const token = this.lc.token();
      const st = v.state, end = this.engine.tour.complete;
      if (end && st.status === 'complete') return this._finishTournament(end);
      // 0.36.2 M3: after an untracked hand, an interruption or a restored checkpoint the tracker needs consecutive fresh readings first
      if (this.engine.paused) { this.m.verifyingSteps++; return { kind: 'verifying', reason: this.engine.pauseReason || 'waiting for consistent fresh readings' }; }
      if (elim) this._condition('elimination', elim.detail);   // shown until the next hand is played (see _classify)
      if (st.status !== 'playing' || !(st.actor >= 0)) return { kind: 'waiting', between: st.status === 'complete', reason: st.status === 'complete' ? 'hand ' + st.hand + ' is over' : undefined };
      // Act only when the SCREEN offers this seat an action: the viewer must be the player to act and enabled controls must be visible.
      if (v.viewSeat !== st.actor) return { kind: 'waiting', reason: 'another player is to act' };
      const c = v.observation && v.observation.controls; if (!c || !(c.fold || c.check || c.call || c.raise)) return { kind: 'waiting', reason: 'no action controls on screen' };
      // 0.37.0 M6.3: no input while the journal shows a window action this table did not send (a duplicate or a press by someone else).
      // A refused one changed nothing at the table: it is counted and recorded, and play goes on.
      const jn = v.frame && v.frame.journal, je = this._journalExpect;
      if (jn && je) {
        if (jn.refused !== je.refused) { this.m.unaccountedRefusals = (this.m.unaccountedRefusals || 0) + 1; this._diag('ack', { kind: 'unaccounted-refusal', journal: { ...jn }, expected: { ...je } }); je.refused = jn.refused; }
        if (jn.count !== je.count) { this.m.unaccountedInputs++; this._journalExpect = null; this._diag('ack', { kind: 'unaccounted-input', journal: { ...jn }, expected: { ...je } }); return this.safetyPause('unaccounted-input', 'the table accepted ' + ((jn.count - je.count + 256) % 256) + ' window action(s) this Workbench did not send (journal ' + je.count + ' -> ' + jn.count + '); no input is sent - review the table, then press Resume', { code: 'unaccounted-input' }); }
      }
      const decision = await this._decision(st); const tl = v.timeline || null; if (tl) tl.mark('decision-ready');
      if (this.lc.terminal) return { kind: 'lost', reason: this.lost && this.lost.reason };
      if (this.stopped || this.paused) return {kind: 'paused', reason: this.paused || 'stopped'}; if (!decision) { this.pause('no EightMax decision: ' + this.lastDecisionReason); return { kind: 'unavailable', category: 'strategy-unavailable' }; }
      if (!this.lc.valid(token)) { this.m.staleDiscarded++; return { kind: 'stale', reason: 'the window lifecycle changed while deciding; decision discarded' }; }
      this.m.decisions++; const anchorAt = this._deadlineAnchor(v.frame), deadline = anchorAt + this.opt.decisionWindowMs, before = st, frame = v.frame;
      // 0.36.2 M4.0 (measurement): how long before the decision reading the table had changed at most (every decision, either anchor),
      // and by how much the 'change' anchor moved the deadline earlier
      const age = Number.isFinite(v.frame.changedAfterAt) ? v.frame.at - v.frame.changedAfterAt : null; if (age !== null && age >= 0) { this.m.changeAgeMs.push(age); if (this.m.changeAgeMs.length > 5000) this.m.changeAgeMs.shift(); }
      if (anchorAt < v.frame.at) { this.m.deadlineAnchorSlackMs.push(v.frame.at - anchorAt); if (this.m.deadlineAnchorSlackMs.length > 5000) this.m.deadlineAnchorSlackMs.shift(); }
      this._diag('decision', { source: decision.source, recommended: decision.recommended, label: decision.label, frameId: frame.frameId });
      const sentRef = {}; this.m.attempted++;
      // Extend the adapter submission with the deadline and the in-lease revalidation (the executor passes `act` through).
      // 0.37.0 M6.2 (round 8): the finally block puts back exactly the function it replaced. It used to put back a bound copy of it, so
      // every action left one more bound layer that every later submission went through (1 per action in a heap snapshot: unbounded).
      const hadOwnSubmit = Object.prototype.hasOwnProperty.call(this.adapter, 'submit'), prevSubmit = this.adapter.submit, origSubmit = prevSubmit.bind(this.adapter);
      this.adapter.submit = (act) => { sentRef.act = act; act.deadline = deadline; act.registrationId = this.registrationId; act.revalidate = () => this._revalidate(st, frame, token); act.guard = () => this._inputGuard(token); act.timeline = tl; return origSubmit(act); };
      const tStart = mono(); let x; this._activeToken = token; this._decisionImage = FP.swap(this._decisionImage, this._lastImage);
      try {
        x = await this.executor.execute(decision, { allowScripted: decision.source === 'scripted-fallback', verify: async ({ action }) => { const sent = { seat: st.actor, type: action.type === 'raise' ? 'raise' : action.type, amount: action.amount }; const c = await this._confirm(sent, before, frame, deadline, tl); this._diag('ack', { status: c.status, reason: c.reason }); this._lastConfirm = c; return c; } });
      } finally { if (hadOwnSubmit) this.adapter.submit = prevSubmit; else delete this.adapter.submit; this._activeToken = null; }
      // a driver refusal that names the window gone / changed is a loss signal, confirmed like any other
      if (x && (x.code === 'window-gone' || x.code === 'identity-changed' || /window-gone|identity-changed/.test(x.reason || '')) && !this.lc.terminal) { const p = await this._probe(); if (p.exists === false) this.targetLost({ kind: 'window-closed', code: 'target-lost', reason: 'The window was closed while an action was prepared.', source: 'driver' }); else if (p.exists === true && !p.matches) this.targetLost({ kind: 'identity-changed', code: 'identity-changed', reason: 'The window no longer matches the registered simulator: ' + p.problems.join('; '), source: 'driver' }); }
      const ms = mono() - tStart; const entry = { t: Date.now(), hand: st.hand, street: st.street, seat: st.actor, status: x.status, action: x.action || null, intended: decision.executable && decision.executable[decision.recommendedSlot], reason: x.reason || null, source: decision.source, decisionLabel: decision.label || null, fallbackReason: decision.fallbackReason || null, input: x.input || null, ms, lifecycle: this.lc.state, generation: token.generation };
      // An action that may have reached the window before it was lost / cancelled is UNCERTAIN: never re-sent, reviewed by the operator.
      const mayHaveHappened = x.status === 'unconfirmed' || (x.status === 'rejected' && x.inputMayHaveHappened);
      // 0.36.2 M3.2: delivered by the driver, but the screen never changed and a fresh reading still shows the same decision point
      const noChange = x.status === 'rejected' && !x.inputMayHaveHappened && x.inputSent === true && !!(x.verification && x.verification.clean === true);
      if (x.status !== 'confirmed' && mayHaveHappened && (this.lc.terminal || this.stopped || (this._lastConfirm && (this._lastConfirm.uncertain || this._lastConfirm.status === 'cancelled')) || /cancel|emergency|manual/.test(x.code || x.reason || ''))) { entry.status = 'uncertain'; entry.reviewRequired = true; entry.reason = (x.reason || (this._lastConfirm && this._lastConfirm.reason) || 'input may have been delivered') + ' - review the simulator; the action is not repeated'; this.m.uncertain++; }
      // 0.36.2 M3.2: ONE input status per attempt (confirmed / rejected before input / rejected without a state change / uncertain / timed out / cancelled)
      const lc0 = this._lastConfirm || {};
      entry.inputClass = x.status === 'confirmed' ? 'confirmed' : entry.status === 'uncertain' ? 'uncertain' : noChange ? 'rejected-no-change'
        : x.status === 'unconfirmed' ? (lc0.status === 'timed-out' ? 'timed-out' : lc0.status === 'cancelled' ? 'cancelled-after-input' : lc0.status === 'ambiguous' ? 'ambiguous' : lc0.status === 'duplicate' ? 'duplicate-input' : lc0.status === 'mismatch' ? 'applied-differently' : 'unconfirmed')
        : x.status === 'rejected' ? (x.noInputSent === true ? 'rejected-before-input' : mayHaveHappened ? 'uncertain' : 'rejected') : x.status === 'aborted' ? 'cancelled-before-input' : 'blocked-before-input';
      entry.inputSent = x.inputSent === true || mayHaveHappened || noChange;
      // 0.37.0 M6: ONE outcome class per attempt (acceptance criteria B), reported separately and never folded into each other:
      //   confirmed | rejected (sent, the screen shows it was not applied) | planned-interruption (a stop, an operator emergency stop or a
      //   manual takeover overlapped it) | safety-refusal (refused before anything was pressed) | invalid-target (the window was lost,
      //   changed, minimised or hidden, or its registration expired) | unconfirmed (anything else: investigated, evidence kept)
      const why = (x.code || '') + ' ' + (x.reason || '') + ' ' + ((lc0 && lc0.reason) || '');
      const targetWhy = /target-lost|target-not-registered|window-gone|window-closed|identity-changed|window-minimized|window-hidden|authorization-expired|lease-invalid|lifecycle-blocked|not-bundled-simulator|window was lost/;
      entry.outcome = x.status === 'confirmed' ? 'confirmed' : noChange ? 'rejected'
        : !entry.inputSent ? (targetWhy.test(why) ? 'invalid-target' : this.stopped ? 'planned-interruption' : 'safety-refusal')
        : (this.lc.terminal || targetWhy.test(why) || (lc0 && lc0.trace && Object.keys(lc0.trace.failureCodes || {}).some((k) => /minimi|target-lost|identity-changed|hidden/.test(k)))) ? 'invalid-target'   // the window was minimised / lost while the confirmation read it
        : ((lc0.trace && lc0.trace.stoppedDuring) || lc0.status === 'cancelled' || /emergency-stop|emergency stop|manual-override|manual-mode/.test(why)) ? 'planned-interruption' : 'unconfirmed';
      this.m.outcomes[entry.outcome] = (this.m.outcomes[entry.outcome] || 0) + 1;
      // 0.37.0 M6.3: how the action was confirmed (state, state+journal, journal) and whether its hand had ended by then; the table's
      // action history keeps every confirmed action with the hand it was taken in, across hand transitions
      if (lc0.journal) entry.journal = { count: lc0.journal.count, refused: lc0.journal.refused };
      if (x.status === 'confirmed') { const by = lc0.confirmedBy || 'state'; entry.confirmedBy = by; this.m.confirmedBy[by] = (this.m.confirmedBy[by] || 0) + 1; if (lc0.handEnded) entry.handEndedBeforeConfirmation = true;
        const a = x.action || {}; this.history.push({ hand: st.hand, street: st.street, seat: st.actor, type: a.type || null, amount: a.amount === undefined ? null : a.amount, confirmedBy: by, handEnded: !!lc0.handEnded, journalCount: lc0.journal ? lc0.journal.count : null, t: entry.t }); if (this.history.length > 400) this.history.shift(); this.historyTotal = (this.historyTotal || 0) + 1; }
      if (lc0 && lc0.trace && lc0.trace.stoppedDuring) { entry.stopOverlapped = { atMs: lc0.trace.stoppedAtMs }; this.m.stopOverlappedConfirmations = (this.m.stopOverlappedConfirmations || 0) + 1; }   // 0.37.0 M6: recorded, whatever the class
      if (noChange) { entry.reviewRequired = true; entry.reason = (x.reason || 'no change after the input') + ' - the simulator did not apply the action; it is not repeated'; this.m.inputRejectedNoChange++; }
      if (x.status === 'confirmed') { this.m.confirmed++; this.m.e2e.push(mono() - frame.at); if (x.input) { if (x.input.actualMs) this.m.cursor.push(x.input.actualMs); } this.m.input.push(ms); }
      else if (x.status === 'rejected') { if (/scheduler: Cannot finish by the deadline/.test(x.reason || '')) this.m.deadline++; if (/focus/.test(x.reason || '')) this.m.focusErrors++; if (/driver-exited|internal-error|timeout/.test(x.reason || '')) this.m.driverErrors++; if (/target-lost|lease-invalid|lifecycle-blocked/.test((x.code || '') + ' ' + (x.reason || ''))) this.m.cancelled++; this.m.rejected++; }
      else if (x.status === 'unconfirmed') { const c = this._lastConfirm || {}; if (c.status === 'timed-out') this.m.timedOut++; else if (c.status === 'cancelled' || c.status === 'uncertain') this.m.cancelled++; else this.m.ambiguous++; }
      else if (x.status === 'aborted') this.m.cancelled++; else this.m.blocked++;
      if (x.schedule && Number.isFinite(x.schedule.waitedMs)) { this.m.scheduleWait.push(x.schedule.waitedMs); if (this.m.scheduleWait.length > 3000) this.m.scheduleWait.shift(); }
      const confirmation = this._lastConfirm; this._lastConfirm = null;
      // 0.36.2 M4.0: the action's timeline is complete (measurement only; it does not influence what happens next)
      if (tl) { tl.mark('action-released'); tl.set('inputClass', entry.inputClass); const tr = this.timelines.add(tl, entry.inputClass); if (tr) entry.timeline = tr.d; }
      this._appendLog(entry);
      // 0.36.2 M3.2: every input that was (or may have been) sent and was not confirmed leaves a complete evidence record
      if (entry.inputSent && x.status !== 'confirmed') { const urec = await this._recordUnconfirmed({ entry, x, decision, st, frame, confirmation, tStart, beforeImage: this._decisionImage }); this._armLate(entry, urec, x, st, frame, confirmation); }
      if (this.lc.terminal) return { kind: 'lost', entry, reason: this.lost && this.lost.reason };
      if (x.status !== 'confirmed' && this.executor.pausedTables.has(this.id) && !this.paused) this.paused = this.executor.pausedTables.get(this.id);
      if (/manual-override|manual-mode/.test((x.code || '') + ' ' + (x.reason || ''))) this.safetyPause('manual-override', 'manual mouse/keyboard input took over: ' + (x.reason || ''));
      else if (/emergency-stop/.test((x.code || '') + ' ' + (x.reason || ''))) this.safetyPause('emergency-stop', 'emergency stop: ' + (x.reason || ''));
      else if (entry.status === 'uncertain' || mayHaveHappened) this.safetyPause('unconfirmed-input', 'action not confirmed: ' + (entry.reason || x.reason || 'unknown') + '; manual review required');
      // 0.36.2 M3.2: a delivered action the simulator did not apply is a safety pause too (operator review; the window stays monitored);
      // until Milestone 3.1 it left only a gameplay pause behind an ACTIVE lifecycle - the state in which the closed window went unnoticed
      else if (noChange) this.safetyPause('input-rejected', 'action not applied: the ' + ((x.input && x.input.region) || (entry.intended && entry.intended.type) || 'action') + ' input was delivered but the simulator showed no change (' + (x.reason || 'no change') + '); it is not repeated - review the table, then press Resume', { code: 'no-state-change' });
      // Clean refusals (nothing sent) may be retried from a fresh reading, but not forever.
      this.refusalsInRow = x.status === 'confirmed' ? 0 : (this.refusalsInRow || 0) + 1;
      if (!this.paused && this.refusalsInRow >= this.opt.maxRefusalsInRow) this.pause(this.refusalsInRow + ' actions in a row could not be executed (last: ' + (x.reason || x.status) + ')');
      return { kind: 'acted', entry };
    }
    async run(untilMs, onStep) {
      this.startMonitoring();   // 0.36.2 M3.2: window health is verified for the whole registration, also after run() ends on a pause
      try {
        while (!this.stopped && !this.lc.terminal && mono() < untilMs) {
          let r; try { r = await this.step(); } catch (e) { this.m.errors++; this._diag('system', { ok: false, error: e.message }); this.safetyPause('pipeline-error', 'pipeline error: ' + e.message); r = { kind: 'error', reason: e.message }; }
          if (onStep) onStep(r);
          if (r.kind === 'lost') break;                                           // terminal: no further capture, no input
          if (r.kind === 'complete') break;                                       // 0.36.2 M3: tournament finished - a normal end
          if (r.kind === 'paused' || r.kind === 'stopped') { if (this.opt.stopOnPause !== false) break; await sleep(250); }   // local state only, no host requests
          else if (r.kind === 'backoff' || r.kind === 'unavailable') await sleep(Math.max(10, Math.min(this.opt.retryMaxMs, r.waitMs || (this.nextAttemptAt - mono()) || this.opt.idlePollMs, untilMs - mono())));
          else if (r.kind !== 'acted') await sleep(this.opt.idlePollMs);
        }
      } finally { if (this.rec && this.rec.flush) this.rec.flush(this.id); }
    }
    /** 0.37.0 M6.3: appends an action to the table log. Beyond the bound (logKeep) the oldest entry is let go: counted (logDropped) and
     *  handed to the observer (onLogDrop), if one is set; an observer that fails changes nothing. As before, all but the newest
     *  LOG_DETAIL_LIVE entries keep the driver reply and the timeline as JSON text (Milestone 6.2 round 8). */
    _appendLog(entry) {
      this.log.push(entry);
      if (this.log.length > this.logKeep) { const old = this.log.shift(); this.logDropped++; if (this.onLogDrop) { try { this.onLogDrop(old, this); } catch (e) { /* tool hook */ } } }
      if (this.log.length > LOG_DETAIL_LIVE) packLogDetail(this.log[this.log.length - 1 - LOG_DETAIL_LIVE]);   // round 8: older entries as JSON text
    }
    /** Operator stop (keeps TARGET_LOST / SAFETY_PAUSED, which say more). */
    stop(reason) { this.stopped = true; this._activeToken = null; if (!this.lc.terminal && !this.lc.is(LS.SAFETY_PAUSED, LS.STOPPED)) this.lc.transition(LS.STOPPED, { kind: 'stopped', reason: reason || 'operator stopped automation', operator: true }); }
    /** Detach from the shared lifecycle (a new run builds new SimulatorTable objects for the same registration). */
    // 0.37.0 M6.2 (one-table memory slope): a disposed table lets go of its captured frames - the latest reading's, the confirmation's and
    // the decision's (3 x width x height x 4 bytes; 1.5 MB each at 800 px). Until Milestone 6.1 they stayed with the table object, and a
    // test run that kept its retired tables kept every generation's frames. The evidence of an unconfirmed input keeps its own copy of
    // the references (record.images, the latest four records), so no evidence is lost.
    dispose() { this._disposed = true; if (this.btrace && typeof this.btrace.release === 'function') this.btrace.release(); if (this.health) this.health.stop('disposed'); if (this._offLc) { this._offLc(); this._offLc = null; } FP.unref(this._lastImage); FP.unref(this._confirmImage); FP.unref(this._decisionImage); this._lastImage = null; this._confirmImage = null; this._decisionImage = null; }
    report() {
      const st = SCH.stats; return { table: this.id, hwnd: this.win.hwnd, paused: this.paused, counts: { frames: this.m.frames, rejectedFrames: this.m.rejectedFrames, decisions: this.m.decisions, solverDecisions: this.m.solver, scriptedDecisions: this.m.scripted, unavailable: this.m.unavailable, attempted: this.m.attempted, confirmed: this.m.confirmed, rejected: this.m.rejected, ambiguous: this.m.ambiguous, timedOut: this.m.timedOut, cancelled: this.m.cancelled, blocked: this.m.blocked, deadlineMisses: this.m.deadline, focusErrors: this.m.focusErrors, driverErrors: this.m.driverErrors, errors: this.m.errors, uncertain: this.m.uncertain },
        latencyMs: { endToEnd: st(this.m.e2e), cursorTravel: st(this.m.cursor), inputOperation: st(this.m.input), confirmation: st(this.m.confirmMs) }, executor: this.executor.counts, capture: { frames: this.capture.frames, failures: this.capture.failures, refusedLocallyAfterLoss: this.capture.refusedLocally || 0, failuresByCode: { ...this.m.captureFailuresByCode } },
        // 0.36.2 M2 (additive): lifecycle, loss, cancellation and the separated failure families
        registrationId: this.registrationId, lifecycle: this.lc.snapshot(), lost: this.lost, cancellation: this.cancellation,
        failureFamilies: { inputDriverErrors: this.m.driverErrors, captureFailures: this.capture.failures, recognitionFailures: Math.max(0, this.m.rejectedFrames - this.capture.failures), strategyUnavailable: this.m.strategyUnavailable, inputCancellations: this.m.cancelled, emergencyStops: this.m.emergencyStops, manualOverrides: this.m.manualOverrides, targetLost: this.lc.terminal ? 1 : 0, lossSignals: this.m.lossSignals, transientCaptureFailures: this.m.transientFailures },
        recovery: { recoveries: this.m.recoveries, backoffWaits: this.m.backoffWaits, identityProbes: this.m.probes, staleStatesDiscarded: this.m.staleDiscarded, cancelledByLoss: this.m.cancelledByLoss, uncertainActions: this.m.uncertain },
        // 0.36.2 M3 (additive): gameplay condition, hand tracking and tournament seating
        tournamentRules: this.tournamentRules, gameplay: this.gameplayStatus(), handRecoveries: this.m.handRecoveries, verifyingSteps: this.m.verifyingSteps, eliminationsSeen: this.m.eliminationsSeen, completed: this.completed,
        // 0.36.2 M3.2 (additive): window-health monitor, input status per attempt, evidence of every unconfirmed input, scheduling delay
        health: this.health ? this.health.snapshot() : null, inputStatus: this.log.reduce((a, e) => { const k = e.inputClass || e.status; a[k] = (a[k] || 0) + 1; return a; }, {}), inputRejectedNoChange: this.m.inputRejectedNoChange,
        unconfirmedInputs: this.unconfirmed.map((r) => JSON.parse(JSON.stringify(r))), scheduleWaitMs: st(this.m.scheduleWait), schedulerRegistration: this.schedRegistration,
        // 0.36.2 M4.0 (additive): pipeline profile, strip-only captures, driver-client counters, recognition templates
        pipeline: this.pipelineName, stripCaptures: this.capture.crops || 0, driverPipeline: this.driver.stats ? { ...this.driver.stats } : null, recognitionWidths: this.reader.calibratedWidths || null,
        // changeAgeMs: how long before each decision reading the table had changed (at most); deadlineAnchorSlackMs: how much earlier the
        // 'change' anchor started the deadline (only with deadlineAnchor 'change')
        deadlineAnchor: this.opt.deadlineAnchor === 'change' ? 'change' : 'frame', deadlineAnchorSlackMs: st(this.m.deadlineAnchorSlackMs), changeAgeMs: st(this.m.changeAgeMs),
        // 0.37.0 M6.3 (additive): capture transport (raw frames, PNG fallback, host waits), frame stamp checks, how actions were confirmed,
        // journal findings, and the action history (every confirmed action with its hand, also when the hand ended before the confirmation)
        transport: { raw: this.capture.raw === true, rawFrames: this.capture.rawFrames || 0, rawFallback: this.capture.rawFallback || null, hostWaits: this.capture.waits ? { ...this.capture.waits } : null },
        frameStamp: { seen: !!this.stampSeen, tornFrames: this.m.tornFrames, damaged: this.m.stampDamaged, missing: this.m.stampMissing },
        confirmation: { by: { ...this.m.confirmedBy }, afterHandEnd: this.m.confirmedAfterHandEnd, journalRefused: this.m.journalRefused, journalMismatches: this.m.journalMismatches, journalDuplicates: this.m.journalDuplicates, journalUnclear: this.m.journalUnclear, unaccountedInputs: this.m.unaccountedInputs, unaccountedRefusals: this.m.unaccountedRefusals || 0, stateJournalDisagreements: this.m.stateJournalDisagreements, lateEvidence: { ...this.m.lateEvidence } },
        actionHistory: { total: this.historyTotal, kept: this.history.length, last: this.history.slice(-20).map((h) => ({ ...h })) },
        actionLog: { kept: this.log.length, dropped: this.logDropped, bound: this.logKeep } };
    }
  }

  /** Authorisation records: the QA one (executor) and the simulator one (driver: executable name + SHA-256). Max 8 hours. */
  function authorizations({ environment, approvedBy, exeFileName, exeSha256, hours = 2 }) {
    const expires = Date.now() + Math.min(8, hours) * 3600e3 - 60e3;
    return {
      qa: { format: 'eightmax-qa-authorization', version: 1, environment, approvedBy, testEnvironmentOnly: true, noRealMoney: true, operatorOwnsTestClient: true, expiresAt: expires, endpoint: 'http://127.0.0.1:48713/api/input/command' },
      simulator: { format: 'eightmax-simulator-authorization', version: 1, operatorOwnsSimulator: true, testEnvironmentOnly: true, noRealMoney: true, expiresAtUnixMs: expires, executable: { fileName: exeFileName, sha256: exeSha256 } },
    };
  }
  /**
   * 0.36.2 M4.0 VERIFY TABLE RECOGNITION (recognition-check.js): ONE fresh capture of a registered window through the same host capture
   * path the automation uses, read with the reader (and exact-width templates) the table would use and the same status-strip check. Sends
   * no input. o: { api, window: {hwnd, pid, title}, profile, table, decode, method, monitor, heroSeat }.
   */
  async function verifyRecognition(o) {
    const win = o.window || {}, cap = new HostWindowCapture(o.api, win, { decode: o.decode, method: o.method });
    let op; try { op = await cap.open(); } catch (e) { op = { ok: false, code: e.code || 'capture-failed', reason: e.message }; }
    if (!op || op.ok !== true) return RC.captureFailed({ table: o.table, hwnd: win.hwnd, title: win.title, code: op && op.code, reason: op && (op.reason || op.error) });
    const g = await cap.grab(); if (!g.ok) return RC.captureFailed({ table: o.table, hwnd: win.hwnd, title: win.title, code: g.code, reason: g.reason });
    const width = g.bounds && Number.isInteger(g.bounds.width) ? g.bounds.width : undefined, reader = tableReader(o.table, o.seats || 8, width);
    let rep; try { rep = RC.verify({ frame: { image: g.image, bounds: g.bounds, dpiScale: g.dpiScale, frameId: g.frameId, method: g.method }, reader, profile: o.profile, table: o.table, hwnd: win.hwnd, title: g.title || win.title, monitor: o.monitor, heroSeat: o.heroSeat }); } finally { FP.unref(g.image); }
    rep.capture = { method: g.method || null, captureMs: Math.round(g.captureMs), hostMs: g.timing ? g.timing.hostMs : null }; return rep;
  }

  /** 0.37.0 M6.2 (measurement only): what the calibrated-reader cache holds - one entry per seat count plus one per extra exact width. */
  const readerCacheStats = () => ({ entries: readerCache.size, keys: [...readerCache.keys()].map(String) });
  return { HostApi, hostSession, HostWindowCapture, tableReader, readerCacheStats, SimulatorTable, authorizations, verifyRecognition, DEFAULTS, GAMEPLAY, Lifecycle: LC, PackedJson, packLogDetail, LOG_DETAIL_LIVE, LOG_KEEP };
});
