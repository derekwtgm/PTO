// The parts from the inside, and what the build produces.
'use strict'
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { execFile, execFileSync } = require('node:child_process'), { promisify } = require('node:util')
const { ROOT, WORK, EXE, WIN, tools, template, win, wine, sha256, read } = require('./bench.js')

/** What the build produces is looked at where it is built. */
const onLinux = ([title, run]) => [title, WIN ? () => ({ skipped: 'needs the compiler of the Linux build' }) : run]

module.exports = [
  ['building blocks', async (t) => {
    await t.folder()
    const r = await wine(path.join(tools, 'unit.exe'), [win(path.join(t.home, 'scratch'))])
    assert.equal(r.code, 0, r.out)
    return r.out.trim()
  }],

  onLinux(['two builds are identical, whatever the folder', async (t) => {
    const folder = await t.folder(), list = path.join(t.home, 'list.txt'), out = path.join(t.home, 'other folder', 'x.exe')
    fs.writeFileSync(list, require(path.join(ROOT, 'tools/pack.js')).manifest(folder))
    const temporary = path.join(t.home, 'tmp'); fs.mkdirSync(temporary)
    const said = await promisify(execFile)('bash', [path.join(ROOT, 'launcher/build.sh'), list, out], { cwd: '/', env: { ...process.env, TMPDIR: temporary, JOBS: '1' } })
    assert.deepEqual(said, { stdout: '', stderr: '' }); assert.deepEqual(fs.readdirSync(temporary), [])
    assert.equal(sha256(fs.readFileSync(out)), sha256(fs.readFileSync(path.join(template, EXE))))
    return Math.round(fs.statSync(out).size / 1024) + ' KB, SHA-256 ' + sha256(fs.readFileSync(out)).slice(0, 16)
  }]),

  onLinux(['the program file', () => {
    const exe = fs.readFileSync(path.join(template, EXE)), pe = exe.readUInt32LE(0x3c), optional = pe + 24
    assert.equal(exe.toString('latin1', pe, pe + 4), 'PE\0\0')
    assert.equal(exe.readUInt16LE(pe + 4), 0x8664, 'x64')
    assert.equal(exe.readUInt32LE(pe + 8), 0, 'no time of the build')
    assert.equal(exe.readUInt16LE(optional + 68), 2, 'a program with windows, so Windows never opens a console for it')
    assert.equal(exe.readUInt16LE(optional + 70) & 0x160, 0x160, 'random addresses, no code in data')
    const names = execFileSync('x86_64-w64-mingw32-objdump', ['-p', path.join(template, EXE)], { encoding: 'utf8', maxBuffer: 1e8 }).match(/DLL Name: \S+/g).map((l) => l.slice(10).toLowerCase())
    const windows = ['kernel32.dll', 'user32.dll', 'gdi32.dll', 'gdiplus.dll', 'comctl32.dll', 'dwmapi.dll', 'ole32.dll', 'shell32.dll', 'advapi32.dll', 'bcrypt.dll', 'msvcrt.dll']
    assert.deepEqual(names.filter((n) => !windows.includes(n)), [], 'only libraries that every Windows 10 has')
    // What the app must never do (SPEC.md section 0) would need one of these.
    const text = exe.toString('latin1')
    for (const word of ['SendInput', 'mouse_event', 'keybd_event', 'SetWindowsHook', 'GetAsyncKeyState', 'ReadProcessMemory', 'WriteProcessMemory', 'CreateRemoteThread', 'PrintWindow', 'GetWindowDC', 'SetCursorPos', 'WSAStartup', 'URLDownload', 'InternetOpen', 'WinHttp']) assert.ok(!text.includes(word), word)
    for (const word of [ROOT, WORK, '/home/', '/tmp/', 'C:\\Users']) assert.ok(!text.includes(word) && !text.includes(Buffer.from(word, 'utf16le').toString('latin1')), 'a path of the building computer: ' + word)
    const manifest = text.slice(text.indexOf('<assembly'), text.indexOf('</assembly>'))
    for (const word of ['asInvoker', 'PerMonitorV2', '{8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}', 'longPathAware', 'Common-Controls']) assert.ok(manifest.includes(word), word)
  }]),

  ['one version everywhere', () => {
    const { IDENTITY } = require(path.join(ROOT, 'tools/tree.js')), header = read(path.join(ROOT, 'launcher/src/version.h')), exe = fs.readFileSync(path.join(template, EXE)).toString('utf16le')
    const four = IDENTITY.version + '.' + IDENTITY.milestone.split('.')[1]
    assert.ok(header.includes('APP_NAME "' + IDENTITY.name + '"') && header.includes('APP_VERSION "' + IDENTITY.version + '"') && header.includes('APP_VERSION_FOUR "' + four + '"') && header.includes('APP_VERSION_NUMBERS ' + four.replaceAll('.', ', ')), 'launcher/src/version.h does not fit tools/tree.js')
    assert.ok(read(path.join(ROOT, 'launcher/launcher.manifest')).includes('version="' + four + '"'), 'launcher/launcher.manifest does not fit')
    for (const text of ['FileVersion\0' + four, 'ProductVersion\0' + IDENTITY.version, 'ProductName\0' + IDENTITY.name]) assert.ok(exe.replace(/\0+/g, '\0').includes(text) || fs.readFileSync(path.join(template, EXE)).subarray(1).toString('utf16le').replace(/\0+/g, '\0').includes(text), text)
    return four
  }],
]
