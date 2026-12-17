const assert=require('node:assert/strict'),fs=require('fs'),path=require('path')
const app=path.resolve(process.argv[2]),proof=process.argv[3]
const {TournamentTable}=require(app+'/src/sim-tournament.js'),{attach}=require(app+'/src/sim-audit.js')
const {capture}=require(app+'/src/live538.js')
const native=process.argv.includes('--native')
const verified=[]
for(const name of fs.readdirSync(proof).filter(f=>/^(windows-\d+|tournament)\.json$/.test(f))){
 const {log,summary}=JSON.parse(fs.readFileSync(path.join(proof,name)))
 const tables=new Map(),ids=new Set()
 for(const x of log){
  if(!tables.has(x.table)){
   const t=new TournamentTable(x.table,4127+(x.table-1)*139,8,{persistentStacks:x.mode==='tournament'})
   t.setNextStacks(summary?[1500,2000,3000,4000,5000,6000,7000,8000]:[250,300,400,500,600,700,800,900])
   if(t.persistentStacks)attach(t)
   tables.set(x.table,t)
  }
  const t=tables.get(x.table)
  assert(!ids.has(x.id));ids.add(x.id)
  while(t.hand<x.hand)assert(t.startHand())
  assert.equal(capture(t,x.id).wire,x.request)
  assert.deepEqual([t.actor,t.revision,t.pot(),t.street],[x.actor,x.revision,x.pot,x.street])
  assert.equal(x.applied,true)
  if(native){
   const exe=path.join(app,'solvers','eightmax-5.38','mwcli.exe')
   const result=JSON.parse(require('node:child_process').execFileSync(exe,['--live538'],{
    input:x.request+'\n',timeout:5000,windowsHide:true
   }))
   for(const field of ['build','id','type','amount','samples','continueEV','se']){
    assert.equal(result[field],x[field],name+' request '+x.id+' '+field)
   }
  }
  t.execute(t.request(x.type,x.amount,0),0)
  assert.deepEqual([t.revision,t.pot(),t.completed,t.awards],[x.after,x.potAfter,x.completed,x.awards])
  if(x.stacksAfter)assert.deepEqual(t.players.map(p=>p.stack),x.stacksAfter)
  if(t.audit)assert(t.audit.ok,JSON.stringify(t.audit.summary()))
 }
 const hands=Array.from(tables.values()).sort((a,b)=>a.id-b.id).map(t=>t.completed)
 if(summary)assert.deepEqual(hands,summary.hands)
 verified.push({name,decisions:log.length,hands})
 console.log(name,'confirmed',log.length,'hands',hands.reduce((a,b)=>a+b),'audit',!!log[0].mode)
}

if(native){
 assert.deepEqual(verified.map(x=>x.name).sort(),['tournament.json','windows-1.json','windows-10.json','windows-2.json','windows-5.json'])
 fs.writeFileSync(path.join(proof,'native-replay.json'),JSON.stringify(verified,null,2))
}
