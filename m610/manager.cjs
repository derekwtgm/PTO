const {verify,fixture,solve}=require('./engine.cjs'),{OpenTable}=require('./open.cjs')
const {randomUUID}=require('node:crypto'),http=require('node:http'),fs=require('node:fs')
const check=require('node:assert/strict')
verify()
let signal,ws,pending,seq=0,status='Ready',last=Date.now(),log=[],active=false,paused=false,held=new Set(),counts={}
function stop(reason){
 active=false;paused=false;signal?.abort();ws?.close();ws=null
 status=reason+(pending?' • Unconfirmed send, inspect before restarting':'')
 if(pending)counts.unknown++
 pending=null
}
function begin(q){
 check(!active&&['local','open'].includes(q.mode))
 check(Number.isInteger(q.n)&&q.n>=1&&q.n<=10&&Number.isFinite(q.bb)&&q.bb>=2.1&&q.bb<=10000)
 if(q.mode==='open')check(q.n===1&&typeof q.key==='string'&&q.key.length>0&&q.key.length<512)
 const game=q.mode==='local'?fixture(q.n,q.bb):null
 signal=new AbortController();const sig=signal.signal
 active=true;held.clear();counts={requested:0,sent:0,confirmed:0,blocked:0,unknown:0,hands:0}
 const session=randomUUID()
 const fail=()=>{if(!sig.aborted)stop('Stopped • connection, state or solver error')}
 async function decide(t,i){
 const id=++seq,start=Date.now();counts.requested++
 const d=await solve(id,t.state,sig)
 if(sig.aborted)return
 if(paused||held.has(i)||Date.now()-start>=1500){counts.blocked++;if(!game)fail();return}
 const entry={session,mode:q.mode,table:i+1,hand:t.hand,seat:t.seat,street:t.street,pot:t.pot,action:d.type,amount:d.amount,ms:Date.now()-start}
 if(game){
 entry.revision=t.state.revision;entry.complete=t.commit(id,d,start+1500);if(entry.complete)counts.hands++
 counts.sent++;confirm(entry,start)
 }else{
 const key=randomUUID(),cmd=t.command(key,d)
 ws.send(JSON.stringify(cmd));counts.sent++;pending={key,entry,start}
 setTimeout(()=>{if(pending?.key===key)fail()},4000)
 }
 }
 function confirm(entry,start){
 counts.confirmed++;log.push({...entry,totalMs:Date.now()-start});if(log.length>50000)log.shift()
 }
 if(game){
 status='Local • Solver 5.39'
 let i=0
 async function tick(){
 if(sig.aborted)return
 const table=i++%q.n
 if(!paused&&!held.has(table))await decide(game.next(table),table)
 if(!sig.aborted)setTimeout(()=>tick().catch(fail),Math.ceil(150/q.n))
 }
 tick().catch(fail);return
 }
 const table=new OpenTable()
 status='Connecting • unverified'
 ws=new WebSocket('wss://openpoker.ai/ws?token='+encodeURIComponent(q.key))
 ws.onerror=ws.onclose=fail
 let busy=false
 ws.onmessage=e=>{
 if(sig.aborted)return
 try{
 const m=JSON.parse(e.data)
 if(['error','action_rejected','resync_response'].includes(m.type))return fail()
 if(m.type==='connected'){
 status='Authenticated'
 if(q.test)return stop('Authentication succeeded • no game joined')
 ws.send(JSON.stringify({type:'join_lobby',buy_in:2000}))
 }
 if(m.type==='table_joined')status='Seated • awaiting verified turn'
 table.observe(m)
 if(m.type==='your_turn'){
 check(!busy&&!pending);busy=true
 decide(table.turn(m),0).catch(fail).finally(()=>busy=false)
 }
 if(m.type==='action_ack'&&pending&&m.client_action_id===pending.key){
 check(m.status==='accepted'&&(!m.hand_id||m.hand_id===pending.entry.hand))
 confirm(pending.entry,pending.start);pending=null;status='Server accepted action'
 }
 if(m.type==='hand_result')counts.hands++
 }catch{fail()}
 }
}
const token=randomUUID()
let host
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'")
 if(req.headers.host!==host)return res.writeHead(403).end()
 if(req.url==='/'&&req.method==='GET')return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(fs.readFileSync(__dirname+'/panel.html'))
 if(req.headers.authorization!==token||req.headers.origin!=='http://'+host||req.method!=='POST')return res.writeHead(403).end()
 try{
 let b='';for await(const s of req){b+=s;check(b.length<8192)}
 const q=JSON.parse(b);last=Date.now()
 if(q.op==='start')begin(q)
 if(q.op==='stop'||q.op==='emergency')stop(q.op)
 if(q.op==='pause'&&active){if(ws)stop('Disconnected • fresh Start required');else paused=!paused}
 if(q.op==='hold'&&active&&!ws){if(held.has(q.i))held.delete(q.i);else held.add(q.i)}
 res.end(JSON.stringify(q.op==='export'?{actions:log,localByTableAndSeat:require("./stats.cjs")(log)}:{active,status,paused,counts,held:[...held],recent:log.slice(-8)}))
 }catch{res.writeHead(400).end()}
})
setInterval(()=>{if(active&&Date.now()-last>7000)stop('Dashboard disconnected')},500)
server.listen(0,'127.0.0.1',()=>{
 host='127.0.0.1:'+server.address().port
 if(process.send)return process.send('http://'+host+'/#'+token)
 require('node:child_process').spawn('cmd.exe',['/c','start','','http://'+host+'/#'+token],{stdio:'ignore'}).on('error',()=>console.error('Browser unavailable'))
})
