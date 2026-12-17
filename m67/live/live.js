(function(root){
'use strict'
const BUILD='6c98cd727a915fec'
const check=(ok,reason)=>{if(!ok)throw Error(reason)}
function capture(t,id){
 t.validate()
 const l=t.legal(),p=t.players[t.actor]
 check(t.status==='playing'&&l&&t.pending.has(t.actor)&&!t.error&&t.seats===8&&t.players.length===8&&
  t.blinds.ante===10&&t.blinds.sb===50&&t.blinds.bb===100&&
  ({preflop:0,flop:3,turn:4,river:5})[t.street]===t.board.length,'Invalid table or street')
 check(t.players.filter(q=>!q.folded).length>=2&&t.players.every(q=>(q.cards.length===2||(t.persistentStacks&&q.folded&&q.stack===0&&q.total===0&&q.cards.length===0))&&
  typeof q.folded==='boolean'&&q.bet<=t.currentBet)&&t.board.concat(...t.players.map(q=>q.cards))
  .every(c=>Number.isInteger(c)&&c>=0&&c<52),'Invalid cards or contributions')
 const raise=l.canRaise&&t.currentBet===(t.street==='preflop'?100:0)?Math.min(l.maxRaiseTo,Math.max(l.minRaiseTo,t.currentBet+Math.round((t.pot()+l.callAmount)/2))):0
 const values=[id,t.actor,t.board.length,t.currentBet,raise,...p.cards,...t.board,
  ...t.players.flatMap(q=>[q.stack,q.bet,q.total,+q.folded])]
 check(values.every(v=>Number.isSafeInteger(v)&&v>=0&&v<=2147483647),'Invalid state value')
 return {wire:values.join(' '),key:JSON.stringify([t.snapshot(),t.epoch,l,[...t.pending]]),l,raise}
}
class Live {
 constructor(c,solve,render=()=>{},now=()=>performance.now()){
  this.c=c;this.solve=solve;this.render=render;this.now=now;this.id=0;this.version=0
  this.log=[];this.busy=new Set();this.cursor=0;this.state='Ready'
  // Keep the dashboard timer, replace the scripted policy for this coordinator only.
  const nowForResume=()=>this.now()
  for(const t of c.tables){
   const resume=t.resume.bind(t)
   t.resume=()=>{resume();t.resumedEpoch=t.epoch;t.due=nowForResume()}
  }
  c.tick=()=>this.tick()
  const pause=c.pause.bind(c),stop=c.stop.bind(c)
  c.pause=()=>{pause();this.version++;if(this.state==='Running')this.state='Paused';this.render()}
  c.stop=()=>{stop();this.version++;this.state='Emergency stop';this.render()}
 }
 start(){
  check(['Ready','Paused'].includes(this.state)&&!this.c.stopped,'Reset required')
  this.c.start(0);this.state='Running';this.version++
  for(const t of this.c.tables)t.due=this.now()
  this.render()
 }
 stop(){this.c.pause();this.state='Stopped';this.render()}
 fault(e){this.c.stop();this.state='Fault • '+e.message;this.render()}
 tick(){
  const c=this.c
  if(!c.running||c.stopped||this.state!=='Running')return
  for(let j=0;j<c.tables.length&&this.busy.size<3;j++){
   const t=c.tables[this.cursor++%c.tables.length]
   if(t.paused||this.busy.has(t)||this.now()<t.due)continue
   this.step(t)
   if(!c.running)break
  }
 }
 async step(t){
  if(this.busy.has(t)||!this.c.running||this.state!=='Running')return
  this.busy.add(t)
  const version=this.version,epoch=t.epoch,c=this.c
  try{
   if(t.status==='ready'||t.status==='complete'){
    if(!t.startHand()){
     t.pause();c.event('winner',t.id,'Tournament complete • seat '+(1+t.players.findIndex(p=>p.stack>0)))
     if(c.tables.every(table=>table.tournamentComplete)){this.stop();this.state='Tournament complete';this.render()}
     return
    }
    check(!t.audit||t.audit.ok,'Independent deal audit failed')
    c.record(t,'Deal')
    if(t.status==='complete'){t.due=this.now()+150;return}
   }
   const id=++this.id,s=capture(t,id),start=this.now(),r=t.request('check',0,start)
   check(start-t.due<=1500,'Expired in queue')
   r.expires=Math.min(r.expires,t.due+1500)
   const before={id,table:t.id,hand:t.hand,actor:t.actor,street:t.street,revision:t.revision,pot:t.pot(),request:s.wire}
   const d=await this.solve(s.wire)
   if(version!==this.version||t.paused||!c.running||c.stopped)return
   if(t.epoch!==epoch&&t.resumedEpoch===t.epoch)return
   check(t.epoch===epoch&&c.tables.includes(t),'Session or table changed')
   check(capture(t,id).key===s.key,'Stale decision')
   check(d&&d.build===BUILD&&d.id===id&&d.samples===16384&&Number.isFinite(d.continueEV)&&
    Number.isFinite(d.se)&&d.se>=0&&Number.isFinite(d.ms)&&d.ms>=0,'Solver identity or result mismatch')
   check(d.type==='raise'?s.raise>0&&d.amount===s.raise:
    d.amount===0&&(s.l.canCheck?d.type==='check':['fold','call'].includes(d.type)),'Illegal decision')
   const actions=t.actions,paid=d.type==='call'?s.l.callAmount:d.type==='raise'?d.amount-t.players[t.actor].bet:0
   t.execute({...r,type:d.type,amount:d.amount},this.now())
   t.validate()
   check(!t.audit||t.audit.ok,'Independent action audit failed')
   check(t.revision>r.revision&&t.actions===actions+1&&
    (t.status==='complete'?t.awards.reduce((a,b)=>a+b,0):t.pot())===before.pot+paid,'Action confirmation failed')
   const latency=this.now()-t.due
   const entry={...before,...d,paid,latency,stacksAfter:t.players.map(p=>p.stack),mode:t.persistentStacks?'tournament':'independent',after:t.revision,potAfter:t.pot(),completed:t.completed,awards:t.awards,applied:true}
   this.log.push(entry);if(this.log.length>10000)this.log.shift()
   c.totalActions++
   const label='5.38 • '+d.type+(d.amount?' to '+d.amount/100+' BB':d.type==='call'?' '+paid/100+' BB':'')+' • '+latency.toFixed(0)+' ms'
   c.event('native',t.id,label);c.record(t,label);t.due=this.now()+150
   this.render(entry)
  }catch(e){if(version===this.version&&!t.paused&&!(epoch!==t.epoch&&t.resumedEpoch===t.epoch))this.fault(e)}
  finally{this.busy.delete(t);if(c.running&&c.tables.length>3)queueMicrotask(()=>this.tick())}
 }
}
if(typeof module==='object'&&module.exports){module.exports={Live,capture};return}
const $=id=>document.getElementById(id),w=root.workbench,host=root.WorkbenchDesktop.fromPage(root)
let live
async function request(wire){
 check(host,'Use START-DESKTOP.cmd')
 const res=await fetch('/api/simulator/live538',{method:'POST',headers:{'X-EightMax-Session':host.secret,'Content-Type':'text/plain'},body:wire,signal:AbortSignal.timeout(3000)})
 if(!res.ok){const info=await res.json().catch(()=>({}));throw Error('Native request '+res.status+' '+(info.code||'refused'))}
 return res.json()
}
function render(){
 const d=live?.log.at(-1)
 $('liveStatus').textContent=(host?'Desktop • ':'Desktop disconnected • ')+(live?.state||'Ready')+
  (d?(live.state.startsWith('Fault')?' | Last confirmed • T':' | 5.38 connected • T')+d.table+' H'+d.hand+' '+d.street+' • '+d.type+
   (d.amount?' to '+d.amount/100+' BB':d.paid?' '+d.paid/100+' BB':'')+
   ' • native '+d.ms.toFixed(1)+' ms • total '+d.latency.toFixed(0)+' ms • continue EV '+(d.continueEV/100).toFixed(3)+' ± '+(d.se/100).toFixed(3)+' BB (1 SE)':' | 5.38 awaiting first decision')
 w.render()
 const active=live&&w.coordinator===live.c
 $('mode538').disabled=!!active
 $('liveEnable').disabled=$('depth538').disabled=!!active
 $('liveStop').disabled=!active||!['Running','Paused'].includes(live.state)
 $('history538').disabled=!live?.log.length
 if(active&&live.state==='Running')$('start').textContent='Running 5.38'
}
const oldStart=$('start').onclick
$('start').onclick=()=>{
 if(!$('liveEnable').checked)return oldStart()
 try{
  check(host,'Launch START-DESKTOP.cmd for native execution')
  const c=w.coordinator
  check(!c.stopped&&!c.running&&!root.workbenchBenchmarkBusy&&!root.workbenchImageValidationBusy,'Reset or stop other work first')
  if(!live||live.c!==c){
   if(live)live.stop()
   check(!c.tables.some(t=>t.hand),'Reset to start a native session')
   const stacks=$('depth538').value.split(',').map(x=>/^\d+(?:\.\d{1,2})?$/.test(x.trim())?Math.round(Number(x)*100):NaN)
   check([1,8].includes(stacks.length)&&stacks.every(x=>Number.isSafeInteger(x)&&x>=210&&x<=1000000),'Enter one or eight stack sizes from 2.1 to 10000 BB')
   const tournament=$('mode538').value==='tournament'
   c.tables=c.tables.map(t=>new root.WorkbenchSimTournament.TournamentTable(t.id,t.rng.state,8,{persistentStacks:tournament}))
   for(const t of c.tables)t.setNextStacks(stacks.length===1?Array(8).fill(stacks[0]):stacks)
   if(tournament)for(const t of c.tables)root.WorkbenchSimAudit.attach(t)
   live=new Live(c,request,render)
   root.live538=live
  }
  live.start()
 }catch(e){$('liveStatus').textContent=e.message}
}
$('liveStop').onclick=()=>live.stop()
$('history538').onclick=()=>{
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(live.log)],{type:'application/json'}))
 a.download='EightMax-applied-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
setInterval(()=>{if(live&&live.c!==w.coordinator){live.stop();live=null;render()}},50)
render()
})(globalThis)
