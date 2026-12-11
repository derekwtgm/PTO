#!/usr/bin/env python3
"""EightMax Workbench 0.37.0 Milestone 6.4 - development probe of the bundled EightMax 5.35 solver program.

Runs one mwcli program (the bundled Windows mwcli.exe in CI, or the Linux build of the same 5.35 source in the development
container) on the committed probe inputs and compares what it computes with the hashes the Linux build produced:

  * training state files: SHA-256 of the whole state (deterministic: same spec, deals and seed -> same bytes, any thread count)
  * one node query per case: the solver's average strategy (exact floats) and the action list
  * one EV query per case: the IEEE-754 bit patterns (evBits) of every action EV, and status "completed"

Node and EV outputs carry timing fields, so whole-file hashes of those outputs are NOT compared; the decisive numbers are.
It also measures, for every training run, wall time, CPU time and peak memory of the solver process, and checks a few faults
(missing state, truncated state, malformed spec, malformed request, a run killed part-way). Nothing here is part of the package.

Usage: python -I solver-probe-0370m64.py MWCLI PROBE_DIR OUT_DIR [--threads 1,2,4] [--build BUILD_ID]
(--build: the build id the program must report; default the 5.35 build. Used for the 5.1 rollback program.)
Exit code: 0 when every comparison and fault check passed, 1 otherwise.
"""
import hashlib, json, os, platform, subprocess, sys, time

IS_WIN = os.name == 'nt'


def sha(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def peak_and_cpu_windows(proc):
    """Peak working set (bytes) and CPU seconds of an exited process whose handle Popen still holds."""
    import ctypes
    from ctypes import wintypes

    class PMC(ctypes.Structure):
        _fields_ = [('cb', wintypes.DWORD), ('PageFaultCount', wintypes.DWORD), ('PeakWorkingSetSize', ctypes.c_size_t),
                    ('WorkingSetSize', ctypes.c_size_t), ('QuotaPeakPagedPoolUsage', ctypes.c_size_t),
                    ('QuotaPagedPoolUsage', ctypes.c_size_t), ('QuotaPeakNonPagedPoolUsage', ctypes.c_size_t),
                    ('QuotaNonPagedPoolUsage', ctypes.c_size_t), ('PagefileUsage', ctypes.c_size_t),
                    ('PeakPagefileUsage', ctypes.c_size_t)]
    h = wintypes.HANDLE(int(proc._handle))
    pmc = PMC(); pmc.cb = ctypes.sizeof(PMC)
    peak = None
    if ctypes.WinDLL('psapi').GetProcessMemoryInfo(h, ctypes.byref(pmc), pmc.cb):
        peak = int(pmc.PeakWorkingSetSize)
    ft = [wintypes.FILETIME() for _ in range(4)]
    cpu = None
    if ctypes.WinDLL('kernel32').GetProcessTimes(h, *[ctypes.byref(x) for x in ft]):
        k = (ft[2].dwHighDateTime << 32) | ft[2].dwLowDateTime
        u = (ft[3].dwHighDateTime << 32) | ft[3].dwLowDateTime
        cpu = (k + u) / 1e7
    return peak, cpu


def run(cmd, timeout=600, kill_after=None):
    """Run one solver command; return dict(exit, stdout, stderr, wallSeconds, cpuSeconds, peakBytes, killed)."""
    t0 = time.perf_counter()
    if not IS_WIN:
        import resource
        r0 = resource.getrusage(resource.RUSAGE_CHILDREN)
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    killed = False
    try:
        out, err = p.communicate(timeout=kill_after if kill_after else timeout)
    except subprocess.TimeoutExpired:
        p.kill(); killed = True
        out, err = p.communicate()
    wall = time.perf_counter() - t0
    peak = cpu = None
    if IS_WIN:
        try:
            peak, cpu = peak_and_cpu_windows(p)
        except Exception as e:  # measurement only
            err += ('\n[probe] memory measurement failed: %s' % e).encode()
    else:
        import resource
        r1 = resource.getrusage(resource.RUSAGE_CHILDREN)
        cpu = (r1.ru_utime - r0.ru_utime) + (r1.ru_stime - r0.ru_stime)
        peak = r1.ru_maxrss * 1024  # high-water mark over all children so far (Linux reports KiB)
    return {'exit': p.returncode, 'stdout': out.decode('utf-8', 'replace'), 'stderr': err.decode('utf-8', 'replace'),
            'wallSeconds': round(wall, 4), 'cpuSeconds': None if cpu is None else round(cpu, 4),
            'peakBytes': peak, 'killed': killed}


def last_json(text):
    """mwcli prints JSON (possibly after other lines); return the last parseable top-level JSON object."""
    text = text.strip()
    try:
        return json.loads(text)
    except Exception:
        pass
    for i in range(len(text) - 1, -1, -1):
        if text[i] == '{':
            try:
                return json.loads(text[i:])
            except Exception:
                continue
    return None


def main():
    if len(sys.argv) < 4:
        print(__doc__); return 2
    mw, probe, out = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2]), os.path.abspath(sys.argv[3])
    threads = [2]
    build = None
    if '--build' in sys.argv:
        build = sys.argv[sys.argv.index('--build') + 1]
    if '--threads' in sys.argv:
        threads = [int(x) for x in sys.argv[sys.argv.index('--threads') + 1].split(',')]
    os.makedirs(out, exist_ok=True)
    exp = json.load(open(os.path.join(probe, 'expected-linux.json'), encoding='utf-8'))
    ok = True
    res = {'format': 'eightmax-m64-solver-probe-result', 'version': 1, 'program': mw, 'programSha256': sha(mw),
           'programBytes': os.path.getsize(mw), 'machine': {'system': platform.system(), 'release': platform.release(),
           'version': platform.version(), 'machine': platform.machine(), 'processor': platform.processor(),
           'logicalProcessors': os.cpu_count(), 'python': platform.python_version()},
           'expectedFrom': exp['what'], 'cases': [], 'faults': [], 'notes': [
               'State files are compared byte-for-byte (SHA-256). Node outputs are compared on the average strategy floats and the action list; EV outputs on evBits and status. Timing fields differ between runs and are not compared.',
               'peakBytes is the peak working set on Windows (GetProcessMemoryInfo) and the children high-water RSS on Linux.']}
    b = run([mw, '--build-id'], timeout=60)
    res['buildIdOutput'] = b['stdout'].strip()
    res['expectedBuild'] = build or exp['build']
    res['buildIdOk'] = ('EightMaxBuild=' + res['expectedBuild']) in b['stdout']
    ok &= res['buildIdOk']
    for c in exp['cases']:
        spec = os.path.join(probe, c['spec'])
        for t in threads:
            st = os.path.join(out, '%s-t%d.state' % (c['name'], t))
            r = run([mw, spec, str(c['deals']), str(t), st, str(c['memMiB'])])
            info = last_json(r['stdout']) or {}
            row = {'case': c['name'], 'threads': t, 'deals': c['deals'], 'exit': r['exit'], 'wallSeconds': r['wallSeconds'],
                   'cpuSeconds': r['cpuSeconds'], 'peakBytes': r['peakBytes'],
                   'solverReported': {k: info.get(k) for k in ('wallSeconds', 'processPeakRssMiB', 'rows', 'states', 'tableMiB', 'cancelled', 'trainingDeals')},
                   'dealsPerSecond': round(c['deals'] / r['wallSeconds']) if r['wallSeconds'] else None}
            row['stateSha256'] = sha(st) if os.path.exists(st) else None
            row['stateBytes'] = os.path.getsize(st) if os.path.exists(st) else None
            row['stateMatchesLinux'] = row['stateSha256'] == c['stateSha256']
            ok &= r['exit'] == 0 and row['stateMatchesLinux']
            if r['exit'] != 0:
                row['stderr'] = r['stderr'][-2000:]
            if t == threads[0]:
                nr = run([mw, '--node', spec, st, os.path.join(probe, c['nodeRequest'])])
                node = last_json(nr['stdout']) or {}
                open(os.path.join(out, c['name'] + '.node.json'), 'w', encoding='utf-8').write(nr['stdout'])
                row['node'] = {'exit': nr['exit'], 'wallSeconds': nr['wallSeconds'],
                               'actions': [(a.get('name'), a.get('to')) for a in node.get('actions', [])],
                               'average': (node.get('aggregate') or {}).get('average'),
                               'firstHandAverage': ((node.get('hands') or {}).get('items') or [{}])[0].get('average')}
                ev = run([mw, '--ev', spec, st, os.path.join(probe, c['evRequest'])])
                evj = last_json(ev['stdout']) or {}
                open(os.path.join(out, c['name'] + '.ev.json'), 'w', encoding='utf-8').write(ev['stdout'])
                row['ev'] = {'exit': ev['exit'], 'wallSeconds': ev['wallSeconds'], 'status': evj.get('status'),
                             'hands': [h.get('evBits') for h in evj.get('hands', [])],
                             'influence': (evj.get('coverage') or {}).get('influence')}
                row['evMatchesLinux'] = row['ev']['hands'] == c['ev']['hands'] and row['ev']['status'] == c['ev']['status']
                ok &= row['evMatchesLinux'] and nr['exit'] == 0 and ev['exit'] == 0
            res['cases'].append(row)
            print('%-6s threads %d  exit %s  %.3fs  peak %s  state %s  %s' % (c['name'], t, r['exit'], r['wallSeconds'],
                  row['peakBytes'], (row['stateSha256'] or '-')[:16], 'MATCH' if row['stateMatchesLinux'] else 'DIFFERENT'), flush=True)
    # node outputs: compare the average strategy with the Linux node output (exact floats as printed)
    for c in exp['cases']:
        lin = os.path.join(probe, 'linux-' + c['name'] + '.node.json')
        mine = next((r for r in res['cases'] if r['case'] == c['name'] and 'node' in r), None)
        if mine and os.path.exists(lin):
            lj = last_json(open(lin, encoding='utf-8').read()) or {}
            same = ((lj.get('aggregate') or {}).get('average') == mine['node']['average'] and
                    [(a.get('name'), a.get('to')) for a in lj.get('actions', [])] == mine['node']['actions'])
            mine['nodeMatchesLinux'] = same
            ok &= same
    # faults
    akq = os.path.join(probe, 'akq-baseline.spec.json')
    good = os.path.join(out, 'akq-t%d.state' % threads[0])
    trunc = os.path.join(out, 'truncated.state')
    if os.path.exists(good):
        data = open(good, 'rb').read(); open(trunc, 'wb').write(data[:len(data) // 2])
    badspec = os.path.join(out, 'bad.spec.json'); open(badspec, 'w').write('{"protocol":4,"n":')
    badreq = os.path.join(out, 'bad.request.json'); open(badreq, 'w').write('[not json')
    node1 = os.path.join(probe, 'node1.json')
    faults = [
        ('missing state file', [mw, '--node', akq, os.path.join(out, 'no-such.state'), node1], lambda r: r['exit'] not in (0, None)),
        ('truncated state file', [mw, '--node', akq, trunc, node1], lambda r: r['exit'] not in (0, None)),
        ('malformed spec', [mw, badspec, '1000', '1', os.path.join(out, 'x.state')], lambda r: r['exit'] not in (0, None)),
        ('malformed request', [mw, '--node', akq, good, badreq], lambda r: r['exit'] not in (0, None)),
        ('unknown verb', [mw, '--no-such-verb'], lambda r: r['exit'] not in (0, None)),
    ]
    for name, cmd, check in faults:
        r = run(cmd, timeout=60)
        passed = bool(check(r)) and not r['killed']
        res['faults'].append({'fault': name, 'exit': r['exit'], 'killed': r['killed'], 'wallSeconds': r['wallSeconds'],
                              'stderrTail': r['stderr'][-400:], 'stdoutTail': r['stdout'][-400:], 'refusedCleanly': passed})
        ok &= passed
        print('fault %-22s exit %s  %s' % (name, r['exit'], 'refused cleanly' if passed else 'NOT REFUSED'), flush=True)
    cobb = next((c for c in exp['cases'] if c['name'] == 'cobb'), None)
    if cobb:
        r = run([mw, os.path.join(probe, cobb['spec']), '10000000', '2', os.path.join(out, 'killed.state'), '1024'], kill_after=2.0)
        passed = r['killed'] and r['wallSeconds'] < 30
        res['faults'].append({'fault': 'run killed after 2 s', 'exit': r['exit'], 'killed': r['killed'],
                              'wallSeconds': r['wallSeconds'], 'peakBytes': r['peakBytes'], 'stoppedPromptly': passed})
        ok &= passed
        print('fault %-22s killed %s  %.2fs' % ('run killed after 2 s', r['killed'], r['wallSeconds']), flush=True)
    res['ok'] = bool(ok)
    json.dump(res, open(os.path.join(out, 'probe-result.json'), 'w', encoding='utf-8'), indent=1)
    for f in os.listdir(out):
        if f.endswith('.state'):
            os.remove(os.path.join(out, f))  # states are large; their hashes are in the record
    print('PROBE', 'PASS' if ok else 'FAIL')
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
