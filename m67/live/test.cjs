const assert=require('node:assert/strict'),fs=require('fs'),cp=require('child_process')
const {Live,capture}=require('./live.js')
const {Coordinator}=require(process.cwd()+'/src/engine.js')
const exe=process.argv[2]||'solvers/eightmax-5.38/mwcli.exe'
function solve(wire){
 return new Promise((resolve,reject)=>{
 const p=cp.execFile(exe,['--live538'],{timeout:4000},(e,s)=>{if(e)return reject(e);try{resolve(JSON.parse(s))}catch(x){reject(x)}})
 p.stdin.end(wire+'\n')
 })
}
async function run(n){
 const c=new Coordinator(n),l=new Live(c,solve)
 c.tables.forEach(t=>t.setNextStacks([1500,2000,3000,4000,5000,6000,7000,8000]))
 l.start()
 while(c.tables.some(t=>t.completed<2)){
  assert.equal(l.state,'Running',l.state)
  for(const t of c.tables)if(t.completed>=2&&!t.paused)t.pause()
  l.tick();await new Promise(r=>setTimeout(r,5))
 }
 l.stop()
 assert.equal(new Set(l.log.map(x=>[x.table,x.hand,x.revision].join())).size,l.log.length)
 const sorted=l.log.map(d=>d.latency).sort((a,b)=>a-b)
 console.log({n,actions:l.log.length,hands:c.tables.map(t=>t.completed),streets:[...new Set(l.log.map(d=>d.street))],median:sorted[Math.floor(sorted.length/2)],p95:sorted[Math.floor(sorted.length*.95)],max:sorted.at(-1)})
 fs.writeFileSync('native-'+n+'.json',JSON.stringify(l.log))
}
async function guards(){
 for(const mode of ['stale','pause','emergency','illegal','duplicate','expired','badstate','queue','epoch','removed','wrong-build','low-samples','table-resume']){
  let release,now=0
  const c=new Coordinator(1),t=c.tables[0],l=new Live(c,()=>new Promise(r=>release=r),()=>{},()=>now)
  l.start();if(mode==='queue')now=1400;const pending=l.step(t)
  const d=await solve(capture(t,1).wire)
  if(mode==='pause'){c.pause();l.start()}
  if(mode==='table-resume'){t.pause();now=2000;t.resume();assert.equal(t.due,now)}
  if(mode==='emergency')c.stop()
  if(mode==='stale')t.revision++
  if(mode==='illegal')d.type='check'
  if(mode==='duplicate')d.id=0
  if(mode==='epoch')t.epoch++
  if(mode==='removed')c.tables=[]
  if(mode==='wrong-build')d.build='other'
  if(mode==='low-samples')d.samples=8192
  if(mode==='expired'||mode==='queue')now=1501
  if(mode==='badstate')t.players[0].stack++
  release(d);await pending
  assert.equal(t.actions,0,mode);assert.equal(c.stopped,mode!=='pause'&&mode!=='table-resume',mode)
 }
 console.log('13 rejection checks passed')
}
;(async()=>{await guards();for(const n of [1,2,5,10])await run(n)})().catch(e=>{console.error(e);process.exitCode=1})
