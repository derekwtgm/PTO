const {execFileSync}=require('node:child_process'),assert=require('node:assert/strict')
const exe=process.argv[2]||'solvers/eightmax-5.38/mwcli.exe'
function river(hand,board,target,raise,opp,hero=1000){
 const fields=[1,0,5,target,raise,...hand,...board,hero,0,10,0,opp,target,target+10,0,...Array(6).fill([0,0,10,1]).flat()]
 return JSON.parse(execFileSync(exe,['--live538'],{input:fields.join(' ')+'\n'}))
}
// Board royal flush. Two players split 80 chips of dead money. Equal call / raise EV.
let d=river([0,1],[32,36,40,44,48],100,0,900)
assert.deepEqual([d.type,d.continueEV,d.se],['call',40,0])
// Royal held by the actor. Cap additional winnings at the opponent's stack.
d=river([44,48],[32,36,40,1,5],0,500,120)
assert.deepEqual([d.type,d.amount,d.continueEV,d.se],['raise',500,200,0])
// Royal held with a short call into a larger bet. Unmatched chips return to the bettor.
d=river([44,48],[32,36,40,1,5],500,0,500,100)
assert.deepEqual([d.type,d.continueEV,d.se],['call',180,0])
assert.throws(()=>river([44,44],[32,36,40,1,5],0,500,120))
console.log('Native river split, short call, unmatched raise and duplicate-card checks passed')
