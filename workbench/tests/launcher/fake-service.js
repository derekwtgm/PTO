// Stands in for app/service/main.js in the launcher tests: speaks SPEC.md section 3, and misbehaves when the file
// "fake-mode" in the data folder names one of the modes below. What it was told stays in the data folder.
'use strict'
const http = require('node:http'), fs = require('node:fs'), path = require('node:path')

const build = JSON.parse(fs.readFileSync(path.join(__dirname, '../build.json'), 'utf8')).build
const received = []
let mode = '', hello = null, dashboards = 0, state = { state: 'idle', text: 'Ready', playing: false }

const say = (message) => process.stdout.write(JSON.stringify(message) + '\n')
const status = () => say({ ev: 'status', ...state, dashboards })
const after = (ms, fn) => setTimeout(fn, ms)
const quit = (code) => { process.stderr.write('fake service: exit ' + code + '\n'); process.exit(code) }
const keep = (file, value) => fs.appendFileSync(path.join(hello.data, file), JSON.stringify(value) + '\n')

const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://x'), send = (value) => response.end(JSON.stringify(value))
  if (url.pathname === '/received') return send(received)
  if (url.pathname === '/stream') {           // an open stream is a connected dashboard
    response.write('{}\n'); dashboards++; keep('fake-received.jsonl', { dashboard: true }); status()
    request.on('close', () => { dashboards--; status() })
    return
  }
  const body = []
  request.on('data', (d) => body.push(d)).on('end', () => {
    const text = Buffer.concat(body)
    if (url.pathname === '/exit') return after(20, () => quit(Number(text) || 0)), send(true)
    if (url.pathname === '/say') return process.stdout.write(text, () => send(true))                      // raw bytes to the launcher
    if (url.pathname === '/errors') return process.stderr.write(text, () => send(true))
    if (url.pathname === '/state') { state = { ...state, ...JSON.parse(text) }; status() }
    send(true)
  })
})

function start() {
  try { mode = fs.readFileSync(path.join(hello.data, 'fake-mode'), 'utf8').trim() } catch { /* the normal case */ }
  keep('fake-service.jsonl', { hello, argv: process.argv, exec: process.execPath, cwd: process.cwd(), env: Object.keys(process.env).filter((k) => /^(NODE_|OPENSSL_|EMW_)/i.test(k)).sort(), pid: process.pid })
  const n = fs.readFileSync(path.join(hello.data, 'fake-service.jsonl'), 'utf8').trim().split('\n').length
  if (mode === 'never-ready') return
  if (mode === 'crash-always') return after(150, () => quit(7))
  if (mode === 'fatal') { say({ ev: 'fatal', text: 'The data folder cannot be used. Restart the PC.' }); return after(100, () => quit(1)) }
  if (mode === 'fatal-stays') return say({ ev: 'fatal', text: 'The data folder cannot be used. Restart the PC.' })
  if (mode === 'port-taken' && hello.port) { say({ ev: 'fatal', text: 'Port ' + hello.port + ' is used by another program.' }); return after(100, () => quit(1)) }
  if (mode === 'garbage') {
    process.stdout.write('hello world\n{"ev":\n[]\n{"ev":"unknown"}\n{"ev":"ready","v":1,"port":70000}\n{"ev":"ready","port":"80"}\n\u0000\u0001\u0002\n')
    process.stdout.write(Buffer.from([0x7b, 0xff, 0xfe, 0x7d, 0x0a]))
    process.stdout.write('{"ev":"fatal","text":"' + 'x'.repeat(200000) + '"}\n')                       // too long: must be dropped as a whole
    process.stdout.write('['.repeat(60000) + '\n')
    process.stdout.write('y'.repeat(3000000))                                                          // no line end for a long time
    process.stdout.write('\n')
  }
  server.listen(hello.port, '127.0.0.1', () => {
    say({ ev: 'ready', v: 1, port: server.address().port, build })
    status()
    if (mode === 'crash-ready' || (mode === 'crash-once' && n === 1)) after(400, () => quit(7))
  })
}

function take(message) {
  received.push(message)
  if (message.op === 'hello') { hello = message; start() }
  keep('fake-received.jsonl', message)
  if (message.op === 'emergency' && mode !== 'deaf') { state = { state: 'emergency', text: 'Emergency stop', playing: false }; status() }
  if (message.op === 'quit' && mode !== 'deaf') quit(0)
}

let rest = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (data) => { const lines = (rest + data).split('\n'); rest = lines.pop(); for (const line of lines) take(JSON.parse(line)) })
process.stdin.on('end', () => { if (mode !== 'deaf') quit(0) })
setInterval(() => {}, 1000)                    // stays alive whatever happens to its input
process.stderr.write('fake service: started\n')
