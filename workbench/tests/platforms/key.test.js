'use strict'
// The key of the bot must never be seen anywhere except in the header of the one connection.
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), util = require('node:util')
const { spawn } = require('node:child_process')
const { serve } = require('./ws-server.js')
const { KEY, say, answer, rig, settle } = require('./helpers.js')

/** Neither the key nor any eight characters of it, in capital or small letters. */
function clean(text, where) { const low = text.toLowerCase(); for (let i = 0; i + 8 <= KEY.length; i++) assert.ok(!low.includes(KEY.slice(i, i + 8).toLowerCase()), where + ' shows a part of the key: ' + text.slice(0, 300)) }
const everything = (r) => [...r.changes, ...r.history.events, ...r.history.decisions, r.p.view(), r.socket ? r.socket.sent : []].map((x) => JSON.stringify(x)).join('\n') + util.inspect(r.p, { depth: 12, showHidden: true, getters: true }) + util.inspect(r.history, { depth: 12 }) + Object.keys(r.p).join()

test('a platform that repeats the key in all its messages cannot make the program show it', async () => {
  const parts = [KEY, KEY.slice(0, 12), KEY.slice(-10), KEY.toUpperCase(), KEY.toLowerCase(), 'token=' + KEY + '&x', KEY.slice(4, 20)]
  for (const x of parts) for (const [name, flow] of Object.entries({
    'refused with a message': (r) => r.socket.say({ type: 'error', message: 'Invalid key ' + x }),
    'closed with a reason': (r) => r.socket.end(4001, 'Bad credentials: ' + x),
    'an unknown message': (r) => { r.socket.say({ type: x }); r.p.disconnect() },
    'a problem later': (r) => r.socket.say(say.connected(), say.joined(), { type: 'error', message: x }),
    'identifiers': async (r) => { r.socket.say(say.connected(), { ...say.joined(), table_id: x }, { ...say.start(), hand_id: x }, { ...say.state(), hand_id: x, table_id: x }, { ...say.turn(), hand_id: x, table_id: x, turn_token: 'short' }); await settle(); r.socket.end(1000, x) },
    'the action is refused': async (r) => { r.socket.say(say.connected(), say.joined(), say.start(), say.state(), say.turn()); await settle(); r.socket.say({ type: 'action_rejected', reason: x }) },
    'a strange field': (r) => r.socket.say(say.connected(), { ...say.start(), hand_id: { [x]: x } }),
    'an action we do not know': async (r) => { r.socket.say(say.connected(), say.joined(), say.start(), say.state(), { ...say.turn(), valid_actions: [{ action: 'fold' }, { action: 'call', amount: 20 }, { action: x }] }); await settle() },
  })) {
    const r = rig({ behave: () => ({ reply: answer('call') }) }), going = r.p.connect(KEY)
    await flow(r); r.p.disconnect(); r.socket.sent = r.socket.sent.map(({ hand_id, ...m }) => m)      // the platform's own words go back to it
    clean(everything(r) + JSON.stringify(await going), name)
  }
})

test('words of the platform are shown unless six letters of the key are in them, wherever in the key they are', async () => {
  const says = async (words) => { const r = rig(), going = r.p.test(KEY); r.socket.say({ type: 'error', message: words }); return (await going).text }
  assert.match(await says('Key unknown (7), see bot 12345'), /It says: "Key unknown \(7\), see bot 12345"\./)
  for (let i = 0; i + 6 <= KEY.length; i++) for (const piece of [KEY.slice(i, i + 6), KEY.slice(i, i + 6).toUpperCase()]) assert.doesNotMatch(await says('Key ...' + piece + '... unknown'), /It says|unknown/, 'letter ' + i)
})

test('errors that are thrown never contain the key', async () => {
  for (const key of [KEY + ' x', KEY + '\n', '\u20ac' + KEY, KEY.repeat(20)]) for (const how of ['test', 'connect']) {
    const r = rig({ throws: new TypeError('invalid header value "Bearer ' + KEY + '"') }), said = await r.p[how](key).then((a) => JSON.stringify(a), (e) => util.inspect(e, { showHidden: true }) + e.stack + JSON.stringify(e))
    clean(said + everything(r), how)
  }
})

test('the key is only in the header of the connection, and gone from the memory after disconnecting', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emw-key-')), got = []
  const server = await serve((peer) => { peer.on('text', (text) => got.push(text)); peer.send(JSON.stringify({ type: 'connected' })); peer.send(JSON.stringify(say.joined())); peer.send(JSON.stringify(say.start())); peer.send(JSON.stringify(say.state())) })
  try {
    const child = spawn(process.execPath, ['--expose-gc', path.join(__dirname, 'key-child.js'), String(server.port), path.join(dir, 'memory')], { stdio: ['pipe', 'pipe', 'pipe'], cwd: dir })
    let out = ''
    child.stdout.on('data', (d) => { out += d }); child.stderr.on('data', (d) => { out += d }); child.stdin.end(KEY)
    assert.equal(await new Promise((r) => child.on('exit', r)), 0, out)
    assert.match(out, /"status":"playing"/); clean(out, 'the output of the program')
    const memory = (name) => fs.readFileSync(path.join(dir, 'memory-' + name), 'latin1')
    assert.ok(memory('during').includes(KEY), 'the search works: while connected the key is found')
    clean(memory('after'), 'the memory after disconnecting')
    const [{ url, headers }] = server.requests
    assert.deepEqual([server.requests.length, url, headers.authorization], [1, '/ws', 'Bearer ' + KEY])
    for (const [name, value] of Object.entries(headers)) if (name !== 'authorization') clean(name + value, 'the header ' + name)
    assert.deepEqual(got, ['{"type":"join_lobby","buy_in":2000}'])
  } finally { await server.close(); fs.rmSync(dir, { recursive: true, force: true }) }
})
