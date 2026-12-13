'use strict';
// EightMax Test Workbench 0.37.0 Milestone 6.5 (package M): the performance tools and the measured hardware rule.
//  - analysis/hardware-rule-0370m65.cjs: Amdahl fit, knee, recommend under configurable limits, deriveRule from a sweep report, rule text
//  - tools/perf-common-0370m65.cjs: timing label (the TIMING RULE), distances, options
//  - tools/thread-sweep-0370m65.cjs: summaries (speed-up from clean timings only, OVERSUBSCRIBED), reproducibility, options, Markdown
//  - tools/gpu-bench-0370m65.cjs: equity cases, the independent JavaScript enumeration, CPU-only defaults
//  - real engines (skip without them): a small sweep (threads 1 and 2), a small memory benchmark and the GPU bench on the CPU paths
// Real runs use at most 2 threads and 1024 MiB; their work bases are deleted by the tools.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const ROOT = path.join(__dirname, '..');
const HW = require('../analysis/hardware-rule-0370m65.cjs'), PC = require('../tools/perf-common-0370m65.cjs');
const TS = require('../tools/thread-sweep-0370m65.cjs'), GB = require('../tools/gpu-bench-0370m65.cjs'), MBENCH = require('../tools/memory-bench-0370m65.cjs');

const M36 = process.env.EIGHTMAX_M65_MWCLI && path.isAbsolute(process.env.EIGHTMAX_M65_MWCLI) && fs.existsSync(process.env.EIGHTMAX_M65_MWCLI) ? process.env.EIGHTMAX_M65_MWCLI : null;
const M35 = process.env.EIGHTMAX_M64_MWCLI && path.isAbsolute(process.env.EIGHTMAX_M64_MWCLI) && fs.existsSync(process.env.EIGHTMAX_M64_MWCLI) ? process.env.EIGHTMAX_M64_MWCLI : null;
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));
const near = (a, b, t) => Math.abs(a - b) <= (t || 1e-9);

test('M6.5 M: the rule in force rests on the measured PC point only; the 6.4 PC timing has no load evidence (M1-R1, M1-R2)', () => {
  // the PC figures of Milestone 6.4, read from the evidence in the tree (deal stream batch 8, 500k deals, 1 and 2 threads)
  const pc = JSON.parse(fs.readFileSync(path.join(ROOT, 'evidence/0.37.0-m65/perf/pc-6.4/performance.json'), 'utf8'));
  assert.equal(pc.machine.cpuModel, '13th Gen Intel(R) Core(TM) i7-13700F'); assert.equal(pc.machine.logicalCpus, 24);
  // Windows: os.loadavg() is always [0, 0, 0], so the recorded load average is NOT evidence of a quiet machine (review finding M1-R2)
  assert.equal(pc.machine.platform, 'win32'); assert.match(HW.MEASURED.batch8[0].loadEvidence, /^none/); assert.equal(HW.MEASURED.batch8[0].runs, 1);
  const w = (t) => pc.training.filter((x) => x.label === 'default menus, deal stream, batch 8, 500,000 deals, threads ' + t);
  assert.equal(w(1).length, 1, 'one run at 1 thread'); assert.equal(w(2).length, 1, 'one run at 2 threads');
  assert.equal(w(2)[0].updatesByThreads['2'], 62368, 'the 2-thread run really ran its batches on 2 threads');
  assert.equal(HW.MEASURED.batch8[0].threads, 2); assert.ok(near(HW.MEASURED.batch8[0].speedup, w(1)[0].mwcliWallSeconds / w(2)[0].mwcliWallSeconds, 1e-12));
  assert.ok(fs.existsSync(path.join(ROOT, HW.MEASURED.batch8[0].evidence.split(' ')[0])));
  // the clean 2-thread point of the fix-pass development sweep (median of 2 clean runs per count, most batches at 2 threads)
  const dev = JSON.parse(fs.readFileSync(path.join(ROOT, 'evidence/0.37.0-m65/perf/dev-linux/thread-sweep-3.json'), 'utf8'));
  const s1 = dev.summary.find((x) => x.engine === '5.36' && x.config === 'deal8' && x.threads === 1), s2 = dev.summary.find((x) => x.engine === '5.36' && x.config === 'deal8' && x.threads === 2);
  const s4 = dev.summary.find((x) => x.engine === '5.36' && x.config === 'deal8' && x.threads === 4);
  assert.equal(s1.timing, 'clean'); assert.equal(s2.timing, 'clean'); assert.ok(s2.shareAtRequested > 0.9); assert.ok(s4.shareAtRequested < 0.5, 'the 4-thread runs ran on 2 threads: no 4-thread point');
  assert.equal(HW.MEASURED.batch8[1].threads, 2); assert.ok(near(HW.MEASURED.batch8[1].speedup, s1.wallSecondsClean / s2.wallSecondsClean, 1e-9)); assert.equal(HW.MEASURED.batch8[1].runs, s2.cleanRuns);
  assert.ok(fs.existsSync(path.join(ROOT, HW.MEASURED.batch8[1].evidence.split(' ')[0])));
  assert.equal(HW.deriveRule(dev).choiceOnThisMachine, 2); assert.equal(HW.deriveRule(dev).cleanPoints, 1); assert.equal(HW.deriveRule(dev).rule.provisional, true);
  assert.equal(HW.RULE.version, 2); assert.equal(HW.RULE.threadsShared, 1); assert.equal(HW.RULE.batchDeals, 8); assert.equal(HW.RULE.provisional, true); assert.equal(HW.RULE.serialFraction, undefined, 'no Amdahl parameter in the rule');
  assert.ok(Object.isFrozen(HW) && Object.isFrozen(HW.RULE) && Object.isFrozen(HW.MEASURED));
  // the Amdahl model is kept as a labelled prediction only
  assert.equal(HW.amdahlFit([]), null);
  assert.ok(near(HW.amdahlFit([{ threads: 2, speedup: 1 / (0.25 + 0.75 / 2) }, { threads: 4, speedup: 1 / (0.25 + 0.75 / 4) }]), 0.25, 1e-12));
  assert.equal(HW.kneeThreads(0.25, 0.5), 5); assert.equal(HW.kneeThreads(1, 0.5), 1); assert.equal(HW.kneeThreads(null, 0.5), 1);
});

test('M6.5 M: useful thread counts follow the engine\'s deal shares (a batch of 8: 1, 2, 3, 4, 8; never 5..7)', () => {
  assert.deepEqual(HW.usefulThreads(8), [1, 2, 3, 4, 8]); assert.deepEqual(HW.usefulThreads(16), [1, 2, 3, 4, 6, 8, 16]); assert.deepEqual(HW.usefulThreads(8, 6), [1, 2, 3, 4]); assert.deepEqual(HW.usefulThreads(1), [1]);
  // the engine's contiguous shares (DealQueue: deals * t / parts): the longest share of 8 deals on T threads
  const longest = (B, T) => Math.max(...Array.from({ length: T }, (_, t) => Math.floor(B * (t + 1) / T) - Math.floor(B * t / T)));
  for (const T of [5, 6, 7]) assert.equal(longest(8, T), longest(8, 4), T + ' threads leave a 2-deal share as 4 do');
  for (const T of HW.usefulThreads(8).slice(1)) assert.ok(longest(8, T) < longest(8, T - 1) || T === 1);
});

test('M6.5 M: recommend - only MEASURED useful thread counts; the target PC; limits; memory capped at 16384 in both cases (M1-R1, M1-R11)', () => {
  const pc = HW.recommend({ logicalProcessors: 24, availableMemoryMiB: 12000 }, {});
  assert.deepEqual([pc.threadsShared, pc.threadsDeal, pc.batchDeals, pc.memMiB], [1, 2, 8, 6000]); assert.equal(pc.provisional, true); assert.deepEqual(pc.cappedBy, []); assert.equal(pc.measured, true);
  assert.equal(pc.measuredSpeedup, 1.523, 'two machines at 2 threads: the lower figure'); assert.match(pc.limitedBy, /largest measured useful thread count \(2 threads: 1\.523x measured, Xeon development machine/);
  assert.match(pc.basis, /a count never measured is never recommended/); assert.match(pc.basis, /no load evidence|load evidence: none/); assert.match(pc.basis, /Provisional until the PC thread sweep/); assert.doesNotMatch(pc.basis, /knee|Amdahl/);
  assert.equal(HW.recommend({ logicalProcessors: 4, availableMemoryMiB: 14000 }, {}).threadsDeal, 2, 'a 4-CPU machine: 2 (the only measured count)');
  const one = HW.recommend({ logicalProcessors: 1, availableMemoryMiB: 1000 }, {}); assert.equal(one.threadsDeal, 1); assert.equal(one.limitedBy, '1 logical processor');
  assert.equal(HW.recommend({}, {}).threadsDeal, 1, 'unknown processors: 1 thread');
  const capped = HW.recommend({ logicalProcessors: 24, availableMemoryMiB: 40000 }, { maxThreads: 1, memCapMiB: 4096 });
  assert.equal(capped.threadsDeal, 1); assert.equal(capped.memMiB, 4096); assert.deepEqual(capped.cappedBy, ['maxThreads 1', 'memCapMiB 4096']); assert.deepEqual(capped.uncapped, { threadsDeal: 2, memMiB: 16384 });
  assert.match(capped.limitedBy, /configured maximum of 1 thread/);
  assert.equal(HW.recommend({ logicalProcessors: 8, availableMemoryMiB: 9000, engineMemoryMiB: 3000 }, {}).memMiB, 3000, 'the engine\'s own memoryMiB is used when given');
  const big = HW.recommend({ logicalProcessors: 8, availableMemoryMiB: 90000, engineMemoryMiB: 45000 }, {}); assert.equal(big.memMiB, 16384, 'the engine figure is capped at 16384 too'); assert.equal(big.uncapped.memMiB, 16384);
  assert.equal(HW.recommend({ logicalProcessors: 8 }, { memCapMiB: 2048 }).memMiB, 2048);
  // another rule (e.g. one derived by the PC sweep): measured points decide; unmeasured and not useful counts never do
  const pts = (o) => Object.entries(o).map(([t, sp]) => ({ threads: Number(t), speedup: sp, machine: 'test' }));
  const R = (o, extra) => Object.assign({}, HW.RULE, { points: pts(o) }, extra || {});
  assert.equal(HW.recommend({ logicalProcessors: 24 }, {}, R({ 2: 1.7, 4: 2.6, 8: 3.0 })).threadsDeal, 4, '8 threads: 3.0x / 8 < 0.5');
  assert.equal(HW.recommend({ logicalProcessors: 24 }, {}, R({ 2: 1.7, 4: 2.6, 8: 4.4 })).threadsDeal, 8);
  assert.equal(HW.recommend({ logicalProcessors: 24 }, {}, R({ 2: 1.7, 4: 1.72 })).threadsDeal, 2, 'under 3 % faster: the smaller count');
  assert.equal(HW.recommend({ logicalProcessors: 24 }, {}, R({ 2: 1.7, 5: 2.9, 6: 3.1 })).threadsDeal, 2, '5 and 6 are not useful for a batch of 8');
  assert.equal(HW.recommend({ logicalProcessors: 24 }, {}, R({ 2: 0.9 })).threadsDeal, 1, 'no gain: 1 thread');
  assert.equal(HW.recommend({ logicalProcessors: 3 }, {}, R({ 2: 1.7, 4: 2.6 })).threadsDeal, 2, 'never more than the logical processors');
  assert.equal(HW.recommend({ logicalProcessors: 24 }, { maxThreads: 3 }, R({ 2: 1.7, 4: 2.6 })).threadsDeal, 2, 'capped: the best measured count within the cap');
  assert.equal(HW.recommend({ logicalProcessors: 24 }, {}, R({ 2: 1.6, 4: 2.8 }, { points: pts({ 2: 1.6, 4: 2.8 }).concat([{ threads: 4, speedup: 1.5, machine: 'other' }]) })).threadsDeal, 2, 'two machines at 4 threads: the lower figure counts');
  const x = HW.recommend({ logicalProcessors: 24, availableMemoryMiB: 8000 }, {}, R({ 2: 1.9, 4: 3.6, 8: 6.5, 16: 9 }, { batchDeals: 16, provisional: false }));
  assert.equal(x.threadsDeal, 16); assert.equal(x.batchDeals, 16); assert.equal(x.provisional, false); assert.doesNotMatch(x.basis, /Provisional/);
});

test('M6.5 M: deriveRule - clean batch-8 points with most updates at the count join the PC point; under-load, oversubscribed and mostly-fewer-thread timings do not', () => {
  const row = (config, threads, speedup, clean, over, share) => ({ engine: '5.36', config, stream: config === 'shared' ? 'shared' : 'deal', batchDeals: config === 'shared' ? 1 : Number(config.slice(4)), threads,
    oversubscribed: !!over, speedup, speedupClean: clean && !over ? speedup : null, usableForScaling: clean && !over, timing: over ? 'OVERSUBSCRIBED' : clean ? 'clean' : 'under load', cleanRuns: 2,
    maxThreadsInUpdate: config === 'shared' ? [1] : [threads], shareAtRequested: config === 'shared' ? null : share === undefined ? 1 : share });
  const rep = { machine: { cpuModel: 'test cpu', logicalCpus: 4, platform: 'linux' }, parameters: { threads: [1, 2, 4, 6, 8] }, summary: [row('shared', 1, 1, true), row('shared', 2, 1.01, true), row('deal8', 1, 1, true), row('deal8', 2, 1.7, true), row('deal8', 4, 2.5, true),
    row('deal8', 6, 2.6, true, true), row('deal16', 2, 1.9, false), row('deal16', 4, 2.9, true, false, 0.2)], streamsCompared: [{ config: 'shared', equalDeals: { distance: 0.1 } }, { config: 'deal8', equalDeals: { distance: 0.12 } }] };
  const d = HW.deriveRule(rep);
  assert.equal(d.engine, '5.36'); assert.equal(d.sharedOneThread, true); assert.equal(d.cleanPoints, 2);
  assert.deepEqual(d.perBatch['8'].points.map((p) => p.threads), [2, 4], 'the oversubscribed 6-thread timing is not a point');
  assert.deepEqual(d.perBatch['16'].points, [], 'an under-load timing and a run with 20 % of the updates at 4 threads are not points'); assert.equal(d.rejectedPoints.length, 1); assert.match(d.rejectedPoints[0].reason, /0\.2 of the updates/);
  assert.equal(d.points.length, HW.RULE.points.length + 2, 'the rule\'s points + 2 clean points'); assert.equal(d.choiceOnThisMachine, 4); assert.equal(d.rule.provisional, false, 'every useful swept count within the 4 CPUs (2, 4) measured cleanly');
  assert.equal(HW.recommend({ logicalProcessors: 24 }, {}, d.rule).threadsDeal, 4, 'PC: 4 threads from the 4-core point, the 2-thread figure the lower of the two machines');
  assert.match(d.text, /4 threads 2\.5x/); assert.ok(d.perBatch['8'].predictionOnly && /never used/.test(d.perBatch['8'].predictionOnly.note));
  assert.equal(d.distanceAtEqualDeals['8'], 0.12); assert.equal(d.distanceAtEqualDeals.shared, 0.1);
  const none = HW.deriveRule({ machine: {}, summary: [row('deal8', 2, 1.7, false)] }); assert.equal(none.cleanPoints, 0); assert.match(none.note, /NOT MEASURED CLEANLY/); assert.equal(none.rule.provisional, true);
  assert.equal(HW.recommend({ logicalProcessors: 24 }, {}, none.rule).threadsDeal, 2);
  assert.equal(HW.deriveRule(null), null);
  // an older report (threadsUsed, no shareAtRequested) is still read
  const old = HW.deriveRule({ machine: {}, summary: [Object.assign(row('deal8', 2, 1.7, true), { maxThreadsInUpdate: undefined, threadsUsed: [2], shareAtRequested: undefined })] }); assert.equal(old.cleanPoints, 1);
});

test('M6.5 M: service hardware advice - the measured rule under the service maximum and hardwareLimits, uncapped and cappedBy (M1-R4)', async () => {
  const J = require('../analysis/service-0370m65.cjs'), S = require('../analysis/service.cjs');
  const pcHw = { format: 'eightmax-hardware', logicalProcessors: 24, physicalMemoryMiB: 16225, availableMemoryMiB: 12000, recommended: { threadsShared: 1, threadsDeal: 8, batchDeals: 8, memoryMiB: 6000 }, basis: 'engine heuristic' };
  const wb = { logicalProcessors: 4, freeMemoryMiB: 9000 };
  // the default service maximum (threads 2, memMiB 2048) caps the advice
  let h = J.hardwareRecommendation(pcHw, wb, S.DEFAULT_MAX_LIMITS, {});
  assert.deepEqual([h.recommendation.threadsDeal, h.recommendation.memMiB], [2, 2048]); assert.deepEqual(h.recommendation.uncapped, { threadsDeal: 2, memMiB: 6000 });
  assert.deepEqual(h.recommendation.cappedBy, ['memCapMiB 2048 (service maximum memMiB)']); assert.equal(h.recommendation.cappedByService, true);
  assert.deepEqual(h.engineRecommendation, Object.assign({}, pcHw.recommended, { basis: 'engine heuristic' }), 'the engine\'s own suggestion is kept beside it');
  // a raised service maximum (serve --max-threads 16 --max-mem-mib 8192) and hardwareLimits (serve --hw-max-threads 1)
  h = J.hardwareRecommendation(pcHw, wb, { threads: 16, memMiB: 8192 }, {}); assert.deepEqual([h.recommendation.threadsDeal, h.recommendation.memMiB, h.recommendation.cappedBy.length], [2, 6000, 0]);
  h = J.hardwareRecommendation(pcHw, wb, { threads: 16, memMiB: 8192 }, { maxThreads: 1, memCapMiB: 3000 });
  assert.deepEqual([h.recommendation.threadsDeal, h.recommendation.memMiB], [1, 3000]); assert.deepEqual(h.recommendation.cappedBy, ['maxThreads 1 (hardwareLimits.maxThreads)', 'memCapMiB 3000 (hardwareLimits.memCapMiB)']);
  h = J.hardwareRecommendation(pcHw, wb, { threads: 2, memMiB: 2048 }, { maxThreads: 16, memCapMiB: 9000 }); assert.deepEqual(h.recommendation.limits, { maxThreads: 2, memCapMiB: 2048 }, 'hardwareLimits never raise the service maximum');
  // 5.35 (no --hardware): this computer's figures
  h = J.hardwareRecommendation(null, wb, { threads: 16, memMiB: 8192 }, {}, 'engine-feature-missing'); assert.equal(h.engineRecommendation, null); assert.equal(h.recommendation.memMiB, 4500); assert.match(h.recommendation.source, /engine-feature-missing/);
  // end to end without a listener: createService65 passes cfg.hardwareLimits to the 6.5 jobs (service.cjs), the hardware path answers
  const dir = tmp('m65-hw-svc-');
  try {
    const engine = { engineId: 'eightmax-5.36', engineVersion: '5.36', capabilities: { features: { gpu: { training: false } } }, summary: () => ({ engineId: 'eightmax-5.36', build: '0000000000000000', programSha256: 'p', manifestSha256: 'm' }),
      bridge: () => ({ cudaInfo: async () => ({ ok: false, code: 'cuda-unavailable', message: 'mock' }) }), has: () => true, compatible: () => ({ ok: true, missing: [] }) };
    const mgr = { config: { dataDir: dir }, verify: async () => ({ ok: true, engine }), current: async () => ({ ok: true, engine }), hardware: async () => ({ ok: true, hardware: pcHw }), list: async () => ({ ok: true, engines: [] }) };
    const svc = S.createService65({ engineManager: mgr, dataDir: dir, workBase: dir, maxLimits: { threads: 16, memMiB: 8192 }, hardwareLimits: { maxThreads: 1 }, hardwareCacheMs: 0 });
    const r = await svc.jobs65.handle('hardware', 'GET', null, new URLSearchParams(''));
    assert.equal(r.status, 200, JSON.stringify(r.body)); const b = r.body;
    assert.deepEqual([b.recommendation.threadsDeal, b.recommendation.memMiB, b.recommendation.batchDeals, b.recommendation.threadsShared], [1, 6000, 8, 1]);
    assert.deepEqual(b.recommendation.cappedBy, ['maxThreads 1 (hardwareLimits.maxThreads)']); assert.equal(b.engineRecommendation.threadsDeal, 8); assert.equal(b.recommendation.provisional, true);
    assert.equal(svc.port(), null, 'nothing listens');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('M6.5 M: the timing rule labels timings under load; distances; options', () => {
  const c = (l, b) => ({ loadAvg1: l, busyCores: b });
  assert.equal(PC.timingLabel(c(0.2, 0.1), c(1.1, 1), 1, 4).label, 'clean');
  assert.equal(PC.timingLabel(c(1.6, 0.1), c(1.1, 1), 1, 4).label, 'under load');
  assert.equal(PC.timingLabel(c(0.2, 0.1), c(4.2, 1), 2, 4).label, 'under load', 'load after the run beyond its own 2 threads by more than 1.5');
  assert.equal(PC.timingLabel(c(0.2, 0.1), c(4.2, 1), 4, 4).label, 'clean', 'its own 4 threads');
  assert.equal(PC.timingLabel(c(0.2, 2), c(1, 1), 1, 4).label, 'under load', 'other work busy on 2 CPUs');
  assert.equal(PC.timingLabel(c(null, 0.2), c(null, 1), 1, 24).label, 'clean', 'Windows: no load average, busy share only');
  // other work DURING the run (all busy CPUs minus the run's own CPU time) and a cool-down that did not reach the limit (review finding M1-R6)
  assert.equal(PC.timingLabel(c(0.2, 0.1), c(1.1, 1), 1, 4, 1.5, { otherBusyCores: 1.8 }).label, 'under load');
  assert.equal(PC.timingLabel(c(0.2, 0.1), c(1.1, 1), 1, 4, 1.5, { otherBusyCores: 0.3 }).label, 'clean');
  assert.match(PC.timingLabel(Object.assign(c(2.1, 0.1), { cooldown: { quiet: false, waitedMs: 120000 } }), c(1, 1), 1, 4).reasons[0], /cool-down of 120 s did not reach it/);
  assert.equal(PC.busySeconds({ idle: 1000, total: 4000 }, { idle: 2000, total: 8000 }), 3, '(4000 - 1000) ms busy');
  const node = (avs, reach) => ({ hands: { items: avs.map((a, i) => ({ i, average: a, reach: reach ? reach[i] : 1 })) } });
  const ref = node([[1, 0], [0.5, 0.5], [0, 1]], [1, 1, 0]);
  assert.ok(near(PC.nodeDistance(node([[0, 1], [0.5, 0.5], [1, 0]]), ref).mean, 0.5), 'weights = reference reach; the unreached hand does not count');
  assert.ok(near(PC.uniformDistance(ref), 0.25)); assert.equal(PC.nodeDistance(node([[1, 0]]), ref), null, 'different ranges: no distance');
  assert.deepEqual(PC.parseArgs(['--threads', '1,2', '--no-quality', '--ref-mem-mib', '4096'], ['noQuality']), { threads: '1,2', noQuality: true, refMemMib: '4096' });
  assert.deepEqual(PC.intList('1, 2,x,4', []), [1, 2, 4]);
  assert.throws(() => TS.optionsFrom(['--threads', '1']), /--out DIR is required/);
  assert.throws(() => TS.optionsFrom(['--out', path.join(ROOT, 'x')]), /outside the application folder/);
  assert.throws(() => TS.optionsFrom(['--out', '/tmp/x', '--batches', '1']), /--batches/);
  const o = TS.optionsFrom(['--out', '/tmp/x', '--threads', '1,2,4,6,8,12,16,24']); assert.deepEqual(o.threads, [1, 2, 4, 6, 8, 12, 16, 24]); assert.deepEqual(o.batches, [8, 16, 32]); assert.equal(o.deals, 500000); assert.equal(o.repeats, 2);
  assert.equal(o.cooldownS, 120); assert.equal(o.fixedDeals, 16000); assert.throws(() => TS.optionsFrom(['--out', '/tmp/x', '--cooldown-s', '-1']), /--cooldown-s/);
  assert.throws(() => TS.optionsFrom(['--report', 'x.json', '--recompute']), /--recompute needs/);
});

test('M6.5 M: sweep summary - speed-up only from clean timings, OVERSUBSCRIBED above the logical CPUs, reproducibility per configuration', () => {
  const run = (engine, config, T, wall, timing, sha, rep) => ({ purpose: 'sweep', ok: true, engine, config, stream: config === 'shared' ? 'shared' : 'deal', batchDeals: config === 'shared' ? 1 : 8, threadsRequested: T, repeat: rep || 1,
    wallSeconds: wall, dealsPerSecond: Math.round(1000 / wall), cpuPercent: 100, peakRssMiB: 10, tableMiB: 5, threadsUsed: config === 'shared' ? 1 : T, updatesByThreads: {}, stateSha256: sha, timing,
    conditionsBefore: { loadAvg1: 0.1, others: { mwcli: 0, node: 0 } }, conditionsAfter: { loadAvg1: 0.5 } });
  const rows = [run('5.36', 'deal8', 1, 10, 'clean', 'a'), run('5.36', 'deal8', 1, 12, 'clean', 'a', 2), run('5.36', 'deal8', 2, 6, 'clean', 'a'), run('5.36', 'deal8', 4, 4, 'under load', 'a'),
    run('5.36', 'deal8', 8, 3, 'OVERSUBSCRIBED', 'a'), run('5.36', 'shared', 1, 10, 'clean', 's'), run('5.36', 'shared', 2, 10, 'clean', 's'), run('5.35', 'shared', 1, 10, 'clean', 's'), run('5.35', 'deal8', 1, 10, 'clean', 'b')];
  const s = TS.summarise(rows, 4), g = (e, c, t) => s.find((x) => x.engine === e && x.config === c && x.threads === t);
  assert.equal(g('5.36', 'deal8', 1).wallSeconds, 11, 'median of the repeats');
  assert.equal(g('5.36', 'deal8', 2).speedupClean, 1.833); assert.equal(g('5.36', 'deal8', 2).syncOverhead, 0.084, '1 - 1.833 / 2'); assert.equal(g('5.36', 'deal8', 2).usableForScaling, true);
  assert.equal(g('5.36', 'deal8', 4).speedupClean, null, 'under load: no clean speed-up'); assert.equal(g('5.36', 'deal8', 4).speedup, 2.75); assert.equal(g('5.36', 'deal8', 4).usableForScaling, false);
  assert.equal(g('5.36', 'deal8', 8).oversubscribed, true); assert.equal(g('5.36', 'deal8', 8).timing, 'OVERSUBSCRIBED'); assert.equal(g('5.36', 'deal8', 8).speedupClean, null);
  const r = TS.reproducibility(rows);
  assert.equal(r.allIdentical, true); assert.deepEqual(r.acrossEngines.find((x) => x.config === 'shared').identical, true); assert.equal(r.acrossEngines.find((x) => x.config === 'deal8').identical, false, '5.35 b vs 5.36 a');
  rows.push(run('5.36', 'deal8', 2, 6, 'clean', 'z', 2)); assert.equal(TS.reproducibility(rows).allIdentical, false, 'another state at one thread count fails');
  const md = TS.renderMarkdown({ createdAt: 'x', machine: { description: 'm', cpuModel: 'c', logicalCpus: 4, ramMiB: 1, platform: 'linux', release: 'r', node: 'v' }, conditionsAtStart: {}, conditionsAtEnd: {}, timingRule: 'rule', engines: [], parameters: {}, summary: s, reproducibility: r, checks: [{ check: 'c1', ok: true }, { check: 'c2', ok: false, notRun: true }], notRun: ['x'], result: 'NOT RUN', workBaseRemoved: true });
  assert.match(md, /8 OVERSUBSCRIBED/); assert.match(md, /NOT RUN: c2/); assert.match(md, /No percentage of GTO is stated/); assert.doesNotMatch(md, /GTO accuracy|% GTO/);
  assert.equal(TS.roundTo(1234567, 8), 1234568); assert.equal(TS.roundTo(3, 8), 8);
});

test('M6.5 M: the default quality reference fits the default memory; references above the measured limit are refused (M1-R3)', () => {
  const mem = JSON.parse(fs.readFileSync(path.join(ROOT, 'evidence/0.37.0-m65/perf/dev-linux/memory-bench.json'), 'utf8'));
  const lim = (e) => mem.limits.find((r) => r.engine === e && r.spot === 'fi' && r.memMiB === 2048);
  assert.equal(lim('5.36').dealsReached, TS.REF_LIMITS['5.36'][2048]); assert.equal(lim('5.35').dealsReached, TS.REF_LIMITS['5.35'][2048]); assert.equal(lim('5.36').limitReached, true);
  assert.ok(TS.DEFAULTS.refDeals <= TS.REF_LIMITS['5.36'][TS.DEFAULTS.memMiB], 'default reference ' + TS.DEFAULTS.refDeals + ' within the 5.36 limit at ' + TS.DEFAULTS.memMiB + ' MiB');
  assert.equal(TS.referenceFits('5.36', TS.DEFAULTS.refDeals, TS.DEFAULTS.memMiB).fits, true);
  assert.equal(TS.referenceFits('5.36', 2000000, 2048).fits, false, 'the old default (4 x 500,000) did not fit');
  assert.equal(TS.referenceFits('5.36', 2000000, 4096).fits, null, 'not measured at 4096: not known'); assert.equal(TS.referenceFits('5.36', 40000, 1024).fits, null);
  // the launcher (choice T) passes no --ref-deals: the defaults are what the PC runs
  const src = fs.readFileSync(path.join(ROOT, 'tools/m65-0370-tests.cjs'), 'utf8'); assert.doesNotMatch(src, /--ref-deals|--deals/);
});

test('M6.5 M: share of the updates at the requested count (mwcli threads = the most threads of any update); the fixed-choice pass (M1-R5, M1-R7)', () => {
  const sh = (o) => TS.shareAtRequested(Object.assign({ stream: 'deal', threadChoice: 'auto' }, o)).shareAtRequested;
  assert.equal(sh({ threadsRequested: 2, maxThreadsInUpdate: 2, updatesByThreads: { 1: 24907, 2: 93 } }), 0.0037, 'mwcli says threads 2, but 93 of 25,000 updates ran on 2');
  assert.equal(sh({ threadsRequested: 4, maxThreadsInUpdate: 4, updatesByThreads: { 1: 6222, 2: 24, 4: 4 } }), 0.0006);
  assert.equal(sh({ threadsRequested: 1, updatesByThreads: {} }), 1); assert.equal(sh({ threadsRequested: 2, updatesByThreads: {} }), null, 'nothing reported: unknown');
  assert.equal(sh({ threadsRequested: 4, threadChoice: 'fixed', maxThreadsInUpdate: 4, updatesByThreads: {} }), 1, 'fixed: every update at the count (engine source)');
  assert.equal(TS.shareAtRequested({ stream: 'shared', threadsRequested: 4 }).shareAtRequested, null);
  const run = (T, sha, share) => ({ purpose: 'fixed-determinism', ok: true, engine: '5.36', config: 'deal8', deals: 16000, threadsRequested: T, stateSha256: sha, shareAtRequested: share === undefined ? 1 : share, maxThreadsInUpdate: T });
  assert.equal(TS.fixedPass([run(1, 'a'), run(2, 'a'), run(8, 'a')]).allIdentical, true);
  assert.equal(TS.fixedPass([run(1, 'a'), run(2, 'b')]).allIdentical, false, 'another state fails');
  assert.equal(TS.fixedPass([run(1, 'a'), run(2, 'a', null)]).allIdentical, false, 'an update not at the count fails');
  assert.equal(TS.fixedPass([]).allIdentical, false, 'nothing run is never a pass');
  // the recorded development sweep, recomputed: the column is the most threads of an update, the share comes from updatesByThreads
  const rec = TS.recompute(JSON.parse(fs.readFileSync(path.join(ROOT, 'evidence/0.37.0-m65/perf/dev-linux/thread-sweep.json'), 'utf8')));
  const g = rec.summary.find((x) => x.engine === '5.35' && x.config === 'deal8' && x.threads === 2);
  assert.deepEqual(g.maxThreadsInUpdate, [2]); assert.ok(g.shareAtRequested < 0.5, 'most updates ran on fewer threads');
  assert.equal(rec.rule.cleanPoints, 0); assert.equal(rec.result, 'PASS'); assert.ok(rec.recomputed && /no engine run/.test(rec.recomputed.note));
});

test('M6.5 M: memory bench - an estimate is compared only with a peak well above the process floor (M1-R8)', () => {
  const hu = (o) => Object.assign({ ok: true, estimatePeakRssMiB: 27.4 }, o);
  assert.equal(MBENCH.huComparison(hu({ estimateMemMB: 16, peakRssMiB: 27.4 })).compared, false, 'turn: the peak is the floor');
  assert.equal(MBENCH.huComparison(hu({ estimateMemMB: 2568, refusedByBudget: true, peakRssMiB: null })).compared, false);
  const c = MBENCH.huComparison(hu({ estimateMemMB: 1683.8, peakRssMiB: 1681.6, estimatePeakRssMiB: 39.4 })); assert.equal(c.compared, true); assert.equal(c.ratio, 0.9987);
  const rec = MBENCH.recompute(JSON.parse(fs.readFileSync(path.join(ROOT, 'evidence/0.37.0-m65/perf/dev-linux/memory-bench.json'), 'utf8')));
  const k = rec.checks.find((x) => /against a measured peak above the process floor/.test(x.check)); assert.ok(k); assert.equal(k.notRun, true, 'the recorded flop/turn/river rows compare nothing'); assert.equal(rec.result, 'NOT RUN');
  assert.ok(MBENCH.HU_SPOTS['flop-third']); const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/m65/perf/hu', MBENCH.HU_SPOTS['flop-third']), 'utf8'));
  assert.equal(cfg.ranges[0].filter((w) => w > 0).length, 384); assert.equal(cfg.ranges[1].filter((w) => w > 0).length, 384); assert.ok(cfg.ranges[0].every((w, i) => i % 3 === 0 || w === 0)); assert.equal(cfg.gpu, 0);
});

test('M6.5 M: GPU bench - deterministic equity cases and the independent JavaScript enumeration; CPU-only is the default everywhere', () => {
  const a = GB.equityCases(24), b = GB.equityCases(24);
  assert.deepEqual(a, b, 'deterministic'); assert.equal(a.length, 24);
  for (const c of a) { const all = c.hands.flat().concat(c.board); assert.equal(new Set(all).size, all.length, c.id + ' distinct cards'); assert.ok([0, 3, 4, 5].includes(c.board.length)); assert.ok(c.hands.length >= 2 && c.hands.length <= 6); }
  // AsAh vs KsKh on Ac Kc Qd 2h: river cards left 44; AA wins except the one K (Kd) -> quads for KK; and no ties (C(44,1) boards)
  const RG = require('../tools/reference-games-0370m65.cjs'), cc = (s) => RG.card(s);
  const j = GB.jsEquity({ hands: [[cc('As'), cc('Ah')], [cc('Ks'), cc('Kh')]], board: ['Ac', 'Kc', 'Qd', '2h'].map(cc) });
  assert.equal(j.boards, 44); assert.deepEqual(j.units, [43 * 840, 1 * 840]);
  // chop: identical straights on the board
  const k = GB.jsEquity({ hands: [[cc('2c'), cc('3d')], [cc('2h'), cc('3s')]], board: ['Ts', 'Jd', 'Qh', 'Kc', 'Ad'].map(cc) });
  assert.equal(k.boards, 1); assert.deepEqual(k.units, [420, 420]);
  assert.equal(GB.OPENCL_CPU_LABEL, 'OpenCL on CPU (pocl), not a GPU');
  // the analysis translators ask for the CPU (device cpu): GPU use is never implied
  const T = require('../src/solver-translate-535.js'), RH = require('../src/recorded-hand.js'), HR = require('../src/hand-replay.js');
  const rec = fs.readFileSync(path.join(ROOT, 'examples/solver-analysis/hands/first-integration-bb-vs-co-open-2.5.jsonl'), 'utf8').split('\n').filter(Boolean)[0];
  assert.equal(T.translate(HR.decisionPoint(RH.parseJsonl(rec).records[0], 7), {}).spec.device, 'cpu');
  assert.equal(MBENCH.spotSpec('mw3flop').spec.device, 'cpu'); assert.equal(MBENCH.spotSpec('mw3flop').spec.n, 3); assert.deepEqual(MBENCH.spotSpec('mw3flop').assumptions, ['uniform ranges for every live seat (memory spot, not an analysis)']);
  for (const f of Object.values(MBENCH.HU_SPOTS)) { const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/m65/perf/hu', f), 'utf8')); assert.equal(cfg.gpu, 0, f + ' gpu 0'); assert.equal(cfg.ranges.length, 2); }
  const ref = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/m65/perf/brhu/reference.json'), 'utf8'));
  assert.equal(ref.cases.length, 12); for (const c of ref.cases) assert.ok(fs.existsSync(path.join(ROOT, 'tests/fixtures/m65/perf/brhu', c.spec)), c.spec);
});

test('M6.5 M: the runner calls the package M tools with arguments they accept (choices T and G)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'tools/m65-0370-tests.cjs'), 'utf8');
  const m = /threads: \{ tool: 'tools\/thread-sweep-0370m65\.cjs', pkg: 'M', args: (\[[^\]]*\])/.exec(src); assert.ok(m, 'threads entry');
  const args = JSON.parse(m[1].replace(/'/g, '"')); const o = TS.optionsFrom(args.concat(['--out', '/tmp/x'])); assert.deepEqual(o.threads, [1, 2, 4, 6, 8, 12, 16, 24]);
  assert.match(src, /gpu: \{ tool: 'tools\/gpu-bench-0370m65\.cjs', pkg: 'M', args: \[\]/);
  assert.doesNotMatch(src, /thread-sweep-0370m65\.cjs'[^\n]*todoMerge: true/); assert.doesNotMatch(src, /gpu-bench-0370m65\.cjs'[^\n]*todoMerge: true/);
});

const skipReal = !M36 ? 'needs EIGHTMAX_M65_MWCLI (Linux 5.36 mwcli)' : false;
test('M6.5 M: real thread sweep (5.36, and 5.35 when given): threads 1 and 2, same state at every thread count and repeat, continuation, reference game', { skip: skipReal, timeout: 900000 }, async () => {
  const out = tmp('m65-ts-test-');
  try {
    const rep = await TS.runSweep({ engines: M35 ? '5.35,5.36' : '5.36', engine536: M36, engine535: M35 || undefined, threads: [1, 2], batches: [8], deals: 20000, repeats: 2, memMiB: 1024, refDeals: 40000, refMemMiB: 1024, gameDeals: [20000, 40000], noEqualTime: true, cooldownS: 0, fixedDeals: 4000 });
    assert.equal(rep.result, 'PASS', JSON.stringify(rep.checks)); assert.equal(rep.workBaseRemoved, true);
    assert.equal(rep.reproducibility.allIdentical, true);
    for (const s of rep.summary.filter((x) => x.config === 'shared')) assert.deepEqual(s.maxThreadsInUpdate, [1], 'the shared stream trains on one thread');
    // mwcli's threads is the most threads of ANY update (review finding M1-R5): the share at the count comes from updatesByThreads
    for (const r of rep.runs.filter((x) => x.purpose === 'sweep' && x.config === 'deal8' && x.threadsRequested === 2)) {
      const n = Object.values(r.updatesByThreads || {}).reduce((a, b) => a + b, 0);
      assert.ok(n > 0, 'auto choice reports updatesByThreads'); assert.equal(r.shareAtRequested, Math.round(((r.updatesByThreads['2'] || 0) / n) * 1e4) / 1e4);
    }
    // the fixed-choice pass: every update at the count asked, one state at 1 and 2 threads
    assert.equal(rep.fixedChoice.allIdentical, true, JSON.stringify(rep.fixedChoice));
    for (const r of rep.runs.filter((x) => x.purpose === 'fixed-determinism')) { assert.equal(r.threadChoice, 'fixed'); assert.equal(r.maxThreadsInUpdate, r.threadsRequested); assert.equal(r.shareAtRequested, 1); }
    assert.ok(rep.continuation.length >= 2 && rep.continuation.every((c) => c.identical && c.identicalAuto));
    assert.ok(rep.continuation.filter((c) => c.config === 'deal8').every((c) => c.identicalFixed === true), 'resume with fixed choice = uninterrupted');
    if (M35) assert.ok(rep.reproducibility.acrossEngines.every((x) => x.identical === true), '5.36 = 5.35 state');
    assert.ok(rep.referenceGame.rows.every((r) => r.ok && r.exploitability >= 0)); assert.equal(rep.referenceGame.reproducible, true);
    assert.ok(rep.runs.every((r) => r.timing === 'clean' || r.timing === 'under load' || r.timing === 'OVERSUBSCRIBED'));
    assert.ok(rep.rule && rep.rule.rule && Array.isArray(rep.rule.rule.points) && rep.rule.points.length >= 1);
    assert.match(TS.renderMarkdown(rep), /Result: \*\*PASS\*\*/);
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});

test('M6.5 M: real memory benchmark (small): deals ladder, a stop at the limit, heads-up river estimate against the measured peak', { skip: skipReal, timeout: 900000 }, async () => {
  const rep = await MBENCH.runBench({ engines: M35 ? '5.35,5.36' : '5.36', engine536: M36, engine535: M35 || undefined, deals: [20000, 40000], memMiB: 1024, limitMem: [256], limitDeals: 10000000, spots: ['fi'], hu: ['river'], huMem: 256, huIters: 2 });
  // the river spot's peak is the process floor: the estimate comparison is NOT RUN, never a pass (review finding M1-R8)
  assert.equal(rep.result, 'NOT RUN', JSON.stringify(rep.checks)); assert.equal(rep.workBaseRemoved, true);
  assert.ok(rep.checks.filter((c) => !c.notRun).every((c) => c.ok), JSON.stringify(rep.checks)); assert.equal(rep.checks.filter((c) => c.notRun).length, 1);
  for (const r of rep.limits) { assert.equal(r.limitReached, true); assert.ok(r.dealsReached > 0 && r.dealsReached < 10000000); }
  const hu = rep.hu[0]; assert.equal(hu.ok, true); assert.ok(hu.peakRssMiB > 0 && hu.estimateMemMB > 0);
  if (M35) { const a = rep.mccfr.find((r) => r.engine === '5.35' && r.dealsAsked === 40000), b = rep.mccfr.find((r) => r.engine === '5.36' && r.dealsAsked === 40000); assert.equal(a.stateSha256, b.stateSha256); }
});

test('M6.5 M: real GPU bench without a GPU: CPU paths agree (CPU, JavaScript, recorded exact-hu bits), CPU-only training works, CUDA reported NOT RUN', { skip: skipReal, timeout: 900000 }, async () => {
  const rep = await GB.runBench({ engines: '5.36', engine536: M36, eqCases: 4, eqThreads: 2, brhuCases: 'rg-hu-river-exact,rg-hu-turn-compact', noGpustress: true });
  const pe = rep.perEngine[0];
  assert.equal(pe.cpuOnly.ok, true); assert.equal(pe.cpuOnly.requestedDevice, 'cpu'); assert.equal(pe.cpuOnly.gpuBufferPeakBytes, 0);
  assert.equal(pe.equity.allAgree, true); assert.ok(pe.equity.jsCompared >= 2);
  assert.equal(pe.brhu.cpuAllAgreeWithReference, true);
  const cuda = rep.checks.find((c) => /CUDA/.test(c.check));
  if (!(pe.devices.cuda && pe.devices.cuda.available)) { assert.equal(cuda.notRun, true); assert.notEqual(rep.result, 'PASS', 'a missing CUDA device is never a pass'); }
  assert.ok(rep.checks.filter((c) => !c.notRun).every((c) => c.ok), JSON.stringify(rep.checks));
  assert.equal(rep.workBaseRemoved, true);
});
