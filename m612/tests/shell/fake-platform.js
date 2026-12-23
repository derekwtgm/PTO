'use strict'
// Stands in for app/service/platforms/openpoker.js in the tests of the shell. The key decides how it misbehaves,
// and it is careless with the key on purpose: the shell must not pass it on.
const { EventEmitter } = require('node:events')
const { UserError } = require('../errors.js')

class OpenPoker extends EventEmitter {
  constructor() { super(); this.status = 'off'; this.text = 'Not connected'; this.calls = []; this.on_ = false }
  get playing() { return this.on_ }
  view() {
    if (this.broken) throw new Error('view failed for ' + this.key)
    return { id: 'openpoker', name: 'Open Poker', verified: false, status: this.status, text: this.text, hands: 0, decisions: 0, confirmed: 0, table: null, calls: this.calls }
  }
  set(status, text) { this.status = status; this.text = text; this.emit('change') }
  async test(key) {
    if (key.startsWith('throw-in-timer')) { setTimeout(() => { throw new Error('boom ' + key) }, 20); return { ok: true, text: 'fine' } }
    if (key.startsWith('forgotten-promise')) { Promise.reject(new Error('lost ' + key)); return { ok: true, text: 'fine' } }
    if (key.startsWith('refused')) return { ok: false, text: 'The platform did not accept the key ' + key + '.' }
    if (key.startsWith('usererror')) throw new UserError('offline', 'Could not send ' + key + ' (' + encodeURIComponent(key) + ').')
    if (key.startsWith('error')) throw new Error('socket failed for Authorization: Bearer ' + key + ' / ' + Buffer.from(key).toString('base64') + ' / ' + JSON.stringify({ key }))
    return { ok: true, text: 'The key ' + key + ' works.' }
  }
  async connect(key) {
    this.key = key
    if (key.startsWith('usererror')) throw new UserError('refused', 'No entry with ' + key)
    this.on_ = true
    this.set('connecting', 'Connecting with ' + key)
    await new Promise((r) => setTimeout(r, 50))
    if (key.startsWith('refused')) { this.on_ = false; this.set('error', 'Refused: ' + key); return { ok: false, text: 'Refused: ' + key } }
    if (key.startsWith('broken-view')) this.broken = true
    this.set('playing', 'Playing with ' + key)
    return { ok: true, text: 'Signed in with ' + key }
  }
  disconnect(text) {
    this.calls.push('disconnect: ' + text)
    if (!this.on_) return
    this.on_ = false; this.set('off', text)
    setTimeout(() => this.set('off', 'A late word about ' + this.key), 700)
  }
  emergency() { this.calls.push('emergency'); this.on_ = false; this.set('off', 'Emergency stop') }
}

module.exports = { OpenPoker }
