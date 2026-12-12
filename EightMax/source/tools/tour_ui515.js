// EightMax 5.15: bounties and future hands in a browser (Chromium through Playwright).
//   node tools/tour_ui515.js <5.15 EightMax-Offline.html> <out.json> [screenshot-dir]
'use strict';
const fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const [page515, outFile, shotDir] = process.argv.slice(2);
if (!page515 || !outFile) { console.error('usage: node tour_ui515.js <page> <out.json> [screenshot-dir]'); process.exit(2); }
const checks = [], errors = [];
const check = (name, ok, detail) => { checks.push({ name, passed: !!ok, ...(detail !== undefined ? { detail } : {}) }); console.log((ok ? 'ok      ' : 'FAILED  ') + name + (ok || detail === undefined ? '' : '  ' + JSON.stringify(detail).slice(0, 500))); };
(async () => {
  const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 900, height: 1500 } }), p = await ctx.newPage();
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(pathToFileURL(path.resolve(page515)).href); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#v-preflop .grid13');
  check('the page carries the payoff model and its mirror', await p.evaluate(() => typeof EM.tour515 === 'function' && EM.TOUR515_MODEL === 'tour-5.15-v1' && typeof EM.pushFoldMaxFutureHands === 'function'));
  // ---- the push/fold calculator: a custom table of three with ICM ----
  await p.evaluate(() => localStorage.setItem('em8.pf.cfg', JSON.stringify({ n: 3, stacks: [6, 12, 9], model: 'icm', payouts: '50,30,20', others: '14, 22', anteType: 'bba', ante: 1, fgs: 0, bountyKind: 'none', bounties: [10, 10, 25] })));
  await p.reload(); await p.waitForSelector('#v-preflop .grid13');
  await p.click('[data-pf-src="custom"]'); await p.waitForSelector('[data-pfc-fgs]');
  const labels = await p.$$eval('[data-pfc-fgs]', bs => bs.map(b => ({ k: +b.getAttribute('data-pfc-fgs'), text: b.textContent.trim(), disabled: b.disabled })));
  check('push/fold, a table of three: future hands are offered up to four; three are allowed, four are disabled', labels.length === 5 && labels.map(l => l.disabled).join() === 'false,false,false,false,true', labels);
  await p.click('[data-pfc-fgs="3"]'); await p.waitForSelector('[data-pfc-fgs="3"][aria-pressed="true"]');
  const fgsNote = await p.$eval('#v-preflop', e => e.textContent);
  check('push/fold: choosing three hands says how many future hands are solved and names the limit', /next 3 hands/.test(fgsNote) && /1728 future hands/.test(fgsNote) && /2,000/.test(fgsNote), fgsNote.match(/Each possible result[^.]*\.[^.]*\.[^.]*\./));
  await p.click('[data-pfc-bk="pko"]'); await p.waitForSelector('#pfc-b0');
  const note = await p.$eval('#v-preflop', e => e.textContent);
  check('push/fold: choosing PKO shows a bounty for every seat and for the players at other tables, and explains the pool rule and that results differ from 5.14',
    (await p.$$('[id^="pfc-b"]')).length === 4 && !!(await p.$('#pfc-bo')) && /share of the chips in play/.test(note) && /differ from earlier versions/.test(note));
  if (shotDir) { fs.mkdirSync(shotDir, { recursive: true }); await p.screenshot({ path: path.join(shotDir, 'pushfold-bounties.png'), fullPage: true }); }
  // solve it through the page (one future hand, to keep it short): the result names bounties and future hands
  await p.click('[data-pfc-fgs="1"]'); await p.waitForSelector('[data-pfc-fgs="1"][aria-pressed="true"]');
  await p.click('[data-pfc-solve]');
  await p.waitForFunction(() => /PKO bounties/.test(document.querySelector('#v-preflop').textContent) && !/Solving/.test(document.querySelector('[data-pfc-solve]') ? document.querySelector('[data-pfc-solve]').textContent : ''), null, { timeout: 180000 }).catch(() => {});
  const solvedText = await p.$eval('#v-preflop', e => e.textContent);
  check('push/fold: the page solves the spot and labels the result with FGS and PKO bounties', /FGS 1 hand/.test(solvedText) && /PKO bounties/.test(solvedText), solvedText.match(/3-handed[^\n]{0,120}/));
  // the calculator's numbers, computed by the page's own library
  const calc = await p.evaluate(() => { const solve = cfg => { const g = EM.PushFold(cfg); g.solve({ maxIter: 400, tol: 1e-7 }); return { v: Array.from(g.values()), call: g.results().call[0][3].pct }; };
    const base = { n: 4, stacks: [4, 20, 15, 11], anteType: 'bba', ante: 1, model: 'icm', payouts: [50, 30, 20] };
    return { plain: solve(base), ko: solve({ ...base, bounty: { kind: 'ko', b: [10, 10, 25, 5] } }), fgs: solve({ ...base, fgs: { depth: 2 } }) }; });
  const sum = a => a.reduce((x, y) => x + y, 0);
  check('push/fold in the page: values add up (100 without bounties, 150 with), and the big blind calls the short all-in wider with a bounty on it', Math.abs(sum(calc.plain.v) - 100) < 1e-6 && Math.abs(sum(calc.ko.v) - 150) < 1e-6 && Math.abs(sum(calc.fgs.v) - 100) < 1e-6 && calc.ko.call > calc.plain.call + 1, { plain: calc.plain.call, ko: calc.ko.call });
  // "open as a study": bounties and future hands go with the spot
  const toStudy = await p.$('[data-pfc-overcall]');
  if (toStudy) {
    await p.evaluate(() => document.querySelector('[data-pfc-overcall]').click()); await p.waitForSelector('#rv-payoff');   // the set-up is folded away after a solve; the button is still in the page
    const got = await p.evaluate(() => ({ payoff: document.querySelector('#rv-payoff').value, bounty: document.querySelector('#rv-bounty') && document.querySelector('#rv-bounty').value, heads: document.querySelector('#rv-bounties') && document.querySelector('#rv-bounties').value, hands: document.querySelector('#rv-fgsHands') && document.querySelector('#rv-fgsHands').value }));
    check('push/fold to study: the study opens with Tournament ICM, progressive knockout, the five bounties and one future hand', got.payoff === 'icm' && got.bounty === 'pko' && got.heads === '10,10,25,10,10' && got.hands === '1', got);
  } else check('push/fold to study: the button exists', false, await p.$$eval('#v-preflop button', b => b.map(x => x.textContent.trim()).slice(0, 30)));
  // ---- Multiway: the study form ----
  await p.click('[data-tab="river"]'); await p.waitForSelector('#rv-payoff');
  await p.selectOption('#rv-payoff', 'icm');
  check('Multiway: Tournament ICM shows bounties and future hands (none to six)', !!(await p.$('#rv-bounty')) && (await p.$$eval('#rv-fgsHands option', o => o.length)) === 7 && await p.$eval('#rv-icm-settings', e => e.hidden) === false);
  const spotText = await p.$eval('#rv-icm-settings', e => e.textContent);
  check('Multiway: the note explains bounties, future hands and that both are models', /payoff model tour-5\.15-v1/.test(spotText) && /models, not measurements/.test(spotText));
  if (shotDir) await p.screenshot({ path: path.join(shotDir, 'multiway-bounties.png'), fullPage: true });
  // ---- Study: the new group ----
  await p.click('[data-tab="study"]'); await p.waitForSelector('#sd-pick');
  const groups = await p.$$eval('#sd-pick optgroup', g => g.map(x => ({ label: x.label, n: x.children.length })));
  check('Study: the list has a group "Bounties and future hands" with four fixtures after the satellites; 26 fixtures in all', groups.length === 4 && groups[3].label === 'Bounties and future hands' && groups[3].n === 4 && groups[2].label === 'Satellites' && groups[2].n === 6 && groups.reduce((a, g) => a + g.n, 0) === 26, groups);
  for (const [src, id] of [['Progressive knockout, six left: big blind', 'pko6-bb-call'], ['Bubble with future hands, four left and three paid', 'fgs4-bubble-bb-call']]) {
    const idx = await p.$$eval('#sd-pick option', (o, s) => o.findIndex(x => x.textContent.includes(s)), src); await p.selectOption('#sd-pick', { index: idx });
    const card = await p.$eval('#v-study', e => e.textContent);
    check('Study: ' + id + ' opens and names the payoff model', card.includes(id) && /tour-5\.15-v1/.test(card), card.slice(0, 160));
  }
  if (shotDir) await p.screenshot({ path: path.join(shotDir, 'study-fixture.png'), fullPage: true });
  // the fixture's game, rebuilt by the page from its form state
  const same = await p.evaluate(() => { const out = []; for (const f of EM.STUDY_FIXTURES || []) if (/^(pko|fgs)/.test(f.id)) for (const v of f.variants) { const cfg = { ...EM.multiwaySpotConfig(v.spot), engine: 'native' }; const spec = EM.MultiwayGame(cfg).nativeSpec(); out.push([f.id, v.name, spec.icm ? spec.icm.model || 'icm' : 'chip', spec.icm && spec.icm.fgs ? spec.icm.fgs.depth : 0]); } return out; });
  check('the page rebuilds every variant of the four fixtures from its form state: 19 games, the model in 11 of them, three future hands in 2', same.length === 19 && same.filter(x => x[2] === 'tour-5.15').length === 11 && same.filter(x => x[3] === 3).length === 2, same);
  check('no script error and no console error', errors.length === 0, errors.slice(0, 5));
  await browser.close();
  const passed = checks.filter(c => c.passed).length, failed = checks.length - passed;
  fs.writeFileSync(outFile, JSON.stringify({ what: 'EightMax 5.15 bounties and future hands, Chromium', passed, failed, checks }, null, 1) + '\n'); console.log(passed + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
