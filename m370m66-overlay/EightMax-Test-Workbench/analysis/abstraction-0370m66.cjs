'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.6 (package H, design section 4 item 4): LABELLED ABSTRACTION of a heads-up DCFR tree that
 * does not fit memory. OPT-IN, never silent.
 *
 * Settings of the linked analyzer (analysis/linked-analyzer.cjs; both default OFF in the product):
 *   abstractUpstreamWhenOverMemory      an INTERMEDIATE heads-up DCFR stage (it only propagates ranges to the next street, e.g. the flop
 *                                       stage of a turn or river decision) whose tree estimate (--hu-estimate) is above the memory it may
 *                                       use is solved on an EXPLICITLY ABSTRACTED tree: fewer bet sizes and a lower raise cap, first on the
 *                                       streets AFTER the stage street (inside the stage tree), then on the stage street itself. The
 *                                       recorded actions of the stage street stay in the tree at their exact amounts (the translator adds
 *                                       every recorded size and raises the cap when the recorded line needs it). The decision's own street
 *                                       is then solved on its exact tree.
 *   abstractLaterStreetsWhenOverMemory  the FINAL stage (the decision's own street) whose tree is above the memory: only the streets AFTER
 *                                       the decision street are abstracted (bet sizes; the raise cap is one number for every street of a
 *                                       cfg, so it is never lowered here); the decision street keeps its exact menu.
 * The levels (LADDER) are tried in order; the first whose --hu-estimate fits min(memory argument, solver guard maximum) is used. If none
 * fits, the stage is refused exactly as without the setting (hu-memory-refused), with every attempt listed.
 * An abstracted result has the result class 'approximate-abstracted' (src/solver-analysis-result.js; never 'approximate'), the warning
 * 'abstracted-tree', and linked.abstraction plus linked.stages[i].abstraction listing EVERY mapping: per street, side and bet / raise
 * list the exact and the abstracted sizes and the sizes removed (an action removed from the abstracted tree does not exist in it: it is
 * mapped to nothing, and no recorded action uses it), the raise cap (exact -> abstracted), and every recorded action of the stage with
 * its slot and amount in the exact and in the abstracted tree. The quality checks are computed as usual. Coverage tables count these
 * results SEPARATELY from exact-tree results (tools/solver-coverage-0370m65.cjs, tools/decisions62-0370m65.cjs, the report and the UI).
 * BENCHMARK_SETTINGS: the benchmark configuration of package B turns abstractUpstreamWhenOverMemory ON (labelled); the product does not.
 * Pure (no I/O). */
const TOOL = 'analysis/abstraction-0370m66.cjs';
const STREETS = Object.freeze(['flop', 'turn', 'river']);
const SETTINGS_DEFAULTS = Object.freeze({ abstractUpstreamWhenOverMemory: false, abstractLaterStreetsWhenOverMemory: false });
const BENCHMARK_SETTINGS = Object.freeze({ abstractUpstreamWhenOverMemory: true, abstractLaterStreetsWhenOverMemory: false,
  label: 'benchmark configuration (package B): abstractUpstreamWhenOverMemory ON - intermediate heads-up stages that do not fit memory use a labelled abstracted tree; results approximate-abstracted, counted separately' });
const RESULT_CLASS = 'approximate-abstracted';
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const clone = (x) => JSON.parse(JSON.stringify(x));
const toks = (t) => String(t || '').split(/[ ,;\t]+/).filter((x) => x.length);

/** The sizes of a level: base {flop|turn|river: {bet, raise}} (src/solver-translate-536.js HU_DEFAULT_SIZES) with changes. */
function sizesWith(base, change) { const out = {}; for (const s of STREETS) out[s] = Object.assign({ bet: base[s].bet, raise: base[s].raise }, change[s] || {}); return out; }
/** One bet size + all-in from a size string ('33,66,a' -> '66,a': the largest non-all-in size; 'a' stays 'a'; '' stays ''). */
function oneSize(text) { const t = toks(text), n = t.filter((x) => !/^a/i.test(x)); return n.length ? [n[n.length - 1]].concat(t.some((x) => /^a/i.test(x)) ? ['a'] : []).join(',') : t.join(','); }

/** The levels for a stage rooted at `street`. scope 'upstream' (an intermediate stage) or 'later-streets' (the final stage: only the
 *  streets after `street`). base: HU_DEFAULT_SIZES; maxBets: the cfg default (3). Every level is cumulative; levels equal to the one
 *  before are dropped. [{id, text, huSizes, maxBets}] */
function ladder(scope, street, base, maxBets) {
  const i = STREETS.indexOf(street); if (i < 0) return [];
  const later = STREETS.slice(i + 1), own = street, out = [];
  if (!later.length && scope === 'later-streets') return [];
  const add = (id, text, ch, mb) => {
    const huSizes = sizesWith(base, ch), key = JSON.stringify([huSizes, mb]);
    if (out.length ? key === JSON.stringify([out[out.length - 1].huSizes, out[out.length - 1].maxBets]) : key === JSON.stringify([sizesWith(base, {}), maxBets])) return;
    out.push({ id, text, huSizes, maxBets: mb });
  };
  const ch = {}, set = (s, k, v) => { ch[s] = Object.assign({}, ch[s] || {}, { [k]: v }); };
  if (scope === 'upstream') {
    for (const s of later) set(s, 'raise', 'a');
    add('U1', 'later streets (' + later.join(', ') + '): raises all-in only', clone(ch), maxBets);
    const mb2 = Math.min(maxBets, 2); add('U2', 'U1 + raise cap ' + mb2 + ' bets per street (raised again where the recorded line needs it)', clone(ch), mb2);
    set(own, 'bet', oneSize(base[own].bet)); set(own, 'raise', 'a');
    add('U3', 'U2 + the stage street (' + own + '): one bet size + all-in, raises all-in only (the recorded sizes stay in the tree)', clone(ch), mb2);
    for (const s of later) set(s, 'bet', 'a');
    add('U4', 'U3 + later streets: bets all-in only', clone(ch), mb2);
    if (later.includes('river')) { set('river', 'bet', ''); set('river', 'raise', ''); add('U5', 'U4 + river: no bets (check down)', clone(ch), mb2); }
    add('U6', 'U5 + raise cap 1 bet per street (raised again where the recorded line needs it)', clone(ch), Math.min(maxBets, 1));
  } else {
    for (const s of later) set(s, 'raise', 'a');
    add('F1', 'later streets (' + later.join(', ') + '): raises all-in only', clone(ch), maxBets);
    for (const s of later) set(s, 'bet', oneSize(base[s].bet));
    add('F2', 'F1 + later streets: one bet size + all-in', clone(ch), maxBets);
    for (const s of later) set(s, 'bet', 'a');
    add('F3', 'F2 + later streets: bets all-in only', clone(ch), maxBets);
    if (later.includes('river')) { set('river', 'bet', ''); set('river', 'raise', ''); add('F4', 'F3 + river: no bets (check down)', clone(ch), maxBets); }
  }
  return out;
}

/** Every mapping of an abstracted translation against the exact one (both src/solver-translate-536.js translate536 hu-dcfr results). */
function mappings(exact, abst) {
  const lists = [], rootIdx = STREETS.indexOf(exact.rootStreet);
  for (let s = Math.max(0, rootIdx); s < 3; s++) for (const which of ['bet', 'raise']) for (let p = 0; p < 2; p++) {
    const e = toks(exact.cfg.sizes[which][s][p]), a = toks(abst.cfg.sizes[which][s][p]);
    lists.push({ street: STREETS[s], side: p === 0 ? 'OOP' : 'IP', which, exact: e.join(','), abstracted: a.join(','), changed: e.join(',') !== a.join(','),
      removed: e.filter((x) => !a.includes(x)).map((x) => ({ size: x, mappedTo: null, note: 'removed from the abstracted tree (no action of that size exists there; no recorded action uses it)' })),
      added: a.filter((x) => !e.includes(x)) });
  }
  const recorded = (exact.steps || []).map((x, i) => { const y = (abst.steps || [])[i] || null;
    return { historyIndex: x.historyIndex, street: x.street, position: x.position, type: x.type, toBB: x.toBB, exactSlot: x.slot, abstractedSlot: y ? y.slot : null,
      exactEngineTo: x.engineTo, abstractedEngineTo: y ? y.engineTo : null, sameAmount: !!y && Math.abs(Number(y.engineTo) - Number(x.engineTo)) <= 1e-3 && y.historyIndex === x.historyIndex }; });
  return { sizeLists: lists, maxBets: { exact: exact.maxBets, abstracted: abst.maxBets }, recordedActions: recorded,
    allRecordedActionsExact: recorded.every((r) => r.sameAmount), translatorChanges: (abst.changes || []).slice() };
}

/** The stage record of an applied abstraction. */
function record(scope, level, exact, abst, attempts, limitMiB) {
  const m = mappings(exact, abst);
  return { applied: true, scope, setting: scope === 'upstream' ? 'abstractUpstreamWhenOverMemory' : 'abstractLaterStreetsWhenOverMemory', resultClass: RESULT_CLASS, level: level.id, text: level.text,
    memoryLimitMiB: limitMiB, attempts, mappings: m, label: labelOf(scope, level, exact.rootStreet) };
}
function labelOf(scope, level, street) {
  return 'ABSTRACTED ' + (scope === 'upstream' ? 'upstream ' + street + ' tree (range propagation only)' : 'later streets of the ' + street + ' tree') + ': level ' + level.id + ' - ' + level.text;
}

/** Summary for linked.abstraction from the stage records (null when no stage was abstracted). */
function summary(stageRecords, settings) {
  const st = (stageRecords || []).filter((s) => isObj(s.abstraction) && s.abstraction.applied === true);
  const tried = (stageRecords || []).filter((s) => isObj(s.abstraction) && s.abstraction.applied === false);
  if (!st.length && !tried.length) return null;
  return { applied: st.length > 0, resultClass: st.length ? RESULT_CLASS : null, settings: Object.assign({}, SETTINGS_DEFAULTS, settings || {}),
    stages: st.map((s) => ({ index: s.index, street: s.street, scope: s.abstraction.scope, level: s.abstraction.level, text: s.abstraction.text, label: s.abstraction.label,
      changedLists: s.abstraction.mappings.sizeLists.filter((l) => l.changed).length, maxBets: s.abstraction.mappings.maxBets, recordedActions: s.abstraction.mappings.recordedActions.length })),
    notFitting: tried.map((s) => ({ index: s.index, street: s.street, scope: s.abstraction.scope, attempts: s.abstraction.attempts })) };
}

/** true when a (version 2) result used an abstracted tree (whatever its class). */
function isAbstracted(r) { return !!(isObj(r) && isObj(r.linked) && isObj(r.linked.abstraction) && r.linked.abstraction.applied === true); }

module.exports = Object.freeze({ TOOL, STREETS, SETTINGS_DEFAULTS, BENCHMARK_SETTINGS, RESULT_CLASS, oneSize, ladder, mappings, record, summary, isAbstracted });
