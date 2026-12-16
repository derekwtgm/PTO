#!/bin/sh
# S2 review finding 4: peak memory and time of sampled --ev on the deep reference game (non-degenerate), 5.36 release vs this build.
# Writes memory-64M.txt. Needs the scratch folder D with deep.spec.json (offpath-ev-537.cjs specOf(GAMES.deep, 1)); trains it here.
SRC=<em537>; S2=$SRC/validation/5.37/S2; N=$SRC/build/linux/mwcli; O=$SRC/validation/5.36/linux-bin/mwcli; R=$S2/rss.py
D=${D:-<scratch>/mem}; cd $D || exit 2; F=$S2/memory-64M.txt
node -e "const m=require('$S2/offpath-ev-537.cjs'); require('fs').writeFileSync('deep.spec.json', JSON.stringify(m.specOf(m.GAMES.deep, 1)))"
$N deep.spec.json 100000 2 deep.state 64 > train.out || exit 1
for n in 2000000 16000000 64000000; do echo '{"path":[0],"hands":[0,1,2,3,4,5,6,7],"method":"sampled","futureActions":"sample","samples":'$n',"seed":11,"threads":2,"timeLimitMs":600000}' > q$n.json; done
{
echo "# 5.37 S2 (review finding 4): memory and time of sampled --ev on a non-degenerate game. maxrss of the child via getrusage (rss.py). Script: memory-537.sh"
echo "# game: offpath-ev-537.cjs specOf(GAMES.deep, 1) (8 vs 8 hands, river), state trained by the new build: 100000 deals, 2 threads"
echo "# new $($N --build-id) old (5.36 release, validation/5.36/linux-bin/mwcli) $($O --build-id); host load $(cut -d' ' -f1-3 /proc/loadavg)"
echo "request (samples N): $(sed 's/2000000/N/' q2000000.json)"
python3 $R o2M-old.json $O --ev deep.spec.json deep.state q2000000.json | sed 's/^/old 2M: /'
python3 $R o2M-new.json $N --ev deep.spec.json deep.state q2000000.json | sed 's/^/new 2M: /'
python3 $R o16M-new.json $N --ev deep.spec.json deep.state q16000000.json | sed 's/^/new 16M: /'
python3 $R o64M-new.json $N --ev deep.spec.json deep.state q64000000.json | sed 's/^/new 64M: /'
node -e "
const r=(f)=>require('$D/'+f+'.json'); const a=r('o2M-old'),b=r('o2M-new');
console.log('2M old vs new: status', a.status, b.status, 'evBits equal for all 8 hands', JSON.stringify(a.hands.map(h=>h.evBits))===JSON.stringify(b.hands.map(h=>h.evBits)), 'stdErr equal', JSON.stringify(a.hands.map(h=>h.stdErr))===JSON.stringify(b.hands.map(h=>h.stdErr)));
for (const f of ['o2M-new','o16M-new','o64M-new']) { const x=r(f); console.log(f.slice(1), 'status', x.status, 'samples', x.hands[0].samples, 'elapsedMs', x.elapsedMs, 'stdErr hand 0 per action', JSON.stringify(x.hands[0].stdErr)); }
const s2=r('o2M-new').hands[0].stdErr[1], s64=r('o64M-new').hands[0].stdErr[1]; console.log('stdErr ratio 2M/64M (hand 0, action 1):', (s2/s64).toFixed(3), ' sqrt(32) =', Math.sqrt(32).toFixed(3));
"
g++ -O2 -o sz $S2/moments-sizeof.cpp && echo "sizeof(Moments) 5.36 / 5.37 (moments-sizeof.cpp): $(./sz)"
echo "# Reading: the new build's peak does not grow with samples (2M ... 64M: the maxrssKiB above)."
echo "# 5.36 kept one Moments accumulator per block of 256 samples for the whole evaluation (760 bytes each in 5.36), so"
echo "# 2,000,000 samples = 7,813 blocks = 5.9 MB and 64,000,000 samples = 250,000 blocks = 190 MB (206 MB with the 5.37 struct)."
echo "# These are COMPUTED, not measured: 5.36 refuses samples above 2,000,000, and at 2,000,000 its 5.9 MB does not show in the"
echo "# peak above (probably because freed heap of earlier phases is reused; not verified)."
} > $F 2>&1
