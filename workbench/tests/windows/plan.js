#!/usr/bin/env node
'use strict'
// Reads m614-windows-request.json: the order for one round of tests on the computers of GitHub. A push of this file starts the round.
//   node tests/windows/plan.js jobs <request.json>                            lines for $GITHUB_OUTPUT: what the jobs of the workflow need
//   node tests/windows/plan.js check <request.json> <release folder>          is this the build that the request expects?
//   node tests/windows/plan.js before <request.json> <new request.json>       the commit of the earlier release for the update test, and what build.sh of that commit has to expect; nothing when there is none
//   node tests/windows/plan.js built <exit code> <results> <release folder>   the result of the build job for report.js
//   node tests/windows/plan.js verdict <folder with the results of all jobs>  what came out; $NEEDS says how the jobs ended
const fs = require('node:fs'), path = require('node:path'), { createHash } = require('node:crypto')

const PARTS = ['system', 'package', 'launcher', 'defender', 'update', 'same-answers'], RUNNERS = ['windows-latest', 'windows-2025', 'windows-2022']
const AROUND = 20         // minutes for everything before and after the test itself: files, screen, browser, results
const LONGEST = 300       // GitHub ends a job after 360 minutes, whatever is asked for
const BUTTONS = [1, 2, 4, 6, 8, 10]      // the numbers of tables that the page offers: the test of the whole app clicks on one of them
const LEGS = 2            // the long run goes on in a second job when the first one was cut off

/** The checked request with every value filled in. A wrong word must not become a round that tests less than was meant. */
function plan(text) {
  const r = JSON.parse(text), wrong = (what) => { throw new Error('The request is not valid: ' + what) }
  const only = (x, names, where) => { for (const k of Object.keys(x)) if (!names.includes(k)) wrong('"' + k + '" is not known in ' + where) }
  const number = (v, from, to, what) => { if (!Number.isInteger(v) || v < from || v > to) wrong(what + ' must be ' + from + ' to ' + to); return v }, one = (v, list, what) => { if (!list.includes(v)) wrong(what + ' must be one of ' + list.join(', ')); return v }
  if (r.format !== 'm614-windows-request' || r.version !== 1) wrong('another format'); only(r, ['format', 'version', 'round', 'expect', 'before', 'tests', 'long'], 'the request'); number(r.round, 1, 1000, 'round')
  const wanted = (x, where, more = []) => { const { build = null, files = {} } = x; only(x, ['build', 'files', ...more], where); if (build !== null && !/^[0-9a-f]{16}$/.test(build)) wrong(where + '.build is no build id'); for (const [f, sum] of Object.entries(files)) if (!/^[\w.-]+$/.test(f) || !/^[0-9a-f]{64}$/.test(sum)) wrong(where + '.files, ' + f); return { build, files } }, { build, files } = wanted(r.expect || {}, 'expect')
  // The update test installs an earlier release first. It is built anew from its own commit, so its build id must be known.
  const before = r.before ? { commit: r.before.commit, ...wanted(r.before, 'before', ['commit']) } : null; if (before && (!/^[0-9a-f]{40}$/.test(before.commit || '') || !before.build)) wrong('before needs the commit of the earlier release, with 40 signs, and its build id')
  const tests = (r.tests || []).map((t) => {
    only(t, ['id', 'part', 'runner', 'scale', 'guard', 'minutes', 'tables'], 'a test'); if (!/^[a-z0-9-]{1,30}$/.test(t.id || '') || /^(plan|programs|build|verdict|long.*)$/.test(t.id)) wrong('the id of a test has small letters, digits and -, and is no name of another job: ' + t.id)
    const minutes = number(t.minutes ?? 45, 1, 150, 'minutes of ' + t.id); return { id: t.id, part: one(t.part ?? t.id, PARTS, 'part of ' + t.id), runner: one(t.runner ?? 'windows-latest', RUNNERS, 'runner of ' + t.id), scale: one(t.scale ?? 100, [100, 125, 150], 'scale of ' + t.id), guard: one(t.guard ?? false, [true, false], 'guard of ' + t.id) ? 'on' : 'off', tables: one(t.tables ?? 10, BUTTONS, 'tables of ' + t.id), minutes, limit: minutes + AROUND }
  })
  if (new Set(tests.map((t) => t.id)).size !== tests.length) wrong('two tests have the same id')
  let long = null; if (r.long) { only(r.long, ['minutes', 'tables', 'runner', 'guard'], 'long'); const minutes = number(r.long.minutes, 1, LONGEST, 'long.minutes'); long = { minutes, tables: number(r.long.tables ?? 10, 1, 10, 'long.tables'), runner: one(r.long.runner ?? 'windows-latest', RUNNERS, 'long.runner'), guard: one(r.long.guard ?? false, [true, false], 'long.guard') ? 'on' : 'off' } }
  if (!tests.length && !long) wrong('nothing is asked for'); if (tests.some((t) => t.part === 'update') !== Boolean(before)) wrong('the update test and the earlier release, "before", belong together')
  return { round: r.round, expect: { build, files }, before, tests, long, legs: long ? Array.from({ length: LEGS }, (_, i) => i + 1) : [], names: ['programs', 'build', ...tests.map((t) => t.id), ...(long ? ['long'] : [])] }
}

const read = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return null } }
const sumOf = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex')
/** What does not fit the request; an empty list is good. */
function differences({ expect }, release) {
  const about = read(path.join(release, 'BUILD-IDENTITY.json')), out = []; if (!about) return ['there is no BUILD-IDENTITY.json']
  if (expect.build && about.build !== expect.build) out.push('build ' + about.build + ' instead of ' + expect.build)
  for (const [f, sum] of Object.entries(expect.files)) { const at = path.join(release, f); if (!fs.existsSync(at)) out.push(f + ' was not built'); else if (sumOf(at) !== sum) out.push(f + ' has other bytes') }
  return out
}

/** What came out, one line for each part that was asked for. Only a result that says PASS is one: not a job that ended well without a result, and not one that was cut off. */
function verdict(folder, needs) {
  const have = fs.existsSync(folder) ? fs.readdirSync(folder) : [], ended = (job) => (needs[job] ? needs[job].result : 'missing')
  return JSON.parse(needs.plan.outputs.names).map((name) => {
    if (name === 'programs') return { name, ok: ended(name) === 'success', text: ended(name) }
    const from = (name === 'long' ? have.filter((n) => /^results-long-\d+$/.test(n)).sort() : ['results-' + name]).map((n) => read(path.join(folder, n, 'result.json'))).filter(Boolean), r = from.at(-1)      // the last job of the long run counts
    return r ? { name, ok: r.class === 'PASS', text: r.class + ', ' + r.passed + ' passed, ' + r.failed + ' failed, ' + r.skipped + ' skipped, ' + (r.minutes === null ? '' : r.minutes + ' minutes, ') + 'build ' + r.build + ', ' + r.where } : { name, ok: false, text: 'NO RESULT' + (name === 'build' || name === 'long' ? ', the job: ' + ended(name) : '') }
  })
}

module.exports = { BUTTONS, plan, differences, verdict }

if (require.main === module) {
  const [what, ...args] = process.argv.slice(2), stop = (text) => { console.error(text); console.log('::error title=request::' + text.replaceAll('\n', ' ')); process.exit(1) }
  try {
    if (what === 'jobs') { const p = plan(fs.readFileSync(args[0], 'utf8')); for (const [k, v] of Object.entries({ tests: p.tests, legs: p.legs, long: p.long || {}, names: p.names })) console.log(k + '=' + JSON.stringify(v)) }
    else if (what === 'check') {
      const p = plan(fs.readFileSync(args[0], 'utf8')), bad = differences(p, args[1]); if (bad.length) stop('This is not the build that the request expects: ' + bad.join('; '))
      console.log(p.expect.build || Object.keys(p.expect.files).length ? 'This is the build that the request expects.' : 'The request expects no certain build, so this one is only written down.')
    } else if (what === 'before') { const { round, before } = plan(fs.readFileSync(args[0], 'utf8')); if (before) { const { commit, ...expect } = before; fs.writeFileSync(args[1], JSON.stringify({ format: 'm614-windows-request', version: 1, round, expect, tests: [{ id: 'system' }] })); console.log(commit) } }
    else if (what === 'built') {
      const [code, results, release] = args, about = read(path.join(release, 'BUILD-IDENTITY.json')), log = fs.readFileSync(path.join(results, 'build.txt'), 'utf8').trimEnd().split('\n'), good = code === '0'
      if (about) for (const f of ['BUILD-IDENTITY.json', 'SHA256SUMS.txt']) if (fs.existsSync(path.join(release, f))) fs.copyFileSync(path.join(release, f), path.join(results, f))
      fs.writeFileSync(path.join(results, 'result.json'), JSON.stringify({ format: 'm614-result', version: 1, part: 'build', class: good ? 'PASS' : 'FAIL', build: about ? about.build : null, where: 'Linux', minutes: null, passed: good ? 1 : 0, failed: good ? 0 : 1, skipped: 0, reasons: good ? [] : log.slice(-8) }, null, 1) + '\n')
    } else if (what === 'verdict') {
      const list = verdict(args[0], JSON.parse(process.env.NEEDS)), good = list.filter((x) => x.ok), text = good.length + ' of ' + list.length + ' parts passed\n' + list.map((x) => (x.ok ? 'ok     ' : 'NOT OK ') + x.name + ': ' + x.text).join('\n')
      console.log(text + '\n::' + (good.length === list.length ? 'notice' : 'error') + ' title=verdict::' + text.replaceAll('%', '%25').replaceAll('\n', '%0A')); if (good.length < list.length) process.exitCode = 1
    } else stop('node tests/windows/plan.js jobs|check|before|built|verdict ..., see its first lines')
  } catch (e) { stop(e.message) }
}
