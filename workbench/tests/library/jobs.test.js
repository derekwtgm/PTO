'use strict'
// The row of long calculations: one at a time, how far it is, cancelling, failing, and results that stay for a while.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { LIBRARY, wait, until, SENTENCE } = require('./helpers.js'), { Jobs, WAITING } = require(path.join(LIBRARY, 'jobs.js')), { UserError } = require('../../app/service/errors.js')

/** A job that a test moves on: begin with add(), then done(x), fails(e). */
function make(o) {
  const log = [], jobs = new Jobs({ log: (t) => log.push(t), changed: () => jobs.changes++, ...o }); jobs.changes = 0; jobs.log = log
  jobs.start = (text = 'Studying a hand', more = {}) => { const j = { began: 0 }; j.id = jobs.add({ what: 'study', text, work: (tools) => { j.began++; Object.assign(j, tools); return new Promise((done, fails) => Object.assign(j, { done, fails })) }, ...more }); return j }
  return jobs
}
const began = (j) => until('it begins', () => j.began), over = (jobs, j) => until('it is over', () => !['waiting', 'running'].includes(jobs.state(j.id).state))

test('one job at a time, in the order in which they came, and each result under its number', async () => {
  const jobs = make(); assert.deepEqual(jobs.view(), { job: null, last: null }); const a = jobs.start('Studying a hand'), b = jobs.start('Reviewing 3 hands'), c = jobs.start(); assert.match(a.id, /^[0-9a-f]{8}$/)
  await began(a); await wait(5); assert.equal(b.began, 0); assert.deepEqual(jobs.view().job, { id: a.id, what: 'study', text: 'Studying a hand', progress: 0, cancel: true, waiting: 2 }); assert.deepEqual(jobs.state(b.id), { state: 'waiting', text: 'Reviewing 3 hands', progress: 0 }); assert.equal(jobs.result(a.id), null)
  const before = jobs.changes; a.progress(0.25, 'Studying a hand: 1 of 4'); assert.equal(jobs.changes, before + 1); assert.deepEqual([jobs.view().job.progress, jobs.view().job.text], [0.25, 'Studying a hand: 1 of 4']); a.progress(0.1); assert.equal(jobs.view().job.progress, 0.25, 'never backwards'); assert.equal(jobs.changes, before + 1); a.progress(NaN); a.progress(7); assert.equal(jobs.view().job.progress, 1)
  a.done({ found: 1 }); await began(b); assert.deepEqual(jobs.result(a.id), { found: 1 }); assert.deepEqual(jobs.view().last, { id: a.id, what: 'study', ok: true, text: 'Finished: studying a hand.' }); assert.equal(jobs.view().job.id, b.id); assert.deepEqual(jobs.state(a.id), { state: 'done', text: 'Finished: studying a hand.', progress: 1 })
  a.progress(0.5, 'too late'); assert.equal(jobs.view().job.text, 'Reviewing 3 hands'); b.done(2); await began(c); c.done(3); await jobs.idle(); assert.deepEqual([b, c].map((j) => jobs.result(j.id)), [2, 3]); assert.deepEqual([a, b, c].map((j) => j.began), [1, 1, 1]); assert.equal(jobs.view().job, null)
})

test('a job that fails: the user reads why, and the next one begins', async () => {
  const jobs = make(), a = jobs.start(), b = jobs.start('Studying two hands'); await began(a); a.fails(new UserError('no-solver', 'The solver is missing.')); await began(b)
  assert.deepEqual(jobs.view().last, { id: a.id, what: 'study', ok: false, text: 'The solver is missing.' }); assert.throws(() => jobs.result(a.id), { name: 'UserError', code: 'no-solver' }); assert.deepEqual(jobs.log, []); assert.equal(jobs.state(a.id).state, 'failed')
  b.fails(new TypeError('x is not a function')); await over(jobs, b); assert.throws(() => jobs.result(b.id), (e) => e.code === 'job-failed' && e.status === 500 && SENTENCE.test(e.message) && !/x is not/.test(e.message)); assert.match(jobs.log[0], /study.*TypeError: x is not a function\n +at/s)
  const c = jobs.start('Adding hands', { work: () => { throw new Error('at once') } }); await over(jobs, c); assert.equal(jobs.view().last.ok, false); assert.equal(jobs.view().job, null)
})

test('cancelling: the running job is told, a waiting one never begins, and what comes afterwards does not count', async () => {
  const jobs = make(), a = jobs.start(), b = jobs.start(), c = jobs.start('Reviewing a hand'); await began(a); assert.equal(jobs.cancel('nobody'), false)
  assert.equal(jobs.cancel(b.id), true); assert.equal(jobs.state(b.id).state, 'cancelled'); assert.equal(jobs.view().last.text, 'Cancelled: studying a hand.'); assert.equal(jobs.view().last.cancelled, true)
  assert.equal(a.signal.aborted, false); assert.equal(jobs.cancel(a.id), true); assert.equal(a.signal.aborted, true); assert.equal(jobs.view().job.cancel, false); assert.equal(jobs.view().job.text, 'Cancelling'); a.progress(0.9, 'more'); assert.equal(jobs.view().job.text, 'Cancelling'); assert.equal(jobs.cancel(a.id), false, 'once is enough')
  a.done('found all the same'); await began(c); assert.equal(jobs.result(a.id), null); assert.equal(jobs.state(a.id).state, 'cancelled'); jobs.cancel(c.id); c.fails(new Error('aborted')); await jobs.idle(); assert.equal(jobs.state(c.id).state, 'cancelled'); assert.equal(jobs.result(c.id), null); assert.deepEqual(jobs.log, []); assert.equal(b.began, 0); assert.equal(jobs.cancel(c.id), false)
})

test('a job that does not listen cannot hold up the others', async () => {
  const jobs = make({ endsMs: 30 }), a = jobs.start(), b = jobs.start(); await began(a); jobs.cancel(a.id); await wait(5); assert.equal(b.began, 0); await began(b); assert.match(jobs.log[0], /did not end/); a.done(1); await wait(5); assert.equal(jobs.view().job.id, b.id); assert.equal(jobs.state(a.id).state, 'cancelled'); b.done(1); await jobs.idle(); assert.equal(jobs.result(b.id), 1)
})

test('all of them end when the program is halted or stops; after a halt new ones may come', async () => {
  const jobs = make({ endsMs: 40 }), a = jobs.start(), b = jobs.start(); await began(a); let halted = false; const end = jobs.halt().then(() => { halted = true }); await wait(5); assert.equal(halted, false); assert.equal(a.signal.aborted, true); assert.equal(jobs.state(b.id).state, 'cancelled'); a.fails(new Error('stopped')); await end; assert.equal(jobs.view().job, null)
  const c = jobs.start(); await began(c); c.done(5); await jobs.idle(); assert.equal(jobs.result(c.id), 5); const d = jobs.start(); await began(d); await jobs.close(); assert.equal(jobs.state(d.id).state, 'cancelled'); assert.throws(() => jobs.start(), { name: 'UserError', code: 'stopping' }); await make().close(); await make().halt()
})

test('results are forgotten after a while, and the row has an end', async () => {
  const jobs = make({ keptMs: 40 }), a = jobs.start(); await began(a); a.done(1); await jobs.idle(); assert.equal(jobs.result(a.id), 1); await until('forgotten', () => jobs.state(a.id) === null); assert.equal(jobs.result(a.id), null); assert.equal(jobs.cancel(a.id), false)
  const b = jobs.start(), rest = Array.from({ length: WAITING }, () => jobs.start()); assert.throws(() => jobs.start(), (e) => e.code === 'too-many' && SENTENCE.test(e.message)); jobs.cancel(rest[3].id); assert.ok(jobs.start().id); await began(b); await Promise.race([jobs.halt(), wait(5)]); b.done(); await jobs.idle()
})
