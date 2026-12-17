// Test the extracted DesktopHost with an actual native process in flight.
// Observe a PID in the host registry before stopping. Require the process to exit.
const fs=require('fs'),cp=require('child_process'),assert=require('assert/strict'),path=require('path')
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function run(){
 const ready=path.resolve('../../interrupt-ready.json')
 fs.rmSync(ready,{force:true})
 const proc=cp.spawn('desktop/bin/EightMaxWorkbench.exe',['--headless','--root',process.cwd(),'--ready',ready])
 try{
  for(let i=0;i<150&&!fs.existsSync(ready);i++)await sleep(100)
  const auth=JSON.parse(fs.readFileSync(ready,'utf8').replace(/^\uFEFF/,''))
  const records=[]
  for(const op of ['emergency','kill-worker']){
   let proven=false
   for(let attempt=0;attempt<12&&!proven;attempt++){
    const session=crypto.randomUUID()
    async function send(op,data={}){
     const res=await fetch(auth.origin+'/api/simulator/live538',{method:'POST',headers:{'X-EightMax-Session':auth.token,'Content-Type':'text/plain'},body:JSON.stringify({op,session,version:1,stacks:Array(8).fill(2500),options:[1,...Array(8).fill(0),...Array(32).fill(1)],...data})})
     return res.json()
    }
    assert((await send('start',{mode:'integrated',count:1})).running)
    const wire='1 3 0 100 265 41 9 2490 0 10 0 2440 50 60 0 2390 100 110 0 2490 0 10 0 2490 0 10 0 2490 0 10 0 2490 0 10 0 2490 0 10 0'
    let done=false
    const solving=send('solve',{id:1,table:1,wire,due:Date.now()}).then(d=>{done=true;return d})
    let pid,stopped
    for(let i=0;i<25&&!done;i++){
     const state=await send('ping')
     pid=state.pids?.[0]
     if(pid){
      if(op==='emergency')stopped=await send('emergency')
      else try{process.kill(pid)}catch{pid=null}
      break
     }
    }
    const result=await solving
    if(op==='kill-worker'||!stopped)await send('stop')
    const retry=await send('solve',{id:2,table:1,wire,due:Date.now()})
    assert.equal(retry.code,'session-inactive')
    proven=!!(pid&&result.code&&!result.decision&&(op==='kill-worker'||stopped.interrupted.includes(pid)))
    records.push({op,attempt,pid,code:result.code,stopped,proven,retry:retry.code})
    if(proven){
     await sleep(100)
     assert.throws(()=>process.kill(pid,0))
    }
   }
   console.log(records.at(-1))
   fs.writeFileSync('../../proof/interruption.json',JSON.stringify(records,null,2))
   assert(proven,op)
  }
 }finally{proc.kill();await sleep(350)}
}
run().catch(e=>{console.error(e);process.exitCode=1})
