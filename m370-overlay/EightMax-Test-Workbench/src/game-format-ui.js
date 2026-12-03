/* EightMax Test Workbench 0.37.0 Milestone 1: the "Game format" panel of the dashboard.
 * Choose one of the four registered formats, change the dealer seat and empty seats, and see the derived positions, blinds, action order
 * and starting pot, the status of each format (configuration supported / simulator implemented / engine verified / engine connection)
 * and the engine compatibility check. Saving stores the configuration in this browser (localStorage 'eightmax-game-format-v1') and as a
 * file. NOTHING here changes the simulator, the simulator controls, saved input settings or any engine: the bundled simulator keeps
 * playing the eight-max tournament (the operational baseline). */
(function () {
  'use strict';
  const GF = window.WorkbenchGameFormat, PM = window.WorkbenchPositions, SM = window.WorkbenchSeats, EA = window.WorkbenchEngineAdapters;
  const $ = (id) => document.getElementById(id);
  if (!GF || !PM || !SM || !EA || !$('gf-panel')) return;
  const STORE = 'eightmax-game-format-v1';
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  let cfg = null;
  const say = (t, kind) => { const n = $('gf-status'); n.textContent = t; n.dataset.kind = kind || ''; };
  const yesNo = (b, yes, no) => (b ? yes : no);

  function loadInitial() {
    try { const t = localStorage.getItem(STORE); if (t) { const r = GF.load(t); if (r.ok) return { cfg: r.config, note: 'Loaded the saved game format.' }; return { cfg: GF.migrateLegacySettings({}).config, note: 'The saved game format was refused (' + r.errors[0].message + '); showing the eight-max tournament baseline.' }; } } catch (e) { /* storage unavailable */ }
    return { cfg: GF.migrateLegacySettings({}).config, note: 'No saved game format: showing the eight-max tournament baseline (what the simulator plays).' };
  }

  function render() {
    const v = GF.validate(cfg), st = GF.statusOf(cfg.formatId);
    $('gf-format').value = cfg.formatId;
    const dealer = $('gf-dealer'); dealer.textContent = ''; for (let i = 0; i < cfg.maxSeats; i++) { const o = el('option', 'Seat ' + (i + 1)); o.value = String(i); dealer.appendChild(o); } dealer.value = String(cfg.dealerSeat);
    // status badges: five separate statements
    const b = $('gf-badges'); b.textContent = '';
    const badge = (text, ok) => { const s = el('span', text, 'gf-badge ' + (ok ? 'gf-yes' : 'gf-no')); b.appendChild(s); };
    badge(yesNo(st.configurationSupported, 'Configuration supported', 'Configuration not supported'), st.configurationSupported);
    badge(yesNo(st.simulatorImplemented, 'Simulator functionality implemented', 'Simulator: feature not yet implemented'), st.simulatorImplemented);
    badge(yesNo(st.engineCompatibilityVerified, 'Engine compatibility verified', 'Engine compatibility not verified'), st.engineCompatibilityVerified);
    badge('Engine connection disabled', false);
    $('gf-note').textContent = st.note;
    const body = $('gf-seats'); body.textContent = '';
    let asg = null; if (v.ok) { try { asg = PM.assign(SM.fromFormat(cfg), cfg.dealerSeat); } catch (e) { /* shown below */ } }
    cfg.seats.forEach((s, i) => {
      const tr = el('tr'); tr.appendChild(el('td', 'Seat ' + (i + 1)));
      const td = el('td'), box = el('input'); box.type = 'checkbox'; box.checked = s.occupied; box.dataset.seat = String(i); box.title = 'Occupied'; box.onchange = () => toggleSeat(i, box.checked); td.appendChild(box); tr.appendChild(td);
      tr.appendChild(el('td', s.occupied ? String(s.stack / cfg.denomination.chipsPerBigBlind) + ' BB' : 'empty'));
      tr.appendChild(el('td', asg && asg.positionOf[i] ? asg.positionOf[i] : '-'));
      tr.appendChild(el('td', asg ? (asg.preflopOrder.indexOf(i) >= 0 ? String(asg.preflopOrder.indexOf(i) + 1) : '-') + ' / ' + (asg.postflopOrder.indexOf(i) >= 0 ? String(asg.postflopOrder.indexOf(i) + 1) : '-') : '-'));
      body.appendChild(tr);
    });
    if (v.ok) {
      const d = v.derived;
      $('gf-summary').textContent = GF.FORMATS[cfg.formatId].label + ': ' + cfg.maxSeats + ' seats, ' + d.activePlayerCount + ' players dealt in, ' + d.emptySeats.length + ' empty. Blinds ' + cfg.blinds.small / cfg.blinds.big + ' / 1 BB'
        + (cfg.ante.type === 'per-player' ? ', individual ante ' + cfg.ante.amount / cfg.blinds.big + ' BB' : ', no ante') + '. Starting pot ' + d.startingPotBB + ' BB (computed from the players dealt in).'
        + (asg ? ' Small blind seat ' + (asg.sbSeat + 1) + ', big blind seat ' + (asg.bbSeat + 1) + (asg.headsUp ? ' (heads-up: the button posts the small blind)' : '') + '.' : '');
      say('Configuration valid.', 'ok');
    } else { $('gf-summary').textContent = ''; say('Configuration refused: ' + v.errors.map((e) => e.message).join('; '), 'error'); }
    const out = $('gf-engines'); out.textContent = '';
    for (const p of [EA.PROFILE_LEGACY_51, EA.PROFILE_EIGHTMAX_524]) {
      const c = v.ok ? EA.checkCompatibility(p, cfg) : null;
      const li = el('li', p.engineName + ' ' + p.engineVersion + ' (build ' + p.build + ', ' + (p.role === 'legacy-embedded' ? 'embedded legacy engine, unchanged' : 'described from its source; connection disabled') + '): '
        + (c ? (c.compatible ? 'the engine\'s rules cover this format' : c.reasons.filter((r) => r.code !== 'engine-connection-disabled').map((r) => r.message).join('; ')) + (p.role === 'legacy-embedded' ? '. Its existing 0.36.2 integration is unchanged and is not routed through the new adapter boundary.' : '. Not verified through the Workbench; native decisions disabled.') : 'fix the configuration first.'));
      out.appendChild(li);
    }
  }

  function toggleSeat(i, on) {
    const tour = cfg.classification === 'tournament', stack = tour ? cfg.tournament.startingStack : cfg.cash.maxBuyIn;
    cfg.seats[i] = on ? { seatId: i, occupied: true, stack, sittingOut: false } : { seatId: i, occupied: false, stack: 0, sittingOut: false };
    if (!on && cfg.dealerSeat === i) { const n = cfg.maxSeats; for (let k = 1; k < n; k++) { const j = (i + k) % n; if (cfg.seats[j].occupied) { cfg.dealerSeat = j; break; } } }
    render();
  }

  function init() {
    const sel = $('gf-format'); sel.textContent = '';
    for (const id of GF.FORMAT_IDS) { const o = el('option', GF.FORMATS[id].label + (GF.FEATURE_STATUS[id].simulatorImplemented ? ' (simulator baseline)' : ' (configuration only)')); o.value = id; sel.appendChild(o); }
    const first = loadInitial(); cfg = first.cfg; render(); say(first.note);
    sel.onchange = () => { cfg = GF.defaults(sel.value); render(); };
    $('gf-dealer').onchange = () => { cfg.dealerSeat = Number($('gf-dealer').value); render(); };
    $('gf-save').onclick = () => { try { const t = GF.save(cfg); localStorage.setItem(STORE, t); say('Saved in this browser. The simulator is unchanged: it plays the eight-max tournament.', 'ok'); } catch (e) { say('Not saved: ' + e.message, 'error'); } };
    $('gf-export').onclick = () => { try { const t = GF.save(cfg), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'application/json' })); a.download = 'game-format-' + cfg.formatId + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); } catch (e) { say('Not exported: ' + e.message, 'error'); } };
    $('gf-import').onclick = () => $('gf-file').click();
    $('gf-file').onchange = async () => { const f = $('gf-file').files[0]; if (!f) return; const r = GF.load(await f.text()); if (r.ok) { cfg = r.config; render(); say('Loaded ' + f.name + '.', 'ok'); } else say('Refused ' + f.name + ': ' + r.errors[0].message, 'error'); $('gf-file').value = ''; };
    $('gf-reset').onclick = () => { cfg = GF.defaults(GF.BASELINE_FORMAT); render(); };
  }

  $('gf-nav').onclick = () => { $('gf-panel').hidden = false; if (!cfg) init(); $('gf-panel').scrollIntoView({ block: 'start' }); };
  $('gf-close').onclick = () => { $('gf-panel').hidden = true; };
  window.gameFormatPanel = { get config() { return cfg; }, render: () => render() };
})();
