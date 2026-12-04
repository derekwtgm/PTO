/* EightMax Test Workbench 0.37.0 Milestone 5: TOURNAMENT STRUCTURES, ANTES, BREAKS, PRESETS, PAYOUTS and FINISHING ORDER.
 *
 * Pure data and arithmetic: nothing here plays a hand, starts a process, reads a file or touches any solver. Units: chips (the
 * simulator's convention: 100 chips = 1 big blind at the first level of the default structure). Prize amounts are SIMULATED units.
 *
 * STRUCTURE (format 'eightmax-tournament-structure', version 1)
 *   { schema, schemaVersion: 1, name, speed: 'fixed' | 'standard' | 'turbo' | 'hyper-turbo' | 'deep' | 'custom', startingStack,
 *     anteType: 'none' | 'individual' | 'big-blind', progression: 'fixed' | 'time' | 'hands',
 *     levels: [{ small, big, ante, seconds?, hands? }], breaks: [{ afterLevel, seconds }] }
 *   - 'fixed' progression: the existing fixed-blind tournament (one level, forever). The default structure is exactly the tournament the
 *     simulator has always played: stack 2500, small blind 50, big blind 100, individual ante 10 (25 BB; 0.5 / 1 / 0.1 BB).
 *   - 'time': level k lasts levels[k].seconds of TOURNAMENT CLOCK time (the clock stops while the tournament is paused and runs during
 *     breaks). The schedule is absolute: level 1 is [0, s1), then the break after level 1 if any, then level 2, ... The last level never
 *     ends. A hand uses the level in force when it STARTS; a level change never happens during a hand. No hand starts during a break.
 *   - 'hands': level k lasts levels[k].hands hands (counted at the table). A break after level k starts when the last hand of level k is
 *     complete and lasts its seconds of tournament clock; the first hand of level k + 1 starts after it.
 *   - Antes change with the levels (levels[k].ante; 0 = no ante at that level). anteType applies to the whole tournament:
 *       none        no ante (every level's ante must be 0);
 *       individual  every player dealt in posts the ante (below the big blind), before the blinds;
 *       big-blind   the BIG BLIND alone posts the ante for the table (at most the big blind), AFTER the blinds - see FORCED BETS.
 *   - Blinds never decrease from one level to the next (small and big); the small blind is at most the big blind.
 *
 * FORCED BETS (written here once; implemented separately by sim-tournament.js and by the independent rules engine hand-ledger.js)
 *   Order: individual antes (every player dealt in, a stack shorter than the ante posts all it has) -> small blind -> big blind ->
 *   big-blind ante (the big blind's remaining chips, up to the ante). So with a big-blind ante the BLIND IS POSTED FIRST: a big blind who
 *   cannot cover both posts as much of the blind as possible and the rest (possibly nothing) as the ante; the other players never pay a
 *   part of a short big-blind ante. Heads-up: the button posts the small blind, the other player the big blind and the big-blind ante.
 *   A blind shorter than its amount puts its player all-in; the amount to call preflop is still the full big blind and the minimum raise
 *   one big blind. A player all-in from the forced bets does not act. An individual ante is a contribution like any other chip (side pots
 *   by contribution level, as the simulator has always done). A BIG-BLIND ANTE IS DEAD MONEY: it does not count toward the big blind's
 *   wager, is never returned as an uncalled bet, and goes into the MAIN pot, which every player still in the hand can win.
 *
 * PAYOUTS (format 'eightmax-payout-structure', version 1)
 *   { schema, schemaVersion: 1, name, prizePool (whole simulated units), places: [basis points of the pool for 1st, 2nd, ...] }
 *   The places add up to exactly 10,000 basis points (100 %) and never increase from one place to the next. prize(k) =
 *   floor(pool x bp(k) / 10000); the units left over by the rounding go one each to 1st, 2nd, ... in order. The sum is always the pool.
 *
 * FINISHING ORDER (eliminations)
 *   A player who has no chips at the end of a hand is eliminated in that hand. If R players started the hand and E of them are
 *   eliminated, they take places R - E + 1 .. R. Among players eliminated in the SAME hand, the one who STARTED that hand with more chips
 *   (before antes and blinds) finishes higher. Players eliminated in the same hand with the same starting stack TIE: they share the
 *   places they occupy and split the prizes of those places equally; the units left over by that split go one each to the tied players in
 *   seat order starting left of that hand's button. The last player with chips finishes first.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WorkbenchTournamentStructure = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const isInt = Number.isSafeInteger;
  const ANTE_TYPES = Object.freeze(['none', 'individual', 'big-blind']);
  const PROGRESSIONS = Object.freeze(['fixed', 'time', 'hands']);
  const SPEEDS = Object.freeze(['fixed', 'standard', 'turbo', 'hyper-turbo', 'deep', 'custom']);
  const LIMITS = Object.freeze({ maxLevels: 100, minSeconds: 10, maxSeconds: 36000, minHands: 1, maxHands: 10000, maxBreakSeconds: 7200, maxChips: 100000000, maxStack: 100000, maxPlaces: 8, maxPool: 1000000000 });
  class StructureError extends Error { constructor(code, message, field) { super(message); this.name = 'StructureError'; this.code = code; this.field = field || null; } }

  // ------------------------------------------------------------------ built-in presets (blinds in chips; 100 chips = 1 BB at level 1)
  /** Level list from [small, big, ante] triples, each lasting `per` (seconds or hands). */
  const lv = (rows, key, per) => rows.map(([small, big, ante]) => ({ small, big, ante, [key]: per }));
  const STANDARD_BLINDS = [[50, 100, 10], [75, 150, 15], [100, 200, 25], [150, 300, 40], [200, 400, 50], [300, 600, 75], [400, 800, 100], [500, 1000, 125], [700, 1400, 175], [1000, 2000, 250], [1500, 3000, 400], [2000, 4000, 500], [3000, 6000, 750], [4000, 8000, 1000], [6000, 12000, 1500], [8000, 16000, 2000]];
  const FAST_BLINDS = [[50, 100, 10], [100, 200, 25], [150, 300, 40], [250, 500, 60], [400, 800, 100], [600, 1200, 150], [1000, 2000, 250], [1500, 3000, 400], [2500, 5000, 600], [4000, 8000, 1000], [6000, 12000, 1500], [10000, 20000, 2500]];
  const bbAnte = (rows) => rows.map(([s, b]) => [s, b, b]);   // big-blind ante = one big blind
  const PRESETS = Object.freeze({
    'fixed-25bb': { name: 'Fixed blinds (the existing tournament: 25 BB, 0.5 / 1 BB, ante 0.1 BB)', speed: 'fixed', startingStack: 2500, anteType: 'individual', progression: 'fixed', levels: [{ small: 50, big: 100, ante: 10 }], breaks: [] },
    'standard-time': { name: 'Standard: 50 BB, 10-minute levels, individual ante, a 5-minute break every 4 levels', speed: 'standard', startingStack: 5000, anteType: 'individual', progression: 'time', levels: lv(STANDARD_BLINDS, 'seconds', 600), breaks: [{ afterLevel: 4, seconds: 300 }, { afterLevel: 8, seconds: 300 }, { afterLevel: 12, seconds: 300 }] },
    'turbo-time': { name: 'Turbo: 30 BB, 5-minute levels, individual ante', speed: 'turbo', startingStack: 3000, anteType: 'individual', progression: 'time', levels: lv(FAST_BLINDS, 'seconds', 300), breaks: [{ afterLevel: 6, seconds: 180 }] },
    'hyper-turbo-time': { name: 'Hyper-turbo: 15 BB, 2-minute levels, big-blind ante', speed: 'hyper-turbo', startingStack: 1500, anteType: 'big-blind', progression: 'time', levels: lv(bbAnte(FAST_BLINDS), 'seconds', 120), breaks: [] },
    'deep-time': { name: 'Deep: 100 BB, 15-minute levels, big-blind ante from level 3', speed: 'deep', startingStack: 10000, anteType: 'big-blind', progression: 'time', levels: lv(STANDARD_BLINDS.map(([s, b], i) => [s, b, i < 2 ? 0 : b]), 'seconds', 900), breaks: [{ afterLevel: 6, seconds: 600 }] },
    'standard-hands': { name: 'Standard by hands: 50 BB, 12 hands a level, individual ante', speed: 'standard', startingStack: 5000, anteType: 'individual', progression: 'hands', levels: lv(STANDARD_BLINDS, 'hands', 12), breaks: [{ afterLevel: 6, seconds: 60 }] },
    'turbo-hands': { name: 'Turbo by hands: 30 BB, 8 hands a level, big-blind ante', speed: 'turbo', startingStack: 3000, anteType: 'big-blind', progression: 'hands', levels: lv(bbAnte(FAST_BLINDS), 'hands', 8), breaks: [{ afterLevel: 4, seconds: 30 }] },
    'hyper-turbo-hands': { name: 'Hyper-turbo by hands: 15 BB, 5 hands a level, no ante', speed: 'hyper-turbo', startingStack: 1500, anteType: 'none', progression: 'hands', levels: lv(FAST_BLINDS.map(([s, b]) => [s, b, 0]), 'hands', 5), breaks: [] },
  });
  const DEFAULT_PRESET = 'fixed-25bb';

  /** A full structure object for a built-in preset id (a fresh copy; the presets themselves are never changed). */
  function preset(id) {
    const p = PRESETS[id]; if (!p) throw new StructureError('unknown-preset', 'Unknown tournament structure preset "' + id + '" (' + Object.keys(PRESETS).join(', ') + ')');
    return { schema: 'eightmax-tournament-structure', schemaVersion: 1, id, ...JSON.parse(JSON.stringify(p)) };
  }

  /**
   * Validate a structure. Returns { ok, errors: [{code, field, message}], derived: { levels, startingBigBlinds } }.
   * Never throws for bad input (callers that need an exception use assertStructure).
   */
  function validateStructure(s) {
    const errors = [], bad = (code, field, message) => errors.push({ code, field, message });
    if (!s || typeof s !== 'object') { bad('invalid-structure', '', 'A tournament structure is an object'); return { ok: false, errors }; }
    if (s.schema !== undefined && s.schema !== 'eightmax-tournament-structure') bad('unsupported-format', 'schema', 'Not a tournament structure (schema "' + s.schema + '")');
    if (s.schemaVersion !== undefined && s.schemaVersion !== 1) bad('incompatible-version', 'schemaVersion', 'Tournament structure version ' + s.schemaVersion + ' is not supported (this Workbench reads version 1)');
    if (!isInt(s.startingStack) || s.startingStack < 1 || s.startingStack > LIMITS.maxStack) bad('invalid-stack', 'startingStack', 'The starting stack must be a whole number of chips from 1 to ' + LIMITS.maxStack);
    if (!ANTE_TYPES.includes(s.anteType)) bad('invalid-ante-type', 'anteType', 'The ante type must be none, individual or big-blind');
    if (!PROGRESSIONS.includes(s.progression)) bad('invalid-progression', 'progression', 'Blind progression must be fixed, time or hands');
    if (s.speed !== undefined && !SPEEDS.includes(s.speed)) bad('invalid-speed', 'speed', 'Speed must be one of ' + SPEEDS.join(', '));
    const L = s.levels;
    if (!Array.isArray(L) || L.length < 1 || L.length > LIMITS.maxLevels) bad('invalid-levels', 'levels', 'A structure has 1 to ' + LIMITS.maxLevels + ' blind levels');
    else {
      if (s.progression === 'fixed' && L.length !== 1) bad('invalid-levels', 'levels', 'Fixed blinds have exactly one level');
      L.forEach((l, i) => {
        const f = 'levels[' + i + ']';
        if (!l || typeof l !== 'object') { bad('invalid-level', f, 'Level ' + (i + 1) + ' is not an object'); return; }
        if (!isInt(l.small) || !isInt(l.big) || l.small < 1 || l.big < 1 || l.small > l.big || l.big > LIMITS.maxChips) bad('invalid-blinds', f, 'Level ' + (i + 1) + ': the small blind must be from 1 to the big blind (whole chips)');
        if (!isInt(l.ante) || l.ante < 0) bad('invalid-ante', f + '.ante', 'Level ' + (i + 1) + ': the ante must be a whole number of chips, 0 or more');
        else if (s.anteType === 'none' && l.ante !== 0) bad('invalid-ante', f + '.ante', 'Level ' + (i + 1) + ': the ante type is none, so every ante must be 0');
        else if (s.anteType === 'individual' && isInt(l.big) && l.ante >= l.big) bad('invalid-ante', f + '.ante', 'Level ' + (i + 1) + ': an individual ante must be below the big blind');
        else if (s.anteType === 'big-blind' && isInt(l.big) && l.ante > l.big) bad('invalid-ante', f + '.ante', 'Level ' + (i + 1) + ': a big-blind ante is at most the big blind');
        if (s.progression === 'time' && !(isInt(l.seconds) && l.seconds >= LIMITS.minSeconds && l.seconds <= LIMITS.maxSeconds)) bad('invalid-duration', f + '.seconds', 'Level ' + (i + 1) + ': a timed level lasts ' + LIMITS.minSeconds + ' to ' + LIMITS.maxSeconds + ' whole seconds');
        if (s.progression === 'hands' && !(isInt(l.hands) && l.hands >= LIMITS.minHands && l.hands <= LIMITS.maxHands)) bad('invalid-duration', f + '.hands', 'Level ' + (i + 1) + ': a level lasts ' + LIMITS.minHands + ' to ' + LIMITS.maxHands + ' hands');
        if (i > 0 && L[i - 1] && isInt(L[i - 1].big) && isInt(l.big) && (l.big < L[i - 1].big || l.small < L[i - 1].small)) bad('decreasing-blinds', f, 'Level ' + (i + 1) + ': blinds never decrease from one level to the next');
      });
    }
    const B = s.breaks === undefined ? [] : s.breaks;
    if (!Array.isArray(B)) bad('invalid-breaks', 'breaks', 'Breaks are a list');
    else {
      const seen = new Set();
      B.forEach((b, i) => {
        const f = 'breaks[' + i + ']';
        if (s.progression === 'fixed') { bad('invalid-breaks', f, 'Fixed blinds have no breaks'); return; }
        if (!b || !isInt(b.afterLevel) || !Array.isArray(L) || b.afterLevel < 1 || b.afterLevel >= L.length) bad('invalid-break', f + '.afterLevel', 'A break comes after level 1 to ' + (Array.isArray(L) ? L.length - 1 : '?') + ' (never after the last level)');
        else if (seen.has(b.afterLevel)) bad('invalid-break', f + '.afterLevel', 'Two breaks after level ' + b.afterLevel); else seen.add(b.afterLevel);
        if (!b || !isInt(b.seconds) || b.seconds < 1 || b.seconds > LIMITS.maxBreakSeconds) bad('invalid-break', f + '.seconds', 'A break lasts 1 to ' + LIMITS.maxBreakSeconds + ' whole seconds');
      });
    }
    const ok = errors.length === 0;
    return { ok, errors, derived: ok ? { levels: L.length, startingBigBlinds: s.startingStack / L[0].big, breaks: B.length } : null };
  }
  function assertStructure(s) { const v = validateStructure(s); if (!v.ok) throw new StructureError(v.errors[0].code, v.errors.slice(0, 3).map((e) => e.message).join('; ') + (v.errors.length > 3 ? ' (and ' + (v.errors.length - 3) + ' more)' : ''), v.errors[0].field); return s; }
  /** The break after level index k (0-based), or null. */
  function breakAfter(s, k) { return (s.breaks || []).find((b) => b.afterLevel === k + 1) || null; }

  /**
   * TIME progression: the schedule as absolute segments of tournament-clock milliseconds:
   *   [{ kind: 'level', index, start, end }, { kind: 'break', afterLevel, start, end }, ...]; the last level's end is Infinity.
   */
  function timeSchedule(s) {
    const out = []; let t = 0;
    s.levels.forEach((l, k) => {
      const last = k === s.levels.length - 1, end = last ? Infinity : t + l.seconds * 1000;
      out.push({ kind: 'level', index: k, start: t, end }); t = end;
      const b = !last && breakAfter(s, k); if (b) { out.push({ kind: 'break', afterLevel: k + 1, start: t, end: t + b.seconds * 1000 }); t += b.seconds * 1000; }
    });
    return out;
  }
  /** TIME progression: the segment in force at clock time t (ms). */
  function segmentAt(s, t) { const sch = timeSchedule(s); for (const g of sch) if (t >= g.start && t < g.end) return g; return sch[sch.length - 1]; }
  /** HANDS progression: the level index (0-based) of the table's hand number h (1-based) and the hands left in that level after it. */
  function levelForHand(s, h) {
    let sum = 0;
    for (let k = 0; k < s.levels.length; k++) { const last = k === s.levels.length - 1; if (last || h <= sum + s.levels[k].hands) return { index: k, handsLeft: last ? Infinity : sum + s.levels[k].hands - h, firstHand: sum + 1 }; sum += s.levels[k].hands; }
    return { index: s.levels.length - 1, handsLeft: Infinity, firstHand: sum + 1 };
  }
  /** Stakes of a level in the simulator's form { sb, bb, ante, anteType }. */
  function stakesOf(s, k) { const l = s.levels[Math.min(k, s.levels.length - 1)]; return { sb: l.small, bb: l.big, ante: s.anteType === 'none' ? 0 : l.ante, anteType: s.anteType }; }

  /** Build a structure from simple options (dialog / command line). o: { preset, startingStack, anteType, progression, levelSeconds, levelHands, speed, breakSeconds, breakEvery, levels (custom), breaks (custom) } */
  function structureFromOptions(o = {}) {
    const base = preset(o.preset || DEFAULT_PRESET);
    const s = { ...base, levels: base.levels.map((l) => ({ ...l })), breaks: base.breaks.map((b) => ({ ...b })) };
    if (Array.isArray(o.levels)) { s.levels = o.levels.map((l) => ({ ...l })); s.breaks = []; s.speed = 'custom'; s.id = 'custom'; s.name = o.name || 'Custom structure'; }   // custom levels: no preset breaks
    if (Array.isArray(o.breaks)) s.breaks = o.breaks.map((b) => ({ ...b }));
    if (o.startingStack !== undefined) s.startingStack = o.startingStack;
    if (o.progression !== undefined && o.progression !== s.progression) {
      s.progression = o.progression;
      if (o.progression === 'fixed') { s.levels = [s.levels[0]]; s.breaks = []; }
      s.levels.forEach((l) => { delete l.seconds; delete l.hands; if (o.progression === 'time') l.seconds = base.progression === 'time' ? base.levels[0].seconds : 600; if (o.progression === 'hands') l.hands = base.progression === 'hands' ? base.levels[0].hands : 10; });
      if (o.progression !== 'fixed' && base.progression === 'fixed') s.breaks = [];
    }
    if (o.levelSeconds !== undefined) s.levels.forEach((l) => { l.seconds = o.levelSeconds; });
    if (o.levelHands !== undefined) s.levels.forEach((l) => { l.hands = o.levelHands; });
    if (o.anteType !== undefined && o.anteType !== s.anteType) {
      s.anteType = o.anteType;
      s.levels.forEach((l) => { l.ante = o.anteType === 'none' ? 0 : o.anteType === 'big-blind' ? l.big : Math.max(1, Math.round(l.big / 10)); });
    }
    if (o.breakSeconds !== undefined || o.breakEvery !== undefined) {
      const every = o.breakEvery === undefined ? 4 : o.breakEvery, sec = o.breakSeconds === undefined ? 300 : o.breakSeconds; s.breaks = [];
      if (every > 0 && sec > 0 && s.progression !== 'fixed') for (let k = every; k < s.levels.length; k += every) s.breaks.push({ afterLevel: k, seconds: sec });
    }
    if (o.speed !== undefined) s.speed = o.speed;
    if (o.name !== undefined) s.name = o.name;
    return assertStructure(s);
  }

  // ------------------------------------------------------------------ presets saved and loaded by the operator (versioned JSON text)
  /** A preset file: { format: 'eightmax-tournament-preset', version: 1, name, structure, payouts|null }. */
  function savePreset(name, structure, payouts) {
    assertStructure(structure); if (payouts) assertPayouts(payouts);
    if (typeof name !== 'string' || !name.trim() || name.length > 80) throw new StructureError('invalid-name', 'A preset name is 1 to 80 characters');
    return JSON.stringify({ format: 'eightmax-tournament-preset', version: 1, name: name.trim(), structure, payouts: payouts || null }, null, 1);
  }
  /** Parse and validate a preset file. Throws StructureError (codes: corrupted-preset, unsupported-format, incompatible-version, and the validation codes). */
  function loadPreset(text) {
    if (typeof text !== 'string' || text.length > 2000000) throw new StructureError('corrupted-preset', 'A preset is a JSON text of at most 2 MB');
    let j; try { j = JSON.parse(text); } catch (e) { throw new StructureError('corrupted-preset', 'The preset is not valid JSON: ' + e.message); }
    if (!j || j.format !== 'eightmax-tournament-preset') throw new StructureError('unsupported-format', 'Not an EightMax tournament preset');
    if (j.version !== 1) throw new StructureError('incompatible-version', 'Tournament preset version ' + j.version + ' is not supported (this Workbench reads version 1)');
    if (typeof j.name !== 'string' || !j.name.trim()) throw new StructureError('invalid-name', 'The preset has no name');
    assertStructure(j.structure); if (j.payouts !== null && j.payouts !== undefined) assertPayouts(j.payouts);
    return { name: j.name, structure: j.structure, payouts: j.payouts || null };
  }

  // ------------------------------------------------------------------ payouts
  const PAYOUT_PRESETS = Object.freeze({
    'winner-takes-all': { name: 'Winner takes all', places: [10000] },
    'top-2': { name: 'Two places: 65 / 35 %', places: [6500, 3500] },
    'top-3': { name: 'Three places: 50 / 30 / 20 %', places: [5000, 3000, 2000] },
    'top-4': { name: 'Four places: 40 / 30 / 20 / 10 %', places: [4000, 3000, 2000, 1000] },
  });
  function payoutPreset(id, prizePool = 1000) {
    const p = PAYOUT_PRESETS[id]; if (!p) throw new StructureError('unknown-payout', 'Unknown payout structure "' + id + '" (' + Object.keys(PAYOUT_PRESETS).join(', ') + ', or custom percentages)');
    return { schema: 'eightmax-payout-structure', schemaVersion: 1, id, name: p.name, prizePool, places: p.places.slice() };
  }
  /** Custom payouts from percentages (at most two decimals each, e.g. [60, 25, 15]). */
  function payoutsFromPercent(percent, prizePool = 1000, name) {
    if (!Array.isArray(percent) || !percent.length) throw new StructureError('invalid-payouts', 'Give at least one payout percentage');
    const places = percent.map((p) => { const bp = Math.round(Number(p) * 100); if (!Number.isFinite(Number(p)) || Math.abs(bp - Number(p) * 100) > 1e-6) throw new StructureError('invalid-payouts', 'Payout percentages have at most two decimals: ' + p); return bp; });
    return assertPayouts({ schema: 'eightmax-payout-structure', schemaVersion: 1, id: 'custom', name: name || 'Custom: ' + percent.join(' / ') + ' %', prizePool, places });
  }
  function validatePayouts(p, players) {
    const errors = [], bad = (code, field, message) => errors.push({ code, field, message });
    if (!p || typeof p !== 'object') { bad('invalid-payouts', '', 'Payouts are an object'); return { ok: false, errors }; }
    if (p.schemaVersion !== undefined && p.schemaVersion !== 1) bad('incompatible-version', 'schemaVersion', 'Payout structure version ' + p.schemaVersion + ' is not supported');
    if (!isInt(p.prizePool) || p.prizePool < 0 || p.prizePool > LIMITS.maxPool) bad('invalid-prize-pool', 'prizePool', 'The simulated prize pool is a whole number from 0 to ' + LIMITS.maxPool);
    if (!Array.isArray(p.places) || p.places.length < 1 || p.places.length > LIMITS.maxPlaces) bad('invalid-payouts', 'places', 'Between 1 and ' + LIMITS.maxPlaces + ' paid places');
    else {
      if (!p.places.every((x) => isInt(x) && x > 0)) bad('invalid-payouts', 'places', 'Every paid place gets a positive whole number of basis points (1 bp = 0.01 %)');
      else if (p.places.reduce((a, b) => a + b, 0) !== 10000) bad('invalid-payouts', 'places', 'The paid places add up to ' + (p.places.reduce((a, b) => a + b, 0) / 100) + ' %, not 100 %');
      if (p.places.some((x, i) => i > 0 && x > p.places[i - 1])) bad('invalid-payouts', 'places', 'A lower place never pays more than a higher one');
      if (isInt(players) && p.places.length > players) bad('invalid-payouts', 'places', p.places.length + ' paid places for ' + players + ' players: at most one place per player');
    }
    return { ok: errors.length === 0, errors };
  }
  function assertPayouts(p, players) { const v = validatePayouts(p, players); if (!v.ok) throw new StructureError(v.errors[0].code, v.errors.map((e) => e.message).join('; '), v.errors[0].field); return p; }
  /** Prize per place (1st first): floor shares, then the rounding remainder one unit at a time from 1st place on. Sums to the pool. */
  function prizeAmounts(p) {
    assertPayouts(p);
    const out = p.places.map((bp) => Math.floor(p.prizePool * bp / 10000)); let left = p.prizePool - out.reduce((a, b) => a + b, 0);
    for (let k = 0; left > 0; k = (k + 1) % out.length, left--) out[k]++;
    return out;
  }

  /**
   * Finishing places of the players eliminated in one hand.
   *   remaining: players who STARTED the hand (R); eliminated: [{ seat, startStack }]; button: that hand's button seat; seats: table size.
   * Returns [{ seat, place, tiedWith: [seats] }] (place = the best place of a tie group; tied players get the same place).
   */
  function placesForHand(remaining, eliminated, button, seats) {
    const E = eliminated.length, bottom = remaining - E + 1; if (!E) return [];
    const sorted = eliminated.slice().sort((a, b) => b.startStack - a.startStack || ((a.seat - button - 1 + seats) % seats) - ((b.seat - button - 1 + seats) % seats));
    const out = []; let k = 0;
    while (k < sorted.length) {
      let j = k; while (j + 1 < sorted.length && sorted[j + 1].startStack === sorted[k].startStack) j++;
      const group = sorted.slice(k, j + 1), place = bottom + k;
      for (const g of group) out.push({ seat: g.seat, place, tiedWith: group.length > 1 ? group.map((x) => x.seat) : [] });
      k = j + 1;
    }
    return out;
  }
  /**
   * Prize per finishing record. finishers: [{ seat, place, tiedWith: [...], button (that hand's button), seats }]. Players in a tie share
   * the prizes of the places they occupy (place .. place + group size - 1) equally; the remainder goes one unit each in seat order from
   * the left of the button. Returns Map seat -> prize. Places beyond the paid places win 0.
   */
  function prizesForFinishers(payouts, finishers) {
    const amounts = prizeAmounts(payouts), prizeOf = (place) => (place >= 1 && place <= amounts.length ? amounts[place - 1] : 0), out = new Map(), done = new Set();
    for (const f of finishers) {
      if (done.has(f.seat)) continue;
      if (!f.tiedWith || !f.tiedWith.length) { out.set(f.seat, prizeOf(f.place)); done.add(f.seat); continue; }
      const group = f.tiedWith.slice().sort((a, b) => ((a - f.button - 1 + f.seats) % f.seats) - ((b - f.button - 1 + f.seats) % f.seats));
      let total = 0; for (let k = 0; k < group.length; k++) total += prizeOf(f.place + k);
      const share = Math.floor(total / group.length), odd = total % group.length;
      group.forEach((s, j) => { out.set(s, share + (j < odd ? 1 : 0)); done.add(s); });
    }
    return out;
  }

  return { ANTE_TYPES, PROGRESSIONS, SPEEDS, LIMITS, PRESETS, DEFAULT_PRESET, PAYOUT_PRESETS, StructureError, preset, validateStructure, assertStructure, breakAfter, timeSchedule, segmentAt, levelForHand, stakesOf,
    structureFromOptions, savePreset, loadPreset, payoutPreset, payoutsFromPercent, validatePayouts, assertPayouts, prizeAmounts, placesForHand, prizesForFinishers };
});
