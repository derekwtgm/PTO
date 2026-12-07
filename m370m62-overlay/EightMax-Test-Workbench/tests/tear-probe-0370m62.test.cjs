'use strict';
// 0.37.0 Milestone 6.2: the capture tear probe's frames and classification (tools/tear-probe-0370m62.cjs). The probe itself runs on
// Windows against one bundled test-table window; here: a whole frame is consistent, and a capture that combines two frames is recognised
// and attributed - rows of the window's own surface (as the replay of hands 22 -> 23 suggests), a child control painted late, or the strip.
const test = require('node:test'), assert = require('node:assert/strict'), TP = require('../tools/tear-probe-0370m62.cjs');

const combineRows = (top, bottom, y) => { const out = { width: top.width, height: top.height, data: new Uint8ClampedArray(top.data) }; out.data.set(bottom.data.subarray(y * top.width * 4), y * top.width * 4); return out; };
const paste = (dst, src, fx0, fy0, fx1, fy1) => { const out = { width: dst.width, height: dst.height, data: new Uint8ClampedArray(dst.data) };
  for (let y = Math.floor(fy0 * dst.height); y < Math.ceil(fy1 * dst.height); y++) for (let x = Math.floor(fx0 * dst.width); x < Math.ceil(fx1 * dst.width); x++) { const k = (y * dst.width + x) * 4; for (let c = 0; c < 4; c++) out.data[k + c] = src.data[k + c]; } return out; };

test('M6.2 tear probe: a whole frame names one revision everywhere (bands, child-control areas, strip)', () => {
  for (const rev of [1, 140, 141, 255, 256, 4097, 65535]) {
    const c = TP.classify(TP.makeFrame(800, 500, rev));
    assert.equal(c.consistent, true, 'revision ' + rev); assert.deepEqual(c.revisions, [rev]); assert.equal(c.strip, rev); assert.deepEqual(c.parts, []);
  }
  assert.equal(TP.classify(TP.makeFrame(1000, 625, 77)).consistent, true, 'any client size (125 % scaling)');
});

test('M6.2 tear probe: the upper rows of revision 141 over the bottom rows of revision 140 are a combined frame (rows + strip)', () => {
  const f140 = TP.makeFrame(800, 500, 140), f141 = TP.makeFrame(800, 500, 141);
  const c = TP.classify(combineRows(f141, f140, 470));   // the replay's tear rows: 410-490 of 500
  assert.equal(c.consistent, false); assert.deepEqual(c.revisions, [140, 141]); assert.equal(c.topRev, 141); assert.equal(c.bottomRev, 140); assert.equal(c.strip, 140);
  assert.ok(c.parts.includes('rows')); assert.equal(c.firstChangedBand, 9);
  const c2 = TP.classify(combineRows(f141, f140, 120)); assert.equal(c2.firstChangedBand, 2, 'band 2 is sampled at row 125, below the tear at row 120'); assert.equal(c2.strip, 140);
});

test('M6.2 tear probe: a child control still showing the previous frame is told apart from a row tear', () => {
  const f140 = TP.makeFrame(800, 500, 140), f141 = TP.makeFrame(800, 500, 141);
  const c = TP.classify(paste(f141, f140, 0.60, 0.93, 0.70, 0.98));   // the fold button repainted late
  assert.equal(c.consistent, false); assert.deepEqual(c.parts, ['child:fold']); assert.equal(c.strip, 141); assert.equal(c.firstChangedBand, null);
});

test('M6.2 tear probe: an old status strip under a new table is reported as the strip', () => {
  const f140 = TP.makeFrame(800, 500, 140), f141 = TP.makeFrame(800, 500, 141);
  const c = TP.classify(paste(f141, f140, 0, 0.972, 0.2, 1));
  assert.equal(c.consistent, false); assert.deepEqual(c.parts, ['strip']); assert.equal(c.strip, 140); assert.equal(c.bottomRev, 141);
});
