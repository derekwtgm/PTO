'use strict';
// EightMax Test Workbench 0.37.0 Milestone 4: the "Engine management" section of the dashboard (START.html in Chromium via Playwright).
// The shipped identity-only 5.25 folder and the Workbench's own native folder (embedded 5.1) are chosen with the folder picker, inspected,
// registered, selected for offline study inspection and removed; strategy files are opened and validated; a game format is checked
// against the selected engine. No request leaves the page, no engine starts, and decision execution stays disabled throughout.
// Without Playwright the test is reported as SKIPPED (never as passed).
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs');
let chromium = null; try { ({ chromium } = require('playwright')); } catch (e) { /* not installed */ }
const ROOT = path.join(__dirname, '..');
const skip = chromium && fs.existsSync(path.join(ROOT, 'START.html')) ? false : 'needs Playwright and START.html';
const KEY = 'eightmax.workbench.engineRegistry.v1';

test('Engine management: inspect, register several versions, select for study inspection, validate strategies, check a format, remove; nothing executes', { skip, timeout: 240000 }, async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } }); const errors = [], requests = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); page.on('dialog', (d) => d.accept());
  await page.route(/^https?:\/\//, (route) => { requests.push(route.request().url()); return route.abort(); });
  try {
    await page.goto(require('url').pathToFileURL(path.join(ROOT, 'START.html')).href);
    await page.click('#em-nav'); await page.waitForSelector('#em-panel', { state: 'visible' });
    assert.match(await page.textContent('#em-registered'), /No engine|none/i, 'starts with no registered engine');
    assert.equal(await page.evaluate(() => window.engineManagementPanel.executionEnabled), false);
    assert.match(await page.textContent('#em-profiles'), /5\.25/); assert.match(await page.textContent('#em-profiles'), /5\.24/); assert.match(await page.textContent('#em-profiles'), /5\.1/);

    const inspectFolder = async (dir) => {
      await page.setInputFiles('#em-folder', dir);
      await page.waitForFunction(() => /Inspection finished|failed|rejected/i.test(document.getElementById('em-status').textContent), null, { timeout: 120000 });
      return page.evaluate(() => { const r = window.engineManagementPanel.lastInspection; return r && { verdict: r.verdict, version: r.identity.version, build: r.identity.build, status: r.identity.status, executed: r.executed }; });
    };
    const r525 = await inspectFolder(path.join(ROOT, 'examples', 'engine-fixtures', 'engine-folders', 'eightmax-5.25-identity-only'));
    assert.deepEqual([r525.version, r525.build, r525.status, r525.executed], ['5.25', '4479fa8a974291e7', 'verified', false]);
    assert.match(await page.textContent('#em-inspection'), /missing/i, 'the missing programs are shown as problems');
    await page.click('#em-register'); assert.match(await page.textContent('#em-status'), /egistered/);
    const r51 = await inspectFolder(path.join(ROOT, 'native'));
    assert.deepEqual([r51.version, r51.build, r51.status], ['5.1', '7d08acc7eb4577ee', 'verified']);
    await page.click('#em-register');
    let stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
    assert.equal(stored.installations.length, 2, 'two versions registered side by side'); assert.equal(stored.executionEnabled, false); assert.ok(stored.installations.every((i) => i.executionEnabled === false));
    assert.equal(stored.selectedForStudy, null, 'registration selects nothing by itself');

    const selectButtons = await page.$$('#em-registered button');
    assert.ok(selectButtons.length >= 2);
    await page.click('#em-registered button:has-text("Select")');
    stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
    assert.ok(stored.selectedForStudy); assert.equal(stored.executionEnabled, false); assert.match(await page.textContent('#em-selected'), /offline|inspection/i);

    const dir = path.join(ROOT, 'examples', 'engine-fixtures', 'strategies', '5.25');
    await page.setInputFiles('#em-strategy-file', [path.join(dir, 'icm6-bb-call-small.result.json'), path.join(dir, 'known-akq-river.emfix.json'), path.join(dir, 'states', 'known-akq-river.state'), path.join(dir, 'states', 'known-akq-river.spec.json')]);
    await page.waitForFunction(() => /Inspected|Could not/.test(document.getElementById('em-status').textContent), null, { timeout: 60000 });
    const verdicts = await page.evaluate(() => window.engineManagementPanel.strategyResults.map((r) => [r.ins.original.name, r.rep.verdict, r.rep.gtoClaim, r.rep.accuracyVerified]));
    assert.ok(verdicts.length >= 3, JSON.stringify(verdicts));
    for (const [n, v, gto, acc] of verdicts) { assert.ok(/^structurally-valid/.test(v), n + ' ' + v); assert.equal(gto, false); assert.equal(acc, false); }
    assert.match(await page.textContent('#em-strategies'), /not a measure of accuracy|not.*GTO/i, 'the disclaimer is shown');

    await page.selectOption('#em-compat-format', { index: 0 });
    const compat = await page.textContent('#em-compat'); assert.ok(compat.trim().length > 0);

    await page.click('#em-registered button:has-text("Remove")');
    stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY); assert.equal(stored.installations.length, 1);
    assert.equal(await page.evaluate(() => window.engineManagementPanel.executionEnabled), false);
    assert.deepEqual(requests, [], 'the section made no network request'); assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
