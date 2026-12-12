#!/usr/bin/env python3
"""EightMax 5.20: without cash rules the independent checkers write the bytes of 5.19 (rule 1 of the release).

Trains the unraked games the checkers' tests and validations use (tests/v48: hu-river, hu-turn, river3-chip and turn4
of tools/games48.js, seed 5, 20,000 deals, two threads; validation 5.17-5.19 step 8b: rg-hu-river, rg-hu-turn and
ho-hu-river of tools/games517.js, exact cards, seed 5171, 100,000 updates, one thread) with the given mwcli, runs the
5.19 scripts and this tree's scripts on the same spec and state (independent_br48.py, independent_brhu517.py on the
heads-up games, independent_br47.py on the river game) and compares stdout, stderr and the exit status byte for byte.
5.20 (fix round): also independent_response58.py (its own work directory, the same path for both scripts) on the
games48 hu-river, hu-turn and river3-chip states (100,000 response deals, 20,480 samples, seed 58, as tests/v58), and
the two checkers that read an estimator's dump instead of a state, on the dumps recorded in the validation directory:
independent_cfr56.py on the 5.6 dumps of hu-river, hu-turn and river3-chip (validation/5.6/unbiasedness, with their
specs) and independent_rbes510.py on the 5.10 exact dumps of hu-river, hu-turn, river3-chip and rg-hu-river
(validation/5.10/estimator/total, the specs written by tools/games510.js with seed 510 and estimator rbes, as
validation/5.10/estimator510.py wrote them). A missing recorded dump is a failure, not a skip.

usage: checkers520_identity.py <mwcli> <5.19 tools dir> <work dir> [validation dir, default: the tree's validation/]
prints one JSON line a run and a summary; exit 0 when every run is identical.
"""
import gzip, hashlib, json, pathlib, shutil, subprocess, sys

HERE = pathlib.Path(__file__).resolve().parent

def main():
    if len(sys.argv) not in (4, 5): print(__doc__, file=sys.stderr); sys.exit(2)
    cli, old, work = sys.argv[1], pathlib.Path(sys.argv[2]), pathlib.Path(sys.argv[3]); work.mkdir(parents=True, exist_ok=True)
    val = pathlib.Path(sys.argv[4]) if len(sys.argv) == 5 else HERE.parent.parent / 'validation'
    def node(args):
        r = subprocess.run(['node'] + [str(a) for a in args], capture_output=True, text=True)
        if r.returncode: raise SystemExit(r.stderr)
        return r.stdout
    def train(spec, updates, threads, state):
        state.unlink(missing_ok=True); r = subprocess.run([cli, str(spec), str(updates), str(threads), str(state), '512'], capture_output=True, text=True)
        if r.returncode: raise SystemExit(r.stderr)
    runs = []   # (script, its arguments, the name of the spec, a directory both runs need empty)
    for key in ['hu-river', 'hu-turn', 'river3-chip', 'turn4']:
        spec, state = work / (key + '.json'), work / (key + '.state')
        spec.write_text(node(['-e', 'process.stdout.write(JSON.stringify(require(process.argv[1]).spec(process.argv[2], 5)))', HERE / 'games48.js', key]))
        train(spec, 20000, 2, state); runs.append(('independent_br48.py', [cli, spec, state], spec.name, None))
        if key in ('hu-river', 'hu-turn'): runs.append(('independent_brhu517.py', [cli, spec, state], spec.name, None))
        if key == 'hu-river': runs.append(('independent_br47.py', [cli, spec, state], spec.name, None))
        if key != 'turn4': runs.append(('independent_response58.py', [cli, spec, state, work / 'response58', 100000, 20480, 58], spec.name, work / 'response58'))   # 5.20 (fix round)
    for key in ['rg-hu-river', 'rg-hu-turn', 'ho-hu-river']:
        spec, state = work / (key + '.json'), work / (key + '.state')
        node([HERE / 'games517.js', 'spec', key, 'exact', spec, '5171']); train(spec, 100000, 1, state)
        runs += [('independent_br48.py', [cli, spec, state], spec.name, None), ('independent_brhu517.py', [cli, spec, state], spec.name, None)]
    # 5.20 (fix round): the checkers of an estimator's dump, on the dumps recorded with 5.6 and 5.10
    for key in ['hu-river', 'hu-turn', 'river3-chip']:
        rec = val / '5.6' / 'unbiasedness'; dumps = sorted(rec.glob(key + '.dump.*.json'))
        if not (rec / (key + '.spec.json')).exists() or not dumps: raise SystemExit('no recorded 5.6 dump of %s in %s' % (key, rec))
        d = work / 'cfr56'; d.mkdir(exist_ok=True); spec = pathlib.Path(shutil.copy(rec / (key + '.spec.json'), d))
        runs.append(('independent_cfr56.py', [spec] + [pathlib.Path(shutil.copy(x, d)) for x in dumps], spec.name, None))
    for key in ['hu-river', 'hu-turn', 'river3-chip', 'rg-hu-river']:
        rec = val / '5.10' / 'estimator' / 'total' / (key + '.exact.json.gz')
        if not rec.exists(): raise SystemExit('no recorded 5.10 exact dump: ' + str(rec))
        d = work / 'rbes510'; d.mkdir(exist_ok=True); spec, dump = d / (key + '.json'), d / (key + '.exact.json')
        node([HERE / 'games510.js', 'spec', key, spec, '510', json.dumps({'estimator': 'rbes'})]); dump.write_bytes(gzip.decompress(rec.read_bytes()))
        runs.append(('independent_rbes510.py', [spec, dump], spec.name, None))
    same = 0
    def script_run(path, args, clean):
        if clean is not None: shutil.rmtree(clean, ignore_errors=True)
        return subprocess.run([sys.executable, '-I', str(path)] + [str(x) for x in args], capture_output=True)
    for script, args, name, clean in runs:
        a = script_run(old / script, args, clean); b = script_run(HERE / script, args, clean)
        eq = a.stdout == b.stdout and a.stderr == b.stderr and a.returncode == b.returncode; same += eq
        print(json.dumps({'script': script, 'spec': name, 'identical': eq, 'sameStdout': a.stdout == b.stdout, 'sameStderr': a.stderr == b.stderr, 'exit': [a.returncode, b.returncode],
                          'stdoutSha256': hashlib.sha256(b.stdout).hexdigest()}), flush=True)
    print(json.dumps({'tool': 'checkers520_identity', 'runs': len(runs), 'identical': same, 'ok': same == len(runs)})); sys.exit(0 if same == len(runs) else 1)

if __name__ == '__main__': main()
