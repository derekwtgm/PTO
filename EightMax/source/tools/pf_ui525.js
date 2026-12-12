// EightMax 5.25 (item 5): the First in row of the preflop chart in a browser (Chromium through Playwright).
//   node tools/pf_ui525.js <EightMax-Offline.html> <out.json> [screenshot-dir]
// At eight-max and six-max: BB is shown in the First in row as a disabled seat with the note "BB wins if everyone
// folds"; every other seat can be chosen; after the small blind raises first in, BB is to act and its range is shown
// (BB to act, a positive range share, a grid of 169 hands with some in range, fold and call or raise offered).
'use strict';
const fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const [pageFile, outFile, shotDir] = process.argv.slice(2);
if (!pageFile || !outFile) { console.error('usage: node pf_ui525.js <page> <out.json> [screenshot-dir]'); process.exit(2); }
const checks = [], errors = [];
const check = (name, ok, detail) => { checks.push({ name, passed: !!ok, ...(detail !== undefined ? { detail } : {}) }); console.log((ok ? 'ok      ' : 'FAILED  ') + name + (ok || detail === undefined ? '' : '  ' + JSON.stringify(detail).slice(0, 600))); };
(async () => {
  const browser = await chromium.launch();
  for (const n of [8, 6]) {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 1500 } }), p = await ctx.newPage();
    p.setDefaultTimeout(+process.env.EM_UI_TIMEOUT || 180000);
    p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await p.goto(pathToFileURL(path.resolve(pageFile)).href);
    await p.evaluate((n) => { localStorage.clear(); localStorage.setItem('em8.table.n', JSON.stringify(n)); }, n); await p.reload();
    await p.waitForSelector('#v-preflop .grid13');
    await p.click('[data-pf-src="deep"]'); await p.waitForSelector('[data-dp-first]');
    const seats = await p.evaluate(() => EM.TABLE_SEATS);
    const row = await p.$$eval('#dp-node .chips button', b => b.map(x => ({ text: x.textContent.trim(), first: x.getAttribute('data-dp-first'), disabled: x.disabled, title: x.title })));
    const note = await p.$eval('#dp-first-bb-note', e => e.textContent.trim()).catch(() => null);
    const last = row[row.length - 1] || {};
    check(`${n}-max: the table switch is at ${n} seats`, seats === n, seats);
    check(`${n}-max: the First in row lists ${n - 1} seats that can be chosen and then BB, disabled`, row.length === n && row.slice(0, n - 1).every(r => r.first !== null && !r.disabled) && last.text === 'BB' && last.disabled && last.first === null, row);
    check(`${n}-max: BB carries the note "BB wins if everyone folds"`, note === 'BB wins if everyone folds' && last.title === 'BB wins if everyone folds', { note, title: last.title });
    const pressed = () => p.$$eval('[data-dp-first][aria-pressed="true"]', b => b.map(x => x.getAttribute('data-dp-first')));
    const before = await pressed(); await p.click('#dp-first-bb', { force: true, timeout: 2000 }).catch(() => {}); const after = await pressed();
    check(`${n}-max: clicking BB changes nothing (the pressed seat stays)`, JSON.stringify(before) === JSON.stringify(after), { before, after });
    // the small blind raises first in: BB is to act and its range is shown
    const sb = row.findIndex(r => r.text === 'SB');
    await p.click(`[data-dp-first="${sb}"]`); await p.waitForSelector(`[data-dp-first="${sb}"][aria-pressed="true"]`);
    const acts = await p.$$eval('[data-dp-act]', b => b.map(x => x.querySelector('.t').textContent.trim()));
    const raise = acts.findIndex(a => /^(Raise|All-in|Jam)/i.test(a));
    check(`${n}-max: SB first in can raise`, raise >= 0, acts);
    await p.click(`[data-dp-act="${raise}"]`);
    await p.waitForFunction(() => /BB to act/.test((document.querySelector('#v-preflop h2') || {}).textContent || ''));
    const bb = await p.evaluate(() => {
      const root = document.querySelector('#v-preflop'), h = Array.from(root.querySelectorAll('h2')).map(x => x.textContent.trim()).find(t => /to act/.test(t));
      const share = Array.from(root.querySelectorAll('.small.muted')).find(x => /Range here/.test(x.textContent));
      const grid = root.querySelector('#dp-grid'), cells = grid ? Array.from(grid.querySelector('.grid13') ? grid.querySelector('.grid13').children : grid.querySelectorAll('[class*="cell"]')) : [];
      const acts = Array.from(root.querySelectorAll('[data-dp-act] .t')).map(x => x.textContent.trim());
      return { h, share: share ? parseFloat(share.querySelector('b').textContent) : null, cells: cells.length, dim: cells.filter(c => /dim/.test(c.className)).length, acts };
    });
    check(`${n}-max: after the small blind raises, BB's range appears (BB to act, a positive share of hands, 169 hands with some in range, fold and call or raise offered)`,
      /^BB to act/.test(bb.h || '') && bb.share > 0 && bb.cells === 169 && bb.dim < 169 && bb.acts.some(a => /^Fold/.test(a)) && bb.acts.some(a => /^(Call|Raise|All-in)/.test(a)), bb);
    if (shotDir) { fs.mkdirSync(shotDir, { recursive: true }); await p.screenshot({ path: path.join(shotDir, `first-in-${n}max-bb.png`), fullPage: true }); }
    await ctx.close();
  }
  check('no page errors', errors.length === 0, errors.slice(0, 5));
  await browser.close();
  const failed = checks.filter(c => !c.passed).length;
  fs.writeFileSync(outFile, JSON.stringify({ tool: 'pf_ui525', passed: failed === 0, count: checks.length, failed, checks }, null, 1));
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
