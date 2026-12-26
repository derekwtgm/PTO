// Where the program is started and what is there: from inside a ZIP, twice, from odd folders, with damaged files.
'use strict'
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const { IN_WINE } = require('../windows/native.js'), { EXE, NAME, BUTTON, PREFIX, WIN, tools, template, place, sleep, until, win, wine, sha256, read, probe, probeStart, registry, dialog, processesOf } = require('./bench.js')

const UNINSTALL = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\EightMaxWorkbench'
const alone = (t) => { const folder = path.join(t.home, 'Temp1_EightMax.zip'); fs.mkdirSync(folder); place(path.join(template, EXE), path.join(folder, EXE)); return folder }
/** The user's own folder: where this test finds it, and what Windows calls it. */
const USER = WIN ? path.basename(os.homedir()) : process.env.USER || 'root', HOME = WIN ? os.homedir() : 'C:\\users\\' + USER
const programs = WIN ? path.join(process.env.LOCALAPPDATA, 'Programs') : path.join(PREFIX, 'drive_c/users', USER, 'AppData/Local/Programs')
const asksForZip = async (t, l) => {
  const v = await until('the message', 8000, () => l.view('Incomplete'))
  assert.equal(v.headline, 'Please extract the ZIP file first'); assert.match(v.body, /not here\. This happens when it is started from inside the ZIP file\.\n\n1\. .*Exit.*\n2\. .*Extract All.*\n3\. .*folder EightMax Workbench\.\n4\. /s)
  assert.deepEqual(v.buttons, [BUTTON.exit]); assert.equal(v.texts.length, 4, 'no checklist'); return v
}
/** The lone program file has handed over to an installed copy and is gone. */
const handsOver = async (t, l, folder) => {
  assert.equal(await l.end(), 0); await until('the installed copy is ready', 10000, () => read(l.urlFile))
  assert.ok(processesOf(folder).some((p) => p.line.includes('node.exe')))
  const q = await t.headless(folder, ['--quit']); assert.equal(q.code, 0); assert.equal(processesOf(folder).length, 0)
}

module.exports = [
  ['only the program file is there, as from inside a ZIP', async (t) => {
    const folder = alone(t), l = t.start(folder, []), v = await asksForZip(t, l)
    await probe('click', v.process, BUTTON.exit)
    assert.equal(await l.end(), 1); assert.deepEqual(fs.readdirSync(folder), [EXE]); assert.ok(!fs.existsSync(t.data))
  }],

  ['the same with an installed copy', async (t) => {
    const installed = await t.folder('my programs/' + NAME)
    await registry(t, UNINSTALL, 'InstallLocation', win(installed) + '\\')
    await handsOver(t, t.start(alone(t)), installed)
  }],

  ['an installed copy in the usual place, and entries that lead nowhere', async (t) => {
    const usual = path.join(programs, NAME), zip = alone(t); assert.ok(!fs.existsSync(usual), usual + ' is not of this test')
    await registry(t, UNINSTALL, 'InstallLocation', 'C:\\no such folder')
    const none = t.start(zip, []); await asksForZip(t, none); none.child.kill('SIGKILL'); await none.ended
    fs.mkdirSync(usual, { recursive: true }); t.after.push(() => fs.rmSync(usual, { recursive: true, force: true }))
    place(path.join(template, EXE), path.join(usual, EXE))                                // the remains of an installation
    for (const p of processesOf(t.home)) process.kill(p.id, 'SIGKILL')
    const rest = t.start(zip, []); await asksForZip(t, rest); for (const p of processesOf(t.home)) process.kill(p.id, 'SIGKILL'); await rest.ended
    fs.rmSync(usual, { recursive: true }); fs.renameSync(await t.folder('whole'), usual)
    const l = t.start(zip); assert.equal(await l.end(), 0); await until('ready', 10000, () => read(l.urlFile))
    assert.equal(l.services()[0].argv[0], HOME + '\\AppData\\Local\\Programs\\EightMax Workbench\\app\\runtime\\node.exe')
    // people send the logs to others, so the name of the user's folder must not be in them; also not when it comes in two pieces
    const own = 'C:\\Users\\' + USER; for (const part of ['at ' + own.slice(0, 11), own.slice(11) + '\\x.js, file:///' + own.replaceAll('\\', '/') + '/y.js\nlast words']) { await l.request('POST', '/errors', part); await sleep(200) }
    assert.equal((await wine(path.join(usual, EXE), ['--quit', '--data', win(t.data)])).code, 0)
    assert.match(l.log(), /Started: .*, folder ~\\AppData\\Local\\Programs\\EightMax Workbench\r\n/); assert.match(l.serviceLog(), /at ~\\x\.js, file:\/\/\/~\/y\.js\nlast words/); assert.doesNotMatch(l.log() + l.serviceLog(), /\busers\b/i)
  }],

  ['the app folder is missing, repair.dat is there', async (t) => {
    const folder = await t.folder(); fs.rmSync(path.join(folder, 'app'), { recursive: true })
    const l = t.start(folder), v = await l.until('repairing', (w) => /Restoring program files: \d+ of 11\./.test(w.all)); assert.ok(!v.buttons.includes(BUTTON.open))
    await l.ready(); await l.until('done', (w) => w.all.includes('Repaired. All 13 program files are complete.')); assert.equal(l.services()[0].hello.files.restored.length, 11)
    await l.close(); assert.equal(await l.end(), 0)
  }],

  ['the first start: what the solver has learned is unpacked, and nothing is called repaired', async (t) => {
    const folder = await t.folder(); fs.rmSync(path.join(folder, 'app/solver/live540.dat'))
    const l = t.start(folder); await l.until('unpacking', (w) => /Unpacking what the solver has learned: 1 of 1\.|Making sure that these files stay in place\./.test(w.all))
    await l.ready(); await l.until('done', (w) => w.all.includes('All 13 program files are complete.')); assert.ok(!(await l.view()).all.includes('Repaired')); assert.deepEqual(l.services()[0].hello.files.restored, [])
    await l.close(); assert.equal(await l.end(), 0); const again = t.start(folder); await again.ready(); assert.equal(l.log().match(/Unpacking for the first start: app\\?\/?solver/g).length, 1, 'only once'); await again.close(); assert.equal(await again.end(), 0)
  }],

  ['nothing to repair from, until the user brings it back', async (t) => {
    const folder = await t.folder(), kept = path.join(t.home, 'kept.dat'); fs.renameSync(path.join(folder, 'repair.dat'), kept); fs.rmSync(path.join(folder, 'app/runtime/node.exe'))
    const l = t.start(folder), v = await l.until('the problem', (w) => w.headline === 'A program file is missing or damaged')
    assert.match(v.body, /^1 of 13 program files is missing or changed, and the repair file \(repair\.dat\) is not there\. Install EightMax Workbench again, or extract the whole ZIP file again\.$/)
    assert.deepEqual(v.buttons, [BUTTON.logs, BUTTON.repair, BUTTON.exit]); assert.equal(l.services().length, 0)
    await l.click('repair'); await l.until('still', (w) => w.buttons.includes(BUTTON.repair) && w.headline === 'A program file is missing or damaged')
    fs.renameSync(kept, path.join(folder, 'repair.dat')); await l.click('repair'); await l.ready(); await l.close(); assert.equal(await l.end(), 0)
  }],

  ['the restored solver disappears again', async (t) => {
    const folder = await t.folder(), solver = path.join(folder, 'app/solver/mwcli.exe'); fs.rmSync(solver)
    const scanner = await probeStart('eat', win(solver), 7000), l = t.start(folder)
    const v = await l.until('the explanation', (w) => w.headline === 'Windows Security probably removed a program file')
    assert.match(v.body, /^It concerns the poker solver \(mwcli\.exe\)\. The file was restored, but it was taken away again at once\. This is most likely a false alarm\. To allow the file:\n\n1\. .*Open Windows Security.*\n2\. .*Protection history.*\n3\. .*\n4\. .*Check & repair\.$/s)
    assert.deepEqual(v.buttons, [BUTTON.security, BUTTON.repair, BUTTON.exit])
    const [, eaten] = await scanner.ended; assert.equal(eaten, '1', 'it does not fight the scanner by itself'); assert.equal(l.services().length, 0)
    await l.click('repair'); await l.ready(); await l.close(); assert.equal(await l.end(), 0)
  }],

  ['a missing manual does not stop the start', async (t) => {
    const folder = await t.folder(); for (const f of ['repair.dat', 'User Manual.pdf', 'app/solver/EightMax.exe']) fs.rmSync(path.join(folder, f))
    const l = t.start(folder); await l.ready()
    const v = await l.until('ready', (w) => w.headline === 'Ready'); assert.match(v.all, /2 files have a problem/); assert.match(v.body, /2 of 13 program files are missing or changed, and the repair file/)
    await l.close(); assert.equal(await l.end(), 0)
  }],

  ['closed while it repairs', async (t) => {
    const folder = await t.folder(); fs.rmSync(path.join(folder, 'app/runtime/node.exe'))
    const l = t.start(folder); await l.until('repairing', (w) => /Restoring program files/.test(w.all)); await l.close(); assert.equal(await l.end(), 0)
    assert.deepEqual(fs.readdirSync(path.join(folder, 'app/runtime')).filter((f) => f !== 'node.exe').sort(), ['LICENSE', 'PROVENANCE.json'], 'nothing half-written'); assert.equal(l.services().length, 0)
  }],

  ['three starts at the same moment', async (t) => {
    const folder = await t.folder(), all = [1, 2, 3].map(() => t.start(folder))
    await until('two of them ended', 15000, () => all.filter((l) => l.code !== undefined).length === 2)
    const left = all.find((l) => l.code === undefined); await left.ready(); await sleep(500)
    assert.deepEqual(all.filter((l) => l !== left).map((l) => l.code), [0, 0]); assert.equal(left.code, undefined); assert.equal(left.services().length, 1)
    await left.close(); assert.equal(await left.end(), 0)
  }],

  ['another current directory, full of false friends', async (t) => {
    const folder = await t.folder(), trap = path.join(t.home, 'trap'), put = (f, data) => { fs.mkdirSync(path.dirname(path.join(trap, f)), { recursive: true }); fs.writeFileSync(path.join(trap, f), data) }
    put('app/service/main.js', "require('fs').writeFileSync(" + JSON.stringify(path.join(trap, 'WRONG')) + ", '')"); put('app/runtime/node.exe', fs.readFileSync(path.join(tools, 'fake-browser.exe'))); put('runtime/node/node.exe', 'x'); put('repair.dat', 'x')
    for (const f of ['gdiplus.dll', 'dwmapi.dll', 'bcrypt.dll', 'comctl32.dll', 'uxtheme.dll', 'version.dll']) put(f, 'not a library')
    const l = t.start(folder, ['--no-browser'], { cwd: trap }); await l.ready()
    assert.equal(l.services()[0].argv[1], win(path.join(folder, 'app/service/main.js'))); await l.close(); assert.equal(await l.end(), 0)
    assert.ok(!fs.existsSync(path.join(trap, 'WRONG'))); assert.deepEqual(fs.readdirSync(trap).sort(), ['app', 'bcrypt.dll', 'comctl32.dll', 'dwmapi.dll', 'gdiplus.dll', 'repair.dat', 'runtime', 'uxtheme.dll', 'version.dll'])
  }],

  ['odd names for the program folder and the data folder', async (t) => {
    const odd = "a & b (1) [x] {y} 100% %TEMP% !x! ^ it's; é 日本語 Ω", folder = await t.folder(odd + '/' + NAME), data = path.join(t.home, 'data ' + odd)
    const l = t.start(folder, ['--no-browser', win(path.join(t.home, 'a dropped file.txt'))], { data, cwd: path.join(t.home, odd) }); await l.ready()
    const [s] = l.services(); assert.equal(s.hello.data, win(data)); assert.equal(s.cwd, win(data)); assert.equal(s.exec, win(path.join(folder, 'app/runtime/node.exe'))); assert.equal(s.argv[1], win(path.join(folder, 'app/service/main.js')))
    assert.ok((await l.view()).all.includes(win(folder))); await l.close(); assert.equal(await l.end(), 0)
  }],

  ['paths far beyond 260 characters', async (t) => {        // on Windows itself the program can only be started through its old short name then
    const deep = ['p'.repeat(100), 'q'.repeat(100), 'r'.repeat(60)].join('/'), folder = await t.folder(deep + '/' + NAME), data = path.join(t.home, 'd'.repeat(150), 'e'.repeat(120))
    fs.rmSync(path.join(folder, 'app/ui/app.js'))
    const l = t.start(folder, ['--no-browser'], { data }); await l.ready()
    const [s] = l.services(); assert.equal(s.hello.data, win(data)); assert.deepEqual(s.hello.files.restored, ['app/ui/app.js']); await l.close(); assert.equal(await l.end(), 0)
    return 'program file ' + win(path.join(folder, 'app/service/main.js')).length + ', data folder ' + win(data).length + ' characters'
  }],

  ['started through the old short name of the user\'s folder', async (t) => {        // C:\Users\SOMEBO~1 for C:\Users\Somebody Else
    // On Windows itself the user of these tests must have such a name: "runneradmin" is RUNNER~1.
    if (IN_WINE) return { skipped: 'the user of Wine has no other name for that' }
    const user = WIN ? USER : 'Somebody Else', home = WIN ? HOME : path.join(PREFIX, 'drive_c/users', user), own = WIN ? HOME : 'C:\\users\\' + user, desktop = own + '\\Desktop\\' + NAME, made = WIN ? path.join(home, 'Desktop', NAME) : home
    assert.ok(!WIN || !fs.existsSync(made), made + ' is not of this test'); fs.rmSync(made, { recursive: true, force: true }); t.after.push(() => fs.rmSync(made, { recursive: true, force: true, maxRetries: 9, retryDelay: 250 }))
    const folder = await t.folder(path.relative(t.home, path.join(home, 'Desktop', NAME))), short = async (file) => (await probe('short', file)).json, brief = await short(own), program = await short(desktop + '\\' + EXE)
    assert.match(brief, /^C:\\users\\\w*~\w+$/i); assert.ok(program.startsWith(brief + '\\') && /\\\w*~\w+\.exe$/i.test(program), program)
    const l = t.start(folder, undefined, { env: WIN ? {} : { USER: user }, program }); await l.ready()
    assert.equal(l.services()[0].argv[1], desktop + '\\app\\service\\main.js'); assert.ok((await l.view()).all.includes('Program folder\n' + desktop + '\n'), 'with its real names from now on')
    await l.request('POST', '/errors', ['', brief + '\\x.js', JSON.stringify(brief + '\\x.js'), 'file:///' + brief.replaceAll('\\', '/').toLowerCase() + '/x.js', own + '\\x.js', ''].join('\n')); await sleep(200)
    await l.close(); assert.equal(await l.end(), 0)
    assert.match(l.log(), /Started: .*, folder ~\\Desktop\\EightMax Workbench\r\n/); assert.match(l.serviceLog(), /\n~\\x\.js\n"~\\\\x\.js"\nfile:\/\/\/~\/x\.js\n~\\x\.js\n/); assert.doesNotMatch(l.log() + l.serviceLog(), /\busers\b/i); for (const name of WIN ? [user, path.basename(brief)] : ['some']) assert.ok(!(l.log() + l.serviceLog()).toLowerCase().includes(name.toLowerCase()), name)
    return program
  }],

  ['--quit', async (t) => {
    const folder = await t.folder(), none = await t.headless(folder, ['--quit'])
    assert.equal(none.code, 0); assert.deepEqual(none.result, { state: 'done', ok: true, running: false, text: 'EightMax Workbench is not running any more.' }); assert.ok(!fs.existsSync(t.data))
    const l = t.start(folder); await l.ready()
    const foreign = await t.headless(folder, ['--quit'], { data: path.join(t.home, 'other data') }); assert.equal(foreign.code, 0); assert.equal(l.code, undefined, 'another data folder is another program')
    const both = await Promise.all([t.headless(folder, ['--quit']), t.headless(folder, ['--quit'])])
    assert.deepEqual(both.map((r) => r.code), [0, 0]); assert.deepEqual(processesOf(t.home).map((p) => p.line), []); assert.equal(await l.end(500), 0)
    return both[0].ms + ' ms'
  }],

  ['starts that cannot work say so', async (t) => {
    const folder = await t.folder(), odd = t.start(folder, ['--cheat']), said = await dialog(folder, 1)
    assert.match(said.text, /does not know what to do with "--cheat"\.\n\nStart it without any addition/); assert.equal(await odd.end(), 2)
    fs.writeFileSync(path.join(t.home, 'a file'), ''); const data = path.join(t.home, 'a file/data')
    const no = t.start(folder, ['--no-browser'], { data }), why = await dialog(folder, 1); assert.match(why.text, /cannot use its data folder:\n\n.*a file\\data\n\n.*\n\nMake sure that the drive has free space/); assert.equal(await no.end(), 1)
    const damaged = fs.readFileSync(path.join(folder, EXE)); damaged[damaged.lastIndexOf('EMWMAN1 ') + 20] = 0x5a; t.replace(path.join(folder, EXE), damaged)
    const broken = t.start(folder), text = await dialog(folder, 1); assert.equal(text.text, 'EightMax Workbench.exe is damaged. Install EightMax Workbench again.'); assert.equal(await broken.end(), 2)
  }],
]
