// EightMax 5.28 (plan-5.28.json items 3 and 4): the cash Library choice of the Preflop tab in a browser (Chromium
// through Playwright).
//   node tools/cash_ui528.js <EightMax-Offline.html> <out.json> [screenshot-dir]
// Checks: the Cash source offers the libraries 5.28 and 5.20, 5.28 is pressed on a new page and marked "shown first";
// its note names cash-5.28-pt-v1 and the 3-bet factor 1.856 with the held-out check; the 5.20 library is one click away
// and its note names cash-5.20-v1; the choice is kept after a reload; a custom chart (3 players, 30 bb) with a straddle takes cash-5.20-v1
// (item 4) and one without a straddle takes the chosen library's model; no script error.
'use strict';
const fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const [pageFile, outFile, shotDir] = process.argv.slice(2);
if (!pageFile || !outFile) { console.error('usage: node tools/cash_ui528.js <EightMax-Offline.html> <out.json> [screenshot-dir]'); process.exit(2); }
const checks = [], errors = [];
const check = (name, ok, detail) => { checks.push({ name, passed: !!ok, ...(detail !== undefined ? { detail } : {}) }); console.log((ok ? 'ok      ' : 'FAILED  ') + name + (ok || detail === undefined ? '' : '  ' + JSON.stringify(detail).slice(0, 400))); };
(async () => {
  const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 900, height: 1600 } }), p = await ctx.newPage();
  p.setDefaultTimeout(+process.env.EM_UI_TIMEOUT || 180000);
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(pathToFileURL(path.resolve(pageFile)).href); await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.waitForSelector('#v-preflop .grid13');
  await p.click('[data-pf-src="cash"]'); await p.waitForSelector('#cp-note');
  const chips = () => p.$$eval('[data-cp-lib]', b => b.map(x => ({ key: x.getAttribute('data-cp-lib'), text: x.textContent.trim(), pressed: x.getAttribute('aria-pressed') })));
  let c = await chips(), note = await p.$eval('#cp-note', e => e.textContent);
  check('the Cash source offers two libraries, 5.28 then 5.20', c.map(x => x.key).join(',') === '528,520', c);
  check('a new page shows library 5.28 first, marked "shown first"', c[0] && c[0].pressed === 'true' && /shown first/.test(c[0].text) && c[1] && c[1].pressed === 'false' && !/shown first/.test(c[1].text), c);
  check('its note names cash-5.28-pt-v1, the 3-bet factor 1.856 and the held-out check', /cash-5\.28-pt-v1/.test(note) && /3-bet pots 1\.856/.test(note) && /held-out one/.test(note) && /limped pots 2\.40, unchanged because their measurement is unresolved/.test(note), note.slice(0, 600));
  if (shotDir) { fs.mkdirSync(shotDir, { recursive: true }); await p.screenshot({ path: path.join(shotDir, 'cash-library-528.png'), fullPage: true }); }
  await p.click('[data-cp-lib="520"]'); await p.waitForSelector('[data-cp-lib="520"][aria-pressed="true"]');
  note = await p.$eval('#cp-note', e => e.textContent);
  check('one click shows library 5.20; its note names cash-5.20-v1', /Cash model cash-5\.20-v1: no ante/.test(note) && !/cash-5\.28-pt-v1/.test(note), note.slice(0, 300));
  await p.reload(); await p.waitForSelector('#v-preflop .grid13'); if (!(await p.$('#cp-note'))) { await p.click('[data-pf-src="cash"]'); await p.waitForSelector('#cp-note'); }
  c = await chips();
  check('the choice is kept after a reload', c.find(x => x.key === '520').pressed === 'true', c);
  await p.click('[data-cp-lib="528"]'); await p.waitForSelector('[data-cp-lib="528"][aria-pressed="true"]');
  // custom charts: with a straddle cash-5.20-v1 (item 4), without one the chosen library's model
  const custom = async (straddle) => {
    if (!(await p.$('#cpc-n'))) await p.click('[data-cp-custom]'); await p.waitForSelector('#cpc-n');
    await p.selectOption('#cpc-n', '3'); await p.fill('#cpc-stack', '30');
    const on = await p.$eval('#cpc-straddle', e => e.checked); if (on !== straddle) await p.click('#cpc-straddle');
    await p.click('[data-cp-solve]');
    await p.waitForFunction(() => { const b = document.querySelector('[data-cp-solve]'); return !b || (!b.disabled && /^Solve$/.test(b.textContent.trim())); }, null, { timeout: 900000 });
    const err = await p.$eval('#cp-err', e => e.textContent).catch(() => null); if (err) return 'error: ' + err;
    await p.waitForSelector('#cp-label'); return p.$eval('#cp-note', e => e.textContent);
  };
  const plain = await custom(false);
  check('a custom chart (3 players, 30 bb) without a straddle takes cash-5.28-pt-v1 (library 5.28 chosen)', /cash-5\.28-pt-v1/.test(plain), plain.slice(0, 300));
  const strad = await custom(true);
  check('a custom chart (3 players, 30 bb) with a straddle takes cash-5.20-v1 (item 4: straddled charts stay as they are)', /Cash model cash-5\.20-v1/.test(strad) && /straddles 2 bb/.test(strad), strad.slice(0, 400));
  // item 2 in the shipped bundle: the rule decides for the native spec of a raked heads-up flop study (the offline page
  // itself trains in JavaScript, where Automatic keeps the default trainer)
  const tr = await p.evaluate(() => {
    const S = { bets: '50', raises: '', maxBets: 1 }, base = { players: 2, engine: 'native', privateMode: 'sampled', abstraction: 'exact', traversal: 'external', board: 'Ks8d5h', common: 10, stacks: [20, 20],
      ranges: ['AA,KK,QQ,JJ,TT,AK,AQ', '99,88,77,AJ,KQ,QJ,JT'], cash: { rake: { rate: 0.05, cap: 1 } }, streets: { flop: S, turn: S, river: S }, trainer: 'auto' };
    const a = EM.MultiwayGame(base).trainerChoice, j = EM.MultiwayGame({ ...base, engine: undefined }).trainerChoice;
    return { rule: EM.TRAINER_RULE, native: { trainer: a.trainer, how: a.how, rule: a.rule, text: EM.trainerText(a) }, js: { trainer: j.trainer, how: j.how, text: EM.trainerText(j) } };
  });
  check('the shipped rule trainer-rule-5.28-v1 chooses rbes for the native raked heads-up flop study and says why', tr.rule === 'trainer-rule-5.28-v1' && tr.native.trainer === 'rbes' && tr.native.rule === 'trainer-rule-5.28-v1' && /by trainer-rule-5\.28-v1/.test(tr.native.text) && /raked heads-up flop study/.test(tr.native.text), tr.native);
  check('the same study in the JavaScript engine keeps the default trainer, with the reason', tr.js.trainer !== 'rbes' && /native engine/i.test(tr.js.text), tr.js);
  check('no script error', errors.length === 0, errors);
  await browser.close();
  const passed = checks.every(x => x.passed);
  fs.writeFileSync(outFile, JSON.stringify({ tool: 'cash_ui528.js', passed, checks, errors }, null, 1) + '\n');
  process.exit(passed ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
