// EightMax 5.22: six-max position names (item 3) and the trainer line (item 1) in a browser (Chromium through Playwright).
//   node tools/ui522.js <EightMax-Offline.html> <analytics.json of a six-seat preflop study> <out.json> [screenshot-dir]
// The analytics file is a report exported by the native program (mwcli --monitor of a six-seat preflop spec; the test
// suite writes one), so the dashboard check compares the chart, the dashboard and the native and JavaScript reports.
'use strict';
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const [pageFile, analyticsFile, outFile, shotDir] = process.argv.slice(2);
if (!pageFile || !analyticsFile || !outFile) { console.error('usage: node ui522.js <page> <analytics.json> <out.json> [screenshot-dir]'); process.exit(2); }
const SIX = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
const checks = [], errors = [];
const check = (name, ok, detail) => { checks.push({ name, passed: !!ok, ...(detail !== undefined ? { detail } : {}) }); console.log((ok ? 'ok      ' : 'FAILED  ') + name + (ok || detail === undefined ? '' : '  ' + JSON.stringify(detail).slice(0, 600))); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
(async () => {
  const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 900, height: 1500 }, acceptDownloads: true }), p = await ctx.newPage();
  p.setDefaultTimeout(+process.env.EM_UI_TIMEOUT || 180000);
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(pathToFileURL(path.resolve(pageFile)).href); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#v-preflop .grid13');
  const table = await p.evaluate(() => [2, 3, 4, 5, 6, 7, 8].map(n => EM.positionNames(n)));
  check('the page has one table of position names; six seats read UTG, HJ, CO, BTN, SB, BB', same(table[4], SIX) && same(table[6], ['UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN', 'SB', 'BB']), table);
  // the six-max chart (push/fold library)
  await p.click('[data-table="6"]'); await p.waitForFunction(() => document.querySelectorAll('[data-pf-hero]').length === 6);
  const heroes = await p.$$eval('[data-pf-hero]', b => b.map(x => x.textContent.trim()));
  check('six-max push/fold chart: the seats read UTG, HJ, CO, BTN, SB, BB in order', same(heroes, SIX), heroes);
  // the six-max 15-100bb chart: who acts first, and who acts after a fold
  await p.click('[data-pf-src="deep"]'); await p.waitForSelector('[data-dp-first]');
  const first = await p.$$eval('[data-dp-first]', b => b.map(x => x.textContent.trim()));
  check('six-max 15–100bb chart: first-in seats UTG, HJ, CO, BTN, SB', same(first, SIX.slice(0, 5)), first);
  const node = async () => (await p.$eval('#dp-node', e => e.innerText)).replace(/\s+/g, ' ');
  let txt = await node();
  check('UTG acts first (the chart opens on "UTG to act")', /Start UTG to act/.test(txt), txt.slice(0, 120));
  const labels = await p.$$eval('[data-dp-act] .t', b => b.map(x => x.textContent.trim())); const fi = labels.indexOf('Fold');
  if (fi >= 0) { await p.click(`[data-dp-act="${fi}"]`); await p.waitForFunction(() => /HJ to act/.test(document.querySelector('#dp-node').innerText)); }
  txt = await node();
  check('folding passes the action to HJ', fi >= 0 && /HJ to act/.test(txt) && !/UTG to act/.test(txt.replace(/^.*?Start/, '')), txt.slice(0, 160));
  if (shotDir) { fs.mkdirSync(shotDir, { recursive: true }); await p.screenshot({ path: path.join(shotDir, 'six-max-chart-522.png'), fullPage: false }); }
  // a straddled six-max pot (the custom cash form names the straddler; the chart model gives the order)
  await p.click('[data-pf-src="cash"]'); await p.waitForSelector('[data-cp-custom]'); await p.click('[data-cp-custom]'); await p.waitForSelector('#cpc-n');
  await p.selectOption('#cpc-n', '6'); await p.waitForSelector('#cpc-straddle');
  const strLabel = await p.$eval('#cpc-straddle', e => e.parentElement.textContent.replace(/\s+/g, ' ').trim());
  check('the custom cash form of six players: "UTG straddles 2 bb"', /^UTG straddles 2 bb/.test(strLabel), strLabel);
  const order = await p.evaluate(() => {
    const plain = EM.DeepTree({ n: 6, stack: 100, model: 'cash-5.20-v1' }), s = EM.DeepTree({ n: 6, stack: 100, model: 'cash-5.20-v1', straddle: true });
    const r = plain.view(0), sr = s.view(0), f = sr.actions.find(a => a.label === 'Fold');
    return { plain: r.position, straddled: sr.position, toCall: sr.toCall, positions: Array.from(s.positions), afterFold: f ? s.view(f.child).position : null, limps: sr.actions.filter(a => /^(Limp|Call)/.test(a.label)).length };
  });
  check('straddled six-max pot: seat 0 (UTG) posts 2 bb and the next seat (HJ) acts first; then CO', order.plain === 'UTG' && order.straddled === 'HJ' && order.toCall === 2 && order.afterFold === 'CO' && order.limps === 0 && same(order.positions, SIX), order);
  // the dashboard and the exported report
  await p.click('[data-tab="quality"]'); await p.waitForSelector('#qd-import', { state: 'attached' });
  await p.setInputFiles('#qd-import', analyticsFile); await p.waitForFunction(() => document.querySelector('#v-quality').innerText.includes('BTN'));
  const nativeDoc = JSON.parse(fs.readFileSync(analyticsFile, 'utf8')), last = nativeDoc.evaluations[nativeDoc.evaluations.length - 1];
  const nativeNames = last.evaluation.seats.map(s => s.position);
  const legend = await p.evaluate(() => { const t = document.querySelector('#v-quality').innerText; return ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB', 'MP'].filter(n => new RegExp('(^|[^A-Z+])' + n.replace('+', '\\+') + '($|[^A-Z+])').test(t)); });
  const jsNames = await p.evaluate(() => [0, 1, 2, 3, 4, 5].map(s => EM.analytics.seatLabel(s, 6, true)));
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#qd-json')]);
  const tmp = path.join(os.tmpdir(), 'em522-export-' + process.pid + '.json'); await dl.saveAs(tmp);
  const exported = JSON.parse(fs.readFileSync(tmp, 'utf8')); fs.unlinkSync(tmp);
  const exportedNames = exported.evaluations[exported.evaluations.length - 1].evaluation.seats.map(s => s.position);
  check('the dashboard, the exported report (native and JavaScript) and the chart name the same seats: UTG, HJ, CO, BTN, SB, BB',
    same(nativeNames, SIX) && same(jsNames, SIX) && same(exportedNames, SIX) && same(legend, SIX) && same(heroes, SIX), { nativeNames, jsNames, exportedNames, legend });
  if (shotDir) await p.screenshot({ path: path.join(shotDir, 'six-max-dashboard-522.png'), fullPage: false });
  // the Study tab: a six-seat fixture keeps "MP" in its bytes and shows UTG
  await p.click('[data-tab="study"]'); await p.waitForSelector('#sd-fixture');
  // with the six-max table chosen the tab opens on a six-seat fixture (btn25-open-6max), stored as "MP, HJ and CO fold"
  const fixText = await p.$eval('#sd-fixture', e => e.innerText.replace(/\s+/g, ' '));
  const stored = await p.evaluate(() => (EM.STUDY_FIXTURES.find(f => f.id === 'btn25-open-6max') || {}).description);
  check('Study tab, a six-seat fixture whose bytes say MP: it reads "UTG, HJ and CO fold" (the stored text is unchanged)', /6 players dealt in/.test(fixText) && /UTG, HJ and CO fold/.test(fixText) && !/\bMP\b/.test(fixText) && !!stored && /MP, HJ and CO fold/.test(stored.actionHistory), { shown: fixText.slice(0, 300), stored: stored && stored.actionHistory });
  // item 1: the trainer line of the Multiway form and of a result
  await p.click('[data-tab="river"]'); await p.waitForSelector('#rv-trainer');
  const sel = await p.$eval('#rv-trainer', e => e.value);
  await p.waitForFunction(() => /^Trainer: /.test(document.querySelector('#rv-trainer-line').textContent));
  const line0 = await p.$eval('#rv-trainer-line', e => e.textContent);
  check('a new Multiway study starts on Automatic and the form says which trainer and why (the offline page trains in JavaScript: the default trainer)', sel === 'auto' && /^Trainer: default trainer .* chosen automatically: the study trains in JavaScript, which has no rbes/.test(line0), { sel, line0 });
  await p.selectOption('#rv-trainer', 'rbes'); await p.waitForFunction(() => /rbes was chosen but is refused here/.test(document.querySelector('#rv-trainer-line').textContent));
  check('an explicit rbes that is refused says so in the form', true);
  await p.selectOption('#rv-trainer', 'auto'); await p.click('[data-rv-example="River"]'); await p.waitForSelector('#rv-trainer');
  await p.click('#rv-solve'); await p.waitForSelector('#rv-trainer-result', { timeout: 600000 });
  const res = await p.$eval('#rv-trainer-result', e => e.textContent);
  check('the result names its trainer and how it was chosen', /^Trainer: default trainer \(external sampling MCCFR\) · chosen automatically: /.test(res), res);
  if (shotDir) await p.screenshot({ path: path.join(shotDir, 'multiway-trainer-522.png'), fullPage: false });
  check('no page errors', errors.length === 0, errors.slice(0, 5));
  await browser.close();
  const passed = checks.filter(c => c.passed).length;
  fs.writeFileSync(outFile, JSON.stringify({ tool: 'ui522', page: path.basename(pageFile), passed, failed: checks.length - passed, checks }, null, 1));
  console.log(`\n${passed} of ${checks.length} passed`); process.exit(passed === checks.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
