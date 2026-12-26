'use strict'
// What the long run does to the app while tables play: buttons, several requests at once, and faults on purpose (the names are those of STEPS in
// stability-plan.js). Each one gets the run r and the session s, checks at once that the app reacts as it should, and throws when it does not. It
// gives back what is worth knowing. After each one the run itself makes sure that all tables play again, and measures how long that took.
const fs = require('node:fs'), http = require('node:http'), path = require('node:path'), { spawnSync } = require('node:child_process')
const { sooner, wait } = require('./stability-host.js'), { atTheEdge } = require('./stability-plan.js')

const must = (right, text) => { if (!right) throw new Error(text) }
/** This cannot be tried here. It is told as "not tested", never as passed. */
class NotTested extends Error {}
/** Why no solver process could be ended or stopped. When nobody can look for one (Windows, see there), that is the reason, and not that none was there. */
const uncaught = (host) => new NotTested(host.unseen || 'no solver process could be caught while it was calculating')
const at = (v, id) => v.tables.find((g) => g.id === id), there = (pid) => { try { process.kill(pid, 0); return true } catch { return false } }

const steps = {
  async pause(r) {
    await r.post('/api/session/pause'); const a = await r.until((v) => !v.solver.busy, 3000, 'no solver process works after Pause'); await wait(1000); const b = await r.state()
    must(b.session.state === 'paused' && b.session.reason?.code === 'user', 'after Pause the state is ' + b.session.state); must(b.session.totals.decisions === a.session.totals.decisions && !b.solver.busy, 'something went on after Pause')
    await r.post('/api/session/resume')
  },

  async hold(r) {
    const table = 1 + r.count % r.tables; await r.post('/api/table/hold', { table }); const a = await r.state(); await wait(1200); const b = await r.state()
    must(at(b, table).held && at(b, table).stats.decisions === at(a, table).stats.decisions, 'table ' + table + ' went on although it was on hold'); must(r.tables === 1 || b.session.totals.decisions > a.session.totals.decisions, 'the other tables stood still too')
    await r.post('/api/table/release', { table }); return { table }
  },

  async speed(r, s) {
    const other = s.config.speed === 'normal' ? 'fast' : 'normal'; await r.post('/api/session/speed', { speed: other }); await wait(1500); const v = await r.state(); must(v.session.config.speed === other, 'the speed is ' + v.session.config.speed); await r.post('/api/session/speed', { speed: s.config.speed })
  },

  /** Forty requests at the same moment, right and wrong ones, each in a new connection, 24 at a time. Each must get its answer at once, and no table may do what it should not. More than 32 connections that have not shown the key yet are not allowed, and a browser opens six. */
  async burst(r, s) {
    const { hand } = at(await r.state(), 1), act = (body) => ['POST', '/api/table/act', { table: 1, hand, revision: 1, type: 'call', amount: 0, ...body }, 409], list = []
    for (let i = 0; i < 5; i++) {
      list.push(['GET', '/api/state', undefined, 200], ['GET', '/api/saves', undefined, 200], ['POST', '/api/session/speed', { speed: s.config.speed }, 200], ['POST', '/api/session/start', { config: s.config }, 409],      // it plays already
        act({}), act({ amount: 1.5, table: 11 }).with(3, 400), ['GET', '/api/nothing', undefined, 404], ['GET', '/api/state', undefined, 401, 'x'.repeat(64)])      // nobody plays a seat, no such table, no such page, a wrong key
    }
    const agent = new http.Agent({ keepAlive: false, maxSockets: 24 }), answers = await Promise.all(list.map(([method, url, body, , token]) => r.host.request(method, url, body, { agent, ...(token ? { token } : {}) }))).finally(() => agent.destroy()), wrong = answers.map((a, i) => [a.status, list[i]]).filter(([status, x]) => status !== x[3])
    must(!wrong.length, 'unexpected answers: ' + JSON.stringify(wrong.slice(0, 3)).slice(0, 400)); return { requests: list.length, slowestMs: Math.round(Math.max(...answers.map((a) => a.ms))) }
  },

  async stop(r, s) {
    await r.post('/api/session/stop'); const v = await r.state(); must(v.session.state === 'stopped' && !v.session.can.pause, 'after Stop the state is ' + v.session.state); await wait(700); must((await r.state()).session.totals.decisions === v.session.totals.decisions, 'something went on after Stop')
    await r.kept(s, v); await r.begin(s)
  },

  async emergency(r, s) {
    const began = performance.now(); await r.post('/api/session/emergency'); const v = await r.state(), ms = Math.round(performance.now() - began); must(v.session.state === 'emergency', 'after the emergency stop the state is ' + v.session.state)
    let unseen = false; must(await sooner(async () => { const { solvers } = await r.host.processes(); unseen = !solvers; return unseen || !solvers.count }, 2000 * r.slower, 50), 'solver processes went on after the emergency stop')      // Windows: the helper that looks at processes may not answer
    must((await r.host.request('POST', '/api/session/start', { config: s.config })).status === 409, 'a game could begin although the emergency stop was active'); must((await r.state()).session.totals.decisions === v.session.totals.decisions, 'something went on after the emergency stop')
    await r.post('/api/session/reset'); await r.kept(s, v); await r.begin(s); return { ms, ...(unseen ? { solverProcesses: 'could not be seen here' + (r.host.unseen ? ': ' + r.host.unseen : '') } : {}) }
  },

  async dashboard(r, s) {
    if (r.window && !atTheEdge(s.n, r.sessions.length)) {      // the window of the app stays, so somebody still looks, and play goes on
      r.close(); const a = await r.state(); await wait(7000); const b = await r.state(); must(b.session.state === 'running' && b.session.totals.decisions > a.session.totals.decisions, 'one of two dashboards was closed, and then the state was ' + b.session.state + (b.session.reason ? ' because of ' + b.session.reason.code : '')); await r.open(); return { window: 'stayed open' }
    }
    await r.window?.away(); r.close(); const began = performance.now(), v = await r.until((x) => x.session.state === 'paused', 15000, 'play pauses when no dashboard is open'); must(v.session.reason.code === 'dashboard-closed', 'paused because of ' + v.session.reason.code)
    const ms = Math.round(performance.now() - began); await r.open(); await r.window?.at(r.host.address); await r.post('/api/session/resume'); return { pausedAfterMs: ms }
  },

  async 'kill-solver'(r) {
    // One that only read what a finished hand says about the players (5.41) leaves no refused answer, so there is more than one try.
    for (let tries = 1; ; tries++) {
      const before = (await r.state()).session.totals.refused, pid = await r.host.solverProcess('SIGKILL'); if (!pid) throw uncaught(r.host)
      const began = performance.now(); try { await r.until((v) => v.session.totals.refused > before, 5000 * r.slower, 'the app notices that a solver process has gone'); return { noticedMs: Math.round(performance.now() - began), tries } } catch (e) { if (tries === 3 || !/not within/.test(e.message)) throw e }
    }
  },

  async 'freeze-solver'(r) {
    const can = () => { if (!r.host.canFreeze) throw new NotTested('here a process cannot be made to stand still from outside') }; can()
    const before = (await r.state()).session.totals.late, pid = await r.host.solverProcess('SIGSTOP'); if (!pid) { can(); throw uncaught(r.host) }
    const began = performance.now(); try { await r.until((v) => v.session.totals.late > before, 6000 * r.slower, 'the app notices that a solver process stands still') } catch (e) { try { process.kill(pid, 'SIGKILL') } catch { /* gone */ } throw e }
    const noticedMs = Math.round(performance.now() - began); if (!await sooner(() => !there(pid), 3000 * r.slower)) { process.kill(pid, 'SIGKILL'); throw new Error('the solver process that stood still was not ended') }
    return { noticedMs }
  },

  /** The programs change places while play is paused: Windows does not let go of a program that is in use, and between the two names the app would miss its solver. */
  async lie(r, s) {
    const program = r.standIn(); await calm(r); const exchanged = r.host.replaceSolver(program); await r.post('/api/session/resume'); if (!exchanged) throw new NotTested('the solver program could not be replaced')
    const a = (await r.state()).session.totals, until = Date.now() + Math.min(12000 * r.slower, Math.max(5000, s.ms / 12)); let released = 0, v
    try {
      while (Date.now() < until) {
        await wait(300); v = await r.state(); if (v.session.state === 'paused' && v.session.can.resume) await r.host.request('POST', '/api/session/resume', {}); if (v.session.state !== 'running') continue
        for (const g of v.tables) if (g.held) { released++; await r.host.request('POST', '/api/table/release', { table: g.id }) }
      }
    } finally { try { await calm(r) } catch { /* paused already, or it does not answer: the real solver comes back all the same */ } r.host.restoreSolver(); r.host.repair() }
    const b = v.session.totals, n = b.refused + b.late - a.refused - a.late; must(n > 0, 'none of the wrong answers was noticed'); return { decisions: b.decisions - a.decisions, refused: b.refused - a.refused, late: b.late - a.late, released }
  },

  async 'no-strategy'(r, s) {
    const file = r.host.strategy(s.config.solver); if (!file) throw new NotTested('solver ' + s.config.solver + ' has no strategy file')
    return without(r, file)
  },
  async 'no-solver'(r) { return without(r, r.host.solver) },

  /** One table with a seat of the user, in a game of its own: every kind of action that must be refused, and the right ones between them. */
  async seat(r, s) {
    await r.post('/api/session/stop'); const old = await r.state(); await r.kept(s, old)
    const { players, stage, stacks, you, ...rest } = s.config, config = { ...rest, tables: 1, mode: 'cash', seats: 4, stackBB: 60, ante: 'each', straddle: false, speed: 'max', you: true, seed: s.config.seed + 7 }
    await r.post('/api/session/start', { config }); await r.told(s, await r.until((v) => v.session.state === 'running', 60000 * r.slower, 'the game with a seat of the user begins'), 'seat')
    const refused = {}, turns = 4; let acts = 0
    const act = async (what, body, status, code) => { const a = await r.host.request('POST', '/api/table/act', body); must(a.status === status && (!code || a.json?.code === code), what + ': the answer was ' + a.status + ' ' + (a.json?.code || a.text.slice(0, 100))); if (status !== 200) refused[what] = (refused[what] || 0) + 1 }
    for (let i = 0; i < turns; i++) {
      const v = await r.until((x) => x.tables[0]?.turn, 60000 * r.slower, 'the user has to act'), g = v.tables[0], t = g.turn, right = { table: 1, hand: t.hand, revision: t.revision, type: t.canCheck ? 'check' : 'call', amount: 0 }
      await act('another table', { ...right, table: 2 }, 409, 'no-table'); await act('an older view of the table', { ...right, revision: t.revision - 1 }, 409, 'stale'); if (t.hand > 1) await act('an older hand', { ...right, hand: t.hand - 1 }, 409, 'stale')
      await act('a raise larger than all chips', { ...right, type: 'raise', amount: 99999999 }, 409, 'illegal'); await act('half a chip', { ...right, type: 'raise', amount: 1.5 }, 400, 'bad-request'); await act('an unknown action', { ...right, type: 'bet', amount: 100 }, 400, 'bad-request'); if (t.toCall > 0) await act('a check instead of a call', { ...right, type: 'check' }, 409, 'illegal')
      const w = await r.state(); must(w.tables[0].turn && w.tables[0].turn.revision === t.revision && w.tables[0].stats.decisions === g.stats.decisions, 'a refused action has changed the table')
      const both = await Promise.all([1, 2].map(() => r.host.request('POST', '/api/table/act', right))); must(both.filter((a) => a.status === 200).length === 1, 'the same action twice at once: ' + both.map((a) => a.status).join(' and ')); refused['the same action twice'] = (refused['the same action twice'] || 0) + 1
      acts++; await r.until((x) => !x.tables[0].turn || x.tables[0].turn.revision !== t.revision || x.tables[0].turn.hand !== t.hand, 5000 * r.slower, 'the table goes on after the action of the user')
    }
    await r.post('/api/session/stop'); await r.begin(s); return { acts, refused }
  },

  async 'kill-service'(r, s) {
    const v = await r.state(); r.expected = true; r.close(); if (!await r.host.killService()) { r.expected = false; await r.open(); throw r.host.unseen ? new NotTested(r.host.unseen) : new Error('the service could not be ended') }
    r.cut(s); const began = performance.now()
    await r.host.again(); await r.lives('the service was ended by force'); const ms = Math.round(performance.now() - began), w = await r.state(); must(w.session.state === 'idle', 'after a restart of the service the state is ' + w.session.state)
    await r.kept(s, v, true); await r.begin(s); return { readyMs: ms }
  },

  async restart(r, s) {
    const v = await r.state(); r.expected = true; r.close(); const over = await r.host.shut(); must(over.code === 0, 'the program ended with ' + JSON.stringify(over)); const began = performance.now()
    await r.host.open(); await r.lives('the program was closed and started again'); const ms = Math.round(performance.now() - began); await r.kept(s, v, true); await r.begin(s); return { readyMs: ms }
  },
}

/** Pauses play and waits until no solver process works any more. */
async function calm(r) { await r.post('/api/session/pause'); await r.until((v) => !v.solver.busy, 3000 * r.slower, 'no solver process works after Pause'); await wait(500) }

/** Takes a file away while tables play. The app must pause and say why; the file comes back through "Repair files". */
async function without(r, file) {
  if (!r.host.take(file)) {      // Windows: always in use by one of the tables
    await calm(r); const gone = r.host.take(file, 100); await r.post('/api/session/resume'); if (!gone) throw new NotTested('the file could not be moved: ' + path.basename(file))
  }
  const began = performance.now(), v = await r.until((x) => x.session.state === 'paused' && x.session.reason.code !== 'user', 20000 * r.slower, 'play pauses when ' + path.basename(file) + ' is missing'), ms = Math.round(performance.now() - began); must(/^solver-/.test(v.session.reason.code), 'paused because of ' + v.session.reason.code)
  await wait(500); r.host.repair(); await r.until((x) => x.session.can.resume && x.solver.status === 'ready', 90000 * r.slower, 'the solver is ready again after the repair'); must(fs.existsSync(file), 'the file did not come back'); fs.rmSync(path.join(r.host.aside, path.basename(file)), { force: true })
  await r.post('/api/session/resume'); return { file: path.basename(file), pausedAfterMs: ms }
}

/** Builds the program that gives wrong answers, when there is a compiler for it. */
function buildLiar(folder, windows) {
  const out = path.join(folder, windows ? 'lying-solver.exe' : 'lying-solver'), source = path.join(__dirname, 'lying-solver.cpp'); if (fs.existsSync(out)) return out
  for (const compiler of windows ? ['x86_64-w64-mingw32-g++-posix', 'x86_64-w64-mingw32-g++', 'g++'] : ['g++', 'clang++']) { const x = spawnSync(compiler, ['-std=c++17', '-O1', ...(windows ? ['-static'] : []), '-o', out, source], { stdio: 'ignore' }); if (x.status === 0 && fs.existsSync(out)) return out }
  throw new NotTested('there is no compiler here for the program that gives wrong answers (lying-solver.cpp). It can be given with --liar <file>')
}

module.exports = { steps, NotTested, buildLiar, must }
