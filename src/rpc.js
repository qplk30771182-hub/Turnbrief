import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'

// Private stdio transport. No listening ports, shell interpolation or raw event logs.
export function connect({command='codex',args=['app-server','--stdio'],env=process.env,notice=()=>{}}={}) {
  const child=spawn(command,args,{env,stdio:['pipe','pipe','ignore'],shell:false,windowsHide:true})
  const pending=new Map(),done=new Map(),errors=new Map()
  let serial=0,closed=false,waiting
  function stop(code='disconnected') {
    if (closed) return
    closed=true
    for (const r of pending.values()) r.fail(Error(code))
    pending.clear()
    waiting?.fail(Error(code))
    child.stdin.destroy()
    child.kill()
  }
  function send(obj) {
    if (closed) throw Error('disconnected')
    child.stdin.write(JSON.stringify(obj)+'\n')
  }
  child.stdin.on('error',()=>stop())
  child.on('error',()=>stop('codex-unavailable'))
  child.on('exit',()=>stop())
  const key=(thread,turn)=>thread+'/'+turn
  createInterface({input:child.stdout,crlfDelay:Infinity}).on('line',line=>{
    if (closed) return
    let msg
    try { msg=JSON.parse(line) } catch { stop('invalid-response');return }
    if (!msg || typeof msg!=='object') return stop('invalid-response')
    if (msg.method && msg.id!=null) {
      // Never approve requests or answer questions on the user's behalf.
      send({id:msg.id,error:{code:-32601,message:'Manual action required'}})
      stop('manual-action')
      return
    }
    if (msg.id!=null) {
      const slot=pending.get(msg.id)
      if (slot) {
        pending.delete(msg.id)
        if (msg.error) slot.fail(Error('rpc-'+slot.method))
        else slot.finish(msg.result)
      }
      return
    }
    const p=msg.params
    if (msg.method==='error' && p?.willRetry===false && p.turnId) {
      errors.set(key(p.threadId,p.turnId),p.error?.codexErrorInfo)
    }
    if (msg.method==='thread/tokenUsage/updated' && p?.tokenUsage?.modelContextWindow>0) {
      const fraction=p.tokenUsage.last?.totalTokens/p.tokenUsage.modelContextWindow
      if (fraction>=0.8) notice('context',Math.round(fraction*100))
    }
    if (msg.method==='turn/completed' && p?.turn?.id) {
      const k=key(p.threadId,p.turn.id)
      const turn={id:p.turn.id,status:p.turn.status,error:{codexErrorInfo:p.turn.error?.codexErrorInfo??errors.get(k)}}
      if (waiting?.key===k) waiting.finish(turn)
      else done.set(k,turn)
    }
  })
  function call(method,params) {
    if (closed) return Promise.reject(Error('disconnected'))
    const id=++serial
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>stop('rpc-timeout'),60000)
      pending.set(id,{method,finish:x=>{clearTimeout(timer);resolve(x)},fail:e=>{clearTimeout(timer);reject(e)}})
      send({method,params,id})
    })
  }
  async function init() {
    await call('initialize',{clientInfo:{name:'turnbrief',title:'Turnbrief',version:'0.4.0'},capabilities:null})
    send({method:'initialized'})
  }
  async function completion(thread,id,timeout) {
    const k=key(thread,id)
    if (done.has(k)) return done.get(k)
    if (closed) throw Error('disconnected')
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>stop('deadline'),Math.max(1,timeout))
      waiting={key:k,finish:t=>{clearTimeout(timer);waiting=null;resolve(t)},fail:e=>{clearTimeout(timer);waiting=null;reject(e)}}
    })
  }
  return {init,call,completion,stop}
}
