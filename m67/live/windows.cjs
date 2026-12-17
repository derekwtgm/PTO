const {chromium}=require('playwright-core'),fs=require('fs'),assert=require('node:assert/strict')
const cp=require('child_process'),path=require('path')
const ready=path.resolve('../../ready.json')
async function test(){
 const proc=cp.spawn('desktop/bin/EightMaxWorkbench.exe',['--headless','--root',process.cwd(),'--ready',ready])
 let browser
 try{
  for(let i=0;i<200&&!fs.existsSync(ready);i++)await new Promise(r=>setTimeout(r,100))
  const session=JSON.parse(fs.readFileSync(ready,'utf8').replace(/^\uFEFF/,''))
  browser=await chromium.launch({channel:'msedge',headless:true})
  const page=await browser.newPage({viewport:{width:3072,height:1728},deviceScaleFactor:1.25})
  page.on('pageerror',e=>console.log(e.message))
  page.on('dialog',d=>d.accept())
  page.on('response',r=>{if(r.status()>=400)console.log(r.status(),new URL(r.url()).pathname)})
  await page.goto(session.origin+'/#desktop-token='+session.token)
  for(const n of [1,2,5,10]){
   if(n>1)await page.selectOption('#table-count',String(n))
   await page.waitForFunction(n=>window.workbench.coordinator.tables.length===n&&!window.workbench.coordinator.stopped,n)
   await page.waitForTimeout(250)
   await page.fill('#depth538','15,20,30,40,50,60,70,80')
   await page.click('#start')
   async function until(condition){
    await page.waitForFunction(condition,null,{timeout:90000})
    assert.equal(await page.evaluate(()=>live538.state),'Running')
   }
   await until(()=>live538.log.length>=3||live538.state!=='Running')
   await page.click('#pause')
   const count=()=>page.evaluate(()=>live538.log.length)
   const paused=await count();await page.waitForTimeout(600);assert.equal(await count(),paused)
   await page.click('#start')
   await until(()=>live538.c.tables.every(t=>t.completed>=2)||live538.state!=='Running')
   await page.click('#stop')
   const stopped=await count();await page.waitForTimeout(600);assert.equal(await count(),stopped)
   const data=await page.evaluate(()=>({log:live538.log,state:live538.state,hands:live538.c.tables.map(t=>t.completed),total:live538.c.totalActions}))
   assert.equal(data.state,'Emergency stop');assert.equal(data.total,data.log.length)
   assert.equal(new Set(data.log.map(x=>[x.table,x.hand,x.revision].join())).size,data.total)
   assert(data.log.every(x=>x.applied&&x.after>x.revision&&x.build==='6c98cd727a915fec'))
   const times=data.log.map(x=>x.latency).sort((a,b)=>a-b)
   const summary={n,hands:data.hands,applied:data.total,paused,stopped,streets:[...new Set(data.log.map(x=>x.street))],median:times[Math.floor(times.length/2)],p95:times[Math.floor(times.length*.95)],max:times.at(-1)}
   console.log(JSON.stringify(summary))
   fs.writeFileSync('../../proof/windows-'+n+'.json',JSON.stringify({summary,...data}))
   await page.screenshot({path:'../../proof/table-'+n+'.png'})
  }
 }catch(e){if(browser){const p=browser.contexts()[0]?.pages()[0];if(p){console.error(await p.locator('#liveStatus').textContent({timeout:2000}));await p.screenshot({path:'../../proof/error.png'})}}throw e}
 finally{proc.kill();if(browser)await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
