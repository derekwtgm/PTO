'use strict'
// After a hand the table tells the user what the solver thought of his decisions, and the study library judges the same decisions when the hand is looked at again. The two must not contradict each other: what one calls
// chance the other must not call a mistake. answers-5.41.json holds real answers of the solver at the effort that both use, with their questions ("mwcli --live541" answers them again): before the flop and on every street, two and
// more players, no prizes, prizes, prizes with other tables, played with random cards, solved and counted exactly; in some of them the best choice is one that was only asked about.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { registerHooks } = require('node:module')
const spot = require('../../app/service/library/spot.js'), judging = require('../../app/service/library/judge.js'), { check541, shown } = require('../../app/service/decision.js'), { reviewed } = require('../../app/service/session.js')
const { replay, parts } = require('../core/helpers.js'), { needs, Real } = require('./study-helpers.js'), ANSWERS = require('./answers-5.41.json')

// app/ui holds modules, but no package.json that says so
registerHooks({ load: (url, about, next) => next(url, url.includes('/app/ui/') ? { ...about, format: 'module' } : about) })

/** What both sides need to judge the actions of one recorded question: the place in the hand, and the question as each of them asks it. */
function placeOf(wire) {
  const q = replay(wire), prize = q.prizes.length > 0, actions = [], base = { kind: prize ? 'tournament' : 'cash', sb: q.sb, bb: q.bb, ante: q.ante, anteType: !q.ante ? 'none' : q.kind ? 'big' : 'each', straddle: q.straddle, rakePercent: q.rake / 10, rakeCapBB: q.cap / q.bb,
    dealer: q.dealer, stacks: q.chips, hero: q.seat, cards: q.hero, board: q.board, prizes: prize ? q.prizes.map((x) => x / 100) : null, others: q.field.length ? q.field.map(([chips, players]) => ({ players, stackBB: chips / q.bb })) : null }
  for (const [what, amount] of q.steps) actions.push({ type: ['fold', spot.play({ ...base, actions }).legal.canCheck ? 'check' : 'call', 'raise'][what], amount })
  const library = spot.question({ ...base, actions }, { id: q.id, roll: q.roll, seed: q.seed, also: q.also, effort: q.effort }); assert.deepEqual(parts(library.wire), parts(wire), 'both ask the same')
  const rate = prize ? judging.chipValue({ prizes: q.prizes, others: library.at.others, chips: q.chips, seat: q.seat }).value : 1
  return { q, prize, library, at: library.at, view: library.at.view, rate }
}

/** Judges every choice of an answer as if the user had taken it, on both sides. The last two are what the older rule of the table would have said: the errors of the two values, as if they had nothing to do with each other. */
async function both({ wire, reply }, review = reviewed) {
  const { verdict, lossOf } = await import('../../app/ui/decision.js'), { q, prize, library, at, view, rate } = placeOf(wire), unit = prize ? 100 : q.bb
  const asked = { prizes: q.prizes, field: q.field, view, luck: { roll: q.roll, seed: q.seed }, also: q.also, effort: q.effort, build: reply.build }
  const table = check541(reply, q.id, view, asked), read = library.read(reply, reply.build), top = judging.bestOf(read.choices)
  return table.choices.map(({ type, amount, se }, i) => {
    const d = { by: 'you', street: at.street, type, amount, bb: q.bb, pot: at.pot, utility: table.utility }, { kept, told } = review(asked, table, d), own = read.choices[i], best = table.choices.find((x) => x.type === told.best.type && x.amount === told.best.amount)
    const j = judging.judge({ answer: read, taken: { type, amount }, bb: q.bb, pot: at.pot, rate, most: at.cap || Infinity, open: !view.currentBet }), old = Math.hypot(se, best.se), lost = top.value - own.value
    return { where: at.words + ' / ' + type + ' ' + amount, method: table.method + (prize ? ' for prizes' : ''), told, again: shown({ ...d, ...kept }), page: verdict(told, q.bb), replay: verdict(shown({ ...d, ...kept }), q.bb), held: lossOf(told), j, own, unit,
      noises: told.choices.map((x, k) => [x.noise, judging.noiseOf(read, top, read.choices[k], at.pot, rate) / unit]), before: lost <= 2 * old, now: own !== top && lost <= 2 * judging.noiseOf(read, top, own, at.pot, rate) }
  })
}

/** What the words of each side claim: 'best', 'equal' (no difference that could be shown), 'chance', 'often' (the solver itself does it often), 'likely' or 'sure'. */
const claimOfPage = (words) => /nothing better/.test(words) ? 'best' : /looked just as good/.test(words) ? 'equal' : /such a difference can be chance|the solution is not exact enough to tell/.test(words) ? 'chance' : /^By the estimate alone/.test(words) ? 'often' : /probably not by chance|but that is not certain/.test(words) ? 'likely' : /Estimated loss: [\d.,]+(\sBB|% of the prizes)\.$/.test(words) ? 'sure' : words
const claimOfLibrary = ({ words, sure }) => /no other choice is worth more/.test(words) ? 'best' : /no clear difference/.test(words) ? 'chance' : /plays it both ways/.test(words) ? 'often' : sure

/** Compares the two for a list of answers. Returns how often each claim was made with each way of calculating, and for how many choices the older rule said something else. */
async function compare(answers) {
  const { met, other } = { met: {}, other: { n: 0 } }
  for (const x of answers) for (const { where, method, told, again, page, replay: later, held, j, noises, before, now } of await both(x)) {
    const claim = claimOfPage(page), theirs = claimOfLibrary(j), what = where + '\n  table: ' + page + '\n  library: ' + j.words
    assert.ok(Math.abs(told.loss - j.loss) < 2e-5 && Math.abs(told.noise - j.noise) < 2e-4, 'the same loss and the same error: ' + JSON.stringify([told.loss, j.loss, told.noise, j.noise]) + '\n' + what)
    for (const [ours, one] of noises) assert.ok(Math.abs(ours - one) < 2e-4, 'the error of every choice: ' + JSON.stringify(noises) + '\n' + what)
    if (claim === 'equal') assert.ok(j.loss < 0.005, what)                                    // the page shows two digits
    else {
      assert.equal(claim === 'chance', theirs === 'chance', what); assert.equal(claim === 'best', theirs === 'best', what)
      // "often" is another matter: the library asks for 25 of 100 times, the page also for what the solver does most often
      if (claim !== 'often' && theirs !== 'often') assert.equal(claim, theirs, what)
      if (j.word === 'best') assert.equal(held, 0, 'the table counts no loss where the library sees no mistake\n' + what)
    }
    assert.equal(later, page, 'the replay of the hand says the same as the review'); assert.deepEqual([again.loss, again.noise], [told.loss, told.noise])
    ;(met[method] ||= {})[claim] = (met[method][claim] || 0) + 1; other.n += claim !== 'best' && claim !== 'equal' && !method.startsWith('exact') && before !== now
  }
  return { met, other: other.n }
}

test('the table and the library call the same answer the same way: chance, likely or clear', async () => {
  const { met, other } = await compare(ANSWERS)
  assert.deepEqual(Object.keys(met).sort(), ['exact', 'played', 'played for prizes', 'solved', 'solved for prizes'], JSON.stringify(met))
  for (const [how, claims] of Object.entries(met)) if (how !== 'exact') for (const claim of ['best', 'chance', 'likely', 'sure']) assert.ok(claims[claim] > 0, how + ' without "' + claim + '": ' + JSON.stringify(met))
  assert.ok(other >= 20, 'the examples show the difference to the older rule: ' + other)
})

test('the same with what the solver answers to these questions now', { ...needs, timeout: 300000 }, async () => {
  const solver = new Real(), answers = []
  for (const { wire } of ANSWERS) answers.push({ wire, reply: await solver.ask({ args: ['--live541'], wire }) })
  await compare(answers)
})

test('a solver that does not tell the error of the difference: the errors of the two values count, on both sides', async () => {
  const older = ANSWERS.map(({ wire, reply }) => ({ wire, reply: { ...reply, choices: reply.choices.map(({ noise, ...x }) => x) } })), { met } = await compare(older); assert.ok(met.played.chance > 0 && met.played.sure > 0, JSON.stringify(met))
  const one = (await both(older.find((x) => x.reply.method === 'played' && x.reply.utility === 'chips'))).find((x) => x.told.noise), se = (type, amount) => one.told.choices.find((x) => x.type === type && x.amount === amount).se
  assert.ok(Math.abs(one.told.noise - Math.hypot(se(one.told.type, one.told.amount), se(one.told.best.type, one.told.best.amount))) < 1e-9)
})

test('without the folder of the library a review goes on; only the error of a solved river with prizes is then not known, and nothing is said about it', async (t) => {
  const dir = fs.mkdtempSync(path.join(process.env.EMW_TEST_DIR || os.tmpdir(), 'emw-alone-')), app = path.resolve(__dirname, '../../app'); t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  for (const part of ['engine', 'service']) fs.cpSync(path.join(app, part), path.join(dir, part), { recursive: true, filter: (x) => path.basename(x) !== 'library' })
  const alone = require(path.join(dir, 'service/session.js')).reviewed; let quiet = 0
  for (const x of ANSWERS) {
    const here = await both(x), there = await both(x, alone)
    if (here[0].method !== 'solved for prizes') { assert.deepEqual(there.map((y) => y.page), here.map((y) => y.page)); continue }
    for (const y of there) { assert.doesNotMatch(y.page, /exact enough|certain|chance/); assert.equal(y.replay, y.page); if (y.told.noise === null) quiet++ }
  }
  assert.ok(quiet > 10, String(quiet))
})
