const {chromium}=require('playwright-core')
;(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true})
 try{
 const child=require('child_process').fork('./m610/manager.cjs')
 try{
 const url=await new Promise(r=>child.once('message',r))
 const p=await b.newPage()
 p.on('pageerror',e=>console.log(e.message))
 await p.goto(url)
 await p.selectOption('#mode','open')
 await p.fill('#key','fake-key')
 await p.fill('#label','club')
 await p.click('#save')
 await p.selectOption('#mode','local')
 await p.selectOption('#profiles','0')
 const ok=await p.evaluate(()=>mode.value==='open'&&!key.value&&!localStorage.profiles.includes('fake-key'))
 if(!ok)throw Error('Profile isolation failed')
 await p.selectOption('#mode','local')
 await p.click('#start')
 await p.waitForFunction(()=>document.querySelector('#historylog').textContent.length>0)
 await p.click('#pause')
 await p.waitForFunction(()=>document.querySelector('#status').textContent==='Paused')
 await p.click('#panic')
 await p.waitForFunction(()=>document.querySelector('#status').textContent==='emergency',null,{timeout:4000})
 console.log('browser smoke passed')
 }finally{child.kill()}
 }finally{await b.close()}
})()
