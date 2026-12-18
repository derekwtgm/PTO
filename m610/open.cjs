// Virtual chips only. A snapshot must account for every chip before a turn is actionable.
const check=require('node:assert/strict')
const {legal}=require('./engine.cjs')
const card=c=>{check(/^[2-9TJQKA][cdhs]$/.test(c));return '23456789TJQKA'.indexOf(c[0])*4+'cdhs'.indexOf(c[1])}
const chip=n=>Number.isSafeInteger(n)&&n>=0&&n<=10000000
class OpenTable{
 constructor(){this.seen=new Set()}
 observe(m){
 if(m.type==='hand_start'){check(m.hand_id);this.hand=m.hand_id;this.seat=m.seat;this.initial=null;this.snap=null;this.seen.clear()}
 if(m.type==='table_state'&&m.hand_id===this.hand){
 if(!this.initial&&m.street==='preflop'&&m.players.reduce((n,p)=>n+p.bet,0)===m.pot)this.initial=new Map(m.players.map(p=>[p.seat,p.stack+p.bet]))
 this.snap=m
 }
 }
 turn(m){
 const s=this.snap,h=s.hero
 check(m.type==='your_turn'&&m.hand_id&&this.hand===m.hand_id&&s.hand_id===m.hand_id&&s.table_id&&m.table_id===s.table_id)
 check(h.seat===this.seat&&s.actor_seat===this.seat&&this.initial&&m.turn_token&&!this.seen.has(m.turn_token))
 check(s.pot===m.pot&&chip(s.pot)&&h.hole_cards.length===2&&[0,3,4,5].includes(s.board.length))
 check.deepEqual(s.board,m.community_cards)
 const cards=[...h.hole_cards,...s.board].map(card)
 check(new Set(cards).size===cards.length)
 const rows=Array.from({length:8},()=>[0,0,0,1]),used=new Set()
 let pot=0,to=0
 for(const p of s.players){
 check(Number.isInteger(p.seat)&&p.seat>=0&&p.seat<8&&!used.has(p.seat));used.add(p.seat)
 if(p.in_hand===false)continue
 check(p.in_hand===true&&typeof p.folded==='boolean'&&chip(p.stack)&&chip(p.bet))
 const total=this.initial.get(p.seat)-p.stack;check(chip(total)&&total>=p.bet)
 rows[p.seat]=[p.stack,p.bet,total,+p.folded];pot+=total;to=Math.max(to,p.bet)
 }
 const [stack,bet,,out]=rows[h.seat]
 check(!out&&stack>0&&pot===s.pot&&rows.filter(p=>!p[3]).length>=2)
 const raise=m.valid_actions.find(a=>a.action==='raise'),min=raise?.min??0
 if(raise)check(chip(min)&&min>to&&chip(raise.max)&&raise.max>=min&&raise.max<=stack+bet)
 const state={wire:[h.seat,s.board.length,to,min,...cards,...rows.flat()],l:{canCheck:to===bet,canRaise:!!raise,minRaiseTo:min,maxRaiseTo:raise?.max}}
 this.seen.add(m.turn_token)
 return {state,hand:this.hand,seat:h.seat,pot,street:s.street,command:(id,d)=>{
 check(this.snap===s&&this.hand===m.hand_id);legal(state,d)
 check(m.valid_actions.some(a=>a.action===d.type&&(d.type!=='call'||a.amount===Math.min(stack,to-bet))))
 return {type:'action',hand_id:this.hand,turn_token:m.turn_token,client_action_id:id,action:d.type,...(d.type==='raise'?{amount:d.amount}:{})}
 }}
 }
}
module.exports={OpenTable}
