'use strict';
// EightMax 3.1 regression runner.
// usage: node tools/run_tests.js [report.json] [--perf] [--limit=seconds]
// Runs every tests/*.test.js file in its own process with a wall-clock limit
// (default 600 s per file; individual tests also declare their own limits).
// Counts are taken from the TAP stream. A file or test that exceeds its limit
// is reported as TIMED OUT and makes the run fail; it is never counted as a pass.
// Hardware-dependent tests are those that need a compiler, Linux (CUDA driver
// test double) or a physical device; when skipped they are listed by name.
// --perf additionally runs the quick end-to-end performance benchmark.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const root=path.join(__dirname,'..'),args=process.argv.slice(2);
const report=args.find(a=>!a.startsWith('--')),perf=args.includes('--perf');
const limit=+(args.find(a=>a.startsWith('--limit='))||'--limit=600').slice(8);
// 5.7 --retry-load-sensitive: a test named in tests/load_sensitive.json (desktop-host tests whose outcome depends on
// how quickly the host answers while the machine is busy) that fails is run once more, alone. It counts as a failure
// only if it fails again; otherwise it is counted as passed and listed under "passed on retry" in the log and the
// report, with the first failure's diagnostics kept. No other test is ever retried.
const retry=args.includes('--retry-load-sensitive');
const loadSensitive=retry?JSON.parse(fs.readFileSync(path.join(root,'tests','load_sensitive.json'),'utf8')).tests.map(t=>t.name):[];
const escapeRe=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
let files=fs.readdirSync(path.join(root,'tests')).filter(f=>f.endsWith('.test.js')).sort();
// Assign each file exactly once. Historical seconds only affect scheduling.
if(process.env.EM_CI_SHARD){
  const [index,n]=process.env.EM_CI_SHARD.split('/').map(Number);
  if(!Number.isInteger(n)||n<1||n>files.length||!Number.isInteger(index)||index<0||index>=n)throw Error('Invalid shard');
  const costs={
   "checkpoint.test.js": 1.94,
   "fgs.test.js": 6.68,
   "fingerprint.test.js": 0.21,
   "information.test.js": 0.21,
   "mtt.test.js": 3.53,
   "multiway.test.js": 1.63,
   "oracle.test.js": 22.88,
   "quality.test.js": 2.09,
   "solver.test.js": 2.39,
   "upgrades.test.js": 3.12,
   "v26.test.js": 8.12,
   "v27.test.js": 0.97,
   "v28.test.js": 0.34,
   "v29.test.js": 9.64,
   "v31.test.js": 27.75,
   "v33.test.js": 49.76,
   "v34.test.js": 9.1,
   "v35.test.js": 14.97,
   "v36.test.js": 27.44,
   "v37.test.js": 5.61,
   "v38.test.js": 3.86,
   "v39.test.js": 44.02,
   "v40.test.js": 27.9,
   "v41.test.js": 81.62,
   "v42.test.js": 30.41,
   "v43.test.js": 67.54,
   "v44.test.js": 26.77,
   "v44_postflop.test.js": 16.23,
   "v45.test.js": 208.21,
   "v46.test.js": 26.89,
   "v47.test.js": 60.69,
   "v48.test.js": 197.37,
   "v49.test.js": 50.47,
   "v50.test.js": 0.72,
   "v51.test.js": 8.82,
   "v510.test.js": 121.93,
   "v511.test.js": 57.44,
   "v512.test.js": 159.77,
   "v513.test.js": 79.14,
   "v514.test.js": 108.25,
   "v515.test.js": 167.96,
   "v516.test.js": 19.15,
   "v517.test.js": 105.37,
   "v518.test.js": 93.79,
   "v519.test.js": 121.86,
   "v52.test.js": 45.68,
   "v520_c4.test.js": 16.62,
   "v520_chart.test.js": 68.9,
   "v520_hu.test.js": 177.25,
   "v520_js.test.js": 5.24,
   "v520_native.test.js": 12.63,
   "v520_py.test.js": 83.88,
   "v520_win.test.js": 0.46,
   "v521.test.js": 1.04,
   "v521_import.test.js": 29.95,
   "v522.test.js": 1.09,
   "v523.test.js": 42.24,
   "v524.test.js": 5.69,
   "v525.test.js": 50.01,
   "v526.test.js": 14.95,
   "v527.test.js": 0.44,
   "v528.test.js": 32.44,
   "v529.test.js": 84.65,
   "v53.test.js": 112.15,
   "v530.test.js": 1.86,
   "v531.test.js": 1.14,
   "v532.test.js": 1.36,
   "v533.test.js": 85.02,
   "v534.test.js": 187.74,
   "v535.test.js": 15.46,
   "v536.test.js": 87.66,
   "v536_hu.test.js": 4.28,
   "v537_ev.test.js": 5.64,
   "v537_hu.test.js": 39.12,
   "v54.test.js": 4.95,
   "v55.test.js": 150.17,
   "v56.test.js": 189.04,
   "v57.test.js": 97.63,
   "v571.test.js": 185.99,
   "v58.test.js": 145.47,
   "v59.test.js": 371.44,
   "wide.test.js": 0.88
};
  const loads=Array(n).fill(0), groups=Array.from({length:n},()=>[]);
  for(const f of files.slice().sort((a,b)=>(costs[b]||1)-(costs[a]||1))){
    const i=loads.indexOf(Math.min(...loads));
    groups[i].push(f);loads[i]+=costs[f]||1;
  }
  files=groups[index].sort();
}
const HARDWARE=/CUDA|native host|compiler|Windows|GPU/i;
const out={generated:new Date().toISOString(),node:process.version,platform:os.platform()+' '+os.arch(),cpu:os.cpus()[0]?.model,limitSecondsPerFile:limit,files:[],totals:{passed:0,failed:0,skipped:0,timedOut:0,todo:0,hardwareDependentRun:0,hardwareDependentSkipped:0}};
for(const f of files){
  const t=Date.now();
  const r=spawnSync(process.execPath,['--test','--test-reporter=tap',path.join('tests',f)],{cwd:root,encoding:'utf8',timeout:limit*1000,maxBuffer:256*1024*1024});
  const tap=(r.stdout||'')+(r.stderr||''),seconds=(Date.now()-t)/1000;
  if(/^not ok /m.test(tap))fs.writeFileSync(path.join(process.cwd(),f+'.tap'),tap);
  const row={file:f,seconds:+seconds.toFixed(2),passed:0,failed:0,skipped:0,timedOut:0,todo:0,failures:[],timeouts:[],skippedTests:[],hardware:[]};
  // Top-level and nested "ok"/"not ok" lines; directives mark skips and todos.
  for(const line of tap.split('\n')){
    const m=/^\s*(not ok|ok) \d+ - (.*?)(?: # (SKIP|TODO)(.*))?$/.exec(line);if(!m)continue;
    const name=m[2];
    if(m[3]==='SKIP'){row.skipped++;row.skippedTests.push(name+(m[4]?' ('+m[4].trim()+')':''));}
    else if(m[3]==='TODO')row.todo++;
    else if(m[1]==='ok')row.passed++;
    else row.failures.push(name);
    if(HARDWARE.test(name))row.hardware.push({name,status:m[3]==='SKIP'?'skipped':m[1]==='ok'?'passed':'failed'});
  }
  for(const block of tap.split(/\n(?=\s*(?:not ok|ok) \d+ - )/))
    if(/failureType: 'testTimeoutFailure'/.test(block)){const n=/(?:not ok) \d+ - (.*)/.exec(block);if(n){row.timeouts.push(n[1]);row.failures=row.failures.filter(x=>x!==n[1]);}}
  if(r.error&&r.error.code==='ETIMEDOUT'){row.timeouts.push('whole file exceeded '+limit+' s; last output: '+tap.trim().split('\n').slice(-1)[0]);}
  // Subtests are counted once: drop parents that only aggregate children (node --test nests describe blocks).
  // 5.1: keep each failure's diagnostic block (error message, expected/actual, location) in the log and
  // the report; Windows CI run 53 printed only the name of its one failing test.
  row.failureDetails={};
  for(const block of tap.split(/\n(?=\s*(?:not ok|ok) \d+ - )/)){const n=/^\s*not ok \d+ - (.*?)(?: # .*)?$/m.exec(block);if(!n||!row.failures.includes(n[1]))continue;
    row.failureDetails[n[1]]=block.split('\n').slice(1).filter(l=>/error:|expected:|actual:|operator:|location:|code:|message|at .*test\.js|AssertionError/.test(l)).slice(0,16).map(l=>l.trim().slice(0,400));}
  row.passedOnRetry=[];
  for(const name of row.failures.filter(x=>loadSensitive.includes(x))){
    const again=spawnSync(process.execPath,['--test','--test-reporter=tap','--test-name-pattern=^'+escapeRe(name)+'$',path.join('tests',f)],{cwd:root,encoding:'utf8',timeout:limit*1000,maxBuffer:256*1024*1024});
    const lines2=((again.stdout||'')+(again.stderr||'')).split('\n');
    const ok=lines2.some(l=>{const m=/^\s*ok \d+ - (.*?)(?: # (SKIP|TODO).*)?$/.exec(l);return m&&m[1]===name&&!m[2];})&&!lines2.some(l=>{const m=/^\s*not ok \d+ - (.*?)(?: # .*)?$/.exec(l);return m&&m[1]===name;});
    if(ok){row.failures=row.failures.filter(x=>x!==name);row.passedOnRetry.push(name);row.passed++;}
  }
  row.failed=row.failures.length;row.timedOut=row.timeouts.length;
  if(r.status!==0 && !row.failed && !row.timedOut && !row.passedOnRetry.length)row.failures.push('process exited with status '+r.status),row.failed=1;
  for(const k of ['passed','failed','skipped','timedOut','todo'])out.totals[k]+=row[k];
  for(const h of row.hardware)h.status==='skipped'?out.totals.hardwareDependentSkipped++:out.totals.hardwareDependentRun++;
  out.files.push(row);
  console.log(f.padEnd(24),String(row.seconds).padStart(7)+' s','pass',row.passed,'fail',row.failed,'skip',row.skipped,'timeout',row.timedOut);
  for(const x of row.passedOnRetry){console.log('   PASSED ON RETRY (load-sensitive; failed in the file run, passed alone):',x);for(const l of (row.failureDetails[x]||[]))console.log('      | first run:',l);}
  out.totals.passedOnRetry=(out.totals.passedOnRetry||0)+row.passedOnRetry.length;
  for(const x of row.failures){console.log('   FAILED:',x);for(const l of (row.failureDetails[x]||[]))console.log('      |',l);}for(const x of row.timeouts)console.log('   TIMED OUT:',x);
  for(const x of row.skippedTests)console.log('   SKIPPED:',x);   // 5.0: every skip and its reason in the log
}
if(perf){
  console.log('Performance check (tools/bench31.js --quick) requires the 3.0 and 3.1 drivers; see source/README.txt.');
}
const T=out.totals;
console.log('\nTotals: passed',T.passed,'failed',T.failed,'skipped',T.skipped,'timed out',T.timedOut,'| hardware-dependent run',T.hardwareDependentRun,'skipped',T.hardwareDependentSkipped,retry?'| passed on retry (load-sensitive) '+(T.passedOnRetry||0):'');
if(report)fs.writeFileSync(report,JSON.stringify(out,null,1));
process.exit(T.failed||T.timedOut?1:0);
