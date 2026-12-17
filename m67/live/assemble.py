from pathlib import Path
import hashlib,json,sys,shutil,subprocess
here=Path(__file__).resolve().parent
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,d):p.write_text(json.dumps(d,indent=2)+'\n',encoding='utf8')
def replace(s,a,b):
 assert s.count(a)==1,a[:80]
 return s.replace(a,b)
if sys.argv[1]=='seal':
 paths=sorted(p for p in Path('.').rglob('*') if p.is_file() and p!=Path('SHA256SUMS.txt'))
 Path('SHA256SUMS.txt').write_text(''.join(f'{sha(p)}  {p.as_posix()}\n' for p in paths),encoding='utf8',newline='\n')
 sys.exit()
folder=Path('solvers/eightmax-5.38')
folder.mkdir(exist_ok=True)
exe=folder/'mwcli.exe'
shutil.copy(sys.argv[1],exe)
build='87c58f3920659021'
assert subprocess.check_output([exe,'--build-id']).decode().strip()=='EightMaxBuild='+build
caps=json.loads(subprocess.check_output([exe,'--capabilities']))
api=caps['apiVersion']
assert caps['version']=='5.38' and caps['build']==build and caps['platform']=='windows-x64'
assert caps['resultCompatibleWith']==['7f8469d8a33cab7f','2e68f567199245a4']
assert api=='1.2.0',api
assert caps['verbs'].count('--live538')==1
identity=dict(engineId=folder.name,engineVersion='5.38',build=build,platform='windows-x64',apiVersion=api)
manifest=folder/'ENGINE-MANIFEST.json'
write(manifest,dict(identity,format='eightmax-engine-manifest',version=1,program=exe.name,files=[dict(path=exe.name,bytes=exe.stat().st_size,sha256=sha(exe))],resultCompatibleWith=caps['resultCompatibleWith'],source=dict(kind='Native 5.38 build fc19723'),createdBy=dict(tool='m67/live/assemble.py',workbench='0.37.0-m6.7')))
store=Path('solvers/TRUSTED-ENGINES.json')
trust=json.loads(store.read_bytes())
trust['note']='M6.7 native simulator candidate. Study compatibility matches the native API. Live decisions use no saved results.'
trust['engines'].append(dict(identity,manifestSha256=sha(manifest),programSha256=sha(exe),status='supported'))
write(store,trust)
host=Path('desktop/DesktopHost.cs')
route=(here/'route.cs').read_text().replace('__HASH__',sha(exe))
s=host.read_text(encoding='utf-8-sig')
a='    void Route(NetworkStream stream,Request r){'
s=replace(s,a,route+a)
a='        if(r.Method=="POST"&&r.Path=="/api/simulator/decision")'
s=replace(s,a,'        if(r.Method=="POST"&&r.Path=="/api/simulator/live538"){Live538(stream,r);return;}\n'+a)
host.write_text(s,encoding='utf-8-sig')
panel="""<section class="panel" style="padding:16px;margin-bottom:12px">
<label><input type="checkbox" checked id="liveEnable"> Enable live solver execution · 5.38 · Integrated simulator only</label>
<select id="mode538" aria-label="Game mode"><option value="tournament">Tournament · carry stacks</option><option value="fixed">Independent hands</option></select>
<label>Stacks in BB <input style="width:175px" id="depth538" value="25" title="One value or eight comma-separated depths"></label>
<button class="quiet" id="liveStop">Stop</button> <button class="quiet" id="history538">Execution history ↓</button>
<p id="liveStatus" role="status"></p><span class="muted">Experimental chip EV · 16,384 samples · uniform opponents call then check down · no equilibrium approval. One opening size per street, no re-raises. Reset after Stop.</span></section>"""
shutil.copyfile(here/'live.js','src/live538.js')
for file in ['START.html','dashboard.html','src/app.js']:
 p=Path(file)
 s=p.read_text(encoding='utf8')
 if file!='src/app.js':
  s=replace(s,'<section class="toolbar">',panel+'<section class="toolbar">')
  s=replace(s,'<select id="table-count"><option>1</option><option>2</option><option>4</option>','<select id="table-count"><option selected>1</option><option>2</option><option>4</option><option>5</option>')
  s=s.replace('<option selected>10</option>','<option>10</option>',1)
  s=s.replace('Scripted actions, without solver recommendations.','Choose native execution or scripted practice.')
  s=s.replace('Eight-handed fixed-stack hands','Eight-handed tournament or independent hands')
  s=s.replace('Automated play — 0.36 development build','Legacy practice controls · 0.36').replace('Windows validation is pending. Start with one table. The bundled simulator uses independent hands with reset stacks, not tournament elimination.', 'For 5.38 tournament execution, open Table control and press Start. The controls here apply to independent practice hands.')
  tag='<script>'+Path('src/live538.js').read_text(encoding='utf8')+'</script>' if file=='START.html' else '<script src="src/live538.js"></script>'
  s=s[:s.rindex('</body>')]+tag+s[s.rindex('</body>'):]
 if file!='dashboard.html':
  s=replace(s,"$('start').textContent=c.totalActions?'▶  Resume simulation':'▶  Start simulation';","$('start').textContent=c.running?'Running':c.totalActions?'Resume':'Start';if(window.live538?.c===c&&['Stopped','Tournament complete'].includes(window.live538.state))$('start').disabled=true;")
  s=replace(s,'let coordinator=new E.Coordinator(10)','let coordinator=new E.Coordinator(1)')
  s=s.replace('Each new hand resets all stacks to 25 BB.','Tournament stacks carry over. Independent hands reset stacks.')
  s=replace(s,'function reset(count){coordinator=', 'function reset(count){coordinator.pause();coordinator=')
  s=replace(s,'replaceSession(next){coordinator=', 'replaceSession(next){coordinator.pause();coordinator=')
 s=s.replace('Decision execution is disabled in this release;', 'Imported profiles are inspection only. For 5.38 use Table control.').replace('This release never starts an engine process','Inspection profiles cannot start processes')
 p.write_text(s,encoding='utf8')
shutil.copytree(here,'m67/live',dirs_exist_ok=True)
# Pin independently measured Windows bytes from solver run 50091755190
# and the corrected manifest with the native API compatibility list.
programHash='82a127965bc809b13cebf946e248a2d56295cd2370c457dd647511c0dba45617'
manifestHash='f33894467317c40b7c2e854dd58c04a07caf26313338fa26269963267be98881'
assert sha(exe)==programHash and sha(manifest)==manifestHash
p=Path('tests/fixtures/m65/pinned-engines-0370m65.cjs')
mark='const ENGINES = Object.freeze({'
p.write_text(replace(p.read_text(encoding='utf8'),mark,mark+"""
  'eightmax-5.38': Object.freeze({
    manifestSha256: '%s', program: 'solvers/eightmax-5.38/mwcli.exe',
    programSha256: '%s', status: 'supported' }),"""%(manifestHash,programHash)),encoding='utf8')
p=Path('tests/engine-manager-0370m65.test.cjs')
s=p.read_text(encoding='utf8').replace("'eightmax-5.36', 'eightmax-5.37']","'eightmax-5.36', 'eightmax-5.37', 'eightmax-5.38']",3).replace("['eightmax-5.37', 'default']","['eightmax-5.38', 'default']").replace("for (const id of ['eightmax-5.37',","for (const id of ['eightmax-5.38', 'eightmax-5.37',",1).replace("'eightmax-5.37', 'the newest supported engine is 5.37'","'eightmax-5.38', 'the newest supported engine is 5.38'")
p.write_text(s,encoding='utf8')
p=Path('tests/engines-537-0370m66.test.cjs')
s=p.read_text(encoding='utf8')
s=s.replace("'eightmax-5.37:supported']","'eightmax-5.37:supported', 'eightmax-5.38:supported']")
pos=s.index("tmp('m66-rw1-win-')")
s=s[:pos]+s[pos:].replace("['eightmax-5.37', 'default']","['eightmax-5.38', 'default']").replace(r'eightmax-5\.37 \(EightMax 5\.37, build 7f6da16c6019e6a4',r'eightmax-5\.38 \(EightMax 5\.38, build 87c58f3920659021').replace("for (const id of ['eightmax-5.37',","for (const id of ['eightmax-5.38', 'eightmax-5.37',")
p.write_text(s,encoding='utf8')
# The M6.6 notes are historical. Show the current default in operator-facing surfaces.
for name in ('ENGINES.cmd','RUN-SOLVER-ANALYSIS.cmd','START.html','dashboard.html'):
 p=Path(name)
 s=p.read_text(encoding='utf8')
 s=s.replace('supported trusted engine: EightMax 5.37','supported trusted engine: EightMax 5.38').replace('default engine, EightMax 5.37','default engine, EightMax 5.38').replace('default engine (EightMax 5.37)','default engine (EightMax 5.38)')
 p.write_text(s,encoding='utf8')
p=Path('READ-ME-FIRST.txt')
p.write_text((here/'README.md').read_text(encoding='utf8')+r"""
Study engine selection uses ENGINES.cmd, else the default engine, EightMax 5.38 (solvers\eightmax-5.38\mwcli.exe, build 87c58f3920659021).

Historical notes for previous installations follow. They describe older defaults.

"""+p.read_text(encoding='utf8'),encoding='utf8')
p=Path('tests/engines-537-0370m66.test.cjs')
s=p.read_text(encoding='utf8')
a=s.index('test(\'M6.6 R-W1: RUN-SOLVER')
b=s.index('  const doc =',a)
s=s[:a]+s[a:b].replace('5.37','5.38').replace(r'5\.37',r'5\.38').replace('7f6da16c6019e6a4',build).replace('5.36','5.37')+s[b:]
p.write_text(s,encoding='utf8')
