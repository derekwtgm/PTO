'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.6 TEST FIXTURE - a FAKE engine, NOT a solver (tests/ev-two-stage-0370m66.test.cjs, package Q).
 * Training, --ranges and --node replay the recorded 5.36 linked chain of tests/fixtures/m65/mw-chain (keyed like fake-mw-chain.sh by the
 * SHA-256 of the input files). --ev is SYNTHESISED from the one recorded --ev output of that chain (2,000 samples, seed 7, policy average):
 *   - the same EVs; every standard error and ci95 half width scaled by sqrt(2000 / samples) (the 1/sqrt(N) law of a sampled mean), so a
 *     larger second run is narrower exactly as the law says - a FAKE, the tests check the Workbench's decisions, not the engine;
 *   - seed and samplesRequested from the request; deadline.phasesMs.workEnd scaled linearly with the samples (time-cap arithmetic);
 *   - policy averageThenCurrent (profile 537 only): per hand currentShare = 0.8 x the recorded fallbackShare, fallbackShare = 0.2 x it,
 *     averageShare = 1 - both; coverage.maxActionCurrentShare / maxActionFallbackShare accordingly.
 * Started by the POSIX wrapper tests/fixtures/m65/fake-engines/fake-ev-537.sh (the isolation tests accept shell fakes only there).
 * Profiles (env FAKE_EV_PROFILE): '537' (default) advertises features.evPolicies [average, current, averageThenCurrent] and
 * features.evMaxSamples (env FAKE_EV_MAX, default 64000000); '536' advertises neither and refuses policy averageThenCurrent like 5.36.
 * Other env hooks: FAKE_EV_FAIL_ABOVE = refuse (exit 1) an --ev with more samples than this; FAKE_EV_PARTIAL_ABOVE = answer status partial
 * above this; FAKE_EV_LOG = append one JSON line per --ev request (samples, seed, policy). */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const D = process.env.FIX_DIR || path.join(__dirname, '..', '..', 'm65', 'mw-chain');
const P = process.env.FAKE_EV_PROFILE === '536' ? '536' : '537';
const BUILD = P === '537' ? '537fe0e000000004' : '536fa4e000000003';
const TEMPLATE = 'evo-f09fb7f1a497b4c3-8ebb673853c99184.out', REC_SAMPLES = 2000;
const k = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 16);
function out(name) { const f = path.join(D, name + '.out'); if (!fs.existsSync(f)) { process.stderr.write('fake-ev-537: no recorded output for ' + name + '\n'); process.exit(1); } process.stdout.write(fs.readFileSync(f)); }
const a = process.argv.slice(2);
function ev() {
  const spec = a[1], reqFile = a[3], req = JSON.parse(fs.readFileSync(reqFile, 'utf8'));
  if (process.env.FAKE_EV_LOG) fs.appendFileSync(process.env.FAKE_EV_LOG, JSON.stringify({ samples: req.samples, seed: req.seed, policy: req.policy || 'average' }) + '\n');
  if (k(spec) !== TEMPLATE.split('-')[1]) { process.stderr.write('fake-ev-537: spec not recorded\n'); process.exit(1); }
  const pol = req.policy || 'average';
  if (!['average', 'current'].concat(P === '537' ? ['averageThenCurrent'] : []).includes(pol)) { process.stderr.write('mwcli: --ev: unknown policy ' + pol + '\n'); process.exit(2); }
  const n = req.samples;
  if (process.env.FAKE_EV_FAIL_ABOVE && n > Number(process.env.FAKE_EV_FAIL_ABOVE)) { process.stderr.write('fake-ev-537: refused ' + n + ' samples (FAKE_EV_FAIL_ABOVE)\n'); process.exit(1); }
  const o = JSON.parse(fs.readFileSync(path.join(D, TEMPLATE), 'utf8')), s = Math.sqrt(REC_SAMPLES / n);
  o.seed = req.seed; o.samplesRequested = n; o.policy = pol; o.fakeEngine = 'tests/fixtures/m66/fake-engines/fake-ev-537.cjs (synthesised, not a solver)';
  const ph = o.deadline.phasesMs, w = (ph.workEnd - ph.workBegin) * n / REC_SAMPLES; ph.workEnd = ph.workBegin + w; ph.statistics = ph.workEnd; ph.responseBuilt = ph.workEnd + 0.1;
  for (const h of o.hands) {
    h.samples = n; h.seed = req.seed;
    h.stdErr = h.stdErr.map((x) => x * s); h.mixedStdErr *= s;
    h.ci95 = h.ci95.map((c, i) => { const hw = (c[1] - c[0]) / 2 * s; return [h.ev[i] - hw, h.ev[i] + hw]; });
    if (pol === 'averageThenCurrent') { const fb = h.fallbackShare; h.currentShare = fb.map((x) => 0.8 * x); h.fallbackShare = fb.map((x) => 0.2 * x); h.averageShare = fb.map((x) => 1 - x); }
    if (process.env.FAKE_EV_PARTIAL_ABOVE && n > Number(process.env.FAKE_EV_PARTIAL_ABOVE)) h.status = 'partial';
  }
  const fbs = o.hands.flatMap((h) => h.fallbackShare); o.coverage.maxActionFallbackShare = Math.max(...fbs);
  if (pol === 'averageThenCurrent') o.coverage.maxActionCurrentShare = Math.max(...o.hands.flatMap((h) => h.currentShare));
  o.coverage.samplesEvaluated = n;
  process.stdout.write(JSON.stringify(o) + '\n');
}
switch (a[0]) {
  case '--build-id': process.stdout.write('EightMaxBuild=' + BUILD + '\n'); break;
  case '--capabilities': {
    const c = JSON.parse(fs.readFileSync(path.join(D, 'capabilities.json'), 'utf8'));
    c.build = BUILD; if (P === '537') { c.version = '5.37'; c.features.evPolicies = ['average', 'current', 'averageThenCurrent']; c.features.evMaxSamples = Number(process.env.FAKE_EV_MAX || 64000000); }
    process.stdout.write(JSON.stringify(c) + '\n'); break;
  }
  case '--ranges': out('rng-' + k(a[1]) + '-' + k(a[3])); break;
  case '--node': out('nod-' + k(a[1]) + '-' + k(a[3])); break;
  case '--ev': ev(); break;
  default:
    if (/^--/.test(a[0] || '') || a.length < 4) { process.stderr.write('usage: mwcli spec.json iterations threads out.state [memoryMiB] [in.state]\n'); process.exit(2); }
    { const t = 'trn-' + k(a[0]) + '-' + a[1]; out(t); fs.writeFileSync(a[3], 'FAKE-STATE ' + t + '\n'); }
}
