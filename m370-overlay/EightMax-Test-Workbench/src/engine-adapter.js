/* EightMax Test Workbench 0.37.0 Milestone 1: the boundary for version-independent solver adapters.
 *
 * The Workbench talks about games in its own terms (game-format.js, game-state.js). A solver engine is reached only through an ADAPTER
 * that declares, for one exact engine version and build, what it can do (a capability profile) and translates the Workbench's terms into
 * the engine's. This module defines that boundary and its checks:
 *   - engine version detection and build identity verification from OFFLINE identity records (an `mwcli --build-id` line, a host
 *     `/api/info` document, a release BUILD-INFO.json) - this module never starts a process, opens a port or reads the solver's files;
 *   - capability discovery from the adapter's profile;
 *   - game-format and study-format compatibility checks with plain reasons;
 *   - a registry of version-specific adapters with clear rejection of an unknown version or build.
 *
 * MILESTONE 1 SAFETY RULES (tested):
 *   - NATIVE_DECISION_EXECUTION is false and frozen. Every adapter's requestDecision() refuses with 'native-decision-execution-disabled'.
 *   - EightMax 5.24 is DESCRIBED (its profile comes from inspecting the 5.24 source and documents; see
 *     EightMax-5.24-Workbench-Compatibility-Report.md), never connected. Its connection is 'disabled'.
 *   - The embedded EightMax 5.1 engine (native/mwcli.exe, build 7d08acc7eb4577ee) keeps its existing 0.36.2 code paths unchanged
 *     (solver-service.js, solver-tree.js, native-jobs.js). Its profile here is labelled legacy and is never presented as 5.24.
 *   - The Workbench works when EightMax 5.24 is absent: nothing here requires it.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./game-format.js'), require('./position-map.js'));
  else root.WorkbenchEngineAdapters = factory(root.WorkbenchGameFormat, root.WorkbenchPositions);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (GF, PM) {
  'use strict';

  const NATIVE_DECISION_EXECUTION = false;
  const ADAPTER_API_VERSION = 1;
  const freeze = (o) => { Object.values(o).forEach((v) => { if (v && typeof v === 'object' && !Object.isFrozen(v)) freeze(v); }); return Object.freeze(o); };
  class AdapterError extends Error { constructor(code, message) { super(message); this.name = 'AdapterError'; this.code = code; } }

  /** Capability profile of the embedded legacy engine (unchanged since 0.36.1; the 0.36.2 code paths own it). */
  const PROFILE_LEGACY_51 = freeze({
    adapterApi: ADAPTER_API_VERSION, engineId: 'eightmax-5.1-embedded', engineName: 'EightMax', engineVersion: '5.1', build: '7d08acc7eb4577ee',
    role: 'legacy-embedded', connection: 'legacy-unchanged', source: 'native/mwcli.exe SHA-256 b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72 (vendor/eightmax-5.1)',
    formats: { 'tournament-8max': 'legacy-path' }, playerCounts: [8], anteTypes: ['classic'], payoffModels: ['chip', 'icm'],
    studyFormats: ['eightmax-5.1 preflop push/fold (solver-service.js)', 'eightmax-5.1 linked preflop (solver-tree.js)'],
    positionLabels: null, positionNumbering: 'study seat UTG = 0 ... BB = n - 1',
    note: 'Isolated legacy engine. Its existing 0.36.2 integration is unchanged and is not routed through this adapter boundary in Milestone 1.',
  });

  /** Capability profile of EightMax 5.24 as INSPECTED (source and documents only; never executed by the Workbench). */
  const PROFILE_EIGHTMAX_524 = freeze({
    adapterApi: ADAPTER_API_VERSION, engineId: 'eightmax-5.24', engineName: 'EightMax', engineVersion: '5.24', build: '78d3759b04b55a3b',
    role: 'future-engine', connection: 'disabled',
    source: 'EightMax-Windows-5.24.zip SHA-256 606165930b347bb4f6b24deb54906d27473e9e0f77ada1e2df3c09102bc827d1 (github.com/derekwtgm/pie, branch claude/pensive-newton-v5vxf6, commit 43d5667)',
    // what the ENGINE implements (from its source), and what THIS release has verified through the Workbench (nothing)
    formats: { 'tournament-8max': 'engine-supports-not-verified', 'tournament-6max': 'engine-supports-not-verified', 'cash-8max': 'engine-rules-present-out-of-scope', 'cash-6max': 'engine-rules-present-out-of-scope' },
    playerCounts: [2, 3, 4, 5, 6, 7, 8], anteTypes: ['classic', 'bba', 'none'], payoffModels: ['chip', 'icm', 'satfield-5.13-v1', 'tour-5.15-v1', 'cash-5.20-v1'],
    studyFormats: ['native spec protocol 1', 'native spec protocol 3', 'native spec protocol 4', 'native spec protocol 5 (cash-5.20-v1)', 'EightMax study fixture v1', 'EightMax training (.emstudy) v1'],
    checkpointFormats: ['EMMW1', 'EMMW3', 'EMMWG', 'EMMW4', 'EMMC1', 'EMMC3', 'EMMCG', 'EMMC4', 'EMZ1', 'EMCP36'],
    protocol: { transport: 'HTTP on 127.0.0.1 (desktop host, default port 8708, POST needs header X-EightMax: 1); mwcli: arguments and files in, one JSON document out', multiwayProtocol: 1, advertisedSpecProtocols: [1, 3, 4] },
    identity: { buildIdCommand: 'mwcli --build-id -> "EightMaxBuild=<16 hex>"', hostInfo: 'GET /api/info -> { version, build, ... }' },
    positionLabels: PM.ENGINE_LABELS['eightmax-5.24'], units: 'big blinds',
    restrictions: ['Cash games are out of scope of the 5.22-5.24 releases although cash rules (cash-5.20-v1) exist in the engine; /api/info does not advertise spec protocol 5',
      'No capability command: /api/info is the only discovery document', 'Stacks and blinds are in big blinds, not chips', 'Six-max position names changed in 5.22 (seat 0 is UTG, was MP)'],
  });

  /** Parse an offline identity record into { engineName, version, build, origin } or throw AdapterError('unrecognised-identity'). */
  function parseIdentity(record) {
    if (typeof record === 'string') {
      const m = /^\s*EightMaxBuild=([0-9a-f]{16})\s*$/.exec(record);
      if (m) return { engineName: 'EightMax', version: null, build: m[1], origin: 'mwcli --build-id' };
      let doc; try { doc = JSON.parse(record); } catch (e) { throw new AdapterError('unrecognised-identity', 'The engine identity record is neither a build-id line nor JSON'); }
      return parseIdentity(doc);
    }
    if (!record || typeof record !== 'object') throw new AdapterError('unrecognised-identity', 'No engine identity record');
    const v = record.version, b = record.build;
    if (typeof b !== 'string' || !/^[0-9a-f]{16}$/.test(b)) throw new AdapterError('unrecognised-identity', 'The engine identity has no 16-digit build id');
    if (v !== undefined && v !== null && (typeof v !== 'string' || !/^\d+\.\d+(\.\d+)?$/.test(v))) throw new AdapterError('unrecognised-identity', 'The engine version "' + v + '" is not a version number');
    return { engineName: 'EightMax', version: v || null, build: b, origin: Array.isArray(record.files) ? 'BUILD-INFO.json' : 'identity document' };
  }

  // Workbench ante type -> engine ante type for each engine family that uses the EightMax spec vocabulary
  const ANTE_TO_ENGINE = freeze({ 'per-player': 'classic', none: 'none' });

  /**
   * Can this profile play this configuration? Returns { compatible, verified, reasons: [{code, message}] }.
   * compatible: the engine's own rules cover it (format, player count, ante type, payoff model). verified: tested through the Workbench
   * (always false in Milestone 1). The connection being disabled is always reported.
   */
  function checkCompatibility(profile, cfg) {
    const reasons = [], add = (code, message) => reasons.push({ code, message });
    const v = GF.validate(cfg);
    if (!v.ok) { add('invalid-configuration', 'The configuration is invalid: ' + v.errors[0].message); return { compatible: false, verified: false, reasons }; }
    const fmt = profile.formats[cfg.formatId];
    if (!fmt) add('unsupported-game-format', profile.engineName + ' ' + profile.engineVersion + ' has no support for ' + cfg.formatId);
    else if (fmt === 'engine-rules-present-out-of-scope') add('engine-format-out-of-scope', profile.engineName + ' ' + profile.engineVersion + ' contains rules for ' + cfg.formatId + ' but its release declares them out of scope');
    const players = v.derived.activePlayerCount;
    if (!profile.playerCounts.includes(players)) add('unsupported-player-count', profile.engineName + ' ' + profile.engineVersion + ' does not support ' + players + ' players dealt in');
    const ante = ANTE_TO_ENGINE[cfg.ante.type];
    if (!ante || !profile.anteTypes.includes(ante)) add('unsupported-ante', 'Ante type ' + cfg.ante.type + ' has no equivalent in ' + profile.engineName + ' ' + profile.engineVersion);
    const pay = cfg.payoffModel === 'chip-ev' ? (cfg.classification === 'cash' ? 'cash-5.20-v1' : 'chip') : cfg.payoffModel;
    if (cfg.classification === 'tournament' && !profile.payoffModels.includes(pay)) add('unsupported-payoff-model', 'Payoff model ' + cfg.payoffModel + ' is not available');
    if (cfg.classification === 'cash' && !profile.payoffModels.includes('cash-5.20-v1')) add('unsupported-payoff-model', 'No cash-game payoff model');
    if (profile.positionLabels) { try { PM.mapEngineLabels(profile.engineId, players, profile.positionLabels[players]); } catch (e) { add('unmapped-positions', e.message); } }
    const hard = reasons.filter((r) => r.code !== 'engine-format-out-of-scope');
    reasons.push({ code: 'engine-connection-disabled', message: 'Native decision execution is disabled in this release (' + profile.engineName + ' ' + profile.engineVersion + ': ' + profile.connection + ')' });
    return { compatible: hard.length === 0 && !reasons.some((r) => r.code === 'engine-format-out-of-scope'), verified: false, reasons };
  }

  /**
   * An offline preview of how a configuration would be described to an engine that speaks the EightMax study vocabulary (big blinds,
   * anteType, position names in preflop order). It is DATA for compatibility checks and the report; nothing sends it anywhere.
   */
  function describeStudyTable(profile, cfg) {
    const d = GF.assertValid(cfg);
    const seats = cfg.seats.map((s, i) => ({ seatId: i, status: !s.occupied ? 'empty' : s.sittingOut ? 'sitting-out' : s.stack === 0 ? 'eliminated' : 'active', stack: s.stack }));
    const asg = PM.assign(seats, cfg.dealerSeat), bb = cfg.blinds.big;
    const map = profile.positionLabels ? PM.mapEngineLabels(profile.engineId, asg.preflopOrder.length, profile.positionLabels[asg.preflopOrder.length]) : null;
    return {
      players: asg.preflopOrder.length, unit: 'BB', smallBlind: cfg.blinds.small / bb, bigBlind: 1,
      anteType: ANTE_TO_ENGINE[cfg.ante.type], antePerPlayer: cfg.ante.type === 'per-player' ? cfg.ante.amount / bb : 0,
      startingPotBB: d.startingPotBB,
      seatsInPreflopOrder: asg.preflopOrder.map((seat) => ({ seat, workbenchPosition: asg.positionOf[seat], enginePosition: map ? map.toEngine[asg.positionOf[seat]] : null, stackBB: cfg.seats[seat].stack / bb })),
    };
  }

  /** A version-specific adapter. Milestone 1 adapters are descriptive: they never launch, connect to or execute an engine. */
  class EngineAdapter {
    constructor(profile, options = {}) {
      if (!profile || profile.adapterApi !== ADAPTER_API_VERSION) throw new AdapterError('adapter-api-mismatch', 'Adapter profile API ' + (profile && profile.adapterApi) + ' is not ' + ADAPTER_API_VERSION);
      this.profile = profile; this.calls = []; this.kind = options.kind || 'descriptive';
    }
    describe() { this.calls.push('describe'); return JSON.parse(JSON.stringify(this.profile)); }
    capabilities() { this.calls.push('capabilities'); const p = this.profile; return { formats: Object.keys(p.formats), playerCounts: p.playerCounts.slice(), anteTypes: p.anteTypes.slice(), payoffModels: p.payoffModels.slice(), studyFormats: p.studyFormats.slice(), connection: p.connection, nativeDecisionExecution: NATIVE_DECISION_EXECUTION }; }
    checkCompatibility(cfg) { this.calls.push('checkCompatibility'); return checkCompatibility(this.profile, cfg); }
    requestDecision() { this.calls.push('requestDecision'); return { ok: false, code: 'native-decision-execution-disabled', message: 'Native decision execution is disabled in EightMax Test Workbench 0.37.0 Milestone 1 (' + this.profile.engineId + ')' }; }
  }

  /** Registry of version-specific adapters, keyed by engine version AND build: an unknown build of a known version is rejected too. */
  class AdapterRegistry {
    constructor() { this.byKey = new Map(); }
    register(adapter) {
      if (!(adapter instanceof EngineAdapter)) throw new AdapterError('invalid-adapter', 'Only EngineAdapter instances can be registered');
      const p = adapter.profile, key = p.engineVersion + '@' + p.build;
      if (this.byKey.has(key)) throw new AdapterError('duplicate-adapter', 'An adapter for ' + key + ' is already registered');
      this.byKey.set(key, adapter); return this;
    }
    list() { return [...this.byKey.values()].map((a) => ({ engineId: a.profile.engineId, engineVersion: a.profile.engineVersion, build: a.profile.build, role: a.profile.role, connection: a.profile.connection })); }
    /** Select the adapter for an offline identity record. Returns { ok, adapter, identity } or { ok: false, code, message }. */
    select(record) {
      let id; try { id = parseIdentity(record); } catch (e) { return { ok: false, code: e.code, message: e.message }; }
      const all = [...this.byKey.values()];
      const sameBuild = all.filter((a) => a.profile.build === id.build);
      if (!sameBuild.length) {
        const sameVersion = id.version && all.some((a) => a.profile.engineVersion === id.version);
        return sameVersion ? { ok: false, code: 'build-identity-mismatch', message: 'EightMax ' + id.version + ' build ' + id.build + ' is not the verified build of that version', identity: id }
          : { ok: false, code: 'unsupported-engine-version', message: 'No adapter for EightMax ' + (id.version || '(version not stated)') + ' build ' + id.build, identity: id };
      }
      const a = sameBuild[0];
      if (id.version && id.version !== a.profile.engineVersion) return { ok: false, code: 'build-identity-mismatch', message: 'Build ' + id.build + ' belongs to EightMax ' + a.profile.engineVersion + ', not ' + id.version, identity: id };
      return { ok: true, adapter: a, identity: id };
    }
  }

  /** The registry this release ships: the legacy 5.1 description and the disabled 5.24 description. */
  function defaultRegistry() { return new AdapterRegistry().register(new EngineAdapter(PROFILE_LEGACY_51)).register(new EngineAdapter(PROFILE_EIGHTMAX_524)); }

  /** A mock adapter for tests and offline fixtures: any profile, records calls, and refuses decisions like every adapter. */
  function mockAdapter(overrides = {}) {
    const p = JSON.parse(JSON.stringify(PROFILE_EIGHTMAX_524));
    Object.assign(p, { engineId: 'mock-engine', engineName: 'MockEngine', engineVersion: '0.0', build: '0000000000000000', role: 'mock', connection: 'mock-offline' }, overrides);
    return new EngineAdapter(p, { kind: 'mock' });
  }

  // frozen: NATIVE_DECISION_EXECUTION cannot be switched on by any caller
  return Object.freeze({ NATIVE_DECISION_EXECUTION, ADAPTER_API_VERSION, PROFILE_LEGACY_51, PROFILE_EIGHTMAX_524, ANTE_TO_ENGINE, AdapterError, parseIdentity, checkCompatibility, describeStudyTable, EngineAdapter, AdapterRegistry, defaultRegistry, mockAdapter });
});
