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
 ev['outputs'][target]=dict(sha256=sha(target),compiler='Framework csc x64',sources=['m68/ScreenTable.cs'],sourceHashes={'m68/ScreenTable.cs':sha('m68/ScreenTable.cs')},crossCompiled=False)
 save('evidence/build-evidence.json',ev)
 f='desktop/COMPONENT-VERSIONS.json'
 d=json.loads(read(f))
 for name,row in ev['outputs'].items():
  d['components'][name]=dict(row,status=dict(builtFromSourceForThisRelease=True,executedOnWindows=False,validatedInWindowsCI=False,testedOnTargetHardware=False,notVerified=['awaiting separate acceptance run']),evidence=['evidence/build-evidence.json'])
 d['generatedBy']='M6.8 assemble.py at package time'
 save(f,d)
 paths=sorted(p for p in Path('.').rglob('*') if p.is_file() and p.name!='SHA256SUMS.txt')
 audit={}
 for p in paths:
  s=p.as_posix()
  if p.suffix.lower() in ('.cmd','.ps1','.exe') or 'profile' in s or 'worker' in s or 'service' in s or s.startswith(('desktop/','src/','solvers/')) or s in ('START.html','dashboard.html'):
   role='Support or offline only'
   if s in ('START-DESKTOP.cmd','START-EIGHTMAX.cmd','START-WINDOWS.cmd','windows/Start-Desktop.ps1','START.html','src/live538.js','desktop/bin/EightMaxWorkbench.exe','desktop/DesktopHost.cs'):role='Session controller via authenticated desktop launch'
   elif s in ('desktop/InputBroker.cs','desktop/CaptureService.cs',target):role='Local play-chip test only'
   elif s=='solvers/eightmax-5.38/mwcli.exe':role='Pinned native worker'
   elif s.startswith(('engine-profiles/','examples/profiles/')):role='Blocked for live input - no approved binding'
   elif s in ('START-TEST-TABLES.cmd','START-POKER-SIMULATOR.cmd','desktop/bin/EightMaxInput.exe','desktop/bin/EightMaxTestTable.exe'):role='Legacy manual practice or input calibration only'
   audit[s]={'role':role,'sha256':sha(p)}
 save('evidence/M68-inventory.json',dict(commit=os.getenv('GITHUB_SHA'),run=os.getenv('GITHUB_RUN_ID'),solverBuild='87c58f3920659021',files=audit))
 paths=sorted(p for p in Path('.').rglob('*') if p.is_file() and p!=Path('SHA256SUMS.txt'))
 put('SHA256SUMS.txt',''.join(f'{sha(p)}  {p.as_posix()}\n' for p in paths))
 sys.exit()
shutil.copytree(src,'m68',dirs_exist_ok=True)
p='desktop/DesktopHost.cs'
s=read(p)
s=s[:s.index('    readonly Semaphore nativeSlots538')]+read(src/'route.cs').replace('__TARGET__',sha(target))+s[s.index('    void Route(NetworkStream'):]
s=swap(s,'void Stop(){lock(gate)','void Stop(){Shutdown68();lock(gate)')
s=swap(s,'reply=input.EmergencyStop(', 'Shutdown68();reply=input.EmergencyStop(')
s=s.replace('0.37.0-m6.3','0.37.0-m6.8').replace('0.37.0.9','0.37.0.14')
s=swap(s,'reply=input.Command(body);','''
                string command=Str(Get(Obj(Tjson.DeserializeObject(body)),"cmd"),80);
                if(command=="arm"){
                    lock(liveGate){
                        if(owner68!=null)throw new Exception("Stop the live session before starting legacy practice.");
                        reply=input.Command(body);
                    }
                }else{if(command=="estop")Shutdown68();reply=input.Command(body);}
                ''')
s=swap(s,'input.Hotkey=InputSettingsHotkey();\n        Directory.CreateDirectory(Path.Combine', 'input.Hotkey=InputSettingsHotkey();input.LiveStop=Shutdown68;\n        Directory.CreateDirectory(Path.Combine')
put(p,s)
for name,add in [('CaptureService','capture'),('InputBroker','broker')]:
 p='desktop/'+name+'.cs';s=read(p)
 mark='class '+name+' {'
 put(p,swap(s,mark,mark+'\n'+read(src/(add+'.cs'))))
p='desktop/InputBroker.cs'
s=swap(read(p),'if (m.ContainsKey("event")) { lock (gate)','''if (m.ContainsKey("event")) {
                if ((string)m["event"]=="estop" && LiveStop!=null)
                    ThreadPool.QueueUserWorkItem(delegate{LiveStop();});
                lock (gate)''')
put(p,s)
put('START-WINDOWS.cmd' ,read('START-EIGHTMAX.cmd'))
if (src/'live.js').exists():
 old=read('src/live538.js')
 new=read(src/'live.js')
 put('src/live538.js',new)
 for p in ['START.html','dashboard.html']:
  s=read(p)
  if p=='START.html':s=swap(s,old,new)
  s=swap(s,'Integrated simulator only','M6.8')
  s=swap(s,'<option value="tournament">','<option value="local">Local screen test · Seat 1 · 25 BB</option><option value="tournament" selected>')
  s=swap(s,'<p id="liveStatus"', '<div id="process68" style="line-height:1.6;white-space:pre-wrap;margin-top:12px"></div><p id="liveStatus"')
  s=swap(s,'<h3>4 · Legacy practice controls · 0.36</h3>','<h3>4 · Simulation</h3><button id="native68" class="quiet">Open native 5.38 table control</button>')
  s=swap(s,'▶ Start automated simulation','▶ Start legacy practice')
  put(p,s)
if (src/'GUIDE.txt').exists():put('READ-ME-FIRST.txt',read(src/'GUIDE.txt'))
