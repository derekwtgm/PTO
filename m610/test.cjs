const assert=require('node:assert/strict'),{fixture,verify,solve}=require('./engine.cjs'),{OpenTable}=require('./open.cjs')
verify()
for(const n of [1,2,5,10]){
 const f=fixture(n,25)
 for(let i=1;i<=100*n;i++){
 const t=f.next(i%n),d={type:t.state.l.canCheck?'check':'call',amount:0}
 t.commit(i,d,Date.now()+1200)
 assert.throws(()=>t.commit(i,d,Date.now()+1200))
 }
 console.log(n,'tables passed')
}
const a=new OpenTable(),m={hand_id:'hand',table_id:'table',pot:30}
a.observe({...m,type:'hand_start',seat:0})
a.observe({...m,type:'table_state',street:'preflop',actor_seat:0,board:[],hero:{seat:0,hole_cards:['As','Kh']},players:[10,20].map((bet,seat)=>({bet,seat,stack:2000-bet,in_hand:true,folded:false}))})
const q={...m,type:'your_turn',turn_token:'test',community_cards:[],valid_actions:[{action:'call',amount:10}]}
const t=a.turn(q)
assert.throws(()=>a.turn(q))
assert.equal(t.command('abc',{type:'call',amount:0}).action,'call')
assert.throws(()=>t.command('abc',{type:'raise',amount:50}))
a.observe({...m,type:'hand_start',hand_id:'changed'})
assert.throws(()=>t.command('abc',{type:'call',amount:0}))
if(process.platform==='win32'){
 const s=fixture(1,25).next(0)
 solve(1,s.state,new AbortController().signal).then(d=>{s.commit(1,d,Date.now()+1200);console.log('native confirmed')})
}
const ag=require('./stats.cjs')
const sample=['raise','raise','raise','fold'].map((action,seat)=>({seat,action,session:'t',mode:'local',street:0,table:1,hand:1,complete:seat===3}))
assert.equal(ag(sample)['1/2'].three,1)
assert.equal(ag(sample)['1/3'].four,1)
