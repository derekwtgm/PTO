// EightMax 5.35: the round-2 chart of pf-5.31-fs-v1 (web/lib_deeplib535.js, model pf-5.31-fs-v1-r2) in a browser
// (Chromium through Playwright).
//   node tools/pf_ui535.js <EightMax-Offline.html> <out.json> [screenshot-dir] [chart-R2.json]
// Six-max 25 bb offers three charts: 5.18, "5.33 flop solves, round 1" and "5.35 flop solves, round 2". The one shown first
// is the one the libraries name (meta.first of DEEP_LIB535, decided by rules F1 to F6 of plan-5.33.json and G534 of
// plan-5.34.json; then meta.first of DEEP_LIB531); a choice made earlier is kept. Each chart states what it is made of; the
// round-1 chart says it is round 1 and that round 2 exists. Every other depth and eight-max are as before. With chart-R2.json,
// the chart decoded from the page is checked against its packed strategies.
'use strict';
const fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const [pageFile, outFile, shotDir, chartFile] = process.argv.slice(2);
if (!pageFile || !outFile) { console.error('usage: node pf_ui535.js <page> <out.json> [screenshot-dir] [chart-R2.json]'); process.exit(2); }
const checks = [], errors = [];
const check = (name, ok, detail) => { checks.push({ name, passed: !!ok, ...(detail !== undefined ? { detail } : {}) }); console.log((ok ? 'ok      ' : 'FAILED  ') + name + (ok || detail === undefined ? '' : '  ' + JSON.stringify(detail).slice(0, 600))); };
(async () => {
  const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 900, height: 1500 } }), p = await ctx.newPage();
  p.setDefaultTimeout(+process.env.EM_UI_TIMEOUT || 180000);
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const open = async (n, src6) => { await p.goto(pathToFileURL(path.resolve(pageFile)).href); await p.evaluate(([n, src6]) => { localStorage.clear(); localStorage.setItem('em8.table.n', JSON.stringify(n)); if (src6) localStorage.setItem('em8.dp.src6', JSON.stringify(src6)); }, [n, src6]); await p.reload(); await p.waitForSelector('#v-preflop .grid13'); await p.click('[data-pf-src="deep"]'); await p.waitForSelector('[data-dp-stack]'); };
  const to25 = async () => { await p.click('[data-dp-stack="25"]'); await p.waitForSelector('#dp-src6'); };
  const pressed = () => p.$eval('#dp-src6 [aria-pressed="true"]', b => b.getAttribute('data-dp-src6'));
  await open(6);
  const libs = await p.evaluate(() => Object.fromEntries(['DEEP_LIB531', 'DEEP_LIB535'].map(k => [k, globalThis.EM && EM[k] ? { model: EM[k].model, engine: EM[k].engineModel, depths: EM[k].depths, base: EM[k].base, meta: EM[k].charts[25].meta } : null])));
  const L1 = libs.DEEP_LIB531, L2 = libs.DEEP_LIB535;
  check('the page carries the round-1 library (pf-5.31-fs-v1) and the round-2 library (pf-5.31-fs-v1-r2), six-max 25 bb only, on the pf-5.19-v1 mechanism with the 5.18 rules',
    L1 && L2 && L1.model === 'pf-5.31-fs-v1' && L2.model === 'pf-5.31-fs-v1-r2' && [L1, L2].every(l => l.engine === 'pf-5.19-v1' && JSON.stringify(l.depths) === '[25]' && l.base.n === 6 && l.base.maxIn === 3 && l.base.cold === false) && JSON.stringify(L1.base) === JSON.stringify(L2.base) && L2.meta.round === 2 && L2.meta.chart === 'R2',
    { L1: L1 && L1.model, L2: L2 && L2.model });
  const wantFirst = L2.meta.first ? '535' : L1.meta.first ? '531' : '518';
  await to25();
  const chips = await p.$$eval('#dp-src6 [data-dp-src6]', b => b.map(x => [x.getAttribute('data-dp-src6'), x.textContent]));
  const firstShown = await pressed();
  check('six-max 25 bb offers three charts, named "5.18", "5.33 flop solves, round 1" and "5.35 flop solves, round 2" (experimental unless shown first); the one shown first is the one the libraries name',
    JSON.stringify(chips.map(c => c[0])) === '["518","531","535"]' && chips[1][1].startsWith('5.33 flop solves, round 1') && chips[2][1] === '5.35 flop solves, round 2' + (L2.meta.first ? '' : ' (experimental)') && firstShown === wantFirst, { chips, firstShown, wantFirst });
  const read = async () => { const out = {}; const n = await p.$$eval('[data-dp-first]', b => b.length); for (let s = 0; s < n; s++) { await p.click(`[data-dp-first="${s}"]`); await p.waitForSelector(`[data-dp-first="${s}"][aria-pressed="true"]`); out[s] = await p.$$eval('[data-dp-act]', b => b.map(x => x.textContent.replace(/\s+/g, ' ').trim())); } await p.click('[data-dp-go="0"]'); return out; };
  const want = await p.evaluate(() => { const un = (A, s) => { let o = ''; for (let i = 0; i < s.length; i++) { if (s[i] === '.') { o += s[i + 1].repeat(A.indexOf(s[i + 2]) + 4); i += 2; } else o += s[i]; } return o; };
    const pct = (m) => Array.from({ length: m.n - 1 }, (_, s) => m.view(m.firstIn(s)).actions.map(a => a.pct));
    const a = EM.DeepTree({ ...EM.DEEP_LIB6.base, stack: 25 }); a.load(un(EM.DEEP_LIB6.alph, EM.DEEP_LIB6.data[25])); a.evaluate();
    const tree = (L) => { const c = L.charts[25], t = EM.DeepTree({ ...L.base, stack: 25, solved: c.solved }); const d = un(L.alph, c.data); t.load(d); t.evaluate(); return { t, d, solvedPots: Object.keys(c.solved).length }; };
    const b = tree(EM.DEEP_LIB531), c = tree(EM.DEEP_LIB535);
    return { p518: pct(a), p531: pct(b.t), p535: pct(c.t), ex531: +b.t.exploitability().toFixed(5), ex535: +c.t.exploitability().toFixed(5), solved531: b.solvedPots, solved535: c.solvedPots, pack535: c.d }; });
  const shows = (acts, pcts) => acts.length === pcts.length && pcts.every((v, i) => acts[i].includes((Math.round(v * 10) / 10).toFixed(1)) || acts[i].includes(String(Math.round(v))) || acts[i].includes(v.toFixed(1)));
  if (chartFile) { const j = JSON.parse(fs.readFileSync(chartFile, 'utf8')); check('the round-2 chart decoded from the page is the packed chart of chart-R2.json, character for character', want.pack535 === j.pack && j.name === 'R2', { pageLength: want.pack535.length, fileLength: j.pack.length }); }
  // the 5.18 chart
  await p.click('[data-dp-src6="518"]'); await p.waitForFunction(() => !document.querySelector('#dp-531-note') && !document.querySelector('#dp-535-note'));
  const t518 = await p.$eval('#v-preflop', e => e.textContent), a518 = await read();
  check('the 5.18 chart keeps its note about the estimate and points to both other charts, saying whether each is shown first and why',
    /equity-realization estimate/.test(t518) && /5\.35 flop solves, round 2/.test(t518) && /5\.33 flop solves, round 1/.test(t518) && /pf-5\.31-fs-v1-r2/.test(t518) && (L2.meta.first ? /It is shown first/.test(t518) : t518.includes(L2.meta.why.slice(0, 40))) && (L1.meta.first || t518.includes(L1.meta.why.slice(0, 40))), t518.slice(0, 1500));
  check('the 5.18 chart shows the first-in frequencies of the 5.18 six-max library for every position', Object.keys(a518).every(s => shows(a518[s], want.p518[s])), { page: a518[0], library: want.p518[0] });
  // round 1
  await p.click('[data-dp-src6="531"]'); await p.waitForSelector('#dp-531-note');
  const n1 = await p.$eval('#v-preflop', e => e.textContent), a531 = await read();
  check('the round-1 chart keeps its statement and says it is round 1 and that the round-2 chart exists',
    /pf-5\.31-fs-v1 \(5\.33\)/.test(n1) && /This is round 1 of pf-5\.31-fs-v1/.test(n1) && /5\.35 flop solves, round 2/.test(n1) && /pf-5\.31-fs-v1-r2/.test(n1) && (L1.meta.first ? /Shown first/.test(n1) : n1.includes(L1.meta.why.slice(0, 40))), n1.slice(0, 1600));
  check('the round-1 chart shows the first-in frequencies of its library for every position, with its recorded exploitability', Object.keys(a531).every(s => shows(a531[s], want.p531[s])) && want.ex531 === L1.meta.ex, { page: a531[4], library: want.p531[4] });
  // round 2
  await p.click('[data-dp-src6="535"]'); await p.waitForSelector('#dp-535-note');
  const n2 = await p.$eval('#v-preflop', e => e.textContent), a535 = await read();
  const fsPots = L2.meta.pots.filter(x => x.values === 'flop solves'), kept = L2.meta.pots.filter(x => x.values !== 'flop solves'), pc = (x) => (x * 100).toFixed(1) + '%';
  check('the round-2 chart says what it is: the model, round 2, whether it is shown first and why, which pots use flop-solve values and which keep the estimate (with the retest of 5.34), their share of deals, the move from round 1 against rule F4',
    /Model pf-5\.31-fs-v1-r2 \(5\.35\)/.test(n2) && /round 2/.test(n2) && (L2.meta.first ? /Shown first: it passed rules F1 to F6 and the check G534/.test(n2) : /Experimental, not shown first/.test(n2) && n2.includes(L2.meta.why.slice(0, 40))) &&
    n2.includes(fsPots.length + ' heads-up pots') && fsPots.every(x => n2.includes(x.text + ' (' + pc(x.shareOfDeals) + ')')) && kept.every(x => n2.includes(x.text + ' (' + pc(x.shareOfDeals) + '; ') && /retest in 5\.34/.test(x.why) && n2.includes(x.why.slice(0, 60))) &&
    /every other pot that sees a flop/.test(n2) && n2.includes(pc(L2.meta.shareOfDealsOtherFlopPots) + ' of deals') && n2.includes(pc(L2.meta.shareOfDealsSeeingAFlopWithoutAllIn) + ' of deals see a flop without an all-in') && /Round 2 moved the chart/.test(n2) && /Not validated against a full solve/.test(n2), n2.slice(0, 2000));
  check('the round-2 chart shows the first-in frequencies of its library for every position, with its recorded exploitability; it has the solved table of 7 pots',
    Object.keys(a535).every(s => shows(a535[s], want.p535[s])) && want.ex535 === L2.meta.ex && want.solved535 === fsPots.length && fsPots.length === 7, { page: a535[4], library: want.p535[4], ex: want.ex535, recorded: L2.meta.ex });
  check('the round-2 chart differs from the round-1 chart somewhere in its first-in frequencies or in its packed strategies (it is not a copy)', JSON.stringify(want.p535) !== JSON.stringify(want.p531) || want.ex535 !== want.ex531);
  if (shotDir) { fs.mkdirSync(shotDir, { recursive: true }); await p.screenshot({ path: path.join(shotDir, 'preflop-535.png'), fullPage: true }); }
  // the choice is remembered; a choice made before this release is kept
  await p.reload(); await p.waitForSelector('#v-preflop .grid13'); await p.click('[data-pf-src="deep"]'); await p.waitForSelector('[data-dp-stack]'); await to25();
  check('the choice of the round-2 chart is remembered', (await pressed()) === '535');
  for (const old of ['518', '531']) { await open(6, old); await to25(); check('a choice made earlier ("' + old + '") is kept', (await pressed()) === old); }
  await open(6, '519s'); await to25(); check('a remembered value that is not a six-max chart falls back to the chart shown first', (await pressed()) === wantFirst);
  const other = await p.evaluate(() => EM.DEEP_LIB6.depths.find(x => x !== 25));
  await p.click(`[data-dp-stack="${other}"]`); await p.waitForFunction((S) => document.querySelector(`[data-dp-stack="${S}"][aria-pressed="true"]`), other);
  check('another six-max depth offers no chart choice and shows the 5.18 chart', !(await p.$('#dp-src6')) && !(await p.$('#dp-531-note')) && !(await p.$('#dp-535-note')), other);
  await open(8); await p.click('[data-dp-stack="25"]'); await p.waitForSelector('[data-dp-stack="25"][aria-pressed="true"]');
  check('eight-max 25 bb keeps the 5.19 choice and has neither six-max flop-solve chart', !!(await p.$('#dp-src')) && !(await p.$('#dp-src6')) && !(await p.$('#dp-531-note')) && !(await p.$('#dp-535-note')));
  check('no page errors', errors.length === 0, errors);
  await browser.close();
  const out = { tool: 'pf_ui535.js', page: path.basename(pageFile), checks, passed: checks.filter(c => c.passed).length, failed: checks.filter(c => !c.passed).length };
  fs.writeFileSync(outFile, JSON.stringify(out, null, 1));
  console.log(out.passed + ' passed, ' + out.failed + ' failed'); process.exit(out.failed ? 1 : 0);
})().catch(e => { console.error(e.stack || e); process.exit(1); });
