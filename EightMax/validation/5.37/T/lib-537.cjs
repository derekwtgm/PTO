'use strict';
// EightMax 5.37 package T: shared helpers of threads-537.cjs, checkpoint-537.cjs and gpu-537.cjs.
// measure(): runs one program and returns exit status, wall time and the peak resident memory of that process:
//   linux:   python3 -I wraps the program and reads getrusage(RUSAGE_CHILDREN).ru_maxrss after it ends: the peak of the
//            program, but never below the wrapper's own RSS at the fork (rusage-floor.txt: a child of an 8.6 MiB parent reads
//            9.6 MiB; Linux keeps the larger of the pre-exec and the program's high-water mark), so figures near
//            10 MiB are not the program's;
//   win32:   Windows PowerShell starts the program and polls Process.PeakWorkingSet64 every 50 ms (a lower bound:
//            growth in the last interval before the exit can be missed);
//   neither: no external figure (null, with the reason).
// The engine's own processPeakRssMiB (training, --hu-solve) is reported beside it where the engine prints one.
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), os = require('node:os'), crypto = require('node:crypto');

const sha256File = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const sha256Text = (t) => crypto.createHash('sha256').update(t).digest('hex');
const arg = (argv, k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && i + 1 < argv.length ? argv[i + 1] : d; };
const flag = (argv, k) => argv.includes('--' + k);

const PY = `import json, resource, subprocess, sys, time
t = time.perf_counter()
try:
    r = subprocess.run(sys.argv[4:], stdout=open(sys.argv[1], 'wb'), stderr=open(sys.argv[2], 'wb'), timeout=float(sys.argv[3]))
    code = r.returncode; to = False
except subprocess.TimeoutExpired:
    code = None; to = True
print(json.dumps({'exit': code, 'timedOut': to, 'seconds': time.perf_counter() - t, 'maxrssKiB': resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss}))
`;// PowerShell 5.1 compatible; the arguments go as one string after a space (a value starting with '-' would be read as a
// parameter name by -File); arguments with spaces or quotes are quoted by quote()
const PS = `param([string]$Out, [string]$Err, [double]$Limit, [string]$Exe, [string]$ArgLine)
$sw = [Diagnostics.Stopwatch]::StartNew()
$p = Start-Process -FilePath $Exe -ArgumentList $ArgLine -RedirectStandardOutput $Out -RedirectStandardError $Err -PassThru -NoNewWindow
$null = $p.Handle
$pk = 0; $to = $false
while (-not $p.HasExited) { try { $p.Refresh(); if ($p.PeakWorkingSet64 -gt $pk) { $pk = $p.PeakWorkingSet64 } } catch { }; if ($sw.Elapsed.TotalSeconds -gt $Limit) { $to = $true; try { $p.Kill() } catch { } }; Start-Sleep -Milliseconds 50 }
$p.WaitForExit()
$code = if ($to) { 'null' } else { [string]$p.ExitCode }
Write-Output ('{"exit":' + $code + ',"timedOut":' + $(if ($to) { 'true' } else { 'false' }) + ',"seconds":' + $sw.Elapsed.TotalSeconds.ToString([Globalization.CultureInfo]::InvariantCulture) + ',"peakBytes":' + $pk + '}')
`;
let helperDir = null;
function helpers() {
  if (!helperDir) { helperDir = fs.mkdtempSync(path.join(os.tmpdir(), 'em537t-')); fs.writeFileSync(path.join(helperDir, 'rss.py'), PY); fs.writeFileSync(path.join(helperDir, 'rss.ps1'), PS); }
  return helperDir;
}
function hasPython() { const r = cp.spawnSync('python3', ['-I', '-c', 'import resource'], { encoding: 'utf8' }); return r.status === 0; }
let method = null;
function rssMethod(forced) {
  if (forced) return forced;
  if (method) return method;
  method = process.platform === 'win32' ? 'powershell-poll' : (process.platform === 'linux' && hasPython() ? 'python-rusage' : 'none');
  return method;
}
const quote = (a) => (/[\s"]/.test(a) ? '"' + String(a).replace(/"/g, '\\"') + '"' : String(a));
// returns { exit, timedOut, wallSeconds, peakRssMiB, peakRssMethod, stdout, stderr }
function measure(prog, args, { cwd, env, timeoutMs = 1800000, forceMethod } = {}) {
  const m = rssMethod(forceMethod), d = helpers(), tag = crypto.randomBytes(6).toString('hex');
  const out = path.join(d, tag + '.out'), err = path.join(d, tag + '.err');
  let r, info = null;
  const t0 = process.hrtime.bigint();
  if (m === 'python-rusage') {
    r = cp.spawnSync('python3', ['-I', path.join(d, 'rss.py'), out, err, String(timeoutMs / 1000), prog, ...args.map(String)], { cwd, env, encoding: 'utf8', timeout: timeoutMs + 120000, killSignal: 'SIGKILL' });
  } else if (m === 'powershell-poll') {
    const ps = process.platform === 'win32' ? 'powershell.exe' : (process.env.EM_PWSH || 'pwsh');   // pwsh: tests of this path on Linux
    r = cp.spawnSync(ps, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(d, 'rss.ps1'), '-Out', out, '-Err', err, '-Limit', String(timeoutMs / 1000), '-Exe', prog, '-ArgLine', ' ' + args.map(quote).join(' ')], { cwd, env, encoding: 'utf8', timeout: timeoutMs + 120000, killSignal: 'SIGKILL' });
  } else {
    r = cp.spawnSync(prog, args.map(String), { cwd, env, encoding: 'utf8', timeout: timeoutMs, killSignal: 'SIGKILL', maxBuffer: 1 << 28 });
  }
  const wall = Number(process.hrtime.bigint() - t0) / 1e9;
  const timedOut = !!(r.error && r.error.code === 'ETIMEDOUT');
  let stdout, stderr;
  if (m === 'none') { stdout = r.stdout || ''; stderr = r.stderr || ''; info = { exit: r.status }; }
  else {
    try { info = JSON.parse((r.stdout || '').trim().split('\n').pop()); } catch { info = { exit: null, wrapperError: ((r.stderr || '') + (r.error ? String(r.error) : '')).slice(0, 400) }; }
    stdout = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : ''; stderr = fs.existsSync(err) ? fs.readFileSync(err, 'utf8') : '';
    fs.rmSync(out, { force: true }); fs.rmSync(err, { force: true });
  }
  let peak = null;
  if (m === 'python-rusage' && info.maxrssKiB != null) peak = info.maxrssKiB / 1024;
  if (m === 'powershell-poll' && info.peakBytes != null && info.peakBytes > 0) peak = info.peakBytes / 1048576;
  return { exit: timedOut ? null : ('exit' in info ? info.exit : r.status), timedOut: timedOut || !!info.timedOut, wallSeconds: info.seconds != null ? Number(info.seconds) : wall,
    peakRssMiB: peak == null ? null : Math.round(peak * 10) / 10, peakRssMethod: m, ...(info.wrapperError ? { wrapperError: info.wrapperError } : {}), stdout, stderr };
}
function lastJson(text) { const lines = String(text).trim().split('\n'); for (let i = lines.length - 1; i >= 0; i--) { try { return JSON.parse(lines[i]); } catch { /* next */ } } return null; }
function machine(mwcli) {
  const cpus = os.cpus();
  const hw = cp.spawnSync(mwcli, ['--hardware'], { encoding: 'utf8' });
  return { platform: process.platform, arch: process.arch, osRelease: os.release(), cpuModel: cpus.length ? cpus[0].model : null,
    logicalProcessors: typeof os.availableParallelism === 'function' ? os.availableParallelism() : cpus.length, totalMemoryMiB: Math.round(os.totalmem() / 1048576),
    node: process.version, loadAverage: process.platform === 'win32' ? null : os.loadavg(), hardware: lastJson(hw.stdout) };
}
function program(p) {
  const b = cp.spawnSync(p, ['--build-id'], { encoding: 'utf8' });
  return { file: path.basename(p), sha256: sha256File(p), bytes: fs.statSync(p).size, build: (b.stdout || '').trim().replace(/^EightMaxBuild=/, '') };
}
// replace local absolute paths in a JSON text (evidence files must not contain them)
// (each path also in its JSON-escaped form and with forward slashes, for Windows paths)
function hidePaths(text, pairs) {
  let t = text;
  for (const [p, w] of pairs) if (p) for (const v of new Set([p.replace(/\\/g, '\\\\'), p, p.replace(/\\/g, '/')])) t = t.split(v).join(w);
  return t;
}
function dropPath(o, dotted) { const ks = dotted.split('.'); let x = o; for (let i = 0; i < ks.length - 1; i++) { if (!x || typeof x !== 'object') return; x = x[ks[i]]; } if (x && typeof x === 'object') delete x[ks[ks.length - 1]]; }
const median = (a) => { const s = a.filter((x) => x != null).slice().sort((p, q) => p - q); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
module.exports = { sha256File, sha256Text, arg, flag, measure, lastJson, machine, program, hidePaths, dropPath, median, rssMethod };
