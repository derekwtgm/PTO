// EightMax 5.21 (fix 3): the Compact warning and the Fast preset in a browser (Chromium through Playwright).
//   node tools/compact_ui521.js <EightMax-Offline.html> <out.json> [screenshot-dir]
// Checks: the default grouping is Detailed and no warning shows; choosing Compact shows the warning, Detailed hides it;
// the Fast preset now chooses Detailed (48 MiB, 1 deal an update, 1,000 updates); a shipped fixture that uses Compact
// opens in the Multiway tab with Compact (its recorded game unchanged) and the warning shown.
'use strict';
const fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const [pageFile, outFile, shotDir] = process.argv.slice(2);
if (!pageFile || !outFile) { console.error('usage: node compact_ui521.js <page> <out.json> [screenshot-dir]'); process.exit(2); }
const checks = [], errors = [];
const check = (name, ok, detail) => { checks.push({ name, passed: !!ok, ...(detail !== undefined ? { detail } : {}) }); console.log((ok ? 'ok      ' : 'FAILED  ') + name + (ok || detail === undefined ? '' : '  ' + JSON.stringify(detail).slice(0, 500))); };
(async () => {
  const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 900, height: 1500 } }), p = await ctx.newPage();
  p.setDefaultTimeout(+process.env.EM_UI_TIMEOUT || 120000);
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(pathToFileURL(path.resolve(pageFile)).href); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#v-preflop .grid13');
  await p.click('[data-tab="river"]'); await p.waitForSelector('#rv-abstraction', { state: 'attached' });
  const shown = () => p.$eval('#rv-compact-warning', e => !e.hidden && e.offsetParent !== null).catch(() => null);
  check('the default grouping is Detailed and the Compact warning is not shown', await p.$eval('#rv-abstraction', e => e.value) === 'detailed' && await shown() === false);
  await p.selectOption('#rv-abstraction', 'compact'); await p.waitForTimeout(200);
  const text = await p.$eval('#rv-compact-warning', e => e.textContent).catch(() => '');
  check('choosing Compact shows the warning with the 5.16 result', await shown() === true && /not recommended/.test(text) && /6 of 8 games/.test(text) && /Detailed/.test(text), text);
  await p.selectOption('#rv-abstraction', 'detailed'); await p.waitForTimeout(200);
  check('choosing Detailed hides it', await shown() === false);
  await p.selectOption('#rv-precision', 'fast'); await p.waitForTimeout(300);
  const fast = await p.evaluate(() => ({ abstraction: document.querySelector('#rv-abstraction').value, memory: document.querySelector('#rv-memoryMiB')?.value, deals: document.querySelector('#rv-batchDeals')?.value, warning: !document.querySelector('#rv-compact-warning').hidden }));
  check('the Fast preset chooses Detailed (1 deal an update, 48 MiB) and shows no warning', fast.abstraction === 'detailed' && fast.memory === '48' && fast.deals === '1' && fast.warning === false, fast);
  if (shotDir) { fs.mkdirSync(shotDir, { recursive: true }); await p.selectOption('#rv-abstraction', 'compact'); await p.waitForTimeout(200); await p.screenshot({ path: path.join(shotDir, 'multiway-compact-warning.png'), fullPage: true }); }
  // a shipped fixture that uses Compact keeps it
  await p.click('[data-tab="study"]'); await p.waitForSelector('#sd-pick');
  const title = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'studies', 'flop3-kings.emfix.json'), 'utf8').replace(/^﻿/, '')).title;
  await p.selectOption('#sd-pick', { label: title }); await p.waitForFunction(t => document.querySelector('#sd-title')?.textContent === t, title).catch(() => {});
  await p.click('#sd-multiway'); await p.waitForSelector('#v-river:not([hidden]) #rv-abstraction');
  check('the Compact fixture flop3-kings opens in the Multiway tab with Compact, and the warning is shown', await p.$eval('#rv-abstraction', e => e.value) === 'compact' && await shown() === true);
  check('no script error and no console error', errors.length === 0, errors.slice(0, 5));
  await browser.close();
  const passed = checks.filter(c => c.passed).length, failed = checks.length - passed;
  fs.writeFileSync(outFile, JSON.stringify({ what: 'EightMax 5.21 the Compact warning and the Fast preset, Chromium', passed, failed, checks }, null, 1) + '\n'); console.log(passed + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
