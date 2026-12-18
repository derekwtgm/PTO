const {execFile}=require('node:child_process'),fs=require('fs'),crypto=require('crypto')
const {Environment}=require('../m69/environment.cjs')
const {screenState}=require('../m69/live.js')
const assert=require('node:assert/strict')
const exe=require('path').resolve(__dirname,'../native/live539/mwcli.exe')
function verify(){
 assert.equal(crypto.createHash('sha256').update(fs.readFileSync(exe)).digest('hex'),'c889254705431a3cce3f25dc1aac380f4fabfe6d98d671d6423cdf59f66f5a9d')
}
function solve(id,s,signal){
 const wire=[id,...s.wire,1,...Array(8).fill(0),...Array(8).fill([100,85,65,40]).flat()].join(' ')
 return new Promise((resolve,reject)=>{
 const child=execFile(exe,['--live539'],{signal,timeout:1450,windowsHide:true},(err,out)=>{
 if(err)return reject(Error('Worker stopped'))
 try{let d=JSON.parse(out);assert(d.id===id&&d.build==='d93991ba8df8340a');resolve(d)}catch{reject(Error('Invalid solver reply'))}
 })
 child.stdin.on('error',()=>{});child.stdin.end(wire+'\n')
 })
}
function legal(s,d){
 const l=s.l
 assert(d.type==='raise'?l.canRaise&&Number.isInteger(d.amount)&&d.amount>=Math.min(l.minRaiseTo,l.maxRaiseTo)&&d.amount<=l.maxRaiseTo:d.amount===0&&(l.canCheck?d.type==='check':['fold','call'].includes(d.type)))
}
function fixture(count,bb){
 const env=new Environment(),session=crypto.randomUUID(),stacks=Array(8).fill(Math.round(bb*100))
 const frames=env.receive({op:'open',v:1,session,count,stacks}).frames
 return {next(i){const f=frames[i],table=i+1
 const state=screenState({id:table,nextStacks:stacks},f)
 return {state:{...state,revision:f[3]},hand:f[2],seat:f[5],street:f[4],pot:f[8],commit(id,d,expires){
 legal(state,d);assert(frames[i]===f)
 const a=env.receive({op:'apply',session,v:1,observed:f,table,id,seat:f[5],expires,action:d.type,amount:d.amount}).frames[0]
 assert.deepEqual(a.slice(17,24),[id,['','check','call','fold','raise'].indexOf(d.type),d.amount,f[2],f[3],f[4],f[5]])
 frames[i]=a;return a[2]!==f[2]
 }} }}
}
module.exports={fixture,solve,verify,legal}
