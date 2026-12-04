/* EightMax Test Workbench 0.37.0 Milestone 5: the "Tournament structure and ICM" panel of the dashboard (offline).
 *
 * - Blind structure: choose a preset (fixed blinds = the existing tournament; standard, turbo, hyper-turbo, deep; by time or by hands),
 *   change the ante type, level duration, breaks and starting stack, see every level (blinds, ante, duration, starting depth in big blinds)
 *   and the validation result; save and load structures as preset files (format eightmax-tournament-preset, version 1).
 * - Payouts: winner-takes-all, two to four places or custom percentages of a SIMULATED prize pool; the prize of every place.
 * - ICM calculator: stacks and prizes -> chip share, chip EV (the stack), chip-proportional money and Malmuth-Harville ICM equity, side by
 *   side and labelled. ANALYSIS ONLY: nothing here is read by the simulator, the scripted policy, the controls or any engine, and nothing
 *   here starts a table. The simulator is set up from the setup dialog or the launcher (START-POKER-SIMULATOR.cmd).
 */
(function () {
  'use strict';
  const TS = window.WorkbenchTournamentStructure, ICM = window.WorkbenchICM, $ = (id) => document.getElementById(id);
  if (!TS || !ICM || !$('ts-panel')) return;
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const say = (id, t, kind) => { const n = $(id); n.textContent = t; n.dataset.kind = kind || ''; };
  let structure = TS.preset(TS.DEFAULT_PRESET), payouts = TS.payoutPreset('top-3', 1000);

  function fromControls() {
    const o = { preset: $('ts-preset').value };
    if ($('ts-ante').value) o.anteType = $('ts-ante').value;
    const d = Number($('ts-duration').value); if (d > 0) { if (TS.preset(o.preset).progression === 'time') o.levelSeconds = d; else if (TS.preset(o.preset).progression === 'hands') o.levelHands = d; }
    const be = Number($('ts-break-every').value); if (be > 0) { o.breakEvery = be; o.breakSeconds = Number($('ts-break-seconds').value) || 300; }
    const st = Number($('ts-stack').value); if (st > 0) o.startingStack = st;
    return TS.structureFromOptions(o);
  }
  function payoutsFromControls() {
    const id = $('ts-payout').value, pool = Number($('ts-pool').value);
    if (id === 'custom') return TS.payoutsFromPercent($('ts-percent').value.split(',').map((x) => x.trim()).filter(Boolean).map(Number), pool);
    return TS.payoutPreset(id, pool);
  }
  function renderStructure() {
    try { structure = fromControls(); } catch (e) { say('ts-status', 'Structure refused: ' + e.message, 'error'); $('ts-levels').textContent = ''; return; }
    const v = TS.validateStructure(structure), body = $('ts-levels'); body.textContent = '';
    const sch = structure.progression === 'time' ? TS.timeSchedule(structure) : null;
    structure.levels.forEach((l, k) => {
      const tr = el('tr'); tr.appendChild(el('td', String(k + 1))); tr.appendChild(el('td', l.small + ' / ' + l.big));
      tr.appendChild(el('td', structure.anteType === 'none' || !l.ante ? '-' : l.ante + (structure.anteType === 'big-blind' ? ' (big blind)' : ' (each)')));
      tr.appendChild(el('td', structure.progression === 'time' ? (k === structure.levels.length - 1 ? 'until the end' : l.seconds / 60 + ' min') : structure.progression === 'hands' ? (k === structure.levels.length - 1 ? 'until the end' : l.hands + ' hands') : 'fixed'));
      const g = sch && sch.find((x) => x.kind === 'level' && x.index === k); tr.appendChild(el('td', g ? Math.round(g.start / 60000) + ' min' : '-'));
      tr.appendChild(el('td', (structure.startingStack / l.big).toFixed(1) + ' BB'));
      const b = TS.breakAfter(structure, k); tr.appendChild(el('td', b ? 'break ' + b.seconds + ' s' : ''));
      body.appendChild(tr);
    });
    say('ts-status', v.ok ? 'Structure valid: ' + structure.levels.length + ' level(s), starting depth ' + v.derived.startingBigBlinds + ' BB, ' + v.derived.breaks + ' break(s). Levels change between hands only.' : 'Structure refused: ' + v.errors[0].message, v.ok ? 'ok' : 'error');
  }
  function renderPayouts() {
    const body = $('ts-prizes'); body.textContent = '';
    try { payouts = payoutsFromControls(); } catch (e) { say('ts-pay-status', 'Payouts refused: ' + e.message, 'error'); return; }
    const amt = TS.prizeAmounts(payouts); amt.forEach((a, k) => { const tr = el('tr'); tr.appendChild(el('td', String(k + 1))); tr.appendChild(el('td', (payouts.places[k] / 100).toFixed(2) + ' %')); tr.appendChild(el('td', String(a))); body.appendChild(tr); });
    say('ts-pay-status', 'Prize pool ' + payouts.prizePool + ' simulated units, ' + amt.length + ' paid place(s); the amounts add up to the pool exactly.', 'ok');
    if (!$('ts-icm-prizes').dataset.edited) $('ts-icm-prizes').value = amt.join(', ');
  }
  function renderIcm() {
    const body = $('ts-icm'); body.textContent = '';
    try {
      const stacks = $('ts-icm-stacks').value.split(',').map((x) => x.trim()).filter(Boolean).map(Number), prizes = $('ts-icm-prizes').value.split(',').map((x) => x.trim()).filter(Boolean).map(Number), bb = Number($('ts-icm-bb').value) || 0;
      const r = ICM.report(stacks, prizes, bb);
      r.rows.forEach((x) => { const tr = el('tr'); [String(x.index + 1), String(x.stack), x.bigBlinds === null ? '-' : x.bigBlinds.toFixed(1), (x.chipShare * 100).toFixed(2) + ' %', String(x.chipEV), x.proportional.toFixed(2), x.icmEquity.toFixed(2), (x.icmShare * 100).toFixed(2) + ' %', (x.icmMinusProportional >= 0 ? '+' : '') + x.icmMinusProportional.toFixed(2)].forEach((c) => tr.appendChild(el('td', c))); body.appendChild(tr); });
      say('ts-icm-status', 'Malmuth-Harville ICM over ' + r.playersWithChips + ' player(s) with chips; money still to be paid ' + r.moneyRemaining + ', equities add up to ' + r.equitySum.toFixed(2) + '. Chip EV is chips; ICM equity is simulated money. Analysis only: never used for a decision.', 'ok');
    } catch (e) { say('ts-icm-status', 'Not computed: ' + e.message, 'error'); }
  }
  function init() {
    const ps = $('ts-preset'); ps.textContent = ''; for (const id of Object.keys(TS.PRESETS)) { const o = el('option', TS.PRESETS[id].name); o.value = id; ps.appendChild(o); }
    const pp = $('ts-payout'); pp.textContent = ''; for (const id of Object.keys(TS.PAYOUT_PRESETS)) { const o = el('option', TS.PAYOUT_PRESETS[id].name); o.value = id; pp.appendChild(o); } const c = el('option', 'Custom percentages'); c.value = 'custom'; pp.appendChild(c); pp.value = 'top-3';
    ps.onchange = () => { $('ts-stack').value = String(TS.preset(ps.value).startingStack); $('ts-duration').value = '0'; $('ts-ante').value = ''; renderStructure(); };
    for (const id of ['ts-ante', 'ts-duration', 'ts-break-every', 'ts-break-seconds', 'ts-stack']) $(id).onchange = renderStructure;
    for (const id of ['ts-payout', 'ts-pool', 'ts-percent']) $(id).onchange = () => { renderPayouts(); renderIcm(); };
    $('ts-icm-prizes').oninput = () => { $('ts-icm-prizes').dataset.edited = '1'; };
    $('ts-icm-run').onclick = renderIcm;
    $('ts-export').onclick = () => { try { const t = TS.savePreset($('ts-name').value || structure.name, structure, payouts), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'application/json' })); a.download = 'tournament-preset.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); say('ts-status', 'Preset exported. Start the simulator with --structure-file to play it.', 'ok'); } catch (e) { say('ts-status', 'Not exported: ' + e.message, 'error'); } };
    $('ts-import').onclick = () => $('ts-file').click();
    $('ts-file').onchange = async () => { const f = $('ts-file').files[0]; if (!f) return; try { const p = TS.loadPreset(await f.text()); structure = p.structure; say('ts-status', 'Loaded preset "' + p.name + '" (' + structure.levels.length + ' levels; shown values are the file\'s).', 'ok'); if (p.payouts) { payouts = p.payouts; } } catch (e) { say('ts-status', 'Refused ' + f.name + ' (' + (e.code || 'error') + '): ' + e.message, 'error'); } $('ts-file').value = ''; };
    ps.value = TS.DEFAULT_PRESET; $('ts-stack').value = String(structure.startingStack); renderStructure(); renderPayouts(); renderIcm();
  }
  let ready = false;
  $('ts-nav').onclick = () => { $('ts-panel').hidden = false; if (!ready) { ready = true; init(); } $('ts-panel').scrollIntoView({ block: 'start' }); };
  $('ts-close').onclick = () => { $('ts-panel').hidden = true; };
  window.tournamentPanel = { get structure() { return structure; }, get payouts() { return payouts; }, icm: () => renderIcm() };
})();
