const fs=require('fs'),assert=require('assert/strict'),{Worker:Thread}=require('worker_threads')
const html=fs.readFileSync('River.html','utf8')
const els={'#core':{textContent:html.split('type="text/plain">')[1].split('</script>')[0]}}
global.document={querySelector:k=>els[k]??={add(){},value:1}}
global.Option=class{}
global.onkeydown=null
global.Worker=class{
 constructor(){
 this.w=new Thread('const {parentPort}=require("worker_threads");global.postMessage=v=>parentPort.postMessage(v);global.onmessage=null;'+els['#core'].textContent+'\nparentPort.on("message",data=>onmessage({data}))',{eval:true})
 this.w.on('message',data=>this.onmessage({data}));this.w.on('error',e=>{console.error(e);this.onerror()})
 }
 postMessage(x){this.w.postMessage(x)}
 terminate(){this.w.terminate()}
}
const sleep=t=>new Promise(r=>setTimeout(r,t))
async function suite({get,apply,deal}){
 for(const n of [1,10]){
  els['#count'].value=n;els['#start'].onclick()
  await sleep(2800);console.log(els['#status'].textContent,els.pre.textContent.slice(0,100))
  els['#pause'].onclick();let v=get().done;await sleep(500);assert.equal(v,get().done);assert(v>0)
  els['#resume'].onclick()
  await sleep(+process.argv[2]*1000)
  onkeydown({key:'Escape'});v=get().done;await sleep(500);assert.equal(v,get().done)
  const {events,rejected,mode}=get();assert.equal(mode,'Stopped')
  fs.writeFileSync('events-'+n+'.json',JSON.stringify(events))
  console.log(n,v,rejected)
  assert.equal(rejected,0)
  assert.equal(new Set(events.map(e=>e.id)).size,events.length)
  assert.equal(new Set(events.filter(e=>e.end).map(e=>e.table)).size,n)
  for(const e of events){
    assert.equal(e.pot+e.stack[0]+e.stack[1],30)
    assert(e.actions[e.path.at(-1)].p>0)
    assert.equal(e.action,{'0':'Check','1':'All-in','00':'Check','01':'All-in','10':'Fold','11':'Call','010':'Fold','011':'Call'}[e.path.join('')])
  }
 }
 process.exit(0)
}
eval(html.split('<script>')[1].split('</script>')[0]+'\nsuite({get:()=>({done,events,rejected,mode}),apply,deal})')
