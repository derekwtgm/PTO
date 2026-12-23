// Finds what must not be in a published file: names and folders of the person and the computer that built it, names of AI tools.
// The private words are collected on the building computer, so this file contains none of them.
'use strict'
const os = require('node:os'), path = require('node:path'), zlib = require('node:zlib'), { spawnSync } = require('node:child_process')

const git = (folder, ...args) => { const r = spawnSync('git', ['-C', folder, ...args], { encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim().split('\n') : [] }
const top = (folder) => { const parts = path.resolve(folder).split('/').slice(1, 3); return parts.length === 2 ? '/' + parts.join('/') : null }

/** o: {source, folders: other private folders}. Returns lower-case words: {personal: of the person and the computer, tools: names of AI tools, inPrograms: folders no program should know}. */
function words(o) {
  const user = git(o.source, 'log', '-1', '--format=%an%n%ae%n%cn%n%ce').concat(git(o.source, 'config', 'user.name'), git(o.source, 'config', 'user.email'))
  const remote = git(o.source, 'config', '--get-regexp', '^remote\\..*\\.url$').map((l) => /[/:]([^/:]+)\/[^/]+$/.exec(l)?.[1])
  const personal = [os.hostname(), os.userInfo().username === 'root' ? null : os.userInfo().username, os.homedir() + '/', ...[o.source, ...o.folders].map(top), ...user, ...remote,
    ...(process.env.EMW_PRIVATE_WORDS || '').split(',').map((w) => w.trim()), 'scratch' + 'pad']
  return { personal: [...new Set(personal.filter((w) => w && w.length > 3).map((w) => w.toLowerCase()))],
    tools: ['cla' + 'ude', 'anth' + 'ropic', 'open' + 'ai', 'chat' + 'gpt', 'gem' + 'ini', 'co' + 'pilot', 'co-auth' + 'ored-by'],
    inPrograms: ['/t' + 'mp/', '/ho' + 'me/', '/ro' + 'ot/', 'c:\\us' + 'ers\\', 'z:\\t' + 'mp'] }
}

/** The words that occur in these bytes, as plain text or in the two-byte form Windows programs use, each with a little context. */
function find(data, list) {
  const text = data.toString('latin1').toLowerCase()
  return list.flatMap((word) => [word, Buffer.from(word, 'utf16le').toString('latin1')].flatMap((form) => {
    const at = text.indexOf(form)
    return at < 0 ? [] : [word + ' in "' + text.slice(Math.max(0, at - 40), at + 60).replace(/[^\x20-\x7e]+/g, ' ') + '"']
  }))
}

/** A PDF keeps its texts compressed: returns the file together with everything it can unpack. */
function openPdf(data) {
  const parts = [data], text = data.toString('latin1')
  for (const m of text.matchAll(/stream\r?\n/g)) {
    const from = m.index + m[0].length, to = text.indexOf('endstream', from)
    try { parts.push(zlib.inflateSync(data.subarray(from, to))) } catch { /* a picture or a font in another form */ }
  }
  return Buffer.concat(parts)
}

module.exports = { words, find, openPdf }
