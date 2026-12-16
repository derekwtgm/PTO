// S1 investigation: write the c1d520 Ks7d2c cfg (plain and raked) exactly as tools/c1d520.js presetCfg + {gpu:0, compress:-1}
const fs = require('fs');
const src = fs.readFileSync('<em537>/source/tools/c1d520.js', 'utf8');
const a = src.indexOf('const ITER = 100'), b = src.indexOf('// the closed-form river spot');
const f = new Function('return (function(){' + src.slice(a, b) + ' return presetCfg; })()');
const presetCfg = f();
for (const k of ['plain', 'raked']) fs.writeFileSync('Ks7d2c-' + k + '.json', JSON.stringify({ ...presetCfg('Ks7d2c', k === 'raked' ? { rate: 0.05, cap: 1 } : null), gpu: 0, compress: -1 }));
