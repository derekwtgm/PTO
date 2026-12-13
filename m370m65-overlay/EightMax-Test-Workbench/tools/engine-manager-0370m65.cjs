'use strict';
/* EightMax Test Workbench 0.37.0 Milestone 6.5: the engine manager command line (ENGINES.cmd on Windows).
 *
 *   node tools/engine-manager-0370m65.cjs list                          every engine: usable or rejected (code and reason), the selection
 *   node tools/engine-manager-0370m65.cjs verify [ID]                   verifies one engine (or all) again, without the cache
 *   node tools/engine-manager-0370m65.cjs select ID                     selects a usable engine (the selection file is outside the package)
 *   node tools/engine-manager-0370m65.cjs rollback                      selects the previous engine
 *   node tools/engine-manager-0370m65.cjs install FOLDER --trust FILE [--to auto|package|user] [--replace]
 *   node tools/engine-manager-0370m65.cjs capabilities [ID]             the capabilities in use (engine in effect when no ID)
 *   node tools/engine-manager-0370m65.cjs hardware [ID]                 mwcli --hardware (5.36+; advice only, nothing is applied)
 * Options: --json (one JSON document on stdout), --data-dir DIR (else EIGHTMAX_WB_DATA or the user data dir), --root APP (tests).
 * Exit codes: 0 ok; 1 refused (an engine rejected, selection or install refused, feature missing); 2 usage; 3 no usable engine.
 * The development override EIGHTMAX_M65_MWCLI (Linux only) is shown with the label dev-override. Nothing here starts a process itself:
 * engines run only through analysis/mwcli-bridge.cjs (inside analysis/engine-manager.cjs). */
const path = require('node:path');
const EM = require('../analysis/engine-manager.cjs');

const VERBS = Object.freeze(['list', 'verify', 'select', 'rollback', 'install', 'capabilities', 'hardware']);
const EXIT = Object.freeze({ ok: 0, refused: 1, usage: 2, noEngine: 3 });

function parse(argv) {
  const a = argv.slice(), o = { verb: null, args: [], json: false, dataDir: null, root: null, trust: null, to: 'auto', replace: false };
  while (a.length) {
    const k = a.shift(), v = () => { const x = a.shift(); if (x === undefined) throw new Error(k + ' needs a value'); return x; };
    if (k === '--json') o.json = true; else if (k === '--data-dir') o.dataDir = path.resolve(v()); else if (k === '--root') o.root = path.resolve(v());
    else if (k === '--trust') o.trust = path.resolve(v()); else if (k === '--to') o.to = v(); else if (k === '--replace') o.replace = true;
    else if (k.startsWith('--')) throw new Error('unknown option ' + k);
    else if (!o.verb) o.verb = k; else o.args.push(k);
  }
  if (!VERBS.includes(o.verb)) throw new Error('usage: engine-manager-0370m65.cjs ' + VERBS.join(' | ') + ' [--json]');
  if (o.verb === 'select' && o.args.length !== 1) throw new Error('usage: select ID');
  if (o.verb === 'install' && (o.args.length !== 1 || !o.trust)) throw new Error('usage: install FOLDER --trust TRUSTED-ENGINES-ADDITION.json [--to auto|package|user] [--replace]');
  if (['list', 'rollback'].includes(o.verb) && o.args.length) throw new Error('usage: ' + o.verb + ' takes no argument');
  if (['verify', 'capabilities', 'hardware'].includes(o.verb) && o.args.length > 1) throw new Error('usage: ' + o.verb + ' [ID]');
  return o;
}

/** one list line; the dev-override label is shown once (its status and its way of selection are already dev-override) */
const line = (x) => (x.usable ? 'USABLE    ' : 'REJECTED  ') + x.engineId + (x.engineVersion ? ' ' + x.engineVersion : '') + (x.build ? ' build ' + x.build : '') + (x.status ? ' [' + x.status + ']' : '')
  + (x.label === EM.DEV_LABEL && x.status !== EM.DEV_LABEL ? ' [dev-override]' : '') + (x.usable ? ' - capabilities: ' + x.capabilitiesSource + (x.features && x.features.ranges ? ', --ranges' : '') : ' - ' + x.code + ': ' + x.reason);

async function run(argv, out) {
  const w = out || ((s) => process.stdout.write(s));
  let o; try { o = parse(argv); } catch (e) { process.stderr.write(e.message + '\n'); return { code: EXIT.usage }; }
  const mgr = EM.createManager({ root: o.root || undefined, dataDir: o.dataDir || undefined });
  const emit = (doc, text, code) => { w(o.json ? JSON.stringify(doc, null, 1) + '\n' : text + '\n'); return { code, doc }; };
  if (mgr.dataDirProblem && ['select', 'rollback', 'install'].includes(o.verb)) return emit(mgr.dataDirProblem, 'REFUSED (' + mgr.dataDirProblem.code + '): ' + mgr.dataDirProblem.message, EXIT.refused);
  if (o.verb === 'list') {
    const l = await mgr.list();
    if (!l.ok) return emit(l, 'ERROR ' + l.code + ': ' + l.message, EXIT.refused);
    const t = ['EightMax engines (' + l.platform + '); selection file: ' + (l.selectionFile || 'none: ' + l.dataDirProblem), ...l.engines.map(line),
      'In effect: ' + (l.current.engineId ? l.current.engineId + ' (' + l.current.how + (l.current.label === EM.DEV_LABEL && l.current.how !== EM.DEV_LABEL ? ', dev-override' : '') + ')' : 'none - ' + l.current.code + ': ' + l.current.message),
      'Selected: ' + (l.selection.selected || '(none: default)') + '; previous: ' + (l.selection.previous || '(none)')];
    if (l.trust.problems.length) t.push('Trust store problems: ' + l.trust.problems.join('; '));
    return emit(l, t.join('\n'), l.current.engineId ? EXIT.ok : EXIT.noEngine);
  }
  if (o.verb === 'verify') {
    if (o.args[0]) { const v = await mgr.verify(o.args[0], { refresh: true }); const s = v.ok ? EM.engineSummary(v.engine) : EM.engineSummary(v.usable === false ? v : null) || v; return emit(s, s.engineId ? line(s) : 'REJECTED ' + v.code + ': ' + v.message, v.ok ? EXIT.ok : EXIT.refused); }
    const all = await mgr.verifyAll({ refresh: true }), docs = all.map((x) => EM.engineSummary(x.ok ? x.engine : x));
    return emit({ ok: docs.every((d) => d.usable), engines: docs }, docs.length ? docs.map(line).join('\n') : 'No engine folder found', docs.length && docs.every((d) => d.usable) ? EXIT.ok : EXIT.refused);
  }
  if (o.verb === 'select' || o.verb === 'rollback') {
    const r = o.verb === 'select' ? await mgr.select(o.args[0]) : await mgr.rollback();
    if (!r.ok) return emit({ ok: false, code: r.code, message: r.message, rejection: r.rejection || null }, 'REFUSED (' + r.code + '): ' + r.message, EXIT.refused);
    return emit({ ok: true, action: r.action, selected: r.selected, previous: r.previous, file: r.file, engine: r.engine.summary() }, (o.verb === 'select' ? 'Selected ' : 'Rolled back to ') + r.selected + ' (previous: ' + (r.previous || 'none') + '); saved in ' + r.file, EXIT.ok);
  }
  if (o.verb === 'install') {
    const r = await mgr.install(path.resolve(o.args[0]), o.trust, { to: o.to, replace: o.replace });
    const doc = r.ok ? Object.assign({}, r, { engine: r.engine.summary() }) : r;
    return emit(doc, r.ok ? 'Installed ' + r.engineId + ' ' + r.engineVersion + ' (build ' + r.build + ') into ' + r.folder + (r.replaced ? ' (replaced)' : '') + '\n  ' + r.steps.join('\n  ') + '\nSelect it with: select ' + r.engineId
      : 'REFUSED (' + r.code + '): ' + r.message + (r.rolledBack ? '\n  rolled back: ' + r.rolledBack.join('; ') : ''), r.ok ? EXIT.ok : EXIT.refused);
  }
  if (o.verb === 'capabilities') {
    const v = o.args[0] ? await mgr.verify(o.args[0]) : await mgr.current();
    if (!v.ok) return emit({ ok: false, code: v.code, message: v.message || v.reason }, 'REFUSED (' + v.code + '): ' + (v.message || v.reason), v.code === EM.CODES.noneUsable ? EXIT.noEngine : EXIT.refused);
    const e = v.engine;
    return emit({ ok: true, engineId: e.engineId, label: e.label, capabilitiesSource: e.capabilitiesSource, capabilities: e.capabilities }, e.engineId + ' (' + e.label + ', ' + e.capabilitiesSource + '):\n' + JSON.stringify(e.capabilities, null, 1), EXIT.ok);
  }
  const h = await mgr.hardware(o.args[0]);
  if (!h.ok) return emit({ ok: false, code: h.code, message: h.message }, 'REFUSED (' + h.code + '): ' + h.message, h.code === EM.CODES.noneUsable ? EXIT.noEngine : EXIT.refused);
  return emit(h, h.engineId + ' (' + h.label + ') --hardware:\n' + JSON.stringify(h.hardware, null, 1) + '\n' + h.note, EXIT.ok);
}

if (require.main === module) run(process.argv.slice(2)).then((r) => { process.exitCode = r.code; }, (e) => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exitCode = 2; });
module.exports = Object.freeze({ VERBS, EXIT, parse, run, line });
