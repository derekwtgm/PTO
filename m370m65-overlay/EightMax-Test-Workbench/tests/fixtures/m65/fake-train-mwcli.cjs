'use strict';
// 0.37.0 Milestone 6.5 (package P): a FAKE mwcli for the strategy store and training runner tests. It is not a solver.
// Run with process.execPath: node fake-train-mwcli.cjs <mwcli arguments>.
//   --build-id                       prints EightMaxBuild=<FAKE_TRAIN_BUILD or 536fa4e0000000aa>
//   spec ITER THREADS out [mem] [in] "trains": the state is a hash chain over every deal (prior deals from in.state, B = batchDeals
//                                    for actionStreams deal), so chunked and resumed runs give the same bytes as one run of the total
// Env: FAKE_TRAIN_MS_PER_K   sleep this many ms per 1000 deals (the out file is written in two halves around the sleep: a partial file)
//      FAKE_TRAIN_HELPER=1   starts a helper child (sleeps) so a cancel must kill the process tree; pids appended to FAKE_TRAIN_PIDS
//      FAKE_TRAIN_FAIL_AT=D  exit 4 (save failed) when the total after this call would reach D deals
const fs = require('node:fs'), crypto = require('node:crypto'), cp = require('node:child_process');
const argv = process.argv.slice(2);
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
if (argv[0] === '--build-id') { process.stdout.write('EightMaxBuild=' + (process.env.FAKE_TRAIN_BUILD || '536fa4e0000000aa') + '\n'); process.exit(0); }
if (argv.length < 4 || argv[0].startsWith('-')) { process.stderr.write('usage: mwcli spec.json iterations threads out.state [memoryMiB] [in.state]\n'); process.exit(2); }
const [specFile, iters, threads, out, , inState] = argv;
const pidsFile = process.env.FAKE_TRAIN_PIDS;
if (pidsFile) fs.appendFileSync(pidsFile, process.pid + '\n');
let helper = null;
if (process.env.FAKE_TRAIN_HELPER === '1') {
  const h = helper = cp.spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  if (pidsFile) fs.appendFileSync(pidsFile, h.pid + '\n');
}
const specText = fs.readFileSync(specFile, 'utf8'), spec = JSON.parse(specText);
const B = spec.actionStreams === 'deal' && Number.isInteger(spec.batchDeals) && spec.batchDeals > 1 ? spec.batchDeals : 1;
let prior = 0, h = sha(specText);
if (inState !== undefined) {
  if (!fs.existsSync(inState)) { process.stderr.write("error: input checkpoint '" + inState + "' does not exist\n"); process.exit(3); }
  const m = /^EMFAKE1 deals=(\d+) h=([0-9a-f]{64})\n/.exec(fs.readFileSync(inState, 'latin1'));
  if (!m) { process.stderr.write("error: input checkpoint '" + inState + "' was refused: Invalid native magic\n"); process.exit(1); }
  prior = Number(m[1]); h = m[2];
}
const add = Number(iters) * B, total = prior + add;
if (process.env.FAKE_TRAIN_FAIL_AT && total >= Number(process.env.FAKE_TRAIN_FAIL_AT)) { process.stderr.write('error: cannot save the state (fake)\n'); process.exit(4); }
const t0 = Date.now();
for (let d = prior + 1; d <= total; d++) h = sha(h + ':' + d);
const head = 'EMFAKE1 deals=' + total + ' h=' + h + '\n', pad = Buffer.alloc(32768);
for (let i = 0; i < pad.length; i += 32) Buffer.from(sha(h + i), 'hex').copy(pad, i);
const fd = fs.openSync(out, 'w');
fs.writeSync(fd, head); fs.writeSync(fd, pad.subarray(0, 16384));
const ms = Number(process.env.FAKE_TRAIN_MS_PER_K || 0) * add / 1000;
if (ms > 0) sleep(ms);
fs.writeSync(fd, pad.subarray(16384)); fs.closeSync(fd);
const v = { protocol: 1, specProtocol: spec.protocol, algorithm: 'external', actionStreams: B > 1 ? 'deal' : 'shared', iterations: total / B, trainingDeals: total, rows: 100, states: 10, tableMiB: 0.1,
  trainer: { estimator: 'fake' }, threads: Math.max(1, Math.min(Number(threads), 2)), wallSeconds: (Date.now() - t0) / 1000, processPeakRssMiB: 12.5, cancelled: false, attemptedDealsThisSession: add };
if (helper) helper.kill('SIGKILL');   // a normal end stops the helper; only a kill of the tree leaves it to the bridge
process.stdout.write(JSON.stringify(v) + '\n', () => process.exit(0));
