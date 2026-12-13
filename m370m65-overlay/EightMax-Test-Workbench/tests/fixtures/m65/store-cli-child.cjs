'use strict';
// 0.37.0 Milestone 6.5 (package P) test helper: runs the strategy store CLI (tools/strategy-store-0370m65.cjs) in this process with the
// FAKE training engine (tests/fixtures/m65/fake-train-mwcli.cjs, env FAKE_TRAIN_* as given) and the CLI's real signal handlers, so a test
// can send this process (or its whole process group, as a terminal does on Ctrl+C) real signals.
//   node store-cli-child.cjs <CLI arguments...>      exit code = the CLI's
const path = require('node:path'), fs = require('node:fs'), crypto = require('node:crypto');
const MB = require('../../../analysis/mwcli-bridge.cjs'), CLI = require('../../../tools/strategy-store-0370m65.cjs');
const FAKE = path.join(__dirname, 'fake-train-mwcli.cjs'), build = process.env.FAKE_TRAIN_BUILD || '536fa4e0000000aa';
const engine = { engineId: 'fake-aa', engineVersion: '5.36', build, identityVerified: true, label: 'test', resultCompatibleWith: [], canReuse: (x) => x === build,
  programSha256: crypto.createHash('sha256').update(fs.readFileSync(FAKE)).digest('hex'),
  bridge: (o) => MB.create(Object.assign({}, o || {}, { program: FAKE, runner: process.execPath, programArgsPrefix: [FAKE] })) };
// STORE_CLI_EXIT_FILE: the CLI's own exit code is written there when this process exits (a wrapper such as `timeout` may report its own)
if (process.env.STORE_CLI_EXIT_FILE) process.on('exit', (code) => { try { fs.writeFileSync(process.env.STORE_CLI_EXIT_FILE, String(code)); } catch (e) { /* the test reads it */ } });
CLI.main(process.argv.slice(2), { engine, env: {} }).then((c) => { process.exitCode = c; }, (e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 2; });
