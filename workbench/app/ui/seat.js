// The seat of the user: the buttons under the table, what the solver would do in this place, and what it thinks of the user's
// decisions when the hand is over.
import { $, STREET, obj, arr, num, str, el, put, attr, show, able, keyed, bb, BB, two, unbet, comma, post, press } from './kit.js'
import { Choices, Facts, verdict, wouldDo, lossOf } from './decision.js'
import { stateOf, champion, myPlace, happened, outcome } from './table.js'

// ---- amounts: whole chips inside, big blinds with one decimal in the field

/** One step of the slider in chips: a round number of big blinds, and at most 120 steps from the least to the most. */
export const stepOf = (turn, bigBlind) => Math.max(1, Math.round(bigBlind * ([0.1, 0.5, 1, 5, 10, 50, 100].find((x) => (turn.maxRaiseTo - turn.minRaiseTo) / bigBlind / x <= 120) || 500)))
/** The amount on the slider: a round number, but never less than the least or more than the most. */
export const snap = (chips, turn, bigBlind) => { const step = stepOf(turn, bigBlind); return Math.min(turn.maxRaiseTo, Math.max(turn.minRaiseTo, Math.round(chips / step) * step)) }
/** Chips as they stand in the field: "7.5" */
export const inField = (chips, bigBlind) => (Math.round(chips / bigBlind * 10 + 1e-9) / 10).toFixed(1)
/** The number from the field in chips. The least and the most are shown rounded, but they mean exactly these amounts. null: no number, too little or too much. */
export function chipsOf(text, turn, bigBlind) {
  const x = String(text).trim() === '' ? NaN : Number(text); if (!Number.isFinite(x)) return null
  const chips = [turn.minRaiseTo, turn.maxRaiseTo].find((edge) => Math.abs(x - Number(inField(edge, bigBlind))) < 0.0499) ?? Math.round(x * bigBlind)
  return chips >= turn.minRaiseTo && chips <= turn.maxRaiseTo ? chips : null
}

const ORIGIN = ['Calculated by', 'Based on', 'Risk', 'Adjusted to']
const CALM = 400      // ms. A press so soon after the last one belongs to a double click, not to the next turn
const SEEN = 300      // ms. Nobody can have seen a turn that is younger: the press was meant for what was there before
const READ = 4000      // ms. Time to read why the last press did not count, when the next turn is there already
const upper = (text) => text[0].toUpperCase() + text.slice(1)

/** online(): is there a connection to the app? replay(hand): shows a finished hand step by step */
export function createSeat({ online, replay }) {
  let table = {}, session = {}, turn = null, key = '', sent = null, calm = 0, amount = null, told = 0, wanted = null, last = null

  // ---- the parts

  const button = (word, name, letter, busy, run) => { const say = el('span', { class: 'say' }, word), node = el('button', { type: 'button', class: 'btn move ' + name, 'data-busy': busy, 'aria-keyshortcuts': letter, disabled: true, onclick: () => run(node) }, say, letter && el('kbd', { 'aria-hidden': 'true' }, letter)); return { node, say } }
  const title = el('b'), facts = el('span'), problem = el('p', { class: 'problem', id: 'move-problem', role: 'alert', hidden: true })
  const ask = el('button', { type: 'button', class: 'btn', 'data-busy': 'Asking the solver', disabled: true, onclick: () => askSolver() }, el('span', { class: 'say' }, 'What would the solver do?'))
  const fold = button('Fold', 'fold', 'F', 'Folding', (b) => move('fold', 0, b)), call = button('Check', 'call', 'C', 'Sending', (b) => move(turn && turn.canCheck ? 'check' : 'call', 0, b))
  const raise = button('Raise', 'raise', null, 'Sending', (b) => raiseNow(b)), allIn = button('All-in', 'all-in', null, 'Sending', (b) => move('raise', turn && turn.maxRaiseTo, b))
  const parts = el('span', { class: 'of', 'aria-hidden': 'true' }, 'Part of the pot'), sizeRow = el('div', { class: 'sizes', role: 'group', 'aria-label': 'Raise to' }), sizes = el('div', { class: 'size-list' }), fieldName = el('span', { class: 'sr' }, 'Raise to, in big blinds'), field = el('input', { type: 'number', id: 'move-amount', step: 'any', inputmode: 'decimal', 'aria-describedby': 'move-problem', 'aria-keyshortcuts': 'R' }), slide = el('input', { type: 'range', id: 'move-slide', step: 'any', 'aria-label': 'Raise to' })
  sizeRow.append(parts, sizes); const amounts = el('div', { class: 'amounts' }, sizeRow, el('label', { class: 'own' }, el('kbd', { 'aria-hidden': 'true' }, 'R'), fieldName, field, 'BB'), slide)
  const bar = el('section', { class: 'seat-bar', 'aria-label': 'Your seat', hidden: true }, el('div', { class: 'move-head' }, el('div', {}, el('p', { role: 'status' }, title, ' ', facts), problem), ask), el('div', { class: 'moves' }, fold.node, call.node, raise.node, allIn.node), amounts)

  const helpTitle = el('h2'), helpText = el('p', { class: 'hint' }), helpChoices = new Choices(), helpFacts = new Facts(...ORIGIN), help = el('section', { 'aria-label': 'What the solver would do', 'aria-live': 'polite', hidden: true }, helpTitle, helpText, helpChoices.node, helpFacts.node)
  const seenTitle = el('h2'), seenText = el('p'), seenList = el('ul', { class: 'seen' }), again = el('button', { type: 'button', class: 'btn', onclick: () => replay({ session: last.session, table: last.table, hand: last.hand }) }, 'Look at this hand again')
  const seen = el('section', { 'aria-label': 'Your decisions', hidden: true }, seenTitle, seenText, seenList, el('p', { class: 'hint' }, 'All of this is an estimate. The solver knew only what you knew, not the cards of the others.'), el('div', { class: 'row' }, again))

  // ---- what the user can do now

  const live = () => !!turn && online() && session.state === 'running' && table.status === 'your-turn' && sent !== key && performance.now() >= calm
  const room = () => !!turn && turn.canRaise === true && turn.minRaiseTo < turn.maxRaiseTo      // more than one amount is possible
  const isBet = () => !!turn && !turn.currentBet
  const offered = () => arr(turn.sizes).map(obj).filter((x) => num(x.to) !== null && x.to < turn.maxRaiseTo)      // all-in has a button of its own
  /** After the flop there are up to ten sizes, so the button shows only its part of the pot. The full words follow for the mouse and for screen readers. */
  function sizeButton(x) {
    const word = str(x.label, inField(x.to, table.bb) + BB).replace(' %', '%'), amount = bb(x.to, table.bb) + BB, name = num(x.percent) === null ? null : x.percent + '%: ' + (isBet() ? 'bet ' + amount + ', ' + word : 'raise to ' + amount + ', the call plus ' + word)
    return { node: el('button', { type: 'button', class: 'btn', title: name, 'aria-label': name, onclick: () => set(x.to) }, name ? x.percent + '%' : word) }
  }
  const callsAll = () => !!turn && !turn.canCheck && turn.callAmount >= obj(arr(table.seats)[table.you]).stack
  /** A sentence about the last press takes the place of the usual words until something else is pressed or the turn is over. at: when it was told, if it is news for the next turn, too */
  function say(text, at = 0) { told = text ? at : 0; put(problem, text); show(problem, !!text); show(facts, !text); if (!text) attr(field, 'aria-invalid', null) }
  /** The same beside another turn than the one it is about: there it goes by itself, because it hides the pot and the amount to call. */
  function brief(text, at) { say(text, at); if (text) setTimeout(() => { if (told === at) say('') }, READ) }

  /** Asks the app for something in this turn. A refusal because another window has just paused the game needs no words: the bar says so itself, and words would still stand there when it goes on. tell(text, code) */
  function request(button, path, body, tell) {
    let code = ''
    return press(button, async () => { try { await post(path, body); return true } catch (e) { code = e.code; throw e } }, (text) => { if (code !== 'not-playing') tell(text, code) })
  }
  async function move(type, chips, pressed) {
    if (!live()) return
    const mine = sent = key, body = { table: table.id, hand: turn.hand, revision: turn.revision, type, amount: chips }
    calm = performance.now() + CALM; setTimeout(draw, CALM + 10)
    const work = request(pressed, '/api/table/act', body, (text, code) => {
      const now = performance.now(), late = code === 'not-your-turn'      // another window was faster: this turn is over, and the next one is no place for such a refusal
      if (key === mine) say(text, late ? 0 : now); else if (!late) brief(text, now)
    }); draw()
    if (!await work && sent === mine) sent = null      // refused: the turn is still there
    draw()
  }
  /** The button "Raise" and the Enter key never go all-in: that has a button of its own. */
  function raiseNow(pressed) { if (!live() || !room()) return; if (amount === null) wrong(); else if (amount < turn.maxRaiseTo) move('raise', amount, pressed); else allIn.node.focus() }
  function wrong() { say('Please enter an amount from ' + inField(turn.minRaiseTo, table.bb) + ' to ' + inField(turn.maxRaiseTo, table.bb) + ' BB.'); attr(field, 'aria-invalid', 'true') }
  /** In a narrow window the answer stands below the buttons, so the page goes there. */
  async function askSolver() { const mine = key; await request(ask, '/api/table/hint', { table: table.id, hand: turn.hand, revision: turn.revision }, (text) => { if (key === mine) say(text) }); wanted = mine; reveal() }
  function reveal() { if (wanted === key && !help.hidden && obj(turn && turn.hint).state === 'ready') { wanted = null; help.scrollIntoView({ block: 'nearest' }) } }

  // ---- the amount: size buttons, field and slider always show the same

  /** typing: the text in the field is left alone */
  function set(chips, typing = false) {
    amount = chips; say('')
    if (chips !== null) { if (!typing) field.value = inField(chips, table.bb); slide.value = chips; attr(slide, 'aria-valuetext', bb(chips, table.bb) + ' big blinds'); if (chips >= turn.maxRaiseTo) say('That would be all your chips. Use the button "All-in" for it.') }
    draw()
  }
  comma(field, () => room() && turn.maxRaiseTo >= 1000 * table.bb)
  field.addEventListener('input', () => { if (room()) set(chipsOf(field.value, turn, table.bb), true) })
  field.addEventListener('change', () => { if (!room()) return; if (amount === null) wrong(); else field.value = inField(amount, table.bb) })
  slide.addEventListener('input', () => { if (room()) set(snap(Number(slide.value), turn, table.bb)) })
  slide.addEventListener('keydown', (e) => {
    const steps = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10, Home: -1e6, End: 1e6 }[e.key]
    if (steps && room()) { e.preventDefault(); set(snap((amount ?? turn.minRaiseTo) + steps * stepOf(turn, table.bb), turn, table.bb)) }
  })
  for (const part of [field, slide]) part.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); raiseNow(raise.node) } })

  // ---- keys: F fold, C check or call, R the amount of a raise, but only while nothing else could want these letters

  const WRITES = 'input:not([type=radio], [type=checkbox], [type=range]), select, textarea'
  document.addEventListener('keydown', (e) => {
    const letter = e.key.toLowerCase()
    if (!['f', 'c', 'r'].includes(letter) || e.ctrlKey || e.altKey || e.metaKey || e.repeat || e.isComposing || !bar.offsetParent || !$('leave-box').hidden || e.target.closest?.(WRITES) || !live()) return
    e.preventDefault()
    if (letter === 'r') { if (room()) { field.focus(); field.select() } }
    else if (letter === 'f') { if (!turn.canCheck) move('fold', 0, fold.node) }
    else if (callsAll()) { say('This call takes all your chips. Press Enter if you want it.'); call.node.focus() }
    else move(turn.canCheck ? 'check' : 'call', 0, call.node)
  })

  // ---- drawing

  /** [headline, more words] for the line above the buttons */
  function words() {
    const me = obj(arr(table.seats)[table.you]), size = table.bb
    if (!online()) return ['No connection', 'The buttons come back as soon as the app answers again.']
    if (session.state === 'emergency') return ['Emergency stop', 'Nothing is being played.']
    if (table.held) return ['This table is on hold', '']
    if (session.state === 'paused') return ['Paused', 'Press Resume to go on.']
    if (turn) return ['Your turn', (turn.canCheck ? 'Checking is free.' : bb(turn.callAmount, size) + BB + ' to call.') + ' The pot is ' + bb(turn.pot, size) + BB + '.']
    const hand = str(obj(table.result).text) && obj(table.result).text + '.', x = myPlace(table), won = champion(table)      // x: the user is out of the tournament, or has won it
    if (x) return [outcome(x), [!me.out && hand, won ? (won.you ? '' : happened(won) + '. ') + 'A new tournament starts.' : me.out && 'The others play on until one player has all the chips. Then a new tournament starts.'].filter(Boolean).join(' ')]
    if (table.result) return ['The hand is over', hand]
    return [me.folded ? 'You folded' : me.allIn ? 'You are all-in' : 'Please wait', stateOf(table)[1] + '.']
  }
  function draw() {
    const on = live(), more = room(), size = table.bb, [head, rest] = words(), bet = isBet(), fits = more && amount !== null && amount < turn.maxRaiseTo, free = !turn || turn.canCheck
    put(title, head); put(facts, rest); attr(bar, 'data-turn', !!turn)
    able(fold.node, on && !free); attr(fold.node, 'title', turn && free ? 'Checking is free, so there is no need to fold.' : null)
    able(call.node, on); put(call.say, free ? 'Check' : (callsAll() ? 'Call all-in, ' : 'Call ') + bb(turn.callAmount, size) + BB)
    able(raise.node, on && fits); put(raise.say, fits ? (bet ? 'Bet ' : 'Raise to ') + bb(amount, size) + BB : bet ? 'Bet' : 'Raise')
    able(allIn.node, on && turn.canRaise === true); put(allIn.say, turn && turn.canRaise ? 'All-in ' + bb(turn.maxRaiseTo, size) + BB : 'All-in')
    attr(amounts, 'data-empty', !more); able(field, on && more); able(slide, on && more)
    const list = more ? offered() : []; attr(sizeRow, 'data-parts', list.some((x) => num(x.percent) !== null)); keyed(sizes, list, (x) => key + x.to, sizeButton, (v, x) => { able(v.node, on); attr(v.node, 'aria-pressed', String(x.to === amount)) })
    const now = turn && obj(turn.hint).state ? turn.hint : null; able(ask, on && (!now || now.state === 'failed'))
    show(help, !!now); if (now) drawHelp(now, size)
    drawReview(!!now)
  }
  /** Who sits where in this hand. After the next deal the players have other positions, so the names of a finished hand are kept with it. */
  const positions = () => arr(table.seats).map((s) => str(obj(s).position)), namer = (names) => (seat) => arr(names)[seat] || 'Seat ' + (seat + 1)
  function drawHelp(now, size) {
    const ready = now.state === 'ready', choices = arr(now.choices).map(obj).map((c) => ({ ...c, chosen: c.type === now.type && (c.amount || 0) === (now.amount || 0) }))
    put(helpTitle, ready ? 'The solver would ' + wouldDo(now, size, now.type === 'raise' && now.amount >= turn.maxRaiseTo, isBet()) : 'What would the solver do?')
    put(helpText, ready ? 'It takes this most often here. It sees only what you see, and its numbers are estimates.' : now.state === 'asking' ? 'The solver is thinking. It estimates what each choice is worth.' : str(now.text, 'The solver could not answer. Please try again.'))
    show(helpChoices.node, ready); show(helpFacts.node, ready); if (!ready) return
    helpFacts.origin(now, namer(positions())); helpChoices.update({ id: key, street: table.street, choices, evUnit: now.evUnit, learned: now.learned }, table, { allInAt: turn.maxRaiseTo, word: 'taken most often' })
  }
  function drawReview(covered) {
    const waits = !!table.result && !table.review && table.hand !== obj(last).hand && acted() > 0
    show(seen, !covered && (waits || !!last)); if (seen.hidden) return
    put(seenTitle, 'Your decisions in hand ' + (waits ? table.hand : last.hand)); show(seenList, !waits); show(again, !waits)
    if (waits) { put(seenText, 'The solver is looking at them.'); return }
    const { list, session: id, hand, bb: size } = last, lost = list.reduce((sum, x) => sum + lossOf(x), 0), missing = last.count - list.length
    put(seenText, [list.length && (lost < 0.005 ? list.some((x) => num(x.loss) >= 0.005) ? 'The solver saw nothing that is clearly better.' : 'The solver saw nothing better.' : 'Estimated loss in this hand: ' + two(lost) + (list.some((x) => x.evUnit === 'prize') ? '% of the prizes.' : BB + '.')), missing > 0 && 'The solver did not answer in time for ' + missing + ' of ' + last.count + '.'].filter(Boolean).join(' '))
    keyed(seenList, list, (x) => [id, hand, x.n].join(), () => {
      const what = el('b'), think = el('span'), choices = new Choices(), facts = new Facts(...ORIGIN); return { node: el('li', {}, el('details', {}, el('summary', {}, what, ' ', think), choices.node, facts.node)), what, think, choices, facts }
    }, (v, x) => {
      put(v.what, upper(STREET[x.street] || 'in this hand') + ': you ' + wouldDo(x, size, x.allIn === true, unbet(x)) + '.'); put(v.think, verdict(x, size)); v.facts.origin(x, namer(last.names))
      v.choices.update({ ...x, bb: size, choices: arr(x.choices).map((c) => ({ ...obj(c), chosen: obj(c).yours === true })) }, table, { word: 'your choice' })
    })
  }

  /** How often the user has acted in this hand */
  const acted = () => arr(table.actions).filter((a) => obj(a).seat === table.you).length
  /** The app forgets the decisions of a hand when the next one is dealt. The page keeps them until there are newer ones. */
  function keep() {
    if (last && (last.session !== session.id || last.table !== table.id)) last = null
    if (!Array.isArray(table.review)) return
    const list = table.review.map((x, n) => ({ ...obj(x), n })), text = JSON.stringify(list)
    if (!last || last.text !== text) last = { session: session.id, table: table.id, hand: table.result ? table.hand : table.hand - 1, bb: table.bb, list, text, names: table.result ? positions() : [], count: table.result ? acted() : list.length }
  }

  return {
    bar, sides: [help, seen],
    /** Esc while an amount is being chosen only leaves the field. */
    close() { const had = document.activeElement; if (had !== field && had !== slide) return false; had.blur(); return true },
    update(t, s) {
      table = t; session = s; turn = t.turn && !t.held ? obj(t.turn) : null
      const now = turn ? [s.id, t.id, turn.hand, turn.revision].join() : ''
      if (now !== key) {
        key = now; if (turn) { calm = Math.max(calm, performance.now() + SEEN); setTimeout(draw, SEEN + 10) }
        const at = told, text = at && performance.now() - at < 1000 ? problem.textContent : ''      // what was told a moment ago stays for the next turn
        if (room()) {
          const word = isBet() ? 'Bet' : 'Raise to'; put(fieldName, word + ', in big blinds'); attr(slide, 'aria-label', word); attr(sizeRow, 'aria-label', word)
          attr(field, 'min', inField(turn.minRaiseTo, t.bb)); attr(field, 'max', inField(turn.maxRaiseTo, t.bb)); attr(slide, 'min', turn.minRaiseTo); attr(slide, 'max', turn.maxRaiseTo)
          const list = offered(); set((list.find((x) => x.percent === 33) ?? list[0])?.to ?? turn.minRaiseTo)      // a third of the pot, as before there were smaller ones
        }
        brief(text, at)
      }
      keep(); show(bar, num(t.you) !== null && s.state !== 'stopped'); draw(); reveal()
    },
  }
}
