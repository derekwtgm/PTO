/* EightMax Test Workbench 0.37.0 Milestone 4: STRUCTURAL validation of imported strategy data, and its report.
 *
 * Input: an inspection document from strategy-import.js. Output: a validation report (schema "eightmax-strategy-validation-report", JSON
 * and text) with one entry per check: pass, fail, warn, not-applicable or not-checkable (the file does not hold what the check needs).
 *
 * Categories: format, positions, seat-counts, stack-depths, cards, frequencies, legal-actions, bet-sizes, records (missing, corrupted,
 * duplicate), engine-compatibility, completeness.
 *
 * STRUCTURAL ONLY. Passing these checks means the data is well formed and internally consistent. It does NOT measure how accurate,
 * converged or exploitable a strategy is, and it never makes a strategy "GTO". Where the engine itself wrote accuracy measurements
 * (study-result quality, analytics NashConv), the report QUOTES them in a separate section, labelled as the engine's own figures,
 * not verified by the Workbench.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./strategy-import.js'), require('./engine-compat.js'));
  else root.WorkbenchStrategyValidate = factory(root.WorkbenchStrategyImport, root.WorkbenchEngineCompat);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (SI, EC) {
  'use strict';

  const SCHEMA = 'eightmax-strategy-validation-report', SCHEMA_VERSION = 1;
  const CATEGORIES = Object.freeze(['format', 'positions', 'seat-counts', 'stack-depths', 'cards', 'frequencies', 'legal-actions', 'bet-sizes', 'records', 'engine-compatibility', 'completeness']);
  const DISCLAIMER = 'Structural validation only. A pass means the file is well formed and internally consistent (format, positions, seats, stacks, cards, frequencies, actions, sizes, records, engine version, completeness). It does not measure the accuracy, convergence or exploitability of the strategy, and passing it does not make a strategy game-theory optimal (GTO). Accuracy figures, where the engine wrote them, are quoted separately as the engine\'s own measurements and are not verified by the Workbench.';
  const FREQ_TOL = 1e-6, FREQ_TOL_MEANS = 1e-6;
  const isNum = (x) => typeof x === 'number' && Number.isFinite(x);

  function makeChecker() {
    const checks = [];
    const add = (category, id, status, detail, data) => { checks.push({ category, id, status, detail, ...(data ? { data } : {}) }); };
    return { checks, pass: (c, id, d, x) => add(c, id, 'pass', d, x), fail: (c, id, d, x) => add(c, id, 'fail', d, x), warn: (c, id, d, x) => add(c, id, 'warn', d, x), na: (c, id, d) => add(c, id, 'not-applicable', d), nc: (c, id, d) => add(c, id, 'not-checkable', d) };
  }
  const cardsOk = (cs) => Array.isArray(cs) && cs.every((c) => Number.isInteger(c) && c >= 0 && c < 52) && new Set(cs).size === cs.length;
  const fmt = (cs) => (cs || []).map(SI.cardName).join('');

  // ---------------- study result ----------------
  function checkStudyResult(ins, K, opts) {
    const g = ins.game, c = ins.content, vs = c.variants || [];
    if (!vs.length) { K.fail('records', 'variants-present', 'The study result has no variants'); return; }
    K.pass('records', 'variants-present', vs.length + ' variant(s)');
    const names = vs.map((v) => v.name), dup = names.filter((n, i) => names.indexOf(n) !== i);
    dup.length ? K.fail('records', 'no-duplicate-variants', 'Duplicate variant names: ' + [...new Set(dup)].join(', ')) : K.pass('records', 'no-duplicate-variants', 'Variant names are unique');
    // positions and seats
    const pos = g.positions;
    if (!pos) K.nc('positions', 'positions-listed', 'No positions in the description');
    else {
      new Set(pos).size === pos.length ? K.pass('positions', 'positions-unique', pos.join(', ')) : K.fail('positions', 'positions-unique', 'Repeated position: ' + pos.join(', '));
      const heroOk = g.heroPosition && pos.includes(g.heroPosition);
      heroOk ? K.pass('positions', 'hero-position-known', 'Hero ' + g.heroPosition) : K.fail('positions', 'hero-position-known', 'Hero position "' + g.heroPosition + '" is not one of ' + pos.join(', '));
    }
    const n = g.players;
    if (!n) K.nc('seat-counts', 'seat-count', 'No player count');
    else (n >= 2 && n <= 8 ? K.pass : K.fail)('seat-counts', 'seat-count', n + ' players (EightMax: 2 to 8)');
    let seatBad = []; for (const v of vs) { const d = v.decision; if (!(Number.isInteger(d.seat) && d.seat >= 0 && (!n || d.seat < n))) seatBad.push(v.name); if (Array.isArray(d.behindBB) && n && d.behindBB.length > n) seatBad.push(v.name + ' (stack list)'); }
    seatBad.length ? K.fail('seat-counts', 'decision-seat-in-range', 'Seat out of range in: ' + seatBad.join(', ')) : K.pass('seat-counts', 'decision-seat-in-range', 'Every decision seat is at the table');
    // stacks
    if (!g.stacksBB) K.nc('stack-depths', 'stacks-valid', 'No stacks');
    else { const bad = Object.entries(g.stacksBB).filter(([, s]) => !(isNum(s) && s > 0)); bad.length ? K.fail('stack-depths', 'stacks-valid', 'Invalid stacks: ' + bad.map(([k, s]) => k + '=' + s).join(', ')) : K.pass('stack-depths', 'stacks-valid', Object.entries(g.stacksBB).map(([k, s]) => k + ' ' + s).join(', ') + ' BB'); }
    { let bad = []; for (const v of vs) { const d = v.decision; for (const k of ['potBB', 'toCallBB']) if (d[k] !== undefined && !(isNum(d[k]) && d[k] >= 0)) bad.push(v.name + ' ' + k); for (const x of (d.behindBB || []).concat(d.committedBB || [])) if (!(isNum(x) && x >= 0)) { bad.push(v.name + ' stack/commit'); break; } }
      bad.length ? K.fail('stack-depths', 'decision-amounts-valid', bad.join(', ')) : K.pass('stack-depths', 'decision-amounts-valid', 'Pot, price, stacks behind and commitments are non-negative numbers'); }
    // cards
    // decision.board lists the cards in the decision's own record; a study that STARTS on a later street gives its board in the fixture description
    const startBoard = g.board && !/none/i.test(g.board) ? SI.parseCards(g.board) : [];
    if (g.board && !/none/i.test(g.board) && !startBoard) K.fail('cards', 'description-board-valid', 'The described board "' + g.board + '" is not a list of cards');
    { const bad = []; for (const v of vs) { const d = v.decision, hand = SI.parseCards(d.hand || ''), board = Array.isArray(d.board) && d.board.length ? d.board : (startBoard || []);
        if (!hand || hand.length !== 2) bad.push(v.name + ': hero hand "' + d.hand + '" is not two cards'); else if (!cardsOk(hand.concat(board))) bad.push(v.name + ': hand ' + d.hand + ' and board ' + fmt(board) + ' repeat or contain an invalid card');
        if (!cardsOk(board) || ![0, 3, 4, 5].includes(board.length)) bad.push(v.name + ': board has ' + board.length + ' card(s) or an invalid card');
        const want = { preflop: 0, flop: 3, turn: 4, river: 5 }[d.street]; if (want !== undefined && board.length !== want) bad.push(v.name + ': ' + d.street + ' with ' + board.length + ' board card(s)'); }
      bad.length ? K.fail('cards', 'hand-and-board-valid', bad.slice(0, 5).join('; ')) : K.pass('cards', 'hand-and-board-valid', 'Hero hands and boards are valid, distinct cards matching the street'); }
    // legal actions and sizes
    { const bad = [], sizeBad = []; for (const v of vs) { const a = v.decision.actions || [], d = v.decision;
        if (!a.length) { bad.push(v.name + ': no actions'); continue; }
        const slots = a.map((x) => x.slot), labels = a.map((x) => x.label);
        if (new Set(slots).size !== slots.length) bad.push(v.name + ': repeated action slot'); if (new Set(labels).size !== labels.length) bad.push(v.name + ': repeated action label');
        if (a.length < 2) bad.push(v.name + ': only one action (no decision)');
        // amounts are "to" totals for the street: the largest commitment is the price; a short stack calls all-in for less
        const com = Array.isArray(d.committedBB) ? d.committedBB : null, beh = Array.isArray(d.behindBB) ? d.behindBB : null;
        const maxC = com ? Math.max(...com) : null, mine = com ? com[d.seat] : null, cap = com && beh ? beh[d.seat] + mine : null;
        const facing = com ? maxC > mine + 1e-9 : isNum(d.toCallBB) && d.toCallBB > 0;
        for (const x of a) {
          if (/^fold$/i.test(x.name) && !facing) bad.push(v.name + ': fold offered with nothing to call');
          if (/^check$/i.test(x.name) && facing) bad.push(v.name + ': check offered while facing a bet');
          if (/^call$/i.test(x.name) && !facing) bad.push(v.name + ': call offered with nothing to call');
          if (!isNum(x.to) || x.to < 0) sizeBad.push(v.name + ' ' + x.label + ': amount ' + x.to);
          else if (com && beh && /^call$/i.test(x.name) && Math.abs(x.to - Math.min(maxC, cap)) > 1e-9) sizeBad.push(v.name + ' call to ' + x.to + ' is not min(price ' + maxC + ', stack ' + cap + ')');
          else if (com && beh && /raise|bet|all-in/i.test(x.name) && (x.to > cap + 1e-9 || x.to <= maxC - 1e-9)) sizeBad.push(v.name + ' ' + x.label + ' is outside (' + maxC + ', ' + cap + ']');
          else if (com && /^fold$|^check$/i.test(x.name) && Math.abs(x.to - mine) > 1e-9 && x.to !== 0) sizeBad.push(v.name + ' ' + x.label + ' changes the commitment (' + x.to + ')');
        }
        for (const b of v.budgets) { const bl = b.actions.map((x) => x.label); if (bl.join('|') !== labels.join('|')) { bad.push(v.name + ' @' + b.budgetDeals + ': measured actions (' + bl.join(', ') + ') differ from the decision\'s actions'); break; } } }
      bad.length ? K.fail('legal-actions', 'actions-consistent', bad.slice(0, 5).join('; ')) : K.pass('legal-actions', 'actions-consistent', 'Actions are distinct, legal for the situation and the same in every budget');
      sizeBad.length ? K.fail('bet-sizes', 'action-amounts-valid', sizeBad.slice(0, 5).join('; ')) : K.pass('bet-sizes', 'action-amounts-valid', 'Every action amount is a non-negative number within the stack; calls match the price'); }
    g.betSizes ? K.pass('bet-sizes', 'size-menu-described', Object.keys(g.betSizes).join(', ')) : K.warn('bet-sizes', 'size-menu-described', 'The bet-size menu is not described');
    // frequencies
    { const bad = [], norm = [], evBad = [], ciBad = []; let n2 = 0;
      for (const v of vs) for (const b of v.budgets) { if (!b.complete) continue; n2++;
        const f = b.actions.map((a) => a.frequency && a.frequency.mean);
        if (f.some((x) => !isNum(x) || x < -FREQ_TOL || x > 1 + FREQ_TOL)) bad.push(v.name + ' @' + b.budgetDeals);
        else { const s = f.reduce((a, x) => a + x, 0); if (Math.abs(s - 1) > FREQ_TOL_MEANS) norm.push(v.name + ' @' + b.budgetDeals + ' sums to ' + s.toPrecision(10)); }
        for (const a of b.actions) { if (a.ev && !isNum(a.ev.mean)) evBad.push(v.name + ' ' + a.label); for (const m of [a.frequency, a.ev]) if (m && Array.isArray(m.ci95) && !(m.ci95[0] <= m.mean + 1e-12 && m.mean <= m.ci95[1] + 1e-12)) ciBad.push(v.name + ' @' + b.budgetDeals + ' ' + a.label); } }
      bad.length ? K.fail('frequencies', 'frequencies-in-range', 'Frequency outside 0..1 or missing: ' + bad.slice(0, 5).join(', ')) : K.pass('frequencies', 'frequencies-in-range', 'Every frequency of ' + n2 + ' complete budget(s) is within 0..1');
      norm.length ? K.fail('frequencies', 'frequencies-normalised', norm.slice(0, 5).join('; ')) : K.pass('frequencies', 'frequencies-normalised', 'Action frequencies sum to 1 (within ' + FREQ_TOL_MEANS + ') in every complete budget');
      evBad.length ? K.fail('frequencies', 'evs-finite', evBad.slice(0, 5).join(', ')) : K.pass('frequencies', 'evs-finite', 'Every EV is a finite number');
      ciBad.length ? K.fail('frequencies', 'intervals-contain-means', ciBad.slice(0, 5).join(', ')) : K.pass('frequencies', 'intervals-contain-means', 'Every 95% interval contains its mean'); }
    // completeness
    const comp = c.completion || {};
    comp.complete === true ? K.pass('completeness', 'study-complete', comp.meaning || 'complete') : K.warn('completeness', 'study-complete', 'The study is ' + (comp.status || 'not marked complete') + (comp.pointsCompleted !== undefined ? ' (' + comp.pointsCompleted + ' of ' + comp.pointsRequested + ' points)' : ''));
    const incomplete = vs.flatMap((v) => v.budgets.filter((b) => !b.complete).map((b) => v.name + ' @' + b.budgetDeals));
    incomplete.length ? K.warn('completeness', 'budgets-complete', incomplete.length + ' budget(s) incomplete: ' + incomplete.slice(0, 5).join(', ')) : K.pass('completeness', 'budgets-complete', 'Every budget of every variant is complete');
    const runB = (c.run && c.run.budgetsDeals) || [];
    { const miss = vs.filter((v) => runB.length && v.budgets.length !== runB.length).map((v) => v.name); miss.length ? K.fail('records', 'budgets-match-plan', 'Variants with a different number of budgets than the run plan: ' + miss.join(', ')) : K.pass('records', 'budgets-match-plan', runB.length ? 'Every variant has the ' + runB.length + ' planned budgets' : 'No plan to compare'); }
    // engine figures (quoted, not verified)
    ins._engineFigures = vs.map((v) => { const last = v.budgets.filter((b) => b.complete).slice(-1)[0]; return { variant: v.name, budgetDeals: last ? last.budgetDeals : null, quality: last && last.quality ? last.quality : null, qualityMetric: v.qualityMetric, verdict: last ? last.verdictText || last.verdict : null, toleranceSummary: v.toleranceSummary }; });
    ins._statWarnings = (c.statisticalWarnings || []).length;
  }

  // ---------------- native state ----------------
  function checkNativeState(ins, K) {
    const c = ins.content, h = c.header, states = c.states || [], rows = c.rows || [];
    if (!h) { K.fail('format', 'header-readable', (ins.parseIssues[0] || {}).message || 'No header'); return; }
    K.pass('format', 'header-readable', c.magic + ', spec protocol ' + h.specProtocol);
    c.crc && c.crc.ok ? K.pass('records', 'checksum', 'CRC32 ' + c.crc.computed + ' matches the header') : K.fail('records', 'checksum', c.crc ? 'CRC32 ' + c.crc.computed + ' does not match the header\'s ' + c.crc.stored : 'No checksum');
    c.truncated ? K.fail('records', 'not-truncated', 'The file is truncated') : K.pass('records', 'not-truncated', states.length + ' states, ' + rows.length + ' rows read completely');
    c.trailingBytes ? K.fail('records', 'no-trailing-bytes', c.trailingBytes + ' unexpected trailing byte(s)') : K.pass('records', 'no-trailing-bytes', 'No trailing bytes');
    if (ins.content.magic === 'EMMC4') (h.payoffModel ? K.pass : K.fail)('format', 'cash-payoff-declared', 'Cash payoff model ' + (h.payoffModel || 'missing'));
    // state tree
    { const bad = []; let roots = 0;
      states.forEach((s, i) => { if (s.parent === 0xffffffff) { roots++; if (i !== 0) bad.push('root at ' + i); return; }
        if (!(s.parent < i)) bad.push('state ' + i + ' lists parent ' + s.parent + ' (not parent-first)');
        else { const p = states[s.parent]; if (s.slot === 7) { if (s.streetLen <= p.streetLen && p.kind !== 1) bad.push('state ' + i + ': street change without a new street'); } else if (p.kind === 0 && s.slot >= p.actions) bad.push('state ' + i + ': slot ' + s.slot + ' >= parent\'s ' + p.actions + ' actions'); }
        if (![0, 1].includes(s.kind)) bad.push('state ' + i + ': kind ' + s.kind); if (![0, 3, 4, 5].includes(s.streetLen)) bad.push('state ' + i + ': street length ' + s.streetLen);
        if (s.kind === 0 && (s.actions < 1 || s.actions > 7)) bad.push('state ' + i + ': ' + s.actions + ' actions'); });
      if (roots !== 1) bad.push(roots + ' roots');
      bad.length ? K.fail('legal-actions', 'state-tree-valid', bad.slice(0, 5).join('; ')) : K.pass('legal-actions', 'state-tree-valid', states.length + ' states form one parent-first tree; every action slot exists in its parent'); }
    // rows
    const sp = !!ins.game.rangeSizes, n = ins.game.players;
    { const badRef = [], badK = [], dups = [], seen = new Set(); let neg = 0, nonfinite = 0, zero = 0;
      for (const r of rows) { const s = states[r.state]; if (!s || s.kind !== 0) { badRef.push('row for state ' + r.state); continue; } if (r.k !== s.actions) badK.push('state ' + r.state + ' hand ' + r.handIndex + ': ' + r.k + ' values for ' + s.actions + ' actions');
        const key = r.state + '/' + r.handIndex + '/' + r.publicCards.join('.'); if (seen.has(key)) dups.push(key); seen.add(key);
        for (const x of r.weights.concat(r.regrets)) if (!Number.isFinite(x)) nonfinite++; for (const x of r.weights) if (x < 0) neg++; if (r.weights.reduce((a, x) => a + x, 0) <= 0) zero++; }
      badRef.length ? K.fail('records', 'rows-reference-decisions', badRef.length + ' row(s) refer to a missing or chance state: ' + badRef.slice(0, 3).join(', ')) : K.pass('records', 'rows-reference-decisions', 'Every row belongs to a decision state');
      badK.length ? K.fail('legal-actions', 'row-action-counts', badK.slice(0, 3).join('; ')) : K.pass('legal-actions', 'row-action-counts', 'Every row has one value per legal action of its state');
      dups.length ? K.fail('records', 'no-duplicate-rows', dups.length + ' duplicate row(s): ' + dups.slice(0, 3).join(', ')) : K.pass('records', 'no-duplicate-rows', 'No duplicate (state, hand, board) rows');
      nonfinite ? K.fail('frequencies', 'values-finite', nonfinite + ' non-finite regret or weight value(s)') : K.pass('frequencies', 'values-finite', 'Every regret and weight is finite');
      neg ? K.fail('frequencies', 'weights-non-negative', neg + ' negative average-strategy weight(s)') : K.pass('frequencies', 'weights-non-negative', 'Average-strategy weights are non-negative');
      zero ? K.warn('frequencies', 'weights-normalisable', zero + ' row(s) have zero total weight: no average strategy can be given for them (shown as missing, never guessed)') : K.pass('frequencies', 'weights-normalisable', 'Every row normalises to a probability distribution');
      const nb = ins.records.filter((r) => r.frequencies && Math.abs(r.frequencies.reduce((a, x) => a + x, 0) - 1) > FREQ_TOL).length;
      nb ? K.fail('frequencies', 'frequencies-normalised', nb + ' row(s) do not normalise') : K.pass('frequencies', 'frequencies-normalised', 'Normalised frequencies sum to 1 within ' + FREQ_TOL); }
    // cards
    { const bad = []; for (const r of rows) { const s = states[r.state]; if (!s) continue; const pub = r.publicCards, shown = pub.filter((x) => x > 0);
        if (pub.some((x) => x > 52)) bad.push('state ' + r.state + ': card code above 52');
        if (shown.length !== s.streetLen) bad.push('state ' + r.state + ' hand ' + r.handIndex + ': ' + shown.length + ' public cards on a ' + (SI.STREET_BY_LEN[s.streetLen] || s.streetLen) + ' state');
        if (pub.slice(0, shown.length).some((x) => x === 0)) bad.push('state ' + r.state + ': a gap among the public cards');
        if (shown.length >= 3) { const f = shown.slice(0, 3); if (!(f[0] < f[1] && f[1] < f[2])) bad.push('state ' + r.state + ': flop not sorted'); }
        if (new Set(shown).size !== shown.length) bad.push('state ' + r.state + ': repeated public card'); if (bad.length > 5) break; }
      bad.length ? K.fail('cards', 'public-cards-valid', bad.slice(0, 5).join('; ')) : K.pass('cards', 'public-cards-valid', 'Public cards are valid, distinct, sorted on the flop and match each state\'s street'); }
    if (!sp) {
      for (const [cat, id] of [['cards', 'hole-cards-valid'], ['positions', 'actors-are-seats'], ['seat-counts', 'seat-count'], ['stack-depths', 'stacks-valid'], ['completeness', 'rows-cover-ranges'], ['bet-sizes', 'size-menu-valid']]) K.nc(cat, id, 'Needs the study spec (companion .spec.json): rows refer to hands by index and the state stores no seats, stacks or sizes');
    } else {
      const specHands = ins._spec.hands, board = ins._spec.board || [];
      { const bad = []; specHands.forEach((hs, seat) => hs.forEach((x, i) => { const cs = [x[1], x[2]]; if (!cardsOk(cs.concat(board))) bad.push('seat ' + seat + ' hand ' + i + ' (' + fmt(cs) + ')'); if (!(x[3] >= 0 && x[3] <= 1)) bad.push('seat ' + seat + ' hand ' + i + ' weight ' + x[3]); }));
        const outOfRange = ins.records.filter((r) => r.hand.cards === null).length;
        if (outOfRange) bad.push(outOfRange + ' row(s) with a hand index outside the actor\'s range');
        const clash = ins.records.filter((r) => r.hand.cards && r.node.board.some((c2) => r.hand.cards.includes(c2))).length; if (clash) bad.push(clash + ' row(s) whose hole cards are on the board');
        bad.length ? K.fail('cards', 'hole-cards-valid', bad.slice(0, 5).join('; ')) : K.pass('cards', 'hole-cards-valid', 'Every row\'s hand is in its actor\'s range, with valid cards not on the board'); }
      { const bad = states.filter((s) => s.kind === 0 && !(s.actor < n)).length; bad ? K.fail('positions', 'actors-are-seats', bad + ' state(s) with an actor outside 0..' + (n - 1)) : K.pass('positions', 'actors-are-seats', 'Every decision belongs to one of the ' + n + ' seats (position names are not stored in a state)'); }
      (n >= 2 && n <= 8 && specHands.length === n ? K.pass : K.fail)('seat-counts', 'seat-count', n + ' seats, ' + specHands.length + ' ranges');
      { const st = ins._spec.rules && ins._spec.rules.stacks; (Array.isArray(st) && st.length === n && st.every((x) => isNum(x) && x >= 0) ? K.pass : K.fail)('stack-depths', 'stacks-valid', 'Stacks ' + JSON.stringify(st) + ' BB'); }
      { const sz = ins._spec.rules && ins._spec.rules.sizes || {}, bad = [];
        for (const [k, v] of Object.entries(sz)) { if (!['0', '3', '4', '5'].includes(k)) bad.push('street key ' + k); if (!(Number.isInteger(v.cap) && v.cap >= 1 && v.cap <= 8)) bad.push(k + ': cap ' + v.cap); for (const [kind, val] of (v.bets || []).concat(v.raises || [])) if (!(Number.isInteger(kind) && kind >= 0 && kind <= 4 && isNum(val) && val >= 0)) bad.push(k + ': size [' + kind + ',' + val + ']'); }
        bad.length ? K.fail('bet-sizes', 'size-menu-valid', bad.join('; ')) : K.pass('bet-sizes', 'size-menu-valid', 'Size menu ' + Object.keys(sz).map((k) => SI.STREET_BY_LEN[k]).join(', ') + ' (kinds 0-4); action amounts are not stored in the state'); }
      { // completeness: decision states on the spec's own street must have one row per unblocked hand of the actor
        const startLen = board.length, miss = [], extra = [];
        for (const s of states) { if (s.kind !== 0 || s.streetLen !== startLen) continue; const hs = specHands[s.actor] || []; const want = hs.filter((x) => !board.includes(x[1]) && !board.includes(x[2])).length; const got = rows.filter((r) => r.state === s.id).length; if (got < want) miss.push('state ' + s.id + ': ' + got + '/' + want); else if (got > want) extra.push('state ' + s.id + ': ' + got + '/' + want); }
        const later = states.filter((s) => s.kind === 0 && s.streetLen !== startLen).length;
        miss.length ? K.warn('completeness', 'rows-cover-ranges', miss.length + ' decision state(s) lack rows for some hands (never reached in training; no strategy is shown for them): ' + miss.slice(0, 4).join(', ')) : K.pass('completeness', 'rows-cover-ranges', 'Every decision state on the starting street has a row for every hand of its actor' + (later ? ' (' + later + ' later-street state(s) depend on the runout and are not counted)' : ''));
        if (extra.length) K.fail('records', 'no-excess-rows', extra.slice(0, 4).join(', ')); }
    }
  }

  // ---------------- study fixture ----------------
  function checkFixture(ins, K) {
    const g = ins.game, vs = ins.content.variants || [];
    (Number.isInteger(g.players) && g.players >= 2 && g.players <= 8 ? K.pass : K.fail)('seat-counts', 'table-players', g.players + ' players');
    (isNum(g.bigBlind) && isNum(g.smallBlind) && g.smallBlind > 0 && g.smallBlind <= g.bigBlind ? K.pass : K.fail)('stack-depths', 'blinds-valid', 'Blinds ' + g.smallBlind + '/' + g.bigBlind + ' ' + (g.unit || ''));
    if (g.stacksBB) { const bad = Object.entries(g.stacksBB).filter(([, s]) => !(isNum(s) && s > 0)); bad.length ? K.fail('stack-depths', 'stacks-valid', JSON.stringify(bad)) : K.pass('stack-depths', 'stacks-valid', Object.values(g.stacksBB).join(', ') + ' BB'); } else K.nc('stack-depths', 'stacks-valid', 'No stacks');
    g.positions ? (new Set(g.positions).size === g.positions.length && (!g.heroPosition || g.positions.includes(g.heroPosition)) ? K.pass : K.fail)('positions', 'positions-valid', g.positions.join(', ') + '; hero ' + g.heroPosition) : K.nc('positions', 'positions-valid', 'No positions');
    if (!vs.length) { K.fail('records', 'variants-present', 'No variants'); return; }
    K.pass('records', 'variants-present', vs.length + ' variant(s)');
    const rbad = [], xbad = [], sbad = [];
    for (const v of vs) {
      const spec = v.nativeSpec; const board = spec && Array.isArray(spec.board) ? spec.board : [];
      for (const r of v.ranges) { const p = SI.parseRangeText(r.text, board); if (p.errors.length) rbad.push(v.name + ' ' + r.name + ': ' + p.errors[0]);
        if (p.repeated.length) rbad.push(v.name + ' ' + r.name + ': duplicate combination ' + p.repeated.join(', ') + ' (written more than once)');
        if (r.combinations !== undefined && p.combos.length !== r.combinations) rbad.push(v.name + ' ' + r.name + ': ' + p.combos.length + ' combinations, the fixture says ' + r.combinations);
        // the engine states weightSum rounded to 4 decimals (tools/fixtures52.js: toFixed(4)) over single-precision weights
        const ws = p.combos.reduce((a, x) => a + x.weight, 0); if (r.weightSum !== undefined && Math.abs(ws - r.weightSum) > 5e-5 + 1e-9 * p.combos.length) rbad.push(v.name + ' ' + r.name + ': weight sum ' + ws + ' vs ' + r.weightSum);
        if (spec && Array.isArray(spec.hands) && spec.hands[r.seat]) { const key = (a, b, wt) => [a, b].sort((x, y) => x - y).join('.') + ':' + Math.fround(wt); const sh = spec.hands[r.seat].map((x) => key(x[1], x[2], x[3])).sort(), rh = p.combos.map((x) => key(x.cards[0], x.cards[1], x.weight)).sort(); if (sh.join() !== rh.join()) xbad.push(v.name + ' ' + r.name); } }
      if (spec) { if (spec.n !== undefined && spec.hands && spec.hands.length !== spec.n) sbad.push(v.name + ': ' + spec.hands.length + ' ranges for ' + spec.n + ' seats'); const st = spec.rules && spec.rules.stacks; if (!Array.isArray(st) || st.length !== spec.n) sbad.push(v.name + ': stack list'); if (![4, 5].includes(spec.protocol)) sbad.push(v.name + ': spec protocol ' + spec.protocol); }
    }
    rbad.length ? K.fail('cards', 'ranges-valid', rbad.slice(0, 5).join('; ')) : K.pass('cards', 'ranges-valid', 'Every range parses (engine notation) into valid combinations with weights in 0..1 matching the stated counts and weight sums; no combination is written twice');
    xbad.length ? K.fail('records', 'ranges-match-native-spec', 'Ranges differ from the native spec: ' + xbad.join(', ')) : K.pass('records', 'ranges-match-native-spec', 'The text ranges and the native spec hold the same combinations and weights');
    sbad.length ? K.fail('format', 'native-spec-consistent', sbad.join('; ')) : K.pass('format', 'native-spec-consistent', 'Native specs are protocol 4/5 with one range and one stack per seat');
    const la = g.legalActions; if (Array.isArray(la)) { const dec = vs[0].decision; const lab = dec && dec.actions ? dec.actions.map((a) => a.label) : null; (lab && la.join('|') === lab.join('|') ? K.pass : K.warn)('legal-actions', 'legal-actions-match-decision', 'Described: ' + la.join(', ') + (lab ? '; decision: ' + lab.join(', ') : '')); } else K.nc('legal-actions', 'legal-actions-match-decision', 'No legal-action list');
    K.na('frequencies', 'frequencies', 'A fixture defines a study; it holds no strategy');
    K.na('completeness', 'completeness', 'A fixture defines a study; completeness applies to its result');
  }

  function checkCheckpoint(ins, K) { const c = ins.content; c.bodySha256 && c.bodySha256.ok ? K.pass('records', 'body-checksum', 'bodySha256 verified') : K.fail('records', 'body-checksum', 'bodySha256 does not match'); (c.status === 'complete' ? K.pass : K.warn)('completeness', 'study-status', 'Status ' + c.status + (c.statusReason ? ' (' + c.statusReason + ')' : '')); (Number.isInteger(c.jobs) ? K.pass : K.fail)('records', 'jobs-present', c.jobs + ' job(s)'); }
  function checkAnalytics(ins, K) {
    const ev = ins.content.evaluations || [];
    ev.length ? K.pass('records', 'evaluations-present', ev.length + ' evaluation(s)') : K.fail('records', 'evaluations-present', 'No evaluations');
    let mono = true; for (let i = 1; i < ev.length; i++) if (!(ev[i].updates > ev[i - 1].updates)) mono = false;
    mono ? K.pass('records', 'evaluations-ordered', 'Evaluations are in increasing training order') : K.fail('records', 'evaluations-ordered', 'Evaluations are out of order or repeated');
    (ins.content.status === 'finished' ? K.pass : K.warn)('completeness', 'run-finished', 'Status ' + ins.content.status);
    ins._engineFigures = [{ trend: ins.content.trend, stop: ins.content.stop, lastEvaluation: ev[ev.length - 1] || null, limitations: ins.content.limitations }];
  }
  function checkTraining(ins, K) { const c = ins.content; (c.badBlocks === 0 ? K.pass : K.fail)('records', 'block-checksums', c.blocks + ' block(s), ' + c.badBlocks + ' bad'); (c.manifestHashOk ? K.pass : K.fail)('records', 'manifest-checksum', 'Container manifest ' + (c.manifestHashOk ? 'verified' : 'not verified')); (c.unpackedBytes === c.bytes ? K.pass : K.fail)('completeness', 'all-blocks-present', c.unpackedBytes + ' of ' + c.bytes + ' bytes'); K.nc('frequencies', 'frequencies', 'The inner checkpoint (' + c.innerMagic + ') is not decoded by this release'); }
  function checkSpec(ins, K) { const g = ins.game; (g.players >= 2 && g.players <= 8 && g.rangeSizes && g.rangeSizes.length === g.players ? K.pass : K.fail)('seat-counts', 'seat-count', g.players + ' seats'); (Array.isArray(g.stacksBB) && g.stacksBB.length === g.players ? K.pass : K.fail)('stack-depths', 'stacks-valid', JSON.stringify(g.stacksBB)); }

  // ---------------- engine compatibility ----------------
  function checkEngine(ins, K, opts) {
    const cat = opts.catalog, sel = opts.profile || null, e = ins.engine || {};
    if (!cat) { K.nc('engine-compatibility', 'engine-identified', 'No engine catalogue given'); return; }
    let fileProfile = null;
    if (e.build) {
      const hit = cat.byBuild(e.build);
      if (hit && (!e.version || e.version === hit.profile.engine.version)) { fileProfile = hit.profile; K.pass('engine-compatibility', 'engine-identified', 'Written by ' + hit.profile.engine.family + ' ' + hit.profile.engine.version + ' build ' + e.build + ' (profile ' + hit.profile.profileId + ')'); }
      else if (hit) K.fail('engine-compatibility', 'engine-identified', 'The file says version ' + e.version + ' but build ' + e.build + ' belongs to ' + hit.profile.engine.version);
      // the writer is UNVERIFIED, not corrupt: the file's own format is checked by every other check; a profile for that version verifies it
      else K.warn('engine-compatibility', 'engine-identified', 'Written by ' + (e.version ? 'version ' + e.version + ' ' : '') + 'build ' + e.build + ', which no engine profile describes: the writing engine is not supported or verified by this Workbench (import its engine profile to verify it)');
    } else if (e.version) K.warn('engine-compatibility', 'engine-identified', 'The file names version ' + e.version + ' but no build; it cannot be verified');
    else K.nc('engine-compatibility', 'engine-identified', e.note || 'The file records no engine version or build');
    const p = sel || fileProfile;
    if (p) {
      const st = EC.strategyFormatStatus(p, ins.formatId === 'eightmax-native-spec' ? 'eightmax-study-fixture-v1' : ins.formatId);
      (st.engine === 'supported' ? K.pass : K.fail)('engine-compatibility', 'format-written-by-engine', ins.formatId + ': ' + st.engine + ' for ' + p.profileId + (st.engineEvidence ? ' (' + st.engineEvidence + ')' : ''));
      if (sel && fileProfile && sel.profileId !== fileProfile.profileId) {
        const bc = EC.backwardCompatibility(sel).verified.concat(EC.backwardCompatibility(sel).claimed).find((x) => x.with === fileProfile.profileId);
        bc ? K.warn('engine-compatibility', 'matches-selected-engine', 'Written by ' + fileProfile.profileId + ', inspected for ' + sel.profileId + ': ' + bc.basis + ' (' + bc.what + ')') : K.fail('engine-compatibility', 'matches-selected-engine', 'Written by ' + fileProfile.profileId + '; no compatibility with the selected ' + sel.profileId + ' is recorded');
      } else if (sel) K.pass('engine-compatibility', 'matches-selected-engine', 'Inspected for the selected engine ' + sel.profileId);
      const sp = ins.game && ins.game.specProtocol; if (sp) { const r = EC.checkProtocol(p, 'specProtocol', ins.formatId === 'eightmax-native-state-emmc4' ? 5 : sp); (r.ok ? K.pass : K.fail)('engine-compatibility', 'protocol-supported', r.message + (r.note ? ' - ' + r.note : '')); }
      if (ins.formatId === 'eightmax-native-state-emmc4' || (ins.availability.cash && ins.availability.cash.status === 'available')) { const cs = EC.capability(p, 'strategy.cash'); (cs.status === 'supported' ? K.pass : K.warn)('engine-compatibility', 'cash-in-scope', 'Cash strategies: ' + cs.status + (cs.note ? ' - ' + cs.note : '')); }
    } else K.nc('engine-compatibility', 'format-written-by-engine', 'No engine selected and none identified from the file');
  }

  /** Validate one inspection. opts: { catalog, profile (selected engine profile, optional), now }. Returns the report. */
  function validate(ins, opts = {}) {
    const K = makeChecker();
    if (!ins || ins.schema !== SI.SCHEMA) throw new Error('validate needs a strategy inspection document');
    // format
    if (!ins.recognised) K.fail('format', 'recognised', (ins.parseIssues[0] || {}).message || 'Not recognised');
    else { K.pass('format', 'recognised', ins.formatId);
      if (!ins.decoded && ins.parseIssues.some((x) => x.code === 'not-decoded')) K.nc('format', 'decoded', (ins.parseIssues.find((x) => x.code === 'not-decoded') || {}).message);
      else if (!ins.decoded) K.fail('format', 'decoded', (ins.parseIssues[0] || {}).message || 'Not decoded');
      else K.pass('format', 'decoded', 'Read by reader ' + ins.readerVersion + (ins.formatVersion !== undefined ? ' (format version ' + ins.formatVersion + ')' : '')); }
    const corrupt = ins.parseIssues.filter((x) => /corrupt|truncat|checksum|trailing|reader-failure|spec-mismatch/.test(x.code));
    corrupt.length ? K.fail('records', 'not-corrupted', corrupt.map((x) => x.message).slice(0, 4).join('; ')) : K.pass('records', 'not-corrupted', 'No corruption detected by the reader');
    if (ins.recognised && ins.decoded) {
      try {
        switch (ins.formatId) {
          case 'eightmax-study-result-v1': checkStudyResult(ins, K, opts); break;
          case 'eightmax-native-state-emmw4': case 'eightmax-native-state-emmc4': checkNativeState(ins, K, opts); break;
          case 'eightmax-study-fixture-v1': checkFixture(ins, K); break;
          case 'eightmax-study-checkpoint-v1': checkCheckpoint(ins, K); break;
          case 'eightmax-analytics-1': checkAnalytics(ins, K); break;
          case 'eightmax-training-v1': checkTraining(ins, K); break;
          case 'eightmax-native-spec': checkSpec(ins, K); break;
        }
      } catch (e) { K.fail('format', 'validator', 'The validator could not finish: ' + e.message); }
    }
    checkEngine(ins, K, opts);
    // availability: anything not in the file is listed, never filled in
    const missing = Object.entries(ins.availability).filter(([, a]) => a.status !== 'available' && a.status !== 'not-applicable').map(([k, a]) => ({ item: k, status: a.status, detail: a.detail }));
    const counts = { pass: 0, fail: 0, warn: 0, 'not-applicable': 0, 'not-checkable': 0 }; for (const c of K.checks) counts[c.status]++;
    const verdict = counts.fail ? 'structurally-invalid' : (ins.recognised && !ins.decoded) ? 'not-validated' : counts.warn ? 'structurally-valid-with-warnings' : 'structurally-valid';
    const report = { schema: SCHEMA, schemaVersion: SCHEMA_VERSION, generatedAt: opts.now || null, file: ins.original, formatId: ins.formatId, engine: ins.engine, selectedEngine: opts.profile ? opts.profile.profileId : null,
      verdict, counts, checks: K.checks, byCategory: Object.fromEntries(CATEGORIES.map((c) => [c, K.checks.filter((x) => x.category === c).map((x) => x.status)])),
      unavailable: missing, engineReportedAccuracy: ins._engineFigures || null, statisticalWarnings: ins._statWarnings ?? null, accuracyVerified: false, gtoClaim: false, disclaimer: DISCLAIMER };
    return report;
  }

  /** Inspect + validate convenience: attaches the companion spec for the native-state checks. */
  function prepare(ins, spec) { if (spec) Object.defineProperty(ins, '_spec', { value: spec, enumerable: false }); return ins; }

  function toText(r) {
    const L = [];
    L.push('EightMax Test Workbench 0.37.0 Milestone 4 - strategy validation report', '');
    L.push('File:      ' + (r.file && r.file.name) + '  (' + (r.file && r.file.bytes) + ' bytes, SHA-256 ' + (r.file && r.file.sha256) + ')');
    L.push('Format:    ' + (r.formatId || 'not recognised'));
    L.push('Engine:    ' + (r.engine && (r.engine.version || r.engine.build) ? 'version ' + (r.engine.version || '?') + ', build ' + (r.engine.build || '?') : 'not recorded in the file'));
    if (r.selectedEngine) L.push('Selected:  ' + r.selectedEngine);
    L.push('Verdict:   ' + r.verdict.toUpperCase() + '  (' + Object.entries(r.counts).map(([k, v]) => v + ' ' + k).join(', ') + ')', '');
    for (const c of CATEGORIES) { const cs = r.checks.filter((x) => x.category === c); if (!cs.length) continue; L.push('[' + c + ']'); for (const x of cs) L.push('  ' + x.status.toUpperCase().padEnd(15) + x.id + ': ' + x.detail); }
    L.push('', 'Not available in this file (shown as missing, never approximated):'); if (!r.unavailable.length) L.push('  (nothing)'); for (const u of r.unavailable) L.push('  ' + u.item + ' - ' + u.status + ': ' + u.detail);
    if (r.engineReportedAccuracy) { L.push('', 'Accuracy figures written by the engine itself (quoted; NOT verified by the Workbench):'); for (const f of r.engineReportedAccuracy) L.push('  ' + JSON.stringify(f).slice(0, 400)); }
    L.push('', r.disclaimer, '');
    return L.join('\n');
  }

  return Object.freeze({ SCHEMA, SCHEMA_VERSION, CATEGORIES, DISCLAIMER, validate, prepare, toText });
});
