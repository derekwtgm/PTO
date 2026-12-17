const assert=require('node:assert/strict')
const {Live,capture}=require('./live.js')
const {Coordinator}=require(process.cwd()+'/src/engine.js')
const {TournamentTable}=require(process.cwd()+'/src/sim-tournament.js')
const {attach}=require(process.cwd()+'/src/sim-audit.js')
async function run(mode){
 let release,now=0,c=new Coordinator(2)
 c.tables=c.tables.map((t,i)=>new TournamentTable(t.id,4127+139*i,8,{persistentStacks:true}))
 for(const t of c.tables)attach(t)
 const t=c.tables[0],api=q=>q.op==='solve'?new Promise(r=>release=r):{running:true,screen:false,version:q.version}
 const l=new Live(c,api,()=>{},()=>now)
 await l.start()
 const pending=l.step(t)
 const wire=capture(t,1).wire
 const decision={build:'d93991ba8df8340a',id:1,samples:16384,ms:1,continueEV:0,se:0,type:'call',amount:0}
 if(mode==='pause'){c.pause();await l.start()}
 if(mode==='emergency')c.stop()
 if(mode==='stop')l.stop()
 if(mode==='changed hand')t.hand++
 if(mode==='wrong table')t.id++
 if(mode==='bad seat')t.actor++
 if(mode==='stale')t.revision++
 if(mode==='epoch')t.epoch++
 if(mode==='illegal')decision.type='check'
 if(mode==='bad sizing'){decision.type='raise';decision.amount=999999}
 if(mode==='duplicate')decision.id=0
 if(mode==='wrong build')decision.build='other'
 if(mode==='low samples')decision.samples=10
 if(mode==='expired')now=1500
 if(mode==='corrupt')t.players[0].stack++
 if(mode==='unconfirmed')t.execute=()=>{}
 if(mode==='bad receipt'){
  const exec=t.execute.bind(t)
  t.execute=(r,n)=>{exec(r,n);t.history.at(-1).message='wrong'}
 }
 release({wire,decision});await pending
 assert.equal(l.stats.confirmed,0,mode)
 assert.equal(l.stats.sent,['unconfirmed','bad receipt'].includes(mode)?1:0,mode)
 assert.equal(t.actions,mode==='bad receipt'?1:0,mode)
 if(!['pause','emergency','stop'].includes(mode)){
  assert(t.paused&&t.error&&!c.tables[1].paused,mode)
  t.resume();assert(t.paused)
  await l.step(t);assert.equal(l.stats.requested,1)
 }
 console.log(mode,l.stats)
}
;(async()=>{for(const m of ['pause','emergency','stop','changed hand','wrong table','bad seat','stale','epoch','illegal','bad sizing','duplicate','wrong build','low samples','expired','corrupt','unconfirmed','bad receipt'])await run(m)})().catch(e=>{console.error(e);process.exitCode=1})
