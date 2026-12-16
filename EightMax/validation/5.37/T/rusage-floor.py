"""Package T: Linux ru_maxrss of a child includes its parent's resident set at the fork (open item of README.txt).
python3 -I validation/5.37/T/rusage-floor.py build/linux/mwcli
Runs `mwcli --build-id` (a small program) from this Python process holding 0, 100 and 300 MB, and prints the child's
ru_maxrss (RUSAGE_CHILDREN, delta per run in a fresh process)."""
import os, resource, subprocess, sys, json
exe = sys.argv[1]
for mb in (0, 100, 300):
    pid = os.fork()
    if pid == 0:
        hold = bytearray(mb * 1024 * 1024)
        for i in range(0, len(hold), 4096): hold[i] = 1
        parent = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024
        subprocess.run([exe, '--build-id'], capture_output=True)
        child = resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss / 1024
        print(json.dumps({'parentHeldMB': mb, 'parentPeakRssMiB': round(parent, 1), 'childRuMaxrssMiB': round(child, 1)}), flush=True)
        os._exit(0)
    os.waitpid(pid, 0)
