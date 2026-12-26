// The web server behind the dashboard (SPEC.md section 5): this PC only, one secret token, a fixed list of files.
'use strict'
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto')
const { EventEmitter } = require('node:events')
const { UserError } = require('./errors.js')

// A browser opens at most six connections to one address, for all of its windows together. Every window of the dashboard keeps one for its stream, so there must be fewer windows than that:
// else none is left for a press of "Stop", and a window too many could not even be told so.
const BODY_LIMIT = 16 * 1024, MAX_STREAMS = 3
// Half of all connections at most may belong to somebody who has not shown the key, so that no other program and no web page can shut the dashboard out.
const MAX_CONNECTIONS = 64, MAX_STRANGERS = 32
const TIMES = { gapMs: 200, beatMs: 2000, headersMs: 5000, requestMs: 10000 }
const HEADERS = Object.freeze({
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; " +
    "frame-src http://127.0.0.1:*; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
})
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.txt': 'text/plain',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' }
const TEXTUAL = new Set(['.html', '.css', '.js', '.json', '.txt', '.svg'])
const ALWAYS = ['index.html', 'app.css', 'app.js', 'icon.svg']      // listed even when missing, so that the answer can say so
const ONCE = new Set(['host', 'origin', 'authorization', 'content-length', 'content-type', 'transfer-encoding'])

/** An error with a sentence for the user. Without a status it is answered with 409 (not possible now). */
const refusal = (status, code, message) => Object.assign(new UserError(code, message), { status })

/** The files of the dashboard: address -> { file, type }. Only names that need no decoding are served. */
function listFiles(dir) {
  const found = new Map()
  const add = (rel) => {
    const kind = path.extname(rel).toLowerCase()
    if (TYPES[kind]) found.set('/' + rel, { file: path.join(dir, ...rel.split('/')), type: TYPES[kind] + (TEXTUAL.has(kind) ? '; charset=utf-8' : '') })
  }
  const walk = (rel) => {
    let entries = []
    try { entries = fs.readdirSync(path.join(dir, rel), { withFileTypes: true }) } catch { return }
    for (const e of entries) {
      if (!/^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(e.name)) continue
      const at = rel ? rel + '/' + e.name : e.name
      if (e.isDirectory()) walk(at)
      else if (e.isFile()) add(at)
    }
  }
  walk('')
  ALWAYS.forEach(add)
  return found
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const tooBig = () => reject(refusal(413, 'too-big', limit > BODY_LIMIT ? 'This is too much at once. Divide it, and add the parts one after the other.' : 'This request is too large. Reload the page and try again.'))
    const gone = () => reject(refusal(400, 'gone', 'The request was not finished.')), length = Number(req.headers['content-length'])
    req.on('error', gone); req.on('close', gone)
    if (length > limit) {
      // A browser that is cut off while it is still sending does not show the answer. So where long texts are expected, one that is too long may be sent to its end.
      if (limit > BODY_LIMIT && length <= 8 * limit) req.on('end', tooBig).resume(); else tooBig()
      return
    }
    const parts = []
    let size = 0
    req.on('data', (part) => { size += part.length; if (size > limit) tooBig(); else parts.push(part) })
    req.on('end', () => {
      const wrong = () => reject(refusal(400, 'bad-json', 'The program did not understand this request. Reload the page and try again.'))
      if (!size) return resolve({})
      let body
      try { body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(parts))) } catch { return wrong() }
      if (body === null || typeof body !== 'object' || Array.isArray(body)) return wrong()
      resolve(body)
    })
  })
}

/**
 * Has the page closed this connection already? After some seconds without an answer it says so and closes it. When this program
 * could not run for that long (a PC that is much too busy), it finds the old request and the end of the connection together:
 * the end is known one round of the event loop after the request.
 */
async function gaveUp(socket) {
  for (let i = 0; i < 2; i++) await new Promise(setImmediate)
  return socket.readableEnded || socket.destroyed
}

/**
 * o: { token, dir (the ui folder), state() -> object, routes: { 'POST /api/…': (body, left) => fields | download, 'GET /api/…': (query, left) => … }, begins, larger, log, times }
 * left: a signal that the page has closed the connection before the answer was there. A long calculation ends then, when nobody else needs it.
 * A route answers with the fields to send beside ok:true, or with { download: { name, type, data } }; data: all of it, or an async generator that makes a large file piece by piece.
 * begins: the addresses of requests that begin something. They are not carried out for a page that has given up waiting.
 * larger(address): how many bytes a request there may have when it can need more than the 16 KiB of all others, else undefined.
 * Emits 'dashboards' with the number of open streams.
 */
class Dashboard extends EventEmitter {
  constructor(o) {
    super()
    this.state = o.state; this.log = o.log; this.times = { ...TIMES, ...o.times }; this.larger = o.larger || (() => undefined)
    this.expected = crypto.createHash('sha256').update('Bearer ' + o.token).digest()
    this.dir = o.dir; this.listFiles()
    this.routes = new Map(); this.begins = new Set(o.begins)
    for (const [key, run] of Object.entries(o.routes)) { const [method, where] = key.split(' '); this.routes.set(where, { method, run }) }
    this.routes.set('/api/state', { method: 'GET', run: () => this.state() })
    this.routes.set('/api/stream', { method: 'GET' })
    this.streams = new Set(); this.sentAt = -Infinity; this.timer = null; this.beat = null
    // A quiet connection of the dashboard is kept for a long time. When this program could not run for a while, the press of "Stop"
    // lies unread in such a connection, and with a short time here it would be closed before anybody has read it.
    this.server = http.createServer({ maxHeaderSize: 16 * 1024, headersTimeout: this.times.headersMs, requestTimeout: this.times.requestMs,
      connectionsCheckingInterval: Math.min(1000, this.times.headersMs / 2), keepAliveTimeout: 600000, requireHostHeader: false, noDelay: true },
    (req, res) => this.handle(req, res).catch((e) => { this.log('A request could not be answered: ' + (e && e.stack || e)); res.destroy() }))
    this.server.maxConnections = MAX_CONNECTIONS; this.strangers = new Set(); this.served = new WeakSet()      // served: connections that end with the answer that is on its way
    this.server.on('connection', (socket) => {
      this.strangers.add(socket); socket.on('close', () => this.strangers.delete(socket))
      if (this.strangers.size > MAX_STRANGERS) for (const oldest of this.strangers) { oldest.destroy(); break }      // the oldest one goes: the newest could be the dashboard
    })
    this.server.on('clientError', (e, socket) => this.badClient(e, socket))
  }

  get dashboards() { return this.streams.size }

  /** Looks again which files the page consists of. */
  listFiles() { this.files = listFiles(this.dir) }

  /** Resolves to the port. Listens on this PC's own address only. */
  listen(port) {
    return new Promise((resolve, reject) => {
      this.server.once('error', reject)
      this.server.listen({ port, host: '127.0.0.1', exclusive: true }, () => {
        this.server.off('error', reject)
        this.server.on('error', (e) => this.log('The local web server reports: ' + e.message))
        this.port = this.server.address().port
        this.hosts = ['127.0.0.1:' + this.port, 'localhost:' + this.port]
        resolve(this.port)
      })
    })
  }

  close() {
    this.closed = true
    clearTimeout(this.timer); clearTimeout(this.beat)
    for (const s of this.streams) s.res.end()
    this.server.close(); this.server.closeIdleConnections()
    setTimeout(() => this.server.closeAllConnections(), 200).unref()
  }

  // ------------------------------------------------------------------ requests

  async handle(req, res) {
    if (this.served.has(req.socket)) return      // many requests at once without the key: only the first one is work for this program, so that the others cannot keep it from hearing the dashboard
    const at = req.url.indexOf('?'), where = at < 0 ? req.url : req.url.slice(0, at), api = where.startsWith('/api/'), left = new AbortController()
    res.on('close', () => { if (!res.writableFinished) left.abort() })
    let known = false                    // somebody else does not keep a connection. The files of the page need no key, but a browser that loads them is told as well that each connection ends with its file
    try {
      this.checkSender(req)
      known = this.hasToken(req)
      if (known) this.strangers.delete(req.socket)
      if (!api) { if (!known) this.last(req, res); return await this.sendFile(req, res, where) }
      if (!known) throw refusal(401, 'not-connected', 'This page is no longer connected to the program. Close it, then press "Open dashboard" in the EightMax Workbench window.')
      const route = this.routes.get(where)
      if (!route) throw refusal(404, 'unknown', 'This page asked for something this version does not have. Reload the page.')
      if (req.method !== route.method) { res.setHeader('Allow', route.method); throw refusal(405, 'wrong-method', 'The program did not understand this request. Reload the page and try again.') }
      if (where === '/api/stream') return this.openStream(res)
      const asked = route.method === 'POST' ? await readBody(req, this.larger(where) ?? BODY_LIMIT) : new URLSearchParams(at < 0 ? '' : req.url.slice(at + 1))
      if (this.begins.has(where) && await gaveUp(req.socket)) { this.log('Not done, because the page has given up waiting for an answer: ' + where); return res.destroy() }
      const answer = await route.run(asked, left.signal)
      if (answer && answer.download) {
        const { name, type, data } = answer.download, headers = { 'Content-Type': type, 'Content-Disposition': 'attachment; filename="' + name + '"' }
        return data[Symbol.asyncIterator] ? await this.sendPieces(res, headers, data, where) : this.send(req, res, 200, headers, data)
      }
      this.sendJson(req, res, 200, { ok: true, ...answer })
    } catch (e) {
      if (res.headersSent || res.destroyed) return res.destroy()
      if (!known) this.last(req, res)
      const told = e instanceof UserError
      if (!told) this.log('The request ' + req.method + ' ' + where.slice(0, 100) + ' failed: ' + (e && e.stack || e))
      const status = told ? e.status || 409 : 500, code = told ? e.code : 'internal'
      const message = told ? e.message : 'Something went wrong inside the program. Try again. If it happens again, close the program and start it again.'
      if (api) this.sendJson(req, res, status, { ok: false, code, message })
      else this.send(req, res, status, { 'Content-Type': 'text/plain; charset=utf-8' }, message + '\n')
    }
  }

  /** This connection ends with this answer. */
  last(req, res) { this.served.add(req.socket); res.setHeader('Connection', 'close') }

  checkSender(req) {
    const count = {}
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      const name = req.rawHeaders[i].toLowerCase()
      if (ONCE.has(name) && (count[name] = (count[name] || 0) + 1) > 1) throw refusal(400, 'bad-headers', 'The program did not understand this request.')
    }
    const { host, origin } = req.headers
    if (host === undefined) throw refusal(400, 'bad-headers', 'The program did not understand this request.')
    if (!this.hosts.includes(host)) throw refusal(403, 'wrong-address', 'This address is not the address of the dashboard.')
    if (origin !== undefined && !this.hosts.some((h) => origin === 'http://' + h)) throw refusal(403, 'wrong-origin', 'Another web page may not use this program.')
  }

  /** Compares digests, so that neither the length nor the first wrong character can be measured. */
  hasToken(req) {
    const given = crypto.createHash('sha256').update(String(req.headers.authorization)).digest()
    return crypto.timingSafeEqual(given, this.expected)
  }

  async sendFile(req, res, where) {
    const entry = this.files.get(where === '/' ? '/index.html' : where)
    if (!entry) throw refusal(404, 'unknown', 'There is no such page.')
    if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); throw refusal(405, 'wrong-method', 'This page can only be read.') }
    let data
    try { data = await fs.promises.readFile(entry.file) } catch {
      throw refusal(404, 'file-missing', 'A file of the dashboard is missing. Press "Check & repair" in the EightMax Workbench window, then reload this page.')
    }
    this.send(req, res, 200, { 'Content-Type': entry.type }, data)
  }

  sendJson(req, res, status, value) { this.send(req, res, status, { 'Content-Type': 'application/json; charset=utf-8' }, JSON.stringify(value)) }

  send(req, res, status, headers, data) {
    // A body nobody read (refused or too large) must not keep the connection busy.
    const unread = !req.complete && (Number(req.headers['content-length']) > 0 || req.headers['transfer-encoding'] !== undefined)
    const bytes = Buffer.isBuffer(data) ? data : Buffer.from(data)
    res.writeHead(status, { ...HEADERS, ...headers, 'Content-Length': bytes.length, ...(unread ? { Connection: 'close' } : {}) })
    res.end(bytes)
    if (unread) { req.resume(); setTimeout(() => req.socket.destroy(), 300).unref() }
  }

  /** Sends a file while it is made, and no faster than the page takes it. What goes wrong before the first piece is told like any other refusal; after that the connection is cut, so that nobody takes half a file for a whole one. */
  async sendPieces(res, headers, pieces, where) {
    const gone = new Promise((go) => res.once('close', go)); let next = await pieces.next()
    res.writeHead(200, { ...HEADERS, ...headers })
    try {
      for (; !next.done && !res.destroyed; next = await pieces.next()) if (!res.write(next.value)) await Promise.race([new Promise((go) => res.once('drain', go)), gone])
      if (next.done) res.end(); else await pieces.return()
    } catch (e) { this.log('The file of ' + where + ' could not be made to its end: ' + (e && e.stack || e)); res.destroy() }
  }

  /** Requests that are not HTTP, too slow or too long never reach handle(); they get the same headers. */
  badClient(e, socket) {
    if (socket.destroyed || !socket.writable || (socket._httpMessage && socket._httpMessage.headersSent)) return socket.destroy()
    const [status, reason, code, message] = e.code === 'ERR_HTTP_REQUEST_TIMEOUT' ? [408, 'Request Timeout', 'too-slow', 'The request took too long. Try again.']
      : e.code === 'HPE_HEADER_OVERFLOW' ? [431, 'Request Header Fields Too Large', 'too-big', 'This request is too large.']
        : [400, 'Bad Request', 'bad-request', 'The program did not understand this request.']
    const body = JSON.stringify({ ok: false, code, message })
    const head = { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': body.length, Connection: 'close' }
    socket.end('HTTP/1.1 ' + status + ' ' + reason + '\r\n' + Object.entries(head).map(([k, v]) => k + ': ' + v + '\r\n').join('') + '\r\n' + body, () => socket.destroy())
  }

  // ------------------------------------------------------------------ live states

  openStream(res) {
    if (this.streams.size >= MAX_STREAMS) throw refusal(429, 'too-many', 'Too many dashboard windows are open. Close the ones you do not need, then reload this page.')
    const stream = { res, waiting: false, missed: false }
    const gone = () => { if (this.streams.delete(stream)) this.emit('dashboards', this.streams.size) }
    res.on('close', gone); res.on('error', gone)
    res.writeHead(200, { ...HEADERS, 'Content-Type': 'application/x-ndjson; charset=utf-8' })
    this.write(stream, this.line()); this.sentAt = performance.now()
    this.streams.add(stream)
    if (this.streams.size === 1) this.keepBeating()
    this.emit('dashboards', this.streams.size)
  }

  line() { return JSON.stringify({ ok: true, ...this.state() }) + '\n' }

  /** Something visible changed. Many calls in a row become one state. */
  push() {
    if (this.timer || this.closed || !this.streams.size) return
    this.timer = setTimeout(() => { this.timer = null; this.broadcast() }, Math.max(0, this.times.gapMs - (performance.now() - this.sentAt)))
  }

  keepBeating() { clearTimeout(this.beat); this.beat = setTimeout(() => this.broadcast(), this.times.beatMs) }

  broadcast() {
    if (this.closed || !this.streams.size) return
    this.sentAt = performance.now()
    const line = this.line()
    for (const s of this.streams) this.write(s, line)
    this.keepBeating()
  }

  /** A reader that is behind gets nothing until it caught up, then the newest state. So memory does not grow. */
  write(stream, line) {
    if (stream.waiting) { stream.missed = true; return }
    if (stream.res.write(line)) return
    stream.waiting = true
    stream.res.once('drain', () => { stream.waiting = false; if (stream.missed) { stream.missed = false; this.push() } })
  }
}

module.exports = { Dashboard, refusal, HEADERS, BODY_LIMIT, MAX_STREAMS }
