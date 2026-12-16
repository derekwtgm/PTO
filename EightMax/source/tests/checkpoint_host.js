'use strict';
const fs=require('node:fs'),os=require('node:os'),net=require('node:net'),path=require('node:path');
const {spawn}=require('node:child_process'),build=require('./native_build');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function withHost(home,extra,fn){
  const port=await new Promise(resolve=>{const server=net.createServer();server.listen(0,'127.0.0.1',()=>{const port=server.address().port;server.close(()=>resolve(port));});});
  const exe=process.env.EM_TEST_HOST||build.host().exe;
  // 4.6: EM_TEST_HOST_STDERR=<file> appends the host's standard error (sanitizer reports) to a file
  const errFd=process.env.EM_TEST_HOST_STDERR?fs.openSync(process.env.EM_TEST_HOST_STDERR,'a'):'ignore';
  const proc=spawn(exe,['--no-browser','--port='+port],{env:{...process.env,HOME:home,USERPROFILE:home,EIGHTMAX_GPU:'off',EIGHTMAX_THREADS:'2',...extra},stdio:['ignore','ignore',errFd]});
  if(typeof errFd==='number')fs.closeSync(errFd);
  const url='http://127.0.0.1:'+port;
  // 5.37: every response body is read to its end here, before the caller sees the response (returned as a new Response
  // over the bytes), so no body is ever left unconsumed: an unread body leaves undici's parser paused by back-pressure,
  // and the host's FIN (Connection: close, then shutdown/closesocket) then reached Parser.finish while paused on Windows
  // (assert(!this.paused), uncaught, Windows CI v52; WINDOWS-REGRESSION-FIXES-5.37.md #5)
  const api=async(route,body)=>{
    const r=await fetch(url+'/api/'+route,body===undefined?{}:{method:'POST',headers:{'X-EightMax':'1'},body:typeof body==='string'?body:JSON.stringify(body)});
    const bytes=await r.arrayBuffer();
    return new Response([101,204,205,304].includes(r.status)?null:bytes,{status:r.status,statusText:r.statusText,headers:r.headers});
  };
  try{
    for(let i=0;;i++){try{if((await api('info')).ok)break;}catch{}if(i===150)throw Error('host startup failed');await pause(30);}
    await fn(api,url);
  }finally{if(proc.exitCode===null && proc.signalCode===null){const done=new Promise(r=>proc.once('exit',r));proc.kill();await done;}}
}
// 5.37: the folder the desktop host saves in, by the host's own rule (server.c init_save_dir): on Windows
// %USERPROFILE%\Documents\EightMax, elsewhere $HOME/EightMax; withHost sets HOME and USERPROFILE to the test's home
const saveDir=home=>process.platform==='win32'?path.join(home,'Documents','EightMax'):path.join(home,'EightMax');
const home=t=>{const h=fs.mkdtempSync(path.join(os.tmpdir(),'em34-'));t.after(()=>fs.rmSync(h,{recursive:true,force:true}));return h;};
module.exports={withHost,home,saveDir};
