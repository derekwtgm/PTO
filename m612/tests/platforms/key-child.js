'use strict'
// Runs in a process of its own (started by key.test.js): connects with a key that it reads from its input, writes two
// pictures of its memory, one while connected and one after disconnecting, and prints everything the program tells.
const v8 = require('node:v8')
const { OpenPoker } = require('../../app/service/platforms/openpoker.js')
const [port, file] = process.argv.slice(2), wait = (ms) => new Promise((r) => setTimeout(r, ms)), told = []
const history = Object.fromEntries(['begin', 'add', 'hand', 'event', 'end'].map((name) => [name, (x) => told.push(x)])), solver = { status: () => ({ status: 'ready' }), decide: () => new Promise(() => {}) }
class Local extends globalThis.WebSocket { constructor(address, options) { super('ws://127.0.0.1:' + port + '/ws', options) } }
const p = new OpenPoker({ solver, history, WebSocketClass: Local })
p.on('change', () => told.push(p.view()))
const clean = async () => { for (let i = 0; i < 5; i++) { global.gc(); await wait(20) } }
let input = Buffer.alloc(0)
process.stdin.on('data', (d) => { input = Buffer.concat([input, d]) })
process.stdin.on('end', async () => {
  told.push(await p.connect(input.toString())); input.fill(0); input = null
  await wait(50); await clean(); v8.writeHeapSnapshot(file + '-during')
  p.disconnect(); await wait(200)
  await clean(); v8.writeHeapSnapshot(file + '-after')
  console.log(JSON.stringify(told)); console.log(p)
  process.exit(0)
})
