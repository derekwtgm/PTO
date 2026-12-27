'use strict'
// Opens the dashboard in Chromium on the stand-in for the app (fixture.js) and watches for what must never happen: errors,
// messages in the browser's console, something the security rules of the page block, a request to another address.
const { test, after } = require('node:test'), assert = require('node:assert/strict'), { chromium } = require('playwright')
const { Fixture } = require('./fixture.js'), audit = require('./audit.js')

const SIZES = { laptop: { width: 1366, height: 768 }, desk: { width: 1920, height: 1080 }, large: { width: 3072, height: 1728 } }
/** What Chromium itself writes when a request fails. Only tests that break the connection or let a request fail allow it. */
const FAILED_REQUEST = /^error: Failed to load resource: /
/** The page is asked every so many milliseconds whether it still answers, and may take so many for the answer. */
const ASK = 10000, ANSWER = 60000

let browser = null
after(async () => { await browser?.close() })

/** A window with the dashboard on the stand-in, or on a real service at { base, token }. The caller closes it with close(). */
async function open(options = {}) {
  browser ||= await chromium.launch(); const f = options.at ? null : new Fixture()
  try { return await show(f, options) } catch (e) { await f?.close(); throw e }      // a stand-in that is left behind would keep the test program from ending
}
async function show(f, { scene = 'idle', tables = 4, config = {}, size = 'desk', link = 'on', hash = null, live = false, setup = null, allow = null, media = {}, at = null }) {
  const url = at ? at.base + '/#' + at.token : await f.listen(), base = at ? at.base : 'http://127.0.0.1:' + f.port, token = (at || f).token
  if (f) { f.scene(scene, { tables, ...config }); if (live) f.run(); setup?.(f) }
  const context = await browser.newContext({ viewport: SIZES[size] || size, acceptDownloads: true, ...media }), page = await context.newPage(), faults = []
  page.setDefaultTimeout(10000)
  const fault = (text) => { if (!allow || ![].concat(allow).some((x) => x.test(text))) faults.push(text) }
  page.on('console', (m) => fault(m.type() + ': ' + m.text())); page.on('pageerror', (e) => fault('page error: ' + e.message))
  // the frame of the solver study belongs to another program on this PC
  const study = (r) => f ? r.url().startsWith(f.studyUrl) : r.frame() !== page.mainFrame() && r.url().startsWith('http://127.0.0.1:')
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(base + '/') && !study(r) && !/^(blob|data):/.test(u)) fault('request to another address: ' + u); if (u.includes(token)) fault('the key stands in an address: ' + u); if (u.startsWith(base + '/') && !u.startsWith(base + '/api/') && r.headers().authorization) fault('the key was sent for a plain file: ' + u) })
  await context.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => console.error('blocked by the security rules: ' + e.violatedDirective + ' ' + e.blockedURI + ' ' + e.sample)))
  await page.goto(hash === null ? url : base + '/' + hash)
  if (link) await page.waitForFunction((x) => document.documentElement.dataset.link === x, link)
  const d = {
    f, page, context, faults, base,
    $: (id) => page.locator('#' + id),
    tab: async (name) => { await page.click('#t-' + name); await page.locator('#p-' + name).waitFor() },
    /** Text of an element with ordinary spaces. */
    text: async (where) => (await page.locator(where).first().innerText()).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim(),
    /** Waits until an element says something. */
    says: async (where, words) => { try { await page.waitForFunction(([w, x, plain]) => { const e = document.querySelector(w), t = e && e.checkVisibility() ? (e.innerText ?? e.textContent).replace(/\s+/g, ' ') : null; return t !== null && (plain ? t.includes(x) : new RegExp(x).test(t)) }, [where, words instanceof RegExp ? words.source : words, !(words instanceof RegExp)]) } catch { assert.fail(where + ' does not say ' + words + ' but ' + JSON.stringify(await page.evaluate((w) => { const e = document.querySelector(w); return e ? (e.checkVisibility() ? '' : '(hidden) ') + e.textContent : '(missing)' }, where))) } },
    /** Shows another situation in the same window and waits until it is on the screen. */
    scene: async (name, options = {}) => { f.scene(name, { tables: 4, ...options }); f.push(); await d.drawn() },
    /** The newest state of the stand-in is on the screen: the number of tables and the words at the top agree, and two frames have passed. */
    drawn: async () => {
      const s = f.state()
      await page.waitForFunction((words) => document.querySelector('#s-play dd span').textContent === words, s.check.state === 'running' ? 'Testing this PC' : s.graphics.status === 'running' ? 'Testing the graphics card' : s.session.text)
      await page.evaluate(() => new Promise((r) => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(r)), 60)))
    },
    posts: () => f.requests.filter((r) => r.name.startsWith('POST')).map((r) => r.name.slice(5)),
    /** Colours that change fade over .12 seconds, the background of a button for example, while its text changes at once. What is measured in between is no fault.
        When a part of the page is closed in the middle of such a change, the browser never reports its end: so nobody waits longer than three seconds. */
    still: () => page.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished.catch(() => null))), new Promise((r) => setTimeout(r, 3000))]).then(() => null)),
    audit: async (o) => { await d.still(); return page.evaluate(audit, o) },
    /** The page as a reader sees it has no faults. */
    clean: async (where, o) => { const found = await d.audit(o); assert.deepEqual(found, [], where) },
    close: async () => { clearInterval(asks); if (!d.lost) await context.close(); await f?.close() },
  }
  // A headless browser can stop answering for good: its page does nothing any more, not even 1 + 1, and needs no processor time. That is no fault of the app, but the
  // test would wait for ever. So the page is asked every ten seconds. No answer for a minute: the browser is closed, which ends the test, and ui() repeats it once.
  let asking = false
  const asks = setInterval(async () => {
    if (asking || d.lost) return
    asking = true; const answers = await Promise.race([page.evaluate(() => true).catch(() => true), new Promise((r) => setTimeout(() => r(false), ANSWER).unref())]); asking = false
    if (!answers) { d.lost = true; const gone = browser; browser = null; await gone?.close().catch(() => null) }
  }, ASK).unref()
  return d
}

/** One test with a window of its own. At the end nothing forbidden may have happened. Only when the browser itself was lost is the test repeated, once, and the result says so. */
const ui = (name, options, run) => test(name, async (t) => {
  for (let first = true; ; first = false) {
    const d = await open(options)
    try { await run(d, t); assert.deepEqual(d.faults, [], 'messages, errors, blocked content or foreign addresses'); return } catch (e) {
      if (!d.lost || !first) throw e
      t.diagnostic('The test browser had stopped answering. It was started again, and this test was repeated from its beginning.')
    } finally { await d.close() }
  }
})

module.exports = { open, ui, SIZES, FAILED_REQUEST }
