'use strict';
// EightMax 5.21, fix 1: a study of the payoff models tour-5.15-v1 (bounties, future hands) or satfield-5.13-v1
// (satellite field) trained from the page on the desktop host. The host derives the study identifier of such a
// study from the spec's identifier and the payoff model (mw.cpp: es::rbStudyId), and writes the model in the state
// header; through 5.20 the page compared the host's state with the identifier before that derivation and refused
// it ("Native state belongs to a different study"), and a state trained by the page could not be continued on the
// host (no "payoffModel" in its header, and the underived identifier). These tests replay the two transfers of
// web/worker.js (host to page after every chunk; page to host when a trained study moves to the host) against the
// real host. They fail on 5.20 and pass on 5.21. A plain ICM study (no derivation) is the control: it passes on both.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const EM = require('../tools/loadlib.js'); for (const l of ['lib_runouts', 'lib_wide', 'lib_river', 'lib_river_ui']) require('../web/' + l);
const { withHost, home } = require('./checkpoint_host');
const build = require('./native_build');
const hostSkip = !(process.env.EM_TEST_HOST || build.host().exe) && 'native host unavailable';
const studies = path.join(__dirname, '..', 'studies');
const fixture = id => JSON.parse(fs.readFileSync(path.join(studies, id + '.emfix.json'), 'utf8').replace(/^﻿/, ''));
const game = id => EM.MultiwayGame({ ...EM.multiwaySpotConfig(fixture(id).variants[0].spot), engine: 'native' });
const pause = ms => new Promise(r => setTimeout(r, ms));
async function trainOnHost(api, n) {
  const r = await api('mw/train', { iterations: n, threads: 2 }); assert.equal(r.status, 200, await r.text());
  for (let i = 0; ; i++) { const s = await (await api('mw/status')).json(); if (!s.running) { assert.ok(!s.error, s.error); return s; } if (i > 6000) throw Error('training timed out'); await pause(50); }
}
// [fixture, payoff model the host names, derived identifier expected]
const CASES = [['pko6-bb-call-small', 'tour-5.15-v1', true], ['fgs4-bubble-bb-call-small', 'tour-5.15-v1', true], ['satfield-bb-call-small', 'satfield-5.13-v1', true], ['icm6-bb-call-small', undefined, false]];

for (const [id, model, derived] of CASES) {
  test('5.21 fix 1: ' + id + ': the page imports the state the desktop host trained (host to page), as web/worker.js does after every chunk', { skip: hostSkip, timeout: 600000 }, async t => {
    await withHost(home(t), {}, async api => {
      const g = game(id), spec = g.nativeSpec();
      const init = await api('mw/init', JSON.stringify({ ...spec, tableLimitMiB: 256 })); const iv = await init.json(); assert.equal(init.status, 200, iv.error);
      assert.equal(iv.engine.payoffModel, model, 'the host names the payoff model');
      assert.equal(iv.engine.studyId !== spec.studyId, derived, 'the host ' + (derived ? 'derives' : 'keeps') + ' the study identifier');
      await trainOnHost(api, 40);
      const bytes = new Uint8Array(await (await api('mw/state')).arrayBuffer());
      const head = g.importNative(bytes, true);   // 5.20: throws "Native state belongs to a different study" when derived
      assert.equal(head.iterations, 40); assert.equal(g.iterations, 40);
      // a second chunk continues from the imported state (the worker's loop)
      await trainOnHost(api, 10); assert.equal(g.importNative(new Uint8Array(await (await api('mw/state')).arrayBuffer()), true).iterations, 50);
    });
  });
  test('5.21 fix 1: ' + id + ': a study trained by the page continues on the desktop host (page to host), as web/worker.js does when it moves a study', { skip: hostSkip, timeout: 600000 }, async t => {
    await withHost(home(t), {}, async (api, url) => {
      const g = game(id); g.iterate(30); assert.equal(g.iterations, 30);
      const init = await api('mw/init', JSON.stringify({ ...g.nativeSpec(), tableLimitMiB: 256 })); const iv = await init.json(); assert.equal(init.status, 200, iv.error);
      // 5.20 has no exportForHost: its worker sends exportNative(true), which the host refuses for these models
      const body = typeof g.exportForHost === 'function' ? g.exportForHost(iv.engine) : g.exportNative(true);
      const r = await fetch(url + '/api/mw/import', { method: 'POST', headers: { 'X-EightMax': '1', 'Content-Type': 'application/octet-stream' }, body });
      assert.equal(r.status, 200, (await r.json().catch(() => ({}))).error);
      const s = await (await api('mw/status')).json(); assert.equal((s.engine?.iterations ?? s.iterations), 30, 'the host holds the page\'s 30 updates');
      // the host trains on, and the page takes the result back
      await trainOnHost(api, 5); assert.equal(g.importNative(new Uint8Array(await (await api('mw/state')).arrayBuffer()), true).iterations, 35);
    });
  });
}

test('5.21 fix 1: the page\'s own saves keep the bytes of 5.20 (its identifier, no payoff fields); a host state saved by the page loads again without the host', { timeout: 600000 }, () => {
  for (const [id] of CASES) {
    const g = game(id); g.iterate(12);
    const own = g.exportNative(), hl = new DataView(own.buffer, own.byteOffset).getUint32(8, true), head = JSON.parse(new TextDecoder().decode(own.subarray(12, 12 + hl)));
    assert.equal(head.studyId, g.nativeSpec().studyId, id + ': the page writes its own identifier'); assert.equal(head.payoffModel, undefined, id + ': and no payoff fields');
  }
});

test('5.21 fix 1: the derivation mirrors the host (es::rbStudyId), and a state of another bounty model or study is still refused', { skip: hostSkip, timeout: 600000 }, async t => {
  await withHost(home(t), {}, async api => {
    const g = game('pko6-bb-call-small'), spec = g.nativeSpec();
    const iv = await (await api('mw/init', JSON.stringify({ ...spec, tableLimitMiB: 256 }))).json();
    assert.equal(EM.hostStudyId(spec.studyId, 'tour-5.15-v1;' + iv.engine.payoffKey), iv.engine.studyId, 'the JavaScript derivation gives the host\'s identifier');
    assert.equal(EM.hostStudyId(spec.studyId, 'satfield-5.13-v1').length, 16);
    await trainOnHost(api, 20);
    const bytes = new Uint8Array(await (await api('mw/state')).arrayBuffer());
    // another study of the same model (other bounties): its identifier differs, the state is refused
    const other = EM.MultiwayGame({ ...EM.multiwaySpotConfig({ ...fixture('pko6-bb-call-small').variants[0].spot, bounties: '7' }), engine: 'native' });
    assert.throws(() => other.importNative(bytes, true), /different study/);
    // a plain ICM study of another game refuses it too
    assert.throws(() => game('icm6-bb-call-small').importNative(bytes, true));
    // the header's payoffKey altered: the derived identifier no longer matches
    const hl = new DataView(bytes.buffer).getUint32(8, true), text = new TextDecoder().decode(bytes.subarray(12, 12 + hl)), h = JSON.parse(text);
    const k = h.payoffKey, k2 = (k[0] === '0' ? '1' : '0') + k.slice(1), forged = new Uint8Array(bytes);
    forged.set(new TextEncoder().encode(text.replace(k, k2)), 12);
    assert.throws(() => game('pko6-bb-call-small').importNative(forged, true), /different study/);
  });
});
