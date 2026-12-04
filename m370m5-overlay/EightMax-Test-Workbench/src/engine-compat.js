/* EightMax Test Workbench 0.37.0 Milestone 4: the version-independent solver compatibility layer.
 *
 * Milestone 1 (engine-adapter.js) hard-coded two engine descriptions. Milestone 4 replaces that with DATA: every engine version is
 * described by an engine profile document (schema "eightmax-engine-profile", engine-profiles/*.json), and the Workbench's code holds no
 * version numbers, build ids or file hashes of any engine. A newer engine is supported by adding its profile - shipped in a later release
 * or imported by the user at run time - without rebuilding the Workbench, provided its adapter kind is one this release implements.
 *
 * What this module does (all offline and pure: no file system, process, network or timer):
 *   - validates engine profiles (schema, schema version, identity fields, capability vocabulary, statuses) and keeps a catalogue of them;
 *   - identifies an engine from identity evidence gathered by engine-inspector.js (version file, build-info, identity record, the
 *     EightMaxBuild= string inside each program, program hashes) and VERIFIES the build against the profile: an unknown version, an unknown
 *     build of a known version, programs whose hashes differ from the verified build, or sources that disagree are rejected with a code;
 *   - capability discovery: the profile's capabilities, each with a status and its evidence;
 *   - separates what the WORKBENCH can represent / play / inspect (WORKBENCH_REPRESENTS, derived from game-format.js) from what an ENGINE
 *     supports - an engine capability is never advertised by the Workbench, and a Workbench feature never implies engine support;
 *   - assesses a Workbench game configuration, or a list of capabilities, against a profile;
 *   - checks interface and protocol versions (spec protocol, study result, checkpoint, ...) and strategy data formats;
 *   - replaceable adapters: an AdapterFactory maps the profile's adapterKind to an adapter class; an unknown kind is refused.
 *
 * SAFETY RULES (tested in tests/engine-compat-0370m4.test.cjs):
 *   - NATIVE_DECISION_EXECUTION is false and frozen; every adapter's requestDecision() refuses with 'native-decision-execution-disabled'.
 *   - A profile can never switch execution on: a profile whose connection is anything other than 'disabled' or 'legacy-unchanged' is
 *     rejected, and adapters ignore any execution flag a profile carries.
 *   - Nothing here is reachable from the gameplay, capture or input modules (checked by the isolation test).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./game-format.js'), require('./position-map.js'));
  else root.WorkbenchEngineCompat = factory(root.WorkbenchGameFormat, root.WorkbenchPositions);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (GF, PM) {
  'use strict';

  const NATIVE_DECISION_EXECUTION = false;
  const PROFILE_SCHEMA = 'eightmax-engine-profile';
  const PROFILE_SCHEMA_VERSIONS = Object.freeze([1]);
  const ADAPTER_API = 2;
  const CONNECTIONS = Object.freeze(['disabled', 'legacy-unchanged']);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const freeze = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
  class CompatError extends Error { constructor(code, message, detail) { super(message); this.name = 'CompatError'; this.code = code; if (detail) this.detail = detail; } }

  /** Capability statuses an engine profile may state. 'unknown' is the answer for anything a profile does not mention. */
  const STATUSES = Object.freeze({
    supported: 'The engine implements this and its release declares it in scope',
    'supported-out-of-scope': 'The engine contains this but its release declares it out of scope (not validated by the engine\'s authors)',
    partial: 'Implemented with restrictions (see the note)',
    'not-supported': 'The engine does not implement this',
    unknown: 'Not stated by the engine profile: treated as unavailable',
  });

  /** The capability vocabulary. A profile may name capabilities outside it (a newer engine); they are kept and reported as 'unrecognised'. */
  const CAPABILITIES = freeze({
    'format.tournament-6max': { group: 'Game formats', label: 'Six-max tournament' },
    'format.tournament-8max': { group: 'Game formats', label: 'Eight-max tournament' },
    'format.cash-6max': { group: 'Game formats', label: 'Six-max cash game' },
    'format.cash-8max': { group: 'Game formats', label: 'Eight-max cash game' },
    'players.2': { group: 'Players', label: 'Heads-up (2 players)' }, 'players.3': { group: 'Players', label: '3 players' }, 'players.4': { group: 'Players', label: '4 players' },
    'players.5': { group: 'Players', label: '5 players' }, 'players.6': { group: 'Players', label: '6 players' }, 'players.7': { group: 'Players', label: '7 players' }, 'players.8': { group: 'Players', label: '8 players' },
    'stacks.any-depth': { group: 'Stacks', label: 'Any stack depth (per-seat stacks in big blinds)' },
    'stacks.unequal': { group: 'Stacks', label: 'Unequal stacks' },
    'ante.individual': { group: 'Antes', label: 'Individual antes (every player)' },
    'ante.big-blind': { group: 'Antes', label: 'Big-blind ante' },
    'rake.percent': { group: 'Rake', label: 'Percentage rake' }, 'rake.cap': { group: 'Rake', label: 'Rake cap' },
    'rake.no-flop-no-drop': { group: 'Rake', label: 'No flop, no drop' }, 'rake.no-flop-no-drop-optional': { group: 'Rake', label: 'Raking preflop pots (no flop no drop switched off)' },
    'rake.caps-by-players': { group: 'Rake', label: 'Rake caps by number of players' },
    'straddle.utg-live-2bb': { group: 'Straddles', label: 'Live UTG straddle of 2 big blinds' },
    'straddle.utg-live-other-amounts': { group: 'Straddles', label: 'Live UTG straddle of another amount' },
    'straddle.other-types': { group: 'Straddles', label: 'Other straddles (button, re-straddle, ...)' },
    'payoff.chip-ev': { group: 'Payoff models', label: 'Chip EV' }, 'payoff.icm': { group: 'Payoff models', label: 'ICM' },
    'payoff.satellite': { group: 'Payoff models', label: 'Satellite' }, 'payoff.bounty': { group: 'Payoff models', label: 'Bounty / PKO' },
    'payoff.cash': { group: 'Payoff models', label: 'Cash-game EV (with rake)' },
    'strategy.preflop': { group: 'Strategy types', label: 'Preflop strategies' }, 'strategy.postflop': { group: 'Strategy types', label: 'Postflop strategies' },
    'strategy.multiway': { group: 'Strategy types', label: 'Multiway strategies' }, 'strategy.heads-up': { group: 'Strategy types', label: 'Heads-up strategies' },
    'strategy.icm': { group: 'Strategy types', label: 'ICM strategies' }, 'strategy.cash': { group: 'Strategy types', label: 'Cash-game strategies' },
    'output.action-frequencies': { group: 'Strategy data', label: 'Action frequencies' }, 'output.expected-values': { group: 'Strategy data', label: 'Expected values' },
    'output.bet-sizes': { group: 'Strategy data', label: 'Bet sizes' }, 'output.convergence': { group: 'Strategy data', label: 'Convergence information' },
    'output.preflop-charts': { group: 'Strategy data', label: 'Preflop chart files' },
  });

  /** Strategy data formats the Workbench has a reader for (strategy-import.js). A profile may list others; they are 'no reader'. */
  const KNOWN_STRATEGY_FORMATS = freeze({
    'eightmax-study-result-v1': 'EightMax study result, format version 1 (JSON)',
    'eightmax-native-state-emmw4': 'EightMax native state EMMW4 (binary, tournament)',
    'eightmax-native-state-emmc4': 'EightMax native state EMMC4 (binary, cash)',
    'eightmax-native-state-legacy': 'EightMax native states EMMW1 / EMMW3 / EMMWG / EMMC1 / EMMC3 / EMMCG (recognised, not decoded)',
    'eightmax-compressed-state-emz1': 'EightMax compressed state EMZ1 (recognised, not decoded)',
    'eightmax-study-fixture-v1': 'EightMax study fixture, format version 1 (JSON)',
    'eightmax-study-checkpoint-v1': 'EightMax study checkpoint manifest, format version 1 (JSON)',
    'eightmax-training-v1': 'EightMax training (.emstudy), version 1 (envelope only)',
    'eightmax-analytics-1': 'EightMax analytics, schema eightmax-analytics/1 (JSON)',
  });

  /**
   * What THE WORKBENCH can do with each capability, independent of any engine:
   *   represents  a Workbench game configuration can express it (game-format.js validates it)
   *   plays       the bundled simulator plays it (Milestones 2 and 3)
   *   inspects    the offline strategy reader can show strategy data of this kind (Milestone 4)
   * Derived from game-format.js where possible so the two can never disagree.
   */
  const WORKBENCH_REPRESENTS = (function () {
    const fs = GF.FEATURE_STATUS, ante = GF.ANTE_TYPES, payT = GF.PAYOFF_MODELS.tournament, st = GF.STRADDLE_TYPES;
    const r = (represents, plays, inspects, note) => ({ represents, plays, inspects, note });
    const out = {};
    for (const id of GF.FORMAT_IDS) out['format.' + id] = r(!!fs[id].configurationSupported, !!fs[id].simulatorImplemented, true, fs[id].note);
    for (let n = 2; n <= 8; n++) out['players.' + n] = r(true, true, true, n === 2 ? 'Heads-up: two players dealt in at a six- or eight-seat table' : null);
    out['stacks.any-depth'] = r(true, true, true, 'Stacks in chips; the denomination gives big blinds');
    out['stacks.unequal'] = r(true, true, true, null);
    out['ante.individual'] = r(ante.includes('per-player'), ante.includes('per-player'), true, 'Workbench ante type per-player');
    out['ante.big-blind'] = r(ante.includes('big-blind-ante'), ante.includes('big-blind-ante'), true, ante.includes('big-blind-ante') ? 'Tournaments (0.37.0 M5): the big blind posts the ante after the blind; dead money in the main pot' : 'Recognised by the configuration but not implemented (game-format.js: feature-not-implemented). Strategy data with a big-blind ante can be inspected.');
    out['rake.percent'] = r(true, true, true, null); out['rake.cap'] = r(true, true, true, null);
    out['rake.no-flop-no-drop'] = r(true, true, true, 'On by default'); out['rake.no-flop-no-drop-optional'] = r(true, true, true, 'rake.noFlopNoDrop: false');
    out['rake.caps-by-players'] = r(true, true, true, 'rake.capsByPlayers');
    out['straddle.utg-live-2bb'] = r(st.includes('utg-live'), st.includes('utg-live'), true, null);
    out['straddle.utg-live-other-amounts'] = r(st.includes('utg-live'), st.includes('utg-live'), true, '2 to ' + GF.STRADDLE_MAX_BB + ' big blinds');
    out['straddle.other-types'] = r(false, false, false, 'Only the live UTG straddle is represented');
    out['payoff.chip-ev'] = r(payT.includes('chip-ev'), true, true, null);
    out['payoff.icm'] = r(payT.includes('icm'), false, true, payT.includes('icm') ? 'Offline analysis of the simulated prize pool (0.37.0 M5, src/icm.js); never used for a decision, so not played' : 'Reserved in the configuration (feature-not-implemented). ICM strategy data can be inspected.');
    out['payoff.satellite'] = r(false, false, true, 'Not a Workbench configuration; satellite strategy data can be inspected');
    out['payoff.bounty'] = r(false, false, true, 'Not a Workbench configuration; bounty strategy data can be inspected');
    out['payoff.cash'] = r(true, true, true, 'Cash formats use chip EV with rake');
    out['strategy.preflop'] = r(true, false, true, 'Inspected offline; not used for play in this release');
    out['strategy.postflop'] = r(true, false, true, 'Inspected offline; not used for play in this release');
    out['strategy.multiway'] = r(true, false, true, 'Inspected offline'); out['strategy.heads-up'] = r(true, false, true, 'Inspected offline');
    out['strategy.icm'] = r(false, false, true, 'Inspected offline'); out['strategy.cash'] = r(true, false, true, 'Inspected offline');
    out['output.action-frequencies'] = r(true, false, true, null); out['output.expected-values'] = r(true, false, true, 'Where the file holds them (study results)');
    out['output.bet-sizes'] = r(true, false, true, 'Where the file holds them (study results; native states store action slots only)');
    out['output.convergence'] = r(true, false, true, null); out['output.preflop-charts'] = r(false, false, false, 'No chart file format exists to read');
    return freeze(out);
  })();

  const isHex16 = (s) => typeof s === 'string' && /^[0-9a-f]{16}$/.test(s);
  const isSha = (s) => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s);
  const isVersion = (s) => typeof s === 'string' && /^\d+(\.\d+){1,2}$/.test(s);
  /** Compare dotted versions numerically ('5.9' < '5.25'). */
  function compareVersions(a, b) { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d < 0 ? -1 : 1; } return 0; }

  /**
   * Validate an engine profile document. Returns { ok, errors: [{code, field, message}], warnings, profile } and never throws.
   * The returned profile is a frozen copy; unrecognised capabilities are kept and listed in warnings.
   */
  function validateProfile(doc) {
    const errors = [], warnings = [], bad = (code, field, message) => errors.push({ code, field, message }), warn = (code, field, message) => warnings.push({ code, field, message });
    if (typeof doc === 'string') { try { doc = JSON.parse(doc); } catch (e) { bad('profile-not-json', '', 'The engine profile is not JSON: ' + e.message); return { ok: false, errors, warnings, profile: null }; } }
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) { bad('profile-malformed', '', 'An engine profile must be a JSON object'); return { ok: false, errors, warnings, profile: null }; }
    if (doc.schema !== PROFILE_SCHEMA) { bad('profile-schema-unsupported', 'schema', 'Not an engine profile (schema "' + doc.schema + '", expected "' + PROFILE_SCHEMA + '")'); return { ok: false, errors, warnings, profile: null }; }
    if (!PROFILE_SCHEMA_VERSIONS.includes(doc.schemaVersion)) { bad('profile-schema-unsupported', 'schemaVersion', 'Engine profile schema version ' + doc.schemaVersion + ' is not supported by this Workbench (supported: ' + PROFILE_SCHEMA_VERSIONS.join(', ') + '); a newer Workbench is needed'); return { ok: false, errors, warnings, profile: null }; }
    if (typeof doc.profileId !== 'string' || !/^[a-z0-9][a-z0-9.\-]{1,63}$/.test(doc.profileId)) bad('profile-invalid', 'profileId', 'profileId must be 2-64 lower-case letters, digits, dots or hyphens');
    if (typeof doc.adapterKind !== 'string' || !doc.adapterKind) bad('profile-invalid', 'adapterKind', 'adapterKind is required');
    if (doc.adapterApi !== ADAPTER_API) bad('adapter-api-mismatch', 'adapterApi', 'The profile needs adapter API ' + doc.adapterApi + '; this Workbench implements API ' + ADAPTER_API);
    const e = doc.engine;
    if (!e || typeof e !== 'object') bad('profile-invalid', 'engine', 'engine is required');
    else {
      if (typeof e.family !== 'string' || !e.family) bad('profile-invalid', 'engine.family', 'engine.family is required');
      if (!isVersion(e.version)) bad('profile-invalid', 'engine.version', 'engine.version "' + e.version + '" is not a version number');
      if (!Array.isArray(e.builds) || !e.builds.length) bad('profile-invalid', 'engine.builds', 'At least one verified build is required');
      else e.builds.forEach((b, i) => {
        if (!b || !isHex16(b.build)) bad('profile-invalid', 'engine.builds[' + i + '].build', 'A build id is 16 lower-case hexadecimal digits');
        for (const [name, p] of Object.entries((b && b.programs) || {})) if (!p || !isSha(p.sha256)) bad('profile-invalid', 'engine.builds[' + i + '].programs.' + name, 'A program needs its SHA-256 (64 hex digits)');
        if (b && b.archive && !isSha(b.archive.sha256)) bad('profile-invalid', 'engine.builds[' + i + '].archive', 'The archive needs its SHA-256');
      });
    }
    if (!CONNECTIONS.includes(doc.connection)) bad('profile-connection-refused', 'connection', 'connection "' + doc.connection + '" is not allowed: this Workbench accepts only ' + CONNECTIONS.join(' or ') + ' (no engine is connected for decisions in this release)');
    for (const k of ['nativeDecisionExecution', 'decisionExecution', 'execute', 'enableExecution']) if (k in doc) bad('profile-connection-refused', k, 'A profile cannot enable decision execution ("' + k + '")');
    const caps = doc.capabilities;
    if (!caps || typeof caps !== 'object' || Array.isArray(caps)) bad('profile-invalid', 'capabilities', 'capabilities must be an object');
    else for (const [k, v] of Object.entries(caps)) {
      if (!v || typeof v !== 'object' || !(v.status in STATUSES) || v.status === 'unknown') bad('profile-invalid', 'capabilities.' + k, 'Capability "' + k + '" needs a status (' + Object.keys(STATUSES).filter((s) => s !== 'unknown').join(', ') + ')');
      else if (typeof v.evidence !== 'string' || !v.evidence.trim()) bad('profile-invalid', 'capabilities.' + k, 'Capability "' + k + '" needs its evidence');
      if (!CAPABILITIES[k]) warn('unrecognised-capability', 'capabilities.' + k, 'Capability "' + k + '" is not in this Workbench\'s vocabulary; it is shown but never used for a compatibility decision');
    }
    const p = doc.protocols;
    if (!p || typeof p !== 'object') bad('profile-invalid', 'protocols', 'protocols is required');
    for (const k of Object.keys(doc.strategyFormats || {})) if (!KNOWN_STRATEGY_FORMATS[k]) warn('no-strategy-reader', 'strategyFormats.' + k, 'Strategy format "' + k + '" has no reader in this Workbench');
    if (Array.isArray(doc.backwardCompatibility)) doc.backwardCompatibility.forEach((c, i) => { if (!c || !['verified-by-workbench', 'engine-claim'].includes(c.basis)) bad('profile-invalid', 'backwardCompatibility[' + i + ']', 'A backward-compatibility statement needs basis verified-by-workbench or engine-claim'); });
    const ok = errors.length === 0;
    return { ok, errors, warnings, profile: ok ? freeze(clone(doc)) : null };
  }

  /** A catalogue of validated engine profiles. Embedded profiles ship with the Workbench; imported ones come from the user at run time. */
  class ProfileCatalog {
    constructor() { this.entries = new Map(); }
    add(doc, origin = 'imported') {
      const v = validateProfile(doc);
      if (!v.ok) throw new CompatError(v.errors[0].code, v.errors[0].message, v.errors);
      const p = v.profile;
      if (this.entries.has(p.profileId)) throw new CompatError('duplicate-profile', 'An engine profile "' + p.profileId + '" is already in the catalogue');
      for (const other of this.entries.values()) for (const b of p.engine.builds) if (other.profile.engine.builds.some((x) => x.build === b.build)) throw new CompatError('duplicate-build', 'Build ' + b.build + ' is already described by "' + other.profile.profileId + '"');
      this.entries.set(p.profileId, { profile: p, origin, warnings: v.warnings });
      return p;
    }
    remove(profileId) { const e = this.entries.get(profileId); if (!e) return false; if (e.origin === 'embedded') throw new CompatError('embedded-profile', 'Profiles shipped with the Workbench cannot be removed'); return this.entries.delete(profileId); }
    get(profileId) { const e = this.entries.get(profileId); return e ? e.profile : null; }
    list() { return [...this.entries.values()].map((e) => ({ profileId: e.profile.profileId, family: e.profile.engine.family, version: e.profile.engine.version, builds: e.profile.engine.builds.map((b) => b.build), adapterKind: e.profile.adapterKind, origin: e.origin, warnings: e.warnings.length })).sort((a, b) => compareVersions(b.version, a.version)); }
    byBuild(build) { for (const e of this.entries.values()) { const b = e.profile.engine.builds.find((x) => x.build === build); if (b) return { profile: e.profile, build: b }; } return null; }
    byVersion(family, version) { return [...this.entries.values()].map((e) => e.profile).filter((p) => p.engine.family === family && p.engine.version === version); }
  }

  /**
   * Identify and verify an engine from evidence collected by engine-inspector.js:
   *   { family, versions: [{source, value}], builds: [{source, value}], programs: {name: {sha256, bytes, buildString}} }
   * Returns { status, code, message, version, build, profileId, checks: [{check, ok, detail}], warnings }:
   *   status 'verified'       version and build agree everywhere and match a profile's verified build, programs match its hashes
   *   status 'rejected'       code: no-identity, conflicting-identity, unsupported-engine-version, build-identity-mismatch, program-hash-mismatch
   */
  function identify(evidence, catalog) {
    const checks = [], warnings = [], chk = (check, ok, detail) => checks.push({ check, ok, detail });
    const res = (status, code, message, extra = {}) => ({ status, code, message, checks, warnings, version: null, build: null, profileId: null, ...extra });
    const ev = evidence || {};
    const versions = (ev.versions || []).filter((x) => x && x.value), builds = (ev.builds || []).filter((x) => x && x.value);
    const vset = [...new Set(versions.map((x) => x.value))], bset = [...new Set(builds.map((x) => x.value))];
    chk('version sources agree', vset.length <= 1, versions.map((x) => x.source + ': ' + x.value).join('; ') || 'no version source');
    chk('build sources agree', bset.length <= 1, builds.map((x) => x.source + ': ' + x.value).join('; ') || 'no build source');
    if (!bset.length) return res('rejected', 'no-identity', 'No build identity was found (no EightMaxBuild= string in a program, no build-info, no identity record)', { version: vset[0] || null });
    if (bset.length > 1) return res('rejected', 'conflicting-identity', 'The engine folder carries different build ids: ' + builds.map((x) => x.source + ' ' + x.value).join(', '), { version: vset.length === 1 ? vset[0] : null });
    if (vset.length > 1) return res('rejected', 'conflicting-identity', 'The engine folder carries different versions: ' + versions.map((x) => x.source + ' ' + x.value).join(', '), { build: bset[0] });
    const build = bset[0], version = vset[0] || null;
    if (!isHex16(build)) return res('rejected', 'no-identity', 'The build id "' + build + '" is not 16 hexadecimal digits', { version });
    const hit = catalog.byBuild(build);
    if (!hit) {
      const sameVersion = version ? catalog.byVersion(ev.family || 'EightMax', version) : [];
      if (sameVersion.length) return res('rejected', 'build-identity-mismatch', (ev.family || 'EightMax') + ' ' + version + ' build ' + build + ' is not a verified build of that version (verified: ' + sameVersion.flatMap((p) => p.engine.builds.map((b) => b.build)).join(', ') + ')', { version, build });
      return res('rejected', 'unsupported-engine-version', 'No engine profile describes ' + (ev.family || 'EightMax') + ' ' + (version || '(version not stated)') + ' build ' + build + '. Import a profile for it, or use a supported version.', { version, build });
    }
    const p = hit.profile;
    if (version && version !== p.engine.version) return res('rejected', 'build-identity-mismatch', 'Build ' + build + ' belongs to ' + p.engine.family + ' ' + p.engine.version + ', but the folder says version ' + version, { version, build });
    if (!version) warnings.push({ code: 'version-not-stated', message: 'No version file or record; the version is taken from the profile of build ' + build });
    chk('build ' + build + ' is a verified build of ' + p.engine.family + ' ' + p.engine.version, true, 'profile ' + p.profileId);
    const progs = ev.programs || {}, mismatched = [];
    for (const [name, want] of Object.entries(hit.build.programs || {})) {
      const got = progs[name];
      if (!got) { warnings.push({ code: 'program-missing', message: name + ' is not in the folder' }); chk(name + ' present', false, 'missing'); continue; }
      if (got.sha256) { const ok = got.sha256 === want.sha256; chk(name + ' SHA-256 matches the verified build', ok, got.sha256); if (!ok) mismatched.push(name); }
      if (got.buildString && got.buildString !== build) { chk(name + ' carries EightMaxBuild=' + build, false, got.buildString); mismatched.push(name); }
    }
    if (mismatched.length) return res('rejected', 'program-hash-mismatch', 'These programs differ from the verified ' + p.engine.version + ' build ' + build + ': ' + [...new Set(mismatched)].join(', ') + ' (modified, damaged or a different build)', { version: p.engine.version, build, profileId: p.profileId });
    return res('verified', null, p.engine.family + ' ' + p.engine.version + ' build ' + build + ' verified against profile ' + p.profileId, { version: p.engine.version, build, profileId: p.profileId });
  }

  /** The capability status a profile states, or 'unknown'. */
  function capability(profile, id) { const c = profile.capabilities && profile.capabilities[id]; return c ? { id, ...c, recognised: !!CAPABILITIES[id] } : { id, status: 'unknown', evidence: 'not stated by the profile', recognised: !!CAPABILITIES[id] }; }

  /** The capabilities a Workbench game configuration needs from an engine. Throws CompatError('invalid-configuration'). */
  function requiredCapabilities(cfg) {
    const v = GF.validate(cfg);
    if (!v.ok) throw new CompatError('invalid-configuration', 'The configuration is invalid: ' + v.errors[0].message, v.errors);
    const need = ['format.' + cfg.formatId, 'players.' + v.derived.activePlayerCount, 'stacks.any-depth'];
    const occ = cfg.seats.filter((s) => s.occupied && !s.sittingOut && s.stack > 0).map((s) => s.stack);
    if (new Set(occ).size > 1) need.push('stacks.unequal');
    if (cfg.ante.type === 'per-player') need.push('ante.individual'); else if (cfg.ante.type === 'big-blind-ante') need.push('ante.big-blind');
    if (cfg.classification === 'cash') {
      need.push('payoff.cash', 'strategy.cash');
      if (cfg.rake.enabled) {
        need.push('rake.percent'); if (cfg.rake.cap > 0) need.push('rake.cap');
        need.push(cfg.rake.noFlopNoDrop === false ? 'rake.no-flop-no-drop-optional' : 'rake.no-flop-no-drop');
        if (cfg.rake.capsByPlayers && Object.keys(cfg.rake.capsByPlayers).length) need.push('rake.caps-by-players');
      }
      if (cfg.straddle.enabled) need.push(cfg.straddle.amount === 2 * cfg.blinds.big ? 'straddle.utg-live-2bb' : 'straddle.utg-live-other-amounts');
    } else need.push(cfg.payoffModel === 'icm' ? 'payoff.icm' : 'payoff.chip-ev');
    need.push(v.derived.activePlayerCount === 2 ? 'strategy.heads-up' : 'strategy.multiway', 'strategy.preflop', 'strategy.postflop');
    return need;
  }

  /**
   * Assess capabilities against a profile. `need` is a list of capability ids or a Workbench game configuration.
   * Returns { compatible, inScope, verifiedThroughWorkbench: false, items: [{id, label, engine, workbench}], missing, outOfScope, partial,
   * unrecognised, reasons, connection }. compatible = every need is supported or supported-out-of-scope (inScope adds: none out of scope).
   * The engine connection is always reported disabled - an assessment never enables anything.
   */
  function assess(profile, need) {
    const ids = Array.isArray(need) ? need.slice() : requiredCapabilities(need);
    const items = ids.map((id) => ({ id, label: CAPABILITIES[id] ? CAPABILITIES[id].label : id, engine: capability(profile, id), workbench: WORKBENCH_REPRESENTS[id] || { represents: false, plays: false, inspects: false, note: 'Not in the Workbench vocabulary' } }));
    const by = (s) => items.filter((i) => i.engine.status === s).map((i) => i.id);
    const missing = [...by('not-supported'), ...by('unknown')], outOfScope = by('supported-out-of-scope'), partial = by('partial');
    const reasons = [];
    for (const i of items) {
      if (i.engine.status === 'not-supported') reasons.push({ code: 'missing-capability', capability: i.id, message: profile.engine.family + ' ' + profile.engine.version + ' does not support ' + i.label + (i.engine.evidence ? ' (' + i.engine.evidence + ')' : '') });
      else if (i.engine.status === 'unknown') reasons.push({ code: 'capability-unknown', capability: i.id, message: 'The ' + profile.engine.version + ' profile does not state ' + i.label + ': treated as unavailable' });
      else if (i.engine.status === 'supported-out-of-scope') reasons.push({ code: 'engine-capability-out-of-scope', capability: i.id, message: i.label + ' exists in ' + profile.engine.family + ' ' + profile.engine.version + ' but its release declares it out of scope' + (i.engine.note ? ': ' + i.engine.note : '') });
      else if (i.engine.status === 'partial') reasons.push({ code: 'partial-capability', capability: i.id, message: i.label + ': ' + (i.engine.note || i.engine.evidence) });
      if (!i.workbench.represents) reasons.push({ code: 'workbench-cannot-represent', capability: i.id, message: 'The Workbench cannot represent ' + i.label + (i.workbench.note ? ' (' + i.workbench.note + ')' : '') });
    }
    reasons.push({ code: 'engine-connection-disabled', message: 'Decision execution is disabled in this release; ' + profile.engine.family + ' ' + profile.engine.version + ' is used for offline inspection only' });
    const compatible = missing.length === 0 && partial.length === 0;
    return { profileId: profile.profileId, compatible, inScope: compatible && outOfScope.length === 0, verifiedThroughWorkbench: false, items, missing, outOfScope, partial, unrecognised: ids.filter((id) => !CAPABILITIES[id]), reasons, connection: 'disabled' };
  }

  /** Is an interface / protocol version supported by the profile? kind: specProtocol, studyResult, studyFixture, studyCheckpoint, training, analytics, studyRequest, stateMagic. */
  function checkProtocol(profile, kind, version) {
    const map = { specProtocol: 'specProtocols', studyResult: 'studyResult', studyFixture: 'studyFixture', studyCheckpoint: 'studyCheckpoint', training: 'training', analytics: 'analytics', studyRequest: 'studyRequest', stateMagic: 'stateMagics', multiwayTransport: 'multiwayTransport' };
    const key = map[kind];
    if (!key) return { ok: false, code: 'unsupported-protocol', message: 'Unknown interface kind "' + kind + '"' };
    const list = (profile.protocols && profile.protocols[key]) || [];
    if (list.includes(version)) {
      const adv = profile.protocols.advertisedSpecProtocols;
      const note = kind === 'specProtocol' && Array.isArray(adv) && !adv.includes(version) ? profile.protocols.advertisedNote || 'accepted but not advertised by the engine' : null;
      return { ok: true, code: null, message: profile.engine.version + ' supports ' + kind + ' ' + version, note };
    }
    return { ok: false, code: 'unsupported-protocol', message: profile.engine.family + ' ' + profile.engine.version + ' does not support ' + kind + ' ' + version + ' (supported: ' + (list.join(', ') || 'none') + ')' };
  }

  /** Does the profile's engine write this strategy data format, and can the Workbench read it? */
  function strategyFormatStatus(profile, formatId) {
    const e = (profile.strategyFormats || {})[formatId];
    return { formatId, engine: e ? e.status : 'unknown', engineEvidence: e ? e.evidence : null, workbenchReader: !!KNOWN_STRATEGY_FORMATS[formatId], readerDescription: KNOWN_STRATEGY_FORMATS[formatId] || null };
  }

  /** Backward-compatibility statements of a profile, split by basis (verified by the Workbench vs claimed by the engine). */
  function backwardCompatibility(profile) { const all = profile.backwardCompatibility || []; return { verified: all.filter((c) => c.basis === 'verified-by-workbench'), claimed: all.filter((c) => c.basis === 'engine-claim') }; }

  /** Offline summary for the Engine Management panel: formats, seat counts, stack depths, strategy types, missing capabilities. */
  function summarize(profile) {
    const st = (id) => capability(profile, id).status, sup = (s) => s === 'supported' || s === 'supported-out-of-scope' || s === 'partial';
    const groups = {};
    for (const id of new Set([...Object.keys(CAPABILITIES), ...Object.keys(profile.capabilities || {})])) {
      const g = CAPABILITIES[id] ? CAPABILITIES[id].group : 'Unrecognised (newer engine)';
      (groups[g] = groups[g] || []).push({ id, label: CAPABILITIES[id] ? CAPABILITIES[id].label : id, ...capability(profile, id), workbench: WORKBENCH_REPRESENTS[id] || null });
    }
    const seats = []; for (let n = 2; n <= 8; n++) if (sup(st('players.' + n))) seats.push(n);
    return {
      profileId: profile.profileId, family: profile.engine.family, version: profile.engine.version, builds: profile.engine.builds.map((b) => b.build), adapterKind: profile.adapterKind,
      formats: GF.FORMAT_IDS.map((f) => ({ format: f, status: st('format.' + f) })),
      seatCounts: seats, stackDepth: { status: st('stacks.any-depth'), note: (profile.capabilities['stacks.any-depth'] || {}).note || null, observedBB: (profile.limits || {}).stackBBObservedInFixtures || null },
      strategyTypes: ['preflop', 'postflop', 'multiway', 'heads-up', 'icm', 'cash'].map((t) => ({ type: t, status: st('strategy.' + t) })),
      strategyFormats: Object.keys(profile.strategyFormats || {}).map((f) => strategyFormatStatus(profile, f)),
      missing: Object.keys(CAPABILITIES).filter((id) => ['not-supported', 'unknown'].includes(st(id))),
      outOfScope: Object.keys(CAPABILITIES).filter((id) => st(id) === 'supported-out-of-scope'),
      groups, knownIssues: (profile.knownIssues || []).slice(), backward: backwardCompatibility(profile), connection: profile.connection,
    };
  }

  // ---- replaceable adapters ----

  /** The base adapter: offline and descriptive. It never launches, connects to or executes an engine. */
  class OfflineEngineAdapter {
    constructor(profile) { this.profile = profile; this.calls = []; }
    get kind() { return this.profile.adapterKind; }
    describe() { this.calls.push('describe'); return clone(this.profile); }
    capabilities() { this.calls.push('capabilities'); return { ...summarize(this.profile), nativeDecisionExecution: NATIVE_DECISION_EXECUTION }; }
    assess(need) { this.calls.push('assess'); return assess(this.profile, need); }
    checkProtocol(kind, version) { this.calls.push('checkProtocol'); return checkProtocol(this.profile, kind, version); }
    strategyFormat(id) { return strategyFormatStatus(this.profile, id); }
    /** Engine position labels for N players, mapped onto the Workbench's (position-map.js refuses a mismatch). */
    positions(players) { const labels = ((this.profile.positions || {}).labels || {})[players]; if (!labels) throw new CompatError('unmapped-positions', this.profile.profileId + ' has no position labels for ' + players + ' players'); return PM.mapEngineLabels(this.profile.profileId, players, labels); }
    requestDecision() { this.calls.push('requestDecision'); return { ok: false, code: 'native-decision-execution-disabled', message: 'Decision execution is disabled in EightMax Test Workbench 0.37.0 Milestone 4 (' + this.profile.profileId + ')' }; }
    start() { this.calls.push('start'); return { ok: false, code: 'native-decision-execution-disabled', message: 'This release never starts an engine process' }; }
  }
  /** The EightMax family adapter (5.2x): big-blind units, the study vocabulary, spec protocols from the profile. */
  class EightMaxFamilyAdapter extends OfflineEngineAdapter {
    /** Offline preview of the study table an EightMax-family engine would be given for a configuration (data only, sent nowhere). */
    studyTable(cfg) {
      const d = GF.assertValid(cfg), bb = cfg.blinds.big;
      const seats = cfg.seats.map((s, i) => ({ seatId: i, status: !s.occupied ? 'empty' : s.sittingOut ? 'sitting-out' : s.stack === 0 ? 'eliminated' : 'active', stack: s.stack }));
      const asg = PM.assign(seats, cfg.dealerSeat), n = asg.preflopOrder.length, map = this.positions(n);
      return { players: n, unit: 'BB', smallBlind: cfg.blinds.small / bb, bigBlind: 1, anteType: cfg.ante.type === 'per-player' ? 'classic' : 'none', antePerPlayer: cfg.ante.type === 'per-player' ? cfg.ante.amount / bb : 0, startingPotBB: d.startingPotBB,
        seatsInPreflopOrder: asg.preflopOrder.map((seat) => ({ seat, workbenchPosition: asg.positionOf[seat], enginePosition: map.toEngine[asg.positionOf[seat]], stackBB: cfg.seats[seat].stack / bb })) };
    }
  }
  /** The embedded 5.1 engine: described only. Its 0.36.2 integration is unchanged and is not routed through this adapter. */
  class LegacyEmbeddedAdapter extends OfflineEngineAdapter {}

  /** Maps adapter kinds to adapter classes. A later release adds a kind with register(); profiles choose the kind by name. */
  class AdapterFactory {
    constructor() { this.kinds = new Map(); }
    register(kind, Ctor) { if (!(Ctor.prototype instanceof OfflineEngineAdapter) && Ctor !== OfflineEngineAdapter) throw new CompatError('invalid-adapter', 'Adapters must extend OfflineEngineAdapter'); this.kinds.set(kind, Ctor); return this; }
    has(kind) { return this.kinds.has(kind); }
    list() { return [...this.kinds.keys()]; }
    create(profile) {
      if (!profile || profile.schema !== PROFILE_SCHEMA) throw new CompatError('profile-schema-unsupported', 'Not a validated engine profile');
      if (profile.adapterApi !== ADAPTER_API) throw new CompatError('adapter-api-mismatch', 'Profile ' + profile.profileId + ' needs adapter API ' + profile.adapterApi + ' (this Workbench: ' + ADAPTER_API + ')');
      const Ctor = this.kinds.get(profile.adapterKind);
      if (!Ctor) throw new CompatError('adapter-not-available', 'This Workbench has no adapter of kind "' + profile.adapterKind + '" (available: ' + this.list().join(', ') + '); ' + profile.engine.family + ' ' + profile.engine.version + ' needs a newer Workbench');
      return new Ctor(profile);
    }
  }
  function defaultFactory() { return new AdapterFactory().register('eightmax-family', EightMaxFamilyAdapter).register('eightmax-legacy-embedded', LegacyEmbeddedAdapter); }

  /** A catalogue holding the profiles this release ships (embedded documents, passed in: data, not code). */
  function catalogFrom(embeddedDocs) { const c = new ProfileCatalog(); for (const d of embeddedDocs || []) c.add(d, 'embedded'); return c; }

  return Object.freeze({ NATIVE_DECISION_EXECUTION, PROFILE_SCHEMA, PROFILE_SCHEMA_VERSIONS, ADAPTER_API, CONNECTIONS, STATUSES, CAPABILITIES, KNOWN_STRATEGY_FORMATS, WORKBENCH_REPRESENTS,
    CompatError, compareVersions, validateProfile, ProfileCatalog, catalogFrom, identify, capability, requiredCapabilities, assess, checkProtocol, strategyFormatStatus, backwardCompatibility, summarize,
    OfflineEngineAdapter, EightMaxFamilyAdapter, LegacyEmbeddedAdapter, AdapterFactory, defaultFactory });
});
