const assert=require('node:assert/strict')
const {Environment}=require('./environment.cjs')
const {screenState}=require('./live.js')
const session=crypto.randomUUID(),base={v:1,session}
function open(depth=25){
 const env=new Environment(),stacks=Array(8).fill(Math.round(depth*100))
 const {frames}=env.receive({...base,op:'open',count:10,stacks})
 return {env,frames,stacks}
}
function request(f,id,action='call',amount=0){
 return {...base,observed:f,id,action,amount,op:'apply',table:f[1],seat:f[5],expires:Date.now()+1200}
}
for(const key of ['version','stale','seat','session','table','expired','illegal','duplicate']){
 const {env,frames}=open(),q=request(frames[0],1)
 if(key==='version')q.v++
 if(key==='stale')q.observed[3]++
 if(key==='seat')q.seat++
 if(key==='session')q.session=crypto.randomUUID()
 if(key==='table')q.table=2
 if(key==='expired')q.expires=Date.now()-1
 if(key==='illegal'){q.action='raise';q.amount=101}
 if(key==='duplicate')env.receive(q)
 assert.throws(()=>env.receive(q))
 assert.equal(env.tables[0].t.actions,key==='duplicate'?1:0)
 console.log('refused',key)
}
assert.throws(()=>open(2.09));assert.throws(()=>open(10000.01))
let actions=0,allIns=0,reraises=0
for(const depth of [2.1,25,10000]){
 const {env,frames,stacks}=open(depth)
 for(const first of frames){
  let f=first
  const actors=new Set(),streets=new Set(),types=new Set()
  for(let id=1;id<=120;id++){
   const seat=f[5],state=screenState({id:f[1],nextStacks:stacks},f)
   actors.add(seat);streets.add(f[4])
   const l=state.l
   let type=l.canCheck?'check':'call',amount=0
   if(id===1||id===2||id===3){
    if(l.canRaise){type='raise';amount=Math.min(l.maxRaiseTo,l.minRaiseTo);if(f[7]>100)reraises++}
    else if(!l.canCheck&&id===3)type='fold'
   }else if(id===4&&!l.canCheck)type='fold'
   if(id===90&&l.canRaise){type='raise';amount=l.maxRaiseTo}
   types.add(type)
   const [after]=env.receive(request(f,id,type,amount)).frames
   assert.equal(after[3],f[3]+1)
   assert.deepEqual(after.slice(17,24),[id,['','check','call','fold','raise'].indexOf(type),amount,f[2],f[3],f[4],seat])
   assert.equal(after[59],1)
   allIns+=after[58];actions++;f=after
  }
  assert.equal(actors.size,8);assert.equal(streets.size,4)
  for(const x of ['check','call','raise','fold'])assert(types.has(x))
 }
}
assert(reraises>0&&allIns>0);console.log({actions,allIns,reraises})
