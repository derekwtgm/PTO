'use strict';
// 0.37.0 Milestone 6.4: a FAKE mwcli for the bridge and identity fault tests. It is not a solver and computes nothing.
// Run with process.execPath: node m64-fake-mwcli.cjs <mwcli arguments>. Behaviour from env M64_FAKE_MODE:
//   ok-canned (default)  replays the recorded Linux mwcli stdout of tests/fixtures/m64/bridge-akq-recorded.json
//   crash-signal         dies by SIGSEGV (Windows: exit 0xC0000005)
//   exit-1 | exit-2 | exit-3 | exit-4   mwcli refusal / usage / checkpoint unreadable / save failed
//   hang                 prints nothing and never exits (ignores SIGTERM)
//   hang-with-helper     as hang, after starting a helper process (its pid in M64_FAKE_HELPERFILE): the kill must reach the tree
//   slow-output          prints the canned output in pieces over M64_FAKE_DELAY_MS (default 1500), then exits 0
//   corrupt-json | truncated-json | wrong-schema   broken stdout, exit 0
//   wrong-build          --build-id prints the 5.1 build 7d08acc7eb4577ee; other verbs as ok-canned
//   huge-output          prints M64_FAKE_HUGE_BYTES (default 48 MiB) of valid JSON, exit 0
//   nan-frequencies      non-finite frequencies / EVs (M64_FAKE_NAN_STYLE raw | null | sum)
// M64_FAKE_PIDFILE and M64_FAKE_ARGSFILE (optional) receive the pid and {argv, cwd, mode}.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');

const REC = JSON.parse(fs.readFileSync(path.join(__dirname, 'm64', 'bridge-akq-recorded.json'), 'utf8'));
const mode = process.env.M64_FAKE_MODE || 'ok-canned';
const argv = process.argv.slice(2);
if (process.env.M64_FAKE_PIDFILE) fs.writeFileSync(process.env.M64_FAKE_PIDFILE, String(process.pid));
if (process.env.M64_FAKE_ARGSFILE) fs.writeFileSync(process.env.M64_FAKE_ARGSFILE, JSON.stringify({ argv, cwd: process.cwd(), mode }));

const verb = argv[0] === '--build-id' ? 'buildId' : argv[0] === '--cuda-info' ? 'cudaInfo' : argv[0] === '--state-info' ? 'stateInfo'
  : argv[0] === '--node' ? 'node' : argv[0] === '--ev' ? 'ev' : argv[0] === '--gain' ? 'gain' : (argv.length >= 4 && argv.length <= 6 && argv[0][0] !== '-') ? 'train' : null;
const out = (s) => process.stdout.write(s);
const exitAfterFlush = (code) => process.stdout.write('', () => process.exit(code));

function usage() { process.stderr.write('usage: mwcli spec.json iterations threads out.state [memoryMiB] [in.state]\n'); process.exit(2); }
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

// ok-canned stdout for the verb (train also writes a deterministic fake state file, independent of the thread count)
function canned() {
  if (verb === 'buildId') return REC.stdout.buildId;
  if (verb === 'cudaInfo') return REC.stdout.cudaInfo;
  if (verb === 'stateInfo') {
    const p = argv[1]; let b;
    try { b = fs.readFileSync(p); } catch (e) { return { text: JSON.stringify({ path: p, state: { exists: false } }) + '\n', code: 1 }; }
    const v = JSON.parse(REC.stdout.stateInfo); v.path = p; v.state.bytes = b.length; v.state.sha256 = sha(b);
    return JSON.stringify(v) + '\n';
  }
  if (verb === 'train') {
    const [spec, deals, threads, outState, , inState] = argv;
    if (!/^\d+$/.test(deals) || !/^\d+$/.test(threads)) usage();
    let specText; try { specText = fs.readFileSync(spec); } catch (e) { process.stderr.write('cannot read ' + spec + '\n'); process.exit(2); }
    let prior = 0;
    if (inState !== undefined) {
      if (!fs.existsSync(inState)) { process.stderr.write("error: input checkpoint '" + inState + "' does not exist\n"); process.exit(3); }
      const m = /total=(\d+)/.exec(fs.readFileSync(inState, 'utf8')); if (!m) { process.stderr.write("error: input checkpoint '" + inState + "' was refused (status 400): Invalid native magic\n"); process.exit(1); }
      prior = Number(m[1]);
    }
    // like mwcli: with actionStreams "deal" and batchDeals B the iterations argument counts batches of B deals
    let sp = {}; try { sp = JSON.parse(specText.toString('utf8')); } catch (e) { sp = {}; }
    const B = sp.actionStreams === 'deal' && Number.isInteger(sp.batchDeals) && sp.batchDeals > 1 ? sp.batchDeals : 1;
    const total = prior + Number(deals);
    fs.writeFileSync(outState, 'EIGHTMAX-M64-FAKE-STATE v1 spec=' + sha(specText) + ' total=' + total + '\n');
    const v = JSON.parse(REC.stdout.train);
    v.iterations = total; v.trainingDeals = total * B; v.attemptedDealsThisSession = Number(deals) * B; v.threads = Number(threads);
    if (B > 1) { v.actionStreams = 'deal'; v.batchDeals = B; }
    return JSON.stringify(v) + '\n';
  }
  if (verb === 'node' || verb === 'ev' || verb === 'gain') {
    if (argv.length < 4) usage();
    if (!fs.existsSync(argv[2])) { process.stderr.write('error: No such file or directory\n'); process.exit(1); }
    return REC.stdout[verb];
  }
  return usage();
}

function wrongSchema() {
  switch (verb) {
    case 'buildId': return 'EightMaxBuild: 2e68f567199245a4\n';
    case 'train': return JSON.stringify({ protocol: '1', iterations: -5, wallSeconds: 'fast', cancelled: 'no' }) + '\n';
    case 'node': return JSON.stringify({ engine: 'x', study: {}, node: { kind: 'decision' }, actions: 'none' }) + '\n';
    case 'ev': return JSON.stringify({ engine: 'x', node: { stateId: 3 }, status: 'done', method: 'exact', actions: [], hands: {} }) + '\n';
    case 'gain': return JSON.stringify({ engine: 'x', seats: [{ seat: 'zero', gain: 'big' }] }) + '\n';
    case 'cudaInfo': return JSON.stringify({ available: 'maybe' }) + '\n';
    case 'stateInfo': return JSON.stringify({ path: 7, state: {} }) + '\n';
    default: return '[]\n';
  }
}

function nanOutput() {
  const style = process.env.M64_FAKE_NAN_STYLE || 'raw';
  if (verb === 'node') {
    const v = JSON.parse(REC.stdout.node);
    if (style === 'sum') { v.hands.items[0].average = [0.7, 0.7]; return JSON.stringify(v) + '\n'; }
    if (style === 'null') { v.hands.items[0].average = [null, null]; return JSON.stringify(v) + '\n'; }
    // what printf("%.17g") prints for NaN: not JSON
    return JSON.stringify(v).replace(/"average":\[[^\]]*\]/, '"average":[nan,-nan]') + '\n';
  }
  if (verb === 'ev') { const v = JSON.parse(REC.stdout.ev); v.hands[0].ev = [null, null]; v.hands[0].evBits = [null, null]; return JSON.stringify(v) + '\n'; }
  if (verb === 'train') { canned(); return REC.stdout.train.replace(/"wallSeconds":[0-9.]+/, '"wallSeconds":nan'); }
  const c = canned(); return typeof c === 'string' ? c : c.text;
}

function main() {
  if (!verb) usage();
  switch (mode) {
    case 'crash-signal':
      if (process.platform === 'win32') process.exit(3221225477);
      process.kill(process.pid, 'SIGSEGV'); setInterval(() => {}, 1000); return;
    case 'exit-1': process.stderr.write('error 400: fake refusal (M64_FAKE_MODE=exit-1)\n'); process.exit(1); return;
    case 'exit-2': usage(); return;
    case 'exit-3': process.stderr.write("error: input checkpoint 'fake.state' does not exist\n"); process.exit(3); return;
    case 'exit-4': process.stderr.write("error: cannot write checkpoint 'fake.state': save failed at stage 'create-temp'. The previous file at that path, if any, is unchanged.\n"); process.exit(4); return;
    case 'hang': process.on('SIGTERM', () => {}); setInterval(() => {}, 1 << 30); return;
    case 'hang-with-helper': {
      const h = require('node:child_process').spawn(process.execPath, ['-e', "process.on('SIGTERM', () => {}); setInterval(() => {}, 1 << 30);"], { stdio: 'ignore' });
      if (process.env.M64_FAKE_HELPERFILE) fs.writeFileSync(process.env.M64_FAKE_HELPERFILE, String(h.pid));
      process.on('SIGTERM', () => {}); setInterval(() => {}, 1 << 30); return;
    }
    case 'corrupt-json': out(verb === 'buildId' ? 'EightMaxBuild=zz-not-hex\n' : '{"protocol":1,"iterations":100000,,"rows":}\n'); exitAfterFlush(0); return;
    case 'truncated-json': { const c = canned(), t = typeof c === 'string' ? c : c.text; out(t.slice(0, Math.floor(t.length / 2))); exitAfterFlush(0); return; }
    case 'wrong-schema': out(wrongSchema()); exitAfterFlush(0); return;
    case 'wrong-build': if (verb === 'buildId') { out('EightMaxBuild=7d08acc7eb4577ee\n'); exitAfterFlush(0); return; } break;
    case 'nan-frequencies': out(nanOutput()); exitAfterFlush(0); return;
    case 'huge-output': {
      let left = Number(process.env.M64_FAKE_HUGE_BYTES || 48 * 1024 * 1024); const chunk = 'x'.repeat(65536);
      out('{"pad":"');
      const pump = () => { while (left > 0) { const n = Math.min(left, chunk.length); left -= n; if (!process.stdout.write(chunk.slice(0, n))) { process.stdout.once('drain', pump); return; } } out('"}\n'); exitAfterFlush(0); };
      pump(); return;
    }
    case 'slow-output': {
      const c = canned(), t = typeof c === 'string' ? c : c.text, pieces = 10, delay = Number(process.env.M64_FAKE_DELAY_MS || 1500);
      let i = 0; const step = () => { const a = Math.floor(t.length * i / pieces), b = Math.floor(t.length * (i + 1) / pieces); out(t.slice(a, b)); i++; if (i < pieces) setTimeout(step, delay / pieces); else exitAfterFlush(0); };
      setTimeout(step, delay / pieces); return;
    }
    case 'ok-canned': break;
    default: process.stderr.write('fake mwcli: unknown M64_FAKE_MODE ' + mode + '\n'); process.exit(2); return;
  }
  const c = canned();
  if (typeof c === 'string') { out(c); exitAfterFlush(0); } else { out(c.text); exitAfterFlush(c.code); }
}
main();
