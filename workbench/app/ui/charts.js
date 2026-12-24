// A line chart over the last minutes: thin lines, one axis, a hair line that finds the nearest moment (mouse or arrow
// keys), the limit as a dashed line, and the same numbers as a table.
import { DASH, arr, num, el, svg, put, attr, show, whole } from './kit.js'

let count = 0

/**
 * o: {title, about, series: [{key, name, color}], unit: 'ms' | '%', top, ticks, limit: {value, name}, height (rem)}
 * update(values: {key: [numbers or null]}, everyMs)
 */
export class LineChart {
  constructor(o) {
    this.o = o; this.id = 'chart-' + ++count; this.values = {}; this.every = 2000; this.at = null
    this.now = el('span', { class: 'chart-now' })
    const legend = o.series.length > 1 ? el('ul', { class: 'legend' }, o.series.map((s) => { const v = el('b'); (this.legend ||= {})[s.key] = v; const line = el('i'); line.style.background = s.color; return el('li', {}, line, el('span', {}, s.name), v) })) : null
    this.svg = svg('svg', { class: 'plot', role: 'img', tabindex: '0', 'aria-labelledby': this.id + '-t', 'aria-describedby': this.id + '-d' })
    this.grid = svg('g'); this.lines = svg('g'); this.marks = svg('g'); this.svg.append(this.grid, this.lines, this.marks)
    this.tip = el('div', { class: 'tip', hidden: true }); this.words = el('p', { class: 'sr', id: this.id + '-d' }); this.empty = el('p', { class: 'chart-empty' }, 'Nothing measured yet.')
    this.box = el('div', { class: 'plot-box' }, this.svg, this.words, this.empty, this.tip); if (o.height) this.box.style.height = o.height + 'rem'
    this.table = el('table', { class: 'data' }); this.details = el('details', { class: 'as-table' }, el('summary', {}, 'Show as numbers'), el('div', { class: 'scroll' }, this.table))
    this.details.addEventListener('toggle', () => this.fillTable())
    this.node = el('figure', { class: 'chart' }, el('figcaption', {}, el('h3', { id: this.id + '-t' }, o.title), o.series.length > 1 ? null : this.now, o.about ? el('p', { class: 'hint' }, o.about) : null), legend, this.box, this.details)
    this.svg.addEventListener('pointermove', (e) => this.find(e)); this.svg.addEventListener('pointerleave', () => { if (document.activeElement !== this.svg) this.point(null) })
    this.svg.addEventListener('blur', () => this.point(null))
    this.svg.addEventListener('focus', () => { if (this.at === null && this.svg.matches(':focus-visible')) this.point(this.length() - 1) })
    this.svg.addEventListener('keydown', (e) => {
      const n = this.length(), go = { ArrowLeft: -1, ArrowRight: 1, PageUp: -15, PageDown: 15, Home: -n, End: n }[e.key]
      if (!go || !n) return
      e.preventDefault(); this.point(Math.max(0, Math.min(n - 1, (this.at ?? n - 1) + go)))
    })
    new ResizeObserver(() => this.draw()).observe(this.box)
  }

  length() { return Math.max(0, ...this.o.series.map((s) => arr(this.values[s.key]).length)) }
  text(x) { const n = num(x); return n === null ? DASH : whole(n) + (this.o.unit === '%' ? '%' : ' ' + this.o.unit) }
  /** How long ago point i was. */
  ago(i) { const s = Math.round((this.length() - 1 - i) * this.every / 1000); return s === 0 ? 'now' : s < 60 ? s + ' s ago' : Math.floor(s / 60) + ' min' + (s % 60 ? ' ' + s % 60 + ' s' : '') + ' ago' }

  update(values, everyMs) {
    this.values = values; this.every = num(everyMs) || 2000
    // the app sends five states a second, but a new measurement only every two seconds
    const key = [this.every, ...this.o.series.map((s) => arr(values[s.key]).join())].join('|')
    if (key === this.shown) return
    this.shown = key
    const last = this.o.series.map((s) => num(arr(values[s.key]).at(-1)))
    if (this.legend) this.o.series.forEach((s, i) => put(this.legend[s.key], last[i] === null ? '' : this.text(last[i]))); else put(this.now, last[0] === null ? '' : this.text(last[0]))
    put(this.words, this.o.series.map((s, i) => { const seen = arr(values[s.key]).filter((x) => num(x) !== null); return s.name + ': ' + (seen.length ? 'now ' + this.text(last[i]) + ', highest ' + this.text(Math.max(...seen)) : 'nothing measured') }).join('. ') + (this.o.limit ? '. ' + this.o.limit.name + '.' : ''))
    this.draw(); if (this.details.open) this.fillTable()
  }

  draw() {
    const w = this.box.clientWidth, h = this.box.clientHeight, n = this.length(), o = this.o
    if (!w || !h) return
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), size = 0.75 * rem, seen = o.series.flatMap((s) => arr(this.values[s.key])).filter((x) => num(x) !== null)
    show(this.empty, !seen.length)
    // the axis grows only when a value does not fit; the limit always stays visible
    let top = o.top, ticks = o.ticks
    const high = seen.length ? Math.max(...seen) : 0
    if (high > top) { const step = [500, 1000, 2000, 5000, 10000].find((s) => high / s <= 4) || Math.ceil(high / 4000) * 1000; top = Math.ceil(high / step) * step; ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step) }
    const left = 0.2 * rem + size * (0.62 * Math.max(...ticks.map((t) => whole(t).length)) + (o.unit === '%' ? 1 : 0)), right = w - 0.6 * rem, up = 0.8 * rem, down = h - 1.5 * rem, span = 150
    Object.assign(this, { X: (i) => left + 0.4 * rem + (right - left - 0.4 * rem) * (span - n + i) / (span - 1), Y: (v) => down - (down - up) * Math.min(v, top) / top })
    attr(this.svg, 'viewBox', '0 0 ' + w + ' ' + h); attr(this.svg, 'width', w); attr(this.svg, 'height', h)
    const label = (x, y, words, anchor) => { const t = svg('text', { x, y, 'text-anchor': anchor, 'font-size': size }); t.textContent = words; return t }, key = [w, h, top, this.every].join()
    if (key !== this.drawn) {
      this.drawn = key
      const minute = 60000 / this.every, times = [0, 1, 2, 3, 4].map((m) => ({ m, x: this.X(n - 1 - m * minute) })).filter((t) => t.x >= left + 0.4 * rem)
      this.grid.replaceChildren(...ticks.flatMap((t) => [svg('line', { class: t === 0 ? 'base' : 'rule', x1: left + 0.4 * rem, x2: right, y1: this.Y(t), y2: this.Y(t) }), label(left, this.Y(t) + size * 0.35, whole(t) + (o.unit === '%' ? '%' : ''), 'end')]),
        ...times.map((t) => label(t.x, h - 0.25 * rem, t.m === 0 ? 'now' : t.m + ' min ago', t.m === 0 ? 'end' : 'middle')),
        ...(o.limit ? [svg('line', { class: 'limit', x1: left + 0.4 * rem, x2: right, y1: this.Y(o.limit.value), y2: this.Y(o.limit.value) }), label(right, this.Y(o.limit.value) - 0.4 * rem, o.limit.name, 'end')] : []))
    }
    this.lines.replaceChildren(...o.series.flatMap((s) => {
      const v = arr(this.values[s.key]), out = []
      let d = '', open = false
      v.forEach((x, i) => { if (num(x) === null) { open = false; return } d += (open ? 'L' : 'M') + this.X(i).toFixed(1) + ' ' + this.Y(x).toFixed(1); open = true })
      if (o.series.length === 1 && d) { const parts = d.split('M').slice(1); for (const p of parts) { const xs = p.split('L').map((q) => q.split(' ')[0]); const area = svg('path', { d: 'M' + p + 'L' + xs[xs.length - 1] + ' ' + this.Y(0) + 'L' + xs[0] + ' ' + this.Y(0) + 'Z' }); area.style.fill = s.color; area.classList.add('wash'); out.push(area) } }
      if (d) { const line = svg('path', { d, class: 'line' }); line.style.stroke = s.color; out.push(line) }
      const end = v.length - 1; if (num(v[end]) !== null) { const dot = svg('circle', { class: 'dot', cx: this.X(end), cy: this.Y(v[end]), r: 4 }); dot.style.fill = s.color; out.push(dot) }
      return out
    }))
    if (this.at !== null) this.point(Math.min(this.at, n - 1))
  }

  find(e) {
    const n = this.length(); if (!n || !this.X) return
    const x = e.clientX - this.svg.getBoundingClientRect().left, step = this.X(1) - this.X(0)
    this.point(Math.max(0, Math.min(n - 1, Math.round((x - this.X(0)) / step))))
  }

  point(i) {
    this.at = i
    if (i === null || i < 0 || !this.X) { this.at = null; this.marks.replaceChildren(); show(this.tip, false); return }
    const o = this.o, h = this.box.clientHeight, w = this.box.clientWidth, rem = parseFloat(getComputedStyle(document.documentElement).fontSize), x = this.X(i)
    const rows = o.series.map((s) => ({ s, v: num(arr(this.values[s.key])[i]) }))
    this.marks.replaceChildren(svg('line', { class: 'cross', x1: x, x2: x, y1: 0.8 * rem, y2: h - 1.5 * rem }), ...rows.filter((r) => r.v !== null).map((r) => { const dot = svg('circle', { class: 'dot', cx: x, cy: this.Y(r.v), r: 4.5 }); dot.style.fill = r.s.color; return dot }))
    this.tip.replaceChildren(el('p', {}, this.ago(i)), ...rows.map((r) => { const line = el('i'); line.style.background = r.s.color; return el('p', {}, line, el('b', {}, this.text(r.v)), ' ' + r.s.name.toLowerCase()) }), ...(o.limit ? [el('p', {}, o.limit.name)] : []))
    show(this.tip, true)
    const half = this.tip.offsetWidth; this.tip.style.left = Math.max(0, Math.min(w - half, x + (x > w / 2 ? -half - 12 : 12))) + 'px'
    if (document.activeElement === this.svg) put(this.words, this.ago(i) + ': ' + rows.map((r) => r.s.name + ' ' + this.text(r.v)).join(', '))
  }

  fillTable() {
    if (!this.details.open) return
    const n = this.length(), step = 5, rows = []
    for (let i = n - 1; i >= 0; i -= step) rows.push(el('tr', {}, el('th', { scope: 'row' }, this.ago(i)), this.o.series.map((s) => el('td', {}, this.text(arr(this.values[s.key])[i])))))
    this.table.replaceChildren(el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'When'), this.o.series.map((s) => el('th', { scope: 'col' }, s.name)))), el('tbody', {}, rows))
  }
}

