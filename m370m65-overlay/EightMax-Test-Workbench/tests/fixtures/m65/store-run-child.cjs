'use strict';
// 0.37.0 Milestone 6.5 (package P) test helper: runs ONE checkpointed training in this process so the test can kill the whole
// process (an interrupted Workbench). node store-run-child.cjs <storeDir> <specFile> <deals> <chunkDeals> <runId> [real mwcli path]
// Without a real mwcli the fake engine tests/fixtures/m65/fake-train-mwcli.cjs is used (env FAKE_TRAIN_* as given).
// Prints one JSON line per progress event.
const path = require('node:path'), fs = require('node:fs'), crypto = require('node:crypto');
const SS = require('../../../analysis/strategy-store.cjs'), TR = require('../../../analysis/training-runner.cjs'), MB = require('../../../analysis/mwcli-bridge.cjs');
const [storeDir, specFile, deals, chunk, runId, real] = process.argv.slice(2);
const FAKE = path.join(__dirname, 'fake-train-mwcli.cjs');
const prog = real || FAKE, build = real ? null : (process.env.FAKE_TRAIN_BUILD || '536fa4e0000000aa');
async function main() {
  let b = build;
  if (real) { const r = await MB.create({ program: real }).buildId(); b = r.build; }
  const engine = { engineId: real ? 'real' : 'fake', engineVersion: '5.36', build: b, identityVerified: true, label: 'test', resultCompatibleWith: [], canReuse: (x) => x === b,
    programSha256: crypto.createHash('sha256').update(fs.readFileSync(prog)).digest('hex'),
    bridge: (o) => MB.create(Object.assign({}, o, real ? { program: real } : { program: FAKE, runner: process.execPath, programArgsPrefix: [FAKE] })) };
  const store = SS.createStore({ dir: storeDir }), runner = TR.createRunner({ store });
  const h = await runner.start({ engine, specText: fs.readFileSync(specFile, 'utf8'), deals: Number(deals), chunkDeals: Number(chunk), threads: 1, memMiB: 512, runId,
    onProgress: (p) => process.stdout.write(JSON.stringify(p) + '\n') });
  if (!h.ok) { process.stdout.write(JSON.stringify(h) + '\n'); process.exit(1); }
  const r = await h.done; process.stdout.write(JSON.stringify({ final: r.status }) + '\n');
}
main();
