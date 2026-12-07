/* EightMax Test Workbench 0.24: display of the OFFLINE CONTROLLED POKER CLIENT.
 *
 * Deterministic renderer that draws a simulator table the way a client window would show it (cards,
 * numerals, markers, action controls) so the screen-capture -> recognition path can be exercised end to
 * end without any third-party poker client. Nearest-neighbour scaling, optional pixel noise, resampling,
 * hero-seat rotation (each of the eight seats has its own view). This is a synthetic display: accuracy
 * measured on it is SYNTHETIC accuracy and says nothing about a real poker client.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./vision.js'), require('./vision-ocr.js'), require('./hand-state.js'), require('./image-codec.js'));
  else root.WorkbenchSimDisplay = factory(root.WorkbenchVision, root.WorkbenchVisionOcr, root.WorkbenchHandState, root.WorkbenchImageCodec);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (V, O, HS, IC) {
  'use strict';

  const FONT = { 0: '01110100011001110101110011000101110', 1: '00100011000010000100001000010001110', 2: '01110100010000100010001000100011111', 3: '11110000010000101110000010000111110', 4: '00010001100101010010111110001000010', 5: '11111100001111000001000011000101110', 6: '00110010001000011110100011000101110', 7: '11111000010001000100010000100001000', 8: '01110100011000101110100011000101110', 9: '01110100011000101111000010001001100' };
  // 0.37.0 M2: a 5 x 7 letter font for the POSITION LABELS drawn beside each seat (BTN, SB, BB, UTG, UTG+1, MP, HJ, CO, BTN/SB). The labels
  // are for the person watching the table; the Workbench's reader never reads them (they sit outside every region it reads: tested).
  const LETTERS = { B: '11110100011000111110100011000111110', T: '11111001000010000100001000010000100', N: '10001110011010110011100011000110001', S: '01111100001000001110000010000111110',
    U: '10001100011000110001100011000101110', G: '01110100011000010111100011000101111', H: '10001100011000111111100011000110001', J: '00111000100001000010100101001001100',
    C: '01110100011000010000100001000101110', O: '01110100011000110001100011000101110', M: '10001110111010110101100011000110001', P: '11110100011000111110100001000010000',
    '+': '00000001000010011111001000010000000', '/': '00001000010001000100010001000010000', 1: '00100011000010000100001000010001110',
    // 0.37.0 M3: the rest of the alphabet and a few signs, for OUT / EMPTY labels and the cash-game information panels
    A: '01110100011000111111100011000110001', D: '11110100011000110001100011000111110', E: '11111100001000011110100001000011111', F: '11111100001000011110100001000010000',
    I: '01110001000010000100001000010001110', K: '10001100101010011000101001001010001', L: '10000100001000010000100001000011111', Q: '01110100011000110001101011001001101',
    R: '11110100011000111110101001001010001', V: '10001100011000110001100010101000100', W: '10001100011000110101101011101110001', X: '10001100010101000100010101000110001',
    Y: '10001100010101000100001000010000100', Z: '11111000010001000100010001000011111', '-': '00000000000000011111000000000000000', '.': '00000000000000000000000000110001100',
    ':': '00000011000110000000011000110000000', '%': '11001110010001000100010001001110011', ' ': '00000000000000000000000000000000000' };
  for (const [k, v] of Object.entries(FONT)) if (!LETTERS[k]) LETTERS[k] = v;   // digits 0-9 for the panels
  /** 0.37.0 M3: cash-game information panels, in the two areas of the v2 layouts that hold no region the reader uses (checked by tests). */
  const CASH_PANELS = Object.freeze({ info: Object.freeze({ x: 0.565, y: 0.006, w: 0.43, h: 0.088 }), seats: Object.freeze({ x: 0.006, y: 0.785, w: 0.25, h: 0.18 }) });
  const LABEL_AVOID = [{ x: 0.42, y: 0.93, w: 0.15, h: 0.05 }, { x: 0.60, y: 0.87, w: 0.10, h: 0.05 }, { x: 0, y: 0.972, w: 0.2, h: 0.028 }];   // wager field, all-in button, status strip
  const labelCache = new Map();
  /** 0.37.0 M2: one position-label box per layout seat, placed where it overlaps no region of the layout (checked by tests for 2-8 seats). */
  function labelBoxes(L) {
    if (labelCache.has(L)) return labelCache.get(L);
    const all = O.layoutBoxes(L).map((b) => b[1]).concat(LABEL_AVOID), placed = [], ov = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    const out = L.seats.map((s) => {
      const st = s.stack, cands = [{ x: st.x, y: st.y + st.h + 0.008 }, { x: st.x, y: st.y - 0.095 }, { x: st.x - 0.135, y: st.y }, { x: st.x + st.w + 0.035, y: st.y }, { x: st.x, y: st.y + st.h + 0.045 }];
      for (const c of cands) { const box = { x: c.x, y: c.y, w: 0.10, h: 0.03 }; if (box.x < 0 || box.y < 0 || box.x + box.w > 1 || box.y + box.h > 0.97) continue; const pad = { x: box.x - 0.004, y: box.y - 0.004, w: box.w + 0.008, h: box.h + 0.008 }; if (!all.concat(placed).some((o) => ov(pad, o))) { placed.push(box); return box; } }
      return null;
    });
    labelCache.set(L, out); return out;
  }
  const layoutCache = new Map(), layoutFor = (n, v2) => { const k = n + (v2 ? 'v2' : 'v1'); if (!layoutCache.has(k)) layoutCache.set(k, v2 ? O.defaultLayoutV2(n) : O.defaultLayout(n)); return layoutCache.get(k); };

  // 0.37.0 M6.3: `into` = an image of the same size to draw into instead of a new one (the dealer reuses one image per table)
  function makeImage(w, noise, seed, aspect = 1.6, into = null) {
    const h = Math.round(w / aspect), d = into && into.width === w && into.height === h && into.data && into.data.length === w * h * 4 ? into.data : new Uint8ClampedArray(w * h * 4); let s = seed >>> 0 || 1;
    const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    for (let i = 0; i < w * h; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 40; d[i * 4 + 3] = 255; }
    const px = (x, y, v) => { if (x < 0 || y < 0 || x >= w || y >= h) return; const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = v; };
    const rect = (b, v) => { for (let y = Math.floor(b.y * h); y < Math.ceil((b.y + b.h) * h); y++) for (let x = Math.floor(b.x * w); x < Math.ceil((b.x + b.w) * w); x++) px(x, y, v); };
    const text = (b, str) => {
      const bx = Math.floor(b.x * w), by = Math.floor(b.y * h), bw = Math.ceil(b.w * w), bh = Math.ceil(b.h * h), cw = Math.max(5, Math.floor(bw / 8)), ch = Math.max(7, Math.floor(bh * 0.9));
      for (let k = 0; k < str.length; k++) for (let y = 0; y < ch; y++) for (let x = 0; x < cw - 1; x++) { const fx = Math.floor(x * 5 / (cw - 1)), fy = Math.floor(y * 7 / ch); if (FONT[str[k]][fy * 5 + fx] === '1') px(bx + k * cw + x, by + y, 235); }
    };
    const card = (b, id) => {
      rect(b, 225); let bits = (BigInt(id + 1) * 0x9E3779B97F4A7C15n) & ((1n << 48n) - 1n);
      const bx = b.x * w, by = b.y * h, bw = b.w * w, bh = b.h * h;
      for (let gy = 0; gy < 8; gy++) for (let gx = 0; gx < 6; gx++) { if ((bits >> BigInt(gy * 6 + gx)) & 1n) { const x0 = Math.floor(bx + (gx + 0.5) * bw / 7), x1 = Math.floor(bx + (gx + 1.5) * bw / 7), y0 = Math.floor(by + (gy + 0.5) * bh / 9), y1 = Math.floor(by + (gy + 1.5) * bh / 9); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) px(x, y, 20); } }
      rect({ x: b.x + b.w * 0.05, y: b.y + b.h * 0.02, w: b.w * 0.9, h: b.h * 0.03 }, 20);
    };
    const label = (b, str, lines) => {   // 0.37.0 M2: letters (position labels), light grey, never inside a region the reader uses
      // 0.37.0 M3: every glyph is CLIPPED to its box (a long text never spills into a neighbouring region); `lines` > 1 = a panel of lines
      const bx = Math.floor(b.x * w), by = Math.floor(b.y * h), bw = Math.floor(b.w * w), bhAll = Math.floor(b.h * h), rows = Array.isArray(str) ? str : [str], nl = lines || 1;
      const bh = Math.floor(bhAll / nl), ch = Math.max(7, Math.floor(bh * 0.85)), cw = Math.max(5, Math.floor(ch * 5 / 7) + 1);
      rows.slice(0, nl).forEach((row, li) => { const oy = by + li * bh; for (let k = 0; k < row.length; k++) { const g = LETTERS[row[k]]; if (!g) continue; for (let y = 0; y < ch && y < bh; y++) for (let x = 0; x < cw - 1; x++) { const X = bx + k * cw + x; if (X >= bx + bw) break; const fx = Math.floor(x * 5 / (cw - 1)), fy = Math.floor(y * 7 / ch); if (g[fy * 5 + fx] === '1') px(X, oy + y, 190); } } });
    };
    const finish = () => { if (noise) for (let i = 0; i < w * h; i++) { const n = Math.round((rnd() - 0.5) * 2 * noise); for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.max(0, Math.min(255, d[i * 4 + c] + n)); } return { width: w, height: h, data: d }; };
    return { rect, text, card, label, finish };
  }

  /**
   * Render a simulator table as seen from `opt.heroSeat` (default 0). Display position p shows table seat (p + heroSeat) % seats (2-8 seats since 0.27).
   * `opt.v2` selects the 0.24 layout (hand id, all-in markers, action controls, call / minimum-raise numerals, hand-over banner).
   */
  function renderTable(t, w = 960, opt = {}) {
    const nSeats = t.snapshot().players.length, L = opt.layout || layoutFor(nSeats, !!opt.v2), v2 = !!L.controls; // 0.25: opt.layout lets calibration tests draw a layout the profile has never seen
    // 0.29: opt.seatMap (one entry per LAYOUT position) places the engine's players on a larger table: a number is an engine player
    // index (increasing around the table), 'vacant' is an empty position, { sittingOut: chips } a player who is not dealt in.
    const map = opt.seatMap || null, Ls = L.seats.length;
    if (map) { if (map.length !== Ls) throw new Error('seatMap needs one entry per layout seat'); const idx = map.filter((x) => typeof x === 'number'); if (idx.length !== nSeats || idx.some((x, i) => x !== i)) throw new Error('seatMap must list engine players 0..' + (nSeats - 1) + ' in table order'); if (!L.seatStates) throw new Error('seatMap needs a seat-state layout'); }
    else if (Ls !== nSeats) throw new Error('layout has ' + Ls + ' seats, table has ' + nSeats);
    const hero = map ? map.indexOf(opt.heroSeat || 0) : (opt.heroSeat || 0);
    const baseW = opt.renderWidth || w, im = makeImage(baseW, opt.noise || 0, opt.seed || 7, 1.6, opt.renderWidth && opt.renderWidth !== w ? null : opt.into || null), snap = t.snapshot(), at = (p) => map ? map[(p + hero) % Ls] : (p + hero) % nSeats;
    im.text(L.pot, String(snap.pot));
    snap.board.forEach((c, i) => im.card(L.board[i], c));
    // 0.37.0 M3: a cash table shows a seat that is NOT DEALT IN to the current hand (empty, sitting out, out of chips) exactly as the v2
    // layout shows a seat without a hand: folded marker, stack 0 - as an eliminated tournament seat looks, which the Workbench's reader and
    // tracker already treat as "not dealt in". Its real chips are shown in the seat panel (bottom left) and its label reads OUT / EMPTY.
    const notDealt = (q) => !!(t.cash && t.hand > 0 && !t.participants.includes(q));
    L.seats.forEach((s, p) => {
      const q = at(p);
      if (q === 'vacant') { im.rect(s.vacant, 255); return; }
      if (q && typeof q === 'object') { im.rect(s.sittingOut, 255); im.text(s.stack, String(q.sittingOut)); return; }
      if (notDealt(q)) { im.text(s.stack, '0'); im.rect(s.folded, 255); if (t.dealer === q) im.rect(s.button, 255); return; }
      const pl = snap.players[q]; im.text(s.stack, String(pl.stack)); if (pl.bet > 0) im.text(s.bet, String(pl.bet));
      if (pl.folded) im.rect(s.folded, 255); if (t.dealer === q) im.rect(s.button, 255); if (t.actor === q && t.status === 'playing') im.rect(s.active, 255);
      if (v2 && pl.stack === 0 && !pl.folded) im.rect(s.allin, 255);
    });
    // 0.37.0 M2: opt.positions = one label per ENGINE seat ('BTN', 'SB', 'BB', 'UTG' ... or null for a seat not dealt in)
    if (Array.isArray(opt.positions)) { const boxes = labelBoxes(L); L.seats.forEach((s, p) => { const q = at(p); if (typeof q === 'number' && opt.positions[q] && boxes[p]) im.label(boxes[p], opt.positions[q]); }); }
    // 0.37.0 M3: cash-game panels (opt.cashInfo from cashPanelText): stakes / rake / session (top right), seats (bottom left)
    if (opt.cashInfo && v2) { im.label(CASH_PANELS.info, opt.cashInfo.info, 3); im.label(CASH_PANELS.seats, opt.cashInfo.seats, Math.max(6, opt.cashInfo.seats.length)); }
    if (!opt.hideHero && typeof at(0) === 'number') snap.players[at(0)].cards.forEach((c, i) => im.card(L.hero[i], c));
    if (v2) {
      im.text(L.handId, String(snap.hand));
      if (t.status === 'complete') im.rect(L.handOver, 255);
      const lg = t.legal && t.status === 'playing' && t.actor === (map ? map[hero] : hero) ? t.legal() : null;
      if (lg && !opt.hideControls) {
        const on = { fold: lg.toCall > 0, check: lg.canCheck, call: lg.toCall > 0, raise: lg.canRaise };
        for (const k of ['fold', 'check', 'call', 'raise']) im.rect(L.controls[k], on[k] ? 255 : 50);
        if (lg.toCall > 0) im.text(L.callAmount, String(lg.callAmount));
        if (lg.canRaise) im.text(L.minRaise, String(Math.min(lg.minRaiseTo, lg.maxRaiseTo)));
      } else for (const k of ['fold', 'check', 'call', 'raise']) im.rect(L.controls[k], 50);
    }
    let img = im.finish();
    if (opt.renderWidth && opt.renderWidth !== w) img = IC.resizeBilinear(img, w, Math.round(w / 1.6));
    return img;
  }

  /** Calibrate glyph and card templates from clean renders at each supported width. */
  function calibrate(widths = [800, 960, 1440, 1920], layout = layoutFor(8, false)) {
    const profiles = new O.ProfileSet().add(layout), cards = new O.CardTemplates(), glyphs = new O.GlyphTemplates();
    for (const w of widths) {
      // 0.36.2 M3: card templates from EVERY card slot (board and hero), not only the first board slot. The slots sit at different
      // sub-pixel offsets; at 800 px four cards drawn in the turn slot (5h, 6c, 8s, Td) correlated only 0.883-0.892 with the slot-0
      // template, under the 0.9 reading threshold, so a table showing one of them on the turn could not be read for the rest of the hand
      // (found on the Windows CI runner, run 45203097931: scenarios J, T2, M1, M5 paused). Each card is drawn once per width in all slots
      // (the slots do not overlap); a pattern identical to one already added for that card is skipped.
      const cardBoxes = layout.board.concat(layout.hero || []);
      for (let c = 0; c < 52; c++) {
        const m = makeImage(w, 0, 1); for (const box of cardBoxes) m.card(box, c); const img = m.finish(), seen = new Set();
        for (const box of cardBoxes) { const n = V.normalize(img, box), key = n.pixels.map((x) => Math.round(x * 1000)).join(','); if (seen.has(key)) continue; seen.add(key); cards.add(HS.cardToString(c), n); }
      }
      // Digit templates are taken from every kind of numeral box the layout uses (their pixel grids differ by a pixel or two).
      const boxes = [layout.pot, layout.seats[0].stack, layout.seats[0].bet, layout.seats[Math.min(3, layout.seats.length - 1)].bet]; if (layout.seats.length !== 8) for (const s of layout.seats) boxes.push(s.stack, s.bet);   // 0.27: other seat counts have other sub-pixel positions, so every numeral box contributes templates (8 seats: unchanged) if (layout.handId) boxes.push(layout.handId, layout.callAmount, layout.minRaise);
      for (const box of boxes) for (let dgt = 0; dgt < 10; dgt++) { const m = makeImage(w, 0, 1); m.text(box, String(dgt) + String((dgt + 1) % 10)); const img = m.finish(); const seg = O.segmentGlyphs(img, box); if (seg.glyphs.length < 2) continue; glyphs.add(String(dgt), O.glyphPixels(img, seg.glyphs[0], seg.inkIsDark)); glyphs.add(String((dgt + 1) % 10), O.glyphPixels(img, seg.glyphs[1], seg.inkIsDark)); }
    }
    return { profiles, cards, glyphs };
  }

  /**
   * 0.37.0 M3: the text of the cash-game panels for a CashSession (src/sim-cash.js): three info lines and one line per seat.
   *   NL 50/100 STR 200 RAKE 5%/300 NFND        HAND 123 POT 1500 RAKE 4500 EFF 9800        BUYIN 8 REBUY 3 TOPUP 2 OUT 1
   *   1 10250 +250 | 2 OUT 9800 -200 | 3 EMPTY ...  (seat number, stack or state, session profit/loss)
   */
  function cashPanelText(session) {
    const t = session.t, su = session.setup, r = session.report(), c = r.counts, rk = su.rake, sd = su.straddle;
    const eff = t.participants && t.participants.length >= 2 ? (() => { const st = t.players.map((p) => p.stack + p.total); return t.participants.map((i) => st[i]).sort((a, b) => b - a)[1]; })() : 0;
    const info = [
      'NL ' + su.blinds.sb + '/' + su.blinds.bb + (su.blinds.ante ? ' ANTE ' + su.blinds.ante : '') + (sd.enabled ? ' STR ' + sd.amount : '') + (rk.enabled ? ' RAKE ' + rk.percent + '%/' + (rk.cap || 'NOCAP') + (rk.noFlopNoDrop ? ' NFND' : '') : ' NO RAKE'),
      'HAND ' + t.hand + ' POT ' + t.pot() + ' RAKE ' + t.rakeTotal + ' EFF ' + eff,
      'BUYIN ' + r.seats.reduce((a, x) => a + x.buyIns, 0) + ' REBUY ' + r.seats.reduce((a, x) => a + x.rebuys, 0) + ' TOPUP ' + r.seats.reduce((a, x) => a + x.topUps, 0) + ' LEFT ' + c.leaves,
    ];
    const seats = r.seats.map((x) => (x.seat + 1) + ' ' + (x.state === 'empty' ? 'EMPTY' : (x.state === 'sitting-out' ? 'OUT ' : '') + x.stack) + ' ' + (x.profit > 0 ? '+' : '') + x.profit);
    return { info, seats };
  }

  const seatStateLayoutFor = (n) => { const k = n + 'ss'; if (!layoutCache.has(k)) layoutCache.set(k, O.withSeatStates(O.defaultLayoutV2(n))); return layoutCache.get(k); };
  /**
   * 0.37.0 M5: the text of the tournament panels (same areas as the cash panels; letters the reader never reads), from TournamentSession
   * info() and report():
   *   LEVEL 3/16 100/200 ANTE 25 BB-ANTE | PAUSED | BREAK 4:12        NEXT LEVEL 3:21 (or HANDS LEFT 5)   TIME 12:34 HAND 45
   *   PLAYERS 5/8 AVG 3200 32.0BB POOL 1000 PAID 3
   *   per seat: 1 24.5BB | 2 OUT 6TH | 3 1ST 500 ...
   */
  function tournamentPanelText(i, r) {
    const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
    const ord = (k) => k + (k % 10 === 1 && k % 100 !== 11 ? 'ST' : k % 10 === 2 && k % 100 !== 12 ? 'ND' : k % 10 === 3 && k % 100 !== 13 ? 'RD' : 'TH');
    const stakes = 'LEVEL ' + i.level + '/' + i.levels + ' ' + i.sb + '/' + i.bb + (i.ante ? ' ANTE ' + i.ante + (i.anteType === 'big-blind' ? ' BB-ANTE' : '') : ' NO ANTE');
    const info = [
      i.complete ? 'COMPLETE ' + stakes : i.paused ? 'PAUSED ' + stakes : i.onBreak ? 'BREAK ' + mmss(i.breakRemainingMs) + ' ' + stakes : stakes,
      (i.levelRemainingMs !== null ? 'NEXT LEVEL ' + mmss(i.levelRemainingMs) + ' ' : i.levelHandsLeft !== null ? 'HANDS LEFT ' + i.levelHandsLeft + ' ' : 'FIXED BLINDS ') + 'TIME ' + mmss(i.elapsedMs) + ' HAND ' + i.handsPlayed,
      'PLAYERS ' + i.playersLeft + '/' + i.startPlayers + ' AVG ' + Math.round(i.averageStack) + ' ' + i.averageBigBlinds.toFixed(1) + 'BB' + (i.prizePool !== null ? ' POOL ' + i.prizePool + ' PAID ' + i.paidPlaces : ''),
    ];
    const fin = new Map((r.finishers || []).map((f) => [f.seat, f]));
    const seats = i.stacksInBigBlinds.map((bb, s) => { const f = fin.get(s); return (s + 1) + ' ' + (f ? ord(f.place) + (f.prize !== null && f.prize > 0 ? ' ' + f.prize : '') : bb > 0 ? bb.toFixed(1) + 'BB' : 'OUT'); });
    return { info, seats };
  }

  return { FONT, LETTERS, CASH_PANELS, cashPanelText, tournamentPanelText, labelBoxes, L: layoutFor(8, false), L2: layoutFor(8, true), layoutFor, seatStateLayoutFor, makeImage, renderTable, calibrate };
});
