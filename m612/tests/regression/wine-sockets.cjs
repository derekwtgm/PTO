// Only for runs under Wine: Wine 9 refuses to connect a socket that had TCP keep-alive switched on beforehand, so every
// fetch() and WebSocket of the Windows Node.js fails there with "connect UNKNOWN". Windows has no such problem.
// This leaves the option out; nothing else changes.
'use strict'
const { Socket } = require('node:net')
const setKeepAlive = Socket.prototype.setKeepAlive
Socket.prototype.setKeepAlive = function (...args) { return this.pending ? this : setKeepAlive.apply(this, args) }
