from pathlib import Path
import hashlib, json, os, shutil, sys
src=Path(__file__).resolve().parent
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def read(p):return Path(p).read_text(encoding='utf-8-sig')
def put(p,s):Path(p).write_text(s,encoding='utf8',newline='\n')
def swap(s,a,b):
 assert s.count(a)==1,a[:60]
 return s.replace(a,b)
def save(p,d):put(p,json.dumps(d,indent=2)+'\n')
target='desktop/bin/EightMaxScreenTable.exe'
if sys.argv[1]=='seal':
 ev=json.loads(read('evidence/build-evidence.json'))
 ev['outputs'][target]=dict(sha256=sha(target),compiler='Framework csc x64',sources=['m69/ScreenTable.cs'],sourceHashes={'m69/ScreenTable.cs':sha('m69/ScreenTable.cs')},crossCompiled=False)
 save('evidence/build-evidence.json',ev)
 f='desktop/COMPONENT-VERSIONS.json'
 d=json.loads(read(f))
 for name,row in ev['outputs'].items():
  d['components'][name]=dict(row,status=dict(builtFromSourceForThisRelease=True,executedOnWindows=False,validatedInWindowsCI=False,testedOnTargetHardware=False,notVerified=['awaiting separate acceptance run']),evidence=['evidence/build-evidence.json'])
 d['generatedBy']='M6.9 assemble.py at package time'
 save(f,d)
 paths=sorted(p for p in Path('.').rglob('*') if p.is_file() and p.name!='SHA256SUMS.txt')
 audit={}
 for p in paths:
  s=p.as_posix()
  if p.suffix.lower() in ('.cmd','.ps1','.exe') or 'profile' in s or 'worker' in s or 'service' in s or s.startswith(('desktop/','src/','native/live539/','m69/','solvers/')) or s in ('START.html','dashboard.html'):
   role='Support or offline only'
   if s in ('START-DESKTOP.cmd','START-EIGHTMAX.cmd','START-WINDOWS.cmd','windows/Start-Desktop.ps1','START.html','src/live538.js','desktop/bin/EightMaxWorkbench.exe','desktop/DesktopHost.cs'):role='Session controller via authenticated desktop launch'
   elif s in ('desktop/InputBroker.cs','desktop/CaptureService.cs',target,'m69/environment.cjs'):role='Local play-chip test only'
   elif s=='native/live539/mwcli.exe':role='Pinned native worker'
   elif s.startswith(('engine-profiles/','examples/profiles/')):role='Blocked for live input - no approved binding'
   elif s in ('START-TEST-TABLES.cmd','START-POKER-SIMULATOR.cmd','desktop/bin/EightMaxInput.exe','desktop/bin/EightMaxTestTable.exe'):role='Legacy manual practice or input calibration only'
   audit[s]={'role':role,'sha256':sha(p)}
 save('evidence/M69-inventory.json',dict(commit=os.getenv('GITHUB_SHA'),run=os.getenv('GITHUB_RUN_ID'),solverBuild='d93991ba8df8340a',files=audit))
 paths=sorted(p for p in Path('.').rglob('*') if p.is_file() and p!=Path('SHA256SUMS.txt'))
 put('SHA256SUMS.txt',''.join(f'{sha(p)}  {p.as_posix()}\n' for p in paths))
 sys.exit()
shutil.copytree(src,'m69',dirs_exist_ok=True)
folder=Path('native/live539')
folder.mkdir(parents=True,exist_ok=True)
exe=folder/'mwcli.exe'
shutil.copyfile(sys.argv[2],exe)
assert sha(exe)=='c889254705431a3cce3f25dc1aac380f4fabfe6d98d671d6423cdf59f66f5a9d'
if os.name=='nt':
 import subprocess
 cap=json.loads(subprocess.check_output([exe,'--capabilities']))
 assert cap['build']=='d93991ba8df8340a' and cap['version']=='5.39' and '--live539' in cap['verbs']
 save('evidence/live539-capabilities.json',cap)
p='desktop/DesktopHost.cs'
s=read(p)
route=read(src/'route.cs').replace('__TARGET__',sha(target)).replace('__ADAPTER__',sha('m69/environment.cjs')).replace('__NODE__',sha('runtime/node/node.exe'))
s=s[:s.index('    [DllImport("kernel32.dll")] static extern ulong GetTickCount64();')]+route+s[s.index('    void Route(NetworkStream'):]
s=s.replace('0.37.0-m6.8','0.37.0-m6.9').replace('0.37.0.14','0.37.0.15')
s=s[:s.index('    void Serve(TcpClient client,Action release){')]+read(src/'persistent.cs')+s[s.index('    int exitStarted;'):]
s=swap(s,r'body.Length+"\r\nConnection: close\r\nCache-Control:',r'body.Length+"\r\nConnection: "+(keep69&&status==200?"keep-alive":"close")+"\r\nCache-Control:')
s=swap(s,'return new{slots=8,inFlight=', 'return new{reusedLiveConnections=Interlocked.Read(ref reused69),slots=8,inFlight=')
put(p,s)
for name,add in [('CaptureService','capture'),('InputBroker','broker')]:
 p='desktop/'+name+'.cs'
 put(p,swap(read(p),read('m68/'+add+'.cs'),read(src/(add+'.cs'))))
old=read('src/live538.js')
new=read(src/'live.js')
put('src/live538.js',new)
panel="""<div style="margin:12px 0;display:flex;flex-wrap:wrap;gap:14px">
<label>Range weights <input id="range69" value="100,85,65,40" style="width:155px"></label>
<label>ICM prizes <input id="payout69" placeholder="Blank for chips" style="width:138px"></label>
<label><input type="checkbox" checked id="response69"> Model folds to raises</label></div>
<div class="muted">Premium, other pairs, suited, offsuit. Use one group or eight groups separated by /. For ICM enter descending prizes such as 50,30,20.</div>"""
for p in ['START.html','dashboard.html']:
 s=read(p)
 if p=='START.html':s=swap(s,old,new)
 s=swap(s,'5.38 · M6.8','5.39 · M6.9')
 s=swap(s,'Local screen test · Seat 1 · 25 BB','Local screen test · 8 seats')
 s=swap(s,'<div id="process68"',panel+'<div id="process68"')
 s=swap(s,'Experimental chip EV · 16,384 samples · uniform opponents call then check down · no equilibrium approval. One opening size per street, no re-raises.', 'Experimental one-round EV · legal re-raises · 16,384 or 32,768 samples · exact heads-up river under the selected model.')
 s=s.replace('Open native 5.38','Open native 5.39').replace('For 5.38 tournament','For 5.39 tournament')
 put(p,s)
put('READ-ME-FIRST.txt',read(src/'GUIDE.txt'))
