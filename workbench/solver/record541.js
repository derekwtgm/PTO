'use strict'
// Writes down how the strategy of 5.41 was learned: solver/learned541.json, for the build and for the reports. Everything comes from the logs of the run, nothing is typed by hand.
//   node solver/record541.js <folder of the run> <live541.dat> <output.json>
// The folder has chips.log and prizes.log (train541 train), chain.log (one line for each finished part) and measure.log (exploit541 best after each part: the best answer to what was learned until then).
const fs = require('node:fs'), path = require('node:path'), { createHash } = require('node:crypto')
const [folder, data, out] = process.argv.slice(2); if (!folder || !data || !out) { console.error('node solver/record541.js <folder of the run> <live541.dat> <output.json>'); process.exit(2) }
const lines = (name) => { const f = path.join(folder, name); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n') : [] }, fail = (text) => { throw new Error(text) }

const STATE = /^\s*([\d.]+) min\s+([\d.]+) million deals\s+([\d.]+) billion decisions\s+([\d.]+) million\/s\s+situations (\d+) \+ (\d+)\s+([\d.]+) GB/
const state = (x) => { const m = STATE.exec(x); return m && { minutes: Number(m[1]), millionDeals: Number(m[2]), billionDecisions: Number(m[3]), situationsBeforeFlop: Number(m[5]), situationsLater: Number(m[6]), memoryGB: Number(m[7]) } }
const saved = Object.fromEntries(['chips', 'prizes'].map((k) => [k, lines(k + '.log').map(state).filter(Boolean)])), last = (k) => saved[k].at(-1) || null
if (!saved.chips.length) fail('No state was saved in ' + folder)

// After part number k (counted from 0) the strategy s<k>.dat was written and measured: for each table the best answer that a search finds against it.
const parts = lines('chain.log').flatMap((x) => { const m = /phase (\d+) done: (chips|prizes) (\d+) minutes; (.*)$/.exec(x); return m ? [{ number: Number(m[1]), what: m[2], minutes: Number(m[3]), state: state(m[4]) }] : [] })
const BEST = /^s(\d+)\.dat, (\d+) players, ([\d.]+) BB(, prizes)?: the best answer found \(([\d.]+) billion decisions\) wins (-?[\d.]+) \+- ([\d.]+) (.+) per 100 hands/, curve = []
for (const m of lines('measure.log').map((x) => BEST.exec(x)).filter(Boolean)) {
  const part = parts.find((p) => p.number === Number(m[1])) || fail('A measurement does not belong to any part: ' + m[0]), c = { part, players: Number(m[2]), stackBB: Number(m[3]), wins: Number(m[6]), plusMinus: Number(m[7]), unit: m[8] }
  const again = curve.findIndex((x) => x.part === part && x.players === c.players && x.stackBB === c.stackBB); if (again >= 0) curve[again] = c; else curve.push(c)      // measured again after a cut: the last one counts
}

const bytes = fs.readFileSync(data), total = (k, f) => (last(k) ? last(k)[f] : 0)
const record = {
  solver: '5.41', sha256: createHash('sha256').update(bytes).digest('hex'), megabytes: Math.round(bytes.length / 1e5) / 10,
  hours: Math.round((total('chips', 'minutes') + total('prizes', 'minutes')) / 6) / 10, billionDecisions: Math.round((total('chips', 'billionDecisions') + total('prizes', 'billionDecisions')) * 10) / 10, millionDeals: Math.round((total('chips', 'millionDeals') + total('prizes', 'millionDeals')) * 10) / 10,
  chips: last('chips'), prizes: last('prizes'), parts: parts.map(({ what, minutes }) => ({ what, minutes })),
  curve: curve.map(({ part, ...c }) => ({ what: part.what, minutes: part.state.minutes, billionDecisions: part.state.billionDecisions, ...c })), saved,
}
fs.writeFileSync(out, JSON.stringify(record, null, 1) + '\n'); console.log(out + ': ' + record.hours + ' hours, ' + record.billionDecisions + ' billion decisions, ' + curve.length + ' measurements')
