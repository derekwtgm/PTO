// One finished hand step by step: the table with every card that is known, the buttons of a player, and for the step on the
// table the decision behind it and what has happened so far. There can be more than one player on the page: the page History
// has one and the study library has one. Only the one that can be seen plays and hears the arrow keys.
import { DASH, obj, arr, str, el, icon, setIcon, put, attr, show } from './kit.js'
import { DecisionView } from './decision.js'
import { TableView, Story, fitted, stakes } from './table.js'

const STEP_MS = 1500      // how long a step is shown while the hand plays by itself

/** What stands in the place of the values at a step without a decision: [headline, sentence] */
export function without(frame) {
  const f = obj(frame), acted = arr(f.actions).length
  if (f.status === 'result') return ['The hand is over', str(obj(f.result).text, 'It has no winner') + '.']
  if (f.status === 'dealing') return acted ? ['No more decisions', 'Nobody can bet any more, so the missing cards are dealt.'] : ['The hand begins', 'The next step shows the first action and what the solver thought about it.']
  return ['No values for this step', 'What the solver thought here was not kept.']
}

/**
 * id: the ids of the buttons begin with it, so every player needs its own. other(way): "Previous hand" or "Next hand" was pressed, way is
 * 'previous' or 'next'. stepped(frame, at): another step is on the table. silent(frame): [headline, sentence] for a step without a decision.
 * Returns { node: the table with its buttons, decision and story: two sections to put beside it, hand, at, set(hand), go(step), reach({ previous, next }), show(yes), stop() }.
 * A hand is { title, frames, label } and whatever else the caller wants to find there again. label: stands on the table in the place of its number and that of the hand.
 */
export function createPlayer({ id, other = () => {}, stepped = () => {}, silent = without }) {
  let hand = null, at = 0, timer = null, visible = false, told = null      // told: the step that stepped() has heard of
  const view = new TableView({ foot: false }), stage = el('div', { class: 'detail-stage' }, view.node), fit = fitted(stage, view), title = el('h2'), note = el('p', { class: 'note', role: 'status' }), step = el('p', { class: 'hint' })
  const button = (what, name, drawing, run, about, after) => el('button', { type: 'button', class: 'btn' + (after ? ' after' : ''), id: id + '-' + what, title: about || null, onclick: run }, icon(drawing), el('span', {}, name))      // after: the arrow stands behind the word
  const earlier = button('earlier', 'Previous hand', 'back', () => other('previous')), later = button('later', 'Next hand', 'next', () => other('next'), null, true)
  const first = button('first', 'First', 'first', () => go(0), 'To the beginning of the hand'), back = button('back', 'Back', 'back', () => go(at - 1), 'One step back. Key: arrow left'), play = button('play', 'Play', 'start', () => (timer ? stop() : begin()), 'One step after the other')
  const next = button('next', 'Next', 'next', () => go(at + 1), 'One step on. Key: arrow right', true), end = button('last', 'Last', 'last', () => go(Infinity), 'To the end of the hand', true)
  const node = el('section', { class: 'player', 'aria-label': 'The hand step by step', hidden: true }, el('div', { class: 'player-head' }, earlier, title, later), stage, el('div', { class: 'player-bar' }, el('div', {}, note, step), el('div', { class: 'steps', role: 'group', 'aria-label': 'Steps of the hand' }, first, back, play, next, end)))
  const thought = new DecisionView(), bets = el('p', { class: 'tour' }), acts = new Story(), decision = el('section', { 'aria-label': 'The decision of this step', hidden: true }, thought.node), story = el('section', { 'aria-label': 'The hand so far', hidden: true }, bets, el('h3', {}, 'What happened so far'), acts.node)

  const lastStep = () => hand.frames.length - 1
  function go(to) { if (!hand) return; stop(); at = Math.max(0, Math.min(to, lastStep())); draw() }
  function stop() { clearInterval(timer); timer = null; if (hand) draw() }
  function begin() { if (at === lastStep()) at = 0; timer = setInterval(() => { if (++at === lastStep()) stop(); else draw() }, STEP_MS); draw() }
  /** A button that cannot be used now only looks so: if it were switched off, the keyboard would lose its place. */
  const can = (button, yes) => attr(button, 'aria-disabled', yes ? null : 'true')

  function draw() {
    for (const part of [node, decision, story]) show(part, !!hand)
    if (!hand) return
    const frame = obj(hand.frames[at])
    put(title, hand.title); view.update(frame, { showCards: true, label: hand.label }); attr(node, 'data-titled', !!hand.label); fit(); put(note, str(frame.note, DASH)); put(step, 'Step ' + (at + 1) + ' of ' + hand.frames.length)
    can(first, at > 0); can(back, at > 0); can(next, at < lastStep()); can(end, at < lastStep()); setIcon(play.firstChild, timer ? 'pause' : 'start'); put(play.lastChild, timer ? 'Pause' : 'Play')
    thought.update(frame.decision, frame, ...silent(frame)); put(bets, stakes(frame) + '.'); acts.update(frame)
    if (told !== frame) { told = frame; stepped(frame, at) }
  }
  document.addEventListener('keydown', (e) => {
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1 }[e.key]
    if (to === undefined || e.defaultPrevented || !visible || !hand || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.target.closest('input, select, textarea, [role=tab], [role=grid]')) return
    e.preventDefault(); go(to)
  })

  return {
    node, decision, story, go, stop,
    get hand() { return hand }, get at() { return at },
    /** Another hand, from its first step on; null: none. */
    set(next) { clearInterval(timer); timer = null; hand = next; at = 0; told = null; draw() },
    /** Are there hands before and after this one? */
    reach({ previous, next }) { can(earlier, previous); can(later, next) },
    /** Can this player be seen? */
    show(yes) { visible = yes; if (!yes) stop() },
  }
}
