// Reference implementation of the EightMax test-environment stdio protocol v1.
// Only this process owns the cards, game state and action receipts.
'use strict'
const {TournamentTable}=require('../src/sim-tournament.js')
const {TableAudit}=require('../src/sim-audit.js')
const {isDeepStrictEqual}=require('node:util')
const must=(ok,why)=>{if(!ok)throw Error(why)}
const streets=['preflop','flop','turn','river']
const types=['','check','call','fold','raise']
class Table {
 constructor(id,stacks){
  this.stacks=stacks
  this.t=new TournamentTable(id,4127+139*(id-1),8,{persistentStacks:false})
  this.t.setNextStacks(stacks)
  this.last=[0,0,0,0,0,0,0];this.paid=0;this.allIn=0;this.locked=false
  this.deal()
 }
 deal(){
  const t=this.t,prev=t.dealer
  this.audit=new TableAudit({seats:8,blinds:t.blinds,anteType:t.anteType})
  must(t.startHand(),'deal')
  this.audit.afterStart(t,true,this.stacks.slice(),prev)
  must(this.audit.ok,'deal-audit')
 }
 frame(){
  const t=this.t,l=t.legal()
  must(this.audit.ok&&t.status==='playing'&&t.pending.has(t.actor)&&l,'unavailable')
  t.validate()
  return [69001,t.id,t.hand,t.actions,streets.indexOf(t.street),t.actor,l.canRaise?l.minRaiseTo:0,t.currentBet,t.pot(),t.dealer,
   ...t.players[t.actor].cards,...t.board,...Array(5-t.board.length).fill(52),...this.last,
   ...t.players.flatMap(p=>[p.stack,p.bet,p.total,+p.folded]),this.paid,t.revision,this.allIn,1,0,0,0,0]
 }
 apply(q){
  must(!this.locked,'locked')
  this.locked=true
  const t=this.t,prior=this.frame(),kind=types.indexOf(q.action),seat=t.actor
  must(isDeepStrictEqual(prior,q.observed)&&q.seat===seat&&q.table===t.id,'stale')
  must(Number.isSafeInteger(q.id)&&q.id>prior[17]&&q.id<=2147483647&&kind>0,'id-or-type')
  must(Number.isSafeInteger(q.amount)&&q.amount>=0&&(kind===4||!q.amount),'amount')
  const p=t.players[seat],l=t.legal()
  must(kind!==3||!l.canCheck,'free-fold')
  const paid=kind===2?l.callAmount:kind===4?q.amount-p.bet:0
  const allIn=paid===p.stack
  const r=t.request(q.action,q.amount,Date.now())
  must(Number.isSafeInteger(q.expires)&&q.expires>Date.now()&&q.expires<=Date.now()+1500,'expiry')
  r.expires=q.expires
  const seq=t.noteSequence
  t.execute(r,Date.now())
  this.audit.afterAction(t,{seat,type:q.action,amount:q.amount})
  const note=t.history.find(x=>x.sequence===seq+1)
  must(this.audit.ok&&note&&note.hand===prior[2]&&note.revision===prior[57]+1&&
    note.message.startsWith(p.name+' '+q.action)&&t.actions===prior[3]+1,'action-audit')
  this.last=[q.id,kind,q.amount,prior[2],prior[3],prior[4],seat]
  this.paid=paid;this.allIn=+allIn
  if(t.status==='complete')this.deal()
  const f=this.frame()
  this.locked=false
  return f
 }
}
class Environment {
 receive(q){
  must(q.v===1&&typeof q.session==='string'&&/^[a-f0-9-]{36}$/.test(q.session),'version-or-session')
  if(q.op==='open'){
   must(!this.tables&&Number.isInteger(q.count)&&q.count>=1&&q.count<=10,'count-or-open')
   must(Array.isArray(q.stacks)&&q.stacks.length===8&&q.stacks.every(x=>Number.isInteger(x)&&x>=210&&x<=1000000),'stacks')
   this.session=q.session
   this.tables=Array.from({length:q.count},(_,i)=>new Table(i+1,q.stacks.slice()))
   return {v:1,session:this.session,frames:this.tables.map(t=>t.frame())}
  }
  must(q.session===this.session&&q.op==='apply'&&Number.isInteger(q.table)&&this.tables[q.table-1],'wrong-session-or-table')
  return {v:1,session:this.session,frames:[this.tables[q.table-1].apply(q)]}
 }
}
module.exports={Environment}
if(require.main===module){
 const env=new Environment()
 require('node:readline').createInterface({input:process.stdin,terminal:false}).on('line',line=>{
  try{
   must(line.length<=8192,'oversize')
   const q=JSON.parse(line)
   process.stdout.write(JSON.stringify(env.receive(q))+'\n')
  }catch(e){process.stdout.write(JSON.stringify({v:1,error:e.message,frames:[]})+'\n')}
 })
}
