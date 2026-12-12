'use strict';
// EightMax 5.21 (fix 1): records, with the Linux desktop host, the study identifier the host derives for the shipped
// tour-5.15 and satellite fixtures (and one plain ICM control), and checks it against the page's derivation
// (EM.hostStudyId). The Windows script (section "fixes 5.21") asks EightMax.exe for the same identifiers.
//   node tools/import521_record.js <eightmax> <out.json>
const fs = require('fs'), path = require('path');
const EM = require('./loadlib'); for (const l of ['lib_runouts', 'lib_wide', 'lib_river', 'lib_river_ui']) require('../web/' + l);
const { withHost, home } = require('../tests/checkpoint_host');
const [exe, out] = process.argv.slice(2); if (!exe || !out) { console.error('usage: node import521_record.js <eightmax> <out.json>'); process.exit(2); }
process.env.EM_TEST_HOST = path.resolve(exe);
const fx = id => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'studies', id + '.emfix.json'), 'utf8').replace(/^﻿/, ''));
(async () => {
  const cases = [];
  const t = { after() {} };
  await withHost(home(t), {}, async api => {
    for (const id of ['pko6-bb-call-small', 'fgs4-bubble-bb-call-small', 'satfield-bb-call-small', 'icm6-bb-call-small']) {
      const spec = fx(id).variants[0].nativeSpec;
      const r = await api('mw/init', JSON.stringify({ ...spec, tableLimitMiB: 256 })); const j = await r.json();
      if (r.status !== 200) throw Error(id + ': ' + j.error);
      const e = j.engine, model = e.payoffModel || null, key = e.payoffKey || null;
      const js = model === 'tour-5.15-v1' ? EM.hostStudyId(spec.studyId, model + ';' + key) : model === 'satfield-5.13-v1' ? EM.hostStudyId(spec.studyId, model) : spec.studyId;
      if (js !== e.studyId) throw Error(id + ': the page derives ' + js + ', the host ' + e.studyId);
      cases.push({ fixture: id, specStudyId: spec.studyId, hostStudyId: e.studyId, payoffModel: model, payoffKey: key, derived: e.studyId !== spec.studyId });
      await api('mw/free', {});
    }
  });
  fs.writeFileSync(out, JSON.stringify({ tool: 'import521_record.js', what: 'the study identifier the desktop host derives (mw/init engine.studyId) for variant 0 of each fixture; equal to EM.hostStudyId of the page', cases }, null, 1) + '\n');
  console.log(JSON.stringify(cases, null, 1));
})().catch(e => { console.error(e); process.exit(1); });
