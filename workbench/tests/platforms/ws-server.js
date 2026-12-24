'use strict'
// The smallest WebSocket server (RFC 6455) that the tests need. For 127.0.0.1 only; never part of the program.
const http = require('node:http')
const { createHash } = require('node:crypto')
const { EventEmitter } = require('node:events')

const header = (code, length) => {
  const h = length < 126 ? Buffer.alloc(2) : length < 65536 ? Buffer.alloc(4) : Buffer.alloc(10)
  h[0] = code; h[1] = length < 126 ? length : length < 65536 ? 126 : 127
  if (h.length === 4) h.writeUInt16BE(length, 2); else if (h.length === 10) h.writeBigUInt64BE(BigInt(length), 2)
  return h
}

/** One connection. Events: text(string), closed({ code, reason } or null when the line was cut) */
class Peer extends EventEmitter {
  #socket; #rest = Buffer.alloc(0); #parts = []; #over = false
  constructor(socket, request) {
    super(); this.#socket = socket; this.headers = request.headers; this.url = request.url
    socket.on('data', (d) => { this.#rest = Buffer.concat([this.#rest, d]); while (this.#take()); })
    socket.on('close', () => this.#end(null)); socket.on('error', () => {})
  }
  #end(why) { if (this.#over) return; this.#over = true; this.emit('closed', why) }
  #take() {
    const b = this.#rest
    if (b.length < 2) return false
    if (!(b[1] & 0x80)) throw new Error('A browser or Node program must mask its messages')
    let length = b[1] & 0x7f, at = 2
    if (length === 126) { if (b.length < 4) return false; length = b.readUInt16BE(2); at = 4 } else if (length === 127) { if (b.length < 10) return false; length = Number(b.readBigUInt64BE(2)); at = 10 }
    if (b.length < at + 4 + length) return false
    const mask = b.subarray(at, at + 4), data = Buffer.from(b.subarray(at + 4, at + 4 + length)), code = b[0] & 0x0f
    for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3]
    this.#rest = b.subarray(at + 4 + length)
    if (code <= 1) { this.#parts.push(data); if (b[0] & 0x80) { const text = Buffer.concat(this.#parts).toString('utf8'); this.#parts = []; this.emit('text', text) } }
    if (code === 9) this.#write(0x8a, data)
    if (code === 8) { this.#end({ code: data.length > 1 ? data.readUInt16BE(0) : 1005, reason: data.subarray(2).toString('utf8') }); if (!this.deaf) { this.#write(0x88, data); this.#socket.end() } }
    return true
  }
  #write(code, data) { if (!this.#socket.destroyed) this.#socket.write(Buffer.concat([header(code, data.length), data])) }
  /** pieces: in how many frames the message is sent */
  send(text, pieces = 1) {
    const data = Buffer.from(text), size = Math.ceil(data.length / pieces) || 1
    for (let i = 0; i < pieces; i++) this.#write((i === 0 ? 1 : 0) | (i === pieces - 1 ? 0x80 : 0), data.subarray(i * size, (i + 1) * size))
  }
  binary(data) { this.#write(0x82, Buffer.from(data)) }
  ping() { this.#write(0x89, Buffer.from('hello')) }
  close(code = 1000, reason = '') { const data = Buffer.alloc(2 + Buffer.byteLength(reason)); data.writeUInt16BE(code, 0); data.write(reason, 2); this.#write(0x88, data) }
  /** The line is cut without a goodbye. */
  cut() { this.#socket.destroy() }
}

/** onPeer(peer) for every accepted connection; answer(request) may return an HTTP status to refuse with. */
async function serve(onPeer, answer = () => 0) {
  const requests = [], sockets = new Set(), server = http.createServer((q, r) => { r.statusCode = 404; r.end() })
  server.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)) })
  server.on('upgrade', (request, socket) => {
    requests.push({ url: request.url, headers: request.headers })
    const status = answer(request)
    if (status) return void socket.end('HTTP/1.1 ' + status + ' No\r\n' + (status === 302 ? 'Location: http://127.0.0.1:' + server.address().port + '/elsewhere\r\n' : '') + 'Content-Length: 0\r\nConnection: close\r\n\r\n')
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + createHash('sha1').update(request.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n')
    onPeer(new Peer(socket, request))
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  return { port: server.address().port, requests, close: () => { for (const s of sockets) s.destroy(); return new Promise((r) => server.close(r)) } }
}

module.exports = { serve }
