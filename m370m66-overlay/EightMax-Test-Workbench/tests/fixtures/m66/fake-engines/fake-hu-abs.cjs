'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.6 TEST FIXTURE - a FAKE engine, NOT a solver (tests/abstraction-0370m66.test.cjs, package H).
 * Everything is the recorded linked heads-up chain of tests/fixtures/m65/hu-chain (fake-hu-chain.sh) except for the TURN-rooted heads-up
 * cfgs (board of 4 cards), whose tree estimate is SYNTHESISED so that the test controls whether a tree fits memory:
 *   --hu-estimate (turn cfg): memMB = FAKE_ABS_UNIT x (number of size tokens over every bet / raise list) x maxBets (a FAKE size measure
 *                 that falls with every abstraction level; not the solver's estimate)
 *   --hu-solve (turn cfg): refuses like 5.36 when its memoryMiB= argument is below that estimate ("error: memory: ... above memMiB=");
 *                 a turn cfg that is not the recorded one (an abstracted tree) is refused with "fake-hu-abs: not recorded" (exit 1) - the
 *                 test checks what the Workbench sent, not a solve - UNLESS FAKE_ABS_SOLVE_AS names a recorded cfg key (16 hex): then the
 *                 FAKE answers the abstracted tree with the RECORDED solve of that (exact) cfg and writes a solution placeholder keyed to it,
 *                 so the later --hu-node / --hu-check64 calls replay the recorded exact-tree answers. This is NOT a solve of the abstracted
 *                 tree: it only lets the test drive the analyzer's SUCCESS path (label, result class approximate-abstracted, range
 *                 propagation and the hero node on an abstracted stage).
 * FAKE_ABS_GUARD (env, MiB): a FAKE engine allocation guard lower than memoryMiB= (as a caller's own EIGHTMAX_MEMORY_MIB): a turn tree
 *                 above it is refused with the engine's guard message.
 * FAKE_ABS_LOG (env): one JSON line per heads-up call {verb, board, sizes, maxBets, memMB, memoryMiB}.
 * Started by the POSIX wrapper tests/fixtures/m65/fake-engines/fake-hu-abs.sh (FAKE_ABS_NODE = the node binary); exit 99 = "not mine":
 * the wrapper then runs fake-hu-chain.sh with the same arguments. */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const a = process.argv.slice(2), unit = Number(process.env.FAKE_ABS_UNIT || '1');
const delegate = () => process.exit(99);   // the wrapper then runs fake-hu-chain.sh with the same arguments (no process is started here)
const log = (o) => { if (process.env.FAKE_ABS_LOG) fs.appendFileSync(process.env.FAKE_ABS_LOG, JSON.stringify(o) + '\n'); };
const sizeOf = (cfg) => { let n = 0; for (const w of ['bet', 'raise']) for (const st of cfg.sizes[w]) for (const l of st) n += String(l).split(/[ ,;\t]+/).filter((x) => x.length).length; return unit * n * (cfg.maxBets || 3); };
if (a[0] !== '--hu-estimate' && a[0] !== '--hu-solve') delegate();
const cfg = JSON.parse(fs.readFileSync(a[1], 'utf8'));
if (!(Array.isArray(cfg.board) && cfg.board.length === 4)) delegate();
const mem = sizeOf(cfg), arg = (k) => { const x = a.find((y) => y.startsWith(k + '=')); return x ? Number(x.slice(k.length + 1)) : null; };
log({ verb: a[0], board: cfg.board, sizes: cfg.sizes, maxBets: cfg.maxBets, memMB: mem, memoryMiB: arg('memoryMiB') });
if (a[0] === '--hu-estimate') {
  process.stdout.write(JSON.stringify({ format: 'eightmax-hu-estimate', stats: { nodes: 100, decisions: 40, chance: 1, terminals: 59, combos: [1000, 1000], floats: Math.round(mem * 262144), boards: 48, compressed: false, memMB: mem, threads: 1 }, core: 'gen', fake: 'fake-hu-abs' }) + '\n');
  process.exit(0);
}
const M = arg('memoryMiB');
if (M !== null && M < mem) { process.stderr.write('error: memory: this solve needs an estimated ' + mem + ' MiB (--hu-estimate stats.memMB), above memMiB=' + M + '; nothing was allocated\n'); process.exit(1); }
const recorded = fs.existsSync(path.join(process.env.FIX_DIR || path.join(__dirname, '..', '..', 'm65', 'hu-chain'), 'hus-' + crypto.createHash('sha256').update(fs.readFileSync(a[1])).digest('hex').slice(0, 16) + '.out'));
const G = Number(process.env.FAKE_ABS_GUARD || '0');   // a FAKE engine allocation guard (EIGHTMAX_MEMORY_MIB below memoryMiB=)
if (G > 0 && mem > G) { process.stderr.write('error: solve needs an estimated ' + mem + ' MiB, exceeds EIGHTMAX_MEMORY_MIB limit ' + G + ' MiB (fake guard); nothing was allocated\n'); process.exit(1); }
const as = process.env.FAKE_ABS_SOLVE_AS || '';
if (!recorded && /^[0-9a-f]{16}$/.test(as)) {
  const D = process.env.FIX_DIR || path.join(__dirname, '..', '..', 'm65', 'hu-chain');
  process.stdout.write(fs.readFileSync(path.join(D, 'hus-' + as + '.out')));
  fs.writeFileSync(a[2], 'FAKE-HUSOL cfg=' + as + '\n');
  log({ verb: 'fake-solve-as', board: cfg.board, as });
  process.exit(0);
}
if (!recorded) { process.stderr.write('fake-hu-abs: not recorded (an abstracted turn tree; the test checks what was sent)\n'); process.exit(1); }
delegate();
