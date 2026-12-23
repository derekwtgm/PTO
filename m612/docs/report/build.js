'use strict'
// Makes the progress report from report.html.   node docs/report/build.js <output.pdf> <values.json> [--draft]
// Every number comes from values.json (tools and tests write it, see evidence/README.md); a missing one stops the build.
const fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url')
const { chromium } = require('playwright')

const [out, valuesFile] = process.argv.slice(2).filter((x) => !x.startsWith('--')), draft = process.argv.includes('--draft')
if (!out || !valuesFile) { console.error('node docs/report/build.js <output.pdf> <values.json> [--draft]'); process.exit(2) }

;(async () => {
  const values = JSON.parse(fs.readFileSync(valuesFile, 'utf8')), missing = new Set(), used = new Set()
  const html = fs.readFileSync(path.join(__dirname, 'report.html'), 'utf8').replace(/\[\[([\w.-]+)\]\]/g, (all, key) => {
    if (values[key] === undefined) { missing.add(key); return '<mark>' + key + '</mark>' }
    used.add(key); return String(values[key]).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  })
  if (missing.size && !draft) { console.error('Missing values: ' + [...missing].join(', ')); process.exit(1) }
  const page = path.join(__dirname, '.report.tmp.html'), browser = await chromium.launch()
  try {
    fs.writeFileSync(page, html); const p = await browser.newPage(); await p.goto(pathToFileURL(page).href)
    fs.writeFileSync(out, await p.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true, outline: true }))
  } finally { fs.rmSync(page, { force: true }); await browser.close() }
  const idle = Object.keys(values).filter((k) => !used.has(k))
  console.log(out + ': ' + Math.round(fs.statSync(out).size / 1024) + ' KB' + (missing.size ? ', DRAFT, missing: ' + [...missing].join(', ') : '') + (idle.length ? '; not used: ' + idle.join(', ') : ''))
})().catch((e) => { console.error(e); process.exit(1) })
