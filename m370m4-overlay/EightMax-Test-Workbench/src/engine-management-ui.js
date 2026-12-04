/* EightMax Test Workbench 0.37.0 Milestone 4: the "Engine management" section of the dashboard.
 *
 *   - choose a local engine folder (read in the browser: nothing is uploaded, started or changed) and inspect it: version, build, layout,
 *     programs and their hashes, integrity against SHA256SUMS.txt, formats, seat counts, stack depths, strategy types, missing and
 *     out-of-scope capabilities, warnings, known issues, backward compatibility;
 *   - register several installations, remove them, select one for OFFLINE STUDY INSPECTION;
 *   - import an engine profile for a newer version (no rebuild of the Workbench), remove imported profiles;
 *   - check a game format against the selected engine (engine support kept apart from what the Workbench represents);
 *   - open strategy files (or the databases found in the inspected folder): inspection, availability, structural validation, reports.
 * Registration and selection never enable decision execution, start an engine or connect anything to gameplay, capture or input.
 * All text from files is shown with textContent.
 */
(function () {
  'use strict';
  const EC = window.WorkbenchEngineCompat, EI = window.WorkbenchEngineInspector, ER = window.WorkbenchEngineRegistry, SI = window.WorkbenchStrategyImport, SV = window.WorkbenchStrategyValidate, GF = window.WorkbenchGameFormat;
  const $ = (id) => document.getElementById(id);
  if (!EC || !EI || !ER || !SI || !SV || !GF || !$('em-panel')) return;
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined && text !== null) n.textContent = String(text); if (cls) n.className = cls; return n; };
  const say = (t, kind) => { const n = $('em-status'); n.textContent = t; n.dataset.kind = kind || ''; };
  let storage = null; try { storage = window.localStorage; storage.getItem('x'); } catch (e) { storage = null; }
  const registry = new ER.EngineRegistry(storage);
  let catalog = null, lastInspection = null, lastFolderFiles = null, strategyResults = [];

  // ---- SHA-256: crypto.subtle where available, otherwise a small pure-JavaScript implementation ----
  const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
  function sha256js(bytes) {
    const l = bytes.length, n = ((l + 9 + 63) >> 6) << 6, m = new Uint8Array(n); m.set(bytes); m[l] = 0x80; const dv = new DataView(m.buffer); dv.setUint32(n - 4, l * 8 >>> 0); dv.setUint32(n - 8, Math.floor(l / 0x20000000));
    const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]), W = new Uint32Array(64);
    const r = (x, k) => (x >>> k) | (x << (32 - k));
    for (let o = 0; o < n; o += 64) {
      for (let i = 0; i < 16; i++) W[i] = dv.getUint32(o + i * 4); for (let i = 16; i < 64; i++) { const a = W[i - 15], b = W[i - 2]; W[i] = (W[i - 16] + (r(a, 7) ^ r(a, 18) ^ (a >>> 3)) + W[i - 7] + (r(b, 17) ^ r(b, 19) ^ (b >>> 10))) >>> 0; }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) { const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) >>> 0, t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0; h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0; }
      H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
    }
    return Array.from(H, (x) => x.toString(16).padStart(8, '0')).join('');
  }
  async function sha256(bytes) {
    try { if (window.crypto && crypto.subtle) { const d = await crypto.subtle.digest('SHA-256', bytes); return Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, '0')).join(''); } } catch (e) { /* fall back */ }
    return sha256js(bytes);
  }

  function buildCatalog() {
    const c = new EC.ProfileCatalog(), notes = [];
    for (const d of window.EIGHTMAX_ENGINE_PROFILES || []) { try { c.add(d, 'embedded'); } catch (e) { notes.push('Embedded profile refused: ' + e.message); } }
    for (const d of registry.importedProfiles()) { try { c.add(d, 'imported'); } catch (e) { notes.push('Imported profile ' + (d && d.profileId) + ' refused: ' + e.message); } }
    return { c, notes };
  }
  const selectedProfile = () => { const s = registry.selected(); return s ? catalog.get(s.profileId) : null; };

  function kv(parent, rows) { const t = el('table'); for (const [k, v] of rows) { const tr = el('tr'); tr.appendChild(el('th', k)); tr.appendChild(el('td', v)); t.appendChild(tr); } parent.appendChild(t); return t; }
  function list(parent, items, empty) { const ul = el('ul'); if (!items.length) ul.appendChild(el('li', empty || '(none)')); for (const i of items) ul.appendChild(el('li', i)); parent.appendChild(ul); return ul; }
  const statusText = (s) => ({ supported: 'supported', 'supported-out-of-scope': 'present, out of scope of the engine release', partial: 'partial', 'not-supported': 'not supported', unknown: 'not stated (unavailable)' }[s] || s);

  function renderProfile(parent, summary) {
    parent.appendChild(el('h4', 'Capabilities of ' + summary.family + ' ' + summary.version + ' (from its engine profile)'));
    kv(parent, [['Game formats', summary.formats.map((f) => f.format + ': ' + statusText(f.status)).join('; ')], ['Seat counts', summary.seatCounts.join(', ') || 'none'],
      ['Stack depths', statusText(summary.stackDepth.status) + (summary.stackDepth.note ? ' - ' + summary.stackDepth.note : '')], ['Strategy types', summary.strategyTypes.map((t) => t.type + ': ' + statusText(t.status)).join('; ')],
      ['Strategy files', summary.strategyFormats.map((f) => f.formatId + (f.workbenchReader ? '' : ' (no Workbench reader)')).join(', ')], ['Decision execution', 'disabled (offline inspection only)']]);
    const det = el('details'); det.appendChild(el('summary', 'Every capability, engine support beside what the Workbench represents'));
    const t = el('table'), head = el('tr'); for (const h of ['Capability', 'Engine', 'Evidence', 'Workbench represents / plays / inspects']) head.appendChild(el('th', h)); t.appendChild(head);
    for (const [g, items] of Object.entries(summary.groups)) { const gr = el('tr'); const th = el('th', g); th.colSpan = 4; gr.appendChild(th); t.appendChild(gr);
      for (const i of items) { const tr = el('tr'); tr.appendChild(el('td', i.label)); tr.appendChild(el('td', statusText(i.status) + (i.note ? ' (' + i.note + ')' : ''))); tr.appendChild(el('td', i.evidence)); tr.appendChild(el('td', i.workbench ? [i.workbench.represents, i.workbench.plays, i.workbench.inspects].map((x) => (x ? 'yes' : 'no')).join(' / ') : 'not in vocabulary')); t.appendChild(tr); } }
    det.appendChild(t); parent.appendChild(det);
    parent.appendChild(el('h4', 'Missing capabilities')); list(parent, summary.missing.map((id) => (EC.CAPABILITIES[id] ? EC.CAPABILITIES[id].label : id)));
    parent.appendChild(el('h4', 'Present in the engine but out of scope of its release')); list(parent, summary.outOfScope.map((id) => (EC.CAPABILITIES[id] ? EC.CAPABILITIES[id].label : id)));
    parent.appendChild(el('h4', 'Known issues')); list(parent, summary.knownIssues);
    parent.appendChild(el('h4', 'Backward compatibility')); list(parent, summary.backward.verified.map((b) => 'Verified by the Workbench with ' + b.with + ': ' + b.what + ' - ' + b.evidence).concat(summary.backward.claimed.map((b) => 'Claimed by the engine with ' + b.with + ': ' + b.what + ' (not verified by the Workbench)')));
  }

  function renderInspection() {
    const box = $('em-inspection'); box.textContent = '';
    const r = lastInspection; if (!r) { box.appendChild(el('p', 'No folder inspected yet.', 'muted')); return; }
    box.appendChild(el('p', (r.verdict === 'verified' ? 'VERIFIED: ' : r.verdict === 'verified-with-problems' ? 'VERIFIED WITH PROBLEMS: ' : 'REJECTED: ') + r.summary, r.verdict === 'rejected' ? 'em-bad' : 'em-good'));
    kv(box, [['Folder', (r.folderName || '(unnamed)') + ' - ' + r.fileCount + ' files, ' + (r.totalBytes / 1048576).toFixed(1) + ' MiB'], ['Layout', r.layout], ['Version', r.identity.version || 'unknown'], ['Build', r.identity.build || 'unknown'], ['Profile', r.identity.profileId || 'none'],
      ['Integrity', r.integrity ? r.integrity.ok + ' of ' + r.integrity.checked + ' checked files match SHA256SUMS.txt (' + r.integrity.listed + ' listed' + (r.integrity.deep ? ', deep check' : ', programs and identity files') + ')' : 'no SHA256SUMS.txt'],
      ['Strategy databases found', String(r.strategyDatabases.length)], ['Programs executed', 'none (static inspection)']]);
    if (r.programs.length) { const t = el('table'), h = el('tr'); for (const x of ['Program', 'Bytes', 'SHA-256', 'Build string']) h.appendChild(el('th', x)); t.appendChild(h); for (const p of r.programs) { const tr = el('tr'); for (const x of [p.name, p.bytes, p.sha256, p.buildStrings.join(', ') || 'none']) tr.appendChild(el('td', x)); t.appendChild(tr); } box.appendChild(t); }
    box.appendChild(el('h4', 'Identity checks')); list(box, r.identity.checks.map((c) => (c.ok ? 'ok: ' : 'FAILED: ') + c.check + (c.detail ? ' - ' + c.detail : '')));
    box.appendChild(el('h4', 'Problems')); list(box, r.problems.map((p) => p.code + ': ' + p.message));
    box.appendChild(el('h4', 'Warnings')); list(box, r.warnings.concat(r.identity.warnings || []).map((p) => p.code + ': ' + p.message));
    if (r.profile) renderProfile(box, r.profile);
    $('em-register').disabled = r.verdict === 'rejected';
    $('em-folder-strategies').disabled = !r.strategyDatabases.length;
  }

  function renderRegistry() {
    const box = $('em-registered'); box.textContent = '';
    const items = registry.list();
    if (!items.length) box.appendChild(el('p', 'No engine registered. The Workbench works without one; the embedded EightMax 5.1 engine keeps its existing integration.', 'muted'));
    for (const i of items) {
      const row = el('div', null, 'action-row');
      row.appendChild(el('span', (i.selected ? '● ' : '○ ') + i.label + ' - ' + i.profileId + ', build ' + i.build + ', ' + i.verdict + (i.problems.length ? ', ' + i.problems.length + ' problem(s)' : '') + ' - registered ' + i.registeredAt));
      const sel = el('button', i.selected ? 'Selected for study inspection' : 'Select for study inspection', 'small quiet'); sel.disabled = i.selected; sel.onclick = () => { const r = registry.selectForStudy(i.id); say('Selected ' + i.label + ' for offline study inspection. Decision execution remains disabled (' + r.executionEnabled + ').', 'ok'); renderAll(); };
      const rm = el('button', 'Remove', 'small quiet'); rm.onclick = () => { registry.remove(i.id); say('Removed ' + i.label + ' from the register (the folder itself is untouched).', 'ok'); renderAll(); };
      row.appendChild(sel); row.appendChild(rm); box.appendChild(row);
    }
    if (items.some((i) => i.selected)) { const n = el('button', 'Clear selection', 'small quiet'); n.onclick = () => { registry.selectForStudy(null); renderAll(); }; box.appendChild(n); }
    const pbox = $('em-profiles'); pbox.textContent = '';
    for (const p of catalog.list()) { const row = el('div', null, 'action-row'); row.appendChild(el('span', p.family + ' ' + p.version + ' - ' + p.profileId + ' (' + p.origin + ', adapter ' + p.adapterKind + (EC.defaultFactory().has(p.adapterKind) ? '' : ': NOT AVAILABLE in this Workbench') + ')'));
      if (p.origin === 'imported') { const rm = el('button', 'Remove profile', 'small quiet'); rm.onclick = () => { const r = registry.removeImportedProfile(p.profileId); catalog = buildCatalog().c; say('Removed profile ' + p.profileId + (r.installationsRemoved ? ' and ' + r.installationsRemoved + ' installation(s) using it' : ''), 'ok'); renderAll(); }; row.appendChild(rm); }
      pbox.appendChild(row); }
    const s = selectedProfile(); $('em-selected').textContent = s ? 'Selected for offline study inspection: ' + s.engine.family + ' ' + s.engine.version + ' (' + s.profileId + '). Decision execution: disabled.' : 'No engine selected: strategy files are checked against the engine they name, where they name one.';
  }

  function renderCompat() {
    const box = $('em-compat'); box.textContent = '';
    const p = selectedProfile() || (lastInspection && lastInspection.identity.profileId ? catalog.get(lastInspection.identity.profileId) : null);
    if (!p) { box.appendChild(el('p', 'Select or inspect an engine to check a game format against it.', 'muted')); return; }
    let cfg = window.gameFormatPanel && window.gameFormatPanel.config; const fmt = $('em-compat-format').value;
    if (!cfg || cfg.formatId !== fmt) cfg = GF.defaults(fmt);
    let a; try { a = EC.assess(p, cfg); } catch (e) { box.appendChild(el('p', 'Configuration refused: ' + e.message, 'em-bad')); return; }
    box.appendChild(el('p', p.engine.family + ' ' + p.engine.version + ' and ' + GF.FORMATS[fmt].label + ': ' + (a.inScope ? 'covered by the engine\'s rules and in scope' : a.compatible ? 'covered by the engine\'s rules, but partly out of scope of its release' : 'NOT covered') + '. Verified through the Workbench: no. Connection: disabled.', a.compatible ? 'em-good' : 'em-bad'));
    const t = el('table'), h = el('tr'); for (const x of ['Needed', 'Engine', 'Workbench represents / plays']) h.appendChild(el('th', x)); t.appendChild(h);
    for (const i of a.items) { const tr = el('tr'); tr.appendChild(el('td', i.label)); tr.appendChild(el('td', statusText(i.engine.status))); tr.appendChild(el('td', (i.workbench.represents ? 'yes' : 'no') + ' / ' + (i.workbench.plays ? 'yes' : 'no'))); t.appendChild(tr); }
    box.appendChild(t); list(box, a.reasons.map((r) => r.message));
  }

  function renderStrategies() {
    const box = $('em-strategies'); box.textContent = '';
    if (!strategyResults.length) { box.appendChild(el('p', 'No strategy files opened. Originals are read only and never changed.', 'muted')); return; }
    const sum = el('table'), h = el('tr'); for (const x of ['File', 'Format', 'Engine', 'Structural verdict', 'Pass / fail / warn / n.c.']) h.appendChild(el('th', x)); sum.appendChild(h);
    for (const { ins, rep } of strategyResults) { const tr = el('tr'); for (const x of [ins.original.name, ins.formatId || 'not recognised', ins.engine.version || ins.engine.build ? (ins.engine.version || '?') + ' / ' + (ins.engine.build || '?') : 'not recorded', rep.verdict, rep.counts.pass + ' / ' + rep.counts.fail + ' / ' + rep.counts.warn + ' / ' + rep.counts['not-checkable']]) tr.appendChild(el('td', x)); sum.appendChild(tr); }
    box.appendChild(sum);
    for (const { ins, rep } of strategyResults) {
      const det = el('details'); det.appendChild(el('summary', ins.original.name + ' - ' + rep.verdict));
      det.appendChild(el('p', 'SHA-256 ' + ins.original.sha256 + ', ' + ins.original.bytes + ' bytes (original preserved, not modified).', 'muted'));
      const at = el('table'), ah = el('tr'); for (const x of ['Information', 'Status', 'Detail']) ah.appendChild(el('th', x)); at.appendChild(ah);
      for (const [k, v] of Object.entries(ins.availability)) { const tr = el('tr'); for (const x of [k, v.status, v.detail]) tr.appendChild(el('td', x)); at.appendChild(tr); }
      det.appendChild(at);
      if (ins.records.length) { const pr = el('pre', null, 'vision-results'); pr.textContent = ins.records.slice(0, 40).map((r) => [r.variant ? r.variant + ' @' + r.budgetDeals : 'state ' + r.node.stateId, r.node.street, 'seat ' + r.node.actor, r.hand.cards ? r.hand.cards.map(SI.cardName).join('') : (r.hand.text || 'hand #' + r.hand.index), r.node.board && r.node.board.length ? 'board ' + r.node.board.map(SI.cardName).join('') : '', r.frequencies ? r.frequencies.map((f, i) => (r.labels ? r.labels[i] : r.actions[i].label) + ' ' + (f === null ? 'missing' : (100 * f).toFixed(1) + '%')).join(', ') : 'no strategy (zero weight: shown as missing)'].filter(Boolean).join('  ')).join('\n') + (ins.records.length > 40 ? '\n... ' + (ins.records.length - 40) + ' more records' : ''); det.appendChild(el('h4', 'Strategy records (first 40)')); det.appendChild(pr); }
      const pre = el('pre', null, 'vision-results'); pre.textContent = SV.toText(rep); det.appendChild(el('h4', 'Validation report')); det.appendChild(pre);
      const b1 = el('button', 'Download report (text)', 'small quiet'); b1.onclick = () => download(ins.original.name + '.validation.txt', SV.toText(rep), 'text/plain');
      const b2 = el('button', 'Download report (JSON)', 'small quiet'); b2.onclick = () => download(ins.original.name + '.validation.json', JSON.stringify(rep, null, 1), 'application/json');
      det.appendChild(b1); det.appendChild(b2); box.appendChild(det);
    }
  }
  function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
  function renderAll() { renderRegistry(); renderInspection(); renderCompat(); renderStrategies(); }

  const fileEntry = (f) => ({ path: f.webkitRelativePath || f.name, size: f.size, read: async () => new Uint8Array(await f.arrayBuffer()) });
  async function inspectFolder(files) {
    say('Inspecting ' + files.length + ' files (static: nothing is executed)...');
    try { lastFolderFiles = files; lastInspection = await EI.inspectFolder(files.map(fileEntry), { sha256, catalog, deep: $('em-deep').checked }); say('Inspection finished: ' + lastInspection.verdict + '.', lastInspection.verdict === 'rejected' ? 'error' : 'ok'); }
    catch (e) { lastInspection = null; say('Inspection failed: ' + e.message, 'error'); }
    renderAll();
  }
  async function openStrategies(files) {
    say('Reading ' + files.length + ' strategy file(s)...');
    try {
      const items = []; for (const f of files) items.push({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
      const ins = await SI.inspectBatch(items, { sha256 }), prof = selectedProfile();
      strategyResults = ins.map((x) => ({ ins: x, rep: SV.validate(x, { catalog, profile: prof, now: new Date().toISOString() }) }));
      say('Inspected ' + ins.length + ' file(s). Structural validation only: not a measure of accuracy, and not a claim that any strategy is GTO.', 'ok');
    } catch (e) { say('Could not read the strategy files: ' + e.message, 'error'); }
    renderStrategies();
  }

  function init() {
    const b = buildCatalog(); catalog = b.c;
    const sel = $('em-compat-format'); sel.textContent = ''; for (const id of GF.FORMAT_IDS) { const o = el('option', GF.FORMATS[id].label); o.value = id; sel.appendChild(o); }
    sel.onchange = renderCompat;
    $('em-pick').onclick = () => $('em-folder').click();
    $('em-folder').onchange = () => { const fs = Array.from($('em-folder').files || []); $('em-folder').value = ''; if (fs.length) inspectFolder(fs); };
    $('em-register').onclick = () => { try { const e = registry.register(lastInspection, { label: $('em-label').value.trim() || undefined }); say('Registered ' + e.label + '. Decision execution remains disabled.', 'ok'); } catch (e) { say('Not registered: ' + e.message, 'error'); } renderAll(); };
    $('em-profile-import').onclick = () => $('em-profile-file').click();
    $('em-profile-file').onchange = async () => { const f = $('em-profile-file').files[0]; $('em-profile-file').value = ''; if (!f) return; const v = EC.validateProfile(await f.text());
      if (!v.ok) { say('Profile refused: ' + v.errors.map((e) => e.message).join('; '), 'error'); return; }
      try { catalog.add(v.profile, 'imported'); registry.storeImportedProfile(JSON.parse(JSON.stringify(v.profile))); say('Imported profile ' + v.profile.profileId + (EC.defaultFactory().has(v.profile.adapterKind) ? '' : ' - its adapter kind ' + v.profile.adapterKind + ' is not available in this Workbench') + (v.warnings.length ? ' (' + v.warnings.length + ' warning(s))' : '') + '. No rebuild needed.', 'ok'); } catch (e) { say('Profile refused: ' + e.message, 'error'); }
      renderAll(); };
    $('em-strategy-open').onclick = () => $('em-strategy-file').click();
    $('em-strategy-file').onchange = () => { const fs = Array.from($('em-strategy-file').files || []); $('em-strategy-file').value = ''; if (fs.length) openStrategies(fs); };
    $('em-folder-strategies').onclick = () => { if (!lastInspection || !lastFolderFiles) return; const want = new Set(lastInspection.strategyDatabases.map((d) => d.path)); const norm = EI.normalise(lastFolderFiles.map(fileEntry)).files; const picked = []; norm.forEach((f, i) => { if (want.has(f.rel)) picked.push(lastFolderFiles[i]); }); const specs = lastFolderFiles.filter((f) => /\.spec\.json$/i.test(f.name) && picked.some((p) => p.name.replace(/\.state$/i, '') === f.name.replace(/\.spec\.json$/i, ''))); openStrategies(picked.concat(specs).slice(0, 400)); };
    for (const n of registry.notices.concat(b.notes.map((m) => ({ message: m })))) say(n.message, 'error');
    renderAll();
  }

  $('em-nav').onclick = () => { $('em-panel').hidden = false; if (!catalog) init(); $('em-panel').scrollIntoView({ block: 'start' }); };
  $('em-close').onclick = () => { $('em-panel').hidden = true; };
  window.engineManagementPanel = { get registry() { return registry; }, get catalog() { return catalog; }, get lastInspection() { return lastInspection; }, get strategyResults() { return strategyResults; }, sha256, sha256js, inspectFiles: (entries) => EI.inspectFolder(entries, { sha256, catalog: catalog || buildCatalog().c }), executionEnabled: false };
})();
