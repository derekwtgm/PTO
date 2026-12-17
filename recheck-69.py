"""Replay the saved screen sessions through the reference adapter. Pass the extracted application directory and proof directory."""
import json, subprocess, sys, time, uuid, os
from pathlib import Path

root, logs = map(lambda s: Path(s).resolve(), sys.argv[1:3])
node = root / "runtime/node/node.exe" if os.name == "nt" else "node"
counts = {}
for name in ("local-1", "local-2", "local-5", "local-10", "minimum", "maximum", "payout", "stability"):
    run = json.loads((logs / (name+".json")).read_text(encoding="utf-8-sig"))
    rows = run["log"]
    first = rows[0]["frame"]
    stacks = [first[i]+first[i+2] for i in range(24,56,4)]
    session = str(uuid.uuid4())
    with subprocess.Popen([node, "m69/environment.cjs"],cwd=root,stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True) as proc:
        def exchange(**fields):
            message = dict(v=1, session=session, **fields)
            proc.stdin.write(json.dumps(message)+"\n")
            proc.stdin.flush()
            reply = json.loads(proc.stdout.readline())
            assert reply["v"] == 1 and reply["session"] == session, reply
            return reply["frames"]
        frames = exchange(op="open",count=len(run["hands"]),stacks=stacks)
        for row in rows:
            i = row["table"]-1
            assert row["frame"] == frames[i]
            after, = exchange(op="apply",table=i+1,id=row["id"],observed=frames[i],seat=row["actor"],
                              action=row["type"],amount=row["amount"],expires=time.time_ns()//1000000+1499)
            assert after == row["receipt"], (name, row["id"])
            frames[i] = after
        assert [f[2]-1 for f in frames] == run["hands"]
        counts[name]=len(rows)
        proc.stdin.close()
        assert proc.wait(timeout=5) == 0
print(json.dumps(dict(replayed=counts,total=sum(counts.values()),mismatches=0),indent=2))
