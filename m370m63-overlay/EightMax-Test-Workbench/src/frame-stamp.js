/* EightMax Test Workbench 0.37.0 Milestone 6.3: the controlled test table's FRAME STAMP (pixels, top edge).
 *
 * A second row of black/white cells, drawn by the dealer at the TOP of every frame (the status strip, status-strip.js, is at the bottom):
 *   revision  the frame revision, the same 16 bits the status strip carries. A capture whose top and bottom name different revisions was
 *             put together from two renders (a screen copy taken while the window repainted, a torn frame) and is refused as a whole.
 *   journal   what the table last ACCEPTED FROM ITS WINDOW: how many window actions it has accepted (8 bits, counting on), the hand,
 *             seat, control and amount of the last one (hand: low 8 bits, amount: low 12 bits), and how many window actions it has
 *             REFUSED (4 bits, counting on: a stale or illegal click, a rejected wager, a press while paused). Seats the table plays
 *             itself (bots, the action clock) never change the journal.
 * Why (Milestone 6.2 report 5.3): a press that ended a hand could be applied by the table but not confirmed - the next hand was on the
 * screen before the confirmation's capture arrived, and the new hand holds no record of the old one. The journal is that record, on the
 * screen: it confirms such a press after the hand has moved on, tells a press the table refused from one that never arrived, and shows an
 * action the Workbench did not send (a duplicate) as a count that moved by more than one. Like the status strip it is part of what the
 * window SHOWS (a status line), read from the pixels; the Workbench never reads the table's oracle.
 * Region {x: 0.16, y: 0, w: 0.39, h: 0.018}: no region the table reader uses, no position label and no information panel (tests).
 * 70 cells: magic 1100, 54 bits of fields, CRC-8 (the status strip's), magic 0011.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./status-strip.js'));
  else root.WorkbenchFrameStamp = factory(root.WorkbenchStatusStrip);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (SS) {
  'use strict';
  const REGION = Object.freeze({ x: 0.16, y: 0, w: 0.39, h: 0.018 }), CELLS = 70, HEAD = [1, 1, 0, 0], TAIL = [0, 0, 1, 1], MIN_WIDTH = 540;   // 540: the narrowest client area whose cells keep an inner area to read (70 cells over 39 % of the width; tests)
  const CONTROL = Object.freeze({ none: 0, fold: 1, check: 2, call: 3, raise: 4, allin: 5 }), CONTROL_NAME = Object.freeze(['none', 'fold', 'check', 'call', 'raise', 'allin']);
  const FIELDS = Object.freeze([['revision', 16], ['count', 8], ['hand', 8], ['seat', 3], ['control', 3], ['amount', 12], ['refused', 4]]);
  const bitsOf = (v, n) => Array.from({ length: n }, (_, i) => (v >> (n - 1 - i)) & 1);
  const valOf = (b) => b.reduce((a, x) => a * 2 + x, 0);
  const crc8 = SS.crc8;
  /** fields: {revision, journal: {count, hand, seat, control (name or code; none when not given), amount, refused}} - every number is taken modulo its width. */
  function encode({ revision, journal = {} }) {
    const j = journal || {}, control = j.control === undefined || j.control === null ? CONTROL.none : typeof j.control === 'string' ? CONTROL[j.control] : j.control;   // no action yet: 'none'
    if (control === undefined || !(control >= 0 && control <= 7)) throw new Error('frame stamp: unknown control ' + j.control);
    if (!(Number.isInteger(j.seat || 0) && (j.seat || 0) >= 0 && (j.seat || 0) <= 7)) throw new Error('frame stamp: seat out of range');
    const v = { revision: revision & 0xffff, count: (j.count || 0) & 0xff, hand: (j.hand || 0) & 0xff, seat: j.seat || 0, control, amount: Math.max(0, Math.round(j.amount || 0)) & 0xfff, refused: (j.refused || 0) & 0xf };
    const body = []; for (const [k, n] of FIELDS) body.push(...bitsOf(v[k], n));
    return [...HEAD, ...body, ...bitsOf(crc8(body), 8), ...TAIL];
  }
  const cellBox = (img, i) => { const x0 = Math.floor(REGION.x * img.width), w = Math.floor(REGION.w * img.width), y1 = Math.max(6, Math.floor(REGION.h * img.height)); return { x0: x0 + Math.floor(i * w / CELLS), x1: x0 + Math.floor((i + 1) * w / CELLS), y0: 0, y1 }; };
  /** Draw onto an RGBA image {width, height, data} (an image narrower than MIN_WIDTH is left as it is: it cannot be read back). */
  function draw(img, fields) {
    if (!img || img.width < MIN_WIDTH) return img;
    const bits = encode(fields);
    for (let i = 0; i < CELLS; i++) { const b = cellBox(img, i), v = bits[i] ? 235 : 15; for (let y = b.y0; y < b.y1; y++) for (let x = b.x0; x < b.x1; x++) { const k = (y * img.width + x) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = v; img.data[k + 3] = 255; } }
    return img;
  }
  /**
   * Read from a captured image: {ok: true, revision, journal: {count, hand, seat, control, controlName, amount, refused}} or
   * {ok: false, reason, absent} - absent: true when the frame carries no stamp at all (magic not found, or too narrow to hold one), so a
   * caller can tell "no stamp" (a table without one) from "a damaged stamp" (absent: false: a torn, scaled or covered frame).
   */
  function read(img) {
    if (!img || !img.data || !(img.width >= MIN_WIDTH) || !(img.height >= 120)) return { ok: false, absent: true, reason: 'image too small for the frame stamp' };
    if (img.data.length !== img.width * img.height * 4) return { ok: false, absent: false, reason: 'frame released or invalid' };
    const bits = [];
    for (let i = 0; i < CELLS; i++) {
      const b = cellBox(img, i), mx = Math.max(1, Math.floor((b.x1 - b.x0) / 4)), my = Math.max(1, Math.floor((b.y1 - b.y0) / 4)); let sum = 0, n = 0;
      for (let y = b.y0 + my; y < b.y1 - my; y++) for (let x = b.x0 + mx; x < b.x1 - mx; x++) { const k = (y * img.width + x) * 4; sum += (img.data[k] + img.data[k + 1] + img.data[k + 2]) / 3; n++; }
      if (!n) return { ok: false, absent: true, reason: 'frame stamp cells too small' };
      const m = sum / n; if (m > 90 && m < 160) { if (i < HEAD.length) return { ok: false, absent: true, reason: 'no frame stamp (cell ' + i + ' is neither black nor white)' }; return { ok: false, absent: false, reason: 'frame stamp cell ' + i + ' is neither black nor white (' + m.toFixed(0) + ')' }; }
      bits.push(m >= 125 ? 1 : 0);
    }
    if (HEAD.some((b, i) => bits[i] !== b)) return { ok: false, absent: true, reason: 'no frame stamp (magic mismatch)' };
    if (TAIL.some((b, i) => bits[CELLS - TAIL.length + i] !== b)) return { ok: false, absent: false, reason: 'frame stamp tail mismatch (frame tearing or scaling)' };
    const body = bits.slice(HEAD.length, HEAD.length + 54); if (crc8(body) !== valOf(bits.slice(HEAD.length + 54, HEAD.length + 62))) return { ok: false, absent: false, reason: 'frame stamp checksum mismatch (frame tearing or scaling)' };
    const v = {}; let at = 0; for (const [k, n] of FIELDS) { v[k] = valOf(body.slice(at, at + n)); at += n; }
    return { ok: true, revision: v.revision, journal: { count: v.count, hand: v.hand, seat: v.seat, control: v.control, controlName: CONTROL_NAME[v.control] || 'unknown', amount: v.amount, refused: v.refused } };
  }
  /** The stamp's pixel rectangle inside a client area of w x h pixels (null when too narrow to carry one). */
  function regionPx(w, h) {
    if (!(Number.isInteger(w) && Number.isInteger(h) && w >= MIN_WIDTH && h >= 120)) return null;
    const x0 = Math.floor(REGION.x * w), x1 = Math.min(w, x0 + Math.floor(REGION.w * w) + 1);
    return { x: x0, y: 0, width: x1 - x0, height: Math.max(6, Math.floor(REGION.h * h)) };
  }
  /**
   * What happened between two journals, for ONE action the Workbench sent (sent: {seat, type, amount}, hand: the hand it was sent in).
   * Counts are compared modulo their width. Returns {status, reason}:
   *   'none'       no window action accepted or refused since `before` (the press has not reached the table yet - or never will)
   *   'accepted'   exactly one window action accepted since, and it is the one sent (hand, seat, control, amount match)
   *   'refused'    no action accepted, the refusal count moved by one: the table received the press and refused it
   *   'mismatch'   exactly one action accepted, but not the one sent (another control, seat, hand or amount)
   *   'duplicate'  more than one window action accepted since `before` (an input the Workbench did not send, or a repeated press)
   *   'unclear'    anything else (several refusals, both counts moved) - an outcome the Workbench must not guess
   */
  function compare(before, after, sent, hand) {
    if (!before || !after) return { status: 'unclear', reason: 'journal missing' };
    const dc = (after.count - before.count + 256) % 256, dr = (after.refused - before.refused + 16) % 16;
    if (dc === 0 && dr === 0) return { status: 'none', reason: 'the journal shows no window action since the reading' };
    if (dc === 0 && dr === 1) return { status: 'refused', reason: 'the table refused one window action (journal refusals ' + before.refused + ' -> ' + after.refused + ')' };
    if (dc > 1) return { status: 'duplicate', reason: dc + ' window actions accepted since the reading (journal ' + before.count + ' -> ' + after.count + '), one was sent' };
    if (dc === 1 && dr === 0) {
      const want = controlOf(sent), wantAmount = sent && Number.isFinite(sent.amount) ? Math.round(sent.amount) & 0xfff : null, diff = [];
      if (Number.isInteger(hand) && (hand & 0xff) !== after.hand) diff.push('hand ' + after.hand + ' (sent in hand ' + hand + ')');
      if (sent && Number.isInteger(sent.seat) && sent.seat !== after.seat) diff.push('seat ' + after.seat + ' (sent for seat ' + sent.seat + ')');
      if (want !== null && !(want === after.control || (want === CONTROL.raise && after.control === CONTROL.allin) || (want === CONTROL.call && after.control === CONTROL.allin))) diff.push(CONTROL_NAME[after.control] + ' (sent ' + CONTROL_NAME[want] + ')');
      // amounts are compared for a raise only (the raise-to total on both sides); a call's amount is the table's to-call figure
      if (wantAmount !== null && want === CONTROL.raise && after.control === CONTROL.raise && after.amount !== wantAmount) diff.push('amount ' + after.amount + ' (sent ' + wantAmount + ', low 12 bits)');
      return diff.length ? { status: 'mismatch', reason: 'the table accepted a different window action: ' + diff.join(', ') } : { status: 'accepted', reason: 'the journal shows the action accepted (window action ' + after.count + ')' };
    }
    return { status: 'unclear', reason: 'journal moved by ' + dc + ' accepted and ' + dr + ' refused window actions' };
  }
  function controlOf(sent) { if (!sent || !sent.type) return null; const t = String(sent.type); return t === 'bet' ? CONTROL.raise : CONTROL[t] !== undefined ? CONTROL[t] : null; }
  return { REGION, CELLS, MIN_WIDTH, CONTROL, CONTROL_NAME, encode, draw, read, regionPx, compare };
});
