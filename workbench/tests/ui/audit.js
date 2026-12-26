'use strict'
// Runs inside the page and looks at it like a strict reader: is anything cut off, does anything lie on top of something
// else, does the page scroll sideways, can every word be read against its background, has every control a name?
// Returns a list of sentences, empty when everything is fine.
module.exports = function audit({ contrast = 4.5 } = {}) {
  const out = [], W = document.documentElement.clientWidth, H = innerHeight
  const label = (n) => { const e = n.nodeType === 3 ? n.parentElement : n, words = (n.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50), box = e.closest('[id]'); return e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().replace(/\s+/g, '.') : '') + (box ? ' in #' + box.id : '') + ' "' + words + '"' }
  const rect = (r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom }), meet = (a, b) => ({ l: Math.max(a.l, b.l), t: Math.max(a.t, b.t), r: Math.min(a.r, b.r), b: Math.min(a.b, b.b) }), empty = (r) => r.r - r.l < 1 || r.b - r.t < 1
  const homes = '.btn, .seat, .you, .card, .message, .panel, .table, .count-box span, .kind span, .seg span, .tip, .popover, td, th, .tag, .pick, .count, .stepper li, .hand, .open, .chip, .combo, select'      // .you: the small sign that sits on the edge of the user's seat
  const named = document.querySelector('.brand h1'), unseen = named && getComputedStyle(named).clipPath !== 'none'      // in a narrow window the name of the app is there only for screen readers
  const shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }) && !e.closest('.sr, noscript, symbol') && !(unseen && named.contains(e)) && !(e.matches('input[type=radio], .switch input'))
  const layer = (e) => e.closest('.popover, .tip, .away')      // these lie above the page on purpose

  // ---- nothing scrolls sideways
  if (document.documentElement.scrollWidth > W + 1) out.push('the page is ' + document.documentElement.scrollWidth + ' px wide, the window ' + W)
  const page = document.scrollingElement, bar = document.querySelector('.bar')      // only a low window scrolls as a whole, and then the bar sticks to its top
  if (bar && getComputedStyle(bar).position !== 'sticky' && (page.scrollHeight > H + 1 || page.scrollTop)) out.push('the page is ' + page.scrollHeight + ' px high, the window ' + H + ': the bar can slide out of the window')
  for (const e of document.querySelectorAll('main, .scroll, .grid, .detail-side, .story, .notes, .setup, .strip, .bar')) if (shown(e) && e.clientWidth && e.scrollWidth > e.clientWidth + 1) out.push('scrolls sideways (' + e.scrollWidth + ' > ' + e.clientWidth + '): ' + label(e))

  // ---- every seat stands inside its table, also when a line above the table appears or goes away
  for (const e of document.querySelectorAll('.seat')) if (shown(e)) { const a = rect(e.getBoundingClientRect()), b = rect(e.closest('.stage').getBoundingClientRect()); if (a.l < b.l - 2 || a.t < b.t - 2 || a.r > b.r + 2 || a.b > b.b + 2) out.push('a seat outside of its table: ' + label(e)) }

  // ---- what sticks to an edge while the rest scrolls below it (the head of a list, the bar in a low window) hides that rest
  const stuck = [...document.querySelectorAll('body *')].filter((e) => getComputedStyle(e).position === 'sticky' && shown(e)).map((e) => { let home = e.parentElement; while (home && home !== document.body && !/auto|scroll/.test(getComputedStyle(home).overflowY)) home = home.parentElement; return { e, home: home || document.body, box: rect(e.getBoundingClientRect()), low: getComputedStyle(e).top === 'auto' } })
  const free = (e, box) => { for (const s of stuck) if (s.home.contains(e) && !s.e.contains(e) && !e.contains(s.e) && box.l < s.box.r - 1 && box.r > s.box.l + 1 && box.t < s.box.b && box.b > s.box.t && !(e.closest('thead') && s.e.closest('thead'))) box = s.low ? { ...box, b: s.box.t } : { ...box, t: s.box.b }; return box }

  // ---- every piece of text with the area where it can be seen
  const clipsOf = new Map()
  const clips = (e) => {      // the boxes that cut off what stands outside of them
    if (!e || e === document.documentElement) return []
    if (!clipsOf.has(e)) { const s = getComputedStyle(e), rest = clips(e.parentElement); clipsOf.set(e, /auto|scroll|hidden|clip/.test(s.overflowX + s.overflowY) ? [{ e, hard: !/auto|scroll/.test(s.overflowY), box: rect(e.getBoundingClientRect()) }, ...rest] : rest) }
    return clipsOf.get(e)
  }
  const texts = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walk.nextNode()) {
    const n = walk.currentNode, e = n.parentElement
    if (!n.data.trim() || !shown(e) || /^(SCRIPT|STYLE)$/.test(e.tagName)) continue
    const range = document.createRange(); range.selectNodeContents(n)
    const all = rect(range.getBoundingClientRect()); if (empty(all)) continue
    const size = parseFloat(getComputedStyle(e).fontSize)
    let seen = { ...all }
    for (const c of clips(e)) {      // from the inside to the outside; what was scrolled away in a list is not cut off
      if (empty(seen)) break
      if (/^(took|table-hand)$/.test(e.className) && seen.t >= c.box.b - 1) { seen = { l: 0, r: 0, t: 0, b: 0 }; break }      // the time of a decision and the number of a hand are left out as a whole where the words before them need the room
      if (seen.l < c.box.l - 1.5 || seen.r > c.box.r + 1.5) out.push('cut off at the side by ' + label(c.e).slice(0, 60) + ': ' + label(n))
      if (c.hard && (seen.t < c.box.t - 2 || seen.b > c.box.b + 2)) out.push('cut off above or below by ' + label(c.e).slice(0, 60) + ': ' + label(n))
      seen = meet(seen, c.box)
    }
    seen = free(e, seen)
    if (all.l < -1 || all.r > W + 1) out.push('stands outside the window: ' + label(n))
    if (empty(seen)) continue      // scrolled away
    if (size < 9.3) out.push('letters of only ' + size.toFixed(1) + ' px: ' + label(n))
    // text must also stay inside its own button, seat or card; only what scrolls inside of a panel goes on below its edge
    const home = e.closest(homes)
    if (home && !home.contains(e.closest('svg'))) { const b = rect(home.getBoundingClientRect()), high = (all.b - all.t) * 0.22, rolls = clips(e).some((c) => !c.hard && c.e !== home && home.contains(c.e)); if (all.l < b.l - 1 || all.r > b.r + 1 || (!rolls && (all.t + high < b.t - 1 || all.b - high > b.b + 1))) out.push('does not fit into ' + label(home).slice(0, 60) + ': ' + label(n)) }
    // the lines of a paragraph are looked at one by one, without the empty part above and below the letters
    for (const line of range.getClientRects()) { const l = rect(line), high = (l.b - l.t) * 0.22, part = meet({ l: l.l, r: l.r, t: l.t + high, b: l.b - high }, seen); if (!empty(part)) texts.push({ n, e, box: part, layer: layer(e) }) }
  }

  // ---- nothing lies on top of something else
  const seenBox = (e) => free(e, clips(e.parentElement).reduce((r, c) => meet(r, c.box), rect(e.getBoundingClientRect())))
  const boxes = [...document.querySelectorAll('button, input, select, textarea, .seat, .you, .card, .pot, .board, .message, .panel, .chart, .tile, .table, iframe, progress, .seg label, .count-box, .kind, .stepper li, .switch, .strip > div, .plot-box, .checks li')].filter(shown).map((e) => ({ e, box: seenBox(e), layer: layer(e) })).filter((b) => !empty(b.box))
  const over = (a, b, d) => a.l < b.r - d && b.l < a.r - d && a.t < b.b - d && b.t < a.b - d
  for (let i = 0; i < boxes.length; i++) for (let k = i + 1; k < boxes.length; k++) { const a = boxes[i], b = boxes[k]; if (a.layer === b.layer && over(a.box, b.box, 1) && !a.e.contains(b.e) && !b.e.contains(a.e)) out.push('overlap: ' + label(a.e) + ' and ' + label(b.e)) }
  for (let i = 0; i < texts.length; i++) {
    const a = texts[i]
    for (let k = i + 1; k < texts.length; k++) { const b = texts[k]; if (a.n !== b.n && a.layer === b.layer && over(a.box, b.box, 1)) out.push('text on text: ' + label(a.n) + ' and ' + label(b.n)) }
    for (const b of boxes) if (a.layer === b.layer && over(a.box, b.box, 1) && !b.e.contains(a.e) && !(b.e.matches('input') && a.e.contains(b.e))) out.push('text on a box: ' + label(a.n) + ' and ' + label(b.e))
  }

  // ---- contrast of every text with what is really behind it
  const styles = new Map(), look = (e) => { if (!styles.has(e)) { const s = getComputedStyle(e); styles.set(e, { back: s.backgroundColor, ink: e instanceof SVGElement ? s.fill : s.color, opacity: parseFloat(s.opacity) }) } return styles.get(e) }
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1
  const pen = canvas.getContext('2d', { willReadFrequently: true }), known = new Map()
  const colour = (c) => { if (!known.has(c)) { pen.clearRect(0, 0, 1, 1); pen.fillStyle = c; pen.fillRect(0, 0, 1, 1); const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data; known.set(c, [r, g, b, a / 255]) } return known.get(c) }
  const mix = (top, a, under) => [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a))
  const light = (c) => { const v = c.slice(0, 3).map((x) => x / 255).map((x) => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] }
  const chainOf = (e) => { const list = []; for (let x = e; x; x = x.parentElement) list.push(x); return list }
  const done = new Set()
  for (const t of texts) {
    if (done.has(t.n)) continue; done.add(t.n)
    const off = t.e.closest(':disabled, [aria-disabled=true], [inert]') || (t.e.closest('label') && t.e.closest('label').querySelector(':disabled'))      // what cannot be used may be quieter
    const chain = chainOf(t.e), at = document.elementsFromPoint((t.box.l + t.box.r) / 2, (t.box.t + t.box.b) / 2), from = at.indexOf(t.e)
    const behind = from >= 0 ? at.slice(from) : chain      // brothers that lie behind the text count too, for example the felt behind the pot
    // groups with an opacity are mixed as a whole: work from the page upwards along the ancestors
    let back = [10, 14, 22]
    for (const e of [...behind].reverse()) { const c = colour(look(e).back); if (c[3] > 0) back = mix(c, c[3], back) }
    const c = colour(look(t.e).ink), faded = chain.reduce((a, e) => a * look(e).opacity, 1)
    let front = mix(c, c[3], back)
    if (faded < 1) { const holder = chain.find((e) => look(e).opacity < 1); let page = [10, 14, 22]; for (const e of chainOf(holder.parentElement).reverse()) { const b = colour(look(e).back); if (b[3] > 0) page = mix(b, b[3], page) } front = mix(front, faded, page); back = mix(back, faded, page) }
    const [x, y] = [light(front), light(back)].sort((p, q) => q - p), ratio = (x + 0.05) / (y + 0.05)
    if (ratio < (off ? 3 : contrast)) out.push('contrast ' + ratio.toFixed(2) + ': ' + label(t.n))
  }

  // ---- names for everything that can be used; a word beside every lamp
  for (const e of document.querySelectorAll('button, input, select, textarea, summary, iframe, [tabindex="0"], [role=img], progress')) {
    if (!e.checkVisibility()) continue
    const by = (e.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean).map((id) => document.getElementById(id)?.textContent || '').join(' ')
    const words = e.getAttribute('aria-label') || by || [...(e.labels || [])].map((l) => l.textContent).join(' ') || e.textContent || e.title
    if (!words.trim()) out.push('has no name for screen readers: ' + label(e))
  }
  for (const name of ['aria-describedby', 'aria-labelledby', 'aria-controls']) for (const e of document.querySelectorAll('[' + name + ']')) for (const id of e.getAttribute(name).split(/\s+/)) if (!document.getElementById(id)) out.push(name + ' of ' + label(e) + ' points to nothing: ' + id)
  for (const e of document.querySelectorAll('.mark')) if (shown(e) && !e.closest('.brand') && !(e.parentElement.textContent || '').trim()) out.push('a lamp without words: ' + label(e.parentElement))
  // the name of a table is a small button, but a click anywhere on the table does the same
  for (const e of document.querySelectorAll('button:not(.table-name), select, input[type=range], summary, .seg label, .count-box, .kind, .switch')) if (shown(e)) { const r = e.getBoundingClientRect(); if (r.height < 16 || r.width < 24) out.push('too small to hit (' + r.width.toFixed(0) + 'x' + r.height.toFixed(0) + '): ' + label(e)) }
  const ids = [...document.querySelectorAll('[id]')].map((e) => e.id), twice = ids.filter((x, i) => ids.indexOf(x) !== i)
  if (twice.length) out.push('ids used twice: ' + twice.join(', '))
  return [...new Set(out)]
}
