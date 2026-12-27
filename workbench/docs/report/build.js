'use strict'
// Makes a report of this folder as a PDF file.   node docs/report/build.js <report|validation|comparison|stability> <output.pdf> <values.json> [--draft]
// Every number comes from values.json, which values.js makes from the recorded results (common: for all reports; the others under the name of the report); a missing one stops the build. [[name]]: a text. Names that begin with "table." or "chart." are pieces of HTML.
const fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url')
const { chromium } = require('playwright'), { words, find } = require('../../tests/package/private.js')

const [name, out, valuesFile] = process.argv.slice(2).filter((x) => !x.startsWith('--')), draft = process.argv.includes('--draft'), source = name && path.join(__dirname, name + '.html')
if (!name || !/^[a-z]+$/.test(name) || !fs.existsSync(source) || !out || !valuesFile) { console.error('node docs/report/build.js <report|validation|comparison|stability> <output.pdf> <values.json> [--draft]'); process.exit(2) }

;(async () => {
  const all = JSON.parse(fs.readFileSync(valuesFile, 'utf8')), values = all.common ? { ...all.common, ...all[name] } : all, missing = new Set()
  const html = fs.readFileSync(source, 'utf8').replace(/\[\[([\w.-]+)\]\]/g, (all, key) => {
    if (values[key] === undefined) { missing.add(key); return '<mark>' + key + '</mark>' }
    return /^(table|chart)\./.test(key) ? values[key] : String(values[key]).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  }).replace(/<(p|li)\b[^>]*>[\s\S]*?<\/\1>/g, (text) => text.replace(/(\d) (%|ms|MB|GB|BB)(?!\w)/g, '$1\u00a0$2'))      // a number stays on one line with its unit
  if (missing.size && !draft) { console.error('Missing values: ' + [...missing].join(', ')); process.exit(1) }
  const known = words({ source: path.resolve(__dirname, '../..'), folders: [] }), found = find(Buffer.from(html), [...known.personal, ...known.tools]); if (found.length) { console.error('This must not stand in a report: ' + found.join('; ')); process.exit(1) }
  const page = path.join(__dirname, '.' + name + '.tmp.html'), browser = await chromium.launch()
  try {
    fs.writeFileSync(page, html); const p = await browser.newPage(); await p.goto(pathToFileURL(page).href)
    fs.writeFileSync(out, await p.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true, outline: true }))
  } finally { fs.rmSync(page, { force: true }); await browser.close() }
  console.log(out + ': ' + Math.round(fs.statSync(out).size / 1024) + ' KB' + (missing.size ? ', DRAFT, missing: ' + [...missing].join(', ') : ''))
})().catch((e) => { console.error(e); process.exit(1) })
