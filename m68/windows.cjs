const {chromium}=require('playwright-core'),fs=require('fs'),assert=require('node:assert/strict')
const cp=require('child_process'),path=require('path')
const ready=path.resolve('../../ready.json'),proof=path.resolve('../../proof')
const write=(name,value)=>fs.writeFileSync(path.join(proof,name+'.json'),JSON.stringify(value,null,2))
async function run(){
 const proc=cp.spawn('desktop/bin/EightMaxWorkbench.exe',['--headless','--root',process.cwd(),'--ready',ready])
 let browser,page
 try{
  for(let i=0;i<200&&!fs.existsSync(ready);i++)await new Promise(r=>setTimeout(r,100))
  const session=JSON.parse(fs.readFileSync(ready,'utf8').replace(/^\uFEFF/,''))
  browser=await chromium.launch({channel:'msedge',headless:true})
  page=await browser.newPage({viewport:{width:1660,height:1080}})
  page.on('pageerror',e=>console.log('Page error',e.message))
  page.on('dialog',d=>d.accept())
  await page.goto(session.origin+'/#desktop-token='+session.token)
  const data=()=>page.evaluate(()=>({log:live538.log,state:live538.state,events:live538.events,stats:live538.stats,
    hands:live538.c.tables.map(t=>t.completed),errors:live538.c.tables.map(t=>t.error)}))
  const totals=[]
  async function begin(n,mode){
   if(await page.evaluate(()=>!!window.live538)){
    await page.click('#reset')
    await page.waitForFunction(()=>!document.getElementById('mode538').disabled)
   }
   await page.selectOption('#table-count',String(n))
   await page.selectOption('#mode538',mode)
   if(mode!=='local')await page.fill('#depth538','15,20,30,40,50,60,70,80')
   await page.click('#start')
   await page.waitForFunction(()=>window.live538?.c===workbench.coordinator&&live538.state!=='Starting',null,{timeout:9000})
   assert.equal(await page.evaluate(()=>live538.state),'Running')
  }
  async function end(button){
   await page.click(button)
   await page.evaluate(()=>live538.control)
   await page.waitForFunction(()=>live538.busy.size===0)
   const d=await data()
   await page.waitForTimeout(300)
   assert.deepEqual((await data()).stats,d.stats)
   return d
  }
  for(const mode of ['tournament','local','fixed'])for(const n of (mode==='fixed'?[1]:[1,2,5,10])){
   await begin(n,mode)
   await page.waitForFunction(()=>live538.stats.confirmed>=3||live538.stats.failed||live538.state!=='Running',null,{timeout:14000})
   const paused=await end('#pause')
   assert.equal(paused.state,'Paused')
   await page.click('#start')
   await page.waitForFunction(()=>live538.state==='Running'||live538.state.startsWith('Disconnected'))
   await page.waitForFunction(()=>live538.c.tables.every(t=>t.completed>=2)||live538.stats.failed||live538.state!=='Running',null,{timeout:60000})
   if(n===1||n===10)await page.screenshot({path:path.join(proof,mode+'-'+n+'.png')})
   const d=await end('#liveStop')
   const name=mode==='tournament'?'windows-'+n:mode+'-'+n
   const times=d.log.map(x=>x.latency).sort((a,b)=>a-b)
   const summary={mode,n,hands:d.hands,...d.stats,streets:[...new Set(d.log.map(x=>x.street))],
    max:times.at(-1),p95:times[Math.floor(times.length*.95)]}
   console.log(summary,d.errors,d.events.slice(-2))
   write(name,{summary,...d})
   assert.equal(d.state,'Stopped')
   assert.equal(d.stats.failed,0)
   assert.equal(d.stats.unknown,0)
   assert.equal(d.stats.sent,d.stats.confirmed)
   assert.equal(d.stats.sent+d.stats.blocked,d.stats.requested)
   assert.equal(d.log.length,d.stats.sent)
   assert(d.hands.every(h=>h>=2)&&d.log.every(x=>x.applied&&x.after>x.revision&&x.receipt&&x.build==='87c58f3920659021'&&x.latency<1500))
   assert.equal(new Set(d.log.map(x=>[x.table,x.hand,x.revision].join())).size,d.log.length)
   if(mode==='local'){
    for(let table=1;table<=n;table++){
     const rows=d.log.filter(x=>x.table===table)
     assert.equal(new Set(rows.map(x=>x.street)).size,4)
     for(const [i,x] of rows.entries()){
      assert.equal(x.actor,0)
      assert.deepEqual(x.receipt.slice(17,24),[x.id,['','check','call','fold','raise'].indexOf(x.type),x.amount,x.hand,x.revision,x.frame[4],0])
      if(i)assert.deepEqual(x.frame,rows[i-1].receipt)
     }
    }
   }
   totals.push(summary);write('matrix',totals)
  }
  for(const m of ['tournament','local'])assert.equal(new Set(totals.filter(x=>x.mode===m).flatMap(x=>x.streets)).size,4)
  const faults=[]
  for(const scenario of ['changed-hand','worker-refusal','missing-confirmation','emergency-in-flight','target-crash']){
   const local=scenario==='target-crash'||scenario==='missing-confirmation'
   let triggered=false
   const handler=async route=>{
    const q=JSON.parse(route.request().postData())
    if(triggered||q.table!==1||q.op!==(scenario==='missing-confirmation'?'commit':'solve'))return route.continue()
    triggered=true
    if(scenario==='emergency-in-flight'){
     const response=route.fetch().catch(()=>null)
     await page.evaluate(()=>document.getElementById('stop').click())
     await response;await route.abort().catch(()=>{});return
    }
    if(scenario==='target-crash'){
     const pid=await page.evaluate(()=>live538.host.pid)
     process.kill(pid);await route.continue();return
    }
    if(scenario==='worker-refusal'){
     q.wire=q.id+' 0 0'
     return route.continue({postData:JSON.stringify(q)})
    }
    const response=await route.fetch()
    assert(response.ok())
    if(scenario==='changed-hand')await page.evaluate(()=>live538.c.tables[0].hand++)
    if(scenario==='missing-confirmation')return route.fulfill({json:{sent:true,confirmed:false}})
    await route.fulfill({response})
   }
   await page.route('**/api/simulator/live538',handler)
   const emergency=scenario==='emergency-in-flight',crash=scenario==='target-crash'
   if(emergency){
    await begin(1,'tournament').catch(async e=>{if((await data()).state!=='Emergency stop')throw e})
    await page.waitForFunction(()=>live538.state==='Emergency stop'&&!live538.busy.size)
    await page.evaluate(()=>live538.control)
   }else{
    await begin(crash?1:2,local?'local':'tournament')
    await page.waitForFunction(crash=>crash?live538.state.startsWith('Disconnected'):live538.c.tables[0].paused&&live538.log.filter(d=>d.table===2).length>=3,crash,{timeout:9000})
    if(!crash)await end('#liveStop')
   }
   await page.unroute('**/api/simulator/live538',handler)
   const d=await data()
   console.log(scenario,d.stats,d.errors)
   assert(triggered&&!d.log.some(x=>x.table===1))
   if(!emergency&&!crash)assert(d.errors[0]&&d.stats.failed===1&&d.log.length>=3)
   if(emergency||crash)assert.equal(d.stats.sent,0)
   faults.push({scenario,...d});write('faults',faults)
  }
 }catch(e){
  if(page){
   console.error(await page.locator('#process68').textContent({timeout:2000}),await page.locator('#liveStatus').textContent())
   await page.screenshot({path:path.join(proof,'error.png')})
  }
  throw e
 }finally{proc.kill();if(browser)await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
