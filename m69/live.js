(function(root){
'use strict'
const BUILD='d93991ba8df8340a'
const check=(ok,reason)=>{if(!ok)throw Error(reason)}
const defaults=[1,...Array(8).fill(0),...Array(8).fill([100,85,65,40]).flat()]
function capture(t,id,opts=defaults){
 t.validate()
 const l=t.legal(),p=t.players[t.actor]
 check(t.status==='playing'&&l&&t.pending.has(t.actor)&&!t.error&&t.seats===8&&t.players.length===8&&
  t.blinds.ante===10&&t.blinds.sb===50&&t.blinds.bb===100&&
  ({preflop:0,flop:3,turn:4,river:5})[t.street]===t.board.length,'Invalid table or street')
 check(t.players.filter(q=>!q.folded).length>=2&&t.players.every(q=>(q.cards.length===2||(t.persistentStacks&&q.folded&&q.stack===0&&q.total===0&&q.cards.length===0))&&
  typeof q.folded==='boolean'&&q.bet<=t.currentBet)&&t.board.concat(...t.players.map(q=>q.cards))
  .every(c=>Number.isInteger(c)&&c>=0&&c<52),'Invalid cards or contributions')
 const raise=l.canRaise?l.minRaiseTo:0
 const values=[id,t.actor,t.board.length,t.currentBet,raise,...p.cards,...t.board,
  ...t.players.flatMap(q=>[q.stack,q.bet,q.total,+q.folded])]
 check(values.every(v=>Number.isSafeInteger(v)&&v>=0&&v<=2147483647),'Invalid state value')
 return {base:values.join(' '),wire:values.concat(opts).join(' '),key:JSON.stringify([t.snapshot(),t.epoch,l,[...t.pending]]),l,raise}
}
const streets=['preflop','flop','turn','river']
function screenState(t,f){
 check(Array.isArray(f)&&f.length===64&&f.every(Number.isSafeInteger)&&f[0]===69001&&
  f[1]===t.id&&f[5]>=0&&f[5]<8&&streets[f[4]]&&f[2]>0&&f[3]>=0&&f[59]===1,'Wrong table, frame or seat')
 const n=f[4]?f[4]+2:0,cards=f.slice(10,12+n),players=f.slice(24,56)
 const h=f[5]*4,bet=players[h+1],stack=players[h],to=f[7],raise=f[6]
 let bank=0,pot=0,count=0
 for(let i=0;i<32;i+=4){
  const [s,b,p,out]=players.slice(i,i+4)
  check(s>=0&&b>=0&&b<=to&&b<=p&&(out===0||out===1),'Bad seat')
  bank+=s+p;pot+=p;count+=1-out
 }
 check(stack>0&&!players[h+3]&&pot===f[8]&&count>=2&&bank===t.nextStacks.reduce((a,b)=>a+b,0)&&
  (raise===0||raise>to&&bet+stack>to)&&new Set(cards).size===cards.length&&cards.every(c=>c>=0&&c<52)&&
  f.slice(12+n,17).every(c=>c===52),'Uncertain hand or stack')
 return {raise,l:{canCheck:to===bet,callAmount:Math.min(stack,to-bet),canRaise:raise>0,minRaiseTo:raise,maxRaiseTo:stack+bet},
  cards,players,wire:[f[5],n,to,raise,...cards,...players]}
}
function showFrame(t,f){
 const a=screenState(t,f)
 t.hand=f[2];t.completed=t.hand-1;t.revision=f[3];t.actor=f[5];t.dealer=f[9];t.board=a.cards.slice(2)
 t.street=streets[f[4]];t.currentBet=f[7];t.status='playing'
 t.players.forEach((p,i)=>{
  p.cards=i===f[5]?a.cards.slice(0,2):[]
  const [stack,bet,total,out]=a.players.slice(4*i,4*i+4)
  Object.assign(p,{stack,bet,total,folded:!!out})
 })
}
function validateDecision(d,id,s){
 check(d&&d.id===id&&d.build===BUILD&&(d.exact?(d.samples>0&&d.samples<=990):[16384,32768].includes(d.samples))&&Number.isFinite(d.continueEV)&&
  Number.isFinite(d.ms)&&d.ms>=0&&Number.isFinite(d.se)&&d.se>=0,'Solver identity or result mismatch')
 const l=s.l
 check(d.type==='raise'?l.canRaise&&Number.isInteger(d.amount)&&d.amount>0&&d.amount<=l.maxRaiseTo&&
  (d.amount>=l.minRaiseTo||d.amount===l.maxRaiseTo):d.amount===0&&(l.canCheck?d.type==='check':['fold','call'].includes(d.type)),'Illegal decision')
}
function targetAck(t,d,before,paid,actions,seq){
 t.validate()
 const event=t.history.find(x=>x.sequence===seq+1)
 const suffix=d.type==='raise'?' to '+(d.amount/100).toFixed(2)+' BB':d.type==='call'?' '+(paid/100).toFixed(2)+' BB':''
 check(event&&event.hand===before.hand&&event.revision===before.revision+1&&event.street===before.street&&
  event.message===t.players[before.actor].name+' '+d.type+suffix&&t.id===before.table&&t.hand===before.hand&&
  t.actions===actions+1&&t.revision>before.revision&&
  (t.status==='complete'?t.awards.reduce((a,b)=>a+b,0):t.pot())===before.pot+paid,'Target action confirmation failed')
 check(t.audit&&t.audit.ok,'Independent ledger rejected transition')
 return event
}
class Live {
 constructor(c,api,render=()=>{},now=()=>performance.now(),local=false,options=defaults){
  this.c=c;this.api=api;this.render=render;this.now=now;this.local=local;this.options=options.slice()
  this.session=crypto.randomUUID();this.version=0;this.id=0;this.cursor=0
  this.log=[];this.events=[];this.busy=new Map();this.state='Ready';this.control=Promise.resolve()
  this.stats={requested:0,sent:0,confirmed:0,blocked:0,failed:0,unknown:0}
  const pause=c.pause.bind(c),stop=c.stop.bind(c)
  this.freeze=pause
  for(const t of c.tables){
   const resume=t.resume.bind(t),hold=t.pause.bind(t)
   t.resume=()=>{if(t.error||t.tournamentComplete)return;resume();t.due=this.now()}
   t.pause=()=>{
    hold()
    const a=this.busy.get(t)
    if(a&&!a.signal.aborted&&c.running&&!t.error&&a.requestId){
     const v=this.version
     t.cancelling=this.api(this.message('cancel',{table:t.id,id:a.requestId})).catch(e=>{
      if(v===this.version){t.error='Cancellation unresolved • '+e.message;hold()}
     }).finally(()=>{t.cancelling=null;t.due=this.now()})
    }
    a?.abort()
   }
  }
  c.tick=()=>this.tick()
  c.pause=()=>{if(['Running','Starting'].includes(this.state))this.halt('pause');else pause()}
  c.stop=()=>{stop();this.halt('emergency')}
 }
 message(op,more={}){return {session:this.session,version:this.version,op,...more}}
 enqueue(op){
  const msg=this.message(op,{mode:this.local?'local':'integrated',count:this.c.tables.length,stacks:this.c.tables[0].nextStacks||Array(8).fill(2500),options:this.options})
  this.control=this.control.catch(()=>{}).then(()=>this.api(msg))
  return this.control
 }
 async start(){
  check(['Ready','Paused'].includes(this.state)&&!this.c.stopped,'Reset required')
  const op=this.state==='Ready'?'start':'resume',v=++this.version
  this.state='Starting';this.render()
  try{
   const res=await this.enqueue(op)
   if(v!==this.version)return
   check(res.running&&res.version===v&&res.screen===this.local,'Host refused Start')
   this.host=res;this.state='Running';this.c.start(0)
   for(const t of this.c.tables)t.due=this.now()
   this.render()
  }catch(e){if(v===this.version)this.disconnect(e)}
 }
 halt(op){
  this.version++;this.freeze()
  for(const a of this.busy.values())a.abort()
  this.state=op==='pause'?'Paused':op==='emergency'?'Emergency stop':'Stopped'
  this.enqueue(op).catch(e=>{if(op==='pause'&&this.state==='Paused')this.disconnect(e)})
  this.render()
 }
 stop(){if(!['Stopped','Emergency stop','Tournament complete'].includes(this.state))this.halt('stop')}
 disconnect(e){
  this.stop();this.state='Disconnected • '+e.message+' • Reset and Start required';this.stats.failed++;this.render()
 }
 tick(){
  const c=this.c
  if(!c.running||c.stopped||this.state!=='Running')return
  for(let j=0;j<c.tables.length&&this.busy.size<3;j++){
   const t=c.tables[this.cursor++%c.tables.length]
   if(!t.paused&&!t.error&&!t.cancelling&&!this.busy.has(t)&&this.now()>=t.due)this.step(t)
  }
 }
 async step(t){
  const c=this.c
  if(this.busy.has(t)||t.paused||t.error||!c.running||this.state!=='Running'||!c.tables.includes(t))return
  const abort=new AbortController(),version=this.version,epoch=t.epoch,table=t.id
  this.busy.set(t,abort)
  let id,dispatched=false,uncertain=false,accepted=false
  const stillCurrent=()=>{
   check(!abort.signal.aborted&&version===this.version&&c.running&&!c.stopped&&!t.paused&&
    t.id===table&&t.epoch===epoch&&c.tables[table-1]===t,'Cancelled or wrong table')
   check(this.now()-due<1500,'Expired decision')
  }
  const due=t.due
  try{
   if(!this.local&&(t.status==='ready'||t.status==='complete')){
    if(!t.startHand()){
     t.pause();c.event('winner',table,'Tournament complete')
     if(c.tables.every(x=>x.tournamentComplete)){this.stop();this.state='Tournament complete';this.render()}
     return
    }
    check(t.audit?.ok,'Independent deal audit failed')
    c.record(t,'Deal')
    if(t.status==='complete'){t.due=this.now()+150;return}
   }
   stillCurrent()
   id=++this.id;abort.requestId=id
   let s=this.local?null:capture(t,id,this.options)
   const request=this.local?null:t.request('check',0,due)
   let q={table,id,due:Math.floor(Date.now()-(this.now()-due))}
   this.stats.requested++
   const ask=()=>this.api(this.message('solve',{...q,wire:s?.base}),abort.signal)
   let response
   try{response=await ask()}catch(e){
    // A solve has no authority to send an action. Fence its ID at the host
    // before requesting a fresh observation. Never resubmit an input command.
    if(!e.transport||abort.signal.aborted||this.now()-due>=850)throw e
    stillCurrent()
    const cancel=await this.api(this.message('cancel',{table,id}))
    check(cancel.running&&cancel.version===version,'Cancellation not acknowledged')
    stillCurrent()
    if(!this.local)check(capture(t,id,this.options).key===s.key,'Changed state after transport loss')
    this.events.push({table,id,reason:'Lost solve transport • ticket cancelled before fresh observation',dispatched:false,transport:true})
    if(this.events.length>1000)this.events.shift()
    this.stats.blocked++;this.stats.requested++
    id=++this.id;abort.requestId=id;q={...q,id}
    if(!this.local)s=capture(t,id,this.options)
    response=await ask()
   }
   stillCurrent()
   const {decision:d,frame:f,wire}=response
   if(this.local){
    s=screenState(t,f)
    check([id,...s.wire,...this.options].join(' ')===wire&&f[3]===t.revision&&f[17]===(t.lastReceipt||0),'Screen request mismatch')
    showFrame(t,f)
   }else{
    const fresh=capture(t,id,this.options)
    check(fresh.key===s.key&&fresh.wire===wire&&s.wire===wire,'Stale decision')
   }
   validateDecision(d,id,s)
   const paid=d.type==='call'?s.l.callAmount:d.type==='raise'?d.amount-t.players[t.actor].bet:0
   const before={table,id,allIn:paid===t.players[t.actor].stack,reraise:d.type==='raise'&&t.currentBet>(t.street==='preflop'?100:0),hand:t.hand,actor:t.actor,street:t.street,revision:t.revision,pot:t.pot(),request:wire}
   const key=[table,t.hand,t.revision,t.actor].join()
   check(t.lastSent!==key,'Duplicate action')
   stillCurrent()
   let receipt
   if(this.local){
    uncertain=true
    // Once submitted, keep reading the receipt even when Pause cancels future work.
    const ack=await this.api(this.message('commit',q))
    uncertain=false
    if(ack.sent){t.lastSent=key;this.stats.sent++;dispatched=true}
    receipt=ack.receipt
    check(ack.sent&&ack.confirmed&&receipt&&receipt[17]===id&&receipt[18]===['','check','call','fold','raise'].indexOf(d.type)&&
     receipt[19]===d.amount&&receipt[20]===t.hand&&receipt[21]===t.revision&&receipt[22]===f[4]&&receipt[3]===t.revision+1,'Missing or incorrect screen receipt')
    check(receipt[23]===before.actor&&receipt[56]===paid&&receipt[58]===+before.allIn&&receipt[57]>f[57]&&
     (receipt[2]===f[2]?receipt[8]===before.pot+paid&&receipt[4]>=f[4]:receipt[2]===f[2]+1&&receipt[4]===0),'Screen transition mismatch')
    showFrame(t,receipt);t.lastReceipt=id;t.actions++;t.note('Confirmed '+d.type+' #'+id)
   }else{
    const seq=t.noteSequence,actions=t.actions
    t.lastSent=key;this.stats.sent++;dispatched=true
    t.execute({...request,type:d.type,amount:d.amount},this.now())
    receipt=targetAck(t,d,before,paid,actions,seq)
   }
   accepted=true;this.stats.confirmed++;c.totalActions++
   const latency=this.now()-due
   const entry={...before,...d,paid,latency,receipt,frame:f,stacksAfter:t.players.map(p=>p.stack),
    mode:this.local?'screen':t.persistentStacks?'tournament':'independent',after:t.revision,potAfter:t.pot(),completed:t.completed,awards:t.awards,applied:true}
   this.log.push(entry);if(this.log.length>10000)this.log.shift()
   const label='5.39 • '+d.type+(d.amount?' to '+d.amount/100+' BB':d.type==='call'?' '+paid/100+' BB':'')+' • '+latency.toFixed(0)+' ms'
   c.event('native',table,label);c.record(t,label);t.due=this.now()+150
   this.render()
  }catch(e){
   const cancelled=abort.signal.aborted||version!==this.version
   if(uncertain&&e.refused)uncertain=false
   if(uncertain)this.stats.unknown++
   if(!dispatched&&!uncertain)this.stats.blocked++
   if(!cancelled||dispatched||uncertain){
    this.stats.failed++;t.error=e.message;t.pause()
    c.event('error',table,'Paused • '+e.message+' • Reset required')
   }
   this.events.push({table,id,reason:e.message,cancelled,dispatched,uncertain,accepted})
   if(this.events.length>1000)this.events.shift()
   this.render()
  }finally{this.busy.delete(t);if(c.running&&c.tables.length>3)queueMicrotask(()=>this.tick())}
 }
}
if(typeof module==='object'&&module.exports){module.exports={Live,capture,screenState};return}
const $=id=>document.getElementById(id),w=root.workbench,host=root.WorkbenchDesktop.fromPage(root)
let live,pinging=false,closing=Promise.resolve()
async function api(message,signal){
 check(host,'Use START-DESKTOP.cmd')
 let res,body
 try{res=await fetch('/api/simulator/live538',{method:'POST',headers:{'X-EightMax-Session':host.secret,'X-EightMax-Live':'69','Content-Type':'text/plain'},
  body:JSON.stringify(message),keepalive:['stop','emergency'].includes(message.op),
  signal:signal?AbortSignal.any([signal,AbortSignal.timeout(2300)]):AbortSignal.timeout(5000)})
 body=await res.json()
 }catch(e){
  if(!signal?.aborted&&e instanceof TypeError)throw Object.assign(Error('Connection lost during '+message.op),{transport:true})
  throw e
 }
 if(!res.ok)throw Object.assign(Error([body.code,body.error].join(' • ')),{refused:res.status===409})
 return body
}
function render(){
 const d=live?.log.at(-1),active=live&&w.coordinator===live.c,local=$('mode538').value==='local',s=live?.stats
 const faults=active?live.c.tables.filter(t=>t.error).map(t=>'T'+t.id+' paused • '+t.error):[]
 const connected=active&&['Running','Paused'].includes(live.state)
 $('process68').textContent=[
  (host?'DesktopHost • '+(connected?'connected':'awaiting session'):'DesktopHost disconnected • run START-DESKTOP.cmd')+
  '   |   Native 5.39 • '+(connected?'hash verified • '+live.busy.size+'/3 slots in use':'checked on Start'),
  local?'Local test • '+(connected?'PID '+live.host.pid+' • capture and broker connected':'opens on Start')+' • all eight seats':
   'Integrated simulator • all funded seats • target history and independent ledger',
  'External clients blocked • no approved profile. Study and replay are read-only.',
  ...(s?['Requested '+s.requested+'   |   Sent '+s.sent+'   |   Confirmed '+s.confirmed+'   |   Blocked '+s.blocked+'   |   Failures '+s.failed+'   |   Unknown delivery '+s.unknown]:[]),
  ...faults].join('\n')
 $('liveStatus').textContent=(live?.state||'Ready')+(d?' • Last confirmed T'+d.table+' H'+d.hand+' '+d.street+' • '+d.type+
  (d.amount?' to '+d.amount/100+' BB':d.paid?' '+d.paid/100+' BB':'')+
  ' • native '+d.ms.toFixed(1)+' ms • total '+d.latency.toFixed(0)+' ms • '+(d.exact?'exact HU river':d.samples+' samples')+' • continue EV '+(d.continueEV/(d.utility==='ICM'?1:100)).toFixed(3)+' ± '+(d.se/(d.utility==='ICM'?1:100)).toFixed(3)+(d.utility==='ICM'?' prize units':' BB'):'')
 w.render()
 $('mode538').disabled=$('liveEnable').disabled=!!active
 for(const id of ['depth538','range69','payout69','response69'])$(id).disabled=!!active
 $('liveStop').disabled=!active||!['Starting','Running','Paused'].includes(live.state)
 $('history538').disabled=!active
 if(active&&live.state.startsWith('Disconnected'))$('start').disabled=true
 if(active&&live.state==='Paused')$('start').textContent='Resume'
 if(active&&live.state==='Running')$('start').textContent='Running 5.39'
}
function detach(){
 if(live&&live.c!==w.coordinator){
  const old=live;live=null;old.stop();closing=old.control.catch(()=>{});render()
 }
}
const oldStart=$('start').onclick
$('mode538').onchange=render
$('start').onclick=async()=>{
 detach()
 if(!$('liveEnable').checked)return oldStart()
 try{
  check(host,'Launch START-DESKTOP.cmd for native execution')
  check($('replay-panel').hidden,'Close read-only replay first')
  const c=w.coordinator
  check(!c.stopped&&!c.running&&!root.workbenchBenchmarkBusy&&!root.workbenchImageValidationBusy,'Reset or stop other work first')
  if(!live){
   check(!c.tables.some(t=>t.hand),'Reset to start a native session')
   const local=$('mode538').value==='local',tournament=$('mode538').value==='tournament'
   const stacks=$('depth538').value.split(',').map(x=>/^\d+(?:\.\d{1,2})?$/.test(x.trim())?Math.round(Number(x)*100):NaN)
   check([1,8].includes(stacks.length)&&stacks.every(x=>Number.isSafeInteger(x)&&x>=210&&x<=1000000),'Enter one or eight stack sizes from 2.1 to 10000 BB')
   const groups=$('range69').value.trim().split('/').map(g=>g.split(',').map(x=>/^\d+$/.test(x.trim())?Number(x):NaN))
   check([1,8].includes(groups.length)&&groups.every(g=>g.length===4&&g.some(x=>x>0)&&g.every(x=>Number.isInteger(x)&&x>=0&&x<=10000)),'Use 4 integer weights per seat, 1 or 8 groups separated by /')
   const payout=$('payout69').value.trim()
   const prizes=payout?payout.split(',').map(x=>/^\d+$/.test(x.trim())?Number(x):NaN):[]
   check(prizes.length<=8&&prizes.every((x,i)=>Number.isInteger(x)&&x>=0&&x<=10000&&(!i||x<=prizes[i-1])),'Enter up to 8 non-increasing prize units from 0 to 10000')
   const opts=[+$('response69').checked,...prizes,...Array(8-prizes.length).fill(0),...(groups.length===1?Array(8).fill(groups[0]):groups).flat()]
   c.tables=c.tables.map(t=>new root.WorkbenchSimTournament.TournamentTable(t.id,t.rng.state,8,{persistentStacks:tournament}))
   for(const t of c.tables){
    t.setNextStacks(stacks.length===1?Array(8).fill(stacks[0]):stacks)
    if(tournament)root.WorkbenchSimAudit.attach(t)
    else if(!local){
     const start=t.startHand.bind(t),execute=t.execute.bind(t)
     t.startHand=()=>{
      const dealer=t.dealer,before=t.nextStacks.slice(),ok=start()
      t.audit=new root.WorkbenchSimAudit.TableAudit({seats:8,blinds:t.blinds,anteType:t.anteType})
      t.audit.afterStart(t,ok,before,dealer);return ok
     }
     t.execute=(r,now)=>{const seat=t.actor;execute(r,now);t.audit.afterAction(t,{seat,type:r.type,amount:r.amount})}
    }
   }
   live=new Live(c,api,render,undefined,local,opts);live.control=closing;root.live538=live
  }
  await live.start()
 }catch(e){$('liveStatus').textContent=e.message}
}
$('liveStop').onclick=()=>live?.stop()
$('history538').onclick=()=>{
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify({path:live.local?'screen':'integrated',stats:live.stats,log:live.log,events:live.events})],{type:'application/json'}))
 a.download='EightMax-session-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
$('native68').onclick=()=>{
 if(!live&&!w.coordinator.running)$('liveEnable').checked=true
 $('liveEnable').scrollIntoView({block:'center'})
}
for(const [id,action] of Object.entries({'simc-pause':()=>live.c.pause(),'simc-stop':()=>live.stop(),
 'simc-resume':()=>{if(live.state==='Paused')$('start').click()},'simc-cancel':()=>live.c.pause(),
 'simc-start':()=>$('native68').click()})){
 $(id)?.addEventListener('click',e=>{
  if(live&&['Starting','Running','Paused'].includes(live.state)){
   e.stopImmediatePropagation();action()
  }
 },true)
}
$('replay-nav').addEventListener('click',()=>live?.c.pause(),true)
$('simc-estop')?.addEventListener('click',()=>live?.c.stop(),true)
addEventListener('pagehide',()=>live?.stop())
setInterval(detach,50)
setInterval(async()=>{
 const current=live
 if(!current||pinging||!['Running','Paused'].includes(current.state))return
 const v=current.version
 pinging=true
 try{
  await current.control
  if(current.version===v)await api(current.message('ping'))
 }catch(e){if(current===live&&current.version===v)current.disconnect(e)}
 finally{pinging=false}
},1000)
render()
})(globalThis)
