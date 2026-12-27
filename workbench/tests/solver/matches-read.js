#!/usr/bin/env node
'use strict'
// Matches of the solver versions on the computers of GitHub (.github/workflows/m614-matches.yml): shares them out, packs a result into the log of its job, and gets the results back. The counts around the rule for all-ins (m614-checks.yml) go the same way.
//   node tests/solver/matches-read.js plan <m614-matches-request.json>          for the workflow: which computers play what (or count what: m614-checks-request.json)
//   node tests/solver/matches-read.js pack <result.json>                        for the workflow: the result as text between two marks
//   node tests/solver/matches-read.js <run id> <result.json> [<owner/name>]     with the program "gh": all results of a run, joined (<owner/name>: another repository than the one of this folder). Exit code: 0 complete, 3 something is still missing, 1 something went wrong
//   node tests/solver/matches-read.js files <run id> <folder> [<owner/name>]    the same without joining: each result as a file of its own, named after its job (for the counts; tests/solver/second-count.js joins its shares)
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), zlib = require('node:zlib'), { spawnSync } = require('node:child_process'), { createHash } = require('node:crypto')
const single = process.argv[2] === 'files', [what, file, given] = process.argv.slice(single ? 3 : 2), hash = (x) => createHash('sha256').update(x).digest('hex'), BEGIN = 'emw-matches begin ', END = 'emw-matches end', fail = (text, code = 1) => { console.error(text); process.exit(code) }
if (!what || !file) fail('See the first lines of tests/solver/matches-read.js', 2)

/** The results that stand in a log. Before each line GitHub writes the time. */
function unpack(log) {
  const lines = log.split(/\r?\n/).map((x) => x.replace(/^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z /, '')), at = lines.findIndex((x) => x.startsWith(BEGIN)), to = lines.indexOf(END, at + 1); if (at < 0 || to < 0) return null
  const data = zlib.gunzipSync(Buffer.from(lines.slice(at + 1, to).join(''), 'base64')); if (hash(data) !== lines[at].slice(BEGIN.length)) throw new Error('the result was damaged on its way'); return data
}

if (what === 'plan') {
  const { format, shares } = JSON.parse(fs.readFileSync(file, 'utf8')), counts = format === 'm614-checks-request', right = (x) => /^[a-z]+(:[1-9]\d?\/[1-9]\d?)?$/.test(x.part) && (counts ? /^(second:.+|played|noticed)$/.test(x.part) : Number.isInteger(x.seconds) && x.seconds > 0 && x.seconds <= 600)
  if ((format !== 'm614-matches-request' && !counts) || !Array.isArray(shares) || !shares.length || shares.length > 24 || !shares.every(right) || new Set(shares.map((x) => x.part)).size !== shares.length) fail('The request is wrong')
  console.log('shares=' + JSON.stringify(shares.map(({ part, seconds }) => ({ part, seconds }))))
} else if (what === 'pack') { const data = fs.readFileSync(file); console.log(BEGIN + hash(data)); for (const line of zlib.gzipSync(data, { level: 9 }).toString('base64').match(/.{1,2000}/g)) console.log(line); console.log(END) }
else {
  const url = spawnSync('git', ['-C', __dirname, 'remote', 'get-url', 'origin'], { encoding: 'utf8' }).stdout || '', repo = given || (/([^/:]+\/[^/]+?)(?:\.git)?\/?\s*$/.exec(url) || [])[1] || fail('Which repository? Give it as <owner/name>', 2)
  const ask = (path_) => { const r = spawnSync('gh', ['api', 'repos/' + repo + '/' + path_], { encoding: 'utf8', maxBuffer: 1 << 28 }); if (r.error) throw r.error; return r.status === 0 ? r.stdout : null }
  const text = ask('actions/runs/' + what + '/jobs?per_page=100'); if (!text) fail('There is no run ' + what); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emw-matches-read-')), found = []; let open = 0, bad = 0
  for (const j of JSON.parse(text).jobs) {
    const min = Math.round((new Date(j.completed_at || Date.now()) - new Date(j.started_at)) / 6000) / 10; console.log(j.name + ': ' + (j.conclusion || j.status) + ', ' + min + ' min'); if (j.name === 'plan') { if (j.conclusion && j.conclusion !== 'success') bad++; continue }
    if (j.status !== 'completed') { open++; continue } if (j.conclusion !== 'success') bad++
    const log = ask('actions/jobs/' + j.id + '/logs'), data = log && unpack(log); if (!data) { bad++; console.log('  without a result'); continue }
    if (single) { const f = path.join(file, j.name.replace(/[^a-z0-9]+/gi, '-') + '.json'); fs.mkdirSync(file, { recursive: true }); fs.writeFileSync(f, data); found.push(f); console.log('  ' + f); continue }
    const f = path.join(dir, found.length + '.json'); fs.writeFileSync(f, data); found.push(f); const r = JSON.parse(data); console.log('  ' + r.matches.length + ' matches, ' + r.layers.length + ' layers, source ' + r.files.source)
  }
  if (found.length && !single) { const r = spawnSync(process.execPath, [path.join(__dirname, 'matches541.js'), 'join', path.resolve(file), ...(found.length > 1 ? found : [found[0]])], { encoding: 'utf8' }); console.log((r.stdout + r.stderr).trim()); if (r.status === 1) bad++; else if (r.status) open++ }
  fs.rmSync(dir, { recursive: true, force: true }); process.exitCode = bad ? 1 : open || !found.length ? 3 : 0
}
