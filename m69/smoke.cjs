const fs=require('fs'),cp=require('child_process'),assert=require('assert/strict'),path=require('path')
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function run(){
 const ready=path.resolve('../../smoke.json')
 fs.rmSync(ready,{force:true})
 const proc=cp.spawn('desktop/bin/EightMaxWorkbench.exe',['--headless','--root',process.cwd(),'--ready',ready])
 try{
  for(let i=0;i<150&&!fs.existsSync(ready);i++)await sleep(100)
  const auth=JSON.parse(fs.readFileSync(ready,'utf8').replace(/^\uFEFF/,''))
  const session=crypto.randomUUID()
  const send=async(op,data={},error='')=>{
   const res=await fetch(auth.origin+'/api/simulator/live538',{method:'POST',headers:{'X-EightMax-Session':auth.token,'Content-Type':'text/plain'},body:JSON.stringify({op,session,version:1,stacks:Array(8).fill(2500),options:[1,...Array(8).fill(0),...Array(32).fill(1)],...data})})
   const result=await res.json()
   if(error){assert.equal(result.code,error);return}
   assert(res.ok,JSON.stringify(result));return result
  }
  console.log(await send('start',{count:10,mode:'local'}))
  for(let id=1;id<=4;id++){
   const q={id,table:10,due:Date.now()}
   const d=await send('solve',q)
   console.log(d)
   await send('solve',q,'duplicate-request')
   await send('commit',{...q,table:9},'no-pending-action')
   const ack=await send('commit',q)
   console.log(ack);assert(ack.confirmed&&ack.receipt[17]===id)
   await send('commit',q,'no-pending-action')
  }
  await send('stop')
  await send('start',{count:1,mode:'local'},'session-busy')
 }finally{proc.kill();await sleep(400)}
}
run().catch(e=>{console.error(e);process.exitCode=1})
