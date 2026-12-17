// Run from an extracted M6.9 package. Headless protocol durability, no native decisions.
const {Environment}=require(process.cwd()+'/m69/environment.cjs')
const {screenState}=require(process.cwd()+'/m69/live.js')
const {RNG}=require(process.cwd()+'/src/engine.js')
const assert=require('node:assert/strict')
const rng=new RNG(69001)
const env=new Environment(),session=crypto.randomUUID()
const stacks=[210,500,1250,2500,3900,10000,40000,1000000]
const {frames}=env.receive({v:1,op:'open',session,count:10,stacks})
const start=performance.now()
const counts={check:0,call:0,raise:0,fold:0,allin:0,reraise:0}
for(let id=1;id<=1000000;id++){
 const i=(id-1)%10,observed=frames[i],seat=observed[5],table=i+1
 const l=screenState({id:table,nextStacks:stacks},observed).l
 const u=rng.next()
 let action=l.canCheck?'check':u<.22?'fold':'call',amount=0
 if(l.canRaise&&u>.85){
  action='raise';amount=Math.min(l.maxRaiseTo,Math.max(l.minRaiseTo,observed[7]+Math.floor(.5*(observed[8]+l.callAmount))))
  if(u>.975)amount=l.maxRaiseTo
  if(observed[7]>(observed[4]===0?100:0))counts.reraise++
 }
 const reply=env.receive({v:1,op:'apply',session,table,id,observed,seat,action,amount,expires:Date.now()+1499})
 const a=reply.frames[0]
 assert.equal(a[59],1);assert.equal(a[3],observed[3]+1)
 assert.deepEqual(a.slice(17,24),[id,['','check','call','fold','raise'].indexOf(action),amount,observed[2],observed[3],observed[4],seat])
 frames[i]=a;counts[action]++;counts.allin+=a[58]
 if(id%50000===0)console.log(JSON.stringify({actions:id,hands:frames.map(x=>x[2]-1),counts,heap:process.memoryUsage().heapUsed,elapsedMs:Math.round(performance.now()-start)}))
}
