'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path'), crypto = require('crypto');
const web = process.argv[2], f = 'lib_charts.js';
const buf = fs.readFileSync(path.join(web, f));
const ctx = {}; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(buf.toString(), ctx, { filename: f });
const C = ctx.EM.CHARTS;
console.log(JSON.stringify({ sha256: crypto.createHash('sha256').update(buf).digest('hex'), n: C.n, anteType: C.anteType, ante: C.ante,
  has25: C.stacks.includes(25), stacks: C.stacks, len25: C.data['25'].length, rows25: C.data['25'].length / 169, meta25: C.meta['25'] }));
