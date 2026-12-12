# For every run of options K and P of release run 5, prints from its result file (the result branch's per-run JSON) the status and the
# oracle and confirmation counts. Usage, in a clone of the repository with the result branches fetched:
#   python3 -I warning-results.py <git ref of the K branch> <git ref of the P branch>
import json, subprocess, sys
for ref in sys.argv[1:]:
    names = subprocess.check_output(['git', 'ls-tree', '-r', '--name-only', ref]).decode().split('\n')
    files = sorted(n for n in names if '/Milestone0.37.0-M6.3-' in n and n.rsplit('/', 1)[-1].startswith(('heavy-', 'capacity-')) and n.endswith('.json'))
    print(f'## {ref}')
    for f in files:
        d = json.loads(subprocess.check_output(['git', 'show', f'{ref}:{f}']).decode('utf-8-sig')); s = d['scenarios'][0]; m = s['metrics']
        print(f"{f.rsplit('/', 1)[-1]}: status {s['status']}; incorrectActions {m.get('incorrectActions')}; invalidWagers {m.get('invalidWagers')}; "
              f"uncertainOrUnconfirmed {m.get('uncertainOrUnconfirmed')}; actions confirmed {m.get('actionsConfirmed')} of {m.get('actionsAttempted')}")
