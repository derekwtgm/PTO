#!/usr/bin/env node
// Tests of the Windows launcher. They run the real "EightMax Workbench.exe": on Linux in Wine, on Windows (tests/windows/run.js) in Windows.
//   node tests/launcher/run.js [group | "group:words of a title" ...] [--shots <folder>]
// Groups run two at a time; "keys" and "looks" need the screen for themselves and come last.
// Environment: EMW_INPUTS (pinned input files), EMW_WORK (scratch folder), EMW_WINEPREFIX, EMW_DISPLAY (default :91), EMW_KEEP=1 keeps the folders,
// EMW_SLOWER=3: a busy computer, so wait three times as long.
'use strict'
const fs = require('node:fs'), path = require('node:path')
const bench = require('./bench.js')

const TOGETHER = ['files', 'service', 'trouble', 'start', 'browser', 'slow', 'unit', 'real'], ALONE = ['keys', 'looks']
const args = process.argv.slice(2), at = args.indexOf('--shots')
bench.shots = at >= 0 ? path.resolve(args.splice(at, 2)[1]) : null
const wanted = args.map((a) => a.split(':')), results = []          // "start" is a whole group, "start:long path" the tests with these words in it

async function group(name) {
  const tests = require('./' + name + '.test.js'), chosen = tests.filter(([title]) => !wanted.length || wanted.some(([g, words]) => g === name && title.includes(words || '')))
  if (tests.waiting) return Promise.all(chosen.map((t) => one(name, t)))       // tests that mostly wait do it at the same time
  for (const t of chosen) await one(name, t)
}

async function one(name, [title, run]) {
  const test = new bench.Test(name, title), began = performance.now()
  let error = null, detail = '', skipped
  try { detail = (await run(test)) || ''; if (detail.skipped) { skipped = detail.skipped; detail = '' } } catch (e) { error = e }
  try { await test.clean() } catch (e) { error ??= e }
  const seconds = ((performance.now() - began) / 1000).toFixed(1)
  // A test that this system cannot run says { skipped: reason }. It is no failure, and it is never counted as passed.
  results.push({ group: name, title, ok: !error, seconds: Number(seconds), detail, ...(error ? { error: String(error.stack || error).slice(0, 3000) } : skipped ? { skipped } : {}) })
  console.log((error ? 'FAIL  ' : skipped ? 'skip  ' : 'ok    ') + name.padEnd(8) + title + ' (' + seconds + ' s)' + (detail || skipped ? '  ' + (detail || skipped) : ''))
  if (error) console.log(String(error.stack || error).split('\n').slice(0, 40).map((l) => '          ' + l).join('\n'))
}

async function main() {
  const began = performance.now()
  fs.mkdirSync(path.join(bench.WORK, 'run'), { recursive: true })
  if (bench.shots) fs.mkdirSync(bench.shots, { recursive: true })
  await bench.build()
  await bench.openScreen()
  const asked = (g) => !wanted.length || wanted.some(([name]) => name === g), queue = TOGETHER.filter(asked)
  const lane = async () => { for (let g; (g = queue.shift());) await group(g) }
  await Promise.all([lane(), lane()])
  for (const g of ALONE.filter(asked)) await group(g)
  bench.closeScreen()
  const failed = results.filter((r) => !r.ok), left = results.filter((r) => r.skipped).length
  fs.writeFileSync(path.join(bench.WORK, 'results.json'), JSON.stringify({ environment: bench.WHERE, results }, null, 1))
  console.log((failed.length ? failed.length + ' of ' + results.length + ' tests FAILED' : 'All ' + (results.length - left) + ' tests passed') + (left ? ', ' + left + ' not possible here' : '') + ' in ' + Math.round((performance.now() - began) / 1000) + ' s (' + bench.WHERE + ')')
  process.exit(failed.length || !results.length ? 1 : 0)
}

main().catch((e) => { console.error(e); process.exit(2) })
