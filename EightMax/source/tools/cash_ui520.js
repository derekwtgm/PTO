// EightMax 5.20: the "Cash game" settings of the Multiway study form in a browser (Chromium through Playwright).
//   node tools/cash_ui520.js <EightMax-Offline.html> <out.json> [screenshot-dir]
// Checks: a new spot has no cash rules; turning them on sets the ante to none and shows rake %, cap and (preflop,
// three or more seats) the straddle; turning the straddle on sets the opening size to 5 and names the raise-to
// amounts over the straddle; an open below 4 bb is warned about; a short preflop solve runs and its preflop fold-out
// reads "pots after rake" with rake 0 (no flop, no drop); the study the panel solved (its saved .emstudy, read back by
// the page) carries cfg.cash and its native spec the cash object; a plain spot shows neither; a cash chart's three-way
// flop goes to the form with no ante and the chart's rake; no script error.
'use strict';
const fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const [page520, outFile, shotDir] = process.argv.slice(2);
if (!page520 || !outFile) { console.error('usage: node tools/cash_ui520.js <EightMax-Offline.html> <out.json> [screenshot-dir]'); process.exit(2); }
const checks = [], errors = [];
const check = (name, ok, detail) => { checks.push({ name, passed: !!ok, ...(detail !== undefined ? { detail } : {}) }); console.log((ok ? 'ok      ' : 'FAILED  ') + name + (ok || detail === undefined ? '' : '  ' + JSON.stringify(detail).slice(0, 300))); };
(async () => {
  const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 900, height: 1600 } }), p = await ctx.newPage();
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(pathToFileURL(path.resolve(page520)).href); await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.click('[data-tab="river"]'); await p.waitForSelector('#rv-payoff');
  check('a new spot has the Cash game box, off, and no cash rules in its configuration', !!(await p.$('#rv-cash')) && !(await p.$eval('#rv-cash', e => e.checked)) && await p.$eval('#rv-cash-settings', e => e.hidden));
  await p.click('[data-rv-example="Preflop"]'); await p.waitForSelector('#rv-preOpen');
  await p.selectOption('#rv-count', '4'); await p.waitForSelector('#rv-stack3');
  check('a preflop spot of four seats: ante "Each dealt player" before cash rules', await p.$eval('#rv-anteType', e => e.value) === 'classic');
  await p.check('#rv-cash'); await p.waitForSelector('#rv-straddle');
  check('turning cash rules on sets the ante to none and shows rake %, cap and the straddle', await p.$eval('#rv-anteType', e => e.value) === 'none' && !(await p.$eval('#rv-cash-settings', e => e.hidden)) && !!(await p.$('#rv-rakePct')) && !!(await p.$('#rv-rakeCap')));
  await p.fill('#rv-rakePct', '5'); await p.fill('#rv-rakeCap', '3');
  await p.check('#rv-straddle'); await p.waitForSelector('#rv-open-warning', { state: 'attached' });
  const label = await p.$eval('#rv-preOpen', e => e.closest('label').textContent);
  check('turning the straddle on sets the opening size to "5" and names raise-to amounts over the straddle', await p.$eval('#rv-preOpen', e => e.value) === '5' && /over the 2 bb straddle/.test(label), label);
  check('an open of 5 is not warned about', await p.$eval('#rv-open-warning', e => e.hidden));
  await p.fill('#rv-preOpen', '3,5');
  check('an open below 4 bb is warned about (it merges into the minimum raise to 4)', !(await p.$eval('#rv-open-warning', e => e.hidden)) && /below 4 bb \(3\)/.test(await p.$eval('#rv-open-warning', e => e.textContent)));
  await p.fill('#rv-preOpen', '5');
  if (shotDir) { fs.mkdirSync(shotDir, { recursive: true }); await p.screenshot({ path: path.join(shotDir, 'multiway-cash.png'), fullPage: true }); }
  // a short solve: everybody folds to the straddle (no flop, no drop)
  for (let i = 0; i < 4; i++) await p.fill('#rv-range' + i, 'AA,KK,72o');
  await p.fill('#rv-iterations', '200');
  await p.click('#rv-solve');
  await p.waitForSelector('[data-rv-act]', { timeout: 120000 });
  const first = await p.$$eval('[data-rv-act]', b => b.map(x => x.textContent.trim()));
  check('the solve starts with the seat after the straddler, facing 2 bb (call 2 or raise to 5)', /^Fold/.test(first[0]) && first.some(t => /^Call 2\b/.test(t)) && first.some(t => /^Raise to 5\b/.test(t)), first);
  // each fold waits for the explorer's line to grow by one step (a loaded machine answers the node request slowly)
  for (let i = 0; i < 3; i++) { await p.click('[data-rv-act="0"]'); await p.waitForFunction(k => document.querySelectorAll('[data-rv-back]').length >= k, i + 2, { timeout: 60000 }); }
  await p.waitForFunction(() => /Pot settlement/.test(document.querySelector('#rv-output') ? document.querySelector('#rv-output').textContent : document.body.textContent), null, { timeout: 60000 });
  const settle = await p.evaluate(() => document.body.textContent);
  check('a preflop fold-out reads "pots after rake" with rake 0 (no flop, no drop)', /Pot settlement \(pots after rake\)/.test(settle) && /Rake 0(\.00)? bb \(cash-5\.20-v1\): no flop, no drop/.test(settle), (settle.match(/Pot settlement[^]{0,160}/) || [''])[0]);
  // the configuration the panel solved: the study it saves (Save training), read back with the page's own reader
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), p.click('[data-rv-save="1"]')]);
  const saved = await p.evaluate(async b64 => {
    const u8 = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), l = await EM.loadStudyFile(new Blob([u8]));
    return { cash: l.cfg.cash, spec: l.game.nativeSpec().cash, rake: l.game.metrics(128).rake, stacks: l.cfg.stacks, anteType: l.cfg.anteType };
  }, fs.readFileSync(await dl.path()).toString('base64'));
  check('the solved study (its saved .emstudy) has cfg.cash = {rake: {rate: 0.05, cap: 3}, straddle: {seat: 0, amount: 2}}, no ante, and its native spec the cash object',
    JSON.stringify(saved.cash) === JSON.stringify({ rake: { rate: 0.05, cap: 3 }, straddle: { seat: 0, amount: 2 } }) && saved.anteType === 'none' &&
    JSON.stringify(saved.spec) === JSON.stringify({ model: 'cash-5.20-v1', rake: { rate: 0.05, cap: 3 }, straddle: { seat: 0, amount: 2 } }) && JSON.stringify(saved.rake) === JSON.stringify({ model: 'cash-5.20-v1', rate: 0.05, cap: 3 }), saved);
  // a plain spot keeps the 5.19 display
  await p.click('[data-rv-example="River"]'); await p.waitForSelector('#rv-cash');
  check('a new example spot has no cash rules again', !(await p.$eval('#rv-cash', e => e.checked)));
  // a cash chart (Preflop tab, Cash 100-250bb: 5% capped at 3 bb): CO opens, the button and the big blind call; its
  // three-way flop goes to the Multiway form with no ante and the chart's rake (the straddle box exists preflop only)
  await p.click('[data-tab="preflop"]'); await p.click('[data-pf-src="cash"]'); await p.waitForSelector('[data-dp-first]', { timeout: 60000 });
  // 5.28: the library of cash-5.20-v1 is chosen when the page offers two (the checks below are those of 5.20)
  if (await p.$('[data-cp-lib="520"]')) { await p.click('[data-cp-lib="520"]'); await p.waitForSelector('#cp-note'); }
  const chartNote = await p.$eval('#cp-note', e => e.textContent);
  await p.click('[data-dp-first="4"]');
  for (const [k, re] of [[1, /^Raise/], [1, /^Call/], [0, /^Fold/], [1, /^Call/]]) {
    const label = await p.$eval('[data-dp-act="' + k + '"] .t', e => e.textContent); if (!re.test(label)) { check('the cash chart line CO raise, BTN call, SB fold, BB call', false, label); break; }
    const at = await p.$$eval('.crumbs button', b => b.length); await p.click('[data-dp-act="' + k + '"]'); await p.waitForFunction(n => document.querySelectorAll('.crumbs button').length > n, at, { timeout: 60000 });
  }
  await p.waitForSelector('[data-dp-river="1"]', { timeout: 60000 }); await p.click('[data-dp-river="1"]'); await p.waitForSelector('#rv-cash');
  const moved = await p.evaluate(() => ({ cash: document.querySelector('#rv-cash').checked, rake: document.querySelector('#rv-rakePct') && document.querySelector('#rv-rakePct').value, cap: document.querySelector('#rv-rakeCap') && document.querySelector('#rv-rakeCap').value,
    ante: document.querySelector('#rv-anteType').value, straddle: !!document.querySelector('#rv-straddle'), note: (document.querySelector('#v-river').textContent.match(/Cash chart: [^]*?\(Cash game settings\)\./) || [''])[0] }));
  check('a cash chart\'s three-way flop goes to the Multiway form with no ante and the chart\'s rake (5%, cap 3 bb), and its note says the study is raked',
    /rake 5% capped at 3 bb/.test(chartNote) && moved.cash && moved.rake === '5' && moved.cap === '3' && moved.ante === 'none' && !moved.straddle && /^Cash chart: no ante, rake 5% capped at 3 bb \(cash-5\.20-v1\)/.test(moved.note), moved);
  check('no script error and no console error', errors.length === 0, errors.slice(0, 5));
  await browser.close();
  const passed = checks.filter(c => c.passed).length, failed = checks.length - passed;
  fs.writeFileSync(outFile, JSON.stringify({ what: 'EightMax 5.20 Multiway cash settings, Chromium', passed, failed, checks }, null, 1) + '\n'); console.log(passed + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
