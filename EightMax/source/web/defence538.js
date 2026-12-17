// Last to act, exactly one jam, no previous voluntary contributions.
// d is the matched wager after antes. No rake, bounties, ICM or side pots.
function defence(d,sb,range){
 if(!Number.isFinite(d)||d<5||d>100||typeof sb!=='boolean')throw Error('Use 5 to 100 BB')
 const {N,W,T}=EM.initPushFoldTables()
 const weights=new Float64Array(169)
 if(range.trim()==='*')weights.fill(1)
 else for(const tok of range.trim().split(/[ ,]+/)){
  const [name,f,...extra]=tok.split(':'),i=EM.CLASS_NAMES.indexOf(name)
  if(i<0||extra.length||f!==undefined&&!/^(0(\.\d+)?|1(\.0+)?)$/.test(f))throw Error('Enter classes such as AA KK AKs:0.5')
  weights[i]=f===undefined?1:Number(f)
 }
 const pot=2*d+0.8+(sb?0:0.5),cost=d-1
 return EM.CLASS_NAMES.map((name,h)=>{
  let den=0,num=0
  for(let c=0;c<169;c++){
   const k=h*169+c,w=weights[c]*N[k]
   den+=w;num+=w*(W[k]+T[k]/2)
  }
  if(!den)throw Error('Empty opponent range')
  const equity=num/den,ev=equity*pot-cost
  return {name,equity,ev,action:Math.abs(ev)<=2*pot/65535?'Close':ev>0?'Call':'Fold'}
 })
}
