'use strict'
const { execFileSync } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path')
let program = null
/** Builds probe.cpp once and asks it lines. */
exports.probe = (lines) => {
  if (!program) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emw-probe-')); program = path.join(dir, 'probe'); process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }))
    execFileSync('g++', ['-std=c++20', '-O2', '-Wall', path.join(__dirname, 'probe.cpp'), '-o', program], { stdio: ['ignore', 'ignore', 'inherit'] })
  }
  return execFileSync(program, { input: lines.join('\n') + '\n', maxBuffer: 1 << 30, encoding: 'utf8' }).trim().split('\n')
}
