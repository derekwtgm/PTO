// EightMax 5.20: the cash charts of model cash-5.20-v1 in the Preflop tab, in a browser (Chromium through Playwright).
//   node tools/pf_ui520.js <EightMax-Offline.html> <out.json> [screenshot-dir]
'use strict';
const fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const [pageFile, outFile, shotDir] = process.argv.slice(2);
if (!pageFile || !outFile) { console.error('usage: node pf_ui520.js <page> <out.json> [screenshot-dir]'); process.exit(2); }
const checks = [], errors = [];
const check = (name, ok, detail) => { checks.push({ name, passed: !!ok, ...(detail !== undefined ? { detail } : {}) }); console.log((ok ? 'ok      ' : 'FAILED  ') + name + (ok || detail === undefined ? '' : '  ' + JSON.stringify(detail).slice(0, 600))); };
(async () => {
  const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 900, height: 1500 } }), p = await ctx.newPage();
  p.setDefaultTimeout(+process.env.EM_UI_TIMEOUT || 180000);   // 5.20: a chart is built on the page's thread; a busy machine needs more than 30 s
  p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(pathToFileURL(path.resolve(pageFile)).href); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('#v-preflop .grid13');
  const lib = await p.evaluate(() => (globalThis.EM && EM.DEEP_LIB520 ? { model: EM.DEEP_LIB520.model, seats: EM.DEEP_LIB520.seats, depths: EM.DEEP_LIB520.depths, rake: EM.DEEP_LIB520.rake, provisional: !!EM.DEEP_LIB520.provisional } : null));
  check('the page carries the 5.20 cash library (model cash-5.20-v1, 8 and 6 seats)', lib && lib.model === 'cash-5.20-v1' && lib.seats.includes(8) && lib.seats.includes(6) && lib.depths.length >= 1 && (await p.evaluate(() => EM.DEEP_MODEL20)) === 'cash-5.20-v1', lib);
  check('the Preflop tab has four sources; the fourth is "Cash 100–250bb"', JSON.stringify(await p.$$eval('#v-preflop [data-pf-src]', b => b.map(x => x.textContent.trim()))) === JSON.stringify(['Push/fold', '15–100bb', 'Cash 100–250bb', 'Custom / ICM']));
  await p.click('[data-pf-src="cash"]'); await p.waitForSelector('#cp-note');
  // 5.28: the library of cash-5.20-v1 is chosen when the page offers two (the checks below are those of 5.20)
  if (await p.$('[data-cp-lib="520"]')) { await p.click('[data-cp-lib="520"]'); await p.waitForSelector('#cp-note'); }
  const S = lib.depths.includes(100) ? 100 : lib.depths[0];
  check('the cash source offers the library depths and Custom…, the 100 bb chart first', JSON.stringify(await p.$$eval('[data-cp-stack]', b => b.map(x => +x.getAttribute('data-cp-stack')))) === JSON.stringify(lib.depths) && (await p.$eval(`[data-cp-stack="${S}"]`, b => b.getAttribute('aria-pressed'))) === 'true' && !!(await p.$('[data-cp-custom]')));
  const note = await p.$eval('#cp-note', e => e.textContent), pctR = +(lib.rake.rate * 100).toFixed(2) + '%';
  check('the note of design section 5, with the rake of the library', note.includes('Cash model cash-5.20-v1: no ante, rake ' + pctR + (lib.rake.cap != null ? ' capped at ' + lib.rake.cap + ' bb' : ' with no cap') + ', no flop no drop.') &&
    note.includes('Postflop play is the estimate of 5.18, fitted at 25 and 60 bb with a 0.1 bb ante; every cash depth (100–250 bb, no ante) lies beyond it.') &&
    note.includes('Rake after the flop uses a growth factor measured on button-versus-big-blind pots at 100 and 200 bb (150 interpolated, 250 extrapolated); it is applied unchanged to re-raised, limped, multiway and straddled pots and to 8 seats (untested).') &&
    note.includes('Non-all-in 5-bets exist only where they fit under 45% of the stack. Approximate; not a solve of the whole game.') && (!lib.provisional || note.includes('Provisional library')), note);
  check('the chart label names the cash rules', /100bb · 8-handed · no ante · rake .* · open 2\.5, SB 3 · 3-bet 3× in position, 4× from the blinds · 4-bet 2\.3× · 5-bet 2\.2×/.test(await p.$eval('#cp-label', e => e.textContent)), await p.$eval('#cp-label', e => e.textContent));
  check('the cash chart does not offer "Re-solve with postflop play" (the linked study has no rake)', !(await p.$('[data-dp-linked]')));
  const read = async () => { const out = {}; const seats = await p.$$eval('[data-dp-first]', b => b.map(x => +x.getAttribute('data-dp-first'))); for (const s of seats) { await p.click(`[data-dp-first="${s}"]`); await p.waitForSelector(`[data-dp-first="${s}"][aria-pressed="true"]`); out[s] = await p.$$eval('[data-dp-act]', b => b.map(x => x.textContent.replace(/\s+/g, ' ').trim())); } await p.click('[data-dp-go="0"]'); return out; };
  const want = (n, S) => p.evaluate(([n, S]) => { const L = EM.DEEP_LIB520, un = (s) => { let o = ''; for (let i = 0; i < s.length; i++) { if (s[i] === '.') { o += s[i + 1].repeat(L.alph.indexOf(s[i + 2]) + 4); i += 2; } else o += s[i]; } return o; };
    const m = EM.DeepTree({ ...L.base, n, stack: S }); m.load(un(L.charts[n][S].data)); m.evaluate();
    const pct = {}; for (let s = 0; s < n - 1; s++) pct[s] = m.view(m.firstIn(s)).actions.map(a => a.pct);
    return { pct, ex: m.exploitability(), meta: L.charts[n][S].meta }; }, [n, S]);
  const shows = (acts, pcts) => acts && acts.length === pcts.length && pcts.every((v, i) => acts[i].includes((Math.round(v * 10) / 10).toFixed(1)) || acts[i].includes(String(Math.round(v))) || acts[i].includes(v.toFixed(1)));
  const w8 = await want(8, S), a8 = await read();
  check('8 seats: the cash chart shows the first-in frequencies of the library for every position', Object.keys(w8.pct).length === 7 && Object.keys(w8.pct).every(s => shows(a8[s], w8.pct[s])), { page: a8[0], library: w8.pct[0] });
  // (to 1e-12 bb: the browser's Math.exp and Math.log may differ from node's in the last bit)
  check('8 seats: the chart in the page has the exploitability the library records', Math.abs(w8.ex - w8.meta.ex) <= 1e-12 && w8.ex <= 0.002, { computed: w8.ex, recorded: w8.meta.ex });
  // the button opens, the small blind folds, the big blind calls: a raked heads-up flop that goes to the postflop solver with its rake
  const act = async (re) => { const labels = await p.$$eval('[data-dp-act] .t', b => b.map(x => x.textContent.trim())); const i = labels.findIndex(x => re.test(x)); if (i < 0) throw new Error('no action ' + re + ' among ' + labels.join(' | ')); await p.click(`[data-dp-act="${i}"]`); };
  let flop = false, rakeNote = '';
  try { await p.click('[data-dp-first="5"]'); await act(/^Raise 2\.5$/); await act(/^Fold$/); await act(/^Call 1\.5$/); rakeNote = await p.$eval('#cp-rake', e => e.textContent); flop = !!(await p.$('[data-dp-flop]')); } catch (e) { errors.push(String(e)); }
  check('BTN raises, SB folds, BB calls: the flop says how much rake the chart takes there', flop && /The chart takes [0-9.]+ bb of rake from this pot/.test(rakeNote), rakeNote);
  if (shotDir) { fs.mkdirSync(shotDir, { recursive: true }); await p.screenshot({ path: path.join(shotDir, 'preflop-cash-520.png'), fullPage: true }); }
  if (flop) {
    await p.click('[data-dp-flop]'); await p.waitForSelector('#po-preset');
    const opt = await p.$eval('#po-preset', e => e.options[e.selectedIndex].textContent);
    check('"Solve a flop from here" takes BB and BTN to the postflop solver and says the flop solve rakes the actual pot', /^From preflop: .*BTN raise 2\.5, SB fold, BB call 1\.5 \(cash 100bb\) · rake 5% capped at 3 bb of the actual pot \(no growth factor\)/.test(opt) && /BB/.test(await p.$eval('#v-postflop', e => e.textContent)), opt);
    await p.click('[data-tab="preflop"]'); await p.waitForSelector('#cp-note');
  }
  // six seats by the table switch
  if (await p.$('[data-table="6"]')) {
    await p.click('[data-table="6"]'); await p.waitForSelector('#cp-note');
    const w6 = await want(6, S), a6 = await read();
    check('6 seats: the table switch shows the six-seat cash chart (five first-in seats, its frequencies)', JSON.stringify(await p.$$eval('[data-dp-first]', b => b.map(x => x.textContent))) === JSON.stringify(['UTG', 'HJ', 'CO', 'BTN', 'SB'])   /* 5.22: UTG (5.20, 5.21: MP) */ && /6-handed/.test(await p.$eval('#cp-label', e => e.textContent)) && Object.keys(w6.pct).every(s => shows(a6[s], w6.pct[s])) && Math.abs(w6.ex - w6.meta.ex) <= 1e-12, { page: a6[0], library: w6.pct[0] });
    await p.click('[data-table="8"]'); await p.waitForSelector('#cp-note');
  }
  // the custom cash form: a refusal, then a small straddled spot
  await p.click('[data-cp-custom]'); await p.waitForSelector('#cpc-n');
  await p.selectOption('#cpc-n', '3'); await p.waitForSelector('#cpc-straddle');
  await p.check('#cpc-straddle'); await p.waitForFunction(() => /raise-to amounts above 2 bb/.test(document.querySelector('#cp-custom').textContent));
  await p.fill('#cpc-stack', '20'); await p.fill('#cpc-rate', '5'); await p.fill('#cpc-cap', '3'); await p.fill('#cpc-open', '2');
  const form = await p.$eval('#cp-custom', e => e.textContent);
  check('the custom form says the growth factor custom charts use: 1 (provisional) while the library is provisional', lib.provisional ? form.includes('Provisional library: custom charts use growth factor 1 (provisional), not measured yet.') : !form.includes('Provisional'), form.slice(-600));
  await p.click('[data-cp-solve]'); await p.waitForSelector('#cp-err');
  check('the custom cash form refuses an open of 2 bb with a straddle, with the model\'s message', (await p.$eval('#cp-err', e => e.textContent)) === 'With a straddle the opening size must be above 2 bb');
  await p.fill('#cpc-open', ''); await p.fill('#cpc-sb', '');
  const before = errors.length; await p.click('[data-cp-solve]');
  let solved = true;
  try { await p.waitForFunction(() => !document.querySelector('#cpc-n') && document.querySelector('#dp-node') && document.querySelector('[data-cp-custom]').getAttribute('aria-pressed') === 'true', null, { timeout: 900000 }); } catch (e) { solved = false; }
  const label = solved ? await p.$eval('#cp-label', e => e.textContent) : '', cnote = solved ? await p.$eval('#cp-note', e => e.textContent) : '';
  check('the custom cash form solves a small spot (3 players, 20 bb, rake 5% capped at 3 bb, straddle) and shows it', solved && /^20bb · 3-handed · no ante · rake 5% capped at 3 bb · growth [0-9.]+ · BTN straddles 2 bb · open 5, SB 6/.test(label) && /BTN straddles 2 bb: nobody limps, SB acts first and the straddler last/.test(cnote) && errors.length === before, { label, cnote: cnote.slice(0, 300), errors: errors.slice(before) });
  check('the custom chart\'s note gives its growth factor: 1 (provisional) while the library is provisional, otherwise the measured one', solved && (lib.provisional ? cnote.includes('Rake after the flop uses growth factor 1 (provisional: the library\'s growth factor is not measured yet); it is applied unchanged to re-raised, limped, multiway and straddled pots and to 8 seats (untested).') && !cnote.includes('measured on button-versus-big-blind') && !cnote.includes('Provisional library')
    : cnote.includes('Rake after the flop uses a growth factor measured on button-versus-big-blind pots at 100 and 200 bb')), cnote.slice(0, 600));
  check('a straddled chart has first-in spots for seats 1..n-1 only', JSON.stringify(await p.$$eval('[data-dp-first]', b => b.map(x => x.textContent))) === JSON.stringify(['SB', 'BB']));
  const sbActs = solved ? (await p.click('[data-dp-first="1"]'), await p.$$eval('[data-dp-act] .t', b => b.map(x => x.textContent.trim()))) : [];
  check('nobody limps a straddled pot: the small blind folds, raises to 6 or goes all in', sbActs.length >= 2 && sbActs[0] === 'Fold' && sbActs.includes('Raise 6') && !sbActs.some(x => /^(Limp|Call)/.test(x)), sbActs);
  // the 15-100bb custom solve still works after all this (5.19 threw after it)
  await p.click('[data-pf-src="deep"]'); await p.waitForSelector('[data-dp-custom]'); if (!(await p.$('#dpc-n'))) await p.click('[data-dp-custom]'); await p.waitForSelector('#dpc-n');
  await p.selectOption('#dpc-n', '3'); await p.waitForSelector('#dpc-stack'); await p.fill('#dpc-stack', '15');
  const b2 = errors.length; await p.click('[data-dp-solve]');
  let shown = true; try { await p.waitForFunction(() => { const b = document.querySelector('[data-dp-custom]'); return b && b.getAttribute('aria-pressed') === 'true' && document.querySelector('#dp-node') && !document.querySelector('#dpc-n'); }, null, { timeout: 900000 }); } catch (e) { shown = false; }
  check('a custom 15–100bb solve is shown as a chart without a page error (5.19 threw)', shown && errors.length === b2 && /15bb · 3-handed/.test(await p.$eval('#v-preflop', e => e.textContent)), errors.slice(b2, b2 + 3));
  check('no page error', errors.length === 0, errors.slice(0, 3));
  await browser.close();
  const passed = checks.filter(c => c.passed).length; fs.writeFileSync(outFile, JSON.stringify({ tool: 'pf_ui520', page: path.basename(pageFile), checks, passed, failed: checks.length - passed }, null, 1));
  console.log(passed + ' passed, ' + (checks.length - passed) + ' failed'); process.exit(passed === checks.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
