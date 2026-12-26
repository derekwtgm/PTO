'use strict'
// After a hand the table tells the user what the solver thought of their decisions, and the study library judges the same decisions when the hand is looked at again. The two must not contradict each other: what one calls
// chance the other must not call a mistake. answers-5.41.json holds real answers of the solver at the effort that both use, with their questions ("mwcli --live541" answers them again): before the flop and on every street, two and
// more players, no prizes, prizes, prizes with other tables, played with random cards, solved and counted exactly; in some of them the best choice is one that was only asked about. record-answers.js makes the file anew.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { registerHooks } = require('node:module')
const spot = require('../../app/service/library/spot.js'), judging = require('../../app/service/library/judge.js'), { check541, shown, noiseOf } = require('../../app/service/decision.js'), { reviewed } = require('../../app/service/session.js')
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
    const d = { by: 'you', street: at.street, type, amount, bb: q.bb, pot: at.pot, utility: table.utility }, { kept, told } = review(table, d, asked), own = read.choices[i], best = table.choices.find((x) => x.type === told.best.type && x.amount === told.best.amount)
    const j = judging.judge({ answer: read, taken: { type, amount }, bb: q.bb, pot: at.pot, rate, most: at.cap || Infinity, open: !view.currentBet }), old = Math.hypot(se, best.se), lost = top.value - own.value
    return { where: at.words + ' / ' + type + ' ' + amount, method: table.method + (prize ? ' for prizes' : ''), told, again: shown({ ...d, ...kept }), page: verdict(told, q.bb), replay: verdict(shown({ ...d, ...kept }), q.bb), held: lossOf(told), counts: j.lossBB * q.bb * rate / unit, j, own, unit,
      noises: told.choices.map((x, k) => [x.noise, noiseOf(read, top, read.choices[k]) / unit]), before: lost <= 2 * old, now: own !== top && lost <= 2 * noiseOf(read, top, own) }
  })
}

/** What the words of each side claim: 'best', 'equal' (no difference that could be shown), 'chance', 'often' (the solver itself does it often, so it costs nothing),
 * 'capped' (the strategy that it has learned does it itself now and then, so it costs a small mistake at most), 'likely' or 'sure' (a loss, also of what the solver often does, when it is too large). */
const CAPPED = /But the strategy that the solver has learned .*, so no more than a small mistake is counted\./
const claimOfPage = (words) => /nothing better/.test(words) ? 'best' : /looked just as good/.test(words) ? 'equal' : /such a difference can be chance|the solution is not exact enough to tell/.test(words) ? 'chance' : CAPPED.test(words) ? 'capped' : /^By the estimate alone/.test(words) ? 'often' : /probably not by chance|but that is not certain/.test(words) ? 'likely' : /Estimated loss: [\d.,]+(\sBB|% of the prizes)\.($| The solver (takes your choice most often|often takes your choice too), but here its own calculation speaks against it\.$)/.test(words) ? 'sure' : words
const claimOfLibrary = ({ words, sure }) => /no other choice is worth more/.test(words) ? 'best' : /no clear difference/.test(words) ? 'chance' : CAPPED.test(words) ? 'capped' : /^Good: .* seems to be worth/.test(words) ? 'often' : sure

/** Compares the two for a list of answers. Returns how often each claim was made with each way of calculating, and for how many choices the older rule said something else. */
async function compare(answers) {
  const { met, other } = { met: {}, other: { n: 0 } }
  for (const x of answers) for (const { where, method, told, again, page, replay: later, held, counts, j, noises, before, now } of await both(x)) {
    const claim = claimOfPage(page), theirs = claimOfLibrary(j), what = where + '\n  table: ' + page + '\n  library: ' + j.words
    assert.ok(Math.abs(told.loss - j.loss) < 2e-5 && Math.abs(told.noise - j.noise) < 2e-4, 'the same loss and the same error: ' + JSON.stringify([told.loss, j.loss, told.noise, j.noise]) + '\n' + what)
    for (const [ours, one] of noises) assert.ok(Math.abs(ours - one) < 2e-4, 'the error of every choice: ' + JSON.stringify(noises) + '\n' + what)
    if (claim === 'equal') assert.ok(j.loss < 0.005, what)                                    // the page shows two digits
    else {
      assert.equal(claim, theirs, what); assert.equal(held === 0, j.word === 'best', 'the table counts a loss exactly where the library does\n' + what); if (claim === 'capped') assert.ok(Math.abs(held - counts) < 2e-5 && held < told.loss, 'both count the same part of it: ' + held + ', ' + counts + '\n' + what)
    }
    assert.equal(later, page, 'the replay of the hand says the same as the review'); assert.deepEqual([again.loss, again.noise], [told.loss, told.noise])
    ;(met[method] ||= {})[claim] = (met[method][claim] || 0) + 1; other.n += claim !== 'best' && claim !== 'equal' && !method.startsWith('exact') && before !== now
  }
  return { met, other: other.n }
}

test('the table and the library call the same answer the same way: chance, likely or clear', async () => {
  const { met, other } = await compare(ANSWERS)
  assert.deepEqual(Object.keys(met).sort(), ['exact', 'played', 'played for prizes', 'solved', 'solved for prizes'], JSON.stringify(met))
  for (const prizes of ['', ' for prizes']) for (const claim of ['best', 'chance', 'likely', 'sure']) assert.ok(['played', 'solved'].some((how) => met[how + prizes][claim] > 0), claim + prizes + ': ' + JSON.stringify(met))
  assert.ok(other >= 5, 'the examples show the difference to the older rule: ' + other)
  const capped = (prizes) => Object.entries(met).reduce((n, [how, x]) => n + (how.endsWith(' for prizes') === prizes ? x.capped || 0 : 0), 0); assert.ok(capped(false) > 0 && capped(true) > 0, 'what the learned strategy does itself is met with chips and with prizes: ' + JSON.stringify(met))
})

test('what the solver often does itself costs nothing, unless it costs more than a small mistake: on both sides, in chips and with prizes', async () => {
  // real answers in which one choice, that is worth less, gets a large share: the solver plays it often, or more often than anything else
  const met = { often: 0, dear: 0 }
  for (const prize of [false, true]) for (const { wire, reply } of ANSWERS.filter((x) => (x.reply.utility === 'ICM') === prize)) for (const share of [240, 250, 700]) {
    const top = reply.choices.reduce((a, x) => x.value > a.value ? x : a), others = reply.choices.filter((x) => !x.also && x !== top); if (top.also || others.length < 2) continue
    for (const other of others) {
      const rest = [top, others.find((x) => x !== other)], choices = reply.choices.map((x) => ({ ...x, share: x === other ? share : x === rest[0] ? Math.ceil((1000 - share) / 2) : x === rest[1] ? Math.floor((1000 - share) / 2) : 0 })); let left = reply.roll; const drawn = choices.find((x) => (left -= x.share) < 0)
      const all = await both({ wire, reply: { ...reply, type: drawn.type, amount: drawn.amount, choices } }), { told, page, j, held } = all.find((x) => x.told.type === other.type && x.told.amount === other.amount), claim = claimOfPage(page); if (claim === 'equal') continue
      assert.equal(claim, claimOfLibrary(j), page + '\n' + j.words); assert.equal(held === 0, j.word === 'best', page + '\n' + j.words); if (claim === 'often') met.often++; if (told.dear) { met.dear++; assert.match(page, /but here its own calculation speaks against it\.$/); assert.match(j.words, /but its own calculation speaks against it here/) }
    }
  }
  assert.ok(met.often > 5 && met.dear > 5, JSON.stringify(met))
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

test('without the folder of the library a review says the same', async (t) => {
  const dir = fs.mkdtempSync(path.join(process.env.EMW_TEST_DIR || os.tmpdir(), 'emw-alone-')), app = path.resolve(__dirname, '../../app'); t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  for (const part of ['engine', 'service']) fs.cpSync(path.join(app, part), path.join(dir, part), { recursive: true, filter: (x) => path.basename(x) !== 'library' })
  const alone = require(path.join(dir, 'service/session.js')).reviewed
  for (const x of ANSWERS) {
    const here = await both(x), there = await both(x, alone); assert.deepEqual(there.map((y) => [y.page, y.replay, y.told]), here.map((y) => [y.page, y.replay, y.told]))
  }
})
