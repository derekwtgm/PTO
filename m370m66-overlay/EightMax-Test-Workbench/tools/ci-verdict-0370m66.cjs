'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.6 (package R-W2, design m66 section 7): the judges of the release CI
 * (ci-drafts/windows-0370-m66.yml) and of the compatibility part of RUN-0370-MILESTONE6.6-TESTS.cmd. Files in, one class out; it starts
 * no program. Classes: PASS, FAIL, WARNING, BLOCKED, SKIPPED, CANCELLED, TIMED OUT, NOT RUN - only PASS is a pass.
 *
 *   node tools/ci-verdict-0370m66.cjs cell DIR        judge one compatibility cell (Workbench + engine): DIR/params.json and the files
 *                                                     the cell step wrote (below); writes DIR/cell-result.json; exit 0 only for PASS
 *   node tools/ci-verdict-0370m66.cjs suite DIR ITEM  judge a node --test run: DIR/tests.tap, DIR/tests.exit, DIR/timeout.txt (when the
 *                                                     step's own timer stopped it), DIR/gate.txt (extra gate lines, each a FAIL);
 *                                                     writes DIR/suite-result.json; exit 0 only for PASS
 *   node tools/ci-verdict-0370m66.cjs verdict --plan PLAN.json --needs NEEDS.json --results DIR [--out DIR]
 *                                                     the final table: every item of the plan with one class; writes verdict.json and
 *                                                     verdict.md; exit 0 only when every requested item is PASS
 *
 * Cell files (all text; a missing file means the step did not get that far):
 *   params.json        {item, workbench, engineId, build, expect: "result" | "result-or-refusal", identityFrom: "launcher" | "tool"}
 *   select.exit        exit code of ENGINES.cmd select ID (or the engine manager's select)
 *   identity.exit / identity.out.txt          RUN-SOLVER-ANALYSIS.cmd identity (text)
 *   identity-tool.exit / identity-tool.json   tools/solver-analysis-0370m64.cjs identity --engine-manager --json (identityFrom "tool")
 *   analyze.exit / analyze.json               the short analysis (--json on stdout)
 *   timeout.txt        a line per step that the step's own timer stopped (TIMED OUT, never a pass)
 *   not-run.txt        the cell could not start (for example the 6.6 ZIP is missing because the package job failed): BLOCKED
 * "result-or-refusal" (the 5.1 rollback only): the analysis may instead be REFUSED by the Workbench with an engine-* code before any
 * training (m66-design 0.4: features an older engine lacks are refused, never emulated); that refusal is the designed behaviour of the
 * Workbench with that engine and is reported as "PASS (refused as designed: CODE)". Any other outcome is a FAIL. */
const fs = require('node:fs'), path = require('node:path');

const CLASSES = Object.freeze(['PASS', 'FAIL', 'WARNING', 'BLOCKED', 'SKIPPED', 'CANCELLED', 'TIMED OUT', 'NOT RUN']);
const readText = (f) => { try { const b = fs.readFileSync(f); return (b[0] === 0xff && b[1] === 0xfe) ? b.slice(2).toString('utf16le') : b.toString('utf8').replace(/^\uFEFF/, ''); } catch (e) { return null; } };
const readJson = (f) => { const t = readText(f); if (t === null) return { missing: true }; try { return { doc: JSON.parse(t) }; } catch (e) { return { bad: e.message }; } };
const readExit = (f) => { const t = readText(f); if (t === null) return null; const m = /-?\d+/.exec(t); return m ? Number(m[0]) : NaN; };
const writeJson = (f, d) => fs.writeFileSync(f, JSON.stringify(d, null, 1) + '\n');

/** The identity of the launcher text: "VERIFIED EightMax V build B ..." and "Active engine: ID (...)". */
function parseIdentityText(t) {
  const v = /^VERIFIED EightMax (\S+) build ([0-9a-f]{16})\b/m.exec(t || ''), a = /^Active engine: (\S+) \(/m.exec(t || '');
  return { verified: !!v, version: v ? v[1] : null, build: v ? v[2] : null, engineId: a ? a[1] : null };
}

function judgeCell(dir) {
  const reasons = [], details = {}, pj = readJson(path.join(dir, 'params.json'));
  const out = (cls) => ({ format: 'eightmax-ci-cell', version: 1, item: (pj.doc && pj.doc.item) || path.basename(dir), class: cls, reasons, details });
  if (!pj.doc) { reasons.push('params.json ' + (pj.missing ? 'missing' : 'unreadable: ' + pj.bad)); return out('NOT RUN'); }
  const p = pj.doc; details.params = p;
  if (!p.engineId || !/^[0-9a-f]{16}$/.test(String(p.build)) || !['result', 'result-or-refusal'].includes(p.expect) || !['launcher', 'tool'].includes(p.identityFrom)) {
    reasons.push('params.json incomplete (engineId, build, expect, identityFrom)'); return out('FAIL');
  }
  const to = readText(path.join(dir, 'timeout.txt'));
  if (to && to.trim()) { reasons.push('stopped by the step timer: ' + to.trim().split(/\r?\n/).join('; ')); return out('TIMED OUT'); }
  // the cell step could not start (the Workbench ZIP of a job it needs is missing): BLOCKED, with the step's reason
  const nr = readText(path.join(dir, 'not-run.txt'));
  if (nr && nr.trim()) { reasons.push(nr.trim()); return out('BLOCKED'); }
  const sel = readExit(path.join(dir, 'select.exit'));
  if (sel === null) { reasons.push('the engine was not selected (no select.exit)'); return out('NOT RUN'); }
  details.selectExit = sel;
  if (sel !== 0) { reasons.push('selecting ' + p.engineId + ' failed (exit ' + sel + ')'); return out('FAIL'); }
  // identity
  const idExit = readExit(path.join(dir, 'identity.exit'));
  if (idExit === null) { reasons.push('the launcher identity did not run (no identity.exit)'); return out('NOT RUN'); }
  const text = parseIdentityText(readText(path.join(dir, 'identity.out.txt'))); details.identityExit = idExit; details.launcherIdentity = text;
  let idOk;
  if (p.identityFrom === 'launcher') {
    idOk = idExit === 0 && text.verified && text.build === p.build && text.engineId === p.engineId;
    if (!idOk) reasons.push('launcher identity: exit ' + idExit + ', verified ' + text.verified + ', build ' + text.build + ' (expected ' + p.build + '), active engine ' + text.engineId + ' (expected ' + p.engineId + ')');
  } else {
    const te = readExit(path.join(dir, 'identity-tool.exit')), tj = readJson(path.join(dir, 'identity-tool.json'));
    if (te === null) { reasons.push('the engine-manager identity did not run (no identity-tool.exit)'); return out('NOT RUN'); }
    // the engine id is solver.engineId in the tool's real output (CI run 49923812397, matrix wb65-536); an earlier draft read engine.engineId,
    // a field the tool does not write, so a correct identity was judged FAIL
    const d = tj.doc || {}, sol = d.solver || {};
    details.identityToolExit = te; details.toolIdentity = { ok: d.ok, engineId: sol.engineId, build: sol.build, version: sol.version };
    // the launcher identity of this Workbench is recorded (Milestone 6.5: it checks the pinned 5.35 program; it must still pass)
    idOk = idExit === 0 && te === 0 && d.ok === true && sol.engineId === p.engineId && sol.build === p.build;
    if (!idOk) reasons.push('identity: launcher exit ' + idExit + '; engine manager exit ' + te + ', ok ' + d.ok + ', engine ' + sol.engineId + ' (expected ' + p.engineId + '), build ' + sol.build + ' (expected ' + p.build + ')');
  }
  // the short analysis
  const anExit = readExit(path.join(dir, 'analyze.exit'));
  if (anExit === null) { reasons.push('the short analysis did not run (no analyze.exit)'); return out(idOk ? 'NOT RUN' : 'FAIL'); }
  const aj = readJson(path.join(dir, 'analyze.json')), a = aj.doc;
  details.analyzeExit = anExit;
  let anOk = false, refusal = null;
  if (!a) reasons.push('analyze.json ' + (aj.missing ? 'missing' : 'unreadable: ' + aj.bad));
  else {
    const src = a.source || {}, sol = a.solver || {}, errs = Array.isArray(a.errors) ? a.errors : [], val = a.validation || {};
    details.analysis = { sourceKind: src.kind, build: sol.build, engineId: sol.engineId, errors: errs.map((e) => e && e.code), validationOk: val.ok, coverage: a.coverage && a.coverage.status };
    if (anExit === 0 && src.kind === 'native-calculation' && sol.build === p.build && sol.engineId === p.engineId && errs.length === 0 && val.ok === true) anOk = true;
    else if (p.expect === 'result-or-refusal' && anExit === 1 && src.kind === 'none' && errs.length > 0 && /^engine-[a-z-]+$/.test(String(errs[0] && errs[0].code)) && val.ok === true
      && (sol.build === undefined || sol.build === null || sol.build === p.build)) { anOk = true; refusal = errs[0].code; }
    else reasons.push('analysis: exit ' + anExit + ', source ' + src.kind + ', build ' + sol.build + ' (expected ' + p.build + '), engine ' + sol.engineId + ', errors ' + (errs.map((e) => e && e.code).join(',') || 'none') + ', validation ' + val.ok);
  }
  if (idOk && anOk) { if (refusal) { details.refusedAsDesigned = refusal; reasons.push('refused as designed: ' + refusal); } return out('PASS'); }
  return out('FAIL');
}

/** {tests, pass, fail, cancelled, skipped, todo} of a TAP file (the totals the node test runner prints last), null when absent. */
function tapTotals(t) {
  const o = {}; for (const k of ['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo']) { const m = [...(t || '').matchAll(new RegExp('^# ' + k + ' (\\d+)\\s*$', 'gm'))].pop(); if (m) o[k] = Number(m[1]); }
  return o.tests === undefined || o.pass === undefined ? null : o;
}

function judgeSuite(dir, item) {
  const reasons = [], details = {}, out = (cls) => ({ format: 'eightmax-ci-suite', version: 1, item, class: cls, reasons, details });
  const to = readText(path.join(dir, 'timeout.txt'));
  const tap = readText(path.join(dir, 'tests.tap')), ex = readExit(path.join(dir, 'tests.exit')), tot = tapTotals(tap);
  // gate lines first (review R-W2 MINOR-3): a gate that stopped the step before the suite ("the folder is not clean: ...", "native\mwcli.exe
  // is not the shipped 5.1 CLI") is a FAIL with its own text, whether or not a TAP exists
  const gate = (readText(path.join(dir, 'gate.txt')) || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  details.exit = ex; details.totals = tot; details.gate = gate;
  if (to && to.trim()) { reasons.push('stopped by the step timer: ' + to.trim()); for (const g of gate) reasons.push('gate: ' + g); return out('TIMED OUT'); }
  if (gate.length) {
    for (const g of gate) reasons.push('gate: ' + g);
    reasons.push(tot ? 'suite totals: ' + tot.tests + ' tests, ' + tot.pass + ' pass, ' + tot.fail + ' fail' : 'no suite totals (' + (tap === null ? 'no tests.tap' : 'the run did not finish') + ')');
    return out('FAIL');
  }
  if (tap === null || ex === null) { reasons.push('no ' + (tap === null ? 'tests.tap' : 'tests.exit')); return out('NOT RUN'); }
  if (!tot) { reasons.push('no test totals in tests.tap (the run did not finish)'); return out('NOT RUN'); }
  if (tot.fail > 0) { reasons.push(tot.fail + ' test(s) failed'); return out('FAIL'); }
  if (tot.cancelled > 0) { reasons.push(tot.cancelled + ' test(s) cancelled'); return out('CANCELLED'); }
  if (ex !== 0) { reasons.push('node --test exit ' + ex + ' without a failed or cancelled test'); return out('FAIL'); }
  if (tot.tests === 0) { reasons.push('no test ran'); return out('NOT RUN'); }
  if (tot.skipped > 0 || tot.todo > 0) reasons.push((tot.skipped || 0) + ' test(s) SKIPPED and ' + (tot.todo || 0) + ' todo - not passes; the tests that ran passed');
  return out('PASS');
}

/**
 * plan: {items: [{item, job, file, requested, matrix?}]} - file is relative to the results folder (the artifacts of every job).
 * needs: toJSON(needs) of the verdict job ({job: {result: success|failure|cancelled|skipped, outputs}}).
 */
function verdict(plan, needs, resultsDir) {
  const rows = [];
  for (const it of plan.items || []) {
    const job = (needs || {})[it.job], jr = job ? job.result : null, row = { item: it.item, job: it.job, jobResult: jr || 'absent', class: null, detail: '' };
    if (!it.requested) { row.class = 'NOT RUN'; row.detail = 'not requested by the CI request'; rows.push(row); continue; }
    const f = it.file ? path.join(resultsDir, it.file) : null, r = f ? readJson(f) : { missing: true }, doc = r.doc;
    if (!job) { row.class = 'NOT RUN'; row.detail = 'job ' + it.job + ' is not in needs'; }
    else if (!doc) {
      if (jr === 'cancelled') { row.class = 'CANCELLED'; row.detail = 'job cancelled; no result file'; }
      else if (jr === 'skipped') { const dep = Object.entries(needs).filter(([k, v]) => (it.dependsOn || []).includes(k) && v.result !== 'success'); row.class = dep.length ? 'BLOCKED' : 'SKIPPED'; row.detail = dep.length ? 'blocked by ' + dep.map(([k, v]) => k + ' ' + v.result).join(', ') : 'job skipped'; }
      else { row.class = 'NOT RUN'; row.detail = 'no result file ' + it.file + (r.bad ? ' (unreadable: ' + r.bad + ')' : '') + '; job ' + jr; }
    } else {
      const c = CLASSES.includes(doc.class) ? doc.class : null;
      row.detail = (doc.reasons || []).join('; ');
      if (!c) { row.class = 'FAIL'; row.detail = 'result file without a known class: ' + JSON.stringify(doc.class); }
      else if (jr === 'cancelled' && !it.matrix) { row.class = 'CANCELLED'; row.detail = 'job cancelled (its file said ' + c + ')'; }
      else if (c === 'PASS' && !it.matrix && jr !== 'success') { row.class = 'FAIL'; row.detail = 'the file says PASS but job ' + it.job + ' ended ' + jr; }
      else if (it.matrix) {
        // a matrix job's result is that of all its legs (one failed cell makes it "failure"), so each leg has its own end marker
        // job-end.json beside its cell-result.json, written by the judge step: {cellStep: <outcome of the cell step>, judgeExit}
        // (review R-W2 MINOR-2). A cell PASS stands only with cellStep "success"; a cancelled leg is CANCELLED whatever its file says.
        const ef = readJson(path.join(path.dirname(f), 'job-end.json')), end = ef.doc, step = end && end.cellStep;
        row.leg = end ? { cellStep: step, judgeExit: end.judgeExit } : 'absent';
        if (step === 'cancelled' || (!end && jr === 'cancelled')) { row.class = 'CANCELLED'; row.detail = 'leg cancelled (' + (end ? 'cellStep cancelled' : 'no end marker job-end.json; job cancelled') + '; its file said ' + c + ')'; }
        else if (!end) { row.class = c === 'PASS' ? 'FAIL' : c; row.detail = 'no end marker job-end.json for this leg (' + (ef.bad ? 'unreadable: ' + ef.bad : 'missing') + '; job ' + jr + '; its file said ' + c + ')' + (row.detail ? '; ' + row.detail : ''); }
        else if (c === 'PASS' && step !== 'success') { row.class = 'FAIL'; row.detail = 'the file says PASS but the cell step of this leg ended ' + step; }
        else row.class = c;
      }
      else row.class = c;
    }
    rows.push(row);
  }
  const requested = rows.filter((r, i) => plan.items[i].requested);
  const overall = requested.length && requested.every((r) => r.class === 'PASS') ? 'PASS' : (requested.some((r) => r.class === 'FAIL') ? 'FAIL' : (requested.length ? 'NOT PASS' : 'NOT RUN'));
  const counts = Object.fromEntries(CLASSES.map((c) => [c, rows.filter((r) => r.class === c).length]));
  return { format: 'eightmax-ci-verdict', version: 1, overall, counts, rows };
}

function table(v) {
  const esc = (s) => String(s).replace(/\|/g, '/').replace(/\r?\n/g, ' ');
  const lines = ['| Item | Class | Job (result) | Detail |', '|---|---|---|---|'];
  for (const r of v.rows) lines.push('| ' + esc(r.item) + ' | ' + r.class + ' | ' + esc(r.job) + ' (' + r.jobResult + ') | ' + esc(r.detail).slice(0, 400) + ' |');
  lines.push('', 'Overall: **' + v.overall + '** (' + CLASSES.filter((c) => v.counts[c]).map((c) => c + ' ' + v.counts[c]).join(', ') + '). Only PASS is a pass.');
  return lines.join('\n') + '\n';
}

function main(argv) {
  const [verb, ...a] = argv;
  if (verb === 'cell' && a.length === 1) { const r = judgeCell(a[0]); writeJson(path.join(a[0], 'cell-result.json'), r); process.stdout.write(r.item + ': ' + r.class + (r.reasons.length ? ' - ' + r.reasons.join('; ') : '') + '\n'); return r.class === 'PASS' ? 0 : 1; }
  if (verb === 'suite' && a.length === 2) { const r = judgeSuite(a[0], a[1]); writeJson(path.join(a[0], 'suite-result.json'), r); process.stdout.write(r.item + ': ' + r.class + (r.reasons.length ? ' - ' + r.reasons.join('; ') : '') + '\n'); return r.class === 'PASS' ? 0 : 1; }
  if (verb === 'verdict') {
    const o = {}; for (let i = 0; i < a.length; i += 2) { if (!/^--(plan|needs|results|out)$/.test(a[i]) || a[i + 1] === undefined) throw new Error('verdict --plan PLAN.json --needs NEEDS.json --results DIR [--out DIR]'); o[a[i].slice(2)] = a[i + 1]; }
    if (!o.plan || !o.needs || !o.results) throw new Error('verdict --plan PLAN.json --needs NEEDS.json --results DIR [--out DIR]');
    const v = verdict(JSON.parse(readText(o.plan)), JSON.parse(readText(o.needs)), o.results), md = table(v), outDir = o.out || o.results;
    fs.mkdirSync(outDir, { recursive: true }); writeJson(path.join(outDir, 'verdict.json'), v); fs.writeFileSync(path.join(outDir, 'verdict.md'), md);
    process.stdout.write(md); return v.overall === 'PASS' ? 0 : 1;
  }
  process.stderr.write('usage: cell DIR | suite DIR ITEM | verdict --plan PLAN.json --needs NEEDS.json --results DIR [--out DIR]\n'); return 2;
}

module.exports = { CLASSES, parseIdentityText, judgeCell, tapTotals, judgeSuite, verdict, table };
if (require.main === module) { try { process.exitCode = main(process.argv.slice(2)); } catch (e) { process.stderr.write(String(e.message || e) + '\n'); process.exitCode = 2; } }
