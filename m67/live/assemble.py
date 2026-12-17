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
 Path('SHA256SUMS.txt').write_text(''.join(f'{sha(p)}  {p.as_posix()}\n' for p in paths),encoding='utf8')
 sys.exit()
folder=Path('solvers/eightmax-5.38')
folder.mkdir(exist_ok=True)
exe=folder/'mwcli.exe'
shutil.copy(sys.argv[1],exe)
build='6c98cd727a915fec'
assert subprocess.check_output([exe,'--build-id']).decode().strip()=='EightMaxBuild='+build
api=json.loads(subprocess.check_output([exe,'--capabilities']))['apiVersion']
assert api=='1.2.0',api
identity=dict(engineId=folder.name,engineVersion='5.38',build=build,platform='windows-x64',apiVersion=api)
manifest=folder/'ENGINE-MANIFEST.json'
write(manifest,dict(identity,format='eightmax-engine-manifest',version=1,program=exe.name,files=[dict(path=exe.name,bytes=exe.stat().st_size,sha256=sha(exe))],resultCompatibleWith=[],source=dict(kind='Native 5.38 build 84e7891'),createdBy=dict(tool='m67/live/assemble.py',workbench='0.37.0-m6.7')))
store=Path('solvers/TRUSTED-ENGINES.json')
trust=json.loads(store.read_bytes())
trust['note']='M6.7 native simulator candidate. No cross-build result reuse granted for 5.38.'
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
<label>Stacks in BB <input style="width:175px" id="depth538" value="25" title="One value or eight comma-separated depths"></label>
<button class="quiet" id="liveStop">Stop</button> <button class="quiet" id="history538">Execution history ↓</button>
<p id="liveStatus" role="status"></p><span class="muted">Experimental chip EV · 16,384 samples · uniform opponents call then check down · no equilibrium approval. Stacks reset per hand. Reset after Stop.</span></section>"""
shutil.copyfile(here/'live.js','src/live538.js')
for file in ['START.html','dashboard.html','src/app.js']:
 p=Path(file)
 s=p.read_text(encoding='utf8')
 if file!='src/app.js':
  s=replace(s,'<section class="toolbar">',panel+'<section class="toolbar">')
  s=replace(s,'<select id="table-count"><option>1</option><option>2</option><option>4</option>','<select id="table-count"><option selected>1</option><option>2</option><option>4</option><option>5</option>')
  s=s.replace('<option selected>10</option>','<option>10</option>',1)
  s=s.replace('Scripted actions, without solver recommendations.','Choose native execution or scripted practice.')
  tag='<script>'+Path('src/live538.js').read_text(encoding='utf8')+'</script>' if file=='START.html' else '<script src="src/live538.js"></script>'
  s=s[:s.rindex('</body>')]+tag+s[s.rindex('</body>'):]
 if file!='dashboard.html':
  s=replace(s,'let coordinator=new E.Coordinator(10)','let coordinator=new E.Coordinator(1)')
  s=s.replace('Each new hand resets all stacks to 25 BB.','Each new hand resets the configured stacks.')
  s=replace(s,'function reset(count){coordinator=', 'function reset(count){coordinator.pause();coordinator=')
  s=replace(s,'replaceSession(next){coordinator=', 'replaceSession(next){coordinator.pause();coordinator=')
 p.write_text(s,encoding='utf8')
shutil.copytree(here,'m67/live',dirs_exist_ok=True)
