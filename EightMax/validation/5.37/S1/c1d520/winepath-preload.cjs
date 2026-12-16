// Scratch harness (S1 Wine evidence only): maps the Wine host's C:\ paths to the Wine prefix for fs.readFileSync
const fs = require('fs'), orig = fs.readFileSync, P = '<scratch>/wine2/drive_c/';
fs.readFileSync = function (f, ...a) { if (typeof f === 'string' && /^[Cc]:\\/.test(f)) f = P + f.slice(3).replace(/\\/g, '/'); return orig.call(this, f, ...a); };
