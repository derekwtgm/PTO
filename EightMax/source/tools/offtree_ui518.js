// EightMax 5.18: the strategy explorer's field for a bet size the tree does not have, in a browser (Chromium through
// Playwright) against the desktop host: a river study is solved by the host, the explorer is opened, an amount
// between two tree sizes is typed, mapped with each rule, and the mapped action is followed.
//   node tools/offtree_ui518.js <host executable> <out.json> [screenshot-dir]
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), net = require('node:net'), cp = require('node:child_process');
const { chromium } = require('playwright');
const [exeArg, outFile, shotDir] = process.argv.slice(2);
if (!exeArg || !outFile) { console.error('usage: node offtree_ui518.js <host executable> <out.json> [screenshot-dir]'); process.exit(2); }
const checks = [], errors = [], sleep = ms => new Promise(r => setTimeout(r, ms));
const check = (name, ok, detail) => { checks.push({ name, passed: !!ok, ...(detail !== undefined ? { detail } : {}) }); console.log((ok ? 'ok      ' : 'FAILED  ') + name + (ok || detail === undefined ? '' : '  ' + JSON.stringify(detail).slice(0, 500))); };
(async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'em518-ui-'));
  const port = await new Promise(r => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  const proc = cp.spawn(path.resolve(exeArg), ['--no-browser', '--port=' + port], { env: { ...process.env, HOME: home, USERPROFILE: home, EIGHTMAX_GPU: 'off' }, stdio: 'ignore' }), url = 'http://127.0.0.1:' + port;
  let info = null; for (let i = 0; i < 600 && !info; i++) { try { info = await (await fetch(url + '/api/info')).json(); } catch { await sleep(50); } }
  if (!info) { proc.kill('SIGKILL'); throw new Error('the host did not start'); }
  const browser = await chromium.launch(), p = await (await browser.newContext({ viewport: { width: 1400, height: 1800 } })).newPage();
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); p.on('dialog', d => d.accept());
  try {
    await p.goto(url); await p.waitForSelector('[data-tab="river"]'); await p.click('[data-tab="river"]'); await p.waitForSelector('#rv-solve');
    check('the page of the host has the rule: EM.offTree, map-5.18-v1, three rules', await p.evaluate(() => typeof EM !== 'undefined' && EM.offTree && EM.offTree.ID === 'map-5.18-v1' && EM.offTree.RULES.join() === 'nearest,harmonic,blend'));
    // a river study with wide ranges, trained by the host; its automatic checkpoint is then opened as a desktop study
    await p.click('[data-rv-example="River"]'); await sleep(300);
    await p.selectOption('#rv-privateMode', 'sampled'); await sleep(200);
    for (const i of [0, 1, 2]) if (await p.$('#rv-range' + i)) { await p.fill('#rv-range' + i, '22+,A2s+,KTs+,QJs,AJo+'); await p.dispatchEvent('#rv-range' + i, 'change'); }
    await p.selectOption('#rv-traversal', 'external'); await p.fill('#rv-autosaveSeconds', '1'); await p.dispatchEvent('#rv-autosaveSeconds', 'change');
    await p.fill('#rv-bets-river', '33,100'); await p.dispatchEvent('#rv-bets-river', 'change'); await p.fill('#rv-raises-river', '100'); await p.dispatchEvent('#rv-raises-river', 'change');
    await p.evaluate(() => { const c = document.querySelector('#rv-cap-river'); c.value = '2'; c.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(300);
    await p.click('#rv-solve');
    await p.waitForFunction(() => { const b = document.querySelector('[data-rv-save]'); return b && b.offsetParent !== null; }, null, { timeout: 180000 });
    await sleep(1500); await p.click('[data-native-action="latest"]');
    await p.waitForFunction(() => { const b = document.querySelector('[data-native-action="explore"]'); return b && !b.disabled && b.offsetParent !== null; }, null, { timeout: 120000 });
    await p.click('[data-native-action="explore"]'); await p.waitForSelector('#rv-desktop-explorer .ex-actions', { timeout: 60000 });
    const sized = async () => p.$$eval('#rv-desktop-explorer .ex-actions [data-ex-action]', b => b.map(x => ({ slot: x.dataset.exAction, label: x.textContent.trim() })).filter(x => /^(Bet|Raise|All-in)/.test(x.label)).map(x => ({ ...x, to: parseFloat(x.label.replace(/[^0-9.]+/g, ' ').trim().split(' ')[0]) })));
    let acts = await sized();
    check('the explorer shows the first decision with two bet sizes and the field for a size the tree does not have', acts.length >= 2 && !!(await p.$('#ex-offtree-to')) && !!(await p.$('[data-ex-offtree]')), acts);
    check('the rule list offers nearest, harmonic and blend; blend is selected', JSON.stringify(await p.$$eval('#ex-offtree-rule option', o => o.map(x => x.value))) === '["nearest","harmonic","blend"]' && await p.$eval('#ex-offtree-rule', e => e.value) === 'blend');
    const lo = acts[0].to, hi = acts[1].to, mid = Math.round((lo + hi) / 2 * 100) / 100;
    const map = async (to, rule) => { await p.fill('#ex-offtree-to', String(to)); await p.selectOption('#ex-offtree-rule', rule); await p.click('[data-ex-offtree]'); await sleep(150);
      return p.evaluate(() => { const box = document.querySelector('#rv-desktop-explorer .ex-offtree'); return { text: box.textContent, buttons: [...box.querySelectorAll('p [data-ex-action]')].map(b => b.textContent.trim()), bad: (box.querySelector('.bad') || {}).textContent || '' }; }); };
    const bl = await map(mid, 'blend'), w = [...bl.text.matchAll(/weight ([0-9.]+)/g)].map(m => +m[1]);
    check('blend between the two sizes: both tree sizes are offered, with weights that add to 1 and favour the larger one at the midpoint', bl.buttons.length === 2 && w.length === 2 && Math.abs(w[0] + w[1] - 1) < 0.002 && w[1] > w[0], { mid, bl, w });
    const ne = await map(mid, 'nearest'), ha = await map(mid, 'harmonic');
    check('nearest and harmonic give one size each; at the midpoint nearest takes the smaller and harmonic the larger', ne.buttons.length === 1 && ha.buttons.length === 1 && ne.buttons[0] === acts[0].label && ha.buttons[0] === acts[1].label, { ne: ne.buttons, ha: ha.buttons });
    const below = await map(Math.round(lo * 0.8 * 100) / 100, 'blend');
    check('a size below the smallest tree size is taken as the smallest, whatever the rule', below.buttons.length === 1 && below.buttons[0] === acts[0].label, below.buttons);
    const zero = await map(0, 'blend'); check('an amount that is not above the price to call is refused with the reason', /must exceed the price/.test(zero.bad), zero.bad);
    const huge = await map(100000, 'blend'); check('an amount above the stack is refused with the reason', /cannot exceed the stack/.test(huge.bad), huge.bad);
    if (shotDir) { fs.mkdirSync(shotDir, { recursive: true }); await map(mid, 'blend'); await p.screenshot({ path: path.join(shotDir, 'explorer-offtree.png'), fullPage: true }); }
    await map(mid, 'harmonic'); await p.click('#rv-desktop-explorer .ex-offtree p [data-ex-action]');
    await p.waitForFunction(first => { const b = document.querySelector('#rv-desktop-explorer .ex-actions [data-ex-action]'); return b && b.textContent.trim() !== first; }, 'Check', { timeout: 30000 });
    acts = await sized(); const all = await p.$$eval('#rv-desktop-explorer .ex-actions [data-ex-action]', b => b.map(x => x.textContent.trim()));
    check('following the mapped action shows the next decision (fold, call, a raise), with an empty field', all[0] === 'Fold' && acts.length >= 1 && await p.$eval('#ex-offtree-to', e => e.value) === '' && !(await p.$('#rv-desktop-explorer .ex-offtree p')), all);
    const r = await map(Math.round((acts[0].to - 0.5) * 100) / 100, 'blend');
    check('facing a bet, a raise the tree does not have is mapped onto the tree\'s raise', r.buttons.length >= 1 && /^(Raise|All-in)/.test(r.buttons[0]), r);
  } catch (e) { check('the test ran to its end', false, String(e).slice(0, 400)); }
  check('no script error and no console error', errors.length === 0, errors.slice(0, 5));
  await browser.close(); proc.kill('SIGKILL');
  const passed = checks.filter(c => c.passed).length, failed = checks.length - passed;
  fs.writeFileSync(outFile, JSON.stringify({ what: 'EightMax 5.18 the explorer field for a size outside the tree, Chromium against the desktop host', build: info.build, passed, failed, checks }, null, 1) + '\n'); console.log(passed + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
