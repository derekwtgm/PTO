'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.6 package U (design 8.3): the ONE table of plain-language explanations
// (src/solver-explain-0370m66.js) has an entry for EVERY code the analysis can emit, and every entry names a real code.
// The codes are collected from the sources, not from a hand-written list:
//   - every kebab-case string literal of analysis/*.cjs (minus NOT_CODES below: formats, platforms, routes, modes, header names, folder
//     names and other values that are not codes - each group with its reason), and the single-word literals in a code position
//     (code: 'x', no(409, 'x'), warn('x' ...), fail('x' ...), refusal(ctx, 'x' ...), refuseStage('x' ...));
//   - the values of every exported *CODES object of analysis/*.cjs (engine manager, bridge, identity, store, runner, charts);
//   - the codes built at run time (DYNAMIC: 'job-' + stopReason in analysis/service-0370m65.cjs);
//   - the warning codes and result classes of src/solver-analysis-result.js, the refusal codes of src/solver-translate-535.js /
//     -536.js and src/decision-validator.js, the check ids and result classes of analysis/quality.cjs;
//   - the codes of the panel's own request function (src/solver-analysis-ui-0370m65.js), the code-position literals of
//     src/solver-analysis-ui.js (the 6.4 panel: translation-error) and the default validation problem of src/solver-analysis-result.js
//     (not-validated).
// NOT covered, so the claim is narrowed to the list above: the field-level shape problems of the result-file check
// (src/solver-analysis-result.js validate: 'route', 'actions-invalid', ...) and the internal self-check codes of the translators and
// src/solver-tree.js. The panel shows such a code with "no plain-language explanation" (explain() reports it unknown, never guessed).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '..');
const X = require('../src/solver-explain-0370m66.js');

// values that are NOT codes, grouped with the reason (a new literal that is neither here nor in the table fails the test)
const NOT_CODES = Object.freeze({
  'file formats (format fields of JSON files)': [/^eightmax-/],
  'platforms and build kinds': ['windows-x64', 'windows-arm64', 'linux-x64', 'linux-arm64', 'darwin-x64', 'darwin-arm64', 'linux-reproducible-build', 'bundled-windows', 'test-program', 'no-engine', 'dev-override'],
  'routes, modes, methods and scopes': ['preflop-mccfr', 'mw-mccfr-postflop', 'hu-dcfr', 'mw-mccfr', 'mw-mccfr-always', 'mccfr-preflop', 'mccfr-postflop', 'native-linked', 'dcfr-exact-tree', 'dcfr-propagation', 'linked-postflop', 'preflop-rooted', 'exact-hu', 'later-streets', 'hu-solve', 'ev-stages', 'flop-uniform', 'flop-weighted', 'chip-ev', 'cash-520', 'cash-528', 'deep-519', 'deep-solved', 'model-fold', 'all-in', 'big-blind', 'turn-2c'],
  'source kinds and how a state was obtained': ['native-calculation', 'precomputed-strategy', 'store-hit', 'store-imported', 'chunk-start'],
  'EV status values and cap names (shown in words by the panel)': ['not-requested', 'not-run', 'engine-maximum', 'time-budget'],
  'identity connection states and verification words': ['not-available', 'not-checked', 'structure-verified', 'byte-identical'],
  'HTTP header and policy names': ['content-type', 'sec-fetch-site', 'same-origin', 'no-referrer', 'no-store', 'x-eightmax-analysis'],
  'text encodings': ['utf-8'],
  'folder, file and module names': ['analysis-results', 'strategy-exports', 'strategy-store', 'state-cache', 'chart-file', 'engine-manager', 'm65-jobs'],
  'the source repository branch of the 5.35 identity record': ['ccr-41954eea-d8hzru'],
});
const NOT = (s) => Object.values(NOT_CODES).some((g) => g.some((x) => (x instanceof RegExp ? x.test(s) : x === s)));
const DYNAMIC = Object.freeze({ 'job-pause': "analysis/service-0370m65.cjs 'job-' + j.stopReason (stopReason 'pause')", 'job-cancel': "analysis/service-0370m65.cjs 'job-' + j.stopReason (stopReason 'cancel')" });

/** Every code the analysis can emit -> Set of where it was found. */
function collect() {
  const out = new Map(), add = (c, where) => { if (!out.has(c)) out.set(c, new Set()); out.get(c).add(where); };
  const dir = path.join(ROOT, 'analysis');
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.cjs')).sort()) {
    const t = fs.readFileSync(path.join(dir, f), 'utf8'), rel = 'analysis/' + f;
    for (const m of t.matchAll(/(['"])([a-z][a-z0-9]*(?:-[a-z0-9]+)+)\1/g)) if (!NOT(m[2])) add(m[2], rel);
    for (const re of [/\bcode\s*[:=]\s*'([a-z]+)'/g, /\bno\(\s*\d{3}\s*,\s*'([a-z]+)'/g, /\b(?:warn|fail|refuseStage)\(\s*'([a-z]+)'/g, /\brefusal\(\s*ctx\s*,\s*'([a-z-]+)'\s*,\s*'([a-z-]+)'/g])
      for (const m of t.matchAll(re)) for (const c of m.slice(1).filter(Boolean)) if (!NOT(c)) add(c, rel + ' (code position)');
    const mod = require(path.join(dir, f));
    for (const [k, v] of Object.entries(mod)) if (/CODES$/.test(k) && v && typeof v === 'object') for (const c of Object.values(v)) if (typeof c === 'string' && c !== 'ok') add(c, rel + ' ' + k);
  }
  for (const [c, where] of Object.entries(DYNAMIC)) add(c, where);
  const R = require('../src/solver-analysis-result.js'), Q = require('../analysis/quality.cjs');
  for (const c of Object.keys(R.WARNING_CODES)) add(c, 'src/solver-analysis-result.js WARNING_CODES');
  for (const c of R.STATUS_2.concat(R.ABSTRACTED)) add(c, 'src/solver-analysis-result.js result classes');
  for (const c of Object.values(Q.CHECKS)) add(c, 'analysis/quality.cjs CHECKS');
  for (const c of Q.RESULT_CLASSES) add(c, 'analysis/quality.cjs RESULT_CLASSES');
  for (const f of ['solver-translate-535.js', 'solver-translate-536.js', 'decision-validator.js']) for (const c of Object.keys(require('../src/' + f).CODES)) add(c, 'src/' + f + ' CODES');
  for (const f of ['solver-analysis-ui-0370m65.js', 'solver-analysis-ui.js'])
    for (const m of fs.readFileSync(path.join(ROOT, 'src', f), 'utf8').matchAll(/\bcode\s*:\s*'([a-z][a-z0-9-]*)'/g)) add(m[1], 'src/' + f);
  // the default validation problem of a result made without a validation block (shown by the panel and the report)
  for (const m of fs.readFileSync(path.join(ROOT, 'src/solver-analysis-result.js'), 'utf8').matchAll(/validation = \{ ok: false, problems: \[\{ code: '([a-z][a-z0-9-]*)'/g)) add(m[1], 'src/solver-analysis-result.js default validation');
  return out;
}

test('M6.6 U explanations: every code emitted by the analysis (grep of analysis/, the CODES objects, result, translators, validator, quality, the panels) has an entry', () => {
  const codes = collect();
  assert.ok(codes.size >= 200, 'the collection finds the codes (' + codes.size + ')');
  for (const c of ['engine-untrusted', 'cache-corrupt', 'solver-timeout', 'hu-memory-refused', 'insufficiently-trained', 'busy', 'abstracted-tree', 'ev-samples-capped', 'value-stability', 'approximate-abstracted', 'unsupported-size', 'gto-claim', 'run-checkpoint-corrupt', 'no-service', 'job-pause', 'not-validated', 'translation-error'])
    assert.ok(codes.has(c), 'the collection finds ' + c);
  const missing = [...codes.keys()].filter((c) => !X.explain(c).known).map((c) => c + ' (' + [...codes.get(c)].join(', ') + ')');
  assert.deepEqual(missing, [], 'every code has a plain-language explanation in src/solver-explain-0370m66.js');
  // every entry names a code found in the sources (no stale or invented entry)
  assert.deepEqual(X.CODES.filter((c) => !codes.has(c)), [], 'every entry of the table is a code of the sources');
  // no NOT_CODES value is an explained code (the two lists do not overlap)
  for (const g of Object.values(NOT_CODES)) for (const x of g) if (typeof x === 'string') assert.ok(!X.explain(x).known, x + ' is listed as not a code but has an entry');
});

test('M6.6 U explanations: the table is plain language; unknown codes are reported, never guessed; no GTO claim or accuracy percentage', () => {
  assert.ok(Object.isFrozen(X.TABLE) && Object.isFrozen(X.CODES));
  for (const c of X.CODES) {
    const e = X.explain(c);
    assert.ok(e.known && X.KINDS[e.kind], c + ' kind ' + e.kind);
    assert.ok(e.meaning.length >= 15 && e.action.length >= 5, c + ' has a meaning and an action');
    assert.ok(/^[\x20-\x7e]+$/.test(e.meaning + e.action), c + ' ASCII text');
    assert.ok(!/\bGTO\b|\d+(\.\d+)?\s*%\s*(accura|optimal)|accuracy (is|of) \d/i.test(e.meaning + e.action), c + ': no GTO claim, no accuracy percentage');
  }
  const u = X.explain('no-such-code-xyz'); assert.equal(u.known, false); assert.equal(u.kind, 'unknown'); assert.match(u.meaning, /No plain-language explanation/);
  assert.equal(X.explain(undefined).known, false);
  const l = X.explainList(['busy', { code: 'busy', message: 'again' }, { id: 'ev-ci95' }, { code: 'cache-corrupt', message: 'state differs' }, null, '']);
  assert.deepEqual(l.map((x) => x.code), ['busy', 'ev-ci95', 'cache-corrupt']); assert.equal(l[2].message, 'state differs');
  // the module is pure (no require, no I/O); textContent use is the panel's business
  const src = fs.readFileSync(path.join(ROOT, 'src/solver-explain-0370m66.js'), 'utf8');
  for (const w of ['require(', 'fetch(', 'XMLHttpRequest', 'child_process', 'innerHTML', 'eval(']) assert.ok(!src.includes(w), 'pure module: no ' + w);
  assert.ok([...fs.readFileSync(path.join(ROOT, 'src/solver-explain-0370m66.js'))].every((b) => b < 0x80), 'ASCII source');
});
