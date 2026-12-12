// EightMax 5.19: the preflop charts of model pf-5.19-v1 in a browser (Chromium through Playwright).
//   node tools/pf_ui519.js <EightMax-Offline.html> <out.json> [screenshot-dir]
'use strict';
const fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const [pageFile, outFile, shotDir] = process.argv.slice(2);
if (!pageFile || !outFile) { console.error('usage: node pf_ui519.js <page> <out.json> [screenshot-dir]'); process.exit(2); }
const checks = [], errors = [];
const check = (name, ok, detail) => { checks.push({ name, passed: !!ok, ...(detail !== undefined ? { detail } : {}) }); console.log((ok ? 'ok      ' : 'FAILED  ') + name + (ok || detail === undefined ? '' : '  ' + JSON.stringify(detail).slice(0, 600))); };
(async () => {
  const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 900, height: 1500 } }), p = await ctx.newPage();
  p.setDefaultTimeout(+process.env.EM_UI_TIMEOUT || 180000);   // 5.20: a chart is built on the page's thread; a busy machine needs more than 30 s
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(pathToFileURL(path.resolve(pageFile)).href); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#v-preflop .grid13');
  const lib = await p.evaluate(() => (globalThis.EM && EM.DEEP_LIB519 ? { model: EM.DEEP_LIB519.model, depths: EM.DEEP_LIB519.depths, first: EM.DEEP_LIB519.depths.map(S => EM.DEEP_LIB519.charts[S].solved.meta.first), pots: EM.DEEP_LIB519.depths.map(S => EM.DEEP_LIB519.charts[S].solved.meta.pots.length) } : null));
  check('the page carries the 5.19 chart library and the model', lib && lib.model === 'pf-5.19-v1' && lib.depths.length >= 1 && (await p.evaluate(() => EM.DEEP_MODEL19)) === 'pf-5.19-v1', lib);
  await p.click('[data-pf-src="deep"]'); await p.waitForSelector('[data-dp-stack]');
  const S = lib.depths[lib.depths.length - 1], other = await p.evaluate((d) => EM.DEEP_LIB.depths.find(x => !d.includes(x)), lib.depths);
  await p.click(`[data-dp-stack="${S}"]`); await p.waitForSelector('#dp-src');
  const firstShown = await p.$eval('#dp-src [aria-pressed="true"]', b => b.getAttribute('data-dp-src'));
  check('a depth with 5.19 charts offers three charts; the one shown first is the one the library names (the 5.18 chart unless the solved values passed their checks)', (await p.$$('#dp-src [data-dp-src]')).length === 3 && firstShown === (lib.first[lib.depths.length - 1] ? '519s' : '518'), { firstShown, first: lib.first });
  // the 5.18 chart: the note of 5.18, first-in frequencies of the 5.18 library
  await p.click('[data-dp-src="518"]'); await p.waitForFunction(() => !document.querySelector('#dp-519-note'));
  const read = async () => { const out = {}; const n = await p.$$eval('[data-dp-first]', b => b.length); for (let s = 0; s < n; s++) { await p.click(`[data-dp-first="${s}"]`); await p.waitForSelector(`[data-dp-first="${s}"][aria-pressed="true"]`); out[s] = await p.$$eval('[data-dp-act]', b => b.map(x => x.textContent.replace(/\s+/g, ' ').trim())); } await p.click('[data-dp-go="0"]'); return out; };
  const t518 = await p.$eval('#v-preflop', e => e.textContent), a518 = await read();
  check('the 5.18 chart keeps its note about the estimate', /equity-realization estimate/.test(t518) && !/pf-5\.19-v1/.test(t518));
  const want = await p.evaluate((S) => { const un = (s) => { const A = EM.DEEP_LIB.alph; let o = ''; for (let i = 0; i < s.length; i++) { if (s[i] === '.') { o += s[i + 1].repeat(A.indexOf(s[i + 2]) + 4); i += 2; } else o += s[i]; } return o; };
    const pct = (m) => Array.from({ length: m.n - 1 }, (_, s) => m.view(m.firstIn(s)).actions.map(a => a.pct));
    const a = EM.DeepTree({ ...EM.DEEP_LIB.base, stack: S }); a.load(un(EM.DEEP_LIB.data[S])); a.evaluate();
    const c = EM.DEEP_LIB519.charts[S].solved, b = EM.DeepTree({ ...EM.DEEP_LIB519.base, stack: S, solved: c.solved }); b.load(un(c.data)); b.evaluate();
    const cr = EM.DEEP_LIB519.charts[S].rules, r = EM.DeepTree({ ...EM.DEEP_LIB519.base, stack: S }); r.load(un(cr.data)); r.evaluate();
    const four = b.nodes.find(d => d.type === 2 && d.players.length === 4 && !d.allIn), solved = b.nodes.find(d => d.type === 2 && d.sol);
    return { p518: pct(a), p519: pct(b), p519r: pct(r), exr: +r.exploitability().toFixed(5), metar: cr.meta, four: four ? b.view(four.id).line.filter(e => !e.auto).map(e => e.label) : null, solved: solved ? b.view(solved.id).line.filter(e => !e.auto).map(e => e.label) : null, ex: +b.exploitability().toFixed(5), meta: c.meta }; }, S);
  const shows = (acts, pcts) => acts.length === pcts.length && pcts.every((v, i) => acts[i].includes((Math.round(v * 10) / 10).toFixed(1)) || acts[i].includes(String(Math.round(v))) || acts[i].includes(v.toFixed(1)));
  check('the 5.18 chart shows the first-in frequencies of the 5.18 library for every position', Object.keys(a518).every(s => shows(a518[s], want.p518[s])), { page: a518[0], library: want.p518[0] });
  // the 5.19 rules with the estimate
  await p.click('[data-dp-src="519r"]'); await p.waitForSelector('#dp-519-note');
  const noteR = await p.$eval('#dp-519-note', e => e.textContent), a519r = await read();
  check('the chart "5.19 rules" says what it is: the model, four players, cold calls and 4-bets, the same estimate as 5.18', /pf-5\.19-v1/.test(noteR) && /four players/.test(noteR) && /call or re-raise a 3-bet/.test(noteR) && /same estimate as the 5\.18 chart/.test(noteR) && /Not validated against a full solve/.test(noteR) && !/flop solves of those pots/.test(noteR), noteR);
  check('the chart "5.19 rules" shows the first-in frequencies of the library for every position, and has the recorded exploitability', Object.keys(a519r).every(s => shows(a519r[s], want.p519r[s])) && want.exr === want.metar.ex, { page: a519r[0], library: want.p519r[0], ex: want.exr, recorded: want.metar.ex });
  // the 5.19 rules with the solved values
  await p.click('[data-dp-src="519s"]'); await p.waitForFunction(() => /flop solves of those pots/.test((document.querySelector('#dp-519-note') || {}).textContent || ''));
  const note = await p.$eval('#dp-519-note', e => e.textContent), a519 = await read();
  check('the chart with flop solves says what it is: the model, how many pots are solved, that the rest is the estimate, how the held-out check came out, whether the rounds settled, and that it is not validated against a full solve',
    /pf-5\.19-v1/.test(note) && /four players/.test(note) && /call or re-raise a 3-bet/.test(note) && note.includes(want.meta.pots.length + ' heads-up pots') && /still uses the estimate/.test(note) && (want.meta.converged ? /agree within one point/.test(note) : /had not settled/.test(note)) &&
    (want.meta.heldOut.holds ? /these values were nearer than the estimate/.test(note) : /Experimental: on held-out flops the estimate was nearer/.test(note) && /not shown first/.test(note)) && /Not validated against a full solve/.test(note), note);
  check('the 5.19 chart shows the first-in frequencies of the 5.19 library for every position', Object.keys(a519).every(s => shows(a519[s], want.p519[s])), { page: a519[0], library: want.p519[0] });
  check('the chart in the page has the exploitability the library records', want.ex === want.meta.ex, { computed: want.ex, recorded: want.meta.ex });
  if (shotDir) { fs.mkdirSync(shotDir, { recursive: true }); await p.screenshot({ path: path.join(shotDir, 'preflop-519.png'), fullPage: true }); }
  // the choice is remembered; a depth without a 5.19 chart offers no choice
  await p.reload(); await p.waitForSelector('#v-preflop'); await p.click('[data-pf-src="deep"]'); await p.waitForSelector('[data-dp-stack]'); await p.click(`[data-dp-stack="${S}"]`); await p.waitForSelector('#dp-src');
  check('the choice of chart is remembered', (await p.$eval('#dp-src [aria-pressed="true"]', b => b.getAttribute('data-dp-src'))) === '519s');
  if (other != null) { await p.click(`[data-dp-stack="${other}"]`); await p.waitForFunction((o) => document.querySelector(`[data-dp-stack="${o}"]`).getAttribute('aria-pressed') === 'true', other); check('a depth without a 5.19 chart shows the 5.18 chart and offers no choice', !(await p.$('#dp-src')) && !(await p.$('#dp-519-note'))); await p.click(`[data-dp-stack="${S}"]`); await p.waitForSelector('#dp-519-note'); }
  // a four-way flop and a solved pot, reached by clicking the line
  const walk = async (labels) => { await p.click('[data-dp-go="0"]'); for (const lab of labels) { const i = await p.$$eval('[data-dp-act]', (b, lab) => b.findIndex(x => x.querySelector('.t') && x.querySelector('.t').textContent.trim() === lab), lab); if (i < 0) return false; await p.click(`[data-dp-act="${i}"]`); } return true; };
  if (want.four) { const ok = await walk(want.four); const t = await p.$eval('#dp-node', e => e.textContent); check('a four-way flop can be reached and says that its value is an estimate', ok && /Four players see the flop/.test(t) && /no four-way pot is solved/.test(t), { line: want.four, text: t.slice(-200) }); }
  else check('the chart has a four-way flop', false);
  if (want.solved) { const ok = await walk(want.solved); const t = await p.$eval('#dp-node', e => e.textContent); check('a solved heads-up pot can be reached and offers the flop solver', ok && /see a flop/.test(t) && !!(await p.$('[data-dp-flop]')), { line: want.solved }); }
  // 5.20: after a custom 15-100bb solve the chart is shown (5.19 threw here: renderDeep read sol.meta519 of a custom chart)
  {
    await p.click('[data-dp-go="0"]'); if (!(await p.$('#dpc-n'))) await p.click('[data-dp-custom]'); await p.waitForSelector('#dpc-n');
    await p.selectOption('#dpc-n', '3'); await p.waitForSelector('#dpc-stack'); await p.fill('#dpc-stack', '15');
    const before = errors.length; await p.click('[data-dp-solve]');
    let shown = true;
    try { await p.waitForFunction(() => { const b = document.querySelector('[data-dp-custom]'); return b && b.getAttribute('aria-pressed') === 'true' && document.querySelector('#dp-node') && !document.querySelector('#dpc-n'); }, null, { timeout: 900000 }); } catch (e) { shown = false; }
    const label = shown ? await p.$eval('#v-preflop', e => e.textContent) : '';
    check('5.20: a custom 15–100bb solve (3 players, 15 bb) is shown as a chart, without a page error', shown && /15bb · 3-handed/.test(label) && errors.length === before && (await p.$$('[data-dp-first]')).length === 2, { shown, errors: errors.slice(before, before + 3) });
  }
  // the table of six has no 5.19 chart
  check('no page error', errors.length === 0, errors.slice(0, 3));
  await browser.close();
  const passed = checks.filter(c => c.passed).length; fs.writeFileSync(outFile, JSON.stringify({ tool: 'pf_ui519', page: path.basename(pageFile), stack: S, checks, passed, failed: checks.length - passed }, null, 1));
  console.log(passed + ' passed, ' + (checks.length - passed) + ' failed'); process.exit(passed === checks.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
