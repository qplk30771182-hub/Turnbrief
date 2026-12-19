import test from 'node:test'
import assert from 'node:assert/strict'
import {decideQuota,supervisor,followUp} from '../src/guard.js'
import {connect} from '../src/rpc.js'
import {demo} from '../guard.js'

const id='11111111-2222-3333-4444-555555555555'
const failure={id:'first',status:'failed',error:{codexErrorInfo:'usageLimitExceeded'}}
const ready={accountId:'one',ordinaryUsageAllowed:true,rateLimits:{limitId:'codex',primary:{usedPercent:10}}}
const blocked={accountId:'one',ordinaryUsageAllowed:false,rateLimits:{primary:{usedPercent:100,resetsAt:300}}}
const waiting={id:'first',status:'inProgress'}
const complete={id:'first',status:'completed'}
function setup({statuses=[failure],quotas=[blocked,blocked,ready],after='completed',max=86400000,
  provider='openai',root='project',sandbox='readOnly',approval='on-request',active=false}={}) {
  let now=0,reads=0,n=0
  const attempts=[],events=[]
  const thread=()=>({id,cwd:root,modelProvider:provider,status:{type:active?'active':'idle'},
    turns:[statuses[Math.min(reads++,statuses.length-1)]]})
  const rpc={async call(method,p){
    if (method==='account/read') return {account:{type:'chatgpt',email:'fake@example.invalid'}}
    if (method==='account/rateLimits/read') return quotas[Math.min(n++,quotas.length-1)]
    if (method==='thread/read') return {thread:thread()}
    if (method==='thread/resume'||method==='thread/start') return {
      modelProvider:provider,approvalPolicy:approval,sandbox:{type:sandbox,networkAccess:false},thread:thread()}
    if (method==='turn/start') {
      attempts.push({...p,at:now})
      return {turn:{id:'first',status:'inProgress'}}
    }
    throw Error(method)
  },async completion(){return attempts.length===1 && attempts[0].input[0].text!==followUp?
    failure:{...failure,status:after}}}
  const run=supervisor({rpc,now:()=>now,sleep:async x=>{now+=x},deadline:max,log:(...args)=>events.push(args),
    checkProject:x=>x==='project'})
  return {run,attempts,events,watch:()=>run({id,watch:true})}
}

test('demo skips the real clock and sends one synthetic continuation',async()=>{
  assert.equal(await demo(()=>{}),1)
})
test('both blocked windows must reset and spending controls stop',()=>{
  const q={...blocked,rateLimits:{...blocked.rateLimits,secondary:{usedPercent:100,resetsAt:9000}}}
  assert.equal(decideQuota(q,0).checkAt,9030000)
  assert.throws(()=>decideQuota({...ready,rateLimits:{spendControlReached:true}}),/spend-control/)
  assert.throws(()=>decideQuota({...ready,rateLimits:blocked.rateLimits}),/unknown-quota/)
  assert.throws(()=>decideQuota({...ready,ordinaryUsageAllowed:null}),/unknown-quota/)
})
test('a managed task is continued in the original thread after explicit recovery',async()=>{
  const a=setup({quotas:[ready,blocked,ready]})
  assert.equal(await a.run({task:'demo',cwd:'project'}),'completed')
  assert.deepEqual(a.attempts.map(x=>x.input[0].text),['demo',followUp])
  assert.deepEqual(a.attempts.map(x=>x.threadId),[id,id])
  assert.ok(a.attempts[1].at>=330000)
})
test('watch a running turn until quota failure, no retry loop on repeated failure',async()=>{
  const a=setup({statuses:[waiting,failure],after:'failed'})
  assert.equal(await a.watch(),'failed')
  assert.equal(a.attempts.length,1)
})
test('completion, manual stop, network and context errors do not trigger',async()=>{
  for (const turn of [complete,{...failure,status:'interrupted'},
    {...failure,error:{codexErrorInfo:'contextWindowExceeded'}},
    {...failure,error:{message:'usageLimitExceeded',codexErrorInfo:'other'}}]) {
    const a=setup({statuses:[turn]})
    await a.watch()
    assert.equal(a.attempts.length,0)
  }
})
test('an elapsed reset timer is insufficient without account confirmation',async()=>{
  const a=setup({quotas:[blocked],max:400000})
  await assert.rejects(a.watch(),/deadline/)
  assert.equal(a.attempts.length,0)
})
test('active, newer or already recovered threads cannot be replayed',async()=>{
  for (const opts of [{active:true,max:30000},{statuses:[failure,{...failure,id:'new'}]},
    {statuses:[failure,failure,complete]},{quotas:[ready]},{quotas:[blocked,blocked,ready,blocked]}]) {
    const a=setup(opts)
    await assert.rejects(a.watch())
    assert.equal(a.attempts.length,0)
  }
})
test('detect account change, provider mismatch, permissions and wrong projects',async()=>{
  for (const opts of [{quotas:[blocked,blocked,{...ready,accountId:'two'}]},
    {root:'elsewhere'},{provider:'third-party'},{sandbox:'dangerFullAccess'},{approval:'never'}]) {
    const a=setup(opts)
    await assert.rejects(a.watch())
    assert.equal(a.attempts.length,0)
  }
})
test('stdio accepts early completion events and refuses requests for approval',async()=>{
  const fake=String.raw`
    const rl=require('node:readline').createInterface({input:process.stdin})
    const send=o=>console.log(JSON.stringify(o))
    rl.on('line',line=>{
      const m=JSON.parse(line)
      if (m.method==='initialize') send({id:m.id,result:{}})
      if (m.method==='turn/start') {
        send({method:'turn/completed',params:{threadId:'test',turn:{id:'1',status:'completed'}}})
        send({id:m.id,result:{turn:{id:'1'}}})
      }
      if (m.method==='check') send({id:99,method:'item/commandExecution/requestApproval',params:{}})
    })
  `
  const rpc=connect({command:process.execPath,args:['-e',fake]})
  try {
    await rpc.init()
    await rpc.call('turn/start',{})
    assert.equal((await rpc.completion('test','1',2000)).status,'completed')
    await assert.rejects(rpc.call('check',{}),/manual-action/)
  } finally {rpc.stop()}
})
