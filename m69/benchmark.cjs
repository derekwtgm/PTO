const {execFileSync}=require('node:child_process'),assert=require('node:assert/strict'),fs=require('fs')
const {evaluate,RNG}=require('../src/engine.js')
const path539='native/live539/mwcli.exe',path538='solvers/eightmax-5.38/mwcli.exe'
const flat=[1,1,1,1],weighted=[100,85,65,40]
const suffix=(range=flat,prizes=[],response=0)=>[response,...prizes,...Array(8-prizes.length).fill(0),...Array(8).fill(range).flat()]
const run=(wire,old=false)=>{
 const t=performance.now()
 const x=JSON.parse(execFileSync(old?path538:path539,[old?'--live538':'--live539'],{input:wire.join(' ')+'\n',timeout:5000,windowsHide:true}))
 return {...x,wall:performance.now()-t}
}
const results=[],rng=new RNG(501)
const deal=()=>{let cards=[];while(cards.length<7){const c=Math.floor(rng.next()*52);if(!cards.includes(c))cards.push(c)}return cards}
function river(cards,raise=0){
 return [1,0,5,100,raise,...cards,1000,0,10,0,900,100,110,0,...Array(6).fill([0,0,10,1]).flat()]
}
function value(cards,w){
 const hero=evaluate(cards),board=cards.slice(2)
 let sum=0,den=0
 for(let x=0;x<52;x++)for(let y=0;y<x;y++){
  if(cards.includes(x)||cards.includes(y))continue
  const a=Math.floor(x/4),b=Math.floor(y/4)
  const mass=w[(a===b&&a>=8)||(a===12&&b>=10)?0:a===b?1:x%4===y%4?2:3]
  const other=evaluate([x,y,...board])
  sum+=mass*(hero>other?180:hero===other?40:-100)
  den+=mass
 }
 return sum/den
}
for(let i=0;i<12;i++){
 const cards=deal(),wire=river(cards);wire[0]=i+1
 const before=run(wire,true),after=run([...wire,...suffix()]),prior=run([...wire,...suffix(weighted)])
 const exact=value(cards,flat),rangeExact=value(cards,weighted)
 assert.equal(after.samples,990);assert(after.exact&&Math.abs(after.continueEV-exact)<1e-6)
 assert(Math.abs(prior.continueEV-rangeExact)<1e-6)
 results.push({cards,exact,rangeExact,before,after,prior})
}
const mean=fn=>results.reduce((n,r)=>n+fn(r),0)/results.length
const metrics={cases:results.length,unit:'chips',mae538:mean(r=>Math.abs(r.exact-r.before.continueEV)),mae539:mean(r=>Math.abs(r.exact-r.after.continueEV)),weightedMAE:mean(r=>Math.abs(r.rangeExact-r.prior.continueEV)),meanWall538:mean(r=>r.before.wall),meanWall539:mean(r=>r.after.wall)}
assert(results.some(r=>Math.abs(r.exact-r.rangeExact)>1))
const base=[1,3,0,100,200,41,9,2490,0,10,0,2440,50,60,0,2390,100,110,0,...Array(5).fill([2490,0,10,0]).flat()]
const multi=[]
for(const board of [[],[6,10,14],[6,10,14,42],[6,10,14,42,44]]){
 let wire=base.slice();wire[2]=board.length;wire.splice(7,0,...board)
 if(board.length){wire[3]=0;wire[4]=100;for(let i=0;i<8;i++)wire[8+board.length+i*4]=0}
 const baseline=wire.slice();baseline[4]=board.length?115:265
 const before=run(baseline,true)
 const after=run([...wire,...suffix(weighted,[],1)])
 const icm=run([...wire,...suffix(weighted,[50,30,20],1)])
 assert.equal(icm.utility,'ICM');assert(icm.choices.every(x=>x.value>=0&&x.value<=50))
 assert(after.choices.filter(x=>x.type==='raise').length>=3)
 const again=run([99,...wire.slice(1),...suffix(weighted,[],1)])
 assert.deepEqual(after.choices,again.choices)
 multi.push({board,before,after,icm})
}
// Forced tie on the board, two participants. With 100/0 prizes and equal
// post-call stacks, the actor owns exactly 50 units.
const tied=river([0,1,32,36,40,44,48])
const split=run([...tied,...suffix(flat,[100])])
assert.equal(split.continueEV,50)
const unequal=run([...tied,...suffix(flat,[70,30])])
assert.equal(unequal.continueEV,50)
const short=tied.slice();short[12]=50
const partial=run([...short,...suffix()])
assert.equal(partial.continueEV,40)
// Three live seats, board royal flush. Forced board tie returns the matched
// pot and the actor's unmatched excess. Sixteen thousand extra paired draws.
const close=[1,0,5,0,100,0,1,32,36,40,44,48,...Array(3).fill([1000,0,10,0]).flat(),...Array(5).fill([0,0,0,1]).flat()]
const refined=run([...close,...suffix()])
assert.equal(refined.samples,32768);assert.equal(refined.continueEV,10)
const reraise=run([...river([44,48,32,36,40,1,5],200),...suffix()])
assert.equal(reraise.type,'raise');assert(reraise.amount>=200)
const bad=base.slice();bad[6]=bad[5];assert.throws(()=>run([...bad,...suffix()]))
assert.throws(()=>run([...base,...suffix([0,0,0,0])]))
assert.throws(()=>run([...base,...suffix(flat,[20,50])]))
console.log(metrics)
fs.writeFileSync('../../proof/benchmark.json',JSON.stringify({metrics,results,multi,refined,split,unequal,partial,reraise},null,2))
