#!/usr/bin/env node
// The steps of tools/build.sh that need more than a shell line. Each one only reads the files named in its arguments.
//   texts    <program folder> <manual.pdf | ->       READ ME FIRST.txt and User Manual.pdf ("-": a placeholder, test builds only)
//   launcher <EightMax Workbench.exe> <manifest.txt> stops when the launcher does not carry this file list and version
//   lists    <program folder> <out folder>           files.nsh, app.ico and panel.bmp for installer/setup.nsi
//   portable <program folder> <new.zip>              the portable ZIP
//   source   <new.zip>                               the source of this app without anything a build made
//   identity <program folder> <release folder> <release|test>   BUILD-IDENTITY.json
//   sums     <folder>                                SHA256SUMS.txt over every other file in the folder
'use strict'
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process')
const { list, sha256, IDENTITY, STAMP } = require('./tree.js')
const { parse, LATER } = require('./pack.js'), { zip, folderEntries } = require('./zip.js')

const ROOT = path.resolve(__dirname, '..')
const LAUNCHER = 'EightMax Workbench.exe', README = 'READ ME FIRST.txt', MANUAL = 'User Manual.pdf', REPAIR = 'repair.dat'
const PANEL = '0b111c'            // the dark panel in the Setup window; the icon stands on it
const fail = (text) => { console.error('build: ' + text); process.exit(1) }
const put = (file, data) => { fs.writeFileSync(file, data); fs.utimesSync(file, STAMP, STAMP) }

// ---- texts ----

/** A one-page PDF that nobody can take for the manual. */
function placeholder() {
  const lines = ['PLACEHOLDER - THIS IS NOT THE MANUAL', 'This file belongs to a test build of EightMax Workbench.', 'A test build is not meant for use. Please get the released version.']
  const page = 'BT /F1 18 Tf 60 760 Td ' + lines.map((l, i) => (i ? '0 -30 Td ' : '') + (i ? '/F1 12 Tf ' : '') + '(' + l + ') Tj').join(' ') + ' ET'
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    '<< /Length ' + page.length + ' >>\nstream\n' + page + '\nendstream', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
  let out = '%PDF-1.4\n'
  const at = objects.map((body, i) => { const here = out.length; out += (i + 1) + ' 0 obj\n' + body + '\nendobj\n'; return here })
  const table = out.length
  return out + 'xref\n0 6\n0000000000 65535 f \n' + at.map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + table + '\n%%EOF\n'
}

/** How the title of the manual for a program begins. info: its build.json. docs/manual/build.js compares the text of the manual with the same names and gives the PDF this title. */
const titled = ({ name, version, milestone, solver }) => name + ' ' + version + ', milestone ' + milestone + ', solver ' + solver.version + ' - '

function texts(program, manual) {
  const text = fs.readFileSync(path.join(ROOT, 'installer/readme-first.txt'), 'utf8')
  if (/[^\r\n\x20-\x7e]/.test(text)) fail('installer/readme-first.txt must be plain ASCII, so that every editor shows it correctly')
  put(path.join(program, README), text.replace(/\r?\n/g, '\r\n'))
  const pdf = manual === '-' ? placeholder() : fs.readFileSync(manual)
  if (!pdf.toString('latin1', 0, 5).startsWith('%PDF-')) fail('The manual is not a PDF file: ' + manual)
  if (manual !== '-') {
    const title = titled(JSON.parse(fs.readFileSync(path.join(program, 'app/build.json'), 'utf8')))
    if (!pdf.includes('/Title (' + title)) fail('The manual belongs to another program. The title of the PDF must begin with "' + title + '": ' + manual)
  }
  put(path.join(program, MANUAL), pdf)
}

// ---- launcher ----

function launcher(exe, manifestFile) {
  const data = fs.readFileSync(exe)
  if (data.toString('latin1', 0, 2) !== 'MZ') fail('The launcher is not a Windows program')
  if (!data.includes(fs.readFileSync(manifestFile))) fail('The launcher does not carry the file list of this build')
  if (!data.includes(Buffer.from(IDENTITY.version, 'utf16le'))) fail('The launcher is not version ' + IDENTITY.version + ' (launcher/src/version.h)')
}

// ---- lists for the installer ----

const windows = (rel) => rel.replaceAll('/', '\\')
const folderOf = (rel) => rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : ''

function lists(program, out) {
  const all = list(program), last = [REPAIR, LAUNCHER]
  for (const rel of last) if (!all.includes(rel)) fail(rel + ' is missing in the program folder')
  // repair.dat and the launcher come last: until then the old pair can still put the old version back.
  const files = [...all.filter((f) => !last.includes(f)), ...last]
  const folders = new Set()
  for (const f of files) for (let d = folderOf(f); d; d = folderOf(d)) folders.add(d)
  const deepest = [...folders].sort().reverse()
  const bytes = files.reduce((sum, f) => sum + fs.statSync(path.join(program, f)).size, 0)
  const info = JSON.parse(fs.readFileSync(path.join(program, 'app/build.json'), 'utf8'))
  const macro = (name, lines) => '!macro ' + name + '\n' + lines.map((l) => '  ' + l + '\n').join('') + '!macroend\n\n'
  let folder = null
  const copy = files.filter((f) => !LATER(f)).flatMap((f) => {      // the others are in repair.dat, and the launcher unpacks them at the first start
    const lines = folderOf(f) === folder ? [] : ['SetOutPath "$INSTDIR' + (folderOf(f) && '\\' + windows(folderOf(f))) + '"']
    folder = folderOf(f)
    return [...lines, 'File "${PROGRAM}/' + f + '"']
  })
  put(path.join(out, 'files.nsh'), '; Made by tools/release.js from the program folder. Changes here are lost.\n'
    + '!define APP_VERSION "' + info.version + '"\n!define APP_VERSION_FOUR "' + info.version + '.' + info.milestone.split('.')[1] + '"\n'
    + '!define APP_MILESTONE "' + info.milestone + '"\n!define APP_BUILD "' + info.build + '"\n'
    + '!define APP_KB ' + Math.ceil(bytes / 1024) + '\n!define PANEL_COLOR "' + PANEL + '"\n\n'
    + macro('COPY_FILES', copy)
    + macro('EACH_FILE DO', files.map((f) => '!insertmacro ${DO} "' + windows(f) + '"'))
    + macro('EACH_FOLDER DO', deepest.map((d) => '!insertmacro ${DO} "' + windows(d) + '"')))
  // One dark pixel; the Setup window stretches it to the size of the panel.
  const bmp = Buffer.alloc(58), [r, g, b] = Buffer.from(PANEL, 'hex')
  bmp.write('BM', 0, 'latin1'); bmp.writeUInt32LE(58, 2); bmp.writeUInt32LE(54, 10); bmp.writeUInt32LE(40, 14)
  bmp.writeInt32LE(1, 18); bmp.writeInt32LE(1, 22); bmp.writeUInt16LE(1, 26); bmp.writeUInt16LE(24, 28); bmp.writeUInt32LE(4, 34)
  bmp.set([b, g, r], 54)
  put(path.join(out, 'panel.bmp'), bmp)
  // NSIS stores the time of every file it packs, so the icon needs the fixed one too.
  put(path.join(out, 'app.ico'), fs.readFileSync(path.join(ROOT, 'launcher/icon.ico')))
}

// ---- portable ZIP ----

const portable = (program, file) => put(file, zip(folderEntries(program, LAUNCHER.replace(/\.exe$/, ''), list(program).filter((rel) => !LATER(rel)))))

// ---- source ----

// Not in the source package: the test results and the progress report are made after it and delivered beside it; the packed strategy files are
// inputs with their own places (docs/BUILD.md). The PowerShell scripts of the tests are in it as text, with ".txt" after their names: a virus scanner
// may not like an archive with scripts, and nobody starts one by accident. docs/BUILD.md says how they get their names back.
const OUTSIDE = new Set(['evidence', 'docs/report', 'strategy']), SCRIPT = /\.ps1$/i, TEXT = '.txt'
const MADE = { folders: new Set(['.git', '.idea', '.vscode', '__pycache__', 'build', 'dist', 'node_modules', 'obj', 'out']),
  files: /(\.(o|obj|res|exe|dll|pdb|pyc|log|tmp|swp|bak|zip)|~)$|^(\.DS_Store|Thumbs\.db)$/i }

function source(out) {
  const kept = [], left = []
  const walk = (rel) => {
    const here = fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true }), twice = (name) => name.endsWith(TEXT) && SCRIPT.test(name.slice(0, -TEXT.length)) && here.some((e) => e.name === name.slice(0, -TEXT.length))      // in an unpacked source package: the script has its name again, and the text is still there
    for (const e of here) {
      const at = rel ? rel + '/' + e.name : e.name
      if (OUTSIDE.has(at) || twice(e.name) || (e.isDirectory() ? MADE.folders.has(e.name) : MADE.files.test(e.name) || !e.isFile())) left.push(at)
      else if (e.isDirectory()) walk(at)
      else kept.push(at)
    }
  }
  walk('')
  const guide = kept.includes('docs/BUILD.md') ? null : 'installer/BUILD.md'
  if (guide && !kept.includes(guide)) fail('BUILD.md is missing: the source package must say how to build')
  fs.writeFileSync(out, zip(kept.map((rel) => {
    const data = fs.readFileSync(path.join(ROOT, rel))
    return { name: 'workbench/' + (rel === guide ? 'docs/BUILD.md' : SCRIPT.test(rel) ? rel + TEXT : rel), data, mode: data.toString('latin1', 0, 2) === '#!' ? 0o755 : 0o644 }
  })))
  console.log('source: ' + kept.length + ' files' + (left.length ? '; left out: ' + left.sort().join(', ') : ''))
}

// ---- identity ----

function tools() {
  const first = (file, args) => { try { return execFileSync(file, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).split('\n')[0].trim() } catch { return 'not found' } }
  const os = /^PRETTY_NAME="?([^"\n]*)/m.exec(fs.existsSync('/etc/os-release') ? fs.readFileSync('/etc/os-release', 'utf8') : '')
  const packages = {}
  for (const p of ['g++-mingw-w64-x86-64-posix', 'binutils-mingw-w64-x86-64', 'mingw-w64-x86-64-dev', 'libz-mingw-w64-dev', 'nsis']) packages[p] = first('dpkg-query', ['-W', '-f=${Version}', p])
  return { system: os ? os[1] : process.platform, node: process.version, 'zlib inside node': process.versions.zlib, compiler: first('x86_64-w64-mingw32-g++-posix', ['--version']),
    windres: first('x86_64-w64-mingw32-windres', ['--version']), makensis: first('makensis', ['-VERSION']), packages }
}

function identity(program, release, kind) {
  const info = JSON.parse(fs.readFileSync(path.join(program, 'app/build.json'), 'utf8'))
  const pins = require('./inputs.json').windows
  const about = (dir, rel) => { const data = fs.readFileSync(path.join(dir, rel)); return { size: data.length, sha256: sha256(data) } }
  const made = (rel) => rel === LAUNCHER ? 'compiled from launcher/ by this build' : rel === REPAIR ? 'packed from the files of this build' : undefined
  const inside = {}
  for (const rel of list(program)) {
    const pin = pins[rel.replace(/^app\//, '')]
    inside[rel] = { ...about(program, rel), ...(pin ? { origin: 'input' } : made(rel) ? { origin: made(rel) } : {}) }
  }
  const { solver, study, runtime } = info
  put(path.join(release, 'BUILD-IDENTITY.json'), JSON.stringify({
    ...IDENTITY, build: info.build,
    kind: kind === 'release' ? 'release' : 'TEST BUILD - not for use',
    solver, study, runtime,
    release: Object.fromEntries(list(release).filter((f) => !/^(BUILD-IDENTITY\.json|SHA256SUMS\.txt)$/.test(f)).map((f) => [f, about(release, f)])),
    program: inside,
    inputs: Object.fromEntries(Object.entries(pins).map(([rel, pin]) => ['app/' + rel, { sha256: pin.sha256, obtained: pin.obtained }])),
    tools: tools(),
    repeatable: 'The same source, inputs and tools give the same bytes. docs/BUILD.md in the source package explains every step.',
  }, null, 2) + '\n')
}

// ---- sums ----

function sums(folder) {
  const names = fs.readdirSync(folder, { withFileTypes: true }).filter((e) => e.isFile() && e.name !== 'SHA256SUMS.txt').map((e) => e.name).sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)))
  put(path.join(folder, 'SHA256SUMS.txt'), names.map((n) => sha256(fs.readFileSync(path.join(folder, n))) + '  ' + n + '\n').join(''))
}

module.exports = { LAUNCHER, README, MANUAL, REPAIR, parse, titled }

if (require.main === module) {
  const steps = { texts: [texts, 2], launcher: [launcher, 2], lists: [lists, 2], portable: [portable, 2], source: [source, 1], identity: [identity, 3], sums: [sums, 1] }
  const [name, ...args] = process.argv.slice(2), step = steps[name]
  if (!step || args.length !== step[1]) fail('usage: node tools/release.js ' + Object.keys(steps).join(' | ') + ' ... (see the first lines of the file)')
  step[0](...args)
}
