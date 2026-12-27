'use strict'
// The pieces of the reports that are made from results: tables and charts, as HTML and SVG for paper (no script, no mouse). Used by values.js.
const esc = (x) => String(x).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
/** A number as a reader expects it: 1,234.5, a real minus sign, the same number of decimals everywhere. */
const num = (x, decimals = 0) => x === null || x === undefined || !Number.isFinite(x) ? '–' : (x < 0 && Number(x.toFixed(decimals)) !== 0 ? '−' : '') + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
const signed = (x, decimals = 0) => (x > 0 && Number(x.toFixed(decimals)) !== 0 ? '+' : '') + num(x, decimals)
const range = (x, plusMinus, decimals = 0) => signed(x, decimals) + ' ± ' + num(plusMinus, decimals)

/** head: names of the columns. rows: lists of cells, or a text (a heading over the whole width). A cell can be { html }, everything else is escaped. left: so many first columns are text. */
function table({ head, rows, left = 1, className = '' }) {
  const cell = (x) => x !== null && typeof x === 'object' ? x.html : esc(x ?? '–'), side = (i, x) => i < left ? '' : ' class="num' + (typeof x === 'string' && x.length <= 26 ? ' short' : '') + '"'      // short: numbers that must not be cut into two lines
  return '<table class="plain-table ' + className + '"><thead><tr>' + head.map((x, i) => '<th' + side(i) + '>' + cell(x) + '</th>').join('') + '</tr></thead><tbody>' +
    rows.map((r) => typeof r === 'string' ? '<tr class="head"><td colspan="' + head.length + '">' + esc(r) + '</td></tr>' : '<tr>' + r.map((x, i) => '<td' + side(i, x) + '>' + cell(x) + '</td>').join('') + '</tr>').join('') + '</tbody></table>'
}

// Colours of the charts: fixed for each version of the solver, in all reports. Checked for colour-blind readers (dataviz: slots 1 to 3).
const COLOUR = { '5.41': '#257de0', '5.40': '#f47230', '5.39': '#00b894' }, ORDER = ['#257de0', '#f47230', '#00b894'], INK = '#191919', SOFT = '#666666', GRID = '#dddddd'
const nice = (span, steps) => { const raw = span / steps, ten = 10 ** Math.floor(Math.log10(raw)), f = raw / ten; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * ten }
function scale(low, high, steps = 5) { const step = nice(high - low || 1, steps), from = Math.floor(low / step + 1e-9) * step, to = Math.ceil(high / step - 1e-9) * step, ticks = []; for (let x = from; x <= to + step / 2; x += step) ticks.push(Math.abs(x) < step / 1e6 ? 0 : x); return { from, to, ticks, step } }
const text = (x, y, s, more = '') => '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" ' + more + '>' + esc(s) + '</text>'
const frame = (width, height, body, label) => '<svg class="chart" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="' + esc(label).replaceAll('"', '&quot;') + '" font-family="Liberation Sans, Arial, sans-serif" font-size="11" fill="' + INK + '">' + body + '</svg>'
const legend = (names, colours, x, y) => { let at = x; return names.map((name, i) => { const s = '<rect x="' + at + '" y="' + (y - 8) + '" width="10" height="10" rx="2" fill="' + colours[i] + '"/>' + text(at + 14, y + 1, name); at += 26 + name.length * 6; return s }).join('') }

/** Lying bars in groups. groups: [{ name, bars: [{ value, plusMinus }] }] in the order of names; the thin line at the end of a bar is the range of chance. */
function bars({ names, colours = names.map((n, i) => COLOUR[n] || ORDER[i]), groups, unit, decimals = 0, label, width = 660, left = 150 }) {
  const thick = 11, gap = 2, between = 12, top = names.length > 1 ? 30 : 8, right = 74, high = names.length * (thick + gap), all = groups.flatMap((g) => g.bars.filter(Boolean).flatMap((b) => [b.value - (b.plusMinus || 0), b.value + (b.plusMinus || 0)]))
  const s = scale(Math.min(0, ...all), Math.max(0, ...all)), X = (v) => left + (v - s.from) / (s.to - s.from) * (width - left - right), height = top + groups.length * (high + between) + 30, digits = s.step < 1 ? (s.step < 0.1 ? 2 : 1) : s.step % 1 ? 1 : 0; let out = names.length > 1 ? legend(names, colours, left, 12) : ''
  for (const t of s.ticks) out += '<line x1="' + X(t).toFixed(1) + '" x2="' + X(t).toFixed(1) + '" y1="' + top + '" y2="' + (height - 28) + '" stroke="' + (t === 0 ? SOFT : GRID) + '" stroke-width="1"/>' + text(X(t), height - 14, num(t, digits), 'text-anchor="middle" fill="' + SOFT + '"')
  groups.forEach((g, i) => {
    const y0 = top + i * (high + between) + between / 2; out += text(left - 10, y0 + high / 2 + 3, g.name, 'text-anchor="end"')
    g.bars.forEach((b, k) => {
      if (!b) return; const y = y0 + k * (thick + gap), a = X(0), e = X(b.value), w = Math.abs(e - a), r = Math.min(4, w), d = e >= a ? 1 : -1, end = X(b.value + d * (b.plusMinus || 0)), start = X(b.value - d * (b.plusMinus || 0))
      out += '<path d="M' + a.toFixed(1) + ' ' + y + 'H' + (e - d * r).toFixed(1) + 'q' + d * r + ' 0 ' + d * r + ' ' + Math.min(4, thick / 2) + 'V' + (y + thick - Math.min(4, thick / 2)) + 'q0 ' + Math.min(4, thick / 2) + ' ' + -d * r + ' ' + Math.min(4, thick / 2) + 'H' + a.toFixed(1) + 'z" fill="' + colours[k] + '"/>'
      if (b.plusMinus) out += '<line x1="' + start.toFixed(1) + '" x2="' + end.toFixed(1) + '" y1="' + (y + thick / 2) + '" y2="' + (y + thick / 2) + '" stroke="' + INK + '" stroke-width="1"/>'
      out += text((d > 0 ? Math.max(end, start) : Math.min(end, start)) + d * 5, y + thick - 1.5, num(b.value, decimals), 'text-anchor="' + (d > 0 ? 'start' : 'end') + '"')
    })
  })
  return frame(width, height + 4, out + text(width - right, height - 1, unit, 'text-anchor="end" fill="' + SOFT + '"'), label)
}

/** Lines over a number. lines: [{ name, points: [[x, y], …] }]; limit: { value, name } a dashed line. */
function lines({ lines: list, colours = list.map((l, i) => COLOUR[l.name] || ORDER[i]), xName, yName, limit, decimals = 0, label, width = 660, height = 250, from = null, dots = true }) {
  const left = 58, right = 150, top = 24, bottom = 38, all = list.flatMap((l) => l.points), ys = [...all.map((p) => p[1]), ...(limit ? [limit.value] : []), ...(from === null ? [] : [from])], xs = all.map((p) => p[0]), y = scale(Math.min(...ys), Math.max(...ys), 5), x = scale(Math.min(0, ...xs), Math.max(...xs), 6)
  const X = (v) => left + (v - x.from) / (x.to - x.from) * (width - left - right), Y = (v) => height - bottom - (v - y.from) / (y.to - y.from) * (height - top - bottom); let out = text(left, 12, yName, 'fill="' + SOFT + '"') + text(width - right, height - 4, xName, 'text-anchor="end" fill="' + SOFT + '"')
  const digits = (step) => step < 1 ? (step < 0.1 ? 2 : 1) : step % 1 ? 1 : 0
  for (const t of y.ticks) out += '<line x1="' + left + '" x2="' + (width - right) + '" y1="' + Y(t).toFixed(1) + '" y2="' + Y(t).toFixed(1) + '" stroke="' + (t === 0 ? SOFT : GRID) + '" stroke-width="1"/>' + text(left - 6, Y(t) + 4, num(t, digits(y.step)), 'text-anchor="end" fill="' + SOFT + '"')
  for (const t of x.ticks) out += text(X(t), height - bottom + 15, num(t, digits(x.step)), 'text-anchor="middle" fill="' + SOFT + '"')
  if (limit) out += '<line x1="' + left + '" x2="' + (width - right) + '" y1="' + Y(limit.value).toFixed(1) + '" y2="' + Y(limit.value).toFixed(1) + '" stroke="' + SOFT + '" stroke-width="1.5" stroke-dasharray="6 4"/>' + text(width - right + 8, Y(limit.value) + 4, limit.name, 'fill="' + SOFT + '"')
  const ends = list.map((l, i) => ({ i, y: Y(l.points.at(-1)[1]) })).sort((a, b) => a.y - b.y); for (let i = 1; i < ends.length; i++) ends[i].at = Math.max(ends[i].y, (ends[i - 1].at ?? ends[i - 1].y) + 14)
  list.forEach((l, i) => {
    out += '<path d="M' + l.points.map((p) => X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('L') + '" fill="none" stroke="' + colours[i] + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>'
    if (dots && l.points.length <= 30) out += l.points.map((p) => '<circle cx="' + X(p[0]).toFixed(1) + '" cy="' + Y(p[1]).toFixed(1) + '" r="4" fill="' + colours[i] + '" stroke="#fff" stroke-width="2"/>').join('')
    const e = ends.find((k) => k.i === i), at = e.at ?? e.y, px = X(l.points.at(-1)[0]); out += (Math.abs(at - e.y) > 3 && width - right - px < 40 ? '<line x1="' + (px + 6).toFixed(1) + '" y1="' + e.y.toFixed(1) + '" x2="' + (width - right + 6) + '" y2="' + at.toFixed(1) + '" stroke="' + SOFT + '" stroke-width="0.7"/>' : '') + '<circle cx="' + (width - right + 12) + '" cy="' + at.toFixed(1) + '" r="4" fill="' + colours[i] + '"/>' + text(width - right + 20, at + 4, l.name + ': ' + num(l.points.at(-1)[1], decimals))
  })
  return frame(width, height, out, label)
}

module.exports = { esc, num, signed, range, table, bars, lines, COLOUR }
