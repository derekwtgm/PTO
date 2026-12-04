'use strict';
// 0.37.0 Milestone 6: the exact classification cache of the screen reader (src/vision-ocr.js TemplateSet.classify) changes NOTHING but
// time. Every frame of real simulator play (tournament and cash, six-max and eight-max) is read twice - cache on, cache off - by separate
// readers, and the observations must be identical field by field (cards, stacks, bets, pot, markers, confidences, reasons). Also: the cache
// is invalidated when the template set changes, and a hit returns a copy (a caller cannot alter a cached result).
const test = require('node:test'), assert = require('node:assert/strict');
const O = require('../tools/state-oracle-0370m6.cjs'), SC = require('../src/simulator-controls.js'), ST = require('../src/sim-tournament.js'), OCR = require('../src/vision-ocr.js');
const strip = (r) => JSON.parse(JSON.stringify(r, (k, v) => (k === 'capturedAt' || k === 'elapsedMs' || k === 'ms' || k === 'timing' ? undefined : v)));

test('M6 OCR cache: reading with and without the cache gives identical observations on every frame (4 formats)', { timeout: 600000 }, () => {
  let frames = 0;
  for (const fmt of ['tournament-6max', 'tournament-8max', 'cash-6max', 'cash-8max']) {
    const c = O.matrix(true).find((x) => x.format === fmt && x.sampling === 'every'), { d, seats } = O.makeCase(c), pol = new ST.ScriptedPolicy(c.seed, c.style);
    const on = SC.tableReader(1, seats, 800), off = SC.tableReader(1, seats, 800); d.start();
    try {
      for (let g = 0; g < 260; g++) {
        const img = d.frame();
        OCR.TemplateSet.cache = true; const a = on.observe(img, { heroSeat: d.view, capturedAt: 0 });
        OCR.TemplateSet.cache = false; const b = off.observe(img, { heroSeat: d.view, capturedAt: 0 });
        assert.deepEqual(strip(a), strip(b), fmt + ' frame ' + g); frames++;
        if (d.t.status === 'playing') { const x = pol.decide(d.t); d.t.execute(d.t.request(x.type, x.amount, 1), 1); } else if (d.start() === false) break;
      }
    } finally { OCR.TemplateSet.cache = true; d.dispose(); }
  }
  assert.ok(frames >= 600, frames + ' frames compared');
});

test('M6 OCR cache: a hit needs identical pixels and an unchanged template set; results are copies', () => {
  const T = new OCR.GlyphTemplates(), px = (f) => ({ pixels: Float64Array.from({ length: 64 }, (_, i) => f(i)), contrast: 0.9 });
  T.add('1', px((i) => (i % 8 < 4 ? 1 : 0))); T.add('7', px((i) => (i < 32 ? 1 : 0)));
  const q = px((i) => (i % 8 < 4 ? 1 : 0)), r1 = T.classify(q), r2 = T.classify(px((i) => (i % 8 < 4 ? 1 : 0)));
  assert.equal(r1.label, '1'); assert.deepEqual(r2, r1); assert.equal(T.cacheHits, 1);
  r2.label = 'tampered'; assert.equal(T.classify(q).label, '1', 'a cached result cannot be altered by a caller');
  const q2 = px((i) => (i % 8 < 4 ? 1 : 0)); q2.pixels[5] = 0.5; const h0 = T.cacheHits; T.classify(q2); assert.equal(T.cacheHits, h0, 'one different pixel is a miss');
  T.add('4', px((i) => (i % 2 ? 1 : 0))); const h1 = T.cacheHits; T.classify(q); assert.equal(T.cacheHits, h1, 'a new template clears the cache');
  T.t = T.t.slice(); const h2 = T.cacheHits; T.classify(q); assert.equal(T.cacheHits, h2, 'a replaced template array clears the cache');
});
