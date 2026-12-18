// Voluntary actions for completed local hands, tracked for each seat.
function aggregate(log){
 const hands=new Map(),rows=new Map()
 for(const e of log){
 if(e.mode!=='local')continue
 const key=[e.session,e.table,e.hand].join('/')
 if(!hands.has(key))hands.set(key,[])
 hands.get(key).push(e)
 }
 for(const a of hands.values()){
 if(!a.at(-1).complete||a[0].street!==0||a[0]===log[0]&&a[0].revision>0)continue
 const flags=Array.from({length:8},()=>new Set())
 let raises=0
 for(const e of a){
 if(e.street!==0)continue
 const f=flags[e.seat]
 if(raises===1)f.add('threeOpp')
 if(raises===2)f.add('fourOpp')
 if(['call','raise'].includes(e.action))f.add('vpip')
 if(e.action==='raise'){
 f.add('pfr')
 if(raises===1)f.add('three')
 if(raises===2)f.add('four')
 raises++
 }
 }
 flags.forEach((f,i)=>{
 const k=a[0].table+'/'+(i+1)
 if(!rows.has(k))rows.set(k,{hands:0,vpip:0,pfr:0,three:0,four:0,threeOpp:0,fourOpp:0})
 const row=rows.get(k);row.hands++;for(const flag of f)row[flag]++
 })
 }
 return Object.fromEntries(rows)
}
module.exports=aggregate
