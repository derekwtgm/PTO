const assert=require('node:assert/strict')
const child=require('node:child_process').fork(__dirname+'/manager.cjs',[],{silent:true})
child.stderr.pipe(process.stderr)
const timer=setTimeout(()=>{child.kill();process.exitCode=1},90000)
child.once('message',async url=>{
 const [origin,token]=url.split('/#')
 async function api(op,opts={}){
 const r=await fetch(origin,{method:'POST',headers:{origin,authorization:token},body:JSON.stringify({op,...opts})})
 assert.equal(r.status,200);return r.json()
 }
 try{
 for(const n of [1,2,5,10]){
 await api('start',{mode:'local',n,bb:25})
 let s
 do{await new Promise(r=>setTimeout(r,100));s=await api('status');assert(s.active,s.status)}while(s.counts.confirmed<2*n)
 const p=await api('pause');assert(p.paused)
 await new Promise(r=>setTimeout(r,250));assert.equal((await api('status')).counts.sent,p.counts.sent)
 await api('pause')
 const stop=await api('emergency')
 assert(!stop.active&&stop.counts.confirmed===stop.counts.sent)
 console.log('native manager',n,stop.counts)
 }
 }catch(e){console.error(e);process.exitCode=1}finally{clearTimeout(timer);child.kill()}
})
