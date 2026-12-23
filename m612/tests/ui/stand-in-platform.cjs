'use strict'
// Loaded into the real service with "node --require" by service.test.js. The program's WebSocket then talks to the stand-in
// for Open Poker of tests/platforms in the same process: the page shows the real connector, and nothing leaves the PC.
// The key decides what happens: "refuse-..." is not accepted, every other key plays.
const { MockOpenPoker } = require('../platforms/mock-openpoker.js')
const GAP_MS = 40      // between two messages, so that somebody can watch

globalThis.WebSocket = class {
  constructor(address, options) {
    this.readyState = 0; this.closed = false; this.queue = []; const words = JSON.stringify([address, options])
    this.timer = setInterval(() => { const next = this.queue.shift(); if (next) next() }, GAP_MS)
    this.queue.push(() => { this.readyState = 1; if (words.includes('refuse-')) this.onclose?.({ code: 4001, reason: 'Unknown bot' }); else this.other.open() })
    this.other = new MockOpenPoker({ seed: 11, seats: [1, 2, 3, 4, 5, 6], send: (text) => { this.queue.push(() => this.onmessage?.({ data: text })) }, end: (code, reason) => { this.queue.push(() => this.onclose?.({ code, reason })) } })
  }
  send(text) { if (!this.closed) this.queue.push(() => this.other.receive(text)) }
  close() { this.closed = true; clearInterval(this.timer) }
}
