// EightMax 5.33: the chart model pf-5.31-fs-v1 (web/lib_deeplib531.js) in a browser (Chromium through Playwright).
//   node tools/pf_ui533.js <EightMax-Offline.html> <out.json> [screenshot-dir]
// Six-max 25 bb offers two charts: 5.18 and "5.33 flop solves". The one shown first is the one the library names (meta.first,
// decided by rules F1 to F6 of plan-5.33.json); the page states which pots use flop-solve values, which keep the estimate and
// their share of deals; every other depth and eight-max are as before.
'use strict';
const fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const [pageFile, outFile, shotDir] = process.argv.slice(2);
if (!pageFile || !outFile) { console.error('usage: node pf_ui533.js <page> <out.json> [screenshot-dir]'); process.exit(2); }
const checks = [], errors = [];
const check = (name, ok, detail) => { checks.push({ name, passed: !!ok, ...(detail !== undefined ? { detail } : {}) }); console.log((ok ? 'ok      ' : 'FAILED  ') + name + (ok || detail === undefined ? '' : '  ' + JSON.stringify(detail).slice(0, 600))); };
(async () => {
  const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 900, height: 1500 } }), p = await ctx.newPage();
  p.setDefaultTimeout(+process.env.EM_UI_TIMEOUT || 180000);
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const open = async (n) => { await p.goto(pathToFileURL(path.resolve(pageFile)).href); await p.evaluate((n) => { localStorage.clear(); localStorage.setItem('em8.table.n', JSON.stringify(n)); }, n); await p.reload(); await p.waitForSelector('#v-preflop .grid13'); await p.click('[data-pf-src="deep"]'); await p.waitForSelector('[data-dp-stack]'); };
  await open(6);
  const lib = await p.evaluate(() => (globalThis.EM && EM.DEEP_LIB531 ? { model: EM.DEEP_LIB531.model, engine: EM.DEEP_LIB531.engineModel, depths: EM.DEEP_LIB531.depths, base: EM.DEEP_LIB531.base, meta: EM.DEEP_LIB531.charts[25].meta } : null));
  check('the page carries the library of pf-5.31-fs-v1 for six-max 25 bb only, on the pf-5.19-v1 mechanism with the 5.18 rules', lib && lib.model === 'pf-5.31-fs-v1' && lib.engine === 'pf-5.19-v1' && JSON.stringify(lib.depths) === '[25]' && lib.base.n === 6 && lib.base.maxIn === 3 && lib.base.cold === false, lib && { model: lib.model, depths: lib.depths, base: lib.base });
  await p.click('[data-dp-stack="25"]'); await p.waitForSelector('#dp-src6');
  const firstShown = await p.$eval('#dp-src6 [aria-pressed="true"]', b => b.getAttribute('data-dp-src6'));
  check('six-max 25 bb offers two charts; the one shown first is the one the library names', (await p.$$('#dp-src6 [data-dp-src6]')).length === 2 && firstShown === (lib.meta.first ? '531' : '518'), { firstShown, first: lib.meta.first });
  const read = async () => { const out = {}; const n = await p.$$eval('[data-dp-first]', b => b.length); for (let s = 0; s < n; s++) { await p.click(`[data-dp-first="${s}"]`); await p.waitForSelector(`[data-dp-first="${s}"][aria-pressed="true"]`); out[s] = await p.$$eval('[data-dp-act]', b => b.map(x => x.textContent.replace(/\s+/g, ' ').trim())); } await p.click('[data-dp-go="0"]'); return out; };
  const want = await p.evaluate(() => { const un = (A, s) => { let o = ''; for (let i = 0; i < s.length; i++) { if (s[i] === '.') { o += s[i + 1].repeat(A.indexOf(s[i + 2]) + 4); i += 2; } else o += s[i]; } return o; };
    const pct = (m) => Array.from({ length: m.n - 1 }, (_, s) => m.view(m.firstIn(s)).actions.map(a => a.pct));
    const a = EM.DeepTree({ ...EM.DEEP_LIB6.base, stack: 25 }); a.load(un(EM.DEEP_LIB6.alph, EM.DEEP_LIB6.data[25])); a.evaluate();
    const c = EM.DEEP_LIB531.charts[25], b = EM.DeepTree({ ...EM.DEEP_LIB531.base, stack: 25, solved: c.solved }); b.load(un(EM.DEEP_LIB531.alph, c.data)); b.evaluate();
    return { p518: pct(a), p531: pct(b), ex: +b.exploitability().toFixed(5), solvedPots: Object.keys(c.solved).length }; });
  const shows = (acts, pcts) => acts.length === pcts.length && pcts.every((v, i) => acts[i].includes((Math.round(v * 10) / 10).toFixed(1)) || acts[i].includes(String(Math.round(v))) || acts[i].includes(v.toFixed(1)));
  // the 5.18 chart
  await p.click('[data-dp-src6="518"]'); await p.waitForFunction(() => !document.querySelector('#dp-531-note'));
  const t518 = await p.$eval('#v-preflop', e => e.textContent), a518 = await read();
  check('the 5.18 chart keeps its note about the estimate and points to the other chart, saying whether it is shown first and why', /equity-realization estimate/.test(t518) && /5\.33 flop solves/.test(t518) && (lib.meta.first || (/experimental and not shown first/.test(t518) && t518.includes(lib.meta.why.slice(0, 40)))), t518.slice(0, 900));
  check('the 5.18 chart shows the first-in frequencies of the 5.18 six-max library for every position', Object.keys(a518).every(s => shows(a518[s], want.p518[s])), { page: a518[0], library: want.p518[0] });
  // the chart of pf-5.31-fs-v1
  await p.click('[data-dp-src6="531"]'); await p.waitForSelector('#dp-531-note');
  const note = await p.$eval('#v-preflop', e => e.textContent), a531 = await read();
  const fsPots = lib.meta.pots.filter(x => x.values === 'flop solves'), kept = lib.meta.pots.filter(x => x.values !== 'flop solves');
  check('the chart says what it is: the model, whether it is shown first and why, which pots use flop-solve values and which keep the estimate, with their share of deals',
    /pf-5\.31-fs-v1/.test(note) && (lib.meta.first ? /Shown first/.test(note) : /Experimental, not shown first/.test(note) && note.includes(lib.meta.why.slice(0, 40))) && note.includes(fsPots.length + ' heads-up pots') &&
    fsPots.every(x => note.includes(x.text + ' (' + (x.shareOfDeals * 100).toFixed(1) + '%)')) && kept.every(x => note.includes(x.text + ' (' + (x.shareOfDeals * 100).toFixed(1) + '%')) && /every other pot that sees a flop/.test(note) && /Not validated against a full solve/.test(note), note.slice(0, 1600));
  check('the chart shows the first-in frequencies of its library for every position, and has the recorded exploitability', Object.keys(a531).every(s => shows(a531[s], want.p531[s])) && want.ex === lib.meta.ex && want.solvedPots === fsPots.length, { page: a531[4], library: want.p531[4], ex: want.ex, recorded: lib.meta.ex });
  if (shotDir) { fs.mkdirSync(shotDir, { recursive: true }); await p.screenshot({ path: path.join(shotDir, 'preflop-531.png'), fullPage: true }); }
  // the choice is remembered; other depths and eight-max offer no such choice
  await p.reload(); await p.waitForSelector('#v-preflop .grid13'); await p.click('[data-pf-src="deep"]'); await p.waitForSelector('[data-dp-stack]'); await p.click('[data-dp-stack="25"]'); await p.waitForSelector('#dp-src6');
  check('the choice of chart is remembered', (await p.$eval('#dp-src6 [aria-pressed="true"]', b => b.getAttribute('data-dp-src6'))) === '531');
  const other = await p.evaluate(() => EM.DEEP_LIB6.depths.find(x => x !== 25));
  await p.click(`[data-dp-stack="${other}"]`); await p.waitForFunction((S) => document.querySelector(`[data-dp-stack="${S}"][aria-pressed="true"]`), other);
  check('another six-max depth offers no chart choice and shows the 5.18 chart', !(await p.$('#dp-src6')) && !(await p.$('#dp-531-note')), other);
  await open(8); await p.click('[data-dp-stack="25"]'); await p.waitForSelector('[data-dp-stack="25"][aria-pressed="true"]');
  check('eight-max 25 bb keeps the 5.19 choice and has no 5.33 chart', !!(await p.$('#dp-src')) && !(await p.$('#dp-src6')) && !(await p.$('#dp-531-note')));
  check('no page errors', errors.length === 0, errors);
  await browser.close();
  const out = { tool: 'pf_ui533.js', page: path.basename(pageFile), checks, passed: checks.filter(c => c.passed).length, failed: checks.filter(c => !c.passed).length };
  fs.writeFileSync(outFile, JSON.stringify(out, null, 1));
  console.log(out.passed + ' passed, ' + out.failed + ' failed'); process.exit(out.failed ? 1 : 0);
})().catch(e => { console.error(e.stack || e); process.exit(1); });
