#!/usr/bin/env node
'use strict'
// Does solver 5.41 give the same answers on every system? fixtures/same-answers.json.gz has questions and what the program for Linux has said to them: decisions in random hands (sweep.js), half of them
// with a player who is known to call everything or to go all-in very often, the finished hands from which that became known, and the strategy for all hands at once, as the study library asks for it.
//   node tests/solver/same-answers.js <mwcli or mwcli.exe> [<result.json>]                          asks the same questions again and compares every number, but the time. Exit code 1 when one is different
//   node tests/solver/same-answers.js make <mwcli> <every which line> <results of sweep.js> ...     makes that file anew
// A program for Windows runs in Wine when this is not Windows. The program needs its strategy file live541.dat beside it.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), zlib = require('node:zlib'), { spawn } = require('node:child_process'), { createHash } = require('node:crypto')
const FILE = path.join(__dirname, 'fixtures/same-answers.json.gz'), DECIDE = '--live541', READ = '--read541', CHART = '--node541'

/** What the program says to one question, without the time that it took. */
const ask = (program, { mode, question }) => new Promise((done) => {
  const [file, args] = /\.exe$/i.test(program) && process.platform !== 'win32' ? ['wine', [program]] : [program, []], p = spawn(file, [...args, mode], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }); let text = '', said = ''
  p.stdout.on('data', (x) => { text += x }); p.stderr.on('data', (x) => { said += x }); p.on('error', (e) => done({ error: String(e) })); p.stdin.on('error', () => {})
  p.on('close', (code) => { try { const { ms, ...answer } = JSON.parse(text); done(answer) } catch { done({ error: said.trim().slice(0, 300) || 'ended with ' + code }) } }); p.stdin.end(question + '\n')
})
async function all(program, list) {
  const answers = Array(list.length); let next = 0, ready = 0
  const worker = async () => { while (next < list.length) { const i = next++; answers[i] = await ask(program, list[i]); if (++ready % 100 === 0) console.log(ready + ' of ' + list.length) } }
  await Promise.all(Array.from({ length: Math.max(1, os.availableParallelism() - 1) }, worker)); return answers
}
/** Every number of an answer with the way to it: { "choices.1.value": 30.02, ... }. */
const flat = (x, at = '') => x !== null && typeof x === 'object' ? Object.assign({}, ...Object.entries(x).map(([k, v]) => flat(v, at ? at + '.' + k : k))) : { [at]: x }
/** What is not the same in two answers: [place, there, here]. */
const differences = (a, b) => { const x = flat(a), y = flat(b); return [...new Set([...Object.keys(x), ...Object.keys(y)])].filter((k) => x[k] !== y[k]).map((k) => [k, x[k] ?? null, y[k] ?? null]) }
const sumOf = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex')

/** The player at seat 1 in thirty hands between two players with 50 big blinds: calls every bet and shows a weak hand, or goes all-in after every call. */
const STORIES = [[[2, 250, 1, 0, 1, 0, 2, 400, 1, 0, 1, 0, 2, 1200, 1, 0, 1, 0, 2, 2500, 1, 0], [28, 24, 1, 38, 9]], [[1, 0, 2, 4990, 0, 0], []]]
async function known(program, [steps, board], list) {
  let seen = null
  for (let i = 0; i < 30; i++) {
    const h = [1, 0, 0, 50, 100, 10, 0, 0, 0, 0, 0, 0, 5000, 5000, 0, 0, 0, 0, 0, 0, -1, -1, board.length, ...board, steps.length / 2, ...steps], x = { mode: READ, question: 'hand ' + h.length + ' ' + h.join(' ') + '\nadapt 3 1 150 12' + (seen ? '\nseen ' + (seen.length + 1) + ' 1 ' + seen.join(' ') : '') + (board.length ? '\nshown 3 1 21 5' : '') }
    x.answer = await ask(program, x); if (x.answer.error) throw new Error(x.answer.error + ': ' + x.question); list.push(x); seen = x.answer.seats.find((s) => s.seat === 1).seen
  }
  return seen
}
async function make(program, every, files) {
  const list = [], habits = []; for (const s of STORIES) habits.push(await known(program, s, list))
  const hands = files.flatMap((f) => fs.readFileSync(f, 'utf8').trim().split('\n').filter((_, i) => i % every === 0).map((l) => JSON.parse(l).question)), more = []; let turn = 0
  hands.forEach((question, i) => {
    const h = question.split('\n')[0].split(' '), seen = h[13] !== '1' && turn++ % 2 ? habits[(turn >> 1) % 2] : null; more.push({ mode: DECIDE, question: question + (seen ? '\nadapt 3 1 150 12\nseen ' + (seen.length + 1) + ' 1 ' + seen.join(' ') : '') })
    if (i % 10 === 0) more.push({ mode: CHART, question: [[...h.slice(0, 22), -1, -1, ...h.slice(24)].join(' '), ...question.split('\n').slice(1)].join('\n') })
  })
  const answers = await all(program, more), bad = answers.findIndex((a) => a.error); if (bad >= 0) throw new Error(answers[bad].error + ': ' + more[bad].mode + ' ' + more[bad].question); more.forEach((x, i) => { x.answer = answers[i] }); list.push(...more)
  fs.writeFileSync(FILE, zlib.gzipSync(JSON.stringify({ made: 'Linux', program: sumOf(program), build: more[0].answer.build, list }), { level: 9 })); console.log(list.length + ' questions, ' + fs.statSync(FILE).size + ' bytes: ' + FILE)
}
async function compare(program, out) {
  const before = JSON.parse(zlib.gunzipSync(fs.readFileSync(FILE))), { list } = before, answers = await all(program, list), rows = list.map((x, i) => ({ mode: x.mode, question: x.question, different: differences(x.answer, answers[i]) })), bad = rows.filter((r) => r.different.length), of = (mode) => list.filter((x) => x.mode === mode)
  const board = (x) => Number(x.question.split('\n')[0].split(' ')[24]), result = { about: 'Solver 5.41 is asked the same questions again: is every number of its answers the same as what the program for Linux has said?', before: { system: before.made, program: before.program, build: before.build },
    now: { system: os.version() + ' ' + os.release(), platform: process.platform, program: sumOf(program), builds: [...new Set(answers.map((a) => a.build ?? 'none'))], processor: os.cpus()[0]?.model.trim() ?? null }, questions: rows.length, same: rows.length - bad.length, numbers: list.reduce((s, x) => s + Object.keys(flat(x.answer)).length, 0),
    kinds: { decisions: of(DECIDE).length, byStreet: [0, 3, 4, 5].map((n) => of(DECIDE).filter((x) => board(x) === n).length), withPrizes: of(DECIDE).filter((x) => x.question.includes('\nprizes')).length, withSomebodyKnown: of(DECIDE).filter((x) => x.question.includes('\nseen')).length, charts: of(CHART).length, handsRead: of(READ).length }, otherChoice: bad.filter((r) => r.mode === DECIDE && r.different.some(([k]) => k === 'type' || k === 'amount')).length, different: bad.slice(0, 40) }
  if (out) fs.writeFileSync(out, JSON.stringify(result, null, 1) + '\n'); console.log(result.same + ' of ' + result.questions + ' answers are the same in all of their numbers, ' + result.numbers + ' numbers together'); for (const r of bad.slice(0, 10)) console.log('DIFFERENT: ' + r.mode + ' ' + r.question.replaceAll('\n', ' | ').slice(0, 400) + '\n  ' + r.different.slice(0, 6).map((d) => d.join(' ')).join('; ')); return result
}
module.exports = { differences, compare }
if (require.main === module) {
  const [what, ...rest] = process.argv.slice(2), over = (p) => p.catch((e) => { console.error(e); process.exit(2) }); if (!what) { console.error('node same-answers.js <mwcli or mwcli.exe> [<result.json>]'); process.exit(2) }
  if (what === 'make') over(make(rest[0], Number(rest[1]), rest.slice(2))); else over(compare(what, rest[0]).then((r) => { process.exitCode = r.same === r.questions ? 0 : 1 }))
}
