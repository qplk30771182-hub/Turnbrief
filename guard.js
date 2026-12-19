#!/usr/bin/env node
import {parseArgs} from 'node:util'
import {setTimeout as delay} from 'node:timers/promises'
import {mkdirSync,realpathSync,rmdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {stdin,stdout} from 'node:process'
import {createInterface} from 'node:readline/promises'
import {connect} from './src/rpc.js'
import {supervisor,validId} from './src/guard.js'

const usage = [
  'Turnbrief Guard · run from the project directory with a signed-in Codex CLI',
  'node guard.js --demo                    Offline simulation / 离线演练',
  'node guard.js --new                     Enter a new task / 输入新任务',
  'node guard.js --resume UUID             Start a turn in an idle thread / 在原会话开始一轮',
  'node guard.js --watch UUID              Watch a running or quota-failed turn / 监管指定回合',
  'Optional: --write (project edits), --hours 1..168 (default 24), Ctrl+C to stop.',
  'Read-only by default. Max one automatic retry. Keep this terminal open. This can consume Codex usage.'
].join('\n')
function log(event,detail) {
  const label={
    'created':'会话已建立 / Thread',
    'context':'上下文占用较高，建议交接 / High context %',
    'starting':'正在提交回合 / Starting turn',
    'waiting':'等待账户额度，预计下次核对 / Check again',
    'quota-failure':'确认额度相关失败 / Quota failure',
    'watching':'监管中 / Watching',
    'retry-once':'已复查额度及会话，续跑一次 / One continuation',
    'completed':'回合已结束，请在原会话核对结果 / Turn completed',
    'failed':'回合失败，已停止 / Turn failed',
    'interrupted':'回合中断，已停止 / Interrupted'
  }[event]
  console.log(label??'停止 / Stopped',event==='waiting'?new Date(detail).toLocaleString():detail??'')
}
export async function demo(print=log) {
  let time=Date.now(),allowed=false,calls=0
  const id='11111111-2222-3333-4444-555555555555'
  const failed={id:'a',status:'failed',error:{codexErrorInfo:'usageLimitExceeded'}}
  const rpc={async call(method) {
    if (method==='account/read') return {account:{type:'chatgpt',email:'demo@example.invalid'}}
    if (method==='account/rateLimits/read') return {ordinaryUsageAllowed:allowed,
      rateLimits:{limitId:'codex',primary:{usedPercent:allowed?1:100,resetsAt:Math.floor(time/1000)+300}}}
    if (method==='thread/read' || method==='thread/resume') return {
      thread:{id,cwd:'sample',modelProvider:'openai',turns:[failed],status:{type:'idle'}},
      modelProvider:'openai',sandbox:{type:'readOnly',networkAccess:false},approvalPolicy:'on-request'}
    if (method==='turn/start') {calls++;return {turn:{id:'b',status:'completed'}}}
    throw Error('unexpected')
  }}
  const state=await supervisor({rpc,log:print,now:()=>time,deadline:time+3600000,checkProject:x=>x==='sample',
    sleep:async n=>{time+=n;allowed=true}})({watch:true,id})
  print(state)
  return calls
}

export async function startGuard({id,task,watch=false,hours=24,write=false,cwd=process.cwd()}) {
  const root=realpathSync.native(cwd)
  let locked
  const checkProject=dir=>{
    try { return realpathSync.native(dir)===root } catch { return false }
  }
  function lock(uuid) {
    const path=join(tmpdir(),'turnbrief-'+uuid.toLowerCase()+'.lock')
    try {mkdirSync(path,{mode:0o700})} catch {throw Error('already-locked')}
    locked=path
  }
  const rpc=connect({notice:log})
  const controller=new AbortController()
  const cancel=()=>{controller.abort();rpc.stop('cancelled')}
  process.once('SIGINT',cancel)
  process.once('SIGTERM',cancel)
  try {
    await rpc.init()
    const status=await supervisor({rpc,log,lock,checkProject,write,deadline:Date.now()+hours*3600000,
      sleep:ms=>delay(ms,null,{signal:controller.signal})})({id,task,cwd:root,watch})
    log(status)
    if (status!=='completed') process.exitCode=2
  } finally {
    process.off('SIGINT',cancel)
    process.off('SIGTERM',cancel)
    rpc.stop()
    if (locked) rmdirSync(locked)
  }
}
export function guardError(e) {
  const why=String(e?.message)
  const known=/^(?:invalid-id|unknown-quota|unknown-account|account-changed|chatgpt-required|quota-not-confirmed|quota-changed|spend-control|thread-changed|no-turn|already-running|permissions|deadline|manual-action|already-locked|different-thread-or-project|disconnected|codex-unavailable|cancelled|rpc-[\w/]+)$/
  console.error('暂停，请在 Codex 内复查 / Stopped. Check Codex.',known.test(why)?why:'invalid input or connection')
  process.exitCode=1
}
async function main() {
  const flag={type:'boolean'},value={type:'string'}
  const {values:v}=parseArgs({options:{help:flag,new:flag,resume:value,watch:value,write:flag,hours:value,demo:flag}})
  if (v.help || !Object.keys(v).length) return console.log(usage)
  if (v.demo) {console.log('离线演练 / Simulation only');await demo();return}
  const hours=Number(v.hours??24)
  const id=v.resume??v.watch
  if ([v.new,v.resume,v.watch].filter(Boolean).length!==1 ||
      (id!==undefined && !validId(id)) || !Number.isInteger(hours)||hours<1||hours>168) throw Error('invalid-id')
  console.log('Codex ·',process.cwd(),v.write?'允许写入工作区 / workspace-write':'只读 / read-only',hours+'h')
  let task
  if (!v.watch) {
    const input=createInterface({input:stdin,output:stdout})
    try { task=(await input.question('输入任务 / Task > ')).trim() } finally {input.close()}
    if (!task) throw Error('missing-task')
  }
  await startGuard({id,watch:Boolean(v.watch),write:v.write,hours,task})
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) main().catch(guardError)
