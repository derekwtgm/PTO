'use strict'
// Makes "User Manual.pdf" from manual.html and the pictures.   node docs/manual/build.js <output.pdf> [--draft]
// Whatever is missing stops the build: a picture, the place of a circle, the numbers of solver/learned541.json. With --draft grey boxes and the @@NAMES@@ stand there instead.
// A page with only a few lines is a sign that something before it has become too long: the PDF is written, but the last line names that page, and the build ends with 1.
// In manual.html an <h2 id="stop"> begins a chapter, <section data-part="Play"> begins a part of the table of contents, and a link without words, <a href="#stop"></a>, becomes "chapter 7" (class="n": only "7").
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process'), { pathToFileURL } = require('node:url')
const { chromium } = require('playwright'), { IDENTITY } = require('../../tools/tree.js'), { titled } = require('../../tools/release.js')

const FEW = 350      // so many letters stand on every page that is as it should be, except the first
const out = process.argv[2], draft = process.argv.includes('--draft'), marksFile = path.join(__dirname, 'pictures/marks.json'), learnedFile = path.join(__dirname, '../../solver/learned541.json'), pinsFile = path.join(__dirname, '../../tools/inputs.json')
if (!out || out.startsWith('--')) { console.error('node docs/manual/build.js <output.pdf> [--draft]'); process.exit(2) }

/**
 * What in the text names another program than this one. build.json gets its version, milestone and solver from the same two places, and tools/release.js looks for the title in the finished PDF:
 * so the manual of another milestone cannot slip into a release. Older milestones and solvers may stand in the text, but the newest one must be this one.
 */
function strange({ title, cover, text }, { solver }) {
  const { name, version, milestone } = IDENTITY, foot = name + ' ' + version + ', milestone ' + milestone, newest = (re) => [...text.matchAll(re)].map((m) => m[1]).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1)
  return [
    !title.startsWith(titled({ ...IDENTITY, solver })) && 'the title "' + title + '"',
    cover !== 'Version ' + version + ', milestone ' + milestone + ', with the EightMax solver ' + solver.version && 'the cover "' + cover + '"',
    !fs.readFileSync(path.join(__dirname, 'manual.css'), 'utf8').includes('content: "' + foot + '"') && 'the foot of the pages in manual.css',
    ...[...text.matchAll(/EightMax-Workbench-([\d.]+)-M([\d.]+)-\w+/g)].filter((m) => m[1] !== version || m[2] !== milestone).map((m) => 'the file ' + m[0]),
    newest(/\bmilestone (\d+\.\d+)/gi) !== milestone && 'milestone ' + newest(/\bmilestone (\d+\.\d+)/gi) + ' as the newest one', newest(/\b(?:solver|EightMax) (\d\.\d\d)\b/gi) !== solver.version && 'solver ' + newest(/\b(?:solver|EightMax) (\d\.\d\d)\b/gi) + ' as the newest one',
  ].filter(Boolean)
}

/**
 * The free space for the installation in whole GB: the program with its copy for repairs, but without what 5.41 has learned (240 MB), and that file twice, because its copy for repairs is not packed.
 * Setup unpacks everything into a second place first, with 20 MB to spare in both (installer/setup.nsi, CheckFolder).
 */
const space = (megabytes) => Math.ceil(2 * (240 + 2 * megabytes + 20) / 1000)

/** How much the solver has learned, for the @@NAMES@@ of the text; what is not known stays out. */
function learned(missing, pins) {
  if (!fs.existsSync(learnedFile)) { missing.push('solver/learned541.json (written by solver/record541.js)'); return {} }
  const j = JSON.parse(fs.readFileSync(learnedFile, 'utf8')), words = {}
  for (const [name, x] of [['HOURS', j.hours], ['DEALS', j.millionDeals], ['DECISIONS', j.billionDecisions]]) if (x > 0) words[name] = x.toLocaleString('en-US', { maximumFractionDigits: x < 20 ? 1 : 0 })
  if (j.megabytes > 0) words.SPACE = String(space(j.megabytes))
  const shipped = pins.windows['solver/live541.dat'].sha256; if (j.sha256 !== shipped) missing.push('the record of the strategy ' + shipped.slice(0, 8) + ' that tools/inputs.json names (solver/learned541.json tells of ' + String(j.sha256).slice(0, 8) + ')')
  for (const what of ['chips', 'prizes']) if (!(j.parts || []).some((p) => p.what === what)) missing.push('the learning for ' + what + ' in solver/learned541.json')
  return words
}

;(async () => {
  const pins = JSON.parse(fs.readFileSync(pinsFile, 'utf8')), missing = [], words = learned(missing, pins), marks = fs.existsSync(marksFile) ? JSON.parse(fs.readFileSync(marksFile, 'utf8')) : {}
  const browser = await chromium.launch(), page = await browser.newPage()
  await page.goto(pathToFileURL(path.join(__dirname, 'manual.html')).href)
  const other = strange(await page.evaluate(() => ({ title: document.title, cover: document.querySelector('.cover .version').firstChild.textContent, text: document.body.textContent })), pins)
  if (other.length) { console.error('This text belongs to another program than EightMax Workbench ' + IDENTITY.version + ', milestone ' + IDENTITY.milestone + ', solver ' + pins.solver.version + '. It has ' + [...new Set(other)].join(', ') + '. Bring it up to date first.'); if (!draft) process.exit(1) }
  missing.push(...await page.evaluate(({ words, marks }) => {
    const missing = [], make = (tag, more = {}) => Object.assign(document.createElement(tag), more)
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (walk.nextNode()) walk.currentNode.data = walk.currentNode.data.replace(/@@(\w+)@@/g, (all, name) => { if (words[name]) return words[name]; missing.push(all); return all })
    // numbered circles on a picture, in the order of the list that explains them
    for (const img of document.querySelectorAll('img[data-marks]')) if (!document.querySelector('[data-legend="' + img.dataset.marks + '"]')) missing.push('the list for the circles of ' + img.dataset.marks)
    for (const list of document.querySelectorAll('[data-legend]')) {
      const name = list.dataset.legend, img = document.querySelector('img[data-marks="' + name + '"]'), places = marks[name] || {}, items = [...list.children]
      if (!img) { missing.push('the picture for the list ' + name); continue }
      const box = make('div', { className: 'picture' }); img.replaceWith(box); box.append(img)
      items.forEach((li, i) => {
        const at = places[li.dataset.mark]; if (!at) { missing.push('the circle ' + name + '/' + li.dataset.mark); return }
        const dot = make('span', { className: 'mark', textContent: i + 1 }); dot.style.left = at.x + '%'; dot.style.top = at.y + '%'; box.append(dot)
      })
      for (const key of Object.keys(places)) if (!items.some((li) => li.dataset.mark === key)) missing.push('words for the circle ' + name + '/' + key)
    }
    for (const img of [...document.images]) if (!img.naturalWidth) { missing.push(img.getAttribute('src')); img.replaceWith(make('div', { textContent: 'picture: ' + img.getAttribute('src'), className: 'no-picture' })) }
    // the chapters, their numbers in the text, and the table of contents
    const chapters = [...document.querySelectorAll('h2:not(.plain)')], toc = document.getElementById('toc'); let part
    chapters.forEach((h, i) => {
      if (!h.id) missing.push('the id of the chapter "' + h.textContent + '"')
      const name = h.closest('section').dataset.part; if (name && h === h.closest('section').querySelector('h2')) { part = make('ol'); const li = make('li'); li.append(make('b', { textContent: name }), part); toc.append(li) }
      const li = make('li'), a = make('a', { href: '#' + h.id }); for (const [cls, text] of [['n', i + 1], ['t', h.textContent], ['p', '00']]) a.append(make('span', { className: cls, textContent: text })); li.append(a); part.append(li)
    })
    for (const a of document.querySelectorAll('a[href^="#"]:empty')) {
      const n = chapters.findIndex((h) => h.id === a.hash.slice(1)) + 1; if (!n) { missing.push('the chapter ' + a.hash); continue }
      const before = document.createRange(); before.setStart(a.closest('p, li, td, dd, figcaption'), 0); before.setEndBefore(a); a.textContent = a.className === 'n' ? n : (/(^|[.!?])\s*$/.test(before.toString()) ? 'Chapter\u00a0' : 'chapter\u00a0') + n
    }
    return missing
  }, { words, marks }))
  if (missing.length && !draft) { console.error('Missing: ' + [...new Set(missing)].join(', ')); process.exit(1) }
  const print = () => page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true, outline: true })
  // first pass: on which page does each chapter begin? second pass: the numbers are in the list
  const first = out + '.first', titles = await page.$$eval('h2:not(.plain)', (l) => l.map((h) => h.textContent))
  fs.writeFileSync(first, await print())
  const pages = execFileSync('pdftotext', ['-layout', first, '-'], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\f'); fs.rmSync(first)
  const numbers = titles.map((t, i) => pages.findIndex((p, n) => n > 1 && new RegExp('^\\s*' + (i + 1) + '\\s+' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$', 'm').test(p)) + 1)
  if (numbers.some((n, i) => n < 1 || (i && n < numbers[i - 1]))) throw new Error('The pages of the chapters were not found: ' + numbers)
  await page.$$eval('#toc .p', (l, numbers) => l.forEach((p, i) => { p.textContent = numbers[i] }), numbers)
  fs.writeFileSync(out, await print())
  await browser.close()
  console.log(out + ': ' + (pages.length - 1) + ' pages, ' + Math.round(fs.statSync(out).size / 1024) + ' KB' + (missing.length ? ', DRAFT, missing: ' + [...new Set(missing)].join(', ') : ''))
  const thin = pages.slice(1, -1).flatMap((p, i) => (p.replace(/\s/g, '').length < FEW ? [i + 2] : [])); if (thin.length) { console.log('Nearly empty: page ' + thin.join(', ') + '. Something before it has become too long: take fewer words or a smaller picture there.'); if (!draft) process.exitCode = 1 }
})().catch((e) => { console.error(e); process.exit(1) })
