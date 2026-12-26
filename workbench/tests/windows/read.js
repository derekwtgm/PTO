#!/usr/bin/env node
'use strict'
// Reads a run of .github/workflows/m614-windows.yml without its artifacts, while it runs or afterwards, and puts the files of its results
// together again (report.js explains how they travel). It only reads.
//   node tests/windows/read.js [last | <run id>] [<folder for the files>] [--repo <owner/name>]      with the program "gh"
//   node tests/windows/read.js --saved <folder> [<folder for the files>]                             from answers that were saved before
// Every answer of GitHub is saved below <folder for the files>/answers. Exit code: 0 all passed, 1 something did not, 3 not finished yet and nothing
// wrong so far.
const fs = require('node:fs'), path = require('node:path'), { spawnSync } = require('node:child_process')
const { together, OVER } = require('./report.js')

const WORKFLOW = 'm614-windows.yml', args = process.argv.slice(2), option = (name) => { const i = args.indexOf(name); return i < 0 ? null : args.splice(i, 2)[1] }
const saved = option('--saved'), repo = option('--repo') || ownRepo(), run = saved ? 'last' : args.shift() || 'last', TO = path.resolve(args.shift() || 'windows results')
const minutes = (from, to) => Math.round((new Date(to) - new Date(from)) / 6000) / 10

/** The repository this copy came from. */
function ownRepo() {
  const url = spawnSync('git', ['-C', __dirname, 'remote', 'get-url', 'origin'], { encoding: 'utf8' }).stdout || '', m = /([^/:]+\/[^/]+?)(?:\.git)?\/?\s*$/.exec(url)
  return m ? m[1] : null
}
/** One answer of the REST interface as text, or null when there is none (the log of a job that still runs). name: the file it is saved in. */
function ask(name, what) {
  if (saved) { const file = path.join(saved, name); return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null }
  if (!repo) throw new Error('Say which repository: --repo <owner/name>')
  const r = spawnSync('gh', ['api', 'repos/' + repo + '/' + what], { encoding: 'utf8', maxBuffer: 1 << 28 })
  if (r.error) throw new Error('The program "gh" is needed: ' + r.error.message)
  if (r.status !== 0) return null
  fs.mkdirSync(path.join(TO, 'answers'), { recursive: true }); fs.writeFileSync(path.join(TO, 'answers', name), r.stdout); return r.stdout
}
/** All pages of a list. */
function pages(name, what, pick) {
  const out = []
  for (let page = 1; ; page++) { const text = ask(name + '-' + page + '.json', what + (what.includes('?') ? '&' : '?') + 'per_page=100&page=' + page); if (text === null) return out; const list = pick(JSON.parse(text)); out.push(...list); if (list.length < 100) return out }
}

function read() {
  let id = run
  if (id === 'last' && !saved) { const text = ask('runs.json', 'actions/workflows/' + WORKFLOW + '/runs?per_page=1'), [r] = text ? JSON.parse(text).workflow_runs : []; if (!r) throw new Error('No run of ' + WORKFLOW + ' was found'); id = r.id }
  const text = ask('run.json', 'actions/runs/' + id); if (!text) throw new Error('There is no run ' + id)
  const about = JSON.parse(text), jobs = pages('jobs', 'actions/runs/' + about.id + '/jobs', (x) => x.jobs)
  console.log('Run ' + about.id + ', commit ' + about.head_sha.slice(0, 9) + ', ' + about.created_at + ': ' + about.status + (about.conclusion ? ', ' + about.conclusion : '')); let bad = 0, open = about.status === 'completed' ? 0 : 1
  for (const j of jobs) {
    const over = j.status === 'completed', steps = j.steps || [], failed = steps.filter((s) => s.conclusion === 'failure').map((s) => s.name), now = steps.findLast((s) => s.status === 'in_progress')
    const head = '\n' + j.name + ': ' + (over ? j.conclusion : j.status) + (j.started_at ? ', ' + minutes(j.started_at, over ? j.completed_at : Date.now()) + ' min' : '')
    if (over && j.conclusion === 'skipped') { console.log(head); continue }
    const notes = over || j.started_at ? pages('notices-' + j.id, 'check-runs/' + j.id + '/annotations', (x) => x) : [], log = over ? ask('log-' + j.id + '.txt', 'actions/jobs/' + j.id + '/logs') : null
    const sets = [...together(notes.map((n) => n.message)), ...(log ? together([log]) : [])], files = new Map(), lost = sets.filter((s) => s.problem), folder = path.join(TO, j.name.replace(/[^\w.-]+/g, '-'))
    for (const s of sets) for (const [name, data] of s.files) if (name !== OVER && !(files.has(name) && files.get(name).length >= data.length)) files.set(name, data)      // the log has the whole file where a notice has its end
    for (const [name, data] of files) { const file = path.join(folder, ...name.split('/').map((p) => p.replace(/[<>:"\\|?*]/g, '_')).filter((p) => p !== '..')); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data) }
    const r = files.has('result.json') ? JSON.parse(files.get('result.json')) : null
    console.log(head + (r ? ' | ' + r.class + ': ' + r.passed + ' passed, ' + r.failed + ' failed, ' + r.skipped + ' skipped | build ' + r.build + ' | ' + r.where : ''))
    if (failed.length) console.log('  failed steps: ' + failed.join(' | '))
    if (now) console.log('  now: ' + now.name + ' (' + steps.filter((s) => s.status === 'completed').length + ' of ' + steps.length + ' steps are over)')
    for (const reason of r ? r.reasons : []) console.log('  - ' + reason)
    for (const n of notes.filter((x) => !/^emw1 /.test(x.message)).reverse().slice(-20)) console.log('  ' + (n.annotation_level === 'notice' ? '' : n.annotation_level + ': ') + (n.title ? n.title + ': ' : '') + n.message.slice(0, 600))
    for (const s of lost) if (!sets.some((x) => x.set === s.set && !x.problem)) console.log('  results "' + s.set + '" cannot be read: ' + s.problem)
    if (files.size) console.log('  ' + files.size + ' files from ' + sets.filter((s) => !s.problem).map((s) => s.set).join(', ') + ' in ' + folder)
    if (!over) open++; else if (j.conclusion !== 'success' || (r && r.class !== 'PASS')) bad++
  }
  if (!jobs.length && !open) { bad++; console.log('  GitHub has started no job. Probably it could not read the workflow or the request.') }
  // The job "verdict" knows more: a first part of the long run may end without a result when a second one goes on with it.
  const verdict = jobs.find((j) => j.name === 'verdict' && j.status === 'completed'); process.exitCode = verdict ? (verdict.conclusion === 'success' ? 0 : 1) : bad ? 1 : open ? 3 : 0
}

read()
