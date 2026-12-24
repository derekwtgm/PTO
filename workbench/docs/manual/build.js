'use strict'
// Makes "User Manual.pdf" from manual.html and the pictures.   node docs/manual/build.js <output.pdf> [--draft]
// --draft puts grey boxes where a picture is missing. Without it a missing picture stops the build.
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process'), { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')

const out = process.argv[2], draft = process.argv.includes('--draft'), marksFile = path.join(__dirname, 'pictures/marks.json')
if (!out) { console.error('node docs/manual/build.js <output.pdf> [--draft]'); process.exit(2) }

;(async () => {
  const browser = await chromium.launch(), page = await browser.newPage()
  await page.goto(pathToFileURL(path.join(__dirname, 'manual.html')).href)
  const learned = path.join(__dirname, '../../solver/learned.json'); if (fs.existsSync(learned)) await page.evaluate((deals) => { const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (walk.nextNode()) walk.currentNode.data = walk.currentNode.data.replaceAll('@@DEALS@@', deals) }, Math.round(JSON.parse(fs.readFileSync(learned, 'utf8')).millionDeals).toLocaleString('en-US'))
  const marks = fs.existsSync(marksFile) ? JSON.parse(fs.readFileSync(marksFile, 'utf8')) : {}
  const missing = await page.evaluate((marks) => {
    const missing = []
    for (const img of [...document.images]) if (!img.naturalWidth) {
      missing.push(img.getAttribute('src'))
      img.replaceWith(Object.assign(document.createElement('div'), { textContent: 'picture: ' + img.getAttribute('src'), style: 'background:#dde2ea;height:70mm;display:grid;place-items:center;border-radius:1.8mm' }))
    }
    // numbered circles on a picture, in the order of the list below it
    for (const list of document.querySelectorAll('[data-legend]')) {
      const name = list.dataset.legend, img = document.querySelector('img[data-marks="' + name + '"]'), places = marks[name] || {}
      if (!img) continue
      const box = Object.assign(document.createElement('div'), { className: 'picture' }); img.replaceWith(box); box.append(img);
      [...list.children].forEach((li, i) => {
        const at = places[li.dataset.mark]
        if (!at) { missing.push(name + '/' + li.dataset.mark); return }
        const dot = Object.assign(document.createElement('span'), { className: 'mark', textContent: i + 1 }); dot.style.left = at.x + '%'; dot.style.top = at.y + '%'; box.append(dot)
      })
    }
    const toc = document.getElementById('toc')
    document.querySelectorAll('h2:not(.plain)').forEach((h, i) => {
      h.id = 'chapter-' + (i + 1)
      const li = document.createElement('li'), a = Object.assign(document.createElement('a'), { href: '#' + h.id })
      for (const [cls, text] of [['n', i + 1], ['t', h.textContent], ['p', '00']]) a.append(Object.assign(document.createElement('span'), { className: cls, textContent: text }))
      li.append(a); toc.append(li)
    })
    return missing
  }, marks)
  const open = (await page.content()).match(/@@\w+@@/g); if (open) missing.push(...open)      // numbers that are filled in at the end
  if (missing.length && !draft) { console.error('Missing: ' + missing.join(', ')); process.exit(1) }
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
  console.log(out + ': ' + (pages.length - 1) + ' pages, ' + Math.round(fs.statSync(out).size / 1024) + ' KB' + (missing.length ? ', DRAFT, missing: ' + missing.join(', ') : ''))
})().catch((e) => { console.error(e); process.exit(1) })
