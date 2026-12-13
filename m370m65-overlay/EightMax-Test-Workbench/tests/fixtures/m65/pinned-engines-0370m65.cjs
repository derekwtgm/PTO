'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.5 TEST FIXTURE: the engine programs and test programs that the isolation and release tests
// accept, pinned HERE in the tests. They are never taken from solvers/TRUSTED-ENGINES.json alone: the trust store and the manifests are
// data files that the shipped tools (tools/engine-manifest-0370m65.cjs, tools/trusted-engines-0370m65.cjs) write, so a program accepted
// only because the trust store names it would certify itself. Used by tests/isolation-0370m4, isolation-0370m64, isolation-0370m65,
// release-0370m64 and engine-manager-0370m65.
//
// Adding an engine to the package (for example eightmax-5.36) is a reviewed test change: add its engineId with the SHA-256 of its
// ENGINE-MANIFEST.json, its program path and the program SHA-256, taken from its release record. Until then the tests refuse it.
const ENGINES = Object.freeze({
  'eightmax-5.35': Object.freeze({
    manifestSha256: '7d17eb05171a5abbc93561adc6bb51d5277e7ee29826daf7c32ee9720844adeb',
    program: 'solvers/eightmax-5.35/mwcli.exe', programSha256: '621f81b13ddfd69b30ad144f3a6f83dabadb167b578ef6352e1704f6cf43a841', status: 'legacy' }),
  // the 5.1 rollback: its manifest lists native/mwcli.exe relative to the application folder (byte-identical since Milestone 6.3)
  'eightmax-5.1-rollback': Object.freeze({
    manifestSha256: '7187afa1c7491887fac78445d2bcd47e644ed9a9e95c2789b911642324d1d0f6',
    program: 'native/mwcli.exe', programSha256: 'b3e675bfe2ae231e7d637de07886af6b511905d5225db96fe12ce2c3ccab2f72', status: 'rollback' }),
});
// the Windows fake engine (design 2.5): the reproducible mingw build of fake-engine.c (x86_64-w64-mingw32-gcc -O2 -s -Wl,--no-insert-timestamp)
const WIN_FAKE = Object.freeze({ path: 'tests/fixtures/m65/fake-engines/win/fake-engine.exe', sha256: 'c15d06fc370d2ec95795c2aeff64788ea65729ea7bd3ca92792e4725744cb35c' });

/** Map program path (application-relative, '/') -> pinned SHA-256 of every pinned engine program. */
function programs() { return new Map(Object.values(ENGINES).map((e) => [e.program, e.programSha256])); }
/** Problems of a parsed trust store against the pins: every entry must be a pinned engineId with the pinned manifest and program SHA-256. */
function trustProblems(trust) {
  const p = [];
  for (const e of (trust && Array.isArray(trust.engines) ? trust.engines : [])) {
    const pin = Object.prototype.hasOwnProperty.call(ENGINES, e.engineId) ? ENGINES[e.engineId] : null;
    if (!pin) { p.push(e.engineId + ' is not a pinned engine (tests/fixtures/m65/pinned-engines-0370m65.cjs)'); continue; }
    if (e.manifestSha256 !== pin.manifestSha256) p.push(e.engineId + ': manifestSha256 ' + e.manifestSha256 + ' is not the pinned ' + pin.manifestSha256);
    if (e.programSha256 !== pin.programSha256) p.push(e.engineId + ': programSha256 ' + e.programSha256 + ' is not the pinned ' + pin.programSha256);
  }
  return p;
}

module.exports = Object.freeze({ ENGINES, WIN_FAKE, programs, trustProblems });
