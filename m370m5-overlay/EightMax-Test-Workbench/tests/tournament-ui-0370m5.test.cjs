'use strict';
// EightMax Test Workbench 0.37.0 Milestone 5: the "Tournament structure and ICM" section of the dashboard (START.html in Chromium via
// Playwright). A preset is chosen and changed, its levels shown and validated; payouts are shown with exact prizes; a preset file is
// exported, loaded back, and a damaged one refused; the ICM calculator gives the same equities as src/icm.js. No request leaves the page.
// Without Playwright the test is reported as SKIPPED (never as passed).
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs'), os = require('os');
let chromium = null; try { ({ chromium } = require('playwright')); } catch (e) { /* not installed */ }
const ROOT = path.join(__dirname, '..');
const skip = chromium && fs.existsSync(path.join(ROOT, 'START.html')) ? false : 'needs Playwright and START.html';
const TS = require('../src/tournament-structure.js'), ICM = require('../src/icm.js');

test('Tournament structure and ICM: presets, levels, payouts, preset files, ICM equities; offline', { skip, timeout: 180000 }, async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, acceptDownloads: true }); const errors = [], requests = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.route(/^https?:\/\//, (route) => { requests.push(route.request().url()); return route.abort(); });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'em-0370m5-ui-'));
  try {
    await page.goto(require('url').pathToFileURL(path.join(ROOT, 'START.html')).href);
    await page.click('#ts-nav'); await page.waitForSelector('#ts-panel', { state: 'visible' });
    // default: the existing fixed-blind tournament
    assert.match(await page.textContent('#ts-status'), /Structure valid: 1 level/);
    assert.equal(await page.$$eval('#ts-levels tr', (r) => r.length), 1);
    // a preset: turbo by hands, 12 levels, big-blind ante
    await page.selectOption('#ts-preset', 'turbo-hands');
    assert.match(await page.textContent('#ts-status'), /Structure valid: 12 level/);
    assert.equal(await page.$$eval('#ts-levels tr', (r) => r.length), 12);
    let s = await page.evaluate(() => window.tournamentPanel.structure); assert.equal(s.anteType, 'big-blind'); assert.equal(s.progression, 'hands'); assert.equal(s.levels[0].hands, 8);
    // changed: 3 hands a level, individual ante
    await page.fill('#ts-duration', '3'); await page.dispatchEvent('#ts-duration', 'change');
    await page.selectOption('#ts-ante', 'individual');
    s = await page.evaluate(() => window.tournamentPanel.structure); assert.equal(s.levels[0].hands, 3); assert.equal(s.anteType, 'individual'); assert.ok(s.levels.every((l) => l.ante < l.big));
    // payouts: three places on 1000 units, exact amounts
    await page.selectOption('#ts-payout', 'top-3'); await page.fill('#ts-pool', '1001'); await page.dispatchEvent('#ts-pool', 'change');
    const prizes = await page.$$eval('#ts-prizes tr', (r) => r.map((x) => Number(x.lastElementChild.textContent.replace(/[^0-9.]/g, ''))));
    assert.deepEqual(prizes, [501, 300, 200], 'floor, then the leftover unit to 1st');
    assert.match(await page.textContent('#ts-pay-status'), /add up to the pool exactly/);
    await page.selectOption('#ts-payout', 'custom'); await page.fill('#ts-percent', '50,60'); await page.dispatchEvent('#ts-percent', 'change');
    assert.match(await page.textContent('#ts-pay-status'), /refused/i, 'a payout that does not add up to 100 % is refused');
    await page.fill('#ts-percent', '70,30'); await page.dispatchEvent('#ts-percent', 'change'); assert.match(await page.textContent('#ts-pay-status'), /add up to the pool exactly/);
    // export the preset, load it back; a damaged copy is refused
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#ts-export')]);
    const file = path.join(tmp, 'preset.json'); await dl.saveAs(file);
    const pr = TS.loadPreset(fs.readFileSync(file, 'utf8')); assert.equal(pr.structure.levels[0].hands, 3); assert.equal(pr.structure.anteType, 'individual');
    const statusMatches = (re) => page.waitForFunction((src) => new RegExp(src).test(document.getElementById('ts-status').textContent), re.source, { timeout: 10000 });
    await page.setInputFiles('#ts-file', file); await statusMatches(/Loaded preset/);
    const bad = path.join(tmp, 'damaged.json'); const dmg = JSON.parse(fs.readFileSync(file, 'utf8')); dmg.structure.levels[0].hands = -3; fs.writeFileSync(bad, JSON.stringify(dmg));   // an invalid level duration
    await page.setInputFiles('#ts-file', bad); await statusMatches(/Refused/);
    // ICM: the page's equities are src/icm.js's
    const stacks = [5000, 3000, 1500, 500], pz = [500, 300, 200];
    await page.fill('#ts-icm-stacks', stacks.join(',')); await page.fill('#ts-icm-prizes', pz.join(',')); await page.fill('#ts-icm-bb', '100'); await page.click('#ts-icm-run');
    const want = ICM.equities(stacks, pz), rows = await page.evaluate(() => [...document.querySelectorAll('#ts-icm tr')].map((r) => [...r.children].map((c) => c.textContent)));
    assert.equal(rows.length, 4);
    for (let i = 0; i < 4; i++) assert.ok(rows[i].some((c) => Math.abs(Number(c.replace(/[^0-9.\-]/g, '')) - want[i]) < 0.01), 'row ' + i + ' shows ICM equity ' + want[i].toFixed(2) + ': ' + rows[i].join(' | '));
    assert.match(await page.textContent('#ts-icm-status'), /Malmuth-Harville/);
    assert.deepEqual(errors, []); assert.deepEqual(requests, []);
  } finally { await browser.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
});
